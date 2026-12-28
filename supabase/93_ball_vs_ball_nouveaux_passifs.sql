-- Ball vs Ball : 34 nouveaux passifs, dont 11 qui grandissent ou changent d'une manche à l'autre. À appliquer une fois le jeu déployé.
-- Chaque joueur garde : cumuls {carte: nombre}, forme (passif du moment de Métamorphose), changes (ce qui vient de changer, pour l'affichage), transforme (manche déjà traitée).
-- Les parties en cours ne sont pas touchées : sans ces cartes, rien ne change pour elles.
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
      'croissance', 'moisson', 'quete']
    else array['echo', 'dernier_souffle', 'demesure', 'crescendo', 'prolonge', 'forme_finale', 'poupee', 'intouchable', 'copieur',
      'evolution', 'metamorphose', 'pandore'] end
$function$;

-- Cartes à ne pas proposer : celles qui ont besoin de temps, en Partie rapide (une seule manche) et à partir de la manche 3. En mode test, tout est proposé.
create or replace function public.bvb_interdits(mode text, manche integer, test boolean) returns jsonb
  language sql immutable set search_path to '' as $function$
  select case when coalesce(test, false) or (coalesce(mode, '') = 'classique' and coalesce(manche, 1) < 3) then '[]'::jsonb
              else '["entrainement", "acier", "rancune", "croissance", "moisson", "quete", "evolution", "metamorphose"]'::jsonb end
$function$;

-- Un passif au hasard d'un rang, que le joueur n'a pas, et qui n'est pas lui-même une carte qui se transforme.
create or replace function public.bvb_passif_hasard(r integer, sans jsonb) returns text
  language sql volatile set search_path to '' as $function$
  select x from unnest(public.bvb_cartes_rang(1, r)) x
    where not coalesce(sans, '[]'::jsonb) ? x and not public.bvb_incompatible(x, sans)
      and x not in ('pandore', 'transmutation', 'metamorphose', 'evolution') order by random() limit 1
$function$;

-- Au début du combat : Transmutation, Boîte de Pandore, Évolution, Métamorphose. Une seule fois par manche, même si elle est rejouée.
create or replace function public.bvb_transformer(j jsonb, manche integer) returns jsonb
  language plpgsql volatile set search_path to '' as $function$
declare cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); nvx jsonb; ch jsonb := '[]'::jsonb; i int; k int; c text; v text; f text := j->>'forme';
begin
  if not (cartes ?| array['transmutation', 'pandore', 'evolution', 'metamorphose']) then
    return j - 'changes';
  end if;
  if (j->>'transforme')::int = manche then return j; end if;
  nvx := public.bvb_niveaux(j);
  for i in 1 .. jsonb_array_length(cartes) - 1 loop
    if cartes->>i = 'transmutation' then
      v := public.bvb_passif_hasard(1, cartes);
      if v is not null then cartes := jsonb_set(cartes, array[i::text], to_jsonb(v)); ch := ch || jsonb_build_object('de', 'transmutation', 'vers', v); end if;
    end if;
  end loop;
  if cartes ? 'pandore' then
    for i in 1 .. jsonb_array_length(cartes) - 1 loop
      c := cartes->>i;
      if c = 'pandore' or not c = any (public.bvb_cartes_rang(1, 2)) then
        v := public.bvb_passif_hasard(2, cartes);
        if v is not null then cartes := jsonb_set(cartes, array[i::text], to_jsonb(v)); ch := ch || jsonb_build_object('de', c, 'vers', v); end if;
      end if;
    end loop;
  end if;
  if cartes ? 'evolution' then
    select (nvx->>(o - 1)::int)::int into k from jsonb_array_elements_text(cartes) with ordinality as x(z, o) where z = 'evolution';
    while k > 0 loop
      i := null;
      select (o - 1)::int into i from jsonb_array_elements_text(cartes) with ordinality as x(z, o)
        where o > 1 and z <> 'evolution' and (nvx->>(o - 1)::int)::int < 3 order by random() limit 1;
      exit when i is null;
      nvx := jsonb_set(nvx, array[i::text], to_jsonb((nvx->>i)::int + 1));
      ch := ch || jsonb_build_object('carte', cartes->>i, 'niveau', (nvx->>i)::int); k := k - 1;
    end loop;
  end if;
  if cartes ? 'metamorphose' then f := coalesce(public.bvb_passif_hasard(2, cartes || case when f is null then '[]'::jsonb else to_jsonb(f) end || '["copieur"]'::jsonb), f); end if;
  return j || jsonb_build_object('cartes', cartes, 'niveaux', nvx, 'changes', ch, 'transforme', manche) || case when f is null then '{}'::jsonb else jsonb_build_object('forme', f) end;
end $function$;

