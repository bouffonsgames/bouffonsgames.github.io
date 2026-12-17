-- =====================================================================================
-- Bestioles v2 : refonte des règles (cahier des charges, parties 3, 4 et 6)
--
-- Le serveur est la seule source de vérité : propositions de greffe, choix (secrets jusqu'à l'application),
-- postures (secrètes jusqu'au combat), combats, tirages aléatoires, PV, éliminations, fin de partie.
-- Toutes les valeurs numériques sont centralisées dans bs_prive.config() (exposée en lecture par
-- public.bestioles_regles() pour que l'interface affiche exactement les mêmes chiffres).
-- Les simulations d'équilibrage (bs_prive.simuler) utilisent exactement les mêmes fonctions.
--
-- Non destructif : bs_parties et bs_acces_maintenance sont conservées ; l'ancienne table bs_prive.postures
-- n'est plus utilisée (remplacée par bs_prive.choix) mais n'est pas supprimée.
-- En ligne, ce fichier a été appliqué en deux migrations : 20261217170000_bestioles_refonte puis
-- 20261217170100_bestioles_heure_serveur (renommage de public.bestioles en bs_prive.bestioles_action + enveloppe).
-- Le résultat est identique à ce fichier.
-- =====================================================================================

-- Sauvegarde des parties existantes avant la refonte (retour arrière possible ; les fonctions v1 sont dans 79_bestioles.sql)
create table if not exists bs_prive.sauvegarde_v1_parties as select now() as sauvegarde_le, p.* from public.bs_parties p;
revoke all on bs_prive.sauvegarde_v1_parties from public, anon, authenticated;

-- Anciennes signatures remplacées (paramètres renommés ou ajoutés)
drop function if exists bs_prive.stats(jsonb);
drop function if exists bs_prive.offres(jsonb);
drop function if exists bs_prive.duel(jsonb, jsonb, text, text);

-- ======================================================================= 1. Configuration (équilibrage V1)
-- Remarque d'interprétation : la « défense » d'une créature vient de sa carapace (et du combo Crabe blindé).
-- Les sabots réduisent cette défense chez l'adversaire et le combo Taureau v3 en ignore 2 points.
create or replace function bs_prive.config() returns jsonb language sql immutable as $$
select $j${
  "version": 2,
  "base": {"pv": 40, "atq": 4, "def": 0, "vit": 5, "esq": 0, "crit": 5, "crit_mult": 1.5},
  "plafonds": {"esq": 55, "crit": 35, "etourdi": 25, "sabots": 4, "regen": 6, "degats_min": 1},
  "esq_par_vitesse": 2,
  "posture_bonus": 0.25,
  "tours_max": 40,
  "pv_partie": 15,
  "greffe_secondes": 45,
  "greffe_secondes_robots": 2,
  "manches_max": 30,
  "perte": {"base": 2, "pas": 2, "par_vivants": 1, "vivants_min": 2, "rampe": 2},
  "emplacements": ["tete", "bras", "dos", "pattes", "queue"],
  "pieces": {
    "cornes": {"e": "tete", "niv": [{"plus": 4}, {"plus": 6}, {"plus": 8}]},
    "oeil": {"e": "tete", "tous": 2, "niv": [{"bonus": 25, "mult": 2}, {"bonus": 40, "mult": 2.25}, {"bonus": 55, "mult": 2.5}]},
    "crocs": {"e": "tete", "niv": [{"vol": 15}, {"vol": 20}, {"vol": 25, "bonus_bas": 2}]},
    "pince": {"e": "bras", "niv": [{"vit": 2, "tours": 1}, {"vit": 2, "tours": 2}, {"vit": 3, "tours": 2}]},
    "griffes": {"e": "bras", "niv": [{"pct": 60}, {"pct": 65}, {"pct": 70}]},
    "tentacule": {"e": "bras", "niv": [{"chance": 10}, {"chance": 15}, {"chance": 20}]},
    "carapace": {"e": "dos", "niv": [{"red": 1}, {"red": 2}, {"red": 2, "pv": 6}]},
    "ailes": {"e": "dos", "niv": [{"esq": 18}, {"esq": 26}, {"esq": 34}]},
    "epines": {"e": "dos", "niv": [{"renvoi": 1}, {"renvoi": 2}, {"renvoi": 2, "pv": 6}]},
    "lievre": {"e": "pattes", "niv": [{"vit": 1, "esq": 2}, {"vit": 2, "esq": 4}, {"vit": 3, "esq": 6}]},
    "ventouses": {"e": "pattes", "niv": [{"esq": 12, "tours": 1}, {"esq": 18, "tours": 2}, {"esq": 24, "tours": 2}]},
    "sabots": {"e": "pattes", "niv": [{"tous": 3, "red": 1}, {"tous": 3, "red": 2}, {"tous": 2, "red": 2}]},
    "dard": {"e": "queue", "niv": [{"degats": 1, "tours": 2}, {"degats": 2, "tours": 2}, {"degats": 2, "tours": 3}]},
    "massue": {"e": "queue", "tous": 3, "niv": [{"plus": 4}, {"plus": 7}, {"plus": 9}]},
    "lezard": {"e": "queue", "niv": [{"regen": 1}, {"regen": 2}, {"regen": 3}]}
  },
  "combos": {
    "guepe": {"pieces": ["ailes", "dard"], "v": [{"mult": 1.5}, {"mult": 1.75}, {"mult": 2}]},
    "crabe": {"pieces": ["carapace", "pince"], "v": [{"red": 1}, {"red": 1, "vit": 1}, {"red": 2, "vit": 1}]},
    "predateur": {"pieces": ["crocs", "griffes"], "v": [{"pct": 10}, {"pct": 20}, {"pct": 25, "vol": 5}]},
    "taureau": {"pieces": ["cornes", "sabots"], "v": [{"plus": 3}, {"plus": 5}, {"plus": 7, "ignore": 2}]},
    "pieuvre": {"pieces": ["tentacule", "ventouses"], "v": [{"chance": 3}, {"chance": 5}, {"chance": 5, "vit": 1}]},
    "tortue": {"pieces": ["carapace", "lezard"], "v": [{"pv": 4}, {"pv": 6, "regen": 1}, {"pv": 8, "regen": 1}]}
  },
  "sauvage": {"niv2_des": 3, "niv3_des": 6, "strategie": "mixte"},
  "durees_ms": {"coup": 560, "esquive": 480, "poison": 380, "regen": 340, "etourdi": 520, "renvoi": 320, "etourdit": 260, "intro": 3200, "outro": 3000, "combat_max": 24000}
}$j$::jsonb
$$;

create or replace function public.bestioles_regles() returns jsonb language sql stable security definer set search_path = '' as $$
  select bs_prive.config()
$$;
revoke all on function public.bestioles_regles() from public, anon;
grant execute on function public.bestioles_regles() to authenticated;

-- ======================================================================= 2. Outils
create or replace function bs_prive.tous() returns text[] language sql immutable as $$
  select array['cornes','oeil','crocs','pince','griffes','tentacule','carapace','ailes','epines','lievre','ventouses','sabots','dard','massue','lezard']
$$;
create or replace function bs_prive.emplacement(m text) returns text language sql immutable as $$
  select bs_prive.config()->'pieces'->m->>'e'
$$;
-- Niveau d'une pièce dans une créature ({emplacement: {id, niv}}), 0 si absente
create or replace function bs_prive.niv(m jsonb, piece text) returns int language sql immutable as $$
  select coalesce((select (v->>'niv')::int from jsonb_each(coalesce(m, '{}'::jsonb)) e(k, v) where v->>'id' = piece limit 1), 0)
$$;
-- Valeur d'une pièce à un niveau (0 si niveau 0 ou clé absente)
create or replace function bs_prive.val(c jsonb, piece text, n int, cle text) returns numeric language sql immutable as $$
  select case when n < 1 then 0 else coalesce((c->'pieces'->piece->'niv'->(least(n, 3) - 1)->>cle)::numeric, 0) end
$$;
-- Version d'un combo (0 = inactif, sinon le plus petit niveau des deux pièces)
create or replace function bs_prive.version_combo(c jsonb, m jsonb, combo text) returns int language sql immutable as $$
  select least(bs_prive.niv(m, c->'combos'->combo->'pieces'->>0), bs_prive.niv(m, c->'combos'->combo->'pieces'->>1))
$$;
create or replace function bs_prive.cval(c jsonb, combo text, v int, cle text) returns numeric language sql immutable as $$
  select case when v < 1 then 0 else coalesce((c->'combos'->combo->'v'->(least(v, 3) - 1)->>cle)::numeric, 0) end
$$;
-- Combos actifs : [{k, v}]
create or replace function bs_prive.combos(m jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', k, 'v', v) order by k), '[]'::jsonb)
  from (select k, bs_prive.version_combo(bs_prive.config(), m, k) v from jsonb_object_keys(bs_prive.config()->'combos') k) x where v > 0
$$;
-- PV de partie perdus en cas de défaite : base + partie entière de ((manche - 1) / pas)
-- + un supplément quand beaucoup de bestioles sont encore en vie : partie entière de ((vivants - vivants_min) / par_vivants),
--   qui monte d'au plus 1 par manche (rien à la manche 1) pour qu'aucune bestiole ne soit éliminée trop tôt
drop function if exists bs_prive.perte(int);
create or replace function bs_prive.perte(manche int, vivants int default 2) returns int language sql immutable as $$
  select (c->'perte'->>'base')::int + (greatest(manche, 1) - 1) / (c->'perte'->>'pas')::int
    + case when (c->'perte'->>'par_vivants')::int > 0
        then least((greatest(manche, 1) - 1) * coalesce((c->'perte'->>'rampe')::int, 1), greatest(vivants - (c->'perte'->>'vivants_min')::int, 0) / (c->'perte'->>'par_vivants')::int) else 0 end
  from (select bs_prive.config() c) x
$$;
-- Instantané des statuts des deux côtés (affiché près des créatures) :
-- [poison_degats, poison_tours, etourdi(0|1), vitesse_malus, tours, esquive_malus, tours, defense_reduite]
create or replace function bs_prive.st(pd int[], pt int[], et boolean[], vm int[], vt int[], em int[], et2 int[], dr int[]) returns jsonb language sql immutable as $$
  select jsonb_build_array(
    jsonb_build_array(pd[1], pt[1], case when et[1] then 1 else 0 end, case when vt[1] > 0 then vm[1] else 0 end, vt[1], case when et2[1] > 0 then em[1] else 0 end, et2[1], dr[1]),
    jsonb_build_array(pd[2], pt[2], case when et[2] then 1 else 0 end, case when vt[2] > 0 then vm[2] else 0 end, vt[2], case when et2[2] > 0 then em[2] else 0 end, et2[2], dr[2]))
$$;

-- ======================================================================= 3. Caractéristiques affichables
create or replace function bs_prive.stats(m jsonb) returns jsonb language plpgsql immutable as $$
declare c jsonb := bs_prive.config(); pv int; vit int; esq numeric; def int; regen int;
begin
  pv := (c->'base'->>'pv')::int + bs_prive.cval(c, 'tortue', bs_prive.version_combo(c, m, 'tortue'), 'pv')::int
    + coalesce((select sum(bs_prive.val(c, v->>'id', (v->>'niv')::int, 'pv'))::int from jsonb_each(coalesce(m, '{}'::jsonb)) e(k, v)), 0);
  vit := (c->'base'->>'vit')::int + bs_prive.val(c, 'lievre', bs_prive.niv(m, 'lievre'), 'vit')::int;
  esq := least((c->'plafonds'->>'esq')::numeric, (c->'base'->>'esq')::numeric + bs_prive.val(c, 'ailes', bs_prive.niv(m, 'ailes'), 'esq') + bs_prive.val(c, 'lievre', bs_prive.niv(m, 'lievre'), 'esq'));
  def := bs_prive.val(c, 'carapace', bs_prive.niv(m, 'carapace'), 'red')::int + bs_prive.cval(c, 'crabe', bs_prive.version_combo(c, m, 'crabe'), 'red')::int;
  regen := least((c->'plafonds'->>'regen')::int, bs_prive.val(c, 'lezard', bs_prive.niv(m, 'lezard'), 'regen')::int + bs_prive.cval(c, 'tortue', bs_prive.version_combo(c, m, 'tortue'), 'regen')::int);
  return jsonb_build_object('pv', pv, 'atq', (c->'base'->>'atq')::int, 'def', def, 'vit', vit, 'esq', esq, 'crit', (c->'base'->>'crit')::int,
    'regen', regen, 'combos', bs_prive.combos(m));
end $$;

-- ======================================================================= 4. Greffes
-- Propositions : une par emplacement améliorable (vide -> pièce tirée au hasard parmi les 3 de l'emplacement ;
-- occupé et niveau < 3 -> la même pièce pour une fusion). Jamais de remplacement, jamais au-delà du niveau 3.
-- requis : 2 si au moins deux emplacements sont améliorables ; si un seul l'est, autant d'améliorations que
-- de niveaux restants (au plus 2, appliquées au même emplacement) ; 0 si la créature est complète.
create or replace function bs_prive.offres(m jsonb) returns jsonb language plpgsql volatile as $$
declare c jsonb := bs_prive.config(); e text; actuel jsonb; liste jsonb := '[]'::jsonb; piece text; requis int; reste int;
begin
  for e in select jsonb_array_elements_text(c->'emplacements') loop
    actuel := coalesce(m, '{}'::jsonb)->e;
    if actuel is null then
      select k into piece from jsonb_each(c->'pieces') p(k, v) where v->>'e' = e order by random() limit 1;
      liste := liste || jsonb_build_object('e', e, 'id', piece, 'niv', 1, 'type', 'nouveau');
    elsif (actuel->>'niv')::int < 3 then
      liste := liste || jsonb_build_object('e', e, 'id', actuel->>'id', 'niv', (actuel->>'niv')::int + 1, 'type', 'fusion');
    end if;
  end loop;
  if jsonb_array_length(liste) >= 2 then requis := 2;
  elsif jsonb_array_length(liste) = 1 then
    reste := 3 - coalesce((m->(liste->0->>'e')->>'niv')::int, 0);
    requis := least(2, reste);
  else requis := 0;
  end if;
  return jsonb_build_object('liste', liste, 'requis', requis);
end $$;

-- Un choix est une liste d'emplacements. Deux emplacements différents, sauf si un seul est améliorable
-- (alors deux fois le même emplacement = deux niveaux d'un coup, si c'est possible).
create or replace function bs_prive.choix_valide(o jsonb, choix jsonb) returns boolean language plpgsql immutable as $$
declare requis int := (o->>'requis')::int; n int := coalesce(jsonb_array_length(choix), 0); x text;
begin
  if jsonb_typeof(choix) is distinct from 'array' or n <> requis then return false; end if;
  for x in select jsonb_array_elements_text(choix) loop
    if not exists (select 1 from jsonb_array_elements(o->'liste') l where l->>'e' = x) then return false; end if;
  end loop;
  if jsonb_array_length(o->'liste') >= 2 and n = 2 and choix->>0 = choix->>1 then return false; end if;
  return true;
end $$;

-- Applique les choix : acquisition au niveau 1 ou fusion (+1 niveau, max 3). Renvoie {morceaux, nouveaux: [{e, id, niv, type}]}
create or replace function bs_prive.appliquer(m jsonb, o jsonb, choix jsonb) returns jsonb language plpgsql immutable as $$
declare res jsonb := coalesce(m, '{}'::jsonb); x text; offre jsonb; actuel jsonb; nv int; nouveaux jsonb := '[]'::jsonb;
begin
  for x in select jsonb_array_elements_text(coalesce(choix, '[]'::jsonb)) loop
    select l into offre from jsonb_array_elements(o->'liste') l where l->>'e' = x limit 1;
    continue when offre is null;
    actuel := res->x;
    if actuel is null then
      res := res || jsonb_build_object(x, jsonb_build_object('id', offre->>'id', 'niv', 1));
      nouveaux := nouveaux || jsonb_build_object('e', x, 'id', offre->>'id', 'niv', 1, 'type', 'nouveau');
    elsif actuel->>'id' = offre->>'id' and (actuel->>'niv')::int < 3 then
      nv := (actuel->>'niv')::int + 1;
      res := res || jsonb_build_object(x, jsonb_build_object('id', actuel->>'id', 'niv', nv));
      nouveaux := nouveaux || jsonb_build_object('e', x, 'id', actuel->>'id', 'niv', nv, 'type', 'fusion');
    end if;
  end loop;
  return jsonb_build_object('morceaux', res, 'nouveaux', nouveaux);
end $$;

-- Choix automatique (robots, fin du chrono, simulations).
-- Stratégies : aleatoire, offensif, defensif, combos, fusion, mixte.
create or replace function bs_prive.choisir(m jsonb, o jsonb, strategie text default 'mixte') returns jsonb language plpgsql volatile as $$
declare c jsonb := bs_prive.config(); requis int := (o->>'requis')::int; l jsonb; score numeric; notes jsonb := '[]'::jsonb; res jsonb; k text; partenaire text;
  offensif text[] := array['cornes','oeil','crocs','griffes','massue','dard','sabots','pince'];
begin
  if requis = 0 then return '[]'::jsonb; end if;
  if jsonb_array_length(o->'liste') = 1 then
    return case when requis = 2 then jsonb_build_array(o->'liste'->0->>'e', o->'liste'->0->>'e') else jsonb_build_array(o->'liste'->0->>'e') end;
  end if;
  for l in select jsonb_array_elements(o->'liste') loop
    score := random();
    if strategie in ('fusion', 'mixte') and l->>'type' = 'fusion' then score := score + case when strategie = 'fusion' then 3 else 1.5 end; end if;
    if strategie = 'offensif' and l->>'id' = any(offensif) then score := score + 2; end if;
    if strategie = 'defensif' and not (l->>'id' = any(offensif)) then score := score + 2; end if;
    if strategie in ('combos', 'mixte') then
      for k in select jsonb_object_keys(c->'combos') loop
        if c->'combos'->k->'pieces' ? (l->>'id') then
          select x into partenaire from jsonb_array_elements_text(c->'combos'->k->'pieces') x where x <> l->>'id';
          if bs_prive.niv(m, partenaire) > 0 then score := score + case when strategie = 'combos' then 3 else 1.5 end;
          elsif exists (select 1 from jsonb_array_elements(o->'liste') z where z->>'id' = partenaire) then score := score + case when strategie = 'combos' then 1.5 else .5 end;
          end if;
        end if;
      end loop;
    end if;
    notes := notes || jsonb_build_object('e', l->>'e', 's', score);
  end loop;
  select jsonb_agg(e order by s desc) into res from (select x->>'e' e, (x->>'s')::numeric s from jsonb_array_elements(notes) x order by 2 desc limit 2) z;
  return res;
end $$;

-- Créature sauvage : construite avec exactement les mêmes règles de greffe qu'un joueur (2 améliorations par manche,
-- fusions, aucun remplacement, aucun bonus caché), puis bridée : niveau 1 maximum avant la manche niv2_des,
-- niveau 2 maximum avant la manche niv3_des. Elle a donc au plus 5 pièces et grandit au même rythme que les joueurs.
create or replace function bs_prive.sauvage(manche int) returns jsonb language plpgsql volatile as $$
declare c jsonb := bs_prive.config(); m jsonb := '{}'::jsonb; o jsonb; r int; plafond int; e text; v jsonb;
begin
  for r in 1..greatest(manche, 1) loop
    o := bs_prive.offres(m);
    m := bs_prive.appliquer(m, o, bs_prive.choisir(m, o, coalesce(c->'sauvage'->>'strategie', 'mixte')))->'morceaux';
  end loop;
  plafond := case when manche < (c->'sauvage'->>'niv2_des')::int then 1
                  when (c->'sauvage'->>'niv3_des')::int > 0 and manche < (c->'sauvage'->>'niv3_des')::int then 2
                  when (c->'sauvage'->>'niv3_des')::int = 0 then 2 else 3 end;
  for e, v in select * from jsonb_each(m) loop
    if (v->>'niv')::int > plafond then m := jsonb_set(m, array[e, 'niv'], to_jsonb(plafond)); end if;
  end loop;
  return m;
end $$;

-- ======================================================================= 5. Duel
-- Journal (si demandé) : [{k, q, d, x, pv, st, at}]
--   k : coup | esquive | poison | regen | etourdi (tour perdu) | etourdit (étourdissement infligé) | renvoi
--   q : côté qui agit (0 | 1) ; pour poison, regen et etourdi : la créature concernée ; pour renvoi : celle qui a les piques
--   d : valeur ; x : détails {crit, p: [pouvoirs déclenchés], v: soin} ; pv : PV après ; st : statuts ; at : instant (ms)
-- Ordre d'une frappe : esquive, dégâts de base, bonus de pièces et combos, multiplicateurs, critique,
-- défense et réductions, minimum, PV, soins, effets secondaires (poison, contrôle, affaiblissements, réflexion).
create or replace function bs_prive.duel(m0 jsonb, m1 jsonb, p0 text, p1 text, journal boolean default true) returns jsonb
language plpgsql volatile as $$
declare
  c jsonb := bs_prive.config();
  m jsonb[] := array[coalesce(m0, '{}'::jsonb), coalesce(m1, '{}'::jsonb)];
  pl_esq numeric := (c->'plafonds'->>'esq')::numeric; pl_crit numeric := (c->'plafonds'->>'crit')::numeric;
  pl_etou numeric := (c->'plafonds'->>'etourdi')::numeric; pl_sab int := (c->'plafonds'->>'sabots')::int;
  pl_regen int := (c->'plafonds'->>'regen')::int; dmin int := (c->'plafonds'->>'degats_min')::int;
  cmult numeric := (c->'base'->>'crit_mult')::numeric; epv numeric := (c->>'esq_par_vitesse')::numeric;
  du jsonb := c->'durees_ms';
  pvmax int[] := array[0,0]; atq numeric[] := array[0,0]; vit int[] := array[0,0]; esq numeric[] := array[0,0]; crit numeric[] := array[0,0];
  prot int[] := array[0,0]; renvoi int[] := array[0,0]; vol numeric[] := array[0,0]; vol_bas int[] := array[0,0];
  tent numeric[] := array[0,0]; pieuvre_vit int[] := array[0,0]; regen int[] := array[0,0];
  cornes int[] := array[0,0]; taureau int[] := array[0,0]; ignore int[] := array[0,0]; guepe numeric[] := array[1,1];
  pred numeric[] := array[0,0]; pred_vol numeric[] := array[0,0];
  pince_v int[] := array[0,0]; pince_t int[] := array[0,0]; vent_e int[] := array[0,0]; vent_t int[] := array[0,0];
  sab_n int[] := array[0,0]; sab_r int[] := array[0,0]; dard_d int[] := array[0,0]; dard_t int[] := array[0,0];
  mass int[] := array[0,0]; mass_n int; oeil int[] := array[0,0]; oeil_n int; oeil_t int[] := array[3,3]; griffes numeric[] := array[0,0]; bonus numeric[] := array[1,1];
  combos jsonb[] := array['[]'::jsonb, '[]'::jsonb];
  pv int[]; pd int[] := array[0,0]; pt int[] := array[0,0]; etourdi boolean[] := array[false,false]; etourdi_avant boolean[] := array[false,false];
  vm int[] := array[0,0]; vt int[] := array[0,0]; em int[] := array[0,0]; et int[] := array[0,0]; dred int[] := array[0,0];
  nb_att int[] := array[0,0]; nb_ok int[] := array[0,0]; oeil_pret boolean[] := array[false,false]; premiere boolean[] := array[true,true];
  faits int[] := array[0,0];
  b_coups int[] := array[0,0]; b_crit int[] := array[0,0]; b_esq int[] := array[0,0]; b_etou int[] := array[0,0]; b_pois int[] := array[0,0];
  b_vol int[] := array[0,0]; b_regen int[] := array[0,0]; b_renvoi int[] := array[0,0]; b_abs int[] := array[0,0]; b_pouv jsonb[] := array['{}'::jsonb, '{}'::jsonb];
  j jsonb := '[]'::jsonb; t int := 0; tour int := 0; a int; d int; s int; n int; h int; nbf int; k text; vers int;
  e numeric; dmg numeric; brut numeric; x int; cr boolean; p text[]; soin int; touche boolean; crocs_fait boolean; ch numeric; demarre int; g int;
  ve_a int; ve_d int; defd int; bas boolean; pa text[] := array[p0, p1]; gagne_posture jsonb;
begin
  -- Caractéristiques de chaque côté
  for s in 1..2 loop
    pvmax[s] := (c->'base'->>'pv')::int; atq[s] := (c->'base'->>'atq')::numeric; vit[s] := (c->'base'->>'vit')::int;
    esq[s] := (c->'base'->>'esq')::numeric; crit[s] := (c->'base'->>'crit')::numeric; prot[s] := (c->'base'->>'def')::int;
    cornes[s] := bs_prive.val(c, 'cornes', bs_prive.niv(m[s], 'cornes'), 'plus');
    oeil[s] := bs_prive.val(c, 'oeil', bs_prive.niv(m[s], 'oeil'), 'bonus');
    n := bs_prive.niv(m[s], 'crocs'); vol[s] := bs_prive.val(c, 'crocs', n, 'vol'); vol_bas[s] := bs_prive.val(c, 'crocs', n, 'bonus_bas');
    n := bs_prive.niv(m[s], 'pince'); pince_v[s] := bs_prive.val(c, 'pince', n, 'vit'); pince_t[s] := bs_prive.val(c, 'pince', n, 'tours');
    griffes[s] := bs_prive.val(c, 'griffes', bs_prive.niv(m[s], 'griffes'), 'pct');
    tent[s] := bs_prive.val(c, 'tentacule', bs_prive.niv(m[s], 'tentacule'), 'chance');
    prot[s] := prot[s] + bs_prive.val(c, 'carapace', bs_prive.niv(m[s], 'carapace'), 'red');
    esq[s] := esq[s] + bs_prive.val(c, 'ailes', bs_prive.niv(m[s], 'ailes'), 'esq');
    renvoi[s] := bs_prive.val(c, 'epines', bs_prive.niv(m[s], 'epines'), 'renvoi');
    n := bs_prive.niv(m[s], 'lievre'); vit[s] := vit[s] + bs_prive.val(c, 'lievre', n, 'vit'); esq[s] := esq[s] + bs_prive.val(c, 'lievre', n, 'esq');
    n := bs_prive.niv(m[s], 'ventouses'); vent_e[s] := bs_prive.val(c, 'ventouses', n, 'esq'); vent_t[s] := bs_prive.val(c, 'ventouses', n, 'tours');
    n := bs_prive.niv(m[s], 'sabots'); sab_n[s] := bs_prive.val(c, 'sabots', n, 'tous'); sab_r[s] := bs_prive.val(c, 'sabots', n, 'red');
    n := bs_prive.niv(m[s], 'dard'); dard_d[s] := bs_prive.val(c, 'dard', n, 'degats'); dard_t[s] := bs_prive.val(c, 'dard', n, 'tours');
    mass[s] := bs_prive.val(c, 'massue', bs_prive.niv(m[s], 'massue'), 'plus');
    regen[s] := bs_prive.val(c, 'lezard', bs_prive.niv(m[s], 'lezard'), 'regen');
    -- Combos
    for k in select jsonb_object_keys(c->'combos') loop
      vers := bs_prive.version_combo(c, m[s], k);
      continue when vers < 1;
      combos[s] := combos[s] || jsonb_build_object('k', k, 'v', vers);
      case k
        when 'guepe' then guepe[s] := bs_prive.cval(c, k, vers, 'mult');
        when 'crabe' then prot[s] := prot[s] + bs_prive.cval(c, k, vers, 'red'); pince_v[s] := pince_v[s] + bs_prive.cval(c, k, vers, 'vit');
        when 'predateur' then pred[s] := bs_prive.cval(c, k, vers, 'pct'); pred_vol[s] := bs_prive.cval(c, k, vers, 'vol');
        when 'taureau' then taureau[s] := bs_prive.cval(c, k, vers, 'plus'); ignore[s] := bs_prive.cval(c, k, vers, 'ignore');
        when 'pieuvre' then tent[s] := tent[s] + bs_prive.cval(c, k, vers, 'chance'); pieuvre_vit[s] := bs_prive.cval(c, k, vers, 'vit');
        when 'tortue' then pvmax[s] := pvmax[s] + bs_prive.cval(c, k, vers, 'pv'); regen[s] := regen[s] + bs_prive.cval(c, k, vers, 'regen');
        else null;
      end case;
    end loop;
    regen[s] := least(regen[s], pl_regen);
    esq[s] := least(esq[s], pl_esq);
    -- PV de combat apportés par certaines pièces (clé « pv » d'un niveau)
    pvmax[s] := pvmax[s] + coalesce((select sum(bs_prive.val(c, v->>'id', (v->>'niv')::int, 'pv'))::int from jsonb_each(m[s]) e(k, v)), 0);
  end loop;
  -- Rythme de la prémonition : valeur du niveau si elle existe, sinon celle de la pièce
  for s in 1..2 loop
    oeil_t[s] := coalesce(nullif(bs_prive.val(c, 'oeil', bs_prive.niv(m[s], 'oeil'), 'tous'), 0)::int, (c->'pieces'->'oeil'->>'tous')::int, 3);
  end loop;
  mass_n := coalesce((c->'pieces'->'massue'->>'tous')::int, 3);

  -- Postures : le gagnant de la confrontation frappe +25 % pendant tout le duel
  if (p0, p1) in (('agressif', 'ruse'), ('ruse', 'prudent'), ('prudent', 'agressif')) then bonus[1] := 1 + (c->>'posture_bonus')::numeric; end if;
  if (p1, p0) in (('agressif', 'ruse'), ('ruse', 'prudent'), ('prudent', 'agressif')) then bonus[2] := 1 + (c->>'posture_bonus')::numeric; end if;

  pv := pvmax;
  demarre := case when vit[1] > vit[2] then 1 when vit[1] < vit[2] then 2 when random() < .5 then 1 else 2 end;
  a := demarre;
  while tour < (c->>'tours_max')::int and pv[1] > 0 and pv[2] > 0 loop
    d := 3 - a;
    -- Début du tour : poison, puis régénération
    if pt[a] > 0 then
      pv[a] := pv[a] - pd[a]; pt[a] := pt[a] - 1; b_pois[d] := b_pois[d] + pd[a];
      if journal then j := j || jsonb_build_object('k', 'poison', 'q', a - 1, 'd', pd[a], 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred), 'at', t); end if;
      t := t + (du->>'poison')::int;
      exit when pv[a] <= 0;
    end if;
    if regen[a] > 0 and pv[a] < pvmax[a] then
      soin := least(regen[a], pvmax[a] - pv[a]); pv[a] := pv[a] + soin; b_regen[a] := b_regen[a] + soin;
      if journal then j := j || jsonb_build_object('k', 'regen', 'q', a - 1, 'd', soin, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred), 'at', t); end if;
      t := t + (du->>'regen')::int;
    end if;
    if etourdi[a] then
      -- Tour perdu
      etourdi[a] := false; etourdi_avant[a] := true;
      if journal then j := j || jsonb_build_object('k', 'etourdi', 'q', a - 1, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred), 'at', t); end if;
      t := t + (du->>'etourdi')::int;
    else
      etourdi_avant[a] := false;
      nb_att[a] := nb_att[a] + 1; touche := false; crocs_fait := false;
      nbf := case when griffes[a] > 0 then 2 else 1 end;
      for h in 1..nbf loop
        exit when pv[d] <= 0 or pv[a] <= 0;
        p := '{}';
        -- 1. Esquive (vitesse effective, malus en cours, plafond)
        ve_a := greatest(1, vit[a] - case when vt[a] > 0 then vm[a] else 0 end);
        ve_d := greatest(1, vit[d] - case when vt[d] > 0 then vm[d] else 0 end);
        e := esq[d] - case when et[d] > 0 then em[d] else 0 end + epv * greatest(0, ve_d - ve_a);
        e := least(greatest(e, 0), pl_esq);
        if random() * 100 < e then
          b_esq[d] := b_esq[d] + 1;
          if journal then j := j || jsonb_build_object('k', 'esquive', 'q', a - 1, 'x', jsonb_build_object('e', round(e)), 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred), 'at', t); end if;
          t := t + (du->>'esquive')::int;
          if h = 1 then premiere[a] := false; end if;
          continue;
        end if;
        -- 2. Dégâts de base (griffes : pourcentage par frappe)
        dmg := atq[a] * case when griffes[a] > 0 then griffes[a] / 100 else 1 end;
        if griffes[a] > 0 then p := p || 'griffes'::text; end if;
        -- 3. Bonus de pièces et de combos (première frappe uniquement)
        if h = 1 and premiere[a] then
          if cornes[a] > 0 then dmg := dmg + cornes[a]; p := p || 'charge'::text; end if;
          if taureau[a] > 0 then dmg := dmg + taureau[a]; p := p || 'taureau'::text; end if;
        end if;
        if h = 1 and mass[a] > 0 and nb_att[a] % mass_n = 0 then dmg := dmg + mass[a]; p := p || 'impact'::text; end if;
        -- 4. Multiplicateurs (posture une seule fois, guêpe, prédateur)
        dmg := dmg * bonus[a];
        if h = 1 and premiere[a] and guepe[a] > 1 then dmg := dmg * guepe[a]; p := p || 'guepe'::text; end if;
        bas := pv[d] * 2 < pvmax[d];
        if pred[a] > 0 and bas then dmg := dmg * (1 + pred[a] / 100); p := p || 'predateur'::text; end if;
        -- 5. Critique (prémonition : bonus préparé, plafond global)
        ch := least(crit[a] + case when oeil_pret[a] then oeil[a] else 0 end, pl_crit);
        if oeil_pret[a] then p := p || 'premonition'::text; end if;
        cr := random() * 100 < ch;
        if cr then
          -- un critique préparé par la prémonition peut frapper plus fort (multiplicateur propre au niveau de l'œil)
          dmg := dmg * case when oeil_pret[a] then coalesce(nullif(bs_prive.val(c, 'oeil', bs_prive.niv(m[a], 'oeil'), 'mult'), 0), cmult) else cmult end;
          b_crit[a] := b_crit[a] + 1;
        end if;
        -- 6-7. Défense et réductions, minimum
        defd := greatest(0, prot[d] - dred[d] - case when h = 1 and premiere[a] then ignore[a] else 0 end);
        brut := round(dmg);
        x := greatest(dmin, (brut - defd)::int);
        b_abs[d] := b_abs[d] + greatest(0, brut::int - x);
        -- 8. PV
        pv[d] := pv[d] - x; faits[a] := faits[a] + x; b_coups[a] := b_coups[a] + 1; touche := true;
        -- 9. Soins liés aux dégâts réellement infligés
        soin := 0;
        if vol[a] > 0 then soin := round(x * (vol[a] + case when bas then pred_vol[a] else 0 end) / 100)::int; end if;
        if vol_bas[a] > 0 and not crocs_fait and pv[d] * 2 < pvmax[d] then soin := soin + vol_bas[a]; crocs_fait := true; end if;
        soin := greatest(0, least(soin, pvmax[a] - pv[a]));
        if soin > 0 then pv[a] := pv[a] + soin; b_vol[a] := b_vol[a] + soin; p := p || 'vampirisme'::text; end if;
        -- 10. Effets secondaires
        nb_ok[a] := nb_ok[a] + 1;
        if pv[d] > 0 then
          if dard_d[a] > 0 and (dard_d[a] >= pd[d] or pt[d] = 0) then pd[d] := dard_d[a]; pt[d] := dard_t[a]; p := p || 'venin'::text; end if;
          if pince_v[a] > 0 then vm[d] := pince_v[a]; vt[d] := pince_t[a] + 1; p := p || 'etreinte'::text; end if;
          if vent_e[a] > 0 then em[d] := vent_e[a]; et[d] := vent_t[a] + 1; p := p || 'adherence'::text; end if;
          if sab_n[a] > 0 and nb_ok[a] % sab_n[a] = 0 and dred[d] < pl_sab then dred[d] := least(pl_sab, dred[d] + sab_r[a]); p := p || 'ecrasement'::text; end if;
        end if;
        for k in select unnest(p) loop b_pouv[a] := jsonb_set(b_pouv[a], array[k], to_jsonb(coalesce((b_pouv[a]->>k)::int, 0) + 1)); end loop;
        if journal then j := j || jsonb_build_object('k', 'coup', 'q', a - 1, 'd', x, 'x', jsonb_build_object('crit', cr, 'p', to_jsonb(p), 'v', soin, 'abs', greatest(0, brut::int - x)), 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred), 'at', t); end if;
        t := t + (du->>'coup')::int;
        if h = 1 then premiere[a] := false; end if;
        -- Réflexion des piques : non esquivable, jamais critique, pas de chaîne
        if renvoi[d] > 0 and pv[d] > 0 then
          pv[a] := pv[a] - renvoi[d]; b_renvoi[d] := b_renvoi[d] + renvoi[d];
          b_pouv[d] := jsonb_set(b_pouv[d], '{reflexion}', to_jsonb(coalesce((b_pouv[d]->>'reflexion')::int, 0) + 1));
          if journal then j := j || jsonb_build_object('k', 'renvoi', 'q', d - 1, 'd', renvoi[d], 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred), 'at', t); end if;
          t := t + (du->>'renvoi')::int;
        end if;
      end loop;
      -- Prémonition : consommée par cette attaque, préparée toutes les 3 attaques
      oeil_pret[a] := oeil[a] > 0 and nb_att[a] % oeil_t[a] = 0;
      -- Étourdissement : une chance par tour offensif réussi, jamais deux tours de suite, plafond
      if touche and tent[a] > 0 and pv[d] > 0 and pv[a] > 0 and not etourdi[d] and not etourdi_avant[d] then
        if random() * 100 < least(tent[a], pl_etou) then
          etourdi[d] := true; b_etou[a] := b_etou[a] + 1;
          if pieuvre_vit[a] > 0 then vm[d] := greatest(case when vt[d] > 0 then vm[d] else 0 end, pieuvre_vit[a]); vt[d] := greatest(vt[d], 2); end if;
          b_pouv[a] := jsonb_set(b_pouv[a], '{etourdissement}', to_jsonb(coalesce((b_pouv[a]->>'etourdissement')::int, 0) + 1));
          if journal then j := j || jsonb_build_object('k', 'etourdit', 'q', a - 1, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred), 'at', t); end if;
          t := t + (du->>'etourdit')::int;
        end if;
      end if;
      premiere[a] := false;
    end if;
    -- Durées des effets posés par a sur d (décomptées à la fin de chaque tour de a)
    if vt[d] > 0 then vt[d] := vt[d] - 1; end if;
    if et[d] > 0 then et[d] := et[d] - 1; end if;
    a := d; tour := tour + 1;
  end loop;

  -- Vainqueur : K.O., sinon % de PV, puis dégâts infligés, puis initiative
  g := case
    when pv[1] <= 0 and pv[2] > 0 then 1
    when pv[2] <= 0 and pv[1] > 0 then 0
    when pv[1]::numeric / pvmax[1] > pv[2]::numeric / pvmax[2] then 0
    when pv[1]::numeric / pvmax[1] < pv[2]::numeric / pvmax[2] then 1
    when faits[1] > faits[2] then 0
    when faits[1] < faits[2] then 1
    else demarre - 1 end;
  gagne_posture := to_jsonb(array[bonus[1] > 1, bonus[2] > 1]);
  return jsonb_build_object(
    'journal', j, 'gagnant', g, 'pvmax', to_jsonb(pvmax), 'pv', to_jsonb(pv), 'tours', tour, 'demarre', demarre - 1, 'duree', t,
    'posture_gagne', gagne_posture, 'combos', jsonb_build_array(combos[1], combos[2]),
    'bilan', jsonb_build_array(
      jsonb_build_object('degats', faits[1], 'coups', b_coups[1], 'crits', b_crit[1], 'esquives', b_esq[1], 'etourdis', b_etou[1], 'poison', b_pois[1], 'vol', b_vol[1], 'regen', b_regen[1], 'renvoi', b_renvoi[1], 'absorbe', b_abs[1], 'pouvoirs', b_pouv[1]),
      jsonb_build_object('degats', faits[2], 'coups', b_coups[2], 'crits', b_crit[2], 'esquives', b_esq[2], 'etourdis', b_etou[2], 'poison', b_pois[2], 'vol', b_vol[2], 'regen', b_regen[2], 'renvoi', b_renvoi[2], 'absorbe', b_abs[2], 'pouvoirs', b_pouv[2])));
