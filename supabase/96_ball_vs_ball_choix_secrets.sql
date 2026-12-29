-- Ball vs Ball : les choix restent secrets jusqu'à l'écran VS.
-- bvb_parties est lisible par tous et envoyée en direct à tous les joueurs. Pendant le draft et le choix, elle ne contient donc plus les cartes choisies ni les offres :
-- elles vont dans bvb_secrets, que personne ne peut lire. Le serveur rend à chaque joueur ses propres cartes (réponse à ses actions, et bvb_voir).
-- Dès le placement, tout redevient public. Le mode test ne change pas. À appliquer une fois la page déployée.
create table if not exists public.bvb_secrets (
  partie uuid primary key references public.bvb_parties(id) on delete cascade,
  joueurs jsonb not null
);
alter table public.bvb_secrets enable row level security;   -- aucune règle : personne ne la lit
revoke all on public.bvb_secrets from anon, authenticated;

create or replace function public.bvb_secrete(p public.bvb_parties) returns boolean
  language sql immutable set search_path to '' as $function$ select p.statut in ('draft', 'choix') and not coalesce(p.mode_test, false) $function$;

-- Ce que tout le monde peut voir. publics : les joueurs tels qu'ils étaient publiés avant (au choix, on montre les cartes de la manche d'avant).
create or replace function public.bvb_masquer(p public.bvb_parties, publics jsonb) returns jsonb
  language sql stable set search_path to '' as $function$
  select case when not public.bvb_secrete(p) then p.joueurs else (
    select coalesce(jsonb_agg((j - 'offre' - 'dernier_choix' - 'premier_choix') || jsonb_build_object('cache', true) || case when p.statut = 'draft'
        then jsonb_build_object('cartes', '[]'::jsonb, 'niveaux', '[]'::jsonb, 'avance', jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)))
        else jsonb_build_object('cartes', coalesce(v->'cartes', '[]'::jsonb), 'niveaux', coalesce(v->'niveaux', '[]'::jsonb)) end order by o), '[]'::jsonb)
      from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)
      left join lateral (select e as v from jsonb_array_elements(coalesce(publics, '[]'::jsonb)) e where e->>'id' = j->>'id' limit 1) z on true) end
$function$;

-- La partie vue par un joueur : la version publique, avec ses propres cartes en clair.
create or replace function public.bvb_vue(p public.bvb_parties, qui uuid, publics jsonb) returns jsonb
  language plpgsql stable set search_path to '' as $function$
declare masques jsonb; r jsonb;
begin
  if not public.bvb_secrete(p) then return to_jsonb(p); end if;
  masques := public.bvb_masquer(p, publics);
  select jsonb_agg(case when j->>'id' = qui::text then j else masques->((o - 1)::int) end order by o) into r from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
  p.joueurs := r;
  return to_jsonb(p);
end $function$;

-- Remet les vraies cartes dans la partie lue.
create or replace function public.bvb_ouvrir_secret(p public.bvb_parties) returns public.bvb_parties
  language plpgsql stable security definer set search_path to '' as $function$
declare s jsonb;
begin
  if public.bvb_secrete(p) then select joueurs into s from public.bvb_secrets where partie = p.id; if s is not null then p.joueurs := s; end if; end if;
  return p;
end $function$;

-- La page redemande sa partie quand elle a reçu la version publique.
create or replace function public.bvb_voir(p_code text) returns jsonb
  language plpgsql stable security definer set search_path to '' as $function$
declare p public.bvb_parties; publics jsonb;
begin
  select * into p from public.bvb_parties where code = upper(btrim(coalesce(p_code, ''))) and joueurs @> jsonb_build_array(jsonb_build_object('id', auth.uid())) order by maj_le desc limit 1;
  if p.id is null then raise exception 'Tu ne joues pas dans cette partie.'; end if;
  publics := p.joueurs;
  return public.bvb_vue(public.bvb_ouvrir_secret(p), auth.uid(), publics);
end $function$;

-- ball_vs_ball : mêmes règles, seules la lecture, l'écriture et les réponses changent. Chaque remplacement est vérifié.
do $maj$
declare d text := pg_get_functiondef('public.ball_vs_ball(text,text,jsonb)'::regprocedure); r record;
begin
  for r in select * from (values
    ('  p public.bvb_parties;' || E'\n', '  p public.bvb_parties; avant public.bvb_parties; complet jsonb;' || E'\n'),
    ('raise exception ''Aucune partie avec ce code.''; end if;' || E'\n', 'raise exception ''Aucune partie avec ce code.''; end if;' || E'\n  avant := p; p := public.bvb_ouvrir_secret(p);   -- choix secrets (supabase/96)\n'),
    ('  update public.bvb_parties set' || E'\n    hote = p.hote, statut = p.statut, joueurs = p.joueurs,',
     '  if p.statut = ''placement'' and not p.mode_test and (avant.statut in (''draft'', ''choix'') or p.manche <> avant.manche) then p.fin_phase := p.fin_phase + interval ''3 seconds''; end if;   -- le temps de l''écran VS' || E'\n' ||
     '  complet := p.joueurs;' || E'\n' ||
     '  if public.bvb_secrete(p) then insert into public.bvb_secrets (partie, joueurs) values (p.id, complet) on conflict (partie) do update set joueurs = excluded.joueurs;' || E'\n' ||
     '  else delete from public.bvb_secrets where partie = p.id; end if;' || E'\n' ||
     '  update public.bvb_parties set' || E'\n    hote = p.hote, statut = p.statut, joueurs = public.bvb_masquer(p, avant.joueurs),'),
    ('  where id = p.id returning * into p;' || E'\n', '  where id = p.id returning * into p;' || E'\n  p.joueurs := complet;\n')
  ) as v(a, b) loop
    if (length(d) - length(replace(d, r.a, ''))) / length(r.a) <> 1 then raise exception 'Texte introuvable dans ball_vs_ball : %', r.a; end if;
    d := replace(d, r.a, r.b);
  end loop;
  d := replace(d, 'return to_jsonb(p)', 'return public.bvb_vue(p, moi, avant.joueurs)');
  execute d;
  d := pg_get_functiondef('public.bvb_classe(text)'::regprocedure);
  if d not like '%if p.id is not null then return to_jsonb(p); end if;%' then raise exception 'Texte introuvable dans bvb_classe'; end if;
  execute replace(d, 'if p.id is not null then return to_jsonb(p); end if;', 'if p.id is not null then return public.bvb_voir(p.code); end if;');
end $maj$;

revoke all on function public.bvb_secrete(public.bvb_parties), public.bvb_masquer(public.bvb_parties, jsonb), public.bvb_vue(public.bvb_parties, uuid, jsonb),
  public.bvb_ouvrir_secret(public.bvb_parties), public.bvb_voir(text) from public, anon, authenticated;
grant execute on function public.bvb_voir(text) to authenticated;
