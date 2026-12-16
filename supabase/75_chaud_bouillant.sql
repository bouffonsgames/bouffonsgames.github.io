-- Chaud Bouillant : trouver un mot secret grâce à la « température » de chaque mot proposé (façon Cémantix).
-- Modes comme Motus : chacun pour soi (1 à 8 joueurs) ou équipes de 2 (2 à 5 équipes).
-- Course : la première équipe qui trouve le mot gagne la manche. Avec une durée, à la fin du temps,
-- l'équipe la plus « chaude » gagne. Premier à N manches gagnées.
--
-- Dictionnaire du sens : cb_prive.lexique (73 796 mots, vecteurs de 300 nombres, voir la partie 1).
-- Les vecteurs viennent du modèle français de spaCy (fr_core_news_lg), recentrés, débarrassés de leurs
-- 3 composantes principales (« all-but-the-top »), normalisés et quantifiés. Scripts : outils/chaud-bouillant/.

-- ======================================================================= 1. Dictionnaire
create extension if not exists vector with schema extensions;
create schema if not exists cb_prive;
revoke all on schema cb_prive from public, anon, authenticated;

create table if not exists cb_prive.lexique (
  mot text primary key,
  cle text not null,          -- sans accents (« foret » -> « forêt »)
  rang int not null,          -- fréquence (1 = le plus courant)
  v extensions.halfvec(300) not null
);
create index if not exists lexique_cle on cb_prive.lexique (cle, rang);
create table if not exists cb_prive.mots_secrets (mot text primary key references cb_prive.lexique(mot));

-- Même transformation que les scripts Python (clé sans accents)
create or replace function cb_prive.cle(m text) returns text language sql immutable as $$
  select replace(replace(translate(lower(btrim(m)),
    'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'), 'œ', 'oe'), 'æ', 'ae')
$$;

-- ======================================================================= 2. Tables du jeu
create table if not exists public.cb_parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  hote uuid not null references public.joueurs(id) on delete cascade,
  statut text not null default 'salon' check (statut in ('salon', 'jeu', 'fin_manche', 'finie')),
  reglages jsonb not null default '{"mode": "solo", "objectif": 2, "duree": 300}'::jsonb,
  joueurs jsonb not null default '[]'::jsonb,        -- [{id, pseudo, equipe, gagne}]
  equipes jsonb not null default '[]'::jsonb,        -- manche : [{joueurs, essais, meilleur, meilleur_rang, trouve, indices}]
  scores int[] not null default '{}',
  manche int not null default 0,
  gagnant int,
  revelation jsonb,                                  -- fin de manche : mot, voisins, bilan des équipes
  debut timestamptz,
  fin_phase timestamptz,
  historique jsonb not null default '[]'::jsonb,
  dernier_evenement text,
  numero int not null default 0,
  version int not null default 0,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
alter table public.cb_parties enable row level security;
drop policy if exists "Les joueurs connectés lisent les parties" on public.cb_parties;
create policy "Les joueurs connectés lisent les parties" on public.cb_parties for select to authenticated using (true);
revoke insert, update, delete on public.cb_parties from anon, authenticated;

create table if not exists cb_prive.secrets (
  partie_id uuid primary key references public.cb_parties(id) on delete cascade,
  mot text,
  proches text[] not null default '{}',              -- les 1 000 mots les plus proches, du plus proche au moins proche
  deja text[] not null default '{}'
);

