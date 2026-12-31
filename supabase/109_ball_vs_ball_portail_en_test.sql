-- Ball vs Ball : Portail n'est pas encore équilibré, il n'est plus proposé à personne (ni joueurs, ni bots).
-- Seul le compte de la simulation (bvb_tirage_permis) le voit. Pour le sortir : relancer 108 (la première partie) et vider BVB.EN_TEST dans cartes.js.
do $m$ declare d text := pg_get_functiondef('public.bvb_cartes_rang(integer, integer)'::regprocedure);
begin
  if position('''portail''' in d) = 0 then return; end if;
  if position(', ''portail'']' in d) = 0 then raise exception 'Liste des pouvoirs Or introuvable'; end if;
  execute replace(d, ', ''portail'']', ']');
end $m$;