end $$;

-- ======================================================================= 6. Manche (partagé par les vraies parties et les simulations)
-- Appariements et duels de tous les vivants. joueurs : [{id, morceaux, vivant}], postures : {id: posture}
create or replace function bs_prive.duels_manche(joueurs jsonb, manche int, postures jsonb, journal boolean default true) returns jsonb
language plpgsql volatile as $$
declare vivants int[]; i int := 1; d jsonb; res jsonb := '[]'::jsonb; sv jsonb; pa text; pb text; perte int;
  ps text[] := array['agressif', 'prudent', 'ruse'];
begin
  select array_agg(o - 1 order by random()) into vivants from jsonb_array_elements(joueurs) with ordinality t(x, o) where (x->>'vivant')::boolean;
  perte := bs_prive.perte(manche, coalesce(cardinality(vivants), 0));
  while i <= coalesce(cardinality(vivants), 0) loop
    pa := coalesce(postures->>(joueurs->vivants[i]->>'id'), ps[1 + floor(random() * 3)::int]);
    if i + 1 <= cardinality(vivants) then
      pb := coalesce(postures->>(joueurs->vivants[i + 1]->>'id'), ps[1 + floor(random() * 3)::int]);
      d := bs_prive.duel(joueurs->vivants[i]->'morceaux', joueurs->vivants[i + 1]->'morceaux', pa, pb, journal);
      res := res || (d || jsonb_build_object('a', vivants[i], 'b', vivants[i + 1], 'postures', jsonb_build_array(pa, pb), 'perte', perte));
      i := i + 2;
    else
      sv := bs_prive.sauvage(manche);
      pb := ps[1 + floor(random() * 3)::int];
      d := bs_prive.duel(joueurs->vivants[i]->'morceaux', sv, pa, pb, journal);
      res := res || (d || jsonb_build_object('a', vivants[i], 'b', -1, 'sauvage', sv, 'postures', jsonb_build_array(pa, pb), 'perte', perte));
      i := i + 1;
    end if;
  end loop;
  return res;
