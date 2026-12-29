-- Ball vs Ball : les bots du classé, réglage par l'Elo et branchements (suite de 98).
-- Justesse de ses choix selon son Elo (mesurée en faisant jouer les bots entre eux) : 0 = au hasard, négatif = il préfère les mauvaises cartes, 20 = presque jamais d'erreur.
create or replace function public.bvb_bot_justesse(elo numeric) returns double precision language sql immutable set search_path to '' as $f$
  select case when elo <= 530 then -4.0 when elo >= 2000 then 20.0 else (select s0 + (s1 - s0) * (elo - e0) / (e1 - e0) from (values (530, 745, -4.0, -1.5), (745, 845, -1.5, -0.7), (845, 970, -0.7, 0.0), (970, 1125, 0.0, 0.5), (1125, 1265, 0.5, 1.0), (1265, 1440, 1.0, 1.8), (1440, 1715, 1.8, 3.0), (1715, 1875, 3.0, 6.0), (1875, 2000, 6.0, 20.0)) t(e0, e1, s0, s1) where elo >= e0 and elo < e1) end $f$;
create or replace function public.bvb_bot_adversaire(elo_joueur int) returns jsonb language plpgsql set search_path to '' as $f$
declare x int := greatest(530, least(2000, elo_joueur + round(random() * 150 - 75)::int)); noms text[];
begin
  noms := case when x < 700 then array['Patate', 'Zigoto', 'Bidouille', 'Flagada', 'Pantoufle', 'Gribouille'] when x < 1000 then array['Boulon', 'Pépin', 'Ricochet', 'Cahuète', 'Bricole', 'Pistache']
    when x < 1300 then array['Rafale', 'Domino', 'Mistral', 'Pixel', 'Tornado', 'Jojo'] when x < 1600 then array['Vortex', 'Falcon', 'Nova', 'Cobalt', 'Mamba', 'Rocket']
    when x < 1850 then array['Titan', 'Onyx', 'Maestro', 'Spectre', 'Raptor', 'Vega'] else array['Omega', 'Zénith', 'Kaiser', 'Oracle', 'Infini', 'Goliath'] end;
  return jsonb_build_object('pseudo', noms[1 + floor(random() * cardinality(noms))::int], 'elo', x);
end $f$;
revoke all on function public.bvb_bot_justesse(numeric), public.bvb_bot_adversaire(int) from public, anon, authenticated;
-- Branchements : le bot remplace le hasard dans les fonctions existantes. Les billes test ne changent pas.
do $maj$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.bvb_completer(jsonb,jsonb)'::regprocedure);
  if d not like '%bvb_bot_build%' then
    a := E'begin\n  while jsonb_array_length(cartes) < 3 loop'; if strpos(d, a) = 0 then raise exception 'bvb_completer a changé'; end if;
    execute replace(d, a, E'begin\n  if (j->>''bot'')::boolean and j ? ''elo'' then return public.bvb_bot_build(j, rangs); end if;\n  while jsonb_array_length(cartes) < 3 loop');
  end if;
  d := pg_get_functiondef('public.bvb_choix_auto(jsonb,integer,integer)'::regprocedure);
  if d not like '%bvb_bot_choix%' then
    a := E'  if j->>''etape'' is distinct from ''bonus'' then r :='; if strpos(d, a) = 0 then raise exception 'bvb_choix_auto a changé'; end if;
    execute replace(d, a, E'  if (j->>''bot'')::boolean and j ? ''elo'' then return public.bvb_bot_choix(j, manche, rang); end if;\n' || a);
  end if;
  d := pg_get_functiondef('public.bvb_ouvrir_choix(public.bvb_parties)'::regprocedure);
  if d not like '%''adv''%' then
    a := 'then public.bvb_choix_auto(z.j, p.manche, p.rang_choix)'; if strpos(d, a) = 0 then raise exception 'bvb_ouvrir_choix a changé'; end if;
    execute replace(d, a, 'then public.bvb_choix_auto(z.j || jsonb_build_object(''adv'', (select e->''cartes''->>0 from jsonb_array_elements(p.joueurs) e where e->>''id'' <> z.j->>''id'' limit 1)), p.manche, p.rang_choix)');
  end if;
  -- Elo : échelle élargie (de 500 à 2000), 60 points en jeu.
  d := pg_get_functiondef('public.bvb_noter_elo(public.bvb_parties,boolean)'::regprocedure);
  if d not like '%1200.0%' then
    if strpos(d, 'round(32 *') = 0 or strpos(d, '/ 400.0') = 0 then raise exception 'bvb_noter_elo a changé'; end if;
    execute replace(replace(d, 'round(32 *', 'round(60 *'), '/ 400.0', '/ 1200.0');
  end if;
  -- Un bot proche de l'Elo du joueur, avec un nom.
  d := pg_get_functiondef('public.bvb_classe(text)'::regprocedure);
  if d not like '%bvb_bot_adversaire%' then
    a := '''pseudo'', mon_pseudo, ''avatar'', mon_avatar)'; b := '''pseudo'', ''Bot'', ''test'', true, ''bot'', true, ''elo'', 1000)';
    if strpos(d, a) = 0 or strpos(d, b) = 0 then raise exception 'bvb_classe a changé'; end if;
    d := replace(replace(d, a, '''pseudo'', mon_pseudo, ''avatar'', mon_avatar, ''elo'', e.elo)'), b, '''test'', true, ''bot'', true) || public.bvb_bot_adversaire(e.elo)');
    execute d;
  end if;
  -- Une nouvelle partie classée passe toujours par bvb_classe, pour tirer un nouveau bot.
  d := pg_get_functiondef('public.bvb_suivre_classe()'::regprocedure);
  if d not like '%Relance%' then
    a := E'    new.elo := null;'; if strpos(d, a) = 0 then raise exception 'bvb_suivre_classe a changé'; end if;
    execute replace(d, a, E'    raise exception ''Relance une partie depuis « Classé » (recharge la page si besoin).'';');
  end if;
end $maj$;
