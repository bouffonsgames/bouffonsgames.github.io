-- Ball vs Ball : un pouvoir Or de plus, la Batte (batte). Rien n'est retiré : les parties en cours ne changent pas.
-- À appliquer une fois le jeu déployé avec la carte « batte » (cartes.js, simulation.js, batte.js).
do $m$
declare d text := pg_get_functiondef('public.bvb_cartes_rang(integer,integer)'::regprocedure);
begin
  if position('''batte''' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, '''epee'', ''oeil''', ''))) / length('''epee'', ''oeil''') <> 1 then raise exception 'Liste des pouvoirs Or introuvable'; end if;
  execute replace(d, '''epee'', ''oeil''', '''epee'', ''batte'', ''oeil''');
end $m$;
