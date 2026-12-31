-- Ball vs Ball : aux manches 3 et 5, le pouvoir est toujours la première des 3 cartes à améliorer (tant qu'il n'est pas au niveau 3) ; les deux autres restent au hasard.
-- Le bonus du vainqueur ne change pas : passifs seulement.
create or replace function public.bvb_proposer(j jsonb, quoi text, t int, r int, interdits jsonb) returns jsonb language plpgsql set search_path to '' as $f$
declare o jsonb := '[]'::jsonb; c text; k int; ou int := case when random() < 0.5 then 1 + floor(random() * 3)::int else 0 end;
begin
  for k in 1..3 loop
    c := case when quoi = 'carte' then public.bvb_tirer(j, t, r, o, '[]'::jsonb, interdits, case when k = ou then 1 else 0 end)
      when quoi = 'amelio' and k = 1 and j->'cartes'->>0 is not null and (public.bvb_niveaux(j)->>0)::int < 3 then j->'cartes'->>0
      else public.bvb_tirer_amelio(j, quoi = 'bonus', o, '[]'::jsonb) end;
    exit when c is null; o := o || to_jsonb(c);
  end loop;
  return j || jsonb_build_object('offre', o, 'vus', '[]'::jsonb);
end $f$;
