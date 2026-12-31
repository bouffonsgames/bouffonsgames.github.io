-- Ball vs Ball : le Miroir est devenu « Reflets » (31 décembre) ; ses copies blessent, donc Moissonneur lui sert : on peut de nouveau le proposer.
create or replace function public.bvb_sans_effet(passif text, avec jsonb) returns boolean language sql immutable set search_path to '' as $f$
  select coalesce(avec, '[]'::jsonb) ?| case
    when passif in ('recharge', 'crescendo', 'coup_de_jus', 'deja_pret') then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier', 'parasite']
    when passif in ('echo', 'intouchable') then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier']
    when passif = 'prolonge' then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier', 'bombe', 'canon', 'tourelle', 'missile', 'roi', 'ange']
    when passif = 'demesure' then array['ballon', 'parasite', 'eclair', 'ange']
    when passif = 'moisson' then array['ballon', 'trou_noir']
    when passif = 'opportuniste' then array['bombe', 'canon', 'tourelle', 'puante', 'miroir', 'ballon', 'epee', 'oeil', 'batte', 'blast', 'champ', 'trou_noir', 'chaos', 'toile', 'missile', 'ange', 'roi', 'prisonnier']
    else array[]::text[] end
$f$;
revoke all on function public.bvb_sans_effet(text, jsonb) from public, anon, authenticated;