-- Les mots proposés : visibles seulement par l'équipe qui les a proposés
create table if not exists public.cb_essais (
  id bigint generated always as identity primary key,
  partie_id uuid not null references public.cb_parties(id) on delete cascade,
  numero int not null, manche int not null, equipe int not null,
  joueur uuid, pseudo text not null default '',
  mot text not null,
  temp real not null,                                -- température en °C (100 = trouvé)
  rang int,                                          -- 1 à 1000 parmi les plus proches (0 = le mot secret), sinon null
  indice boolean not null default false,
  cree_le timestamptz not null default now()
);
create index if not exists cb_essais_partie on public.cb_essais (partie_id, numero, manche, equipe);
alter table public.cb_essais enable row level security;
revoke insert, update, delete on public.cb_essais from anon, authenticated;
drop policy if exists "Mon équipe voit ses essais" on public.cb_essais;
create policy "Mon équipe voit ses essais" on public.cb_essais for select to authenticated using (
  exists (select 1 from public.cb_parties p
          where p.id = cb_essais.partie_id and p.numero = cb_essais.numero
            and (p.equipes -> cb_essais.equipe -> 'joueurs') ? (select auth.uid())::text));

-- Chat d'équipe (mode équipes)
create table if not exists public.cb_chat (
  id bigint generated always as identity primary key,
  partie_id uuid not null references public.cb_parties(id) on delete cascade,
  equipe int not null, joueur uuid not null, pseudo text not null,
  texte text not null check (char_length(texte) between 1 and 200),
  cree_le timestamptz not null default now()
);
create index if not exists cb_chat_partie on public.cb_chat (partie_id, equipe, id);
alter table public.cb_chat enable row level security;
revoke insert, update, delete on public.cb_chat from anon, authenticated;
drop policy if exists "Chat de mon équipe" on public.cb_chat;
create policy "Chat de mon équipe" on public.cb_chat for select to authenticated using (
  exists (select 1 from public.cb_parties p, jsonb_array_elements(p.joueurs) j
          where p.id = cb_chat.partie_id and p.reglages->>'mode' = 'duo'
            and j->>'id' = (select auth.uid())::text and coalesce((j->>'equipe')::int, 0) = cb_chat.equipe));

-- ======================================================================= 3. Manches
create or replace function cb_prive.nouvelle_manche(p public.cb_parties) returns public.cb_parties
language plpgsql security definer set search_path = '' as $$
declare s cb_prive.secrets; m text; sv extensions.halfvec(300); eq jsonb := '[]'::jsonb; e jsonb; i int; duree int; nb int;
begin
  select * into s from cb_prive.secrets where partie_id = p.id;
  select mot into m from cb_prive.mots_secrets where not mot = any(coalesce(s.deja, '{}')) order by random() limit 1;
  if m is null then select mot into m from cb_prive.mots_secrets order by random() limit 1; end if;
  select v into sv from cb_prive.lexique where mot = m;
  update cb_prive.secrets set mot = m,
    proches = array(select l.mot from cb_prive.lexique l where l.cle <> cb_prive.cle(m) order by l.v operator(extensions.<=>) sv limit 1000),
    deja = (deja || m)[greatest(1, cardinality(deja) - 150):]
  where partie_id = p.id;

  if p.reglages->>'mode' = 'duo' then
    select max((j->>'equipe')::int) into nb from jsonb_array_elements(p.joueurs) j;
    for i in 0..nb loop
      select jsonb_agg(j->>'id' order by o) into e from jsonb_array_elements(p.joueurs) with ordinality t(j, o) where (j->>'equipe')::int = i;
      eq := eq || jsonb_build_object('joueurs', e, 'essais', 0, 'meilleur', null, 'meilleur_rang', null, 'trouve', false, 'indices', 0);
    end loop;
  else
    select jsonb_agg(jsonb_build_object('joueurs', jsonb_build_array(j->>'id'), 'essais', 0, 'meilleur', null, 'meilleur_rang', null,
                                        'trouve', false, 'indices', 0) order by o)
      into eq from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
  end if;
  p.equipes := eq;
  p.manche := p.manche + 1;
  p.gagnant := null; p.revelation := null;
  p.statut := 'jeu';
  p.debut := now() + interval '3 seconds';
  duree := coalesce((p.reglages->>'duree')::int, 0);
  p.fin_phase := case when duree > 0 then p.debut + make_interval(secs => duree) else p.debut + interval '100 years' end;
  p.dernier_evenement := 'Manche ' || p.manche || ' : à vous de trouver le mot !';
  return p;
