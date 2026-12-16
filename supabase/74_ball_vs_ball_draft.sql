-- Ball vs Ball : draft des pouvoirs avant le placement.
-- 3 tours, un type par tour : 0 = pouvoir, 1 = passif, 2 = amélioration. À chaque tour, 1 carte parmi 3 proposées.
-- Les effets des cartes sont dans jeux/ball-vs-ball/cartes.js (la simulation tourne dans les navigateurs).
alter table public.bvb_parties drop constraint if exists bvb_parties_statut_check;
alter table public.bvb_parties add constraint bvb_parties_statut_check check (statut in ('salon', 'draft', 'placement', 'combat', 'finie'));

create or replace function public.bvb_cartes_type(t int) returns text[] language sql immutable set search_path = '' as $$
  select case t when 0 then array['pics', 'eclair', 'canon', 'trou_noir']
                when 1 then array['epines', 'vampire', 'carapace', 'rage']
                else array['turbo', 'geante', 'rebond', 'mini'] end
$$;
-- 3 cartes au hasard du type du tour.
create or replace function public.bvb_offre(t int) returns jsonb language sql volatile set search_path = '' as $$
  select jsonb_agg(c) from (select c from unnest(public.bvb_cartes_type(t)) c order by random() limit 3) z
$$;
-- Complète au hasard les cartes qui manquent (billes test, temps écoulé).
create or replace function public.bvb_completer(j jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); t int;
begin
  while jsonb_array_length(cartes) < 3 loop
    t := jsonb_array_length(cartes);
    cartes := cartes || to_jsonb(coalesce(
      (select x from jsonb_array_elements_text(case when t = jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) then coalesce(j->'offre', '[]'::jsonb) else '[]'::jsonb end) x order by random() limit 1),
      (select c from unnest(public.bvb_cartes_type(t)) c order by random() limit 1)));
  end loop;
  return j || jsonb_build_object('cartes', cartes, 'offre', '[]'::jsonb);
end $$;
revoke all on function public.bvb_cartes_type(int), public.bvb_offre(int), public.bvb_completer(jsonb) from public, anon, authenticated;

do $$
declare f text; n text; m text;
begin
  f := pg_get_functiondef('public.ball_vs_ball(text, text, jsonb)'::regprocedure); n := f;
  -- lancer / rejouer : on passe par la draft (les billes test choisissent tout de suite)
  m := replace(n, $q$    select jsonb_agg((j - 'depart') || jsonb_build_object('place', o - 1)
        || case when coalesce((j->>'test')::boolean, false) then jsonb_build_object('depart', public.bvb_depart_hasard((o - 1)::int, n)) else '{}'::jsonb end order by o)$q$,
    $q$    select jsonb_agg(case when coalesce((j->>'test')::boolean, false)
          then public.bvb_completer((j - 'depart' - 'cartes' - 'offre') || jsonb_build_object('place', o - 1, 'depart', public.bvb_depart_hasard((o - 1)::int, n)))
          else (j - 'depart' - 'cartes') || jsonb_build_object('place', o - 1, 'cartes', '[]'::jsonb, 'offre', public.bvb_offre(0)) end order by o)$q$);
  if m = n then raise exception 'patch 1'; end if; n := m;
  m := replace(n, $q$    p.statut := 'placement'; p.numero := p.numero + 1; p.debut := null; p.resultat := null; p.gagnant := null; p.raison := null;
    p.fin_phase := now() + interval '30 seconds';
    p.dernier_evenement := 'Choisissez votre départ !';$q$,
    $q$    p.statut := 'draft'; p.numero := p.numero + 1; p.debut := null; p.resultat := null; p.gagnant := null; p.raison := null;
    p.fin_phase := now() + interval '45 seconds';
    p.dernier_evenement := 'Draft des pouvoirs !';

  elsif action = 'choisir' then
    if p.statut <> 'draft' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    if jsonb_array_length(coalesce(moi_j->'cartes', '[]'::jsonb)) >= 3 then raise exception 'Tu as déjà tes 3 cartes.'; end if;
    essai := options->>'carte';
    if essai is null or not (coalesce(moi_j->'offre', '[]'::jsonb) ? essai) then raise exception 'Cette carte n''est pas proposée.'; end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('cartes', (j->'cartes') || to_jsonb(essai),
        'offre', case when jsonb_array_length(j->'cartes') + 1 >= 3 then '[]'::jsonb else public.bvb_offre(jsonb_array_length(j->'cartes') + 1) end) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) < 3) then
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';
    end if;$q$);
  if m = n then raise exception 'patch 2'; end if; n := m;
  m := replace(n, $q$    if p.statut = 'placement' then p := public.bvb_combat(p);$q$,
    $q$    if p.statut = 'draft' then
      select jsonb_agg(public.bvb_completer(j) order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';
    elsif p.statut = 'placement' then p := public.bvb_combat(p);$q$);
  if m = n then raise exception 'patch 3'; end if; n := m;
  m := replace(n, $q$    if p.statut in ('placement', 'combat') then p.statut := 'salon';$q$, $q$    if p.statut in ('draft', 'placement', 'combat') then p.statut := 'salon';$q$);
  if m = n then raise exception 'patch 4'; end if; n := m;
  execute n;
end $$;