-- Fin de manche : les compteurs montent. compte : ce que le combat a compté pour ce joueur (chocs, coups du pouvoir), borné.
create or replace function public.bvb_cumuler(j jsonb, compte jsonb, perdu boolean) returns jsonb
  language sql immutable set search_path to '' as $function$
  select j || jsonb_build_object('cumuls', coalesce(j->'cumuls', '{}'::jsonb) || coalesce((
    select jsonb_object_agg(c, coalesce((j->'cumuls'->>c)::int, 0) + case
        when c in ('entrainement', 'croissance') then 1
        when c = 'rancune' then case when perdu then 1 else 0 end
        else case when jsonb_typeof(compte->c) = 'number' then least(500, greatest(0, floor((compte->>c)::numeric)))::int else 0 end end)
      from jsonb_array_elements_text(coalesce(j->'cartes', '[]'::jsonb)) c
      where c in ('entrainement', 'croissance', 'rancune', 'acier', 'moisson', 'quete')), '{}'::jsonb))
$function$;
revoke all on function public.bvb_interdits(text, integer, boolean), public.bvb_passif_hasard(integer, jsonb), public.bvb_transformer(jsonb, integer), public.bvb_cumuler(jsonb, jsonb, boolean) from public, anon, authenticated;

-- Branchement dans les fonctions existantes : chaque morceau remplacé doit exister exactement une fois (ou le nombre indiqué), sinon tout est annulé.
do $maj$
declare r record; d text;
begin
  for r in select * from (values
    (1, 'bvb_combat', $a$then j || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int, n)) else j end order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);$a$,
      $b$then j || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int, n)) else j end order by o)
    into p.joueurs from (select public.bvb_transformer(e, p.manche) as j, o from jsonb_array_elements(p.joueurs) with ordinality as y(e, o)) x;$b$, 1),
    (2, 'bvb_fin_manche', $a$  p.historique := coalesce(p.historique, '[]'::jsonb) || jsonb_build_object('manche', p.manche, 'gagnant', g, 'classement', cl,$a$,
      $b$  select jsonb_agg(public.bvb_cumuler(j, p.resultat->'cumuls'->((j->>'place')::int), (j->>'place')::int <> g) order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
  p.resultat := p.resultat - 'cumuls';
  p.historique := coalesce(p.historique, '[]'::jsonb) || jsonb_build_object('manche', p.manche, 'gagnant', g, 'classement', cl,$b$, 1),
    (3, 'bvb_ouvrir_choix', $a$public.bvb_offre_partie(1, p.mode_test, p.rang_choix, coalesce(j->'cartes', '[]'::jsonb))$a$,
      $b$public.bvb_offre_partie(1, p.mode_test, p.rang_choix, coalesce(j->'cartes', '[]'::jsonb) || public.bvb_interdits(p.mode, p.manche, p.mode_test))$b$, 1),
    (4, 'ball_vs_ball', $a$from (select j, row_number() over$a$, $b$from (select j - 'cumuls' - 'forme' - 'changes' - 'transforme' as j, row_number() over$b$, 1),
    (5, 'ball_vs_ball', $a$(p.rangs->>(jsonb_array_length(j->'cartes') + 1))::int, (j->'cartes') || to_jsonb(essai))$a$,
      $b$(p.rangs->>(jsonb_array_length(j->'cartes') + 1))::int, (j->'cartes') || to_jsonb(essai) || public.bvb_interdits(p.mode, p.manche, p.mode_test))$b$, 1),
    (6, 'ball_vs_ball', $a$coalesce(moi_j->'cartes', '[]'::jsonb) || coalesce(moi_j->'offre', '[]'::jsonb))$a$,
      $b$coalesce(moi_j->'cartes', '[]'::jsonb) || coalesce(moi_j->'offre', '[]'::jsonb) || public.bvb_interdits(p.mode, p.manche, p.mode_test))$b$, 2),
    (7, 'ball_vs_ball', $a$'duree', options->'duree', 'manche', p.manche);$a$,
      $b$'duree', options->'duree', 'manche', p.manche) || case when p.mode = 'classique' and jsonb_typeof(options->'cumuls') = 'array' then jsonb_build_object('cumuls', options->'cumuls') else '{}'::jsonb end;$b$, 1),
    (8, 'ball_vs_ball', $a$                            else j - 'depart' - 'pret' end order by o)$a$, $b$                            else j - 'depart' - 'pret' - 'transforme' - 'forme' - 'changes' end order by o)$b$, 1)
  ) as x(n, f, avant, apres, fois) order by n loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = r.f;
    if (length(d) - length(replace(d, r.avant, ''))) / length(r.avant) <> r.fois then raise exception 'Morceau % introuvable dans %', r.n, r.f; end if;
    execute replace(d, r.avant, r.apres);
  end loop;
end $maj$;
