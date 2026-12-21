-- Ball vs Ball, chapitre 1 de la grosse mise à jour : toutes les cartes.
-- • 25 pouvoirs (10 Argent, 10 Or, 5 Prismatiques) et 25 passifs (10 Argent, 10 Or, 5 Prismatiques).
-- • Les « améliorations » deviennent des passifs : le draft est 1 pouvoir, puis 2 passifs.
-- • Chaque tour (pouvoir ou passif) tire un rang commun à tous : 40 % Argent, 40 % Or, 20 % Prismatique.
--   Les 3 rangs de la manche sont tirés au lancement et gardés dans bvb_parties.rangs.
-- • Un passif déjà pris n'est plus proposé ; Géante et Mini ne sont jamais proposées ensemble.
-- • S'il manque des cartes dans un rang, l'offre est complétée avec des cartes Or.
-- • Mode test : on choisit aussi le niveau (1 à 3) de chaque carte (joueurs.niveaux, aligné sur joueurs.cartes).
-- « Maître du feu » s'appelle maintenant « Pyromane », mais son identifiant reste « feu » (le serveur ne connaît que les identifiants).
-- (appliquée sur Supabase sous le nom ball_vs_ball_chapitre1)

alter table public.bvb_parties add column if not exists rangs jsonb not null default '[]'::jsonb;

create or replace function public.bvb_cartes_rang(t int, r int) returns text[] language sql immutable set search_path = '' as $$
  select case
    when t = 0 and r = 0 then array['pics', 'trou_noir', 'parasite', 'missile', 'taureau', 'feu', 'bombe', 'puante', 'ballon', 'onde']
    when t = 0 and r = 1 then array['eclair', 'canon', 'champ', 'toile', 'tourelle', 'blast', 'glace', 'miroir', 'teleporteur', 'oeil']
    when t = 0 then array['ange', 'chrono', 'roi', 'samourai', 'poseidon']
    when r = 0 then array['epines', 'turbo', 'mini', 'gros_coeur', 'regen', 'lourde', 'stabilisateur', 'sang_froid', 'glu', 'premier_sang']
    when r = 1 then array['vampire', 'carapace', 'rage', 'geante', 'rebond', 'riposte', 'critique', 'recharge', 'explosion', 'insaisissable']
    else array['echo', 'dernier_souffle', 'demesure', 'crescendo', 'bulle'] end
$$;
-- Toutes les cartes d'un tour : 0 = pouvoirs, 1 et 2 = passifs.
create or replace function public.bvb_cartes_type(t int) returns text[] language sql immutable set search_path = '' as $$
  select public.bvb_cartes_rang(t, 0) || public.bvb_cartes_rang(t, 1) || public.bvb_cartes_rang(t, 2)
$$;
-- Un rang tiré au hasard : 40 % Argent (0), 40 % Or (1), 20 % Prismatique (2).
create or replace function public.bvb_rang_tour() returns int language sql volatile set search_path = '' as $$
  select case when x < 0.4 then 0 when x < 0.8 then 1 else 2 end from (select random() as x) z
$$;
-- Géante et Mini ne vont jamais ensemble.
create or replace function public.bvb_incompatible(c text, avec jsonb) returns boolean language sql immutable set search_path = '' as $$
  select (c = 'geante' and coalesce(avec, '[]'::jsonb) ? 'mini') or (c = 'mini' and coalesce(avec, '[]'::jsonb) ? 'geante')
$$;
-- 3 cartes du rang r pour le tour t, sans les cartes déjà prises ; complétées par des Or s'il en manque.
drop function if exists public.bvb_offre(int);
create or replace function public.bvb_offre(t int, r int, pris jsonb default '[]'::jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare o jsonb := '[]'::jsonb; c text; rr int := coalesce(r, 1); deja jsonb := coalesce(pris, '[]'::jsonb);
begin
  for c in select x from (
      select x, 0 as k, random() as h from unnest(public.bvb_cartes_rang(t, rr)) x
      union all
      select x, 1, random() from unnest(public.bvb_cartes_rang(t, 1)) x where rr <> 1) z
    order by k, h
  loop
    exit when jsonb_array_length(o) >= 3;
    if o ? c or deja ? c or public.bvb_incompatible(c, o || deja) then continue; end if;
    o := o || to_jsonb(c);
  end loop;
  return o;
end $$;
-- Offre d'un tour : en mode test, toutes les cartes du tour (sauf celles déjà prises).
drop function if exists public.bvb_offre_partie(int, boolean);
create or replace function public.bvb_offre_partie(t int, test boolean, r int, pris jsonb default '[]'::jsonb) returns jsonb language sql volatile set search_path = '' as $$
  select case when test then (select coalesce(jsonb_agg(c order by o), '[]'::jsonb) from unnest(public.bvb_cartes_type(t)) with ordinality as x(c, o)
                               where not coalesce(pris, '[]'::jsonb) ? c and not public.bvb_incompatible(c, pris))
              else public.bvb_offre(t, r, pris) end
$$;
-- Complète au hasard les cartes qui manquent (billes test, temps écoulé), dans le rang de chaque tour. Niveau 1 par défaut.
drop function if exists public.bvb_completer(jsonb);
create or replace function public.bvb_completer(j jsonb, rangs jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); niveaux jsonb := coalesce(j->'niveaux', '[]'::jsonb); t int; c text;
begin
  while jsonb_array_length(cartes) < 3 loop
    t := jsonb_array_length(cartes); c := null;
    if t = jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) then   -- tour en cours : une des cartes proposées
      select x into c from jsonb_array_elements_text(coalesce(j->'offre', '[]'::jsonb)) x
        where not cartes ? x and not public.bvb_incompatible(x, cartes) order by random() limit 1;
    end if;
    if c is null then c := public.bvb_offre(t, (rangs->>t)::int, cartes)->>0; end if;
    cartes := cartes || to_jsonb(c);
  end loop;
  while jsonb_array_length(niveaux) < 3 loop niveaux := niveaux || '1'::jsonb; end loop;
  return j || jsonb_build_object('cartes', cartes, 'niveaux', niveaux, 'offre', '[]'::jsonb);
