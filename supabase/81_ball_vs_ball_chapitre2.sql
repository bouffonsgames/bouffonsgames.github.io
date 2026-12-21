-- Ball vs Ball, chapitre 2 de la grosse mise à jour : les manches et le draft.
-- • Deux modes, choisis par l'hôte dans le salon : « rapide » (une seule manche, comme avant) et « classique » (BO5).
-- • Classique en 1 contre 1 : le premier à 3 manches gagnées l'emporte.
--   Classique à 3 joueurs ou plus : 5 manches fixes avec des points (1ᵉʳ 3, 2ᵉ 2, 3ᵉ 1, 4ᵉ 0), le plus de points gagne.
-- • Calendrier : manche 1 = le build (1 pouvoir puis 2 passifs), manches 2 et 4 = 1 nouveau passif parmi 3,
--   manches 3 et 5 = améliorer d'un niveau son pouvoir ou un de ses passifs. On garde son pouvoir toute la partie.
-- • Rerolls : 1 par choix de carte (même rang, sans les cartes affichées). Le dernier d'une manche gagne 1 reroll
--   de plus, gardé jusqu'à son prochain choix de carte.
-- • Égalité dans une manche (personne ne survit, ou combat trop long) : la manche est rejouée avec les mêmes cartes.
-- • Entre deux manches : 30 s pour choisir (plus 4 s pour lire le résultat), puis choix au hasard.
-- • Un joueur qui quitte une partie classique perd les manches restantes.
-- Les parties déjà commencées restent en mode « rapide » et se jouent comme avant.
-- (appliquée sur Supabase sous le nom ball_vs_ball_chapitre2)

alter table public.bvb_parties
  add column if not exists mode text not null default 'rapide',
  add column if not exists manche int not null default 0,
  add column if not exists historique jsonb not null default '[]'::jsonb,
  add column if not exists rang_choix int,
  add column if not exists partis jsonb not null default '[]'::jsonb;
-- Nouveau statut « choix » : l'écran entre deux manches.
alter table public.bvb_parties drop constraint if exists bvb_parties_statut_check,
  add constraint bvb_parties_statut_check check (statut in ('salon', 'draft', 'choix', 'placement', 'combat', 'finie'));
do $$ begin
  alter table public.bvb_parties add constraint bvb_parties_mode_valide check (mode in ('rapide', 'classique'));
exception when duplicate_object then null;
end $$;

-- Rôle d'une manche du mode classique.
create or replace function public.bvb_calendrier(manche int) returns text language sql immutable set search_path = '' as $$
  select case when manche <= 1 then 'build' when manche in (2, 4) then 'passif' else 'amelioration' end
$$;

-- Les niveaux d'un joueur, alignés sur ses cartes (1 par défaut).
create or replace function public.bvb_niveaux(j jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(coalesce(case when coalesce(j->'niveaux'->>(o - 1)::int, '') ~ '^[123]$' then (j->'niveaux'->>(o - 1)::int)::int end, 1) order by o), '[]'::jsonb)
  from jsonb_array_elements_text(coalesce(j->'cartes', '[]'::jsonb)) with ordinality as x(c, o)
$$;

