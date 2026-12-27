-- Ball vs Ball : un pouvoir Prismatique de plus, le Prisonnier (prisonnier). Rien n'est retiré : les parties en cours ne changent pas.
-- À appliquer une fois le jeu déployé avec la carte « prisonnier » (cartes.js, simulation.js, prisonnier.js).
do $m$
declare d text := pg_get_functiondef('public.bvb_cartes_rang(integer,integer)'::regprocedure);
begin
  if position('''prisonnier''' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, '''samourai'', ''poseidon''', ''))) / length('''samourai'', ''poseidon''') <> 1 then raise exception 'Liste des pouvoirs Prismatiques introuvable'; end if;
  execute replace(d, '''samourai'', ''poseidon''', '''samourai'', ''poseidon'', ''prisonnier''');
end $m$;