end $$;
revoke all on function public.bvb_cartes_rang(int, int), public.bvb_cartes_type(int), public.bvb_rang_tour(), public.bvb_incompatible(text, jsonb),
  public.bvb_offre(int, int, jsonb), public.bvb_offre_partie(int, boolean, int, jsonb), public.bvb_completer(jsonb, jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ball_vs_ball(action text, p_code text DEFAULT NULL::text, options jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  moi uuid := auth.uid();
  mon_pseudo text; mon_avatar text;
  p public.bvb_parties;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; liste jsonb; moi_j jsonb; ma_place int; px numeric; py numeric; pa numeric; g int; n int; zn jsonb; nv int;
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
    p.joueurs := liste;
    if p.hote = moi then p.hote := (select (j->>'id')::uuid from jsonb_array_elements(liste) j where not coalesce((j->>'test')::boolean, false) limit 1); end if;
    if p.statut in ('draft', 'placement', 'combat') then p.statut := 'salon'; p.debut := null; p.fin_phase := null; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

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

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' and p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
    if action = 'lancer' and p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
    n := jsonb_array_length(p.joueurs);
    if n < 2 then raise exception 'Il faut au moins un adversaire.'; end if;
    -- Un rang par tour (pouvoir, passif, passif), le même pour tous les joueurs.
    p.rangs := jsonb_build_array(public.bvb_rang_tour(), public.bvb_rang_tour(), public.bvb_rang_tour());
    select jsonb_agg(case when coalesce((j->>'test')::boolean, false)
          then public.bvb_completer((j - 'depart' - 'cartes' - 'offre' - 'niveaux') || jsonb_build_object('place', o - 1, 'depart', public.bvb_depart_hasard((o - 1)::int, n)), p.rangs)
          else (j - 'depart' - 'cartes' - 'niveaux') || jsonb_build_object('place', o - 1, 'cartes', '[]'::jsonb, 'niveaux', '[]'::jsonb,
                 'offre', public.bvb_offre_partie(0, p.mode_test, (p.rangs->>0)::int, '[]'::jsonb)) end order by o)
      into p.joueurs from (select j, row_number() over (order by (j->>'id' = p.hote::text) desc, o) as o
                           from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)) z;
    p.statut := 'draft'; p.numero := p.numero + 1; p.debut := null; p.resultat := null; p.gagnant := null; p.raison := null;
    p.fin_phase := now() + case when p.mode_test then interval '180 seconds' else interval '45 seconds' end;
    p.dernier_evenement := 'Draft des cartes !';

  elsif action = 'choisir' then
    if p.statut <> 'draft' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    if jsonb_array_length(coalesce(moi_j->'cartes', '[]'::jsonb)) >= 3 then raise exception 'Tu as déjà tes 3 cartes.'; end if;
    essai := options->>'carte';
    if essai is null or not (coalesce(moi_j->'offre', '[]'::jsonb) ? essai) then raise exception 'Cette carte n''est pas proposée.'; end if;
    -- Niveau de la carte : seulement en mode test (1 à 3) ; sinon niveau 1 (les manches viendront au chapitre 2).
    nv := case when p.mode_test and coalesce(options->>'niveau', '') ~ '^[123]$' then (options->>'niveau')::int else 1 end;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object(
          'cartes', (j->'cartes') || to_jsonb(essai),
          'niveaux', coalesce(j->'niveaux', '[]'::jsonb) || to_jsonb(nv),
          'offre', case when jsonb_array_length(j->'cartes') + 1 >= 3 then '[]'::jsonb
                        else public.bvb_offre_partie(jsonb_array_length(j->'cartes') + 1, p.mode_test,
                               (p.rangs->>(jsonb_array_length(j->'cartes') + 1))::int, (j->'cartes') || to_jsonb(essai)) end) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) < 3) then
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';
    end if;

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
    g := (options->>'gagnant')::int;
    p.statut := 'finie'; p.fin_phase := null;
    p.resultat := jsonb_build_object('pv', options->'pv', 'duree', options->'duree');
    p.gagnant := case when g between 0 and 3 then (select (j->>'id')::uuid from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = g) end;
    p.raison := case when g between 0 and 3 then 'ko' else 'egalite' end;
    p.dernier_evenement := 'Combat terminé.';

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase then return to_jsonb(p); end if;
    if p.statut = 'draft' then
      select jsonb_agg(public.bvb_completer(j, p.rangs) order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.statut := 'placement'; p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';
    elsif p.statut = 'placement' then p := public.bvb_combat(p);
    elsif p.statut = 'combat' then p.statut := 'finie'; p.raison := 'egalite'; p.fin_phase := null;
    else return to_jsonb(p);
    end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.bvb_parties set
    hote = p.hote, statut = p.statut, joueurs = p.joueurs, debut = p.debut, fin_phase = p.fin_phase, resultat = p.resultat,
    gagnant = p.gagnant, raison = p.raison, dernier_evenement = p.dernier_evenement, numero = p.numero, mode_test = p.mode_test,
    rangs = p.rangs, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $function$;
