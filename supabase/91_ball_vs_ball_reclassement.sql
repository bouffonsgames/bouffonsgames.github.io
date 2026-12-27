-- Ball vs Ball : nouveaux rangs des pouvoirs (classement de l'utilisateur, 27 décembre) ; Taureau, Onde de choc et Poséidon ne sont plus proposés.
-- Les parties en cours gardent leurs cartes. À appliquer une fois le jeu déployé (cartes.js). Les passifs ne changent pas.
create or replace function public.bvb_cartes_rang(t integer, r integer) returns text[]
  language sql immutable set search_path to '' as $function$
  select case
    when t = 0 and r = 0 then array['bombe', 'ballon', 'canon', 'epee', 'tourelle', 'oeil', 'puante', 'parasite', 'miroir', 'pics']
    when t = 0 and r = 1 then array['batte', 'feu', 'glace', 'blast', 'champ', 'trou_noir', 'chaos', 'eclair', 'toile', 'missile']
    when t = 0 then array['ange', 'chrono', 'roi', 'samourai', 'prisonnier']
    when r = 0 then array['epines', 'turbo', 'mini', 'gros_coeur', 'regen', 'lourde', 'stabilisateur', 'sang_froid', 'glu', 'premier_sang']
    when r = 1 then array['vampire', 'carapace', 'rage', 'geante', 'rebond', 'riposte', 'critique', 'recharge', 'explosion', 'insaisissable']
    else array['echo', 'dernier_souffle', 'demesure', 'crescendo', 'bulle'] end
$function$;