-- Choix fait au hasard (bille test, ou temps écoulé) pour la manche en cours.
create or replace function public.bvb_choix_auto(j jsonb, manche int, rang int) returns jsonb language plpgsql set search_path = '' as $$
declare c text; i int; nvx jsonb := public.bvb_niveaux(j); cartes jsonb := coalesce(j->'cartes', '[]'::jsonb);
begin
  if coalesce((j->>'choix_fait')::boolean, false) then return j; end if;
  if public.bvb_calendrier(manche) = 'passif' then
    select x into c from jsonb_array_elements_text(coalesce(j->'offre', '[]'::jsonb)) x
      where not cartes ? x and not public.bvb_incompatible(x, cartes) order by random() limit 1;
    if c is null then c := public.bvb_offre(1, coalesce(rang, 1), cartes)->>0; end if;
    if c is null then return j || jsonb_build_object('offre', '[]'::jsonb, 'choix_fait', true); end if;
    return j || jsonb_build_object('cartes', cartes || to_jsonb(c), 'niveaux', nvx || '1'::jsonb, 'offre', '[]'::jsonb, 'choix_fait', true,
      'dernier_choix', jsonb_build_object('type', 'passif', 'carte', c, 'niveau', 1, 'auto', true));
  end if;
  select (o - 1)::int into i from jsonb_array_elements(nvx) with ordinality as x(v, o) where (v #>> '{}')::int < 3 order by random() limit 1;
  if i is null then return j || jsonb_build_object('niveaux', nvx, 'choix_fait', true); end if;
  return j || jsonb_build_object('niveaux', jsonb_set(nvx, array[i::text], to_jsonb((nvx->>i)::int + 1)), 'choix_fait', true,
    'dernier_choix', jsonb_build_object('type', 'amelioration', 'carte', cartes->>i, 'niveau', (nvx->>i)::int + 1, 'auto', true));
end $$;

-- Nouvelle manche (ou manche rejouée) : on se replace. Les billes test reçoivent un départ au hasard.
create or replace function public.bvb_ouvrir_placement(p public.bvb_parties) returns public.bvb_parties language plpgsql set search_path = '' as $$
declare n int := jsonb_array_length(p.joueurs);
begin
  select jsonb_agg(case when coalesce((j->>'test')::boolean, false)
      then (j - 'depart' - 'offre') || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int, n))
      else j - 'depart' - 'offre' end order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
  p.statut := 'placement'; p.numero := p.numero + 1; p.debut := null; p.fin_phase := now() + interval '30 seconds';
  return p;
end $$;