end $$;

create or replace function cb_prive.finir_manche(p public.cb_parties, equipe int) returns public.cb_parties
language plpgsql security definer set search_path = '' as $$
declare s cb_prive.secrets; sv extensions.halfvec(300); bilan jsonb; voisins jsonb;
begin
  select * into s from cb_prive.secrets where partie_id = p.id;
  select v into sv from cb_prive.lexique where mot = s.mot;
  select coalesce(jsonb_agg(jsonb_build_object('mot', l.mot, 'temp', round((100 * (1 - (l.v operator(extensions.<=>) sv)))::numeric, 2)) order by o), '[]'::jsonb)
    into voisins from unnest(s.proches[1:10]) with ordinality t(m, o) join cb_prive.lexique l on l.mot = t.m;
  select coalesce(jsonb_agg(jsonb_build_object(
      'essais', (x->>'essais')::int, 'trouve', (x->>'trouve')::boolean, 'indices', (x->>'indices')::int,
      'meilleur', (select jsonb_build_object('mot', e.mot, 'temp', e.temp) from public.cb_essais e
                   where e.partie_id = p.id and e.numero = p.numero and e.manche = p.manche and e.equipe = o - 1 order by e.temp desc, e.id limit 1),
      'froid', (select jsonb_build_object('mot', e.mot, 'temp', e.temp) from public.cb_essais e
                where e.partie_id = p.id and e.numero = p.numero and e.manche = p.manche and e.equipe = o - 1 and not e.indice order by e.temp, e.id limit 1)
    ) order by o), '[]'::jsonb)
    into bilan from jsonb_array_elements(p.equipes) with ordinality t(x, o);
  p.gagnant := equipe;
  if equipe is not null then p.scores[equipe + 1] := p.scores[equipe + 1] + 1; end if;
  p.revelation := jsonb_build_object('mot', s.mot, 'voisins', voisins, 'equipes', bilan);
  p.historique := p.historique || jsonb_build_object('manche', p.manche, 'mot', s.mot, 'gagnant', equipe);
  p.statut := 'fin_manche';
  p.fin_phase := now() + interval '14 seconds';
  return p;
end $$;

