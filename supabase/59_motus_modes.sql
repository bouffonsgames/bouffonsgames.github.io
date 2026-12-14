-- Motus : nouvelles règles au choix dans le salon.
-- * regle « classique » : le premier qui trouve gagne la manche (comme avant), en N manches gagnantes.
-- * regle « points »    : 1er 10 pts, 2e 8, 3e 6, 4e 5, 5e 4… + 1 pt par ligne pas utilisée.
--                         Après le premier qui trouve, les autres ont 45 s. Partie en 3, 5 ou 7 manches.
-- * regle « royale »    : battle royale, chacun sa grille ; à chaque manche le moins bon est éliminé.
-- * regle « impose »    : le premier qui trouve choisit le mot de la manche suivante et la regarde sans jouer.
--                         Lui gagne 2 × le nombre moyen d'essais des autres (12 max), ou perd 5 pts si personne ne trouve.
-- * sabotage (oui/non)  : le premier qui trouve gagne un sabotage pour la manche suivante, à lancer sur un adversaire :
--                         « jaune » (ses 2 prochains essais sans lettres jaunes), « essai » (un essai en moins), « gel » (10 s sans jouer).
-- * theme               : tous, ou une liste de mots (public.mo_themes).
-- En fin de manche, toutes les grilles (avec les lettres) sont lisibles via public.motus_grilles.

alter table public.mo_parties add column if not exists sabotage jsonb, add column if not exists imposeur uuid;
alter table public.mo_parties drop constraint if exists mo_parties_statut_check;
alter table public.mo_parties add constraint mo_parties_statut_check check (statut in ('salon', 'jeu', 'fin_manche', 'choix_mot', 'finie'));
alter table public.mo_secrets add column if not exists prochain text;

create table if not exists public.mo_themes (theme text not null, mot text not null, primary key (theme, mot));
alter table public.mo_themes enable row level security;

-- La partie est-elle terminée (à appeler en fin de manche) ?
create or replace function public.mo_finie(p public.mo_parties) returns boolean language sql stable set search_path = '' as $$
  select case coalesce(p.reglages->>'regle', 'classique')
    when 'classique' then (select max(x) from unnest(p.scores) x) >= coalesce((p.reglages->>'objectif')::int, 3) or p.manche >= 15
    when 'royale' then (select count(*) from jsonb_array_elements(p.joueurs) j where not coalesce((j->>'elimine')::boolean, false)) <= 1 or p.manche >= 20
    else p.manche >= coalesce((p.reglages->>'manches')::int, 5)
  end
$$;

create or replace function public.mo_nouvelle_manche(p public.mo_parties) returns public.mo_parties
language plpgsql security definer set search_path = '' as $function$
declare
  s public.mo_secrets; lg int; fixe int := coalesce((p.reglages->>'longueur')::int, 0); m text; eq jsonb := '[]'::jsonb; e jsonb; i int;
  th text := coalesce(p.reglages->>'theme', 'tous');
begin
  select * into s from public.mo_secrets where partie_id = p.id;
  lg := coalesce(nullif(fixe, 0), 5 + floor(random() * 2)::int);
  if s.prochain is not null then
    m := s.prochain;
  elsif th <> 'tous' then
    select t.mot into m from public.mo_themes t where t.theme = th and (fixe = 0 or length(t.mot) = fixe)
      and not t.mot = any(coalesce(s.deja, '{}')) order by random() limit 1;
    if m is null then
      select t.mot into m from public.mo_themes t where t.theme = th and (fixe = 0 or length(t.mot) = fixe) order by random() limit 1;
    end if;
    if m is null then select t.mot into m from public.mo_themes t where t.theme = th order by random() limit 1; end if;
  end if;
  if m is null then
    select mot into m from public.mo_solutions where longueur = lg and not mot = any(coalesce(s.deja, '{}')) order by random() limit 1;
    if m is null then select mot into m from public.mo_solutions where longueur = lg order by random() limit 1; end if;
  end if;
  lg := length(m);
  update public.mo_secrets set mot = m, prochain = null, deja = (deja || m)[greatest(1, cardinality(deja) - 60):] where partie_id = p.id;

  if p.reglages->>'mode' = 'duo' then
    for i in 0..(select max((j->>'equipe')::int) from jsonb_array_elements(p.joueurs) j) loop
      select jsonb_agg(j->>'id' order by o) into e from jsonb_array_elements(p.joueurs) with ordinality t(j, o) where (j->>'equipe')::int = i;
      eq := eq || jsonb_build_object('joueurs', e, 'couleurs', '[]'::jsonb, 'essayeurs', '[]'::jsonb, 'tour', (p.manche) % 2,
                                     'trouve', false, 'fini', false, 'max', 6);
    end loop;
  else
    -- Chacun sa grille ; un joueur éliminé (battle royale) ou qui a imposé le mot regarde la manche.
    select jsonb_agg(jsonb_build_object('joueurs', jsonb_build_array(j->>'id'), 'couleurs', '[]'::jsonb, 'essayeurs', '[]'::jsonb, 'tour', 0,
             'trouve', false, 'max', 6,
             'fini', coalesce((j->>'elimine')::boolean, false) or (j->>'id') = coalesce(p.imposeur::text, ''),
             'spectateur', case when coalesce((j->>'elimine')::boolean, false) then 'elimine'
                                when (j->>'id') = p.imposeur::text then 'impose' end) order by o)
      into eq from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
  end if;
  p.equipes := eq;
  p.manche := p.manche + 1;
  for i in 0..jsonb_array_length(eq) - 1 loop
    insert into public.mo_grilles (partie_id, manche, equipe, joueurs)
      values (p.id, p.manche, i, array(select jsonb_array_elements_text(eq->i->'joueurs'))::uuid[])
      on conflict (partie_id, manche, equipe) do update set essais = '{}', joueurs = excluded.joueurs;
  end loop;
  p.lettre := left(m, 1); p.longueur := lg; p.gagnant := null; p.mot_revele := null;
  p.statut := 'jeu';
  p.debut := now() + interval '2 seconds';
  p.fin_phase := p.debut + interval '100 years';   -- pas de limite de temps tant que personne n'a trouvé
  p.dernier_evenement := 'Manche ' || p.manche || ' : un mot de ' || lg || ' lettres en ' || p.lettre || '.'
    || case when p.imposeur is not null then ' Mot choisi par '
         || coalesce((select j->>'pseudo' from jsonb_array_elements(p.joueurs) j where j->>'id' = p.imposeur::text), '?') || '.' else '' end;
  return p;
