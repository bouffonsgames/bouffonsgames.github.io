-- Ball vs Ball : on ne propose plus un passif qui ne change rien au pouvoir du joueur (demandé le 30 décembre).
-- Liste mesurée : 25 pouvoirs × 60 passifs × 3 niveaux, le même combat avec et sans le passif. bvb_incompatible sert à tous les tirages : draft, reroll, manches 2 et 4, choix automatique, bots, Transmutation, Pandore, Métamorphose.
create or replace function public.bvb_sans_effet(passif text, avec jsonb) returns boolean language sql immutable set search_path to '' as $f$
  select coalesce(avec, '[]'::jsonb) ?| case
    when passif in ('recharge', 'crescendo', 'coup_de_jus', 'deja_pret') then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier', 'parasite']
    when passif in ('echo', 'intouchable') then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier']
    when passif = 'prolonge' then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier', 'bombe', 'canon', 'tourelle', 'missile', 'roi', 'ange']
    when passif = 'demesure' then array['ballon', 'parasite', 'eclair', 'ange']
    when passif = 'moisson' then array['miroir', 'ballon', 'trou_noir']
    when passif = 'opportuniste' then array['bombe', 'canon', 'tourelle', 'puante', 'miroir', 'ballon', 'epee', 'oeil', 'batte', 'blast', 'champ', 'trou_noir', 'chaos', 'toile', 'missile', 'ange', 'roi', 'prisonnier']
    else array[]::text[] end
$f$;
revoke all on function public.bvb_sans_effet(text, jsonb) from public, anon, authenticated;
create or replace function public.bvb_incompatible(c text, avec jsonb) returns boolean language sql immutable set search_path to '' as $f$
  select (c = 'geante' and coalesce(avec, '[]'::jsonb) ? 'mini') or (c = 'mini' and coalesce(avec, '[]'::jsonb) ? 'geante') or public.bvb_sans_effet(c, avec)
$f$;
