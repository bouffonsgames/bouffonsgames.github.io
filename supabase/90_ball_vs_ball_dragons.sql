-- Ball vs Ball : le Pyromane devient le Dragon de feu et passe d'Argent à Or. Son identifiant reste « feu » (et « glace » pour le Dragon de glace) : les parties en cours ne changent pas.
-- À appliquer une fois le jeu déployé avec dragon.js.
do $m$
declare d text := pg_get_functiondef('public.bvb_cartes_rang(integer,integer)'::regprocedure);
begin
  if position('''feu'', ''glace''' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, '''taureau'', ''feu'', ''bombe''', ''))) / length('''taureau'', ''feu'', ''bombe''') <> 1 then raise exception 'Liste des pouvoirs Argent introuvable'; end if;
  if (length(d) - length(replace(d, '''blast'', ''glace''', ''))) / length('''blast'', ''glace''') <> 1 then raise exception 'Liste des pouvoirs Or introuvable'; end if;
  execute replace(replace(d, '''taureau'', ''feu'', ''bombe''', '''taureau'', ''bombe'''), '''blast'', ''glace''', '''blast'', ''feu'', ''glace''');
end $m$;