end $$;

-- Applique les résultats : PV de partie, victoires, défaites, éliminations
create or replace function bs_prive.resultats(joueurs jsonb, duels jsonb, manche int) returns jsonb language plpgsql immutable as $$
declare d jsonb; g int; p int; j jsonb; cote int;
begin
  for d in select x from jsonb_array_elements(duels) x loop
    g := case when (d->>'gagnant')::int = 0 then (d->>'a')::int else (d->>'b')::int end;
    p := case when (d->>'gagnant')::int = 0 then (d->>'b')::int else (d->>'a')::int end;
    for cote in 0..1 loop
      continue when (case when cote = 0 then (d->>'a')::int else (d->>'b')::int end) < 0;
      j := joueurs->(case when cote = 0 then (d->>'a')::int else (d->>'b')::int end);
      j := jsonb_set(j, '{stats}', coalesce(j->'stats', '{}'::jsonb) || jsonb_build_object(
        'degats', coalesce((j->'stats'->>'degats')::int, 0) + coalesce((d->'bilan'->cote->>'degats')::int, 0)));
      joueurs := jsonb_set(joueurs, array[(case when cote = 0 then (d->>'a')::int else (d->>'b')::int end)::text], j);
    end loop;
    if g >= 0 then
      joueurs := jsonb_set(joueurs, array[g::text, 'stats', 'victoires'], to_jsonb(coalesce((joueurs->g->'stats'->>'victoires')::int, 0) + 1));
    end if;
    if p >= 0 then
      j := joueurs->p;
      j := jsonb_set(j, '{stats,defaites}', to_jsonb(coalesce((j->'stats'->>'defaites')::int, 0) + 1));
      j := jsonb_set(j, '{pv}', to_jsonb(greatest(0, (j->>'pv')::int - (d->>'perte')::int)));
      if (j->>'pv')::int <= 0 then j := j || jsonb_build_object('vivant', false, 'elimine', manche); end if;
      joueurs := jsonb_set(joueurs, array[p::text], j);
    end if;
  end loop;
  return joueurs;
