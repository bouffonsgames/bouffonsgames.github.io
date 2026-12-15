-- Bouffon Clash : duel de cartes à 4 cartes chacun (inspiré de SPAM), 1 contre 1.
-- Les cartes viennent de Bouffons Masters (jeux/bouffon-clash/cartes.js, recopiées dans bc_cartes par outils/bc_sync.py).
--
-- Déroulé : salon → choix des 4 cartes (mode « libre » ou « draft » : 4 fois 1 carte parmi 3) → combat → fin.
-- Combat : toutes les cartes sont en jeu. À son tour, on lance les capacités prêtes de ses cartes vivantes, puis on finit le tour.
-- Chaque capacité a une recharge (1 = à chaque tour). On gagne en mettant K.O. les 4 cartes adverses.
-- Temps par tour : 15 s par carte vivante + 20 s. Dès la manche 20, chaque carte perd 10 % de ses PV max au début
-- du tour de son camp (+5 % par manche ensuite), pour que la partie se termine.
-- Tout passe par public.bouffon_clash(action, code, options).

create table if not exists public.bc_config (cle text primary key, valeur jsonb not null);
create table if not exists public.bc_cartes (
  id text primary key, nom text not null, rarete text not null,
  attaque int not null, defense int not null, pv int not null,
  capacites jsonb                       -- null = capacités par défaut (bc_config.capacites_defaut)
);
alter table public.bc_config enable row level security;
alter table public.bc_cartes enable row level security;

create table if not exists public.bc_parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  hote uuid not null references public.joueurs(id) on delete cascade,
  statut text not null default 'salon' check (statut in ('salon', 'choix', 'jeu', 'finie')),
  reglages jsonb not null default '{"mode": "libre"}'::jsonb,
  joueurs jsonb not null default '[]'::jsonb,       -- [{id, pseudo, place: 0|1|null, deck: [ids], offre: [ids], pret, rates, gagne}]
  plateau jsonb not null default '[[], []]'::jsonb, -- [cartes du camp 0, cartes du camp 1], voir bc_carte_etat
  tour int,                                         -- camp qui joue : 0 | 1
  premier int,
  num_tour int not null default 0,
  manche int not null default 0,
  journal jsonb not null default '[]'::jsonb,       -- derniers événements (dégâts, soins…) pour les animations
  seq int not null default 0,
  gagnant uuid,
  raison text,
  fin_phase timestamptz,
  dernier_evenement text,
  numero int not null default 0,
  version int not null default 0,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
alter table public.bc_parties enable row level security;
drop policy if exists "Les joueurs connectés lisent les parties" on public.bc_parties;
create policy "Les joueurs connectés lisent les parties" on public.bc_parties for select to authenticated using (true);
drop trigger if exists zz_diffuser on public.bc_parties;
create trigger zz_diffuser after insert or update or delete on public.bc_parties for each row execute function public.diffuser('partie:{id}');

