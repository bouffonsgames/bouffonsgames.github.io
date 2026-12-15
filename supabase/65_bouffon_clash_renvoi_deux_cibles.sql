-- Bouffon Clash : passif « renvoi » (Respect des anciens : ne prend que (100 − N) % des dégâts, N % renvoyés à l'attaquant)
-- et cible « ennemis2 » (deux ennemis au choix, options.cibles = [i, j]).
create or replace function public.bc_renvoi(d jsonb) returns int language sql immutable set search_path = '' as $$
  select case when (d->>'pv')::int <= 0 or coalesce((d->>'handicap')::boolean, false) then 0 else
    least(100, coalesce((select sum(public.bc_nombre(e->'valeur'))::int
              from jsonb_array_elements(coalesce(d->'caps', '[]'::jsonb)) x, jsonb_array_elements(coalesce(x->'effets', '[]'::jsonb)) e
              where x->>'type' = 'passive' and x->>'declencheur' = 'degats_recus' and e->>'type' = 'renvoi'), 0)) end
$$;

-- Dégâts renvoyés à l'attaquant (cote, k) par la carte (sc, sk).
create or replace function public.bc_renvoyer(p public.bc_parties, cote int, k int, montant int, sc int, sk int) returns public.bc_parties
language plpgsql security definer set search_path = '' as $$
declare a jsonb := p.plateau->cote->k; perte int; gain int;
begin
  if a is null or (a->>'pv')::int <= 0 or montant <= 0 then return p; end if;
  perte := least((a->>'pv')::int, montant);
  a := a || jsonb_build_object('pv', (a->>'pv')::int - perte);
  p := public.bc_log(p, jsonb_build_object('type', 'renvoi', 'src', jsonb_build_array(sc, sk), 'cible', jsonb_build_array(cote, k), 'montant', perte, 'ko', (a->>'pv')::int <= 0));
  gain := public.bc_gain_pvmax(a, perte);
  if gain > 0 then
    a := a || jsonb_build_object('pvmax', (a->>'pvmax')::int + gain);
    p := public.bc_log(p, jsonb_build_object('type', 'pvmax', 'cible', jsonb_build_array(cote, k), 'montant', gain));
  end if;
  p.plateau := jsonb_set(p.plateau, array[cote::text, k::text], a);
  return p;
end $$;
revoke all on function public.bc_renvoyer(public.bc_parties, int, int, int, int, int) from public, anon, authenticated;

do $$
declare f text; n text; m text;
begin
  f := pg_get_functiondef('public.bouffon_clash(text, text, jsonb)'::regprocedure); n := f;
  m := replace(n, $q$          montant := least((d->>'pv')::int, montant - bloque);$q$,
$q$          ancien := case when bloque = 0 and cote_cible <> ma_place then round(montant * public.bc_renvoi(d) / 100.0)::int else 0 end;   -- renvoi (Respect des anciens)
          montant := least((d->>'pv')::int, montant - bloque - ancien);$q$);
  if m = n then raise exception 'patch 1'; end if; n := m;
  m := replace(n, $q$            p := public.bc_log(p, jsonb_build_object('type', 'pvmax', 'cible', jsonb_build_array(cote_cible, t), 'montant', v));
          end if;$q$, $q$            p := public.bc_log(p, jsonb_build_object('type', 'pvmax', 'cible', jsonb_build_array(cote_cible, t), 'montant', v));
          end if;
          if ancien > 0 then p := public.bc_renvoyer(p, ma_place, k, ancien, cote_cible, t); end if;$q$);
  if m = n then raise exception 'patch 2'; end if; n := m;
  m := replace(n, $q$    for e in select x from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x loop$q$,
$q$    if exists (select 1 from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x where x->>'cible' = 'ennemis2')
       and (jsonb_typeof(options->'cibles') is distinct from 'array'
            or jsonb_array_length(options->'cibles') <> least(2, public.bc_vivants(p.plateau, 1 - ma_place))
            or (select count(distinct x) from jsonb_array_elements_text(options->'cibles') x
                where x ~ '^\d+$' and coalesce(((p.plateau->(1 - ma_place)->(x::int))->>'pv')::int, 0) > 0) <> jsonb_array_length(options->'cibles')) then
      raise exception 'Choisis 2 cartes adverses différentes encore debout.';
    end if;
    for e in select x from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x loop$q$);
  if m = n then raise exception 'patch 3'; end if; n := m;
  m := replace(n, $q$cote_cible := case when cib in ('ennemi', 'ennemis', 'aleatoire')$q$, $q$cote_cible := case when cib in ('ennemi', 'ennemis', 'ennemis2', 'aleatoire')$q$);
  if m = n then raise exception 'patch 4'; end if; n := m;
  m := replace(n, $q$      elsif cib = 'aleatoire' then$q$, $q$      elsif cib = 'ennemis2' then
        cibles := array(select x::int from jsonb_array_elements_text(options->'cibles') x);
      elsif cib = 'aleatoire' then$q$);
  if m = n then raise exception 'patch 5'; end if; n := m;
  execute n;
end $$;
