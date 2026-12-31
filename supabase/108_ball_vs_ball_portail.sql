-- Ball vs Ball : nouveau pouvoir Or « Portail » (31 décembre). À appliquer APRÈS la mise en ligne du jeu : une page qui ne le connaît pas ne doit pas le recevoir.
do $m$ declare d text := pg_get_functiondef('public.bvb_cartes_rang(integer, integer)'::regprocedure);
begin
  if position('''portail''' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, '''toile'', ''missile'']', ''))) / length('''toile'', ''missile'']') <> 1 then raise exception 'Liste des pouvoirs Or introuvable'; end if;
  execute replace(d, '''toile'', ''missile'']', '''toile'', ''missile'', ''portail'']');
end $m$;
-- Les passifs qui ne changent rien au Portail (mesuré).
create or replace function public.bvb_sans_effet(passif text, avec jsonb) returns boolean language sql immutable set search_path to '' as $f$
  select coalesce(avec, '[]'::jsonb) ?| case
    when passif in ('recharge', 'crescendo', 'coup_de_jus', 'deja_pret') then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier', 'portail', 'parasite']
    when passif in ('echo', 'intouchable') then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier', 'portail']
    when passif = 'prolonge' then array['batte', 'champ', 'chaos', 'toile', 'epee', 'oeil', 'prisonnier', 'bombe', 'canon', 'tourelle', 'missile', 'roi', 'ange', 'portail']
    when passif = 'demesure' then array['portail', 'ballon', 'parasite', 'eclair', 'ange']
    when passif = 'moisson' then array['portail', 'ballon', 'trou_noir']
    when passif = 'opportuniste' then array['portail', 'bombe', 'canon', 'tourelle', 'puante', 'miroir', 'ballon', 'epee', 'oeil', 'batte', 'blast', 'champ', 'trou_noir', 'chaos', 'toile', 'missile', 'ange', 'roi', 'prisonnier']
    else array[]::text[] end
$f$;
revoke all on function public.bvb_sans_effet(text, jsonb) from public, anon, authenticated;
-- Notes des bots, en attendant de les refaire : un pouvoir moyen, dont les niveaux valent autant que ceux des autres.
insert into public.bvb_bot_notes(cle, v) values ('b:portail', 0), ('b:portail+2', 0.9), ('b:portail+3', 0.8) on conflict (cle) do nothing;
