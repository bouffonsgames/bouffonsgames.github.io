-- =====================================================================================
-- Bestioles v4 : le monstre guerrier (3 emplacements, 1 choix parmi 3 cartes par manche)
--
-- Emplacements : arme (ce qui fait mal), armure (comment on encaisse), pouvoir (effet spécial en combat).
-- Chaque manche : 3 cartes, une par emplacement (nouvelle pièce si l'emplacement est vide, sinon fusion de la
-- pièce en place vers le niveau suivant) ; le joueur en prend UNE. Fusion jusqu'au niveau 3, combos entre une
-- arme et une armure ou un pouvoir. Les postures restent inchangées.
--
-- Remplace : config, outils de pièces, stats, offres, choix automatique, duel. Le déroulé des parties
-- (nouvelle_greffe, lancer_combats, finir_combats, bestioles_action, simuler_partie) est inchangé et
-- fonctionne tel quel : offres.requis vaut maintenant 1.
-- Les parties en cours de l'ancienne version sont remises au salon (aucun compte ni joueur perdu).
-- =====================================================================================

-- Sauvegarde des parties avant le changement de concept (retour arrière possible)
create table if not exists bs_prive.sauvegarde_v3_parties as select now() as sauvegarde_le, p.* from public.bs_parties p;
revoke all on bs_prive.sauvegarde_v3_parties from public, anon, authenticated;

-- ======================================================================= 1. Configuration
create or replace function bs_prive.config() returns jsonb language sql immutable as $$
select $j${
  "version": 4,
  "base": {"pv": 40, "atq": 5, "crit": 5, "crit_mult": 1.5},
  "plafonds": {"degats_min": 1},
  "posture_bonus": 0,
  "posture_plus": 1,
  "posture_tous": 2,
  "tours_max": 40,
  "pv_partie": 15,
  "greffe_secondes": 35,
  "greffe_secondes_robots": 2,
  "manches_max": 30,
  "perte": {"base": 2, "pas": 2, "par_vivants": 1, "vivants_min": 2, "rampe": 2},
  "emplacements": ["arme", "armure", "pouvoir"],
  "pieces": {
    "pince": {"e": "arme", "niv": [{"atq": 5, "tous": 4}, {"atq": 6, "tous": 3}, {"atq": 7, "tous": 2}]},
    "griffes": {"e": "arme", "niv": [{"atq": 3, "frappes": 2}, {"atq": 4, "frappes": 2}, {"atq": 4, "frappes": 3}]},
    "dard": {"e": "arme", "niv": [{"atq": 5, "poison": 1, "tours": 3}, {"atq": 6, "poison": 2, "tours": 3}, {"atq": 6, "poison": 4, "tours": 3}]},
    "massue": {"e": "arme", "tous": 3, "niv": [{"atq": 5, "plus": 4}, {"atq": 6, "plus": 6}, {"atq": 7, "plus": 9}]},
    "crocs": {"e": "arme", "niv": [{"atq": 5, "vol": 25}, {"atq": 6, "vol": 30}, {"atq": 7, "vol": 40}]},
    "carapace": {"e": "armure", "niv": [{"red": 1, "pv": 3}, {"red": 2, "pv": 4}, {"red": 3, "pv": 4}]},
    "epines": {"e": "armure", "niv": [{"renvoi": 1}, {"renvoi": 3}, {"renvoi": 5}]},
    "ecailles": {"e": "armure", "niv": [{"regen": 2}, {"regen": 3}, {"regen": 5}]},
    "cornes": {"e": "armure", "niv": [{"pv": 12}, {"pv": 20}, {"pv": 30, "anti_etourdi": 1}]},
    "ailes": {"e": "pouvoir", "niv": [{"tous": 4}, {"tous": 2}, {"tous": 2, "riposte": 4}]},
    "oeil": {"e": "pouvoir", "niv": [{"tous": 3, "mult": 2}, {"tous": 3, "mult": 2.5}, {"tous": 2, "mult": 2.5}]},
    "lievre": {"e": "pouvoir", "niv": [{"tous": 4}, {"tous": 3, "pv": 6}, {"tous": 2, "pv": 8}]},
    "sabots": {"e": "pouvoir", "niv": [{"plus": 10}, {"plus": 14}, {"plus": 18, "etourdit": 1}]}
  },
  "combos": {
    "guepe": {"pieces": ["dard", "ailes"], "v": [{"tours": 1}, {"poison": 1}, {"poison": 1, "tours": 1}]},
    "crabe": {"pieces": ["pince", "carapace"], "v": [{"tous": 1}, {"tous": 1}, {"red": 1, "tous": 1}]},
    "taureau": {"pieces": ["massue", "sabots"], "v": [{"plus": 1}, {"plus": 2}, {"plus": 3}]},
    "predateur": {"pieces": ["crocs", "oeil"], "v": [{"vol": 5}, {"vol": 10}, {"vol": 10}]},
    "herisson": {"pieces": ["griffes", "epines"], "v": [{"renvoi": 1}, {"renvoi": 1}, {"renvoi": 1}]},
    "dragon": {"pieces": ["griffes", "ailes"], "v": [{"riposte": 2}, {"riposte": 2}, {"riposte": 3}]}
  },
  "sauvage": {"niv2_des": 3, "niv3_des": 6, "strategie": "mixte"},
  "durees_ms": {"coup": 560, "esquive": 480, "poison": 380, "regen": 340, "etourdi": 520, "renvoi": 320, "etourdit": 260, "intro": 3200, "outro": 3000, "combat_max": 24000}
}$j$::jsonb
$$;