-- Valeur d'un effet : un nombre, ou un pourcentage de l'attaque (« 150% »).
create or replace function public.bc_val(v jsonb, atk int) returns int language sql immutable set search_path = '' as $$
  select case
    when v is null then 0
    when jsonb_typeof(v) = 'number' then round((v #>> '{}')::numeric)::int
    when jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^\s*-?\d+(\.\d+)?\s*%\s*$' then round(atk * replace(btrim(v #>> '{}'), '%', '')::numeric / 100)::int
    when jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^\s*-?\d+(\.\d+)?\s*$' then round((v #>> '{}')::numeric)::int
    else 0 end
$$;
-- Nombre brut (le « % » est ignoré) : sert au bonus de renfort.
create or replace function public.bc_nombre(v jsonb) returns int language sql immutable set search_path = '' as $$
  select coalesce(round(nullif(regexp_replace(coalesce(v #>> '{}', ''), '[^0-9.\-]', '', 'g'), '')::numeric)::int, 0)
$$;

-- État d'une carte au début du combat. « decal » = 1 pour le camp qui joue en second (recharges réduites de 1).
create or replace function public.bc_carte_etat(cid text, decal int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.bc_cartes; caps jsonb;
begin
  select * into c from public.bc_cartes where id = cid;
  if not found then raise exception 'Carte inconnue : %', cid; end if;
  caps := coalesce(c.capacites, (select valeur from public.bc_config where cle = 'capacites_defaut'), '[]'::jsonb);
  return jsonb_build_object('id', c.id, 'nom', c.nom, 'rarete', c.rarete, 'atk', c.attaque, 'pv', c.pv, 'pvmax', c.pv, 'caps', caps,
    'cd', (select coalesce(jsonb_agg(greatest(0, coalesce((x->>'recharge')::int, 1) - 1 - decal) order by o), '[]'::jsonb)
           from jsonb_array_elements(caps) with ordinality t(x, o)),
    'bouclier', 0, 'poison', null, 'etourdi', 0, 'renfort', null);
end $$;

create or replace function public.bc_vivants(plat jsonb, cote int) returns int language sql immutable set search_path = '' as $$
  select count(*)::int from jsonb_array_elements(plat->cote) c where (c->>'pv')::int > 0
$$;

-- Ajoute un événement au journal (on garde les 40 derniers).
create or replace function public.bc_log(p public.bc_parties, e jsonb) returns public.bc_parties language plpgsql immutable set search_path = '' as $$
begin
  p.seq := p.seq + 1;
  p.journal := (select coalesce(jsonb_agg(x order by o), '[]'::jsonb) from (
      select x, o from jsonb_array_elements(p.journal || jsonb_build_array(e || jsonb_build_object('n', p.seq))) with ordinality t(x, o)
      order by o desc limit 40) y);
  return p;
end $$;

create or replace function public.bc_pseudo(p public.bc_parties, place int) returns text language sql immutable set search_path = '' as $$
  select coalesce((select j->>'pseudo' from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = place), '?')
$$;

-- Fin de partie si un camp n'a plus de carte.
create or replace function public.bc_verifier(p public.bc_parties) returns public.bc_parties language plpgsql security definer set search_path = '' as $$
declare a int := public.bc_vivants(p.plateau, 0); b int := public.bc_vivants(p.plateau, 1); g int;
begin
  if p.statut <> 'jeu' or (a > 0 and b > 0) then return p; end if;
  g := case when a > 0 then 0 when b > 0 then 1 end;
  p.statut := 'finie'; p.fin_phase := null; p.raison := coalesce(p.raison, 'ko');
  p.gagnant := (select (j->>'id')::uuid from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = g);
  select jsonb_agg(j || jsonb_build_object('gagne', (j->>'place')::int is not distinct from g and g is not null) order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
  p.dernier_evenement := case when g is null then 'Match nul !' else public.bc_pseudo(p, g) || ' gagne la partie !' end;
  return p;
end $$;

create or replace function public.bc_finir(p public.bc_parties, g int, raison text) returns public.bc_parties language plpgsql security definer set search_path = '' as $$
begin
  p.statut := 'finie'; p.fin_phase := null; p.raison := raison;
  p.gagnant := (select (j->>'id')::uuid from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = g);
  select jsonb_agg(j || jsonb_build_object('gagne', (j->>'place')::int is not distinct from g) order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
  p.dernier_evenement := public.bc_pseudo(p, g) || ' gagne la partie !';
  return p;
end $$;

-- Début du tour du camp p.tour : boucliers qui tombent, poison, renforts qui s'usent, prolongations.
create or replace function public.bc_debut_tour(p public.bc_parties) returns public.bc_parties language plpgsql security definer set search_path = '' as $$
declare cote int := p.tour; k int; c jsonb; pv int; perte int; n int := jsonb_array_length(p.plateau->p.tour);
begin
  for k in 0..n - 1 loop
    c := p.plateau->cote->k;
    continue when (c->>'pv')::int <= 0;
    c := c || jsonb_build_object('bouclier', 0);
    if c->'poison' is not null and jsonb_typeof(c->'poison') = 'object' then
      perte := least((c->>'pv')::int, (c->'poison'->>'v')::int);
      c := c || jsonb_build_object('pv', (c->>'pv')::int - perte,
        'poison', case when (c->'poison'->>'t')::int > 1 then jsonb_build_object('v', (c->'poison'->>'v')::int, 't', (c->'poison'->>'t')::int - 1) end);
      p := public.bc_log(p, jsonb_build_object('type', 'poison', 'cible', jsonb_build_array(cote, k), 'montant', perte, 'ko', (c->>'pv')::int <= 0));
    end if;
    if c->'renfort' is not null and jsonb_typeof(c->'renfort') = 'object' then
      c := c || jsonb_build_object('renfort', case when (c->'renfort'->>'t')::int > 1
        then jsonb_build_object('v', (c->'renfort'->>'v')::int, 't', (c->'renfort'->>'t')::int - 1) end);
    end if;
    if p.manche >= 20 and (c->>'pv')::int > 0 then
      perte := least((c->>'pv')::int, ceil((c->>'pvmax')::int * (10 + 5 * (p.manche - 20)) / 100.0)::int);
      c := c || jsonb_build_object('pv', (c->>'pv')::int - perte);
      p := public.bc_log(p, jsonb_build_object('type', 'usure', 'cible', jsonb_build_array(cote, k), 'montant', perte, 'ko', (c->>'pv')::int <= 0));
    end if;
    p.plateau := jsonb_set(p.plateau, array[cote::text, k::text], c);
  end loop;
  p.fin_phase := now() + make_interval(secs => 15 * greatest(1, public.bc_vivants(p.plateau, cote)) + 20);
  return public.bc_verifier(p);
end $$;

-- Fin du tour du camp p.tour (auto = temps écoulé).
create or replace function public.bc_passer(p public.bc_parties, auto boolean) returns public.bc_parties language plpgsql security definer set search_path = '' as $$
declare cote int := p.tour; k int; c jsonb; rates int;
begin
  for k in 0..jsonb_array_length(p.plateau->cote) - 1 loop
    c := p.plateau->cote->k;
    c := c || jsonb_build_object(
      'cd', (select coalesce(jsonb_agg(greatest(0, x::text::int - 1) order by o), '[]'::jsonb) from jsonb_array_elements(c->'cd') with ordinality t(x, o)),
      'etourdi', greatest(0, coalesce((c->>'etourdi')::int, 0) - 1));
    p.plateau := jsonb_set(p.plateau, array[cote::text, k::text], c);
  end loop;
  select jsonb_agg(case when (j->>'place')::int = cote
      then j || jsonb_build_object('rates', case when auto then coalesce((j->>'rates')::int, 0) + 1 else 0 end) else j end order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
  select (j->>'rates')::int into rates from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = cote;
  if auto and rates >= 3 then
    return public.bc_finir(p, 1 - cote, 'absent');
  end if;
  p := public.bc_log(p, jsonb_build_object('type', 'fin_tour', 'cote', cote, 'auto', auto));
  p.tour := 1 - cote;
  p.num_tour := p.num_tour + 1;
  p.manche := (p.num_tour + 1) / 2;
  p.dernier_evenement := case when auto then 'Temps écoulé ! ' else '' end || 'Au tour de ' || public.bc_pseudo(p, p.tour) || '.';
  return public.bc_debut_tour(p);
end $$;

-- Les deux decks sont prêts : on pose les cartes et on tire au sort qui commence.
create or replace function public.bc_commencer(p public.bc_parties) returns public.bc_parties language plpgsql security definer set search_path = '' as $$
declare cote int; d jsonb; cartes jsonb;
begin
  p.premier := floor(random() * 2)::int;
  p.plateau := '[[], []]'::jsonb;
  for cote in 0..1 loop
    select j->'deck' into d from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = cote;
    select coalesce(jsonb_agg(public.bc_carte_etat(x #>> '{}', (cote <> p.premier)::int) order by o), '[]'::jsonb) into cartes
      from jsonb_array_elements(d) with ordinality t(x, o);
    p.plateau := jsonb_set(p.plateau, array[cote::text], cartes);
  end loop;
  p.tour := p.premier; p.num_tour := 1; p.manche := 1; p.journal := '[]'::jsonb;
  p.statut := 'jeu';
  p.fin_phase := now() + make_interval(secs => 15 * 4 + 20);
  p.dernier_evenement := '🎲 Tirage au sort : ' || public.bc_pseudo(p, p.premier) || ' commence.';
  return p;
end $$;

-- Draft : 3 cartes au hasard que le joueur n'a pas encore.
create or replace function public.bc_offre(deck jsonb) returns jsonb language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_agg(id), '[]'::jsonb) from (
    select id from public.bc_cartes where not (deck ? id) order by random() limit 3) x
$$;

create or replace function public.bouffon_clash(action text, p_code text default null, options jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  mon_pseudo text;
  p public.bc_parties;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; liste jsonb; moi_j jsonb; ma_place int; n int; i int;
  deck jsonb; k int; c int; s jsonb; cap jsonb; e jsonb; typ text; cib text; cote_cible int; cibles int[]; t int;
  atk int; bonus int; v int; cible_choisie int; cible_allie int; d jsonb; montant int; bloque int; ancien int;
begin
  select pseudo into mon_pseudo from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    loop
      essai := '';
      for x in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.bc_parties (code, hote, joueurs, dernier_evenement)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo)), mon_pseudo || ' a créé la partie.')
          returning * into p;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  select * into p from public.bc_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;
  select j into moi_j from jsonb_array_elements(p.joueurs) j where j->>'id' = moi::text;
  ma_place := (moi_j->>'place')::int;

  if action = 'rejoindre' then
    if moi_j is not null then return to_jsonb(p); end if;
    if jsonb_array_length(p.joueurs) >= 8 then raise exception 'La partie est pleine.'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo);
    p.dernier_evenement := mon_pseudo || case when p.statut in ('choix', 'jeu') then ' regarde la partie.' else ' a rejoint.' end;

  elsif moi_j is null then
    raise exception 'Tu ne joues pas dans cette partie.';

  elsif action = 'quitter' then
    if p.statut in ('choix', 'jeu') and ma_place is not null then raise exception 'Abandonne d''abord la partie.'; end if;
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) with ordinality as x(j, o) where j->>'id' <> moi::text;
    if jsonb_array_length(liste) = 0 then delete from public.bc_parties where id = p.id; return '{}'::jsonb; end if;
    p.joueurs := liste;
    if p.hote = moi then p.hote := (liste->0->>'id')::uuid; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action = 'configurer' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte règle la partie.'; end if;
    p.reglages := jsonb_build_object('mode', case when options->>'mode' in ('libre', 'draft') then options->>'mode' else coalesce(p.reglages->>'mode', 'libre') end);

  elsif action = 'echanger' then
    -- L'hôte choisit qui joue : le joueur choisi passe en tête de file.
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte choisit les joueurs.'; end if;
    select jsonb_agg(j order by (j->>'id' = options->>'id') desc, o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' then
      if p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
      select jsonb_agg(j - 'place' - 'deck' - 'offre' - 'pret' - 'rates' - 'gagne' order by o) into p.joueurs
        from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.statut := 'salon'; p.plateau := '[[], []]'::jsonb; p.tour := null; p.premier := null; p.num_tour := 0; p.manche := 0;
      p.journal := '[]'::jsonb; p.gagnant := null; p.raison := null; p.fin_phase := null;
      p.dernier_evenement := 'Nouvelle partie : en attente de l''hôte.';
    else
      if p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
      if jsonb_array_length(p.joueurs) < 2 then raise exception 'Il faut un adversaire.'; end if;
      select jsonb_agg((j - 'gagne' - 'rates') || case when o <= 2
          then jsonb_build_object('place', o - 1, 'deck', '[]'::jsonb, 'pret', false,
                                  'offre', case when p.reglages->>'mode' = 'draft' then public.bc_offre('[]'::jsonb) else '[]'::jsonb end)
          else jsonb_build_object('place', null) end order by o)
        into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.statut := 'choix'; p.numero := p.numero + 1; p.gagnant := null; p.raison := null; p.journal := '[]'::jsonb;
      p.fin_phase := now() + case when p.reglages->>'mode' = 'draft' then interval '80 seconds' else interval '100 seconds' end;
      p.dernier_evenement := case when p.reglages->>'mode' = 'draft' then 'Draft : choisissez vos cartes !' else 'Choisissez vos 4 cartes !' end;
    end if;

  elsif action = 'deck' then
    -- Mode libre : les 4 cartes d'un coup.
    if p.statut <> 'choix' or ma_place is null then raise exception 'Pas de choix de cartes en cours.'; end if;
    if coalesce(p.reglages->>'mode', 'libre') <> 'libre' then raise exception 'En draft, on choisit une carte à la fois.'; end if;
    deck := coalesce(options->'cartes', '[]'::jsonb);
    if jsonb_typeof(deck) <> 'array' or jsonb_array_length(deck) <> 4 then raise exception 'Choisis 4 cartes.'; end if;
    if (select count(distinct x) from jsonb_array_elements_text(deck) x) <> 4 then raise exception 'Choisis 4 cartes différentes.'; end if;
    if (select count(*) from public.bc_cartes where deck ? id) <> 4 then raise exception 'Carte inconnue.'; end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('deck', deck, 'pret', true) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    p.dernier_evenement := mon_pseudo || ' a choisi ses cartes.';

  elsif action = 'choisir' then
    -- Draft : une carte parmi les 3 proposées.
    if p.statut <> 'choix' or ma_place is null then raise exception 'Pas de choix de cartes en cours.'; end if;
    if coalesce((moi_j->>'pret')::boolean, false) then raise exception 'Ton deck est déjà complet.'; end if;
    essai := options->>'carte';
    if essai is null or not (moi_j->'offre' ? essai) then raise exception 'Cette carte n''est pas proposée.'; end if;
    deck := (moi_j->'deck') || to_jsonb(essai);
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('deck', deck, 'pret', jsonb_array_length(deck) >= 4,
        'offre', case when jsonb_array_length(deck) >= 4 then '[]'::jsonb else public.bc_offre(deck) end) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    p.dernier_evenement := null;

  elsif action = 'capacite' then
    if p.statut <> 'jeu' or ma_place is null then raise exception 'Tu ne joues pas cette partie.'; end if;
    if p.tour <> ma_place then raise exception 'Ce n''est pas ton tour.'; end if;
    k := (options->>'carte')::int; c := (options->>'capacite')::int;
    s := p.plateau->ma_place->k;
    if s is null or (s->>'pv')::int <= 0 then raise exception 'Cette carte est K.O.'; end if;
    if coalesce((s->>'etourdi')::int, 0) > 0 then raise exception 'Cette carte est étourdie ce tour-ci.'; end if;
    cap := s->'caps'->c;
    if cap is null then raise exception 'Capacité inconnue.'; end if;
    if (s->'cd'->>c)::int > 0 then raise exception 'Cette capacité se recharge encore.'; end if;
    atk := (s->>'atk')::int;
    bonus := coalesce((s->'renfort'->>'v')::int, 0);
    cible_choisie := (options->>'cible')::int;
    cible_allie := coalesce((options->>'cible_allie')::int, k);
    -- La cible choisie est vérifiée une fois, avant les effets (un effet peut la mettre K.O. avant le suivant).
    if exists (select 1 from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x
               where coalesce(x->>'cible', case when x->>'type' in ('soin', 'bouclier', 'renfort') then 'soi' else 'ennemi' end) = 'ennemi')
       and (cible_choisie is null or coalesce(((p.plateau->(1 - ma_place)->cible_choisie)->>'pv')::int, 0) <= 0) then
      raise exception 'Choisis une carte adverse encore debout.';
    end if;
    if exists (select 1 from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x where x->>'cible' = 'allie')
       and coalesce(((p.plateau->ma_place->cible_allie)->>'pv')::int, 0) <= 0 then
      raise exception 'Choisis une de tes cartes encore debout.';
    end if;
    for e in select x from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x loop
      typ := e->>'type';
      cib := coalesce(e->>'cible', case when typ in ('soin', 'bouclier', 'renfort') then 'soi' else 'ennemi' end);
      cote_cible := case when cib in ('ennemi', 'ennemis', 'aleatoire') then 1 - ma_place else ma_place end;
      if cib = 'ennemi' then
        cibles := array[cible_choisie];
      elsif cib = 'allie' then
        cibles := array[cible_allie];
      elsif cib = 'soi' then
        cibles := array[k];
      elsif cib in ('ennemis', 'allies') then
        select array_agg(o - 1) into cibles from jsonb_array_elements(p.plateau->cote_cible) with ordinality t(x, o) where (x->>'pv')::int > 0;
      elsif cib = 'aleatoire' then
        select array_agg(o - 1) into cibles from (select o from jsonb_array_elements(p.plateau->cote_cible) with ordinality t(x, o)
          where (x->>'pv')::int > 0 order by random() limit 1) z;
      else
        raise exception 'Cible inconnue : %', cib;
      end if;
      foreach t in array coalesce(cibles, '{}') loop
        d := p.plateau->cote_cible->t;
        continue when (d->>'pv')::int <= 0;   -- une carte K.O. ne reçoit plus rien
        if typ = 'degats' then
          montant := round(public.bc_val(e->'valeur', atk) * (100 + bonus) / 100.0)::int;
          bloque := least(coalesce((d->>'bouclier')::int, 0), montant);
          montant := least((d->>'pv')::int, montant - bloque);
          d := d || jsonb_build_object('pv', (d->>'pv')::int - montant, 'bouclier', coalesce((d->>'bouclier')::int, 0) - bloque);
          p := public.bc_log(p, jsonb_build_object('type', 'degats', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t),
                 'montant', montant, 'bloque', bloque, 'ko', (d->>'pv')::int <= 0));
        elsif typ = 'soin' then
          ancien := (d->>'pv')::int;
          d := d || jsonb_build_object('pv', least((d->>'pvmax')::int, ancien + public.bc_val(e->'valeur', atk)));
          p := public.bc_log(p, jsonb_build_object('type', 'soin', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t),
                 'montant', (d->>'pv')::int - ancien));
        elsif typ = 'bouclier' then
          v := public.bc_val(e->'valeur', atk);
          d := d || jsonb_build_object('bouclier', coalesce((d->>'bouclier')::int, 0) + v);
          p := public.bc_log(p, jsonb_build_object('type', 'bouclier', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t), 'montant', v));
        elsif typ = 'poison' then
          v := public.bc_val(e->'valeur', atk);
          d := d || jsonb_build_object('poison', jsonb_build_object('v', greatest(v, coalesce((d->'poison'->>'v')::int, 0)),
                                       't', greatest(coalesce((e->>'tours')::int, 2), coalesce((d->'poison'->>'t')::int, 0))));
          p := public.bc_log(p, jsonb_build_object('type', 'poison_pose', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t), 'montant', v));
        elsif typ = 'etourdir' then
          d := d || jsonb_build_object('etourdi', greatest(coalesce((d->>'etourdi')::int, 0), coalesce((e->>'tours')::int, 1)));
          p := public.bc_log(p, jsonb_build_object('type', 'etourdir', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t)));
        elsif typ = 'renfort' then
          v := public.bc_nombre(e->'valeur');
          d := d || jsonb_build_object('renfort', jsonb_build_object('v', v, 't', coalesce((e->>'tours')::int, 1)));
          p := public.bc_log(p, jsonb_build_object('type', 'renfort', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t), 'montant', v));
        else
          raise exception 'Effet inconnu : %', typ;
        end if;
        p.plateau := jsonb_set(p.plateau, array[cote_cible::text, t::text], d);
      end loop;
    end loop;
    s := p.plateau->ma_place->k;
    s := jsonb_set(s, array['cd', c::text], to_jsonb(coalesce((cap->>'recharge')::int, 1)));
    p.plateau := jsonb_set(p.plateau, array[ma_place::text, k::text], s);
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('rates', 0) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    p := public.bc_log(p, jsonb_build_object('type', 'capacite', 'src', jsonb_build_array(ma_place, k), 'nom', cap->>'nom'));
    p.dernier_evenement := (s->>'nom') || ' utilise « ' || (cap->>'nom') || ' ».';
    p := public.bc_verifier(p);

  elsif action = 'fin_tour' then
    if p.statut <> 'jeu' or ma_place is null or p.tour <> ma_place then raise exception 'Ce n''est pas ton tour.'; end if;
    p := public.bc_passer(p, false);

  elsif action = 'abandonner' then
    if p.statut not in ('choix', 'jeu') or ma_place is null then raise exception 'Tu ne joues pas cette partie.'; end if;
    if p.statut = 'choix' then p.statut := 'jeu'; end if;
    p := public.bc_finir(p, 1 - ma_place, 'abandon');
    p.dernier_evenement := mon_pseudo || ' abandonne. ' || p.dernier_evenement;

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase + interval '1500 milliseconds' then return to_jsonb(p); end if;
    if p.statut = 'choix' then
      -- Ceux qui n'ont pas fini : on complète leur deck au hasard.
      for i in 0..1 loop
        select j into moi_j from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = i;
        deck := coalesce(moi_j->'deck', '[]'::jsonb);
        liste := case when p.reglages->>'mode' = 'draft' then coalesce(moi_j->'offre', '[]'::jsonb) else '[]'::jsonb end;
        while jsonb_array_length(deck) < 4 loop
          if jsonb_array_length(liste) > 0 then
            -- Draft : une des 3 cartes proposées.
            select x into essai from jsonb_array_elements_text(liste) x order by random() limit 1;
            liste := '[]'::jsonb;
          else
            select id into essai from public.bc_cartes where not (deck ? id) order by random() limit 1;
          end if;
          deck := deck || to_jsonb(essai);
        end loop;
        select jsonb_agg(case when (j->>'place')::int = i then j || jsonb_build_object('deck', deck, 'pret', true, 'offre', '[]'::jsonb) else j end order by o)
          into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      end loop;
    elsif p.statut = 'jeu' then
      p := public.bc_passer(p, true);
    else
      return to_jsonb(p);
    end if;

  else
    raise exception 'Action inconnue.';
  end if;

  -- Les deux decks sont prêts : le combat commence.
  if p.statut = 'choix' and (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'place') is not null and (j->>'pret')::boolean) = 2 then
    p := public.bc_commencer(p);
  end if;

  update public.bc_parties set
    hote = p.hote, statut = p.statut, reglages = p.reglages, joueurs = p.joueurs, plateau = p.plateau, tour = p.tour, premier = p.premier,
    num_tour = p.num_tour, manche = p.manche, journal = p.journal, seq = p.seq, gagnant = p.gagnant, raison = p.raison,
    fin_phase = p.fin_phase, dernier_evenement = p.dernier_evenement, numero = p.numero, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $$;

revoke all on function public.bouffon_clash(text, text, jsonb) from public, anon;
grant execute on function public.bouffon_clash(text, text, jsonb) to authenticated;
revoke all on function public.bc_carte_etat(text, int), public.bc_verifier(public.bc_parties), public.bc_finir(public.bc_parties, int, text),
  public.bc_debut_tour(public.bc_parties), public.bc_passer(public.bc_parties, boolean), public.bc_commencer(public.bc_parties),
  public.bc_offre(jsonb) from public, anon, authenticated;
