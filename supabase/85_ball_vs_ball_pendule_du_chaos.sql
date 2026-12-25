-- Ball vs Ball : le Pendule du chaos (chaos) remplace le Téléporteur (teleporteur) parmi les pouvoirs Or.
-- Les parties déjà commencées gardent leur Téléporteur : le jeu sait toujours le jouer (carte « retiree » dans cartes.js), il n'est juste plus proposé.
do $m$
declare d text := pg_get_functiondef('public.bvb_cartes_rang(integer,integer)'::regprocedure);
begin
  if (length(d) - length(replace(d, '''teleporteur''', ''))) / length('''teleporteur''') <> 1 then raise exception 'Téléporteur introuvable'; end if;
  execute replace(d, '''teleporteur''', '''chaos''');
end $m$;
