-- Loup-garou, version enrichie :
--  • nouveaux rôles : Chasseur (en mourant, il emporte quelqu'un), Salvateur (protège un joueur chaque nuit,
--    jamais deux fois de suite le même), Petite fille (lit en cachette le chat des loups, sans leurs noms) ;
--  • maire : élu par le village au premier matin (et réélu quand il meurt), sa voix compte double ;
--  • vote du village public (on voit qui vote quoi) ou anonyme (on voit seulement les compteurs) ;
--  • deux chats : celui des loups (loups seulement, la petite fille le lit) et celui du village (le jour).

alter table public.lg_parties drop constraint if exists lg_parties_statut_check;
alter table public.lg_parties add constraint lg_parties_statut_check
  check (statut in ('salon', 'salvateur', 'loups', 'voyante', 'sorciere', 'chasseur', 'election', 'jour', 'verdict', 'finie'));
alter table public.lg_parties add column if not exists maire uuid;
alter table public.lg_parties add column if not exists chasseur uuid;          -- chasseur mort qui doit tirer
alter table public.lg_parties add column if not exists apres_chasseur text;    -- matin | verdict
alter table public.lg_nuits add column if not exists protege uuid;
alter table public.lg_nuits add column if not exists votes_jour jsonb not null default '{}'::jsonb;   -- vrais votes en mode anonyme
alter table public.lg_parties alter column reglages set default
  '{"voyante": true, "sorciere": true, "chasseur": true, "salvateur": false, "petite_fille": false, "maire": true, "vote": "public", "secondes": 120}'::jsonb;

-- Chat des loups et du village. Lecture et écriture seulement par les fonctions ci-dessous.
create table if not exists public.lg_chat (
  id bigserial primary key,
  partie_id uuid not null references public.lg_parties(id) on delete cascade,
  numero int not null default 0,
  canal text not null check (canal in ('loups', 'village')),
  joueur uuid not null,
  pseudo text not null,
  texte text not null,
  cree_le timestamptz not null default now()
);
create index if not exists lg_chat_partie on public.lg_chat (partie_id, id);
alter table public.lg_chat enable row level security;

