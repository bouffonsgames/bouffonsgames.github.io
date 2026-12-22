-- Ball vs Ball : compte à rebours de 3 secondes avant le combat (1,5 s avant). Les parties en cours ne changent pas.
create or replace function public.bvb_combat(p public.bvb_parties) returns public.bvb_parties language plpgsql set search_path = '' as $$
declare n int := jsonb_array_length(p.joueurs);
begin
  select jsonb_agg(case when (j->>'place') is not null and j->'depart' is null then j || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int, n)) else j end order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
  p.statut := 'combat'; p.debut := now() + interval '3 seconds';
  -- contre une cible, l'entraînement n'a pas de fin
  p.fin_phase := case when p.joueurs @> '[{"sac": true}]'::jsonb then null else now() + interval '5 minutes' end;
  p.dernier_evenement := 'Combat !';
  return p;
end $$;
