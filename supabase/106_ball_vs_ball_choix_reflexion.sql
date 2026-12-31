-- Ball vs Ball : les choix de cartes, version « réflexion » (31 décembre, demandé).
-- Toujours 3 cartes à chaque choix. Un bouton reroll sous chacune : 3 utilisations par emplacement pour toute la partie (j.relances), +1 partout quand on perd une manche.
-- Tours de passif (2ᵉ passif du départ, manches 2 et 4) : 1 fois sur 2, une des 3 cartes améliore un passif déjà pris (+1 niveau, à tous les tours). Une carte de l'offre qu'on possède déjà est une amélioration.
-- Manches 3 et 5, et bonus du vainqueur : 3 améliorations au hasard parmi ses cartes.
-- j.extra : améliorations prises pendant le départ (3 choix faits = cartes + extra). j.vus : cartes déjà vues à ce choix, pour ne pas les revoir tout de suite.
create or replace function public.bvb_nb_choix(j jsonb) returns int language sql immutable set search_path to '' as $f$
  select jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) + coalesce((j->>'extra')::int, 0) $f$;
create or replace function public.bvb_relances(j jsonb) returns jsonb language sql immutable set search_path to '' as $f$
  select case when jsonb_typeof(j->'relances') = 'array' then j->'relances' else '[3, 3, 3]'::jsonb end $f$;

-- Une carte pour un emplacement. montre : les autres cartes affichées ; vus : à éviter si possible ; chance : d'avoir une amélioration.
create or replace function public.bvb_tirer(j jsonb, t int, r int, montre jsonb, vus jsonb, interdits jsonb, chance float8) returns text language plpgsql set search_path to '' as $f$
declare c text; cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); nvx jsonb := public.bvb_niveaux(j); rr int := coalesce(r, 1);
begin
  if t = 1 and random() < chance and not exists (select 1 from jsonb_array_elements_text(montre) m where cartes ? m) then
    select x into c from jsonb_array_elements_text(cartes) with ordinality as y(x, o) where o > 1 and (nvx->>(o - 1)::int)::int < 3 and not vus ? x order by random() limit 1;
    if c is not null then return c; end if;
  end if;
  select x into c from (select x, 0 as k from unnest(public.bvb_cartes_rang(t, rr)) x union all select x, 1 from unnest(public.bvb_cartes_rang(t, 1)) x where rr <> 1) z
    where not (cartes || montre || interdits) ? x and not public.bvb_incompatible(x, cartes || montre) order by (vus ? x), k, random() limit 1;
  return c;
end $f$;
-- Une amélioration pour un emplacement (manches 3 et 5 ; bonus : pas le pouvoir).
create or replace function public.bvb_tirer_amelio(j jsonb, bonus boolean, montre jsonb, vus jsonb) returns text language sql volatile set search_path to '' as $f$
  select x from jsonb_array_elements_text(coalesce(j->'cartes', '[]'::jsonb)) with ordinality as y(x, o)
    where (o > 1 or not bonus) and (public.bvb_niveaux(j)->>(o - 1)::int)::int < 3 and not montre ? x order by (vus ? x), random() limit 1 $f$;
-- Les 3 cartes d'un nouveau choix. quoi : 'carte' (t = 0 pouvoir, 1 passif), 'amelio' ou 'bonus'.
create or replace function public.bvb_proposer(j jsonb, quoi text, t int, r int, interdits jsonb) returns jsonb language plpgsql set search_path to '' as $f$
declare o jsonb := '[]'::jsonb; c text; k int; ou int := case when random() < 0.5 then 1 + floor(random() * 3)::int else 0 end;
begin
  for k in 1..3 loop
    c := case when quoi = 'carte' then public.bvb_tirer(j, t, r, o, '[]'::jsonb, interdits, case when k = ou then 1 else 0 end) else public.bvb_tirer_amelio(j, quoi = 'bonus', o, '[]'::jsonb) end;
    exit when c is null; o := o || to_jsonb(c);
  end loop;
  return j || jsonb_build_object('offre', o, 'vus', '[]'::jsonb);