-- ======================================================================= 4. Action principale
create or replace function public.chaud_bouillant(action text, p_code text default null, options jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid(); mon_pseudo text;
  p public.cb_parties; code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; e jsonb; mon_eq int; i int; liste jsonb; max_j int;
  saisie text; trouve_mot text; s cb_prive.secrets; sv extensions.halfvec(300);
  t real; r int; gagne boolean; ligne public.cb_essais; existant public.cb_essais;
begin
  select pseudo into mon_pseudo from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    loop
      essai := '';
      for k in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.cb_parties (code, hote, joueurs, dernier_evenement)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'equipe', 0)), mon_pseudo || ' a créé la partie.')
          returning * into p;
        insert into cb_prive.secrets (partie_id) values (p.id);
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  select * into p from public.cb_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;
  max_j := case when p.reglages->>'mode' = 'duo' then 10 else 8 end;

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
    if jsonb_array_length(liste) = 0 then delete from public.cb_parties where id = p.id; return '{}'::jsonb; end if;
    p.joueurs := liste;
    if p.hote = moi then p.hote := (liste->0->>'id')::uuid; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action = 'configurer' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte règle la partie.'; end if;
    if options->>'mode' = 'duo' and jsonb_array_length(p.joueurs) > 10 then raise exception 'Les équipes de 2 se jouent à 10 joueurs maximum.'; end if;
    if options->>'mode' = 'solo' and jsonb_array_length(p.joueurs) > 8 then raise exception 'Chacun pour soi se joue à 8 joueurs maximum.'; end if;
    if options->>'mode' = 'duo' and coalesce(p.reglages->>'mode', 'solo') <> 'duo' then
      select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(((o - 1) / 2)::int)) order by o) into p.joueurs
        from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
    end if;
    p.reglages := jsonb_build_object(
      'mode', case when options->>'mode' in ('solo', 'duo') then options->>'mode' else coalesce(p.reglages->>'mode', 'solo') end,
      'objectif', case when (options->>'objectif')::int in (1, 2, 3) then (options->>'objectif')::int else coalesce((p.reglages->>'objectif')::int, 2) end,
      'duree', case when (options->>'duree')::int in (0, 120, 180, 300, 600) then (options->>'duree')::int else coalesce((p.reglages->>'duree')::int, 300) end);

  elsif action = 'melanger' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte fait les équipes.'; end if;
    select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(((rn - 1) / 2)::int))) into p.joueurs
      from (select j, row_number() over (order by random()) rn from jsonb_array_elements(p.joueurs) j) t;
    p.dernier_evenement := 'Équipes mélangées !';

  elsif action = 'changer_equipe' then
    if p.statut <> 'salon' or p.reglages->>'mode' <> 'duo' then raise exception 'Pas d''équipes à changer.'; end if;
    i := (options->>'equipe')::int;
    if i is null or i < 0 or i > 4 then raise exception 'Équipe inconnue.'; end if;
    if (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'equipe')::int = i and j->>'id' <> moi::text) >= 2 then
      raise exception 'Cette équipe est complète.';
    end if;
    select jsonb_agg(case when j->>'id' = moi::text then jsonb_set(j, '{equipe}', to_jsonb(i)) else j end) into p.joueurs
      from jsonb_array_elements(p.joueurs) j;

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' then
      if p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
      select jsonb_agg(j - 'gagne') into p.joueurs from jsonb_array_elements(p.joueurs) j;
      p.statut := 'salon'; p.manche := 0; p.equipes := '[]'::jsonb; p.historique := '[]'::jsonb; p.scores := '{}';
      p.revelation := null; p.gagnant := null; p.fin_phase := null; p.debut := null;
      p.dernier_evenement := 'Nouvelle partie : en attente de l''hôte.';
    else
      if p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
      if p.reglages->>'mode' = 'duo' then
        select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(rg - 1)) order by o) into p.joueurs from (
          select j, o, dense_rank() over (order by (j->>'equipe')::int) rg from jsonb_array_elements(p.joueurs) with ordinality t(j, o)) x;
        if jsonb_array_length(p.joueurs) < 4 or jsonb_array_length(p.joueurs) % 2 = 1
           or exists (select 1 from jsonb_array_elements(p.joueurs) j group by j->>'equipe' having count(*) <> 2) then
          raise exception 'Il faut des équipes de 2 joueurs (au moins 2 équipes).';
        end if;
        p.scores := array_fill(0, array[jsonb_array_length(p.joueurs) / 2]);
      else
        p.scores := array_fill(0, array[jsonb_array_length(p.joueurs)]);
      end if;
      select jsonb_agg(j - 'gagne') into p.joueurs from jsonb_array_elements(p.joueurs) j;
      p.manche := 0; p.historique := '[]'::jsonb; p.numero := p.numero + 1;
      p := cb_prive.nouvelle_manche(p);
    end if;

  elsif action in ('proposer', 'indice') then
    if p.statut <> 'jeu' then raise exception 'Pas de manche en cours.'; end if;
    if now() < p.debut - interval '300 milliseconds' then raise exception 'Attends le top départ !'; end if;
    if now() > p.fin_phase + interval '1 second' then raise exception 'Temps écoulé !'; end if;
    select o - 1 into mon_eq from jsonb_array_elements(p.equipes) with ordinality t(x, o) where x->'joueurs' ? moi::text;
    if mon_eq is null then raise exception 'Tu ne joues pas cette manche.'; end if;
    e := p.equipes->mon_eq;
    if (e->>'trouve')::boolean then raise exception 'Vous avez déjà trouvé !'; end if;
    select * into s from cb_prive.secrets where partie_id = p.id;
    select v into sv from cb_prive.lexique where mot = s.mot;

    if action = 'indice' then
      if coalesce((e->>'indices')::int, 0) >= 1 then raise exception 'Un seul coup de pouce par manche.'; end if;
      if now() < p.debut + interval '60 seconds' then raise exception 'Le coup de pouce arrive après 1 minute de jeu.'; end if;
      -- Un mot nettement plus proche que le meilleur de l'équipe
      r := case when (e->>'meilleur_rang') is null then 300 else greatest(1, (e->>'meilleur_rang')::int / 3) end;
      select x into trouve_mot from unnest(s.proches) with ordinality u(x, o)
        where o >= r and not exists (select 1 from public.cb_essais c where c.partie_id = p.id and c.numero = p.numero
                                     and c.manche = p.manche and c.equipe = mon_eq and c.mot = x)
        order by o limit 1;
      if trouve_mot is null then raise exception 'Plus de coup de pouce possible.'; end if;
      e := jsonb_set(e, '{indices}', to_jsonb(coalesce((e->>'indices')::int, 0) + 1));
    else
      saisie := lower(btrim(coalesce(options->>'mot', '')));
      saisie := regexp_replace(saisie, '^(l''|l’|d''|d’)', '');
      if saisie = '' then raise exception 'Écris un mot.'; end if;
      if saisie ~ '\s' then raise exception 'Un seul mot à la fois.'; end if;
      -- Sans accents, on prend le mot le plus courant (« foret » -> « forêt ») ; avec accents, le mot exact
      select mot into trouve_mot from cb_prive.lexique where cle = cb_prive.cle(saisie)
        order by (mot = saisie and saisie <> cb_prive.cle(saisie)) desc, rang limit 1;
      if trouve_mot is null then raise exception 'Je ne connais pas « % ».', saisie; end if;
    end if;

    select * into existant from public.cb_essais c where c.partie_id = p.id and c.numero = p.numero and c.manche = p.manche
      and c.equipe = mon_eq and c.mot = trouve_mot limit 1;
    if existant.id is not null then
      return jsonb_build_object('deja', true, 'essai', to_jsonb(existant), 'partie', to_jsonb(p));
    end if;

    gagne := cb_prive.cle(trouve_mot) = cb_prive.cle(s.mot);
    if gagne then
      t := 100; r := 0;
    else
      select round((100 * (1 - (v operator(extensions.<=>) sv)))::numeric, 2) into t from cb_prive.lexique where mot = trouve_mot;
      r := array_position(s.proches, trouve_mot);
    end if;
    insert into public.cb_essais (partie_id, numero, manche, equipe, joueur, pseudo, mot, temp, rang, indice)
      values (p.id, p.numero, p.manche, mon_eq, moi, mon_pseudo, trouve_mot, t, r, action = 'indice') returning * into ligne;

    e := jsonb_set(e, '{essais}', to_jsonb(coalesce((e->>'essais')::int, 0) + 1));
    if (e->>'meilleur') is null or t > (e->>'meilleur')::real then e := jsonb_set(e, '{meilleur}', to_jsonb(t)); end if;
    if r is not null and ((e->>'meilleur_rang') is null or r < (e->>'meilleur_rang')::int) then e := jsonb_set(e, '{meilleur_rang}', to_jsonb(r)); end if;
    if gagne then e := jsonb_set(e, '{trouve}', 'true'); end if;
    p.equipes := jsonb_set(p.equipes, array[mon_eq::text], e);
    if gagne then
      p := cb_prive.finir_manche(p, mon_eq);
      p.dernier_evenement := mon_pseudo || ' a trouvé le mot !';
    else
      p.dernier_evenement := null;
    end if;
    update public.cb_parties set equipes = p.equipes, scores = p.scores, statut = p.statut, gagnant = p.gagnant, revelation = p.revelation,
      historique = p.historique, fin_phase = p.fin_phase, dernier_evenement = coalesce(p.dernier_evenement, dernier_evenement),
      version = version + 1, maj_le = now()
    where id = p.id returning * into p;
    return jsonb_build_object('essai', to_jsonb(ligne), 'partie', to_jsonb(p));

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase + interval '1 second' then return to_jsonb(p); end if;
    if p.statut = 'jeu' then
      -- Fin du temps : l'équipe la plus chaude gagne (à égalité, celle qui a fait le moins d'essais)
      select o - 1 into i from jsonb_array_elements(p.equipes) with ordinality t(x, o)
        where (x->>'meilleur') is not null
        order by (x->>'meilleur')::real desc, (x->>'essais')::int, o limit 1;
      p := cb_prive.finir_manche(p, i);
      p.dernier_evenement := 'Temps écoulé !';
    elsif p.statut = 'fin_manche' then
      if (select max(x) from unnest(p.scores) x) >= coalesce((p.reglages->>'objectif')::int, 2) or p.manche >= 9 then
        select max(x) into i from unnest(p.scores) x;
        select jsonb_agg(jsonb_set(j, '{gagne}', to_jsonb(jsonb_array_length(p.joueurs) > 1 and i > 0 and
          p.scores[1 + (select o - 1 from jsonb_array_elements(p.equipes) with ordinality t(x, o) where x->'joueurs' ? (j->>'id'))] = i)))
          into p.joueurs from jsonb_array_elements(p.joueurs) j;
        p.statut := 'finie'; p.fin_phase := null;
        p.dernier_evenement := 'Partie terminée !';
      else
        p := cb_prive.nouvelle_manche(p);
      end if;
    else
      return to_jsonb(p);
    end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.cb_parties set
    hote = p.hote, statut = p.statut, reglages = p.reglages, joueurs = p.joueurs, equipes = p.equipes, scores = p.scores, manche = p.manche,
    gagnant = p.gagnant, revelation = p.revelation, debut = p.debut, fin_phase = p.fin_phase,
    historique = p.historique, dernier_evenement = p.dernier_evenement, numero = p.numero, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $$;