end $$;

-- ======================================================================= 7. Partie réelle
-- Choix secrets de la manche (emplacements + posture), appliqués tous ensemble à la fin de la greffe
create table if not exists bs_prive.choix (
  partie_id uuid not null references public.bs_parties(id) on delete cascade,
  numero int not null, manche int not null, joueur uuid not null,
  emplacements jsonb not null, posture text not null check (posture in ('agressif', 'prudent', 'ruse')),
  auto boolean not null default false,
  cree_le timestamptz not null default now(),
  primary key (partie_id, numero, manche, joueur)
);
revoke all on bs_prive.choix from public, anon, authenticated;

create or replace function bs_prive.nouvelle_greffe(p public.bs_parties) returns public.bs_parties
language plpgsql security definer set search_path = '' as $$
declare c jsonb := bs_prive.config(); k int; j jsonb; o jsonb; humains int := 0;
begin
  p.manche := p.manche + 1;
  for k in 0..jsonb_array_length(p.joueurs) - 1 loop
    j := (p.joueurs->k) - 'nouveaux' - 'precedent' - 'auto';
    if (j->>'vivant')::boolean then
      o := bs_prive.offres(j->'morceaux');
      j := j || jsonb_build_object('offres', o, 'pret', false);
      if coalesce((j->>'bot')::boolean, false) then
        -- Robot : choisit tout de suite selon les mêmes règles (stratégie mixte), posture au hasard
        insert into bs_prive.choix values (p.id, p.numero, p.manche, (j->>'id')::uuid, bs_prive.choisir(j->'morceaux', o, 'mixte'),
          (array['agressif', 'prudent', 'ruse'])[1 + floor(random() * 3)::int], true)
          on conflict do nothing;
        j := j || '{"pret": true}'::jsonb;
      else
        humains := humains + 1;
      end if;
    else
      j := j || '{"offres": null, "pret": false}'::jsonb;
    end if;
    p.joueurs := jsonb_set(p.joueurs, array[k::text], j);
  end loop;
  p.duels := '[]'::jsonb;
  p.statut := 'greffe';
  p.debut := now();
  p.fin_phase := now() + make_interval(secs => case when humains = 0 then (c->>'greffe_secondes_robots')::int else (c->>'greffe_secondes')::int end);
  p.dernier_evenement := 'Manche ' || p.manche || ' : greffe';
  return p;