create or replace function bs_prive.tous() returns text[] language sql immutable as $$
  select array(select jsonb_object_keys(bs_prive.config()->'pieces'))
$$;

-- ======================================================================= 2. Caractéristiques affichables
-- pv, atq (attaque d'une frappe), frappes, def (dégâts en moins par coup reçu), regen, combos
create or replace function bs_prive.stats(m jsonb) returns jsonb language plpgsql immutable as $$
declare c jsonb := bs_prive.config(); arme jsonb := coalesce(m, '{}'::jsonb)->'arme'; atq int; frappes int; def int; regen int; pv int;
begin
  atq := coalesce(nullif(bs_prive.val(c, arme->>'id', coalesce((arme->>'niv')::int, 0), 'atq'), 0)::int, (c->'base'->>'atq')::int);
  frappes := greatest(1, bs_prive.val(c, arme->>'id', coalesce((arme->>'niv')::int, 0), 'frappes')::int);
  -- PV de combat : base + clé « pv » de chaque pièce (casque à cornes, carapace…)
  pv := (c->'base'->>'pv')::int + coalesce((select sum(bs_prive.val(c, v->>'id', (v->>'niv')::int, 'pv'))::int from jsonb_each(coalesce(m, '{}'::jsonb)) e(k, v)), 0);
  def := bs_prive.val(c, 'carapace', bs_prive.niv(m, 'carapace'), 'red')::int + bs_prive.cval(c, 'crabe', bs_prive.version_combo(c, m, 'crabe'), 'red')::int;
  regen := bs_prive.val(c, 'ecailles', bs_prive.niv(m, 'ecailles'), 'regen')::int;
  return jsonb_build_object('pv', pv, 'atq', atq, 'frappes', frappes, 'def', def, 'regen', regen, 'crit', (c->'base'->>'crit')::int, 'combos', bs_prive.combos(m));
end $$;

-- ======================================================================= 3. Greffes
-- Trois cartes, une par emplacement : emplacement vide -> pièce tirée au hasard parmi celles de l'emplacement ;
-- occupé sous le niveau 3 -> fusion de la même pièce. Un seul choix par manche (0 si la bestiole est complète).
create or replace function bs_prive.offres(m jsonb) returns jsonb language plpgsql volatile as $$
declare c jsonb := bs_prive.config(); e text; actuel jsonb; liste jsonb := '[]'::jsonb; piece text;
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
  return jsonb_build_object('liste', liste, 'requis', least(1, jsonb_array_length(liste)));
end $$;

-- Choix automatique (robots, fin du chrono, simulations) : une carte.
-- Stratégies : aleatoire, offensif, defensif, combos, fusion, mixte.
create or replace function bs_prive.choisir(m jsonb, o jsonb, strategie text default 'mixte') returns jsonb language plpgsql volatile as $$
declare c jsonb := bs_prive.config(); l jsonb; score numeric; meilleur text; best numeric := -1; k text; partenaire text;
begin
  if coalesce((o->>'requis')::int, 0) = 0 then return '[]'::jsonb; end if;
  for l in select jsonb_array_elements(o->'liste') loop
    score := random();
    if strategie in ('fusion', 'mixte') and l->>'type' = 'fusion' then score := score + case when strategie = 'fusion' then 3 else .6 end; end if;
    if strategie = 'mixte' and l->>'type' = 'nouveau' and l->>'e' = 'arme' then score := score + .5; end if;
    if strategie = 'offensif' and (l->>'e' = 'arme' or l->>'id' in ('sabots', 'oeil')) then score := score + 2; end if;
    if strategie = 'defensif' and (l->>'e' = 'armure' or l->>'id' in ('ailes', 'lievre')) then score := score + 2; end if;
    if strategie in ('combos', 'mixte') then
      for k in select jsonb_object_keys(c->'combos') loop
        if c->'combos'->k->'pieces' ? (l->>'id') then
          select x into partenaire from jsonb_array_elements_text(c->'combos'->k->'pieces') x where x <> l->>'id';
          if bs_prive.niv(m, partenaire) > 0 then score := score + case when strategie = 'combos' then 3 else 1 end; end if;
        end if;
      end loop;
    end if;
    if score > best then best := score; meilleur := l->>'e'; end if;
  end loop;
  return jsonb_build_array(meilleur);
end $$;

-- ======================================================================= 4. Duel
-- Journal : [{k, q, d, x, pv, st, at}] (même format qu'avant, l'interface sait déjà le lire)
--   k : coup | esquive | poison | regen | etourdi (tour perdu) | etourdit (étourdissement infligé) | renvoi
--   q : côté qui agit ; pour poison, regen et etourdi : la créature concernée ; pour renvoi : celle qui a les piques
--   x.p : pouvoirs déclenchés (charge, ecrasement, premonition, venin, etreinte, bond, riposte, vampirisme)
-- Ordre d'une attaque : esquive (ailes, impossible contre la prémonition), dégâts de l'arme, charge et coup
-- écrasant, posture, critique, armure, minimum, PV, vol de vie, effets (poison, étourdissement), piques.
create or replace function bs_prive.duel(m0 jsonb, m1 jsonb, p0 text, p1 text, journal boolean default true) returns jsonb
language plpgsql volatile as $$
declare
  c jsonb := bs_prive.config();
  m jsonb[] := array[coalesce(m0, '{}'::jsonb), coalesce(m1, '{}'::jsonb)];
  dmin int := (c->'plafonds'->>'degats_min')::int; cmult numeric := (c->'base'->>'crit_mult')::numeric; crit0 numeric := (c->'base'->>'crit')::numeric;
  du jsonb := c->'durees_ms'; ptous int := greatest(1, coalesce((c->>'posture_tous')::int, 1));
  pvmax int[] := array[0,0]; atq int[] := array[0,0]; frappes int[] := array[1,1];
  pince_t int[] := array[0,0]; pois int[] := array[0,0]; pois_t int[] := array[0,0]; mass_t int[] := array[0,0]; mass_p int[] := array[0,0];
  vol int[] := array[0,0]; red int[] := array[0,0]; renvoi int[] := array[0,0]; regen int[] := array[0,0]; anti int[] := array[0,0];
  ailes_t int[] := array[0,0]; oeil_t int[] := array[0,0]; oeil_m numeric[] := array[0,0]; lievre_t int[] := array[0,0];
  charge int[] := array[0,0]; charge_et int[] := array[0,0]; pred int[] := array[0,0]; riposte int[] := array[0,0];
  plus_p int[] := array[0,0]; combos jsonb[] := array['[]'::jsonb, '[]'::jsonb];
  pv int[]; pd int[] := array[0,0]; pt int[] := array[0,0]; etourdi boolean[] := array[false,false]; etourdi_avant boolean[] := array[false,false];
  zero int[] := array[0,0];
  nb_att int[] := array[0,0]; nb_ok int[] := array[0,0]; recues int[] := array[0,0]; premiere boolean[] := array[true,true]; faits int[] := array[0,0];
  b_coups int[] := array[0,0]; b_crit int[] := array[0,0]; b_esq int[] := array[0,0]; b_etou int[] := array[0,0]; b_pois int[] := array[0,0];
  b_vol int[] := array[0,0]; b_regen int[] := array[0,0]; b_renvoi int[] := array[0,0]; b_abs int[] := array[0,0]; b_pouv jsonb[] := array['{}'::jsonb, '{}'::jsonb];
  j jsonb := '[]'::jsonb; t int := 0; tour int := 0; a int; d int; s int; n int; h int; k text; vers int; id text; rep int; bond boolean;
  dmg numeric; brut int; x int; cr boolean; p text[]; soin int; prem boolean; ecrase boolean; esquive boolean; demarre int; g int; etou boolean;
  pa text[] := array[p0, p1];
begin
  -- Caractéristiques de chaque côté
  for s in 1..2 loop
    pvmax[s] := (c->'base'->>'pv')::int; atq[s] := (c->'base'->>'atq')::int;
    id := m[s]->'arme'->>'id'; n := coalesce((m[s]->'arme'->>'niv')::int, 0);
    if id is not null and n > 0 then
      atq[s] := bs_prive.val(c, id, n, 'atq')::int;
      frappes[s] := greatest(1, bs_prive.val(c, id, n, 'frappes')::int);
      case id
        when 'pince' then pince_t[s] := bs_prive.val(c, id, n, 'tous');
        when 'dard' then pois[s] := bs_prive.val(c, id, n, 'poison'); pois_t[s] := bs_prive.val(c, id, n, 'tours');
        when 'massue' then mass_t[s] := coalesce((c->'pieces'->'massue'->>'tous')::int, 3); mass_p[s] := bs_prive.val(c, id, n, 'plus');
        when 'crocs' then vol[s] := bs_prive.val(c, id, n, 'vol');
        else null;
      end case;
    end if;
    red[s] := bs_prive.val(c, 'carapace', bs_prive.niv(m[s], 'carapace'), 'red');
    renvoi[s] := bs_prive.val(c, 'epines', bs_prive.niv(m[s], 'epines'), 'renvoi');
    regen[s] := bs_prive.val(c, 'ecailles', bs_prive.niv(m[s], 'ecailles'), 'regen');
    pvmax[s] := pvmax[s] + coalesce((select sum(bs_prive.val(c, v->>'id', (v->>'niv')::int, 'pv'))::int from jsonb_each(m[s]) e(k, v)), 0);
    anti[s] := bs_prive.val(c, 'cornes', bs_prive.niv(m[s], 'cornes'), 'anti_etourdi');
    n := bs_prive.niv(m[s], 'ailes'); ailes_t[s] := bs_prive.val(c, 'ailes', n, 'tous'); riposte[s] := bs_prive.val(c, 'ailes', n, 'riposte');
    n := bs_prive.niv(m[s], 'oeil'); oeil_t[s] := bs_prive.val(c, 'oeil', n, 'tous'); oeil_m[s] := bs_prive.val(c, 'oeil', n, 'mult');
    lievre_t[s] := bs_prive.val(c, 'lievre', bs_prive.niv(m[s], 'lievre'), 'tous');
    n := bs_prive.niv(m[s], 'sabots'); charge[s] := bs_prive.val(c, 'sabots', n, 'plus'); charge_et[s] := bs_prive.val(c, 'sabots', n, 'etourdit');
    -- Combos
    for k in select jsonb_object_keys(c->'combos') loop
      vers := bs_prive.version_combo(c, m[s], k);
      continue when vers < 1;
      combos[s] := combos[s] || jsonb_build_object('k', k, 'v', vers);
      case k
        when 'guepe' then pois[s] := pois[s] + bs_prive.cval(c, k, vers, 'poison'); pois_t[s] := pois_t[s] + bs_prive.cval(c, k, vers, 'tours');
        when 'crabe' then red[s] := red[s] + bs_prive.cval(c, k, vers, 'red'); pince_t[s] := greatest(1, pince_t[s] - bs_prive.cval(c, k, vers, 'tous')::int);
        when 'taureau' then charge[s] := charge[s] + bs_prive.cval(c, k, vers, 'plus');
        when 'predateur' then pred[s] := bs_prive.cval(c, k, vers, 'vol');
        when 'herisson' then renvoi[s] := renvoi[s] + bs_prive.cval(c, k, vers, 'renvoi');
        when 'dragon' then riposte[s] := riposte[s] + bs_prive.cval(c, k, vers, 'riposte');
        else null;
      end case;
    end loop;
  end loop;

  -- Postures : le gagnant de la confrontation fait +posture_plus dégât, une attaque sur posture_tous
  if (p0, p1) in (('agressif', 'ruse'), ('ruse', 'prudent'), ('prudent', 'agressif')) then plus_p[1] := coalesce((c->>'posture_plus')::int, 0); end if;
  if (p1, p0) in (('agressif', 'ruse'), ('ruse', 'prudent'), ('prudent', 'agressif')) then plus_p[2] := coalesce((c->>'posture_plus')::int, 0); end if;

  pv := pvmax;
  -- Initiative : les pattes de lièvre frappent en premier, sinon au hasard
  demarre := case when lievre_t[1] > 0 and lievre_t[2] = 0 then 1 when lievre_t[2] > 0 and lievre_t[1] = 0 then 2 when random() < .5 then 1 else 2 end;
  a := demarre;
  while tour < (c->>'tours_max')::int and pv[1] > 0 and pv[2] > 0 loop
    d := 3 - a;
    -- Début du tour : poison, puis régénération
    if pt[a] > 0 then
      pv[a] := pv[a] - pd[a]; pt[a] := pt[a] - 1; b_pois[d] := b_pois[d] + pd[a];
      if journal then j := j || jsonb_build_object('k', 'poison', 'q', a - 1, 'd', pd[a], 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, zero, zero, zero, zero, zero, zero), 'at', t); end if;
      t := t + (du->>'poison')::int;
      exit when pv[a] <= 0;
    end if;
    if regen[a] > 0 and pv[a] < pvmax[a] then
      soin := least(regen[a], pvmax[a] - pv[a]); pv[a] := pv[a] + soin; b_regen[a] := b_regen[a] + soin;
      if journal then j := j || jsonb_build_object('k', 'regen', 'q', a - 1, 'd', soin, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, zero, zero, zero, zero, zero, zero), 'at', t); end if;
      t := t + (du->>'regen')::int;
    end if;
    if etourdi[a] then
      etourdi[a] := false; etourdi_avant[a] := true;
      if journal then j := j || jsonb_build_object('k', 'etourdi', 'q', a - 1, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, zero, zero, zero, zero, zero, zero), 'at', t); end if;
      t := t + (du->>'etourdi')::int;
    else
      etourdi_avant[a] := false;
      -- Une attaque, plus une attaque bonus (bond des pattes de lièvre) toutes les lievre_t attaques
      for rep in 1..2 loop
        exit when pv[a] <= 0 or pv[d] <= 0;
        bond := rep = 2;
        exit when bond and not (lievre_t[a] > 0 and nb_att[a] % lievre_t[a] = 0);
        nb_att[a] := nb_att[a] + 1;
        prem := oeil_t[a] > 0 and nb_att[a] % oeil_t[a] = 0;
        ecrase := mass_t[a] > 0 and nb_att[a] % mass_t[a] = 0;
        -- Esquive : les ailes évitent une attaque reçue sur ailes_t (toute l'attaque), jamais la prémonition
        recues[d] := recues[d] + 1;
        esquive := ailes_t[d] > 0 and recues[d] % ailes_t[d] = 0 and not prem;
        if esquive then
          b_esq[d] := b_esq[d] + 1;
          if journal then j := j || jsonb_build_object('k', 'esquive', 'q', a - 1, 'x', jsonb_build_object('p', case when bond then '["bond"]'::jsonb else '[]'::jsonb end), 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, zero, zero, zero, zero, zero, zero), 'at', t); end if;
          t := t + (du->>'esquive')::int;
          -- Riposte (ailes niv. 3, combo dragon) : contre-attaque immédiate après une esquive (impossible à esquiver, sans armure)
          if riposte[d] > 0 then
            x := riposte[d]; pv[a] := pv[a] - x; faits[d] := faits[d] + x; b_coups[d] := b_coups[d] + 1;
            b_pouv[d] := jsonb_set(b_pouv[d], '{riposte}', to_jsonb(coalesce((b_pouv[d]->>'riposte')::int, 0) + 1));
            if journal then j := j || jsonb_build_object('k', 'coup', 'q', d - 1, 'd', x, 'x', jsonb_build_object('crit', false, 'p', '["riposte"]'::jsonb, 'v', 0, 'abs', 0), 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, zero, zero, zero, zero, zero, zero), 'at', t); end if;
            t := t + (du->>'coup')::int;
          end if;
          premiere[a] := false;
          continue;
        end if;
        etou := false;
        for h in 1..frappes[a] loop
          exit when pv[d] <= 0 or pv[a] <= 0;
          p := '{}';
          if bond and h = 1 then p := p || 'bond'::text; end if;
          if frappes[a] > 1 then p := p || 'griffes'::text; end if;
          dmg := atq[a];
          if h = 1 and premiere[a] and charge[a] > 0 then dmg := dmg + charge[a]; p := p || 'charge'::text; if charge_et[a] > 0 then etou := true; end if; end if;
          if h = 1 and ecrase then dmg := dmg + mass_p[a]; p := p || 'ecrasement'::text; end if;
          if h = 1 and plus_p[a] > 0 and (nb_att[a] - 1) % ptous = 0 then dmg := dmg + plus_p[a]; end if;
          -- Critique : garanti et plus fort avec la prémonition
          cr := prem or random() * 100 < crit0;
          if prem then p := p || 'premonition'::text; end if;
          if cr then dmg := dmg * case when prem then oeil_m[a] else cmult end; b_crit[a] := b_crit[a] + 1; end if;
          -- Armure (le coup écrasant de la massue l'ignore)
          brut := round(dmg)::int;
          x := greatest(dmin, brut - case when h = 1 and ecrase then 0 else red[d] end);
          b_abs[d] := b_abs[d] + greatest(0, brut - x);
          pv[d] := pv[d] - x; faits[a] := faits[a] + x; b_coups[a] := b_coups[a] + 1; nb_ok[a] := nb_ok[a] + 1;
          -- Vol de vie (crocs, plus le combo prédateur sur les coups préparés)
          soin := 0;
          if vol[a] > 0 then soin := round(x * (vol[a] + case when prem then pred[a] else 0 end) / 100.0)::int; end if;
          soin := greatest(0, least(soin, pvmax[a] - pv[a]));
          if soin > 0 then pv[a] := pv[a] + soin; b_vol[a] := b_vol[a] + soin; p := p || 'vampirisme'::text; end if;
          -- Effets
          if pv[d] > 0 then
            if pois[a] > 0 then pd[d] := greatest(case when pt[d] > 0 then pd[d] else 0 end, pois[a]); pt[d] := pois_t[a]; p := p || 'venin'::text; end if;
            if pince_t[a] > 0 and nb_ok[a] % pince_t[a] = 0 then etou := true; p := p || 'etreinte'::text; end if;
          end if;
          for k in select unnest(p) loop b_pouv[a] := jsonb_set(b_pouv[a], array[k], to_jsonb(coalesce((b_pouv[a]->>k)::int, 0) + 1)); end loop;
          if journal then j := j || jsonb_build_object('k', 'coup', 'q', a - 1, 'd', x, 'x', jsonb_build_object('crit', cr, 'p', to_jsonb(p), 'v', soin, 'abs', greatest(0, brut - x)), 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, zero, zero, zero, zero, zero, zero), 'at', t); end if;
          t := t + (du->>'coup')::int;
          -- Piques : renvoient des dégâts à chaque coup reçu (impossible à esquiver, jamais critique)
          if renvoi[d] > 0 and pv[d] > 0 then
            pv[a] := pv[a] - renvoi[d]; b_renvoi[d] := b_renvoi[d] + renvoi[d];
            b_pouv[d] := jsonb_set(b_pouv[d], '{reflexion}', to_jsonb(coalesce((b_pouv[d]->>'reflexion')::int, 0) + 1));
            if journal then j := j || jsonb_build_object('k', 'renvoi', 'q', d - 1, 'd', renvoi[d], 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, zero, zero, zero, zero, zero, zero), 'at', t); end if;
            t := t + (du->>'renvoi')::int;
          end if;
        end loop;
        premiere[a] := false;
        -- Étourdissement (pince, charge des sabots niv. 3) : jamais deux tours de suite, bloqué par le casque niv. 3
        if etou and pv[d] > 0 and pv[a] > 0 and not etourdi[d] and not etourdi_avant[d] and anti[d] = 0 then
          etourdi[d] := true; b_etou[a] := b_etou[a] + 1;
          b_pouv[a] := jsonb_set(b_pouv[a], '{etourdissement}', to_jsonb(coalesce((b_pouv[a]->>'etourdissement')::int, 0) + 1));
          if journal then j := j || jsonb_build_object('k', 'etourdit', 'q', a - 1, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, zero, zero, zero, zero, zero, zero), 'at', t); end if;
          t := t + (du->>'etourdit')::int;
        end if;
      end loop;
    end if;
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
  return jsonb_build_object(
    'journal', j, 'gagnant', g, 'pvmax', to_jsonb(pvmax), 'pv', to_jsonb(pv), 'tours', tour, 'demarre', demarre - 1, 'duree', t,
    'posture_gagne', to_jsonb(array[plus_p[1] > 0, plus_p[2] > 0]), 'combos', jsonb_build_array(combos[1], combos[2]),
    'bilan', jsonb_build_array(
      jsonb_build_object('degats', faits[1], 'coups', b_coups[1], 'crits', b_crit[1], 'esquives', b_esq[1], 'etourdis', b_etou[1], 'poison', b_pois[1], 'vol', b_vol[1], 'regen', b_regen[1], 'renvoi', b_renvoi[1], 'absorbe', b_abs[1], 'pouvoirs', b_pouv[1]),
      jsonb_build_object('degats', faits[2], 'coups', b_coups[2], 'crits', b_crit[2], 'esquives', b_esq[2], 'etourdis', b_etou[2], 'poison', b_pois[2], 'vol', b_vol[2], 'regen', b_regen[2], 'renvoi', b_renvoi[2], 'absorbe', b_abs[2], 'pouvoirs', b_pouv[2])));
end $$;

-- ======================================================================= 5. Parties en cours de l'ancienne version
-- Les bestioles de la v3 (tête, bras, dos, jambes, queue) n'existent plus : retour au salon, joueurs conservés.
update public.bs_parties set statut = 'salon', duels = '[]'::jsonb, manche = 0, fin_phase = null,
  joueurs = (select coalesce(jsonb_agg(jsonb_build_object('id', x->>'id', 'pseudo', x->>'pseudo', 'bot', coalesce((x->>'bot')::boolean, false)) order by o), '[]'::jsonb)
             from jsonb_array_elements(joueurs) with ordinality t(x, o)),
  version = version + 1, maj_le = now()
where statut in ('greffe', 'combat');