revoke all on function public.chaud_bouillant(text, text, jsonb) from public, anon;
grant execute on function public.chaud_bouillant(text, text, jsonb) to authenticated;
revoke all on function cb_prive.nouvelle_manche(public.cb_parties), cb_prive.finir_manche(public.cb_parties, int) from public, anon, authenticated;

-- Chat d'équipe
create or replace function public.chaud_bouillant_chat(p_code text, p_texte text)
returns void language plpgsql security definer set search_path = '' as $$
declare moi uuid := auth.uid(); p public.cb_parties; j jsonb; t text;
begin
  select * into p from public.cb_parties where code = upper(btrim(coalesce(p_code, ''))) order by maj_le desc limit 1;
  if not found then raise exception 'Partie introuvable.'; end if;
  if p.reglages->>'mode' <> 'duo' then raise exception 'Le chat d''équipe n''existe qu''en mode équipes.'; end if;
  select x into j from jsonb_array_elements(p.joueurs) x where x->>'id' = moi::text;
  if j is null then raise exception 'Tu ne joues pas dans cette partie.'; end if;
  t := left(btrim(regexp_replace(coalesce(p_texte, ''), '\s+', ' ', 'g')), 200);
  if t = '' then return; end if;
  if (select count(*) from public.cb_chat where partie_id = p.id and joueur = moi and cree_le > now() - interval '5 seconds') >= 5 then
    raise exception 'Doucement !';
  end if;
  insert into public.cb_chat (partie_id, equipe, joueur, pseudo, texte) values (p.id, coalesce((j->>'equipe')::int, 0), moi, j->>'pseudo', t);
