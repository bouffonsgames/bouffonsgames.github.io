-- Ball vs Ball : un pouvoir Or de plus, l'Épée volante (epee). Rien n'est retiré : les parties en cours ne changent pas.
-- À appliquer une fois le jeu déployé avec la carte « epee » (cartes.js, simulation.js, epee.js).
do $m$
declare d text := pg_get_functiondef('public.bvb_cartes_rang(integer,integer)'::regprocedure);
begin
  if position('''epee''' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, '''chaos'', ''oeil''', ''))) / length('''chaos'', ''oeil''') <> 1 then raise exception 'Liste des pouvoirs Or introuvable'; end if;
  execute replace(d, '''chaos'', ''oeil''', '''chaos'', ''epee'', ''oeil''');
end $m$;
