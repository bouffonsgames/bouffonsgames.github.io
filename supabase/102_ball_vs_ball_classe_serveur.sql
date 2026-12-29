-- Ball vs Ball, classé : 1) le serveur refait chaque combat et décide du vainqueur (fonction « bvb-verifier ») ;
-- 2) recherche d'un vrai adversaire ; 3) l'Elo compte pour les deux joueurs ; 4) les départs restent secrets jusqu'au combat
-- (sinon on pourrait calculer le combat d'avance et choisir un départ gagnant).

-- ------------------------------------------------------------ File d'attente
create table if not exists public.bvb_file (joueur uuid primary key references public.joueurs(id) on delete cascade, depuis timestamptz not null default now(), vu_le timestamptz not null default now());
alter table public.bvb_file enable row level security;
revoke all on public.bvb_file from anon, authenticated;

create or replace function public.bvb_classe(action text default 'etat') returns jsonb language plpgsql security definer set search_path to '' as $f$
declare moi uuid := auth.uid(); mon_pseudo text; mon_avatar text; e public.bvb_elo; p public.bvb_parties; essai text; autre jsonb; moi_f public.bvb_file;
begin
  select pseudo, avatar into mon_pseudo, mon_avatar from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;
  if not public.bvb_acces() then raise exception 'Ball vs Ball est en maintenance.' using errcode = '42501'; end if;
  if action not in ('etat', 'lancer', 'chercher', 'annuler') then raise exception 'Action inconnue.'; end if;
  if action <> 'etat' then perform pg_advisory_xact_lock(hashtextextended('bvb_file', 0)); end if;   -- un seul à la fois : jamais deux parties pour le même joueur
  if action = 'annuler' then delete from public.bvb_file where joueur = moi; end if;
  select * into p from public.bvb_parties where classee and joueurs @> jsonb_build_array(jsonb_build_object('id', moi)) and statut not in ('finie', 'salon') order by maj_le desc limit 1;
  if action in ('etat', 'annuler') then
    select * into e from public.bvb_elo where joueur = moi;
    return jsonb_build_object('elo', coalesce(e.elo, 1000), 'parties', coalesce(e.parties, 0), 'victoires', coalesce(e.victoires, 0), 'en_cours', p.code);
  end if;
  if p.id is not null then delete from public.bvb_file where joueur = moi; return public.bvb_voir(p.code); end if;   -- on reprend sa partie, ou quelqu'un vient de nous trouver
  insert into public.bvb_elo (joueur) values (moi) on conflict do nothing;
  select * into e from public.bvb_elo where joueur = moi;
  if action = 'chercher' then
    delete from public.bvb_file where vu_le < now() - interval '7 seconds';   -- page fermée : il ne cherche plus
    insert into public.bvb_file (joueur) values (moi) on conflict (joueur) do update set vu_le = now() returning * into moi_f;
    -- Le plus proche en Elo. L'écart accepté grandit avec l'attente : 200 points, puis 40 de plus par seconde.
    select jsonb_build_object('id', f.joueur, 'pseudo', j.pseudo, 'avatar', j.avatar, 'elo', x.elo) into autre
      from public.bvb_file f join public.joueurs j on j.id = f.joueur join public.bvb_elo x on x.joueur = f.joueur
      where f.joueur <> moi and j.pseudo is not null and abs(x.elo - e.elo) <= 200 + 40 * extract(epoch from now() - least(f.depuis, moi_f.depuis))
        and not exists (select 1 from public.bvb_parties q where q.classee and q.statut not in ('finie', 'salon') and q.joueurs @> jsonb_build_array(jsonb_build_object('id', f.joueur)))
      order by abs(x.elo - e.elo), f.depuis limit 1;
    if autre is null then return jsonb_build_object('recherche', true); end if;
    delete from public.bvb_file where joueur in (moi, (autre->>'id')::uuid);
  else
    delete from public.bvb_file where joueur = moi;
    autre := jsonb_build_object('id', '00000000-0000-4000-8000-0000000000b1', 'test', true, 'bot', true) || public.bvb_bot_adversaire(e.elo);
  end if;
  loop
    essai := '';
    for i in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
    begin
      insert into public.bvb_parties (code, hote, joueurs, mode, classee, dernier_evenement) values (essai, moi,
        jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'avatar', mon_avatar, 'elo', e.elo), autre), 'classique', true, 'Partie classée.');
      exit;
    exception when unique_violation then null;
    end;
  end loop;
  return public.ball_vs_ball('lancer', essai, '{"bonus": true}'::jsonb);
end $f$;

-- ------------------------------------------------------------ Elo : chaque vrai joueur de la partie, contre l'Elo de l'autre au début
drop function if exists public.bvb_noter_elo(public.bvb_parties, boolean);
create or replace function public.bvb_noter_elo(joueurs jsonb, vainqueur uuid) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare j jsonb; en_face int; avant int; apres int; gagne boolean; r jsonb := '{}'::jsonb;
begin
  for j in select x from jsonb_array_elements(joueurs) x where not coalesce((x->>'test')::boolean, false) order by x->>'id' loop
    select coalesce((y->>'elo')::int, 1000) into en_face from jsonb_array_elements(joueurs) y where y->>'id' <> j->>'id' limit 1;
    select elo into avant from public.bvb_elo where joueur = (j->>'id')::uuid for update;
    continue when avant is null or en_face is null;
    gagne := coalesce((j->>'id')::uuid = vainqueur, false);
    apres := greatest(100, avant + round(60 * ((case when gagne then 1 else 0 end) - 1 / (1 + power(10::numeric, (en_face - avant) / 1200.0))))::int);
    update public.bvb_elo set elo = apres, parties = parties + 1, victoires = victoires + case when gagne then 1 else 0 end, maj_le = now() where joueur = (j->>'id')::uuid;
    r := r || jsonb_build_object(j->>'id', jsonb_build_object('avant', avant, 'apres', apres, 'gain', apres - avant, 'bot', en_face));
  end loop;
  return r;