end $$;
revoke execute on function public.chaud_bouillant_chat(text, text) from public, anon;
grant execute on function public.chaud_bouillant_chat(text, text) to authenticated;

-- ======================================================================= 5. Temps réel, résultats, site
drop trigger if exists zz_diffuser on public.cb_parties;
create trigger zz_diffuser after insert or update or delete on public.cb_parties for each row execute function public.diffuser('partie:{id}');
drop trigger if exists zz_diffuser on public.cb_essais;
create trigger zz_diffuser after insert on public.cb_essais for each row execute function public.diffuser('!cb-equipe:{partie_id}:{equipe}');
drop trigger if exists zz_diffuser on public.cb_chat;
create trigger zz_diffuser after insert on public.cb_chat for each row execute function public.diffuser('!cb-equipe:{partie_id}:{equipe}');

-- Sujet privé « cb-equipe:<partie>:<équipe> » : les membres de l'équipe pour la manche en cours
-- (règle à part, à côté de « Sujets privés des jeux » et des règles des autres jeux)
drop policy if exists "cb_direct" on realtime.messages;
create policy "cb_direct" on realtime.messages for select to authenticated using (
  case when split_part((select realtime.topic()), ':', 1) = 'cb-equipe' and split_part((select realtime.topic()), ':', 3) ~ '^[0-9]$' then exists (
    select 1 from public.cb_parties p
    where p.id::text = split_part((select realtime.topic()), ':', 2)
      and (p.equipes -> (split_part((select realtime.topic()), ':', 3))::int -> 'joueurs') ? (select auth.uid())::text)
  else false end);

