-- Ball vs Ball : un reroll par carte, remis à neuf à chaque choix (demandé le 1er janvier 2027).
-- Avant : 3 par emplacement pour toute la partie, +1 partout pour celui qui perd la manche.
create or replace function public.bvb_relances(j jsonb) returns jsonb
 language sql immutable set search_path to ''
as $function$
  select case when jsonb_typeof(j->'relances') = 'array' then j->'relances' else '[1, 1, 1]'::jsonb end $function$;

create or replace function public.bvb_proposer(j jsonb, quoi text, t integer, r integer, interdits jsonb) returns jsonb
 language plpgsql set search_path to ''
as $function$
declare o jsonb := '[]'::jsonb; c text; k int; ou int := case when random() < 0.5 then 1 + floor(random() * 3)::int else 0 end;
begin
  for k in 1..3 loop
    c := case when quoi = 'carte' then public.bvb_tirer(j, t, r, o, '[]'::jsonb, interdits, case when k = ou then 1 else 0 end)
      when quoi = 'amelio' and k = 1 and j->'cartes'->>0 is not null and (public.bvb_niveaux(j)->>0)::int < 3 then j->'cartes'->>0
      else public.bvb_tirer_amelio(j, quoi = 'bonus', o, '[]'::jsonb) end;
    exit when c is null; o := o || to_jsonb(c);
  end loop;
  return j || jsonb_build_object('offre', o, 'vus', '[]'::jsonb, 'relances', '[1, 1, 1]'::jsonb);   -- chaque nouvelle offre : un reroll sous chaque carte
end $function$;