end $function$;

-- Fin de manche : points, éliminations, sabotage gagné, mot imposé.
create or replace function public.mo_cloturer(p public.mo_parties) returns public.mo_parties
language plpgsql security definer set search_path = '' as $function$
declare
  m text; regle text := coalesce(p.reglages->>'regle', 'classique');
  n int := jsonb_array_length(p.equipes);
  gains int[] := array_fill(0, array[jsonb_array_length(p.equipes)]);
  bareme int[] := '{10,8,6,5,4,3,2,1}';
  premier int; nb_trouve int; nb_joue int; e jsonb; i int; lignes int; ix int; moy numeric;
  elimines int[] := '{}'; qmin int; vivants int;
begin
  select mot into m from public.mo_secrets where partie_id = p.id;
  select o - 1 into premier from jsonb_array_elements(p.equipes) with ordinality t(x, o) where (x->>'rang')::int = 1;
  select count(*) filter (where (x->>'trouve')::boolean), count(*) filter (where x->>'spectateur' is null)
    into nb_trouve, nb_joue from jsonb_array_elements(p.equipes) x;

  if regle = 'classique' then
    if premier is not null then gains[premier + 1] := 1; end if;
  else
    for i in 0..n - 1 loop
      e := p.equipes->i;
      if (e->>'trouve')::boolean then
        lignes := jsonb_array_length(e->'couleurs');
        gains[i + 1] := coalesce(bareme[(e->>'rang')::int], 1) + greatest(0, 6 - lignes);
      end if;
    end loop;
    if regle = 'impose' and p.imposeur is not null then
      select o - 1 into ix from jsonb_array_elements(p.equipes) with ordinality t(x, o) where x->'joueurs' @> to_jsonb(p.imposeur::text);
      if ix is not null then
        if nb_trouve = 0 then gains[ix + 1] := -5;
        else
          select avg(case when (x->>'trouve')::boolean then jsonb_array_length(x->'couleurs') else 7 end) into moy
            from jsonb_array_elements(p.equipes) x where x->>'spectateur' is null;
          gains[ix + 1] := least(12, round(2 * coalesce(moy, 0)))::int;
        end if;
      end if;
    end if;
  end if;

  if regle = 'royale' then
    -- Le moins bon est éliminé : si tout le monde a trouvé, le plus lent ; sinon, parmi ceux qui n'ont pas trouvé,
    -- celui dont la meilleure ligne est la moins bonne (2 pts par lettre bien placée, 1 par lettre mal placée ; ex æquo éliminés ensemble).
    if nb_joue > 1 then
      if nb_trouve = nb_joue then
        select array_agg(o - 1) into elimines from jsonb_array_elements(p.equipes) with ordinality t(x, o)
          where x->>'spectateur' is null and (x->>'rang')::int = (select max((y->>'rang')::int) from jsonb_array_elements(p.equipes) y);
      else
        with q as (
          select o - 1 k, coalesce((select max(2 * (length(c) - length(replace(c, 'R', ''))) + (length(c) - length(replace(c, 'J', ''))))
                                    from jsonb_array_elements_text(x->'couleurs') c), 0) qualite
          from jsonb_array_elements(p.equipes) with ordinality t(x, o)
          where x->>'spectateur' is null and not (x->>'trouve')::boolean)
        select array_agg(k) into elimines from q where qualite = (select min(qualite) from q);
        if nb_trouve = 0 and cardinality(elimines) = nb_joue then elimines := '{}'; end if;
      end if;
    end if;
    select jsonb_agg(case when (o - 1) = any(coalesce(elimines, '{}'))
                       then j || jsonb_build_object('elimine', true, 'elimine_manche', p.manche) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
    -- Score du battle royale : nombre de manches survécues.
    for i in 0..n - 1 loop
      if (p.equipes->i)->>'spectateur' is null and not i = any(coalesce(elimines, '{}')) then p.scores[i + 1] := p.scores[i + 1] + 1; end if;
    end loop;
  else
    for i in 0..n - 1 loop p.scores[i + 1] := p.scores[i + 1] + gains[i + 1]; end loop;
  end if;

  p.gagnant := premier; p.mot_revele := m;
  p.historique := p.historique || jsonb_build_object('manche', p.manche, 'mot', m, 'gagnant', premier, 'gains', to_jsonb(gains),
    'elimines', to_jsonb(coalesce(elimines, '{}')), 'imposeur', p.imposeur,
    'essais', (select coalesce(jsonb_agg(jsonb_array_length(x->'couleurs')), '[]'::jsonb) from jsonb_array_elements(p.equipes) x));

  -- Sabotage pour la manche suivante.
  p.sabotage := case when coalesce((p.reglages->>'sabotage')::boolean, true) and regle <> 'impose' and premier is not null
                     then jsonb_build_object('manche', p.manche + 1, 'equipe', premier, 'utilise', false) end;

  if regle = 'impose' and premier is not null and not public.mo_finie(p) then
    p.imposeur := ((p.equipes->premier)->'joueurs'->>0)::uuid;
    p.statut := 'choix_mot';
    p.fin_phase := now() + interval '40 seconds';
  else
    p.imposeur := null;
    p.statut := 'fin_manche';
    p.fin_phase := now() + case when n > 1 then interval '11 seconds' else interval '6 seconds' end;
  end if;
  return p;
end $function$;

create or replace function public.motus(action text, p_code text default null, options jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  moi uuid := auth.uid();
  mon_pseudo text;
  p public.mo_parties;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; couleurs text; e jsonb; mon_eq int; nb_eq int; i int; liste jsonb; mot text; max_j int; regle text; fixe int;
begin
  select pseudo into mon_pseudo from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    loop
      essai := '';
      for k in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.mo_parties (code, hote, joueurs, dernier_evenement, reglages)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'equipe', 0)), mon_pseudo || ' a créé la partie.',
                  '{"mode": "solo", "longueur": 0, "objectif": 3, "regle": "classique", "manches": 5, "sabotage": true, "theme": "tous"}'::jsonb)
          returning * into p;
        insert into public.mo_secrets (partie_id) values (p.id);
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  select * into p from public.mo_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;
  max_j := case when p.reglages->>'mode' = 'duo' then 10 else 8 end;
  regle := coalesce(p.reglages->>'regle', 'classique');

  if action = 'rejoindre' then
    if p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then return to_jsonb(p); end if;
    if p.statut <> 'salon' then raise exception 'La partie a déjà commencé.'; end if;
    if jsonb_array_length(p.joueurs) >= max_j then raise exception 'La partie est pleine.'; end if;
    select min(k) into i from generate_series(0, 4) k
      where (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'equipe')::int = k) < 2;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'equipe', coalesce(i, 0));
    p.dernier_evenement := mon_pseudo || ' a rejoint.';

  elsif not p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then
    raise exception 'Tu ne joues pas dans cette partie.';

  elsif action = 'quitter' then
    if p.statut not in ('salon', 'finie') then raise exception 'On ne quitte pas une partie en cours.'; end if;
    select coalesce(jsonb_agg(j), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) j where j->>'id' <> moi::text;
    if jsonb_array_length(liste) = 0 then delete from public.mo_parties where id = p.id; return '{}'::jsonb; end if;
    p.joueurs := liste;
    if p.hote = moi then p.hote := (liste->0->>'id')::uuid; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action = 'configurer' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte règle la partie.'; end if;
    regle := case when options->>'regle' in ('classique', 'points', 'royale', 'impose') then options->>'regle' else regle end;
    -- Battle royale et mot imposé : chacun sa grille.
    essai := case when regle in ('royale', 'impose') then 'solo'
                  when options->>'mode' in ('solo', 'duo') then options->>'mode' else coalesce(p.reglages->>'mode', 'solo') end;
    if essai = 'duo' and jsonb_array_length(p.joueurs) > 10 then raise exception 'Les équipes de 2 se jouent à 10 joueurs maximum.'; end if;
    if essai = 'duo' and coalesce(p.reglages->>'mode', 'solo') <> 'duo' then
      select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(((o - 1) / 2)::int)) order by o) into p.joueurs
        from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
    end if;
    p.reglages := jsonb_build_object(
      'mode', essai,
      'regle', regle,
      'longueur', case when (options->>'longueur')::int in (0, 5, 6) then (options->>'longueur')::int else coalesce((p.reglages->>'longueur')::int, 0) end,
      'objectif', case when (options->>'objectif')::int in (1, 2, 3) then (options->>'objectif')::int else coalesce((p.reglages->>'objectif')::int, 3) end,
      'manches', case when (options->>'manches')::int in (3, 5, 7) then (options->>'manches')::int else coalesce((p.reglages->>'manches')::int, 5) end,
      'sabotage', case when options ? 'sabotage' then coalesce((options->>'sabotage')::boolean, true) else coalesce((p.reglages->>'sabotage')::boolean, true) end,
      'theme', case when options->>'theme' = 'tous' or exists (select 1 from public.mo_themes t where t.theme = options->>'theme') then options->>'theme'
                    else coalesce(p.reglages->>'theme', 'tous') end);

  elsif action = 'melanger' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte fait les équipes.'; end if;
    select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(((rn - 1) / 2)::int))) into p.joueurs
      from (select j, row_number() over (order by random()) rn from jsonb_array_elements(p.joueurs) j) t;
    p.dernier_evenement := 'Équipes mélangées !';

  elsif action = 'changer_equipe' then
    if p.statut <> 'salon' or p.reglages->>'mode' <> 'duo' then raise exception 'Pas d''équipes à changer.'; end if;
    select (j->>'equipe')::int into mon_eq from jsonb_array_elements(p.joueurs) j where j->>'id' = moi::text;
    if options ? 'equipe' then
      i := (options->>'equipe')::int;
      if i is null or i < 0 or i > 4 then raise exception 'Équipe inconnue.'; end if;
      if (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'equipe')::int = i and j->>'id' <> moi::text) >= 2 then
        raise exception 'Cette équipe est complète.';
      end if;
    else
      select k into i from generate_series(1, 4) s, lateral (select (mon_eq + s) % 5 k) x
        where (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'equipe')::int = x.k) < 2 order by s limit 1;
      if i is null then raise exception 'Toutes les équipes sont complètes.'; end if;
    end if;
    select jsonb_agg(case when j->>'id' = moi::text then jsonb_set(j, '{equipe}', to_jsonb(i)) else j end) into p.joueurs
      from jsonb_array_elements(p.joueurs) j;

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' then
      if p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
      select jsonb_agg(j - 'gagne' - 'elimine' - 'elimine_manche') into p.joueurs from jsonb_array_elements(p.joueurs) j;
      p.statut := 'salon'; p.manche := 0; p.equipes := '[]'::jsonb; p.historique := '[]'::jsonb; p.scores := '{}';
      p.lettre := null; p.longueur := null; p.mot_revele := null; p.fin_phase := null; p.sabotage := null; p.imposeur := null;
      p.dernier_evenement := 'Nouvelle partie : en attente de l''hôte.';
    else
      if p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
      if regle in ('royale', 'impose') and jsonb_array_length(p.joueurs) < 2 then
        raise exception 'Il faut au moins 2 joueurs pour ce mode.';
      end if;
      if p.reglages->>'mode' = 'duo' then
        select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(r - 1)) order by o) into p.joueurs from (
          select j, o, dense_rank() over (order by (j->>'equipe')::int) r from jsonb_array_elements(p.joueurs) with ordinality t(j, o)) x;
        nb_eq := jsonb_array_length(p.joueurs) / 2;
        if jsonb_array_length(p.joueurs) < 4 or jsonb_array_length(p.joueurs) % 2 = 1
           or exists (select 1 from jsonb_array_elements(p.joueurs) j group by j->>'equipe' having count(*) <> 2) then
          raise exception 'Il faut des équipes de 2 joueurs (au moins 2 équipes).';
        end if;
        p.scores := array_fill(0, array[nb_eq]);
      else
        p.scores := array_fill(0, array[jsonb_array_length(p.joueurs)]);
      end if;
      select jsonb_agg(j - 'gagne' - 'elimine' - 'elimine_manche') into p.joueurs from jsonb_array_elements(p.joueurs) j;
      p.manche := 0; p.historique := '[]'::jsonb; p.numero := p.numero + 1; p.sabotage := null; p.imposeur := null;
      update public.mo_secrets set prochain = null where partie_id = p.id;
      delete from public.mo_grilles where partie_id = p.id;
      p := public.mo_nouvelle_manche(p);
    end if;

  elsif action = 'proposer' then
    if p.statut <> 'jeu' then raise exception 'Pas de manche en cours.'; end if;
    if now() < p.debut - interval '300 milliseconds' then raise exception 'Attends le top départ !'; end if;
    if now() > p.fin_phase + interval '1 second' then raise exception 'Temps écoulé !'; end if;
    select o - 1 into mon_eq from jsonb_array_elements(p.equipes) with ordinality t(eqx, o) where eqx->'joueurs' @> to_jsonb(moi::text);
    e := p.equipes->mon_eq;
    if e->>'spectateur' is not null then raise exception 'Tu regardes cette manche.'; end if;
    if (e->>'trouve')::boolean or (e->>'fini')::boolean then raise exception 'Ta grille est terminée.'; end if;
    if e ? 'gel' and now() < (e->>'gel')::timestamptz then raise exception 'Ton clavier est gelé !'; end if;
    if e->'joueurs'->>((e->>'tour')::int % jsonb_array_length(e->'joueurs')) <> moi::text then raise exception 'C''est au tour de ton coéquipier.'; end if;
    essai := upper(translate(btrim(coalesce(options->>'mot', '')), 'àáâäãåçéèêëíìîïñóòôöõúùûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'));
    if essai !~ '^[A-Z]+$' or length(essai) <> p.longueur then raise exception 'Le mot doit faire % lettres.', p.longueur; end if;
    if left(essai, 1) <> p.lettre then raise exception 'Le mot doit commencer par %.', p.lettre; end if;
    if exists (select 1 from public.mo_grilles g where g.partie_id = p.id and g.manche = p.manche and g.equipe = mon_eq and essai = any(g.essais)) then
      raise exception 'Mot déjà proposé.';
    end if;
    select s.mot into mot from public.mo_secrets s where s.partie_id = p.id;
    couleurs := public.mo_couleurs(essai, mot);
    -- Sabotage « jaune » : les lettres mal placées ne s'affichent pas.
    if coalesce((e->>'brouille')::int, 0) > 0 and essai <> mot then
      couleurs := replace(couleurs, 'J', '.');
      e := e || jsonb_build_object('brouille', (e->>'brouille')::int - 1,
                                   'brouillees', coalesce(e->'brouillees', '[]'::jsonb) || to_jsonb(jsonb_array_length(e->'couleurs')));
    end if;
    update public.mo_grilles set essais = essais || essai where partie_id = p.id and manche = p.manche and equipe = mon_eq;
    e := jsonb_set(e, '{couleurs}', (e->'couleurs') || to_jsonb(couleurs));
    e := jsonb_set(e, '{essayeurs}', (e->'essayeurs') || to_jsonb(moi::text));
    e := jsonb_set(e, '{tour}', to_jsonb((e->>'tour')::int + 1));
    if essai = mot then
      e := e || jsonb_build_object('trouve', true,
        'rang', 1 + (select count(*) from jsonb_array_elements(p.equipes) x where (x->>'trouve')::boolean));
    elsif jsonb_array_length(e->'couleurs') >= coalesce((e->>'max')::int, 6) then
      e := jsonb_set(e, '{fini}', 'true');
    end if;
    p.equipes := jsonb_set(p.equipes, array[mon_eq::text], e);
    if essai = mot and regle = 'classique' then
      p := public.mo_cloturer(p);
      p.dernier_evenement := mon_pseudo || ' a trouvé le mot !';
    elsif not exists (select 1 from jsonb_array_elements(p.equipes) x where not (x->>'trouve')::boolean and not (x->>'fini')::boolean) then
      p := public.mo_cloturer(p);
      p.dernier_evenement := case when exists (select 1 from jsonb_array_elements(p.equipes) x where (x->>'trouve')::boolean)
                                  then 'Tout le monde a fini !' else 'Personne n''a trouvé.' end;
    elsif essai = mot and (e->>'rang')::int = 1 then
      p.fin_phase := least(p.fin_phase, now() + interval '45 seconds');
      p.dernier_evenement := mon_pseudo || ' a trouvé en premier ! 45 s pour les autres.';
    elsif essai = mot then
      p.dernier_evenement := mon_pseudo || ' a trouvé !';
    else
      p.dernier_evenement := null;
    end if;

  elsif action = 'saboter' then
    if p.statut <> 'jeu' or p.sabotage is null or (p.sabotage->>'manche')::int <> p.manche or coalesce((p.sabotage->>'utilise')::boolean, false) then
      raise exception 'Pas de sabotage disponible.';
    end if;
    if now() < p.debut then raise exception 'Attends le top départ !'; end if;
    select o - 1 into mon_eq from jsonb_array_elements(p.equipes) with ordinality t(eqx, o) where eqx->'joueurs' @> to_jsonb(moi::text);
    if mon_eq is distinct from (p.sabotage->>'equipe')::int then raise exception 'Ce sabotage n''est pas à toi.'; end if;
    i := (options->>'cible')::int;
    if i is null or i < 0 or i >= jsonb_array_length(p.equipes) or i = mon_eq then raise exception 'Choisis un adversaire.'; end if;
    e := p.equipes->i;
    if (e->>'trouve')::boolean or (e->>'fini')::boolean then raise exception 'Cet adversaire a déjà fini sa grille.'; end if;
    if options->>'type' = 'jaune' then
      e := e || jsonb_build_object('brouille', 2);
    elsif options->>'type' = 'essai' then
      if jsonb_array_length(e->'couleurs') >= coalesce((e->>'max')::int, 6) - 1 then
        raise exception 'Il en est déjà à son dernier essai : choisis un autre sabotage.';
      end if;
      e := e || jsonb_build_object('max', coalesce((e->>'max')::int, 6) - 1);
    elsif options->>'type' = 'gel' then
      e := e || jsonb_build_object('gel', now() + interval '10 seconds');
    else
      raise exception 'Sabotage inconnu.';
    end if;
    p.equipes := jsonb_set(p.equipes, array[i::text], e);
    p.sabotage := p.sabotage || jsonb_build_object('utilise', true, 'cible', i, 'type', options->>'type', 'par', moi, 'quand', now());
    p.dernier_evenement := mon_pseudo || ' sabote ' ||
      (select string_agg(j->>'pseudo', ' & ') from jsonb_array_elements(p.joueurs) j where e->'joueurs' @> to_jsonb(j->>'id')) || ' !';

  elsif action = 'imposer' then
    if p.statut <> 'choix_mot' or p.imposeur is distinct from moi then raise exception 'Ce n''est pas à toi de choisir le mot.'; end if;
    essai := upper(translate(btrim(coalesce(options->>'mot', '')), 'àáâäãåçéèêëíìîïñóòôöõúùûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'));
    fixe := coalesce((p.reglages->>'longueur')::int, 0);
    if essai !~ '^[A-Z]{5,8}$' then raise exception 'Le mot doit faire de 5 à 8 lettres, sans espace.'; end if;
    if fixe > 0 and length(essai) <> fixe then raise exception 'Le mot doit faire % lettres.', fixe; end if;
    if exists (select 1 from public.mo_secrets s where s.partie_id = p.id and essai = any(s.deja)) then raise exception 'Ce mot est déjà sorti.'; end if;
    update public.mo_secrets set prochain = essai where partie_id = p.id;
    p := public.mo_nouvelle_manche(p);

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase + interval '1 second' then return to_jsonb(p); end if;
    if p.statut = 'jeu' then
      p := public.mo_cloturer(p);
      p.dernier_evenement := 'Temps écoulé !';
    elsif p.statut = 'choix_mot' then
      p.imposeur := null;   -- pas de mot choisi à temps : mot au hasard, tout le monde joue
      p := public.mo_nouvelle_manche(p);
    elsif p.statut = 'fin_manche' then
      if public.mo_finie(p) then
        select max(x) into i from unnest(p.scores) x;
        select jsonb_agg(jsonb_set(j, '{gagne}', to_jsonb(jsonb_array_length(p.joueurs) > 1 and
          p.scores[1 + (select o - 1 from jsonb_array_elements(p.equipes) with ordinality t(x, o) where x->'joueurs' @> to_jsonb(j->>'id'))] = i)))
          into p.joueurs from jsonb_array_elements(p.joueurs) j;
        p.statut := 'finie'; p.fin_phase := null; p.sabotage := null;
        p.dernier_evenement := 'Partie terminée !';
      else
        p := public.mo_nouvelle_manche(p);
      end if;
    else
      return to_jsonb(p);
    end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.mo_parties set
    hote = p.hote, statut = p.statut, reglages = p.reglages, joueurs = p.joueurs, equipes = p.equipes, scores = p.scores, manche = p.manche,
    lettre = p.lettre, longueur = p.longueur, gagnant = p.gagnant, mot_revele = p.mot_revele, debut = p.debut, fin_phase = p.fin_phase,
    historique = p.historique, dernier_evenement = p.dernier_evenement, numero = p.numero, sabotage = p.sabotage, imposeur = p.imposeur,
    version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $function$;

