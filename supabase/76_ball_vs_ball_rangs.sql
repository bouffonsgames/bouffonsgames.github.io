-- Ball vs Ball : 10 nouveaux pouvoirs et rangs (0 Argent, 1 Or, 2 Prismatique).
-- Au tour des pouvoirs, tout le monde reçoit des cartes du même rang (tiré une fois par lancement de manche).
create or replace function public.bvb_cartes_rang(t int, r int) returns text[] language sql immutable set search_path = '' as $$
  select case when t = 0 and r = 0 then array['pics', 'trou_noir', 'parasite', 'missile', 'taureau', 'feu', 'bombe']
              when t = 0 and r = 1 then array['eclair', 'canon', 'champ', 'toile', 'tourelle', 'blast', 'ange', 'glace']
              when t = 0 then array[]::text[]
              when t = 1 then array['epines', 'vampire', 'carapace', 'rage']
              else array['turbo', 'geante', 'rebond', 'mini'] end
$$;
create or replace function public.bvb_cartes_type(t integer) returns text[] language sql immutable set search_path = '' as $$
  select public.bvb_cartes_rang(t, 0) || case when t = 0 then public.bvb_cartes_rang(0, 1) || public.bvb_cartes_rang(0, 2) else array[]::text[] end
$$;
-- Rang du tour des pouvoirs : tiré une seule fois par appel (même transaction), donc le même pour tous les joueurs.
create or replace function public.bvb_rang_tour() returns int language plpgsql volatile set search_path = '' as $$
declare v text := current_setting('bvb.rang_pouvoir', true); r int;
begin
  if v is not null and v <> '' then return v::int; end if;
  r := case when random() < 0.55 then 0 else 1 end;
  perform set_config('bvb.rang_pouvoir', r::text, true);
  return r;
end $$;
create or replace function public.bvb_offre(t integer) returns jsonb language sql volatile set search_path = '' as $$
  select jsonb_agg(c) from (select c from unnest(case when t = 0 then public.bvb_cartes_rang(0, public.bvb_rang_tour()) else public.bvb_cartes_type(t) end) c order by random() limit 3) z
$$;
-- Complète au hasard les cartes qui manquent (billes test, temps écoulé), dans le rang du tour.
create or replace function public.bvb_completer(j jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); t int;
begin
  while jsonb_array_length(cartes) < 3 loop
    t := jsonb_array_length(cartes);
    cartes := cartes || to_jsonb(coalesce(
      (select x from jsonb_array_elements_text(case when t = jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) then coalesce(j->'offre', '[]'::jsonb) else '[]'::jsonb end) x order by random() limit 1),
      public.bvb_offre(t)->>0));
  end loop;
  return j || jsonb_build_object('cartes', cartes, 'offre', '[]'::jsonb);
end $$;
revoke all on function public.bvb_cartes_rang(int, int), public.bvb_rang_tour(), public.bvb_cartes_type(int), public.bvb_offre(int), public.bvb_completer(jsonb) from public, anon, authenticated;
