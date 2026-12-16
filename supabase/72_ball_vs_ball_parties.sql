-- Ball vs Ball en 1 contre 1 : chaque joueur est une boule (avec sa photo de profil).
-- Placement : le rouge (place 0) choisit son départ dans la moitié gauche, le bleu (place 1) dans la moitié droite,
-- et sa direction. Quand les deux ont choisi, le combat part à une heure fixe : chaque écran rejoue la même simulation.
-- En maintenance : seuls les testeurs créent une partie ; les autres ne peuvent rejoindre que sur invitation d'un testeur.

create table if not exists public.bvb_parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  hote uuid not null references public.joueurs(id) on delete cascade,
  statut text not null default 'salon' check (statut in ('salon', 'placement', 'combat', 'finie')),
  joueurs jsonb not null default '[]'::jsonb,   -- [{id, pseudo, avatar, place: 0|1, depart: {x, y, a}, test}]
  debut timestamptz,                            -- heure de départ du combat
  fin_phase timestamptz,
  resultat jsonb,                               -- {pv: [r, b], duree}
  gagnant uuid,
  raison text,
  dernier_evenement text,
  numero int not null default 0,
  version int not null default 0,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
alter table public.bvb_parties enable row level security;
drop policy if exists "Les joueurs connectés lisent les parties" on public.bvb_parties;
create policy "Les joueurs connectés lisent les parties" on public.bvb_parties for select to authenticated using (true);
drop trigger if exists zz_diffuser on public.bvb_parties;
create trigger zz_diffuser after insert or update or delete on public.bvb_parties for each row execute function public.diffuser('partie:{id}');

-- Accès : testeur, ou invité dans cette partie (p_code).
drop function if exists public.bvb_acces();
create or replace function public.bvb_acces(p_code text default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bvb_acces_maintenance where joueur = auth.uid())
      or (p_code is not null and exists (select 1 from public.invitations i
            where i.a = auth.uid() and i.jeu = 'ball-vs-ball' and i.code = upper(btrim(p_code))))
      or (p_code is not null and exists (select 1 from public.bvb_parties b
            where b.code = upper(btrim(p_code)) and b.joueurs @> jsonb_build_array(jsonb_build_object('id', auth.uid()))))
$$;
revoke all on function public.bvb_acces(text) from public, anon, authenticated;
grant execute on function public.bvb_acces(text) to authenticated;

alter table public.invitations drop constraint invitations_jeu_check;
alter table public.invitations add constraint invitations_jeu_check check (jeu = any (array[
  'roland-gamos', 'casting', 'undercover', 'blind-test', 'plus-ou-moins', 'gribouille', 'session', 'chrono-mots', 'petit-bac', 'motus',
  'nom-de-code', 'loup-garou', 'telephone', 'memes', 'bombe-des-mots', 'puissance-4', 'morpion-foot', 'ile-de-fortune', 'fausse-note',
  'triple-jeu', 'point-barre', 'bouffon-clash', 'ball-vs-ball'
]::text[]));

-- Départ au hasard dans sa moitié (arène 640 × 640, boules de rayon 48).
create or replace function public.bvb_depart_hasard(place int) returns jsonb language sql volatile set search_path = '' as $$
  select jsonb_build_object('x', round((case when place = 0 then 60 + random() * 200 else 380 + random() * 200 end)::numeric, 1),
                            'y', round((60 + random() * 520)::numeric, 1), 'a', round((random() * 2 * pi())::numeric, 4))
$$;

create or replace function public.bvb_combat(p public.bvb_parties) returns public.bvb_parties language plpgsql set search_path = '' as $$
begin
  select jsonb_agg(case when (j->>'place') is not null and j->'depart' is null then j || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int)) else j end order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
  p.statut := 'combat'; p.debut := now() + interval '1500 milliseconds'; p.fin_phase := now() + interval '4 minutes';
  p.dernier_evenement := 'Combat !';
  return p;
end $$;

