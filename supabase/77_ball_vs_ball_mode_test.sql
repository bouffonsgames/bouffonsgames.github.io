-- Ball vs Ball : mode test (l'hôte testeur peut choisir n'importe quelle carte au draft).
alter table public.bvb_parties add column if not exists mode_test boolean not null default false;
create or replace function public.bvb_offre_partie(t int, test boolean) returns jsonb language sql volatile set search_path = '' as $$
  select case when test then to_jsonb(public.bvb_cartes_type(t)) else public.bvb_offre(t) end
$$;
revoke all on function public.bvb_offre_partie(int, boolean) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION public.ball_vs_ball(action text, p_code text DEFAULT NULL::text, options jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  moi uuid := auth.uid();
  mon_pseudo text; mon_avatar text;
  p public.bvb_parties;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; liste jsonb; moi_j jsonb; ma_place int; px numeric; py numeric; pa numeric; g int; n int; zn jsonb;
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
    if jsonb_array_length(p.joueurs) >= 4 or p.statut <> 'salon' then raise exception 'La partie est pleine (4 joueurs maximum).'; end if;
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
    if p.statut in ('draft', 'placement', 'combat') then p.statut := 'salon'; p.debut := null; p.fin_phase := null; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action = 'ajouter_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut ajouter la bille test.'; end if;
    if jsonb_array_length(p.joueurs) >= 4 then raise exception 'La partie est pleine (4 joueurs maximum).'; end if;
    n := (select count(*) from jsonb_array_elements(p.joueurs) j where coalesce((j->>'test')::boolean, false)) + 1;
    p.joueurs := p.joueurs || jsonb_build_object('id', ('00000000-0000-4000-8000-0000000000b' || n)::uuid, 'pseudo', 'Bille test ' || n, 'test', true);
    p.dernier_evenement := 'La bille test arrive.';

  elsif action = 'retirer_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut retirer la bille test.'; end if;
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)
      where not coalesce((j->>'test')::boolean, false);

  elsif action = 'mode_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut changer le mode test.'; end if;
    if not public.bvb_acces() then raise exception 'Le mode test est réservé aux testeurs.' using errcode = '42501'; end if;
    p.mode_test := coalesce((options->>'actif')::boolean, not p.mode_test);
    p.dernier_evenement := case when p.mode_test then 'Mode test activé : toutes les cartes au choix.' else 'Mode test désactivé.' end;

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' and p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
    if action = 'lancer' and p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
    n := jsonb_array_length(p.joueurs);
    if n < 2 then raise exception 'Il faut au moins un adversaire.'; end if;
    select jsonb_agg(case when coalesce((j->>'test')::boolean, false)
          then public.bvb_completer((j - 'depart' - 'cartes' - 'offre') || jsonb_build_object('place', o - 1, 'depart', public.bvb_depart_hasard((o - 1)::int, n)))
          else (j - 'depart' - 'cartes') || jsonb_build_object('place', o - 1, 'cartes', '[]'::jsonb, 'offre', public.bvb_offre_partie(0, p.mode_test)) end order by o)
      into p.joueurs from (select j, row_number() over (order by (j->>'id' = p.hote::text) desc, o) as o
                           from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)) z;
    p.statut := 'draft'; p.numero := p.numero + 1; p.debut := null; p.resultat := null; p.gagnant := null; p.raison := null;
    p.fin_phase := now() + case when p.mode_test then interval '120 seconds' else interval '45 seconds' end;
    p.dernier_evenement := 'Draft des pouvoirs !';

  elsif action = 'choisir' then
    if p.statut <> 'draft' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    if jsonb_array_length(coalesce(moi_j->'cartes', '[]'::jsonb)) >= 3 then raise exception 'Tu as déjà tes 3 cartes.'; end if;
    essai := options->>'carte';
    if essai is null or not (coalesce(moi_j->'offre', '[]'::jsonb) ? essai) then raise exception 'Cette carte n''est pas proposée.'; end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('cartes', (j->'cartes') || to_jsonb(essai),
        'offre', case when jsonb_array_length(j->'cartes') + 1 >= 3 then '[]'::jsonb else public.bvb_offre_partie(jsonb_array_length(j->'cartes') + 1, p.mode_test) end) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) < 3) then
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';
    end if;

  elsif action = 'placer' then
    if p.statut <> 'placement' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    px := (options->>'x')::numeric; py := (options->>'y')::numeric; pa := (options->>'a')::numeric;
    if px is null or py is null or pa is null then raise exception 'Départ invalide.'; end if;
    zn := public.bvb_zone(ma_place, jsonb_array_length(p.joueurs));
    if px < (zn->>'x0')::numeric or px > (zn->>'x1')::numeric or py < (zn->>'y0')::numeric or py > (zn->>'y1')::numeric then
      raise exception 'Place ta boule dans ta zone.';
    end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('depart', public.bvb_depart(px, py, pa)) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'place') is not null and j->'depart' is not null) = jsonb_array_length(p.joueurs) then
      p := public.bvb_combat(p);
    end if;

  elsif action = 'fin' then
    if p.statut <> 'combat' then return to_jsonb(p); end if;
    g := (options->>'gagnant')::int;
    p.statut := 'finie'; p.fin_phase := null;
    p.resultat := jsonb_build_object('pv', options->'pv', 'duree', options->'duree');
    p.gagnant := case when g between 0 and 3 then (select (j->>'id')::uuid from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = g) end;
    p.raison := case when g between 0 and 3 then 'ko' else 'egalite' end;
    p.dernier_evenement := 'Combat terminé.';

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase then return to_jsonb(p); end if;
    if p.statut = 'draft' then
      select jsonb_agg(public.bvb_completer(j) order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';
    elsif p.statut = 'placement' then p := public.bvb_combat(p);
    elsif p.statut = 'combat' then p.statut := 'finie'; p.raison := 'egalite'; p.fin_phase := null;
    else return to_jsonb(p);
    end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.bvb_parties set
    hote = p.hote, statut = p.statut, joueurs = p.joueurs, debut = p.debut, fin_phase = p.fin_phase, resultat = p.resultat,
    gagnant = p.gagnant, raison = p.raison, dernier_evenement = p.dernier_evenement, numero = p.numero, mode_test = p.mode_test, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $function$
;