create or replace function public.noter_resultat_chaud_bouillant() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.statut = 'finie' and old.statut is distinct from 'finie' and jsonb_array_length(new.joueurs) >= 2 then
    insert into public.resultats (jeu, partie_id, joueur_id, gagne)
    select 'chaud-bouillant', new.id, (j->>'id')::uuid, coalesce((j->>'gagne')::boolean, false)
    from jsonb_array_elements(new.joueurs) j where exists (select 1 from public.joueurs x where x.id = (j->>'id')::uuid);
  end if;
  return new;
end $$;
revoke execute on function public.noter_resultat_chaud_bouillant() from public, anon, authenticated;
drop trigger if exists cb_parties_resultat on public.cb_parties;
create trigger cb_parties_resultat after update on public.cb_parties for each row execute function public.noter_resultat_chaud_bouillant();

-- Le site connaît la nouvelle page (présence dans les salons, salons abandonnés, changement de pseudo)
do $$
declare d text;
begin
  d := pg_get_functiondef('public.salon_table(text)'::regprocedure);
  if position('chaud-bouillant' in d) = 0 then
    if position('when ''motus'' then ''mo_parties''' in d) = 0 then raise exception 'salon_table : motif introuvable'; end if;
    execute replace(d, 'when ''motus'' then ''mo_parties''', 'when ''motus'' then ''mo_parties'' when ''chaud-bouillant'' then ''cb_parties''');
  end if;
  d := pg_get_functiondef('public.parties_abandonnees_fermer()'::regprocedure);
  if position('chaud-bouillant' in d) = 0 then
    if position('''motus'',' in d) = 0 then raise exception 'parties_abandonnees_fermer : motif introuvable'; end if;
    execute replace(d, '''motus'',', '''motus'', ''chaud-bouillant'',');
  end if;
  d := pg_get_functiondef('public.changer_pseudo(text)'::regprocedure);
  if position('cb_parties' in d) = 0 then
    if position('''ptb_parties''] loop' in d) = 0 then raise exception 'changer_pseudo : motif introuvable'; end if;
    execute replace(d, '''ptb_parties''] loop', '''ptb_parties'', ''cb_parties''] loop');
  end if;
end $$;

-- Le classement accepte « chaud-bouillant »
do $$
declare d text;
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'resultats_jeu_check' and conrelid = 'public.resultats'::regclass;
  if d is not null and position('chaud-bouillant' in d) = 0 then
    alter table public.resultats drop constraint resultats_jeu_check;
    execute 'alter table public.resultats add constraint resultats_jeu_check check (' || substr(d, 7) || ' or jeu = ''chaud-bouillant'')';
  end if;
end $$;