end $f$;
-- Reroll d'un seul emplacement (0 à 2). Renvoie j inchangé s'il n'y a rien d'autre à proposer.
create or replace function public.bvb_relancer(j jsonb, k int, quoi text, t int, r int, interdits jsonb) returns jsonb language plpgsql set search_path to '' as $f$
declare o jsonb := coalesce(j->'offre', '[]'::jsonb); vus jsonb := coalesce(j->'vus', '[]'::jsonb) || (o->k); c text; rel jsonb := public.bvb_relances(j);
begin
  c := case when quoi = 'carte' then public.bvb_tirer(j, t, r, o - k, vus, interdits || (o->k), 0.35) else public.bvb_tirer_amelio(j || jsonb_build_object('offre', null), quoi = 'bonus', o, vus) end;
  if c is null then return j; end if;
  return j || jsonb_build_object('offre', jsonb_set(o, array[k::text], to_jsonb(c)), 'vus', vus, 'relances', jsonb_set(rel, array[k::text], to_jsonb((rel->>k)::int - 1)));
end $f$;
-- Prendre une carte : nouvelle, ou +1 niveau si on l'a déjà.
create or replace function public.bvb_prendre(j jsonb, c text) returns jsonb language plpgsql immutable set search_path to '' as $f$
declare cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); nvx jsonb := public.bvb_niveaux(j); i int; av int; ap int;
begin
  if cartes ? c then
    select (o - 1)::int into i from jsonb_array_elements_text(cartes) with ordinality as x(z, o) where z = c limit 1;
    av := (nvx->>i)::int; ap := least(3, av + 1);
    return j || jsonb_build_object('niveaux', jsonb_set(nvx, array[i::text], to_jsonb(ap)), 'extra', coalesce((j->>'extra')::int, 0) + 1, 'offre', '[]'::jsonb, 'vus', '[]'::jsonb,
      'dernier_choix', jsonb_build_object('type', 'amelioration', 'carte', c, 'niveau', ap, 'de', av));
  end if;
  return j || jsonb_build_object('cartes', cartes || to_jsonb(c), 'niveaux', nvx || '1'::jsonb, 'offre', '[]'::jsonb, 'vus', '[]'::jsonb, 'dernier_choix', jsonb_build_object('type', 'passif', 'carte', c, 'niveau', 1));
end $f$;

create or replace function public.bvb_draft_fini(joueurs jsonb) returns boolean language sql immutable set search_path to '' as $f$
  select not exists (select 1 from jsonb_array_elements(joueurs) j where not coalesce((j->>'sac')::boolean, false) and not coalesce((j->>'pret')::boolean, false) and public.bvb_nb_choix(j) < 3) $f$;