-- Choix entre deux manches : nouveau passif (manches 2 et 4) ou amélioration (manches 3 et 5).
create or replace function public.bvb_ouvrir_choix(p public.bvb_parties) returns public.bvb_parties language plpgsql set search_path = '' as $$
declare role text := public.bvb_calendrier(p.manche);
begin
  p.rang_choix := case when role = 'passif' then public.bvb_rang_tour() end;
  select jsonb_agg(case when coalesce((z.j->>'test')::boolean, false) then public.bvb_choix_auto(z.j, p.manche, p.rang_choix) else z.j end order by z.o)
    into p.joueurs
    from (select o, case when role = 'passif'
                  then j || jsonb_build_object('niveaux', public.bvb_niveaux(j), 'choix_fait', false, 'dernier_choix', null,
                    'offre', public.bvb_offre_partie(1, p.mode_test, p.rang_choix, coalesce(j->'cartes', '[]'::jsonb)),
                    'rerolls', 1 + coalesce((j->>'bonus')::int, 0), 'bonus', 0)
                  else j || jsonb_build_object('niveaux', public.bvb_niveaux(j), 'offre', '[]'::jsonb, 'dernier_choix', null,
                    'choix_fait', not exists (select 1 from jsonb_array_elements(public.bvb_niveaux(j)) v where (v #>> '{}')::int < 3)) end as j
          from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)) z;
  p.statut := 'choix'; p.debut := null; p.fin_phase := now() + interval '34 seconds';
  p.dernier_evenement := case when role = 'passif' then 'Manche ' || p.manche || ' : choisissez un nouveau passif !'
                              else 'Manche ' || p.manche || ' : améliorez une carte !' end;
  if not exists (select 1 from jsonb_array_elements(p.joueurs) j where not coalesce((j->>'choix_fait')::boolean, false)) then
    p := public.bvb_ouvrir_placement(p);
  end if;
  return p;
end $$;

-- Fin d'une partie classique : le vainqueur (plus de manches gagnées, ou plus de points, puis plus de 1ʳᵉˢ places).
create or replace function public.bvb_terminer(p public.bvb_parties, raison text) returns public.bvb_parties language plpgsql set search_path = '' as $$
declare meilleur jsonb; second jsonb;
begin
  select j into meilleur from jsonb_array_elements(p.joueurs) j
    order by coalesce((j->>'score')::int, 0) desc, coalesce((j->>'victoires')::int, 0) desc limit 1;
  select j into second from jsonb_array_elements(p.joueurs) j where j->>'id' <> meilleur->>'id'
    order by coalesce((j->>'score')::int, 0) desc, coalesce((j->>'victoires')::int, 0) desc limit 1;
  p.statut := 'finie'; p.fin_phase := null; p.debut := null;
  if second is not null and coalesce((second->>'score')::int, 0) = coalesce((meilleur->>'score')::int, 0)
     and coalesce((second->>'victoires')::int, 0) = coalesce((meilleur->>'victoires')::int, 0) then
    p.gagnant := null; p.raison := 'egalite'; p.dernier_evenement := 'Partie terminée : égalité !';
  else
    p.gagnant := (meilleur->>'id')::uuid; p.raison := raison; p.dernier_evenement := (meilleur->>'pseudo') || ' remporte la partie !';
  end if;
  return p;
end $$;

-- Fin d'une manche du mode classique. g : place du survivant (-1 : personne). classement : la position de chaque place (0 = 1ᵉʳ).
create or replace function public.bvb_fin_manche(p public.bvb_parties, g int, classement jsonb) returns public.bvb_parties language plpgsql set search_path = '' as $$
declare n int := jsonb_array_length(p.joueurs); duel boolean; pire int; cl jsonb := classement; ok boolean;
begin
  duel := n + jsonb_array_length(coalesce(p.partis, '[]'::jsonb)) = 2;
  if g is null or g < 0 or g >= n then   -- égalité : on rejoue la manche, avec les mêmes cartes
    p.historique := coalesce(p.historique, '[]'::jsonb) || jsonb_build_object('manche', p.manche, 'gagnant', -1, 'rejouee', true);
    p.resultat := coalesce(p.resultat, '{}'::jsonb) || jsonb_build_object('rejouee', true, 'gagnant', -1);
    p := public.bvb_ouvrir_placement(p);
    p.dernier_evenement := 'Égalité : la manche ' || p.manche || ' est rejouée !';
    return p;
  end if;
  -- Classement : envoyé par le client à 3 ou plus ; sinon le survivant est 1ᵉʳ et tous les autres derniers ex æquo.
  ok := n > 2 and coalesce(jsonb_typeof(cl) = 'array', false);
  if ok then ok := jsonb_array_length(cl) = n; end if;
  if ok then ok := not exists (select 1 from jsonb_array_elements(cl) v
                               where case when jsonb_typeof(v) <> 'number' then true else (v #>> '{}')::numeric not in (0, 1, 2, 3, 4, 5, 6, 7, 8) end); end if;
  if ok then ok := (cl->>g)::int = 0 and (select count(*) from jsonb_array_elements(cl) v where (v #>> '{}')::int = 0) = 1
                   and not exists (select 1 from jsonb_array_elements(cl) v where (v #>> '{}')::int >= n); end if;
  if not ok then
    select jsonb_agg(case when o - 1 = g then 0 else n - 1 end order by o) into cl from generate_series(1, n) o;
  end if;
  select max((v #>> '{}')::int) into pire from jsonb_array_elements(cl) v;
  select jsonb_agg(j || jsonb_build_object(
      'score', coalesce((j->>'score')::int, 0) + case when duel then (case when pos = 0 then 1 else 0 end) else greatest(0, 3 - pos) end,
      'victoires', coalesce((j->>'victoires')::int, 0) + case when pos = 0 then 1 else 0 end,
      'bonus', coalesce((j->>'bonus')::int, 0) + case when pos = pire then 1 else 0 end) order by o)
    into p.joueurs
    from (select j, o, (cl->>((j->>'place')::int))::int as pos from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)) z;
  p.historique := coalesce(p.historique, '[]'::jsonb) || jsonb_build_object('manche', p.manche, 'gagnant', g, 'classement', cl,
    'scores', (select jsonb_agg(coalesce((j->>'score')::int, 0) order by (j->>'place')::int) from jsonb_array_elements(p.joueurs) j));
  p.resultat := coalesce(p.resultat, '{}'::jsonb) || jsonb_build_object('gagnant', g, 'classement', cl, 'rejouee', false);
  if (duel and exists (select 1 from jsonb_array_elements(p.joueurs) j where (j->>'score')::int >= 3)) or (not duel and p.manche >= 5) then
    return public.bvb_terminer(p, case when duel then 'ko' else 'points' end);
  end if;
  p.manche := p.manche + 1;
  return public.bvb_ouvrir_choix(p);
end $$;

-- Un joueur quitte une partie classique en cours : il perd les manches restantes.
create or replace function public.bvb_abandon(p public.bvb_parties, qui uuid) returns public.bvb_parties language plpgsql set search_path = '' as $$
declare parti jsonb; n int;
begin
  select j into parti from jsonb_array_elements(p.joueurs) j where j->>'id' = qui::text;
  p.partis := coalesce(p.partis, '[]'::jsonb) || jsonb_build_object('id', parti->'id', 'pseudo', parti->'pseudo', 'avatar', parti->'avatar',
    'score', coalesce((parti->>'score')::int, 0), 'victoires', coalesce((parti->>'victoires')::int, 0), 'place', parti->'place', 'manche', p.manche);
  -- Les places restent contiguës (0, 1, 2…), dans le même ordre.
  select coalesce(jsonb_agg(j || jsonb_build_object('place', rn - 1) order by rn), '[]'::jsonb) into p.joueurs
    from (select j, row_number() over (order by (j->>'place')::int) as rn from jsonb_array_elements(p.joueurs) j where j->>'id' <> qui::text) z;
  n := jsonb_array_length(p.joueurs);
  if n <= 1 then return public.bvb_terminer(p, 'abandon'); end if;
  if p.statut in ('placement', 'combat') then   -- le combat change de joueurs : la manche reprend au placement
    p := public.bvb_ouvrir_placement(p);
  elsif p.statut = 'choix' and not exists (select 1 from jsonb_array_elements(p.joueurs) j where not coalesce((j->>'choix_fait')::boolean, false)) then
    p := public.bvb_ouvrir_placement(p);
  elsif p.statut = 'draft' then   -- les zones changent avec le nombre de joueurs
    select jsonb_agg(case when coalesce((j->>'test')::boolean, false) then j || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int, n)) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) < 3) then
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds';
    end if;
  end if;
  return p;
end $$;

create or replace function public.ball_vs_ball(action text, p_code text default null, options jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  moi uuid := auth.uid();
  mon_pseudo text; mon_avatar text;
  p public.bvb_parties;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; liste jsonb; moi_j jsonb; ma_place int; px numeric; py numeric; pa numeric; g int; n int; zn jsonb; nv int; i int; nvx jsonb;
begin
  select pseudo, avatar into mon_pseudo, mon_avatar from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    if not public.bvb_acces() then raise exception 'Ball vs Ball est en maintenance.' using errcode = '42501'; end if;
    loop
      essai := '';
      for i in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.bvb_parties (code, hote, joueurs, dernier_evenement)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'avatar', mon_avatar)), mon_pseudo || ' a créé la partie.')
          returning * into p;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  select * into p from public.bvb_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;
  select j into moi_j from jsonb_array_elements(p.joueurs) j where j->>'id' = moi::text;
  ma_place := (moi_j->>'place')::int;

  if action = 'rejoindre' then
    if moi_j is not null then return to_jsonb(p); end if;
    if not public.bvb_acces(code_vise) then raise exception 'Ball vs Ball est en maintenance : il faut être invité pour jouer.' using errcode = '42501'; end if;
    if jsonb_array_length(p.joueurs) >= 4 or p.statut <> 'salon' then raise exception 'La partie est pleine (4 joueurs maximum).'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'avatar', mon_avatar);
    p.dernier_evenement := mon_pseudo || ' a rejoint.';

  elsif moi_j is null then
    raise exception 'Tu ne joues pas dans cette partie.';

  elsif action = 'quitter' then
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) with ordinality as x(j, o) where j->>'id' <> moi::text;
    if not exists (select 1 from jsonb_array_elements(liste) j where not coalesce((j->>'test')::boolean, false)) then
      delete from public.bvb_parties where id = p.id; return '{}'::jsonb;
    end if;
    if p.hote = moi then p.hote := (select (j->>'id')::uuid from jsonb_array_elements(liste) j where not coalesce((j->>'test')::boolean, false) limit 1); end if;
    if p.mode = 'classique' and p.statut in ('draft', 'choix', 'placement', 'combat') then
      p := public.bvb_abandon(p, moi);
      p.dernier_evenement := mon_pseudo || ' a quitté la partie' || case when p.statut = 'finie' and p.gagnant is not null
        then ' : ' || (select j->>'pseudo' from jsonb_array_elements(p.joueurs) j where j->>'id' = p.gagnant::text) || ' remporte la partie !'
        else ' : il perd les manches restantes.' end;
    else
      p.joueurs := liste;
      if p.statut in ('draft', 'choix', 'placement', 'combat') then p.statut := 'salon'; p.debut := null; p.fin_phase := null; end if;
      p.dernier_evenement := mon_pseudo || ' est parti.';
    end if;

  elsif action = 'ajouter_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut ajouter la bille test.'; end if;
    if jsonb_array_length(p.joueurs) >= 4 then raise exception 'La partie est pleine (4 joueurs maximum).'; end if;
    n := (select count(*) from jsonb_array_elements(p.joueurs) j where coalesce((j->>'test')::boolean, false)) + 1;
    p.joueurs := p.joueurs || jsonb_build_object('id', ('00000000-0000-4000-8000-0000000000b' || n)::uuid, 'pseudo', 'Bille test ' || n, 'test', true);
    p.dernier_evenement := 'La bille test arrive.';

  elsif action = 'retirer_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut retirer la bille test.'; end if;
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)
      where not coalesce((j->>'test')::boolean, false);

  elsif action = 'mode_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut changer le mode test.'; end if;
    if not public.bvb_acces() then raise exception 'Le mode test est réservé aux testeurs.' using errcode = '42501'; end if;
    p.mode_test := coalesce((options->>'actif')::boolean, not p.mode_test);
    p.dernier_evenement := case when p.mode_test then 'Mode test activé : toutes les cartes au choix, avec leur niveau.' else 'Mode test désactivé.' end;

  elsif action = 'mode' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut choisir le mode.'; end if;
    essai := options->>'mode';
    if essai is null or essai not in ('rapide', 'classique') then raise exception 'Mode inconnu.'; end if;
    p.mode := essai;
    p.dernier_evenement := case when essai = 'classique' then 'Mode Classique (BO5).' else 'Mode Partie rapide.' end;

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' and p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
    if action = 'lancer' and p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
    n := jsonb_array_length(p.joueurs);
    if n < 2 then raise exception 'Il faut au moins un adversaire.'; end if;
    p.rangs := jsonb_build_array(public.bvb_rang_tour(), public.bvb_rang_tour(), public.bvb_rang_tour());
    select jsonb_agg(case when coalesce((j->>'test')::boolean, false)
          then public.bvb_completer((j - 'depart' - 'cartes' - 'offre' - 'niveaux') || jsonb_build_object('place', o - 1, 'depart', public.bvb_depart_hasard((o - 1)::int, n)), p.rangs)
          else (j - 'depart' - 'cartes' - 'niveaux') || jsonb_build_object('place', o - 1, 'cartes', '[]'::jsonb, 'niveaux', '[]'::jsonb,
                 'offre', public.bvb_offre_partie(0, p.mode_test, (p.rangs->>0)::int, '[]'::jsonb)) end
          || jsonb_build_object('score', 0, 'victoires', 0, 'bonus', 0, 'rerolls', 1, 'choix_fait', false, 'dernier_choix', null) order by o)
      into p.joueurs from (select j, row_number() over (order by (j->>'id' = p.hote::text) desc, o) as o
                           from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)) z;
    p.statut := 'draft'; p.numero := p.numero + 1; p.debut := null; p.resultat := null; p.gagnant := null; p.raison := null;
    p.manche := 1; p.historique := '[]'::jsonb; p.partis := '[]'::jsonb; p.rang_choix := null;
    p.fin_phase := now() + case when p.mode_test then interval '180 seconds' else interval '45 seconds' end;
    p.dernier_evenement := 'Draft des cartes !';

  elsif action = 'choisir' and p.statut = 'draft' then
    if ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    if jsonb_array_length(coalesce(moi_j->'cartes', '[]'::jsonb)) >= 3 then raise exception 'Tu as déjà tes 3 cartes.'; end if;
    essai := options->>'carte';
    if essai is null or not (coalesce(moi_j->'offre', '[]'::jsonb) ? essai) then raise exception 'Cette carte n''est pas proposée.'; end if;
    nv := case when p.mode_test and coalesce(options->>'niveau', '') ~ '^[123]$' then (options->>'niveau')::int else 1 end;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object(
          'cartes', (j->'cartes') || to_jsonb(essai),
          'niveaux', coalesce(j->'niveaux', '[]'::jsonb) || to_jsonb(nv),
          'rerolls', 1,
          'offre', case when jsonb_array_length(j->'cartes') + 1 >= 3 then '[]'::jsonb
                        else public.bvb_offre_partie(jsonb_array_length(j->'cartes') + 1, p.mode_test,
                               (p.rangs->>(jsonb_array_length(j->'cartes') + 1))::int, (j->'cartes') || to_jsonb(essai)) end) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) < 3) then
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';
    end if;

  elsif action = 'choisir' and p.statut = 'choix' then   -- manches 2 et 4 : un nouveau passif
    if ma_place is null or public.bvb_calendrier(p.manche) <> 'passif' then raise exception 'Ce n''est pas le moment.'; end if;
    if coalesce((moi_j->>'choix_fait')::boolean, false) then raise exception 'Tu as déjà choisi.'; end if;
    essai := options->>'carte';
    if essai is null or not (coalesce(moi_j->'offre', '[]'::jsonb) ? essai) then raise exception 'Cette carte n''est pas proposée.'; end if;
    nv := case when p.mode_test and coalesce(options->>'niveau', '') ~ '^[123]$' then (options->>'niveau')::int else 1 end;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object(
          'cartes', coalesce(j->'cartes', '[]'::jsonb) || to_jsonb(essai), 'niveaux', public.bvb_niveaux(j) || to_jsonb(nv),
          'offre', '[]'::jsonb, 'choix_fait', true, 'dernier_choix', jsonb_build_object('type', 'passif', 'carte', essai, 'niveau', nv)) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where not coalesce((j->>'choix_fait')::boolean, false)) then
      p := public.bvb_ouvrir_placement(p); p.dernier_evenement := 'Manche ' || p.manche || ' : choisissez votre départ !';
    end if;

  elsif action = 'choisir' then
    raise exception 'Ce n''est pas le moment.';

  elsif action = 'ameliorer' then   -- manches 3 et 5 : un niveau de plus sur le pouvoir ou un passif
    if p.statut <> 'choix' or ma_place is null or public.bvb_calendrier(p.manche) <> 'amelioration' then raise exception 'Ce n''est pas le moment.'; end if;
    if coalesce((moi_j->>'choix_fait')::boolean, false) then raise exception 'Tu as déjà choisi.'; end if;
    essai := options->>'carte';
    select (o - 1)::int into i from jsonb_array_elements_text(coalesce(moi_j->'cartes', '[]'::jsonb)) with ordinality as x(c, o) where c = essai;
    nvx := public.bvb_niveaux(moi_j);
    if i is null then raise exception 'Tu n''as pas cette carte.'; end if;
    if (nvx->>i)::int >= 3 then raise exception 'Cette carte est déjà au niveau 3.'; end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object(
          'niveaux', jsonb_set(nvx, array[i::text], to_jsonb((nvx->>i)::int + 1)), 'choix_fait', true,
          'dernier_choix', jsonb_build_object('type', 'amelioration', 'carte', essai, 'niveau', (nvx->>i)::int + 1)) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where not coalesce((j->>'choix_fait')::boolean, false)) then
      p := public.bvb_ouvrir_placement(p); p.dernier_evenement := 'Manche ' || p.manche || ' : choisissez votre départ !';
    end if;

  elsif action = 'reroll' then   -- 3 nouvelles cartes du même rang, sans celles qu'on voit
    if ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    if p.mode_test then raise exception 'Pas de reroll en mode test : toutes les cartes sont déjà proposées.'; end if;
    if coalesce((moi_j->>'rerolls')::int, 0) < 1 then raise exception 'Tu n''as plus de reroll.'; end if;
    if p.statut = 'draft' and jsonb_array_length(coalesce(moi_j->'cartes', '[]'::jsonb)) < 3 then
      n := jsonb_array_length(coalesce(moi_j->'cartes', '[]'::jsonb));
      liste := public.bvb_offre(n, (p.rangs->>n)::int, coalesce(moi_j->'cartes', '[]'::jsonb) || coalesce(moi_j->'offre', '[]'::jsonb));
    elsif p.statut = 'choix' and public.bvb_calendrier(p.manche) = 'passif' and not coalesce((moi_j->>'choix_fait')::boolean, false) then
      liste := public.bvb_offre(1, coalesce(p.rang_choix, 1), coalesce(moi_j->'cartes', '[]'::jsonb) || coalesce(moi_j->'offre', '[]'::jsonb));
    else
      raise exception 'Ce n''est pas le moment.';
    end if;
    if jsonb_array_length(liste) = 0 then raise exception 'Plus aucune autre carte à proposer.'; end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('offre', liste, 'rerolls', (j->>'rerolls')::int - 1) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);

  elsif action = 'placer' then
    if p.statut <> 'placement' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    px := (options->>'x')::numeric; py := (options->>'y')::numeric; pa := (options->>'a')::numeric;
    if px is null or py is null or pa is null then raise exception 'Départ invalide.'; end if;
    zn := public.bvb_zone(ma_place, jsonb_array_length(p.joueurs));
    if px < (zn->>'x0')::numeric or px > (zn->>'x1')::numeric or py < (zn->>'y0')::numeric or py > (zn->>'y1')::numeric then
      raise exception 'Place ta boule dans ta zone.';
    end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('depart', public.bvb_depart(px, py, pa)) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'place') is not null and j->'depart' is not null) = jsonb_array_length(p.joueurs) then
      p := public.bvb_combat(p);
    end if;

  elsif action = 'fin' then
    if p.statut <> 'combat' then return to_jsonb(p); end if;
    if coalesce(options->>'numero', '') ~ '^\d+$' and (options->>'numero')::int <> p.numero then return to_jsonb(p); end if;   -- un vieux combat
    n := jsonb_array_length(p.joueurs);
    g := case when coalesce(options->>'gagnant', '') ~ '^-?\d+$' then (options->>'gagnant')::int else -1 end;
    if g < 0 or g >= n then g := -1; end if;
    p.resultat := jsonb_build_object('pv', options->'pv', 'duree', options->'duree', 'manche', p.manche);
    if p.mode = 'classique' then
      p := public.bvb_fin_manche(p, g, options->'classement');
    else
      p.statut := 'finie'; p.fin_phase := null;
      p.gagnant := case when g >= 0 then (select (j->>'id')::uuid from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = g) end;
      p.raison := case when g >= 0 then 'ko' else 'egalite' end;
      p.dernier_evenement := 'Combat terminé.';
    end if;

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase then return to_jsonb(p); end if;
    if p.statut = 'draft' then
      select jsonb_agg(public.bvb_completer(j, p.rangs) order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';
    elsif p.statut = 'choix' then   -- temps écoulé : choix au hasard pour ceux qui n'ont pas choisi
      select jsonb_agg(public.bvb_choix_auto(j, p.manche, p.rang_choix) order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p := public.bvb_ouvrir_placement(p); p.dernier_evenement := 'Manche ' || p.manche || ' : choisissez votre départ !';
    elsif p.statut = 'placement' then p := public.bvb_combat(p);
    elsif p.statut = 'combat' and p.mode = 'classique' then
      p.resultat := jsonb_build_object('manche', p.manche);
      p := public.bvb_fin_manche(p, -1, null);
    elsif p.statut = 'combat' then p.statut := 'finie'; p.raison := 'egalite'; p.fin_phase := null;
    else return to_jsonb(p);
    end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.bvb_parties set
    hote = p.hote, statut = p.statut, joueurs = p.joueurs, debut = p.debut, fin_phase = p.fin_phase, resultat = p.resultat,
    gagnant = p.gagnant, raison = p.raison, dernier_evenement = p.dernier_evenement, numero = p.numero, mode_test = p.mode_test,
    rangs = p.rangs, mode = p.mode, manche = p.manche, historique = p.historique, rang_choix = p.rang_choix, partis = p.partis,
    version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $function$;

-- Les fonctions d'aide ne s'appellent que depuis ball_vs_ball.
revoke execute on function public.bvb_calendrier(int), public.bvb_niveaux(jsonb), public.bvb_choix_auto(jsonb, int, int),
  public.bvb_ouvrir_placement(public.bvb_parties), public.bvb_ouvrir_choix(public.bvb_parties), public.bvb_terminer(public.bvb_parties, text),
  public.bvb_fin_manche(public.bvb_parties, int, jsonb), public.bvb_abandon(public.bvb_parties, uuid) from public, anon, authenticated;