-- Les votes du jour tels qu'on les montre : en mode anonyme, des clés neutres (v1, v2…) triées par cible.
create or replace function public.lg_votes_publics(p public.lg_parties, vrais jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select case when coalesce(p.reglages->>'vote', 'public') = 'anonyme'
    then coalesce((select jsonb_object_agg('v' || o, c) from (select v.value c, row_number() over (order by v.value::text, random()) o from jsonb_each(vrais) v) t), '{}'::jsonb)
    else vrais end
$$;

create or replace function public.lg_nouvelle_nuit(p public.lg_parties) returns public.lg_parties language plpgsql security definer set search_path = '' as $$
begin
  p.nuit := p.nuit + 1;
  insert into public.lg_nuits (partie_id, nuit) values (p.id, p.nuit) on conflict do nothing;
  p.votes := '{}'::jsonb; p.morts_nuit := '[]'::jsonb; p.elimine := null; p.chasseur := null; p.apres_chasseur := null;
  if coalesce((p.roles_partie->>'salvateur')::int, 0) > 0 then
    p.statut := 'salvateur';
    p.fin_phase := now() + case when public.lg_role_vivant(p, 'salvateur') then interval '25 seconds' else interval '8 seconds' end;
    p.dernier_evenement := 'La nuit tombe… Le salvateur se réveille.';
  else
    p.statut := 'loups';
    p.fin_phase := now() + interval '45 seconds';
    p.dernier_evenement := 'La nuit tombe sur le village… Les loups-garous se réveillent.';
  end if;
  return p;
end $$;

-- Un chasseur vient de mourir sans avoir tiré ?
create or replace function public.lg_chasseur_a_tirer(p public.lg_parties, morts uuid[]) returns uuid language sql stable security definer set search_path = '' as $$
  select l.joueur from public.lg_roles l
  where l.partie_id = p.id and l.role = 'chasseur' and l.joueur = any (morts) and not coalesce((l.infos->>'tire')::boolean, false)
  limit 1
$$;

-- Après la nuit (et l'éventuel tir du chasseur) : victoire ? élection du maire ? sinon le débat du jour.
create or replace function public.lg_matin(p public.lg_parties) returns public.lg_parties language plpgsql security definer set search_path = '' as $$
begin
  p := public.lg_verifier(p);
  if p.statut = 'finie' then return p; end if;
  p.votes := '{}'::jsonb; p.elimine := null; p.chasseur := null; p.apres_chasseur := null;
  update public.lg_nuits set votes_jour = '{}'::jsonb where partie_id = p.id and nuit = p.nuit;
  if coalesce((p.reglages->>'maire')::boolean, true) and (p.maire is null or not public.lg_vivant(p, p.maire)) then
    p.statut := 'election';
    p.fin_phase := now() + interval '60 seconds';
    p.dernier_evenement := case when p.maire is null then 'Élisez votre maire : sa voix comptera double.' else 'Le maire est mort ! Élisez-en un nouveau.' end;
    return p;
  end if;
  p.statut := 'jour';
  p.fin_phase := now() + make_interval(secs => coalesce((p.reglages->>'secondes')::int, 120));
  return p;
end $$;

-- Passage à la phase suivante (fin du chrono, ou tout le monde a joué).
create or replace function public.lg_suite(p public.lg_parties) returns public.lg_parties language plpgsql security definer set search_path = '' as $$
declare
  n public.lg_nuits; cible uuid; meilleur numeric; ex int; nom text; morts jsonb := '[]'::jsonb; tireur uuid; vrais jsonb;
  existe_voyante boolean := coalesce((p.roles_partie->>'voyante')::int, 0) > 0;
  existe_sorciere boolean := coalesce((p.roles_partie->>'sorciere')::int, 0) > 0;
begin
  select * into n from public.lg_nuits where partie_id = p.id and nuit = p.nuit for update;

  if p.statut = 'salvateur' then
    p.statut := 'loups';
    p.fin_phase := now() + interval '45 seconds';
    p.dernier_evenement := 'Les loups-garous se réveillent…';
    return p;
  end if;

  if p.statut = 'loups' then
    select (v.value #>> '{}')::uuid into cible from jsonb_each(n.votes_loups) v
      group by v.value order by count(*) desc, random() limit 1;
    update public.lg_nuits set victime = cible where partie_id = p.id and nuit = p.nuit;
    if existe_voyante then
      p.statut := 'voyante';
      p.fin_phase := now() + case when public.lg_role_vivant(p, 'voyante') then interval '25 seconds' else interval '8 seconds' end;
      p.dernier_evenement := 'La voyante se réveille…';
      return p;
    end if;
    p.statut := 'voyante';
  end if;

  if p.statut = 'voyante' then
    if existe_sorciere then
      p.statut := 'sorciere';
      p.fin_phase := now() + case when public.lg_role_vivant(p, 'sorciere') then interval '25 seconds' else interval '8 seconds' end;
      p.dernier_evenement := 'La sorcière se réveille…';
      return p;
    end if;
    p.statut := 'sorciere';
  end if;

  if p.statut = 'sorciere' then
    -- Le matin : la victime des loups meurt, sauf si la sorcière l'a sauvée ou si le salvateur la protégeait.
    select * into n from public.lg_nuits where partie_id = p.id and nuit = p.nuit;
    if n.victime is not null and not n.sauvee and n.victime is distinct from n.protege and public.lg_vivant(p, n.victime) then
      morts := morts || jsonb_build_object('id', n.victime, 'role', public.lg_role(p.id, n.victime));
      p := public.lg_tuer(p, n.victime);
    end if;
    if n.tuee is not null and public.lg_vivant(p, n.tuee) then
      morts := morts || jsonb_build_object('id', n.tuee, 'role', public.lg_role(p.id, n.tuee));
      p := public.lg_tuer(p, n.tuee);
    end if;
    p.morts_nuit := morts;
    select string_agg(x->>'pseudo', ' et ') into nom from jsonb_array_elements(p.joueurs) x
      where exists (select 1 from jsonb_array_elements(morts) m where m->>'id' = x->>'id');
    p.journal := p.journal || jsonb_build_object('nuit', p.nuit, 'texte',
      case when nom is null then 'Nuit ' || p.nuit || ' : personne n''est mort.' else 'Nuit ' || p.nuit || ' : ' || nom || ' ' ||
        case when jsonb_array_length(morts) > 1 then 'sont morts.' else 'est mort.' end end);
    p.dernier_evenement := case when nom is null then 'Le jour se lève : personne n''est mort cette nuit !' else 'Le jour se lève… ' || nom || case when jsonb_array_length(morts) > 1 then ' ont été tués.' else ' a été tué.' end end;
    tireur := public.lg_chasseur_a_tirer(p, array(select (m->>'id')::uuid from jsonb_array_elements(morts) m));
    if tireur is not null then
      p.chasseur := tireur; p.apres_chasseur := 'matin'; p.statut := 'chasseur';
      p.fin_phase := now() + interval '25 seconds';
      p.dernier_evenement := p.dernier_evenement || ' C''était le chasseur : il emporte quelqu''un avec lui !';
      return p;
    end if;
    return public.lg_matin(p);
  end if;

  if p.statut = 'chasseur' then
    update public.lg_roles set infos = infos || '{"tire": true}'::jsonb where partie_id = p.id and joueur = p.chasseur;
    if p.apres_chasseur = 'matin' then return public.lg_matin(p); end if;
    p.chasseur := null; p.apres_chasseur := null;
    p := public.lg_verifier(p);
    if p.statut = 'finie' then return p; end if;
    return public.lg_nouvelle_nuit(p);
  end if;

  if p.statut = 'election' then
    select (v.value #>> '{}')::uuid into cible from jsonb_each(p.votes) v
      where public.lg_vivant(p, (v.value #>> '{}')::uuid) group by v.value order by count(*) desc, random() limit 1;
    if cible is null then
      select (x->>'id')::uuid into cible from jsonb_array_elements(p.joueurs) x where (x->>'vivant')::boolean order by random() limit 1;
    end if;
    p.maire := cible;
    select x->>'pseudo' into nom from jsonb_array_elements(p.joueurs) x where x->>'id' = cible::text;
    p.journal := p.journal || jsonb_build_object('nuit', p.nuit, 'texte', nom || ' est élu maire.');
    p.votes := '{}'::jsonb;
    p.statut := 'jour';
    p.fin_phase := now() + make_interval(secs => coalesce((p.reglages->>'secondes')::int, 120));
    p.dernier_evenement := nom || ' est élu maire ! Débattez, puis votez.';
    return p;
  end if;

  if p.statut = 'jour' then
    -- Le plus voté est éliminé (la voix du maire compte double) ; égalité : personne.
    vrais := case when coalesce(p.reglages->>'vote', 'public') = 'anonyme' then coalesce(n.votes_jour, '{}'::jsonb) else p.votes end;
    select max(c) into meilleur from (select sum(case when v.key = p.maire::text then 2 else 1 end) c from jsonb_each(vrais) v group by v.value) t;
    select count(*) into ex from (select v.value from jsonb_each(vrais) v group by v.value having sum(case when v.key = p.maire::text then 2 else 1 end) = meilleur) t;
    if meilleur is not null and ex = 1 then
      select (v.value #>> '{}')::uuid into cible from jsonb_each(vrais) v group by v.value having sum(case when v.key = p.maire::text then 2 else 1 end) = meilleur;
      p := public.lg_tuer(p, cible);
      p.elimine := jsonb_build_object('id', cible, 'role', public.lg_role(p.id, cible), 'voix', meilleur);
      select x->>'pseudo' into nom from jsonb_array_elements(p.joueurs) x where x->>'id' = cible::text;
      p.dernier_evenement := 'Le village a éliminé ' || nom || '.';
      p.journal := p.journal || jsonb_build_object('nuit', p.nuit, 'texte', 'Jour ' || p.nuit || ' : le village élimine ' || nom || '.');
    else
      p.elimine := null;
      p.dernier_evenement := 'Égalité : personne n''est éliminé.';
      p.journal := p.journal || jsonb_build_object('nuit', p.nuit, 'texte', 'Jour ' || p.nuit || ' : pas d''élimination.');
    end if;
    p.statut := 'verdict';
    p.fin_phase := now() + interval '7 seconds';
    return p;
  end if;

  if p.statut = 'verdict' then
    tireur := case when p.elimine is not null then public.lg_chasseur_a_tirer(p, array[(p.elimine->>'id')::uuid]) end;
    if tireur is not null then
      p.chasseur := tireur; p.apres_chasseur := 'verdict'; p.statut := 'chasseur';
      p.fin_phase := now() + interval '25 seconds';
      p.dernier_evenement := 'C''était le chasseur : il emporte quelqu''un avec lui !';
      return p;
    end if;
    p := public.lg_verifier(p);
    if p.statut = 'finie' then return p; end if;
    return public.lg_nouvelle_nuit(p);
  end if;
  return p;
end $$;

create or replace function public.loup_garou(action text, p_code text default null, options jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  mon_pseudo text;
  p public.lg_parties;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; liste jsonb; moi_j jsonb; mon_role text; cible uuid; nb int; nl int; mes_infos jsonb; n public.lg_nuits; roles text[];
  r jsonb; nom text;
begin
  select pseudo into mon_pseudo from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    loop
      essai := '';
      for k in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.lg_parties (code, hote, joueurs, dernier_evenement)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'vivant', true, 'score', 0)), mon_pseudo || ' a créé la partie.')
          returning * into p;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  select * into p from public.lg_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;
  select j into moi_j from jsonb_array_elements(p.joueurs) j where j->>'id' = moi::text;

  if action = 'rejoindre' then
    if moi_j is not null then return to_jsonb(p); end if;
    if p.statut <> 'salon' then raise exception 'La partie a déjà commencé.'; end if;
    if jsonb_array_length(p.joueurs) >= 16 then raise exception 'La partie est pleine (16 joueurs).'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'vivant', true, 'score', 0);
    p.dernier_evenement := mon_pseudo || ' a rejoint.';

  elsif moi_j is null then
    raise exception 'Tu ne joues pas dans cette partie.';

  elsif action = 'quitter' then
    if p.statut not in ('salon', 'finie') then raise exception 'On ne quitte pas une partie en cours.'; end if;
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) with ordinality as x(j, o) where j->>'id' <> moi::text;
    if jsonb_array_length(liste) = 0 then delete from public.lg_parties where id = p.id; return '{}'::jsonb; end if;
    p.joueurs := liste;
    if p.hote = moi then p.hote := (liste->0->>'id')::uuid; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action = 'configurer' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte règle la partie.'; end if;
    r := p.reglages;
    p.reglages := jsonb_build_object(
      'voyante', coalesce((options->>'voyante')::boolean, (r->>'voyante')::boolean, true),
      'sorciere', coalesce((options->>'sorciere')::boolean, (r->>'sorciere')::boolean, true),
      'chasseur', coalesce((options->>'chasseur')::boolean, (r->>'chasseur')::boolean, true),
      'salvateur', coalesce((options->>'salvateur')::boolean, (r->>'salvateur')::boolean, false),
      'petite_fille', coalesce((options->>'petite_fille')::boolean, (r->>'petite_fille')::boolean, false),
      'maire', coalesce((options->>'maire')::boolean, (r->>'maire')::boolean, true),
      'vote', case when options->>'vote' in ('public', 'anonyme') then options->>'vote' else coalesce(r->>'vote', 'public') end,
      'secondes', case when (options->>'secondes')::int in (60, 90, 120, 180, 240) then (options->>'secondes')::int else coalesce((r->>'secondes')::int, 120) end);

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' then
      if p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
      select jsonb_agg(jsonb_build_object('id', j->>'id', 'pseudo', j->>'pseudo', 'vivant', true, 'score', 0) order by o) into p.joueurs
        from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.statut := 'salon'; p.nuit := 0; p.morts_nuit := '[]'::jsonb; p.votes := '{}'::jsonb; p.elimine := null; p.vainqueur := null;
      p.journal := '[]'::jsonb; p.fin_phase := null; p.roles_partie := '{}'::jsonb; p.maire := null; p.chasseur := null; p.apres_chasseur := null;
      p.dernier_evenement := 'Nouvelle partie : en attente de l''hôte.';
    else
      if p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
      nb := jsonb_array_length(p.joueurs);
      if nb < 4 then raise exception 'Il faut au moins 4 joueurs.'; end if;
      nl := case when nb <= 6 then 1 when nb <= 10 then 2 else 3 end;
      roles := array_fill('loup'::text, array[nl]);
      -- Rôles spéciaux dans cet ordre, tant qu'il reste au moins un simple villageois de côté.
      if coalesce((p.reglages->>'voyante')::boolean, true) then roles := roles || 'voyante'::text; end if;
      if coalesce((p.reglages->>'sorciere')::boolean, true) and nb >= 5 then roles := roles || 'sorciere'::text; end if;
      if coalesce((p.reglages->>'chasseur')::boolean, true) and nb >= 5 and array_length(roles, 1) < nb - 1 then roles := roles || 'chasseur'::text; end if;
      if coalesce((p.reglages->>'salvateur')::boolean, false) and nb >= 6 and array_length(roles, 1) < nb - 1 then roles := roles || 'salvateur'::text; end if;
      if coalesce((p.reglages->>'petite_fille')::boolean, false) and nb >= 6 and array_length(roles, 1) < nb - 1 then roles := roles || 'petite_fille'::text; end if;
      roles := roles || array_fill('villageois'::text, array[greatest(0, nb - coalesce(array_length(roles, 1), 0))]);
      delete from public.lg_roles where partie_id = p.id;
      delete from public.lg_nuits where partie_id = p.id;
      delete from public.lg_chat where partie_id = p.id;
      insert into public.lg_roles (partie_id, joueur, role, infos)
        select p.id, (j->>'id')::uuid, r2.role, case when r2.role = 'sorciere' then '{"vie": true, "mort": true}'::jsonb else '{}'::jsonb end
        from (select j, row_number() over (order by random()) o from jsonb_array_elements(p.joueurs) j) a
        join (select role, row_number() over () o from unnest(roles) role) r2 on r2.o = a.o;
      select jsonb_object_agg(role, c) into p.roles_partie from (select role, count(*) c from public.lg_roles where partie_id = p.id group by role) t;
      select jsonb_agg(jsonb_build_object('id', j->>'id', 'pseudo', j->>'pseudo', 'vivant', true, 'score', 0) order by o) into p.joueurs
        from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.numero := p.numero + 1; p.nuit := 0; p.journal := '[]'::jsonb; p.vainqueur := null; p.maire := null;
      p := public.lg_nouvelle_nuit(p);
      p.fin_phase := p.fin_phase + interval '10 seconds';   -- première nuit : le temps de découvrir son rôle
    end if;

  elsif action = 'agir' then
    mon_role := public.lg_role(p.id, moi);
    cible := nullif(options->>'cible', '')::uuid;
    if cible is not null and not public.lg_vivant(p, cible) then raise exception 'Ce joueur n''est plus en vie.'; end if;
    select * into n from public.lg_nuits where partie_id = p.id and nuit = p.nuit for update;

    if p.statut = 'chasseur' then
      -- Le chasseur est mort : c'est le seul mort qui joue encore une fois.
      if p.chasseur is distinct from moi then raise exception 'Ce n''est pas ton tour.'; end if;
      if cible is null or cible = moi then raise exception 'Choisis qui emporter avec toi.'; end if;
      p := public.lg_tuer(p, cible);
      update public.lg_roles set infos = infos || '{"tire": true}'::jsonb where partie_id = p.id and joueur = moi;
      select x->>'pseudo' into nom from jsonb_array_elements(p.joueurs) x where x->>'id' = cible::text;
      p.morts_nuit := coalesce(p.morts_nuit, '[]'::jsonb) || jsonb_build_object('id', cible, 'role', public.lg_role(p.id, cible), 'chasseur', true);
      p.journal := p.journal || jsonb_build_object('nuit', p.nuit, 'texte', 'Le chasseur ' || mon_pseudo || ' emporte ' || nom || '.');
      p.dernier_evenement := 'Le chasseur a tiré sur ' || nom || ' !';
      p.fin_phase := least(p.fin_phase, now() + interval '4 seconds');
    else
      if not (moi_j->>'vivant')::boolean then raise exception 'Tu es mort… tu ne peux plus agir.'; end if;

      if p.statut = 'salvateur' then
        if mon_role <> 'salvateur' then raise exception 'Ce n''est pas ton tour.'; end if;
        if n.protege is not null then raise exception 'Tu protèges déjà quelqu''un cette nuit.'; end if;
        if cible is null then raise exception 'Choisis qui protéger.'; end if;
        select l.infos into mes_infos from public.lg_roles l where l.partie_id = p.id and l.joueur = moi;
        if mes_infos->>'dernier' = cible::text then raise exception 'Pas deux nuits de suite le même joueur.'; end if;
        update public.lg_nuits set protege = cible where partie_id = p.id and nuit = p.nuit;
        update public.lg_roles set infos = infos || jsonb_build_object('dernier', cible) where partie_id = p.id and joueur = moi;
        p.fin_phase := least(p.fin_phase, now() + interval '3 seconds');

      elsif p.statut = 'loups' then
        if mon_role <> 'loup' then raise exception 'Ce n''est pas ton tour.'; end if;
        if cible is not null and public.lg_role(p.id, cible) = 'loup' then raise exception 'On ne mange pas un autre loup !'; end if;
        update public.lg_nuits set votes_loups = case when cible is null then votes_loups - moi::text else jsonb_set(votes_loups, array[moi::text], to_jsonb(cible::text)) end
          where partie_id = p.id and nuit = p.nuit returning * into n;
        select count(*) into nl from public.lg_roles l where l.partie_id = p.id and l.role = 'loup' and public.lg_vivant(p, l.joueur);
        if (select count(*) from jsonb_each(n.votes_loups)) >= nl and (select count(distinct value) from jsonb_each(n.votes_loups)) = 1 then
          p.fin_phase := least(p.fin_phase, now() + interval '2 seconds');
        end if;

      elsif p.statut = 'voyante' then
        if mon_role <> 'voyante' then raise exception 'Ce n''est pas ton tour.'; end if;
        if n.vue is not null then raise exception 'Tu as déjà regardé quelqu''un cette nuit.'; end if;
        if cible is null or cible = moi then raise exception 'Choisis un joueur.'; end if;
        update public.lg_nuits set vue = cible where partie_id = p.id and nuit = p.nuit;
        update public.lg_roles set infos = jsonb_set(infos, '{vus}', coalesce(infos->'vus', '[]'::jsonb) ||
            jsonb_build_object('id', cible, 'role', public.lg_role(p.id, cible), 'nuit', p.nuit))
          where partie_id = p.id and joueur = moi;
        p.fin_phase := least(p.fin_phase, now() + interval '4 seconds');

      elsif p.statut = 'sorciere' then
        if mon_role <> 'sorciere' then raise exception 'Ce n''est pas ton tour.'; end if;
        select l.infos into mes_infos from public.lg_roles l where l.partie_id = p.id and l.joueur = moi;
        if options->>'potion' = 'vie' then
          if not coalesce((mes_infos->>'vie')::boolean, false) then raise exception 'Potion de vie déjà utilisée.'; end if;
          if n.victime is null or n.sauvee then raise exception 'Personne à sauver.'; end if;
          update public.lg_nuits set sauvee = true where partie_id = p.id and nuit = p.nuit;
          update public.lg_roles set infos = infos || '{"vie": false}'::jsonb where partie_id = p.id and joueur = moi;
        elsif options->>'potion' = 'mort' then
          if not coalesce((mes_infos->>'mort')::boolean, false) then raise exception 'Potion de mort déjà utilisée.'; end if;
          if cible is null or cible = moi then raise exception 'Choisis qui empoisonner.'; end if;
          if n.tuee is not null then raise exception 'Déjà fait cette nuit.'; end if;
          update public.lg_nuits set tuee = cible where partie_id = p.id and nuit = p.nuit;
          update public.lg_roles set infos = infos || '{"mort": false}'::jsonb where partie_id = p.id and joueur = moi;
        elsif options->>'potion' = 'fini' then
          p.fin_phase := least(p.fin_phase, now() + interval '3 seconds');
        else
          raise exception 'Action inconnue.';
        end if;

      elsif p.statut = 'election' then
        p.votes := case when cible is null then p.votes - moi::text else jsonb_set(p.votes, array[moi::text], to_jsonb(cible::text)) end;
        select count(*) into nb from jsonb_array_elements(p.joueurs) x where (x->>'vivant')::boolean;
        if (select count(*) from jsonb_each(p.votes)) >= nb then p.fin_phase := least(p.fin_phase, now() + interval '4 seconds'); end if;

      elsif p.statut = 'jour' then
        if cible = moi then raise exception 'Tu ne peux pas voter contre toi.'; end if;
        if coalesce(p.reglages->>'vote', 'public') = 'anonyme' then
          update public.lg_nuits set votes_jour = case when cible is null then votes_jour - moi::text else jsonb_set(votes_jour, array[moi::text], to_jsonb(cible::text)) end
            where partie_id = p.id and nuit = p.nuit returning * into n;
          p.votes := public.lg_votes_publics(p, n.votes_jour);
        else
          p.votes := case when cible is null then p.votes - moi::text else jsonb_set(p.votes, array[moi::text], to_jsonb(cible::text)) end;
        end if;
        select count(*) into nb from jsonb_array_elements(p.joueurs) x where (x->>'vivant')::boolean;
        if (select count(*) from jsonb_each(p.votes)) >= nb then p.fin_phase := least(p.fin_phase, now() + interval '5 seconds'); end if;
      else
        raise exception 'Ce n''est pas le moment.';
      end if;
    end if;

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase + interval '1 second' then return to_jsonb(p); end if;
    p := public.lg_suite(p);

  else
    raise exception 'Action inconnue.';
  end if;

  update public.lg_parties set
    hote = p.hote, statut = p.statut, reglages = p.reglages, joueurs = p.joueurs, roles_partie = p.roles_partie, nuit = p.nuit,
    morts_nuit = p.morts_nuit, votes = p.votes, elimine = p.elimine, vainqueur = p.vainqueur, journal = p.journal,
    maire = p.maire, chasseur = p.chasseur, apres_chasseur = p.apres_chasseur,
    fin_phase = p.fin_phase, dernier_evenement = p.dernier_evenement, numero = p.numero, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $$;

-- Ce que je sais : mon rôle, mes complices loups, mes visions, mes potions, ma protection, mon vote secret.
create or replace function public.loup_garou_moi(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare moi uuid := auth.uid(); p public.lg_parties; r public.lg_roles; n public.lg_nuits; res jsonb;
begin
  select * into p from public.lg_parties where id = p_id;
  select * into r from public.lg_roles where partie_id = p_id and joueur = moi;
  if p.id is null or r.joueur is null then return null; end if;
  select * into n from public.lg_nuits where partie_id = p_id and nuit = p.nuit;
  res := jsonb_build_object('role', r.role, 'numero', p.numero,
    'mon_vote', case when coalesce(p.reglages->>'vote', 'public') = 'anonyme' then n.votes_jour->>moi::text end);
  if r.role = 'loup' then
    res := res || jsonb_build_object('loups', (select jsonb_agg(joueur) from public.lg_roles where partie_id = p_id and role = 'loup'),
      'votes_loups', case when p.statut = 'loups' then coalesce(n.votes_loups, '{}'::jsonb) else '{}'::jsonb end);
  elsif r.role = 'voyante' then
    res := res || jsonb_build_object('vus', coalesce(r.infos->'vus', '[]'::jsonb), 'a_vu', n.vue is not null);
  elsif r.role = 'sorciere' then
    res := res || jsonb_build_object('vie', coalesce((r.infos->>'vie')::boolean, false), 'mort', coalesce((r.infos->>'mort')::boolean, false),
      'victime', case when p.statut = 'sorciere' then n.victime end, 'sauvee', coalesce(n.sauvee, false), 'tuee', n.tuee);
  elsif r.role = 'salvateur' then
    res := res || jsonb_build_object('dernier', r.infos->>'dernier', 'protege', n.protege);
  end if;
  return res;
end $$;

-- Écrire dans un chat. Loups : seulement les loups vivants. Village : les vivants, quand il fait jour.
create or replace function public.lg_parler(p_id uuid, p_canal text, p_texte text) returns void
language plpgsql security definer set search_path = '' as $$
declare moi uuid := auth.uid(); p public.lg_parties; mon_pseudo text; t text := left(btrim(coalesce(p_texte, '')), 200);
begin
  select * into p from public.lg_parties where id = p_id;
  if p.id is null or not p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then raise exception 'Tu ne joues pas dans cette partie.'; end if;
  if t = '' then return; end if;
  if not public.lg_vivant(p, moi) then raise exception 'Les morts ne parlent pas…'; end if;
  if p_canal = 'loups' then
    if public.lg_role(p.id, moi) <> 'loup' then raise exception 'Ce chat est réservé aux loups.'; end if;
  elsif p_canal = 'village' then
    if p.statut not in ('jour', 'election', 'verdict', 'chasseur') then raise exception 'Le village dort : on parle quand le jour se lève.'; end if;
  else raise exception 'Chat inconnu.';
  end if;
  select pseudo into mon_pseudo from public.joueurs where id = moi;
  insert into public.lg_chat (partie_id, numero, canal, joueur, pseudo, texte) values (p.id, p.numero, p_canal, moi, mon_pseudo, t);
end $$;

-- Lire les chats : le village pour tous les joueurs de la partie ; les loups pour les loups,
-- et pour la petite fille sans les noms (« Un loup »).
create or replace function public.lg_chat_lire(p_id uuid, p_depuis bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare moi uuid := auth.uid(); p public.lg_parties; mon_role text;
begin
  select * into p from public.lg_parties where id = p_id;
  if p.id is null or not p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then return '[]'::jsonb; end if;
  mon_role := public.lg_role(p.id, moi);
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'canal', c.canal,
      'joueur', case when c.canal = 'loups' and mon_role <> 'loup' and p.statut <> 'finie' then null else c.joueur end,
      'pseudo', case when c.canal = 'loups' and mon_role <> 'loup' and p.statut <> 'finie' then 'Un loup' else c.pseudo end,
      'texte', c.texte, 'cree_le', c.cree_le) order by c.id)
    from public.lg_chat c
    where c.partie_id = p.id and c.numero = p.numero and c.id > coalesce(p_depuis, 0)
      and (c.canal = 'village' or mon_role in ('loup', 'petite_fille') or p.statut = 'finie')), '[]'::jsonb);
end $$;

revoke all on function public.loup_garou(text, text, jsonb), public.loup_garou_moi(uuid), public.lg_parler(uuid, text, text), public.lg_chat_lire(uuid, bigint) from public, anon;
grant execute on function public.loup_garou(text, text, jsonb), public.loup_garou_moi(uuid), public.lg_parler(uuid, text, text), public.lg_chat_lire(uuid, bigint) to authenticated;
revoke all on function public.lg_votes_publics(public.lg_parties, jsonb), public.lg_chasseur_a_tirer(public.lg_parties, uuid[]), public.lg_matin(public.lg_parties),
  public.lg_suite(public.lg_parties), public.lg_nouvelle_nuit(public.lg_parties) from public, anon, authenticated;

-- Nouveau message : simple signal (sans le texte) sur le sujet de la partie ; chaque page relit ce qu'elle a le droit de voir.
create or replace function public.diffuser_lg_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform realtime.send(jsonb_build_object('type', 'INSERT', 'new', jsonb_build_object('id', new.id, 'canal', new.canal)), 'lg_chat', 'partie:' || new.partie_id, false);
  exception when others then null;
  end;
  return null;
end $$;
revoke execute on function public.diffuser_lg_chat() from public, anon, authenticated;
drop trigger if exists lg_chat_diffuser on public.lg_chat;
create trigger lg_chat_diffuser after insert on public.lg_chat for each row execute function public.diffuser_lg_chat();