create or replace function public.ball_vs_ball(action text, p_code text default null, options jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  test constant uuid := '00000000-0000-4000-8000-0000000000b1';
  moi uuid := auth.uid();
  mon_pseudo text; mon_avatar text;
  p public.bvb_parties;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; liste jsonb; moi_j jsonb; ma_place int; px numeric; py numeric; pa numeric; g int;
begin
  select pseudo, avatar into mon_pseudo, mon_avatar from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    if not public.bvb_acces() then raise exception 'Ball vs Ball est en maintenance.' using errcode = '42501'; end if;
    loop
      essai := '';
      for i in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.bvb_parties (code, hote, joueurs, dernier_evenement)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'avatar', mon_avatar)), mon_pseudo || ' a créé la partie.')
          returning * into p;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  select * into p from public.bvb_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;
  select j into moi_j from jsonb_array_elements(p.joueurs) j where j->>'id' = moi::text;
  ma_place := (moi_j->>'place')::int;

  if action = 'rejoindre' then
    if moi_j is not null then return to_jsonb(p); end if;
    if not public.bvb_acces(code_vise) then raise exception 'Ball vs Ball est en maintenance : il faut être invité pour jouer.' using errcode = '42501'; end if;
    if jsonb_array_length(p.joueurs) >= 2 or p.statut <> 'salon' then raise exception 'La partie est pleine.'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'avatar', mon_avatar);
    p.dernier_evenement := mon_pseudo || ' a rejoint.';

  elsif moi_j is null then
    raise exception 'Tu ne joues pas dans cette partie.';

  elsif action = 'quitter' then
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) with ordinality as x(j, o) where j->>'id' <> moi::text;
    if not exists (select 1 from jsonb_array_elements(liste) j where not coalesce((j->>'test')::boolean, false)) then
      delete from public.bvb_parties where id = p.id; return '{}'::jsonb;
    end if;
    p.joueurs := liste;
    if p.hote = moi then p.hote := (select (j->>'id')::uuid from jsonb_array_elements(liste) j where not coalesce((j->>'test')::boolean, false) limit 1); end if;
    if p.statut in ('placement', 'combat') then p.statut := 'salon'; p.debut := null; p.fin_phase := null; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action = 'ajouter_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut ajouter la bille test.'; end if;
    if jsonb_array_length(p.joueurs) >= 2 then raise exception 'Il y a déjà un adversaire.'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', test, 'pseudo', 'Bille test', 'test', true);
    p.dernier_evenement := 'La bille test arrive.';

  elsif action = 'retirer_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut retirer la bille test.'; end if;
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)
      where not coalesce((j->>'test')::boolean, false);

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' and p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
    if action = 'lancer' and p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
    if jsonb_array_length(p.joueurs) < 2 then raise exception 'Il faut un adversaire.'; end if;
    -- L'hôte est rouge (gauche), l'autre bleu (droite). La bille test choisit son départ tout de suite.
    select jsonb_agg((j - 'depart') || jsonb_build_object('place', o - 1)
        || case when coalesce((j->>'test')::boolean, false) then jsonb_build_object('depart', public.bvb_depart_hasard((o - 1)::int)) else '{}'::jsonb end order by o)
      into p.joueurs from (select j, row_number() over (order by (j->>'id' = p.hote::text) desc, o) as o
                           from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)) z;
    p.statut := 'placement'; p.numero := p.numero + 1; p.debut := null; p.resultat := null; p.gagnant := null; p.raison := null;
    p.fin_phase := now() + interval '30 seconds';
    p.dernier_evenement := 'Choisissez votre départ !';

  elsif action = 'placer' then
    if p.statut <> 'placement' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    px := (options->>'x')::numeric; py := (options->>'y')::numeric; pa := (options->>'a')::numeric;
    if px is null or py is null or pa is null then raise exception 'Départ invalide.'; end if;
    if py < 48 or py > 592 or (ma_place = 0 and (px < 48 or px > 272)) or (ma_place = 1 and (px < 368 or px > 592)) then
      raise exception 'Place ta boule dans ta zone.';
    end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('depart', jsonb_build_object('x', round(px, 1), 'y', round(py, 1), 'a', round(pa, 4))) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'place') is not null and j->'depart' is not null) = 2 then
      p := public.bvb_combat(p);
    end if;

  elsif action = 'fin' then
    -- Les deux écrans calculent le même combat : le premier qui finit donne le résultat.
    if p.statut <> 'combat' then return to_jsonb(p); end if;
    g := (options->>'gagnant')::int;   -- 0, 1 ou -1 (égalité)
    p.statut := 'finie'; p.fin_phase := null;
    p.resultat := jsonb_build_object('pv', options->'pv', 'duree', options->'duree');
    p.gagnant := case when g in (0, 1) then (select (j->>'id')::uuid from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = g) end;
    p.raison := case when g in (0, 1) then 'ko' else 'egalite' end;
    p.dernier_evenement := 'Combat terminé.';

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase then return to_jsonb(p); end if;
    if p.statut = 'placement' then p := public.bvb_combat(p);
    elsif p.statut = 'combat' then p.statut := 'finie'; p.raison := 'egalite'; p.fin_phase := null;
    else return to_jsonb(p);
    end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.bvb_parties set
    hote = p.hote, statut = p.statut, joueurs = p.joueurs, debut = p.debut, fin_phase = p.fin_phase, resultat = p.resultat,
    gagnant = p.gagnant, raison = p.raison, dernier_evenement = p.dernier_evenement, numero = p.numero, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $$;
revoke all on function public.ball_vs_ball(text, text, jsonb) from public, anon;
grant execute on function public.ball_vs_ball(text, text, jsonb) to authenticated;
revoke all on function public.bvb_combat(public.bvb_parties), public.bvb_depart_hasard(int) from public, anon, authenticated;

-- La direction est aussi stockée en (dx, dy), calculée une seule fois par le serveur : les deux écrans partent des mêmes nombres exacts.
create or replace function public.bvb_depart(x numeric, y numeric, a numeric) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('x', round(x, 1), 'y', round(y, 1), 'a', round(a, 4), 'dx', round(cos(round(a, 4)::float8)::numeric, 6), 'dy', round(sin(round(a, 4)::float8)::numeric, 6))
$$;
create or replace function public.bvb_depart_hasard(place int) returns jsonb language sql volatile set search_path = '' as $$
  select public.bvb_depart((case when place = 0 then 60 + random() * 200 else 380 + random() * 200 end)::numeric, (60 + random() * 520)::numeric, (random() * 2 * pi())::numeric)
$$;
revoke all on function public.bvb_depart(numeric, numeric, numeric), public.bvb_depart_hasard(int) from public, anon, authenticated;
-- (dans ball_vs_ball, action « placer » : 'depart' = public.bvb_depart(px, py, pa))
