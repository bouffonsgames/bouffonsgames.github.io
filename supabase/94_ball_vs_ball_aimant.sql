-- Ball vs Ball : Aimant, le 60e passif (Or). À appliquer une fois le jeu déployé.
create or replace function public.bvb_cartes_rang(t integer, r integer) returns text[]
  language sql immutable set search_path to '' as $function$
  select case
    when t = 0 and r = 0 then array['bombe', 'ballon', 'canon', 'epee', 'tourelle', 'oeil', 'puante', 'parasite', 'miroir', 'pics']
    when t = 0 and r = 1 then array['batte', 'feu', 'glace', 'blast', 'champ', 'trou_noir', 'chaos', 'eclair', 'toile', 'missile']
    when t = 0 then array['ange', 'chrono', 'roi', 'samourai', 'prisonnier']
    when r = 0 then array['epines', 'turbo', 'mini', 'gros_coeur', 'regen', 'lourde', 'stabilisateur', 'sang_froid', 'glu', 'premier_sang',
      'depart_canon', 'reveil', 'achevement', 'tueur_geants', 'opportuniste', 'sursaut', 'evasion', 'repousseur', 'mur_douillet', 'deja_pret',
      'entrainement', 'acier', 'rancune', 'collection', 'transmutation']
    when r = 1 then array['vampire', 'carapace', 'rage', 'geante', 'rebond', 'riposte', 'critique', 'recharge', 'insaisissable', 'bulle',
      'puissance', 'trois_chocs', 'coup_de_jus', 'brise_armure', 'retrecisseur', 'neige', 'elan', 'pacte', 'douleur',
      'croissance', 'moisson', 'quete', 'aimant']
    else array['echo', 'dernier_souffle', 'demesure', 'crescendo', 'prolonge', 'forme_finale', 'poupee', 'intouchable', 'copieur',
      'evolution', 'metamorphose', 'pandore'] end
$function$;