end $f$;
revoke all on function public.bvb_noter_elo(jsonb, uuid) from public, anon, authenticated;

create or replace function public.bvb_suivre_classe() returns trigger language plpgsql security definer set search_path to '' as $f$
declare r jsonb;
begin
  if tg_op = 'DELETE' then
    if old.statut not in ('finie', 'salon') then perform public.bvb_noter_elo(old.joueurs, null); end if;
    return old;
  end if;
  new.rang_force := null; new.mode_test := false;
  if new.statut = 'finie' and old.statut <> 'finie' then
    r := public.bvb_noter_elo(old.joueurs, new.gagnant);   -- old : avec celui qui vient d'abandonner
    new.elo := coalesce(r->(old.hote::text), '{}'::jsonb) || jsonb_build_object('joueurs', r);   -- à plat : l'hôte (anciennes pages)
  elsif old.statut = 'finie' and new.statut <> 'finie' then
    raise exception 'Relance une partie depuis « Classé » (recharge la page si besoin).';
  end if;
  return new;
end $f$;

-- ------------------------------------------------------------ Départs secrets en classé
create or replace function public.bvb_secrete(p public.bvb_parties) returns boolean language sql immutable set search_path to '' as $f$
  select (p.statut in ('draft', 'choix') or (p.statut = 'placement' and coalesce(p.classee, false))) and not coalesce(p.mode_test, false) $f$;
create or replace function public.bvb_masquer(p public.bvb_parties, publics jsonb) returns jsonb language sql stable set search_path to '' as $f$
  select case when not public.bvb_secrete(p) then p.joueurs
    when p.statut = 'placement' then (select coalesce(jsonb_agg((j - 'depart') || jsonb_build_object('cache', true, 'place_fait', j->'depart' is not null) order by o), '[]'::jsonb) from jsonb_array_elements(p.joueurs) with ordinality as x(j, o))
    else (
    select coalesce(jsonb_agg((j - 'offre' - 'dernier_choix' - 'premier_choix') || jsonb_build_object('cache', true) || case when p.statut = 'draft'
        then jsonb_build_object('cartes', '[]'::jsonb, 'niveaux', '[]'::jsonb, 'avance', jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)))
        else jsonb_build_object('cartes', coalesce(v->'cartes', '[]'::jsonb), 'niveaux', coalesce(v->'niveaux', '[]'::jsonb)) end order by o), '[]'::jsonb)
      from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)
      left join lateral (select e as v from jsonb_array_elements(coalesce(publics, '[]'::jsonb)) e where e->>'id' = j->>'id' limit 1) z on true) end
$f$;

-- ------------------------------------------------------------ Vérification : seulement pour la fonction « bvb-verifier » (clé de service)
create or replace function public.bvb_verifier_lire(p_code text, p_joueur uuid) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare p public.bvb_parties;
begin
  select * into p from public.bvb_parties where code = p_code and classee and joueurs @> jsonb_build_array(jsonb_build_object('id', p_joueur)) order by maj_le desc limit 1;
  if p.id is null then return null; end if;
  if p.statut <> 'combat' then return jsonb_build_object('fait', public.bvb_vue(public.bvb_ouvrir_secret(p), p_joueur, p.joueurs)); end if;
  return to_jsonb(p);
end $f$;
create or replace function public.bvb_verifier_rendre(p_partie uuid, p_numero int, p_joueur uuid, p_resultat jsonb) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare c text;
begin
  select code into c from public.bvb_parties where id = p_partie and classee;
  if c is null then return null; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_joueur, 'role', 'authenticated')::text, true);
  perform set_config('bvb.verifie', p_partie || ':' || p_numero, true);
  return public.ball_vs_ball('fin', c, p_resultat || jsonb_build_object('numero', p_numero));
end $f$;
revoke all on function public.bvb_verifier_lire(text, uuid), public.bvb_verifier_rendre(uuid, int, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.bvb_verifier_lire(text, uuid), public.bvb_verifier_rendre(uuid, int, uuid, jsonb) to service_role;

do $maj$
declare d text := pg_get_functiondef('public.ball_vs_ball(text,text,jsonb)'::regprocedure); r record;
begin
  for r in select * from (values
    ('if p.statut <> ''combat'' then return public.bvb_vue(p, moi, avant.joueurs); end if;',
     'if p.statut <> ''combat'' then return public.bvb_vue(p, moi, avant.joueurs); end if;' || E'\n    if p.classee and coalesce(current_setting(''bvb.verifie'', true), '''') <> p.id || '':'' || p.numero then return public.bvb_vue(p, moi, avant.joueurs); end if;   -- classé : seul le serveur annonce le résultat (supabase/102)'),
    ('if p.fin_phase is null or now() < p.fin_phase then', 'if p.fin_phase is null or now() < p.fin_phase or (p.classee and p.statut = ''combat'') then')
  ) as v(a, b) loop
    if (length(d) - length(replace(d, r.a, ''))) / length(r.a) <> 1 then raise exception 'Texte introuvable dans ball_vs_ball : %', r.a; end if;
    d := replace(d, r.a, r.b);
  end loop;
  execute d;
end $maj$;