create or replace function public.bvb_apres_choix(j jsonb) returns jsonb language sql volatile set search_path to '' as $f$
  select case
    when j->>'etape' = 'bonus' then j || jsonb_build_object('choix_fait', true, 'etape', null, 'gagnant_manche', false)
    when coalesce((j->>'gagnant_manche')::boolean, false)
         and exists (select 1 from jsonb_array_elements(public.bvb_niveaux(j)) with ordinality as x(v, o) where o > 1 and (v #>> '{}')::int < 3)
      then public.bvb_proposer(j || jsonb_build_object('choix_fait', false, 'etape', 'bonus', 'premier_choix', j->'dernier_choix'), 'bonus', 1, 1, '[]'::jsonb)
    else j || jsonb_build_object('choix_fait', true) end $f$;

-- ------------------------------------------------------------ Choix automatiques (temps écoulé) et bots
create or replace function public.bvb_choix_seul(j jsonb, manche integer, rang integer) returns jsonb language plpgsql set search_path to '' as $f$
declare c text; q jsonb := j; passif boolean := public.bvb_calendrier(manche) = 'passif'; r int := case when public.bvb_calendrier(manche) = 'passif' then coalesce(rang, 1) else 0 end;
begin
  if coalesce((j->>'choix_fait')::boolean, false) then return j; end if;
  if jsonb_array_length(coalesce(q->'offre', '[]'::jsonb)) = 0 then q := public.bvb_proposer(q, case when passif then 'carte' else 'amelio' end, 1, r, '[]'::jsonb); end if;
  select x into c from jsonb_array_elements_text(q->'offre') x order by random() limit 1;
  if c is null then return j || jsonb_build_object('offre', '[]'::jsonb, 'choix_fait', true); end if;
  q := public.bvb_prendre(q, c); return q || jsonb_build_object('choix_fait', true, 'dernier_choix', (q->'dernier_choix') || '{"auto": true}'::jsonb);
end $f$;
create or replace function public.bvb_choix_auto(j jsonb, manche integer, rang integer) returns jsonb language plpgsql set search_path to '' as $f$
declare r jsonb := j; c text;
begin
  if coalesce((j->>'choix_fait')::boolean, false) then return j; end if;
  if (j->>'bot')::boolean and j ? 'elo' then return public.bvb_bot_choix(j, manche, rang); end if;
  if j->>'etape' is distinct from 'bonus' then r := public.bvb_apres_choix(public.bvb_choix_seul(j, manche, rang)); end if;
  if coalesce((r->>'choix_fait')::boolean, false) then return r; end if;
  if jsonb_array_length(coalesce(r->'offre', '[]'::jsonb)) = 0 then r := public.bvb_proposer(r, 'bonus', 1, 1, '[]'::jsonb); end if;
  select x into c from jsonb_array_elements_text(r->'offre') x order by random() limit 1;
  if c is not null then r := public.bvb_prendre(r, c); r := r || jsonb_build_object('dernier_choix', (r->'dernier_choix') || '{"auto": true}'::jsonb); end if;
  return public.bvb_apres_choix(r);
end $f$;
create or replace function public.bvb_completer(j jsonb, rangs jsonb) returns jsonb language plpgsql set search_path to '' as $f$
declare q jsonb := j; t int; c text;
begin
  if (j->>'bot')::boolean and j ? 'elo' then return public.bvb_bot_build(j, rangs); end if;
  while public.bvb_nb_choix(q) < 3 loop
    t := public.bvb_nb_choix(q);
    if jsonb_array_length(coalesce(q->'offre', '[]'::jsonb)) = 0 then q := public.bvb_proposer(q, 'carte', least(t, 1), (rangs->>t)::int, '[]'::jsonb); end if;
    select x into c from jsonb_array_elements_text(q->'offre') x order by random() limit 1;
    q := public.bvb_prendre(q, c);
  end loop;
  return q || '{"offre": [], "dernier_choix": null}'::jsonb;
end $f$;
-- Ce qu'une carte de l'offre rapporte au bot. 0,4 : ce que vaut une carte de plus (mesuré : au tour Argent ou Or, un nouveau passif vaut +1 niveau ; au tour Prismatique, il vaut un peu plus).
create or replace function public.bvb_bot_valeur(j jsonb, c text, adv text) returns float8 language plpgsql stable set search_path to '' as $f$
declare cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); i int; n int; m int;
begin
  if not cartes ? c then return public.bvb_bot_note(c, 1, cartes, adv) + case when jsonb_array_length(cartes) = 0 then 0 else 0.4 end; end if;
  select (o - 1)::int into i from jsonb_array_elements_text(cartes) with ordinality as x(z, o) where z = c limit 1;
  n := (public.bvb_niveaux(j)->>i)::int; m := least(3, n + 1);
  if i = 0 then return public.bvb_bot_niv(c, m) - public.bvb_bot_niv(c, n); end if;
  return public.bvb_bot_note(c, m, cartes, adv) - public.bvb_bot_note(c, n, cartes, adv);
end $f$;
-- Un choix de bot : il relance ses moins bonnes cartes (en gardant des rerolls pour la suite), puis choisit. s : justesse.
create or replace function public.bvb_bot_tour(j jsonb, quoi text, t int, r int, interdits jsonb, s float8, adv text) returns jsonb language plpgsql set search_path to '' as $f$
declare q jsonb := j; av jsonb; seuil float8; mieux float8; k int; essai int; c text;
begin
  if jsonb_array_length(coalesce(q->'offre', '[]'::jsonb)) = 0 then q := public.bvb_proposer(q, quoi, t, r, interdits); end if;
  if jsonb_array_length(q->'offre') = 0 then return null; end if;
  if quoi = 'carte' then
    select avg(v) + 0.9 * coalesce(stddev_pop(v), 0) into seuil from (select public.bvb_bot_valeur(q, x, adv) v from unnest(public.bvb_cartes_rang(t, r)) x where not (coalesce(q->'cartes', '[]'::jsonb) || interdits) ? x and not public.bvb_incompatible(x, coalesce(q->'cartes', '[]'::jsonb))) z;
  else
    select max(public.bvb_bot_valeur(q, x, adv)) - 0.03 into seuil from jsonb_array_elements_text(q->'cartes') with ordinality as y(x, o) where (o > 1 or quoi <> 'bonus') and (public.bvb_niveaux(q)->>(o - 1)::int)::int < 3;
  end if;
  for essai in 1..3 loop
    if s <= 0 then exit when random() >= 0.3;
    else
      select max(public.bvb_bot_valeur(q, x, adv)) into mieux from jsonb_array_elements_text(q->'offre') x;
      exit when mieux >= seuil or random() >= greatest(0.3, least(1, s / 3));
    end if;
    select (o - 1)::int into k from jsonb_array_elements_text(q->'offre') with ordinality as y(x, o) where (public.bvb_relances(q)->>(o - 1)::int)::int > 0
      order by case when s <= 0 then random() else public.bvb_bot_valeur(q, x, adv) end limit 1;
    exit when k is null;
    av := q; q := public.bvb_relancer(q, k, quoi, t, r, interdits); exit when q = av;
  end loop;
  select x into c from jsonb_array_elements_text(q->'offre') x order by s * public.bvb_bot_valeur(q, x, adv) - ln(-ln(random() * 0.999998 + 0.000001)) desc limit 1;
  return public.bvb_prendre(q, c);
end $f$;
create or replace function public.bvb_bot_build(j jsonb, rangs jsonb) returns jsonb language plpgsql set search_path to '' as $f$
declare q jsonb := j; t int; s float8 := public.bvb_bot_justesse((j->>'elo')::numeric);
begin
  while public.bvb_nb_choix(q) < 3 loop
    t := public.bvb_nb_choix(q); q := public.bvb_bot_tour(q || '{"offre": []}'::jsonb, 'carte', least(t, 1), (rangs->>t)::int, '[]'::jsonb, s, null);
  end loop;
  return q || '{"offre": [], "dernier_choix": null}'::jsonb;
end $f$;
create or replace function public.bvb_bot_choix(j jsonb, manche integer, rang integer) returns jsonb language plpgsql set search_path to '' as $f$
declare s float8 := public.bvb_bot_justesse((j->>'elo')::numeric); adv text := case when public.bvb_bot_justesse((j->>'elo')::numeric) >= 1 then j->>'adv' end; r jsonb := j; q jsonb; quoi text; tour int;
begin
  for tour in 1..2 loop   -- son choix, puis le bonus s'il a gagné la manche
    if coalesce((r->>'choix_fait')::boolean, false) then return r; end if;
    quoi := case when r->>'etape' = 'bonus' then 'bonus' when public.bvb_calendrier(manche) = 'passif' then 'carte' else 'amelio' end;
    q := public.bvb_bot_tour(r, quoi, 1, coalesce(rang, 1), public.bvb_interdits('classique', manche, false), s, adv);
    if q is null then return r || jsonb_build_object('choix_fait', true, 'etape', null); end if;
    r := public.bvb_apres_choix(q);
  end loop;
  return r || jsonb_build_object('choix_fait', true, 'etape', null);
end $f$;

create or replace function public.bvb_ouvrir_choix(p public.bvb_parties) returns public.bvb_parties language plpgsql set search_path to '' as $f$
declare role text := public.bvb_calendrier(p.manche);
begin
  p.rang_choix := case when role = 'passif' then public.bvb_rang_tour() end;
  select jsonb_agg(case when coalesce((z.j->>'test')::boolean, false) then public.bvb_choix_auto(z.j || jsonb_build_object('adv', (select e->'cartes'->>0 from jsonb_array_elements(p.joueurs) e where e->>'id' <> z.j->>'id' limit 1)), p.manche, p.rang_choix) else z.j end order by z.o)
    into p.joueurs
    from (select o, y.j || jsonb_build_object('choix_fait', jsonb_array_length(y.j->'offre') = 0) as j from (
            select o, public.bvb_proposer(j || jsonb_build_object('niveaux', public.bvb_niveaux(j), 'dernier_choix', null, 'premier_choix', null, 'etape', null, 'bonus', 0,
                'relances', (select jsonb_agg(least(3, (v #>> '{}')::int + coalesce((j->>'bonus')::int, 0)) order by w) from jsonb_array_elements(public.bvb_relances(j)) with ordinality as a(v, w)),
                'gagnant_manche', p.bonus_vainqueur and coalesce((j->>'place')::int = (p.resultat->>'gagnant')::int, false)),
              case when role = 'passif' then 'carte' else 'amelio' end, 1, coalesce(p.rang_choix, 1), public.bvb_interdits(p.mode, p.manche, false)) as j
            from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)) y) z;
  p.statut := 'choix'; p.debut := null; p.fin_phase := now() + interval '34 seconds';
  p.dernier_evenement := case when role = 'passif' then 'Manche ' || p.manche || ' : un nouveau passif, ou une amélioration !' else 'Manche ' || p.manche || ' : améliorez une carte !' end;
  if not exists (select 1 from jsonb_array_elements(p.joueurs) j where not coalesce((j->>'choix_fait')::boolean, false)) then p := public.bvb_ouvrir_placement(p); end if;
  return p;
end $f$;

-- ------------------------------------------------------------ Actions des joueurs, et ce que voit l'adversaire
do $maj$
declare d text; r record; i int; k int;
begin
  for r in select * from (values
    ('public.bvb_masquer(public.bvb_parties,jsonb)', '''avance'', jsonb_array_length(coalesce(j->''cartes'', ''[]''::jsonb))', '''avance'', public.bvb_nb_choix(j)'),
    ('public.bvb_masquer(public.bvb_parties,jsonb)', 'jsonb_agg((j - ''offre'' - ''dernier_choix'' - ''premier_choix'')', 'jsonb_agg((j - ''offre'' - ''dernier_choix'' - ''premier_choix'' - ''vus'' - ''extra'')'),
    ('public.bvb_abandon(public.bvb_parties,uuid)', 'jsonb_array_length(coalesce(j->''cartes'', ''[]''::jsonb)) < 3', 'public.bvb_nb_choix(j) < 3'),
    ('public.ball_vs_ball(text,text,jsonb)', '''bonus'', 0, ''rerolls'', 1,', '''bonus'', 0,'),
    ('public.ball_vs_ball(text,text,jsonb)', '- ''transforme'' as j', '- ''transforme'' - ''relances'' - ''extra'' - ''vus'' - ''rerolls'' as j')
  ) as v(f, a, b) loop
    d := pg_get_functiondef(r.f::regprocedure);
    if (length(d) - length(replace(d, r.a, ''))) / length(r.a) <> 1 then raise exception 'Texte introuvable dans % : %', r.f, r.a; end if;
    execute replace(d, r.a, r.b);
  end loop;
  d := pg_get_functiondef('public.ball_vs_ball(text,text,jsonb)'::regprocedure);
  for r in select * from (values
    ('  elsif action = ''choisir'' and p.statut = ''draft'' then', '  elsif action = ''pret'' then', $n$  elsif action = 'choisir' and p.statut = 'draft' then
    if ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    n := public.bvb_nb_choix(moi_j); if n >= 3 then raise exception 'Tu as déjà fait tes 3 choix.'; end if;
    essai := options->>'carte';
    if essai is null or not (coalesce(moi_j->'offre', '[]'::jsonb) ? essai) then raise exception 'Cette carte n''est pas proposée.'; end if;
    moi_j := public.bvb_prendre(moi_j, essai) || '{"dernier_choix": null}'::jsonb;
    if n < 2 then moi_j := public.bvb_proposer(moi_j, 'carte', 1, (p.rangs->>(n + 1))::int, public.bvb_interdits(p.mode, p.manche, false)); end if;
    select jsonb_agg(case when j->>'id' = moi::text then moi_j else j end order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if public.bvb_draft_fini(p.joueurs) then p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !'; end if;

  elsif action in ('choisir', 'ameliorer') and p.statut = 'choix' then   -- entre les manches : une des 3 cartes proposées
    if ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    if coalesce((moi_j->>'choix_fait')::boolean, false) then raise exception 'Tu as déjà choisi.'; end if;
    essai := options->>'carte';
    if essai is null or not (coalesce(moi_j->'offre', '[]'::jsonb) ? essai) then raise exception 'Cette carte n''est pas proposée.'; end if;
    moi_j := public.bvb_apres_choix(public.bvb_prendre(moi_j, essai));
    select jsonb_agg(case when j->>'id' = moi::text then moi_j else j end order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if moi_j->>'etape' = 'bonus' then p.fin_phase := greatest(p.fin_phase, now() + interval '15 seconds'); end if;
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where not coalesce((j->>'choix_fait')::boolean, false)) then
      p := public.bvb_ouvrir_placement(p); p.dernier_evenement := 'Manche ' || p.manche || ' : choisissez votre départ !';
    end if;

$n$),
    ('  elsif action = ''ameliorer'' then', '  elsif action = ''placer'' then', $n$  elsif action = 'reroll' then   -- une autre carte à la place de celle-ci (options.place : 0 à 2)
    if coalesce(options->>'place', '') !~ '^[012]$' then raise exception 'Le jeu a changé : recharge la page.'; end if;
    if ma_place is null or p.statut not in ('draft', 'choix') then raise exception 'Ce n''est pas le moment.'; end if;
    i := (options->>'place')::int; n := public.bvb_nb_choix(moi_j);
    if i >= jsonb_array_length(coalesce(moi_j->'offre', '[]'::jsonb)) or (p.statut = 'choix' and coalesce((moi_j->>'choix_fait')::boolean, false)) then raise exception 'Ce n''est pas le moment.'; end if;
    if (public.bvb_relances(moi_j)->>i)::int < 1 then raise exception 'Plus de reroll pour cette carte.'; end if;
    nvx := public.bvb_relancer(moi_j, i, case when p.statut = 'draft' or (public.bvb_calendrier(p.manche) = 'passif' and moi_j->>'etape' is distinct from 'bonus') then 'carte' when moi_j->>'etape' = 'bonus' then 'bonus' else 'amelio' end,
      case when p.statut = 'draft' and n = 0 then 0 else 1 end, case when p.statut = 'draft' then (p.rangs->>n)::int else coalesce(p.rang_choix, 1) end, public.bvb_interdits(p.mode, p.manche, false));
    if nvx = moi_j then raise exception 'Il n''y a pas d''autre carte à proposer.'; end if;
    select jsonb_agg(case when j->>'id' = moi::text then nvx else j end order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);

$n$)
  ) as v(a, b, n) loop
    i := strpos(d, r.a); k := strpos(d, r.b);
    if i = 0 or k <= i then raise exception 'Bloc introuvable dans ball_vs_ball : %', r.a; end if;
    d := left(d, i - 1) || r.n || substr(d, k);
  end loop;
  -- L'ancien choix de passif entre les manches est remplacé ci-dessus : on enlève le doublon.
  i := strpos(d, '  elsif action = ''choisir'' and p.statut = ''choix'' then'); if i > 0 then k := i + strpos(substr(d, i + 10), E'\n  elsif action = ') + 10; d := left(d, i - 1) || substr(d, k); end if;
  execute d;
end $maj$;
do $droits$ declare f text; begin
  foreach f in array array['bvb_nb_choix(jsonb)', 'bvb_relances(jsonb)', 'bvb_tirer(jsonb,int,int,jsonb,jsonb,jsonb,float8)', 'bvb_tirer_amelio(jsonb,boolean,jsonb,jsonb)', 'bvb_proposer(jsonb,text,int,int,jsonb)', 'bvb_relancer(jsonb,int,text,int,int,jsonb)', 'bvb_prendre(jsonb,text)', 'bvb_bot_valeur(jsonb,text,text)', 'bvb_bot_tour(jsonb,text,int,int,jsonb,float8,text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; end loop; end $droits$;