-- Grilles complètes (avec les lettres) d'une manche terminée, pour l'animation de fin de manche.
-- Pendant la manche, seuls ceux qui la regardent (éliminés, auteur du mot imposé) y ont accès.
create or replace function public.motus_grilles(p_code text, p_manche int)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare p public.mo_parties; moi uuid := auth.uid();
begin
  select * into p from public.mo_parties where code = upper(btrim(p_code)) order by maj_le desc limit 1;
  if not found or not p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then raise exception 'Partie introuvable.'; end if;
  if p_manche > p.manche or (p_manche = p.manche and p.statut = 'jeu'
     and not exists (select 1 from jsonb_array_elements(p.equipes) x where x->'joueurs' @> to_jsonb(moi::text) and x->>'spectateur' is not null)) then
    raise exception 'Manche en cours.';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('equipe', g.equipe, 'essais', g.essais) order by g.equipe)
    from public.mo_grilles g where g.partie_id = p.id and g.manche = p_manche), '[]'::jsonb);
end $function$;
revoke all on function public.motus_grilles(text, int) from public, anon;
grant execute on function public.motus_grilles(text, int) to authenticated;
revoke all on function public.mo_cloturer(public.mo_parties) from public, anon, authenticated;
revoke all on function public.mo_finie(public.mo_parties) from public, anon, authenticated;
insert into public.mo_themes (theme, mot) values ('bouffe','ABRICOT'),('bouffe','ANANAS'),('bouffe','AVOCAT'),('bouffe','BACON'),('bouffe','BAGUETTE'),('bouffe','BANANE'),('bouffe','BEIGNET'),('bouffe','BEURRE'),('bouffe','BISCUIT'),('bouffe','BONBON'),('bouffe','BOULETTE'),('bouffe','BRIOCHE'),('bouffe','BROCOLI'),('bouffe','BURGER'),('bouffe','CAROTTE'),('bouffe','CERISE'),('bouffe','CHOCOLAT'),('bouffe','CHORBA'),('bouffe','CHOUX'),('bouffe','CHURROS'),('bouffe','CITRON'),('bouffe','COOKIE'),('bouffe','COUSCOUS'),('bouffe','CREME'),('bouffe','CREPE'),('bouffe','CURRY'),('bouffe','DONUT'),('bouffe','EPICE'),('bouffe','FONDUE'),('bouffe','FRAISE'),('bouffe','FRITE'),('bouffe','FROMAGE'),('bouffe','GATEAU'),('bouffe','GAUFRE'),('bouffe','GLACE'),('bouffe','GRATIN'),('bouffe','HUILE'),('bouffe','JAMBON'),('bouffe','KEBAB'),('bouffe','KETCHUP'),('bouffe','LASAGNE'),('bouffe','MACARON'),('bouffe','MANGUE'),('bouffe','MELON'),('bouffe','MERGUEZ'),('bouffe','MOUTARDE'),('bouffe','MUFFIN'),('bouffe','NOUILLE'),('bouffe','NUGGET'),('bouffe','OIGNON'),('bouffe','OLIVE'),('bouffe','OMELETTE'),('bouffe','ORANGE'),('bouffe','PAELLA'),('bouffe','PANINI'),('bouffe','PAPRIKA'),('bouffe','PASTEQUE'),('bouffe','PATATE'),('bouffe','PATES'),('bouffe','PECHE'),('bouffe','PIZZA'),('bouffe','POIRE'),('bouffe','POIREAU'),('bouffe','POIVRE'),('bouffe','POIVRON'),('bouffe','POMME'),('bouffe','POTAGE'),('bouffe','POULET'),('bouffe','PRUNE'),('bouffe','PUREE'),('bouffe','QUICHE'),('bouffe','RACLETTE'),('bouffe','RAISIN'),('bouffe','RAMEN'),('bouffe','RAVIOLI'),('bouffe','RISOTTO'),('bouffe','SALADE'),('bouffe','SANDWICH'),('bouffe','SAUCE'),('bouffe','SAUCISSE'),('bouffe','SORBET'),('bouffe','SOUPE'),('bouffe','STEAK'),('bouffe','SUCRE'),('bouffe','SUSHI'),('bouffe','TACOS'),('bouffe','TAJINE'),('bouffe','TARTE'),('bouffe','TOMATE'),('bouffe','VINAIGRE'),('bouffe','YAOURT'),('animaux','ABEILLE'),('animaux','AIGLE'),('animaux','ALPAGA'),('animaux','ARAIGNEE'),('animaux','AUTRUCHE'),('animaux','BALEINE'),('animaux','BICHE'),('animaux','BISON'),('animaux','BLAIREAU'),('animaux','BUFFLE'),('animaux','CALAMAR'),('animaux','CANARD'),('animaux','CARPE'),('animaux','CASTOR'),('animaux','CHAMEAU'),('animaux','CHEVAL'),('animaux','CHEVRE'),('animaux','CHIEN'),('animaux','CHOUETTE'),('animaux','COBRA'),('animaux','COCHON'),('animaux','CORBEAU'),('animaux','CRABE'),('animaux','CRAPAUD'),('animaux','CREVETTE'),('animaux','CRIQUET'),('animaux','CYGNE'),('animaux','DAUPHIN'),('animaux','DINDE'),('animaux','ECUREUIL'),('animaux','ELEPHANT'),('animaux','ESCARGOT'),('animaux','FAUCON'),('animaux','FLAMANT'),('animaux','FOURMI'),('animaux','GIRAFE'),('animaux','GORILLE'),('animaux','GUEPARD'),('animaux','GUEPE'),('animaux','HAMSTER'),('animaux','HERISSON'),('animaux','HIBOU'),('animaux','HIPPO'),('animaux','HOMARD'),('animaux','HUITRE'),('animaux','IGUANE'),('animaux','JAGUAR'),('animaux','KOALA'),('animaux','LAPIN'),('animaux','LEZARD'),('animaux','LIMACE'),('animaux','LOUTRE'),('animaux','MANCHOT'),('animaux','MEDUSE'),('animaux','MOINEAU'),('animaux','MORSE'),('animaux','MOUCHE'),('animaux','MOULE'),('animaux','MOUTON'),('animaux','ORQUE'),('animaux','PANDA'),('animaux','PANTHERE'),('animaux','PAPILLON'),('animaux','PHOQUE'),('animaux','PIEUVRE'),('animaux','PIGEON'),('animaux','PINGOUIN'),('animaux','PONEY'),('animaux','POULE'),('animaux','RENARD'),('animaux','REQUIN'),('animaux','RHINO'),('animaux','SANGLIER'),('animaux','SARDINE'),('animaux','SAUMON'),('animaux','SCORPION'),('animaux','SERPENT'),('animaux','SINGE'),('animaux','SOURIS'),('animaux','TAUPE'),('animaux','TIGRE'),('animaux','TORTUE'),('animaux','TRUITE'),('animaux','VACHE'),('animaux','VIPERE'),('animaux','ZEBRE'),('foot','AILIER'),('foot','ARBITRE'),('foot','ATTAQUE'),('foot','BALLON'),('foot','BARRE'),('foot','BLESSURE'),('foot','BLEUS'),('foot','BRASSARD'),('foot','BUTEUR'),('foot','CARTON'),('foot','CENTRE'),('foot','CHAMPION'),('foot','CHRONO'),('foot','COACH'),('foot','CONTRAT'),('foot','CORNER'),('foot','COUPE'),('foot','CRAMPON'),('foot','DEFAITE'),('foot','DEFENSE'),('foot','DERBY'),('foot','DRIBBLE'),('foot','EQUIPE'),('foot','FAUTE'),('foot','FILET'),('foot','FINALE'),('foot','FRAPPE'),('foot','GARDIEN'),('foot','GRINTA'),('foot','LIGUE'),('foot','LUCARNE'),('foot','MAILLOT'),('foot','MARQUER'),('foot','MERCATO'),('foot','MILIEU'),('foot','MONDIAL'),('foot','PALMARES'),('foot','PANENKA'),('foot','PASSE'),('foot','PELOUSE'),('foot','PENALTY'),('foot','PODIUM'),('foot','POTEAU'),('foot','RETOURNE'),('foot','SIFFLET'),('foot','STADE'),('foot','TACLE'),('foot','TRIBUNE'),('foot','TROPHEE'),('foot','ULTRAS'),('foot','VICTOIRE'),('foot','VOLLEE'),('sport','ABDOS'),('sport','ARBITRE'),('sport','AVIRON'),('sport','BASKET'),('sport','BILLARD'),('sport','BOWLING'),('sport','CANOE'),('sport','CARDIO'),('sport','CEINTURE'),('sport','CHAMPION'),('sport','COURSE'),('sport','CYCLISME'),('sport','DISQUE'),('sport','ESCALADE'),('sport','ESCRIME'),('sport','ESSAI'),('sport','FILET'),('sport','FITNESS'),('sport','GANTS'),('sport','GYMNASTE'),('sport','HAIES'),('sport','HALTERE'),('sport','HANDBALL'),('sport','HOCKEY'),('sport','JAVELOT'),('sport','KARATE'),('sport','KAYAK'),('sport','KIMONO'),('sport','LANCER'),('sport','MARATHON'),('sport','MARTEAU'),('sport','MEDAILLE'),('sport','MELEE'),('sport','MUSCU'),('sport','NATATION'),('sport','PANIER'),('sport','PATIN'),('sport','PERCHE'),('sport','PETANQUE'),('sport','PILATES'),('sport','PLAQUAGE'),('sport','PLONGEON'),('sport','PODIUM'),('sport','POMPE'),('sport','RAQUETTE'),('sport','RECORD'),('sport','RELAIS'),('sport','REVERS'),('sport','RUGBY'),('sport','SERVICE'),('sport','SMASH'),('sport','SPRINT'),('sport','TATAMI'),('sport','TENNIS'),('sport','TOUCHE'),('sport','TOURNOI'),('sport','TRACTION'),('sport','VOILE'),('sport','VOLLEY'),('pays','ALGER'),('pays','ALGERIE'),('pays','ATHENES'),('pays','AUTRICHE'),('pays','BELGIQUE'),('pays','BENIN'),('pays','BERLIN'),('pays','BORDEAUX'),('pays','BRESIL'),('pays','CAMEROUN'),('pays','CANADA'),('pays','CHILI'),('pays','CHINE'),('pays','COLOMBIE'),('pays','CONGO'),('pays','COREE'),('pays','DAKAR'),('pays','DANEMARK'),('pays','DUBAI'),('pays','ECOSSE'),('pays','EGYPTE'),('pays','ESPAGNE'),('pays','FINLANDE'),('pays','FRANCE'),('pays','GABON'),('pays','GENEVE'),('pays','GHANA'),('pays','GRECE'),('pays','GUINEE'),('pays','HAITI'),('pays','IRLANDE'),('pays','ISRAEL'),('pays','ITALIE'),('pays','JAPON'),('pays','KENYA'),('pays','LIBAN'),('pays','LILLE'),('pays','LISBONNE'),('pays','LONDRES'),('pays','MADRID'),('pays','MAROC'),('pays','MEXIQUE'),('pays','MONACO'),('pays','MOSCOU'),('pays','NANTES'),('pays','NIGERIA'),('pays','NORVEGE'),('pays','PAKISTAN'),('pays','PARIS'),('pays','PEKIN'),('pays','PEROU'),('pays','POLOGNE'),('pays','PORTUGAL'),('pays','QATAR'),('pays','RABAT'),('pays','RUSSIE'),('pays','SENEGAL'),('pays','SEOUL'),('pays','SUEDE'),('pays','SUISSE'),('pays','SYRIE'),('pays','TOKYO'),('pays','TOULOUSE'),('pays','TUNIS'),('pays','TUNISIE'),('pays','TURQUIE'),('pays','UKRAINE'),('pays','VIETNAM'),('metiers','ACTEUR'),('metiers','ARBITRE'),('metiers','ATHLETE'),('metiers','AVOCAT'),('metiers','BANQUIER'),('metiers','BARMAN'),('metiers','BERGER'),('metiers','BOUCHER'),('metiers','CAISSIER'),('metiers','CHANTEUR'),('metiers','CLOWN'),('metiers','COIFFEUR'),('metiers','DANSEUR'),('metiers','DENTISTE'),('metiers','ESPION'),('metiers','FACTEUR'),('metiers','FERMIER'),('metiers','GAMER'),('metiers','GARDIEN'),('metiers','GENDARME'),('metiers','INSTIT'),('metiers','LIVREUR'),('metiers','MACON'),('metiers','MAGICIEN'),('metiers','MAIRE'),('metiers','MARIN'),('metiers','MEDECIN'),('metiers','MINISTRE'),('metiers','MUSICIEN'),('metiers','NOTAIRE'),('metiers','NOUNOU'),('metiers','PECHEUR'),('metiers','PEINTRE'),('metiers','PILOTE'),('metiers','PLOMBIER'),('metiers','POLICIER'),('metiers','POMPIER'),('metiers','RAPPEUR'),('metiers','SERVEUR'),('metiers','SOLDAT'),('metiers','STREAMER'),('metiers','TATOUEUR'),('metiers','VENDEUR'),('metiers','VIGILE'),('maison','ARMOIRE'),('maison','ASSIETTE'),('maison','BALAI'),('maison','BALCON'),('maison','BOUGIE'),('maison','BUREAU'),('maison','CANAPE'),('maison','CHAISE'),('maison','CHAMBRE'),('maison','CHARGEUR'),('maison','COMMODE'),('maison','CONSOLE'),('maison','COUETTE'),('maison','COULOIR'),('maison','COUSSIN'),('maison','COUTEAU'),('maison','CUILLERE'),('maison','CUISINE'),('maison','DOUCHE'),('maison','ENCEINTE'),('maison','ESCALIER'),('maison','ETAGERE'),('maison','EVIER'),('maison','FAUTEUIL'),('maison','FENETRE'),('maison','FRIGO'),('maison','GARAGE'),('maison','GRENIER'),('maison','GRILLE'),('maison','HORLOGE'),('maison','JARDIN'),('maison','LAMPE'),('maison','LAVABO'),('maison','LUSTRE'),('maison','MANETTE'),('maison','MARMITE'),('maison','MATELAS'),('maison','MIROIR'),('maison','OREILLER'),('maison','PASSOIRE'),('maison','PLACARD'),('maison','PLAFOND'),('maison','PLANCHER'),('maison','PLAQUE'),('maison','POELE'),('maison','PORTE'),('maison','POUBELLE'),('maison','REVEIL'),('maison','RIDEAU'),('maison','ROBINET'),('maison','SALON'),('maison','SOMMIER'),('maison','TABLE'),('maison','TABOURET'),('maison','TAPIS'),('maison','TASSE'),('maison','TERRASSE'),('maison','TIROIR'),('maison','TOASTER'),('maison','VERRE'),('maison','VOLET') on conflict do nothing;