end $$;

create or replace function bs_prive.lancer_combats(p public.bs_parties) returns public.bs_parties
language plpgsql security definer set search_path = '' as $$
declare c jsonb := bs_prive.config(); k int; j jsonb; ch record; r jsonb; postures jsonb := '{}'::jsonb; duels jsonb; d jsonb;
  longue int := 0; f numeric; vus jsonb; cx jsonb;
begin
  for k in 0..jsonb_array_length(p.joueurs) - 1 loop
    j := p.joueurs->k;
    continue when not (j->>'vivant')::boolean;
    select * into ch from bs_prive.choix where partie_id = p.id and numero = p.numero and manche = p.manche and joueur = (j->>'id')::uuid;
    if not found then
      -- Temps écoulé : améliorations légales au hasard et posture au hasard (le joueur est prévenu à l'écran)
      insert into bs_prive.choix values (p.id, p.numero, p.manche, (j->>'id')::uuid, bs_prive.choisir(j->'morceaux', j->'offres', 'aleatoire'),
        (array['agressif', 'prudent', 'ruse'])[1 + floor(random() * 3)::int], true)
        returning * into ch;
    end if;
    r := bs_prive.appliquer(j->'morceaux', j->'offres', ch.emplacements);
    -- Statistiques de progression
    vus := coalesce(j->'stats'->'combos', '[]'::jsonb);
    for cx in select jsonb_array_elements(bs_prive.combos(r->'morceaux')) loop
      if not vus @> jsonb_build_array(cx->>'k') then vus := vus || to_jsonb(cx->>'k'); end if;
    end loop;
    j := j || jsonb_build_object('precedent', j->'morceaux', 'morceaux', r->'morceaux', 'nouveaux', r->'nouveaux', 'auto', ch.auto, 'pret', true, 'offres', null)
           || jsonb_build_object('stats', coalesce(j->'stats', '{}'::jsonb) || jsonb_build_object(
                'pieces', coalesce((j->'stats'->>'pieces')::int, 0) + (select count(*) from jsonb_array_elements(r->'nouveaux') n where n->>'type' = 'nouveau'),
                'fusions', coalesce((j->'stats'->>'fusions')::int, 0) + (select count(*) from jsonb_array_elements(r->'nouveaux') n where n->>'type' = 'fusion'),
                'combos', vus));
    p.joueurs := jsonb_set(p.joueurs, array[k::text], j);
    postures := postures || jsonb_build_object(j->>'id', ch.posture);
  end loop;
  duels := bs_prive.duels_manche(p.joueurs, p.manche, postures, true);
  select max((x->>'duree')::int) into longue from jsonb_array_elements(duels) x;
  -- Les duels très longs sont joués plus vite pour que la manche reste courte
  f := least(1, (c->'durees_ms'->>'combat_max')::numeric / greatest(coalesce(longue, 0), 1));
  select jsonb_agg(x || jsonb_build_object('f', f)) into duels from jsonb_array_elements(duels) x;
  p.duels := coalesce(duels, '[]'::jsonb);
  p.statut := 'combat';
  p.debut := now() + make_interval(secs => (c->'durees_ms'->>'intro')::numeric / 1000);
  p.fin_phase := p.debut + make_interval(secs => (coalesce(longue, 0) * f + (c->'durees_ms'->>'outro')::numeric) / 1000);
  p.dernier_evenement := 'Manche ' || p.manche || ' : combat';
  return p;
end $$;

create or replace function bs_prive.finir_combats(p public.bs_parties) returns public.bs_parties
language plpgsql security definer set search_path = '' as $$
declare vivants int; total int;
begin
  p.joueurs := bs_prive.resultats(p.joueurs, p.duels, p.manche);
  p.historique := p.historique || jsonb_build_object('manche', p.manche,
    'duels', (select coalesce(jsonb_agg(jsonb_build_object('a', x->'a', 'b', x->'b', 'gagnant', x->'gagnant', 'perte', x->'perte')), '[]'::jsonb) from jsonb_array_elements(p.duels) x));
  select count(*) filter (where (x->>'vivant')::boolean), count(*) into vivants, total from jsonb_array_elements(p.joueurs) x;
  if (total > 1 and vivants <= 1) or vivants = 0 or p.manche >= (bs_prive.config()->>'manches_max')::int then
    select jsonb_agg(x || jsonb_build_object('gagne', total > 1 and (x->>'vivant')::boolean) order by o) into p.joueurs
      from jsonb_array_elements(p.joueurs) with ordinality t(x, o);
    p.statut := 'finie'; p.fin_phase := null;
    p.dernier_evenement := 'Partie terminée';
    return p;
  end if;
  return bs_prive.nouvelle_greffe(p);
end $$;
revoke all on function bs_prive.nouvelle_greffe(public.bs_parties), bs_prive.lancer_combats(public.bs_parties), bs_prive.finir_combats(public.bs_parties) from public, anon, authenticated;

-- ======================================================================= 8. Action principale
-- (bs_prive.bestioles_action fait le travail ; public.bestioles ajoute l'heure du serveur à la réponse pour que
--  chaque écran recale son horloge, même juste après une actualisation de page)
drop function if exists public.bestioles(text, text, jsonb);
create or replace function bs_prive.bestioles_action(action text, p_code text default null, options jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c jsonb := bs_prive.config();
  moi uuid := auth.uid(); mon_pseudo text; p public.bs_parties; code_vise text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  essai text; liste jsonb; k int; j jsonb; tous_prets boolean;
begin
  select pseudo into mon_pseudo from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    if not public.bs_acces() then raise exception 'Bestioles est en maintenance.' using errcode = '42501'; end if;
    loop
      essai := '';
      for i in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.bs_parties (code, hote, joueurs, dernier_evenement)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo)), mon_pseudo || ' a créé la partie.')
          returning * into p;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  if code_vise !~ '^[A-Z]{4}$' then raise exception 'Le code doit contenir 4 lettres.'; end if;
  select * into p from public.bs_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;

  if action = 'rejoindre' then
    if p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then return to_jsonb(p); end if;
    if not public.bs_acces(code_vise) then raise exception 'Bestioles est en maintenance.' using errcode = '42501'; end if;
    if p.statut = 'finie' then raise exception 'Cette partie est terminée.'; end if;
    if p.statut <> 'salon' then raise exception 'La partie a déjà commencé.'; end if;
    if jsonb_array_length(p.joueurs) >= 8 then raise exception 'La partie est complète (8 joueurs).'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo);
    p.dernier_evenement := mon_pseudo || ' a rejoint.';

  elsif not p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then
    raise exception 'Tu ne joues pas dans cette partie.';

  elsif action = 'quitter' then
    if p.statut not in ('salon', 'finie') then raise exception 'On ne quitte pas une partie en cours.'; end if;
    select coalesce(jsonb_agg(x order by o), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) with ordinality t(x, o) where x->>'id' <> moi::text;
    if not exists (select 1 from jsonb_array_elements(liste) x where not coalesce((x->>'bot')::boolean, false)) then
      delete from public.bs_parties where id = p.id; return '{}'::jsonb;
    end if;
    p.joueurs := liste;
    if p.hote = moi then select (x->>'id')::uuid into p.hote from jsonb_array_elements(liste) x where not coalesce((x->>'bot')::boolean, false) limit 1; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action = 'robot' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte ajoute des robots.'; end if;
    if jsonb_array_length(p.joueurs) >= 8 then raise exception 'La partie est complète (8 joueurs).'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', gen_random_uuid(), 'bot', true,
      'pseudo', 'Robot ' || (1 + (select count(*) from jsonb_array_elements(p.joueurs) x where coalesce((x->>'bot')::boolean, false))));
    p.dernier_evenement := 'Un robot a rejoint.';

  elsif action = 'retirer_robot' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte retire des robots.'; end if;
    select coalesce(jsonb_agg(x order by o), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) with ordinality t(x, o)
      where not (coalesce((x->>'bot')::boolean, false) and x->>'id' = options->>'id');
    p.joueurs := liste;
    p.dernier_evenement := 'Un robot est parti.';

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' and p.statut <> 'finie' then
      if p.statut in ('greffe', 'combat') then return to_jsonb(p); end if;   -- déjà relancée (double clic)
      raise exception 'La partie n''est pas finie.';
    end if;
    if action = 'lancer' and p.statut <> 'salon' then
      if p.statut in ('greffe', 'combat') then return to_jsonb(p); end if;   -- déjà lancée (double clic)
      raise exception 'La partie est déjà lancée.';
    end if;
    if jsonb_array_length(p.joueurs) > 8 then raise exception 'La partie est complète (8 joueurs).'; end if;
    -- Remise à zéro complète : 15 PV, aucune pièce, compteurs vides
    select jsonb_agg(jsonb_build_object('id', x->>'id', 'pseudo', x->>'pseudo', 'bot', coalesce((x->>'bot')::boolean, false),
             'pv', (c->>'pv_partie')::int, 'vivant', true, 'morceaux', '{}'::jsonb,
             'stats', jsonb_build_object('victoires', 0, 'defaites', 0, 'pieces', 0, 'fusions', 0, 'combos', '[]'::jsonb, 'degats', 0)) order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality t(x, o);
    delete from bs_prive.choix where partie_id = p.id;
    p.manche := 0; p.historique := '[]'::jsonb; p.numero := p.numero + 1; p.duels := '[]'::jsonb;
    p := bs_prive.nouvelle_greffe(p);

  elsif action = 'valider' then
    -- options : {emplacements: [..], posture}. Idempotent : une deuxième validation ne change rien.
    select o - 1, x into k, j from jsonb_array_elements(p.joueurs) with ordinality t(x, o) where x->>'id' = moi::text;
    if p.statut <> 'greffe' then
      if p.statut = 'combat' then return to_jsonb(p); end if;
      raise exception 'Ce n''est pas le moment de greffer.';
    end if;
    if not coalesce((j->>'vivant')::boolean, false) then raise exception 'Ta bestiole est éliminée.'; end if;
    if coalesce((j->>'pret')::boolean, false) then return to_jsonb(p); end if;
    if coalesce(options->>'posture', '') not in ('agressif', 'prudent', 'ruse') then raise exception 'Choisis une posture.'; end if;
    if not bs_prive.choix_valide(j->'offres', coalesce(options->'emplacements', '[]'::jsonb)) then
      raise exception 'Ces améliorations ne sont pas possibles.';
    end if;
    insert into bs_prive.choix values (p.id, p.numero, p.manche, moi, options->'emplacements', options->>'posture', false)
      on conflict do nothing;
    p.joueurs := jsonb_set(p.joueurs, array[k::text, 'pret'], 'true');
    p.dernier_evenement := mon_pseudo || ' est prêt.';
    select bool_and(coalesce((x->>'pret')::boolean, false) or not (x->>'vivant')::boolean) into tous_prets from jsonb_array_elements(p.joueurs) x;
    if tous_prets then p := bs_prive.lancer_combats(p); end if;

  elsif action = 'temps' then
    -- Le chrono est celui du serveur : n'importe quel participant peut faire avancer la partie, une seule fois
    if p.fin_phase is null or now() < p.fin_phase + interval '200 milliseconds' then return to_jsonb(p); end if;
    if p.statut = 'greffe' then p := bs_prive.lancer_combats(p);
    elsif p.statut = 'combat' then p := bs_prive.finir_combats(p);
    else return to_jsonb(p); end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.bs_parties set
    hote = p.hote, statut = p.statut, joueurs = p.joueurs, manche = p.manche, duels = p.duels, debut = p.debut, fin_phase = p.fin_phase,
    historique = p.historique, dernier_evenement = p.dernier_evenement, numero = p.numero, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $$;
revoke all on function bs_prive.bestioles_action(text, text, jsonb) from public, anon, authenticated;

create or replace function public.bestioles(action text, p_code text default null, options jsonb default '{}'::jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(bs_prive.bestioles_action(action, p_code, options), '{}'::jsonb) || jsonb_build_object('maintenant', clock_timestamp())
$$;
revoke all on function public.bestioles(text, text, jsonb) from public, anon;
grant execute on function public.bestioles(text, text, jsonb) to authenticated;

-- Mon choix de la manche en cours (après une actualisation de page, pour réafficher ma sélection verrouillée)
create or replace function public.bestioles_mon_choix(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('emplacements', ch.emplacements, 'posture', ch.posture)
  from public.bs_parties p join bs_prive.choix ch on ch.partie_id = p.id and ch.numero = p.numero and ch.manche = p.manche and ch.joueur = auth.uid()
  where p.code = upper(btrim(p_code)) and p.statut = 'greffe'
  order by p.maj_le desc limit 1
$$;
revoke all on function public.bestioles_mon_choix(text) from public, anon;
grant execute on function public.bestioles_mon_choix(text) to authenticated;

-- Parties de l'ancienne version encore ouvertes : remises au salon (aucune donnée de joueur perdue)
update public.bs_parties set statut = 'salon', duels = '[]'::jsonb, manche = 0, fin_phase = null,
  joueurs = (select coalesce(jsonb_agg(jsonb_build_object('id', x->>'id', 'pseudo', x->>'pseudo', 'bot', coalesce((x->>'bot')::boolean, false)) order by o), '[]'::jsonb)
             from jsonb_array_elements(joueurs) with ordinality t(x, o)),
  version = version + 1, maj_le = now()
where statut in ('greffe', 'combat');

-- Fonctions de l'ancienne version devenues inutiles
drop function if exists bs_prive.greffer(jsonb, text);

-- ======================================================================= 9. Simulation d'équilibrage
-- Joue une partie complète sans interface avec exactement les mêmes fonctions que les vraies parties
-- (offres, choix, application simultanée, duels, sauvages, pénalités, éliminations).
-- strategies : une stratégie par joueur (aleatoire, offensif, defensif, combos, fusion, mixte).
-- Renvoie un résumé compact ; n'écrit rien en base. Réservée au serveur (aucun droit pour les clients).
create or replace function bs_prive.simuler_partie(strategies text[]) returns jsonb language plpgsql volatile as $$
declare
  c jsonb := bs_prive.config(); nbj int := cardinality(strategies); joueurs jsonb := '[]'::jsonb; manche int := 0; i int; j jsonb; o jsonb; ch jsonb;
  postures jsonb; duels jsonb; d jsonb; resume_duels jsonb := '[]'::jsonb; vivants int; tours_total int := 0; nb_duels int := 0;
  ps text[] := array['agressif', 'prudent', 'ruse'];
begin
  for i in 1..nbj loop
    joueurs := joueurs || jsonb_build_object('id', i::text, 'strat', strategies[i], 'pv', (c->>'pv_partie')::int, 'vivant', true, 'morceaux', '{}'::jsonb,
      'stats', jsonb_build_object('victoires', 0, 'defaites', 0, 'degats', 0));
  end loop;
  loop
    manche := manche + 1;
    postures := '{}'::jsonb;
    for i in 0..nbj - 1 loop
      j := joueurs->i;
      continue when not (j->>'vivant')::boolean;
      o := bs_prive.offres(j->'morceaux');
      ch := bs_prive.choisir(j->'morceaux', o, j->>'strat');
      j := jsonb_set(j, '{morceaux}', bs_prive.appliquer(j->'morceaux', o, ch)->'morceaux');
      joueurs := jsonb_set(joueurs, array[i::text], j);
      postures := postures || jsonb_build_object(j->>'id', ps[1 + floor(random() * 3)::int]);
    end loop;
    duels := bs_prive.duels_manche(joueurs, manche, postures, false);
    for d in select x from jsonb_array_elements(duels) x loop
      tours_total := tours_total + (d->>'tours')::int; nb_duels := nb_duels + 1;
      resume_duels := resume_duels || jsonb_build_object('m', manche, 'g', d->'gagnant', 't', d->'tours',
        'a', joueurs->((d->>'a')::int)->'morceaux', 'b', case when (d->>'b')::int < 0 then d->'sauvage' else joueurs->((d->>'b')::int)->'morceaux' end,
        'sauvage', (d->>'b')::int < 0, 'pg', d->'posture_gagne', 'pv', d->'pv', 'pvmax', d->'pvmax', 'bilan', d->'bilan');
    end loop;
    joueurs := bs_prive.resultats(joueurs, duels, manche);
    select count(*) into vivants from jsonb_array_elements(joueurs) x where (x->>'vivant')::boolean;
    exit when (nbj > 1 and vivants <= 1) or vivants = 0 or manche >= (c->>'manches_max')::int;
  end loop;
  return jsonb_build_object('nbj', nbj, 'manches', manche, 'joueurs', joueurs, 'duels', resume_duels);
end $$;
revoke all on function bs_prive.simuler_partie(text[]) from public, anon, authenticated;
