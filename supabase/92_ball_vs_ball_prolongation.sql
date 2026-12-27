-- Ball vs Ball : Explosion finale n'est plus proposée, Bouclier bulle passe en Or, et Prolongation (prolonge) arrive en Prismatique.
-- Les parties en cours gardent leurs cartes. À appliquer une fois le jeu déployé.
create or replace function public.bvb_cartes_rang(t integer, r integer) returns text[]
  language sql immutable set search_path to '' as $function$
  select case
    when t = 0 and r = 0 then array['bombe', 'ballon', 'canon', 'epee', 'tourelle', 'oeil', 'puante', 'parasite', 'miroir', 'pics']
    when t = 0 and r = 1 then array['batte', 'feu', 'glace', 'blast', 'champ', 'trou_noir', 'chaos', 'eclair', 'toile', 'missile']
    when t = 0 then array['ange', 'chrono', 'roi', 'samourai', 'prisonnier']
    when r = 0 then array['epines', 'turbo', 'mini', 'gros_coeur', 'regen', 'lourde', 'stabilisateur', 'sang_froid', 'glu', 'premier_sang']
    when r = 1 then array['vampire', 'carapace', 'rage', 'geante', 'rebond', 'riposte', 'critique', 'recharge', 'insaisissable', 'bulle']
    else array['echo', 'dernier_souffle', 'demesure', 'crescendo', 'prolonge'] end
$function$;
