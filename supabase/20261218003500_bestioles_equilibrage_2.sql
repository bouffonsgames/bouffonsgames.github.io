-- =====================================================================================
-- Bestioles : équilibrage n° 2 (après 2 000 parties simulées, voir jeux/bestioles/EQUILIBRAGE.md)
-- Remplace seulement la configuration et le calcul des duels ; tout le reste de 20261217170000 est inchangé.
--  Valeurs finales après 6 séries de 2 000 parties : voir l'historique dans EQUILIBRAGE.md.
--  Nouveautés du moteur : « force » (attaque permanente d'une pièce), « tous » pour la régénération,
--  « atq » (malus d'attaque des ventouses), « soin_touche » (soin quand on reçoit un coup, inutilisé pour l'instant),
--  prémonition impossible à esquiver, posture gagnante = +1 dégât une attaque sur deux (posture_plus / posture_tous).
-- =====================================================================================

create or replace function bs_prive.config() returns jsonb language sql immutable as $$
select $j${
  "version": 3,
  "base": {"pv": 40, "atq": 4, "def": 0, "vit": 5, "esq": 0, "crit": 5, "crit_mult": 1.5},
  "plafonds": {"esq": 55, "crit": 35, "etourdi": 25, "sabots": 4, "regen": 6, "degats_min": 1},
  "esq_par_vitesse": 2,
  "posture_bonus": 0,
  "posture_plus": 1,
  "posture_tous": 2,
  "tours_max": 40,
  "pv_partie": 15,
  "greffe_secondes": 45,
  "greffe_secondes_robots": 2,
  "manches_max": 30,
  "perte": {"base": 2, "pas": 2, "par_vivants": 1, "vivants_min": 2, "rampe": 2},
  "emplacements": ["tete", "bras", "dos", "pattes", "queue"],
  "pieces": {
    "cornes": {"e": "tete", "niv": [{"plus": 5}, {"plus": 7}, {"plus": 10}]},
    "oeil": {"e": "tete", "tous": 2, "niv": [{"bonus": 25, "mult": 2}, {"bonus": 40, "mult": 2.25}, {"bonus": 55, "mult": 2, "tous": 1}]},
    "crocs": {"e": "tete", "niv": [{"vol": 15}, {"vol": 20}, {"vol": 25, "bonus_bas": 2}]},
    "pince": {"e": "bras", "niv": [{"vit": 2, "tours": 1}, {"vit": 2, "tours": 2, "force": 1}, {"vit": 3, "tours": 2, "force": 1}]},
    "griffes": {"e": "bras", "niv": [{"pct": 60}, {"pct": 65}, {"pct": 70}]},
    "tentacule": {"e": "bras", "niv": [{"chance": 15}, {"chance": 20}, {"chance": 25}]},
    "carapace": {"e": "dos", "niv": [{"pv": 6}, {"red": 1, "pv": 4}, {"red": 2}]},
    "ailes": {"e": "dos", "niv": [{"esq": 18}, {"esq": 26}, {"esq": 34}]},
    "epines": {"e": "dos", "niv": [{"renvoi": 1}, {"renvoi": 1, "pv": 4}, {"renvoi": 2}]},
    "lievre": {"e": "pattes", "niv": [{"vit": 1, "esq": 4}, {"vit": 2, "esq": 10, "pv": 4}, {"vit": 3, "esq": 16, "pv": 6}]},
    "ventouses": {"e": "pattes", "niv": [{"esq": 16, "tours": 1}, {"esq": 24, "atq": 1, "tours": 1}, {"esq": 30, "atq": 1, "tours": 2}]},
    "sabots": {"e": "pattes", "niv": [{"tous": 2, "red": 1}, {"tous": 2, "red": 1, "force": 1}, {"tous": 1, "red": 1, "force": 1}]},
    "dard": {"e": "queue", "niv": [{"degats": 1, "tours": 2}, {"degats": 2, "tours": 2}, {"degats": 2, "tours": 3}]},
    "massue": {"e": "queue", "tous": 3, "niv": [{"plus": 3}, {"plus": 6}, {"plus": 9}]},
    "lezard": {"e": "queue", "niv": [{"regen": 1, "tous": 2}, {"regen": 1, "pv": 6}, {"regen": 2, "pv": 4}]}
  },
  "combos": {
    "guepe": {"pieces": ["ailes", "dard"], "v": [{"mult": 1.5}, {"mult": 1.75}, {"mult": 2}]},
    "crabe": {"pieces": ["carapace", "pince"], "v": [{"vit": 1}, {"vit": 2}, {"red": 1, "vit": 2}]},
    "predateur": {"pieces": ["crocs", "griffes"], "v": [{"pct": 10}, {"pct": 20}, {"pct": 25, "vol": 5}]},
    "taureau": {"pieces": ["cornes", "sabots"], "v": [{"plus": 3}, {"plus": 5}, {"plus": 7, "ignore": 2}]},
    "pieuvre": {"pieces": ["tentacule", "ventouses"], "v": [{"chance": 5}, {"chance": 5, "atq": 1}, {"chance": 5, "atq": 1, "vit": 1}]},
    "tortue": {"pieces": ["carapace", "lezard"], "v": [{"pv": 4}, {"pv": 6}, {"pv": 8}]}
  },
  "sauvage": {"niv2_des": 3, "niv3_des": 6, "strategie": "mixte"},
  "durees_ms": {"coup": 560, "esquive": 480, "poison": 380, "regen": 340, "etourdi": 520, "renvoi": 320, "etourdit": 260, "intro": 3200, "outro": 3000, "combat_max": 24000}
}$j$::jsonb
$$;

create or replace function bs_prive.st(pd int[], pt int[], et boolean[], vm int[], vt int[], em int[], et2 int[], dr int[], am int[]) returns jsonb language sql immutable as $$
  select jsonb_build_array(
    jsonb_build_array(pd[1], pt[1], case when et[1] then 1 else 0 end, case when vt[1] > 0 then vm[1] else 0 end, vt[1], case when et2[1] > 0 then em[1] else 0 end, et2[1], dr[1], case when et2[1] > 0 then am[1] else 0 end),
    jsonb_build_array(pd[2], pt[2], case when et[2] then 1 else 0 end, case when vt[2] > 0 then vm[2] else 0 end, vt[2], case when et2[2] > 0 then em[2] else 0 end, et2[2], dr[2], case when et2[2] > 0 then am[2] else 0 end))
$$;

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
  pince_v int[] := array[0,0]; pince_t int[] := array[0,0]; vent_e int[] := array[0,0]; vent_t int[] := array[0,0]; vent_a int[] := array[0,0]; am int[] := array[0,0]; soin_t int[] := array[0,0]; plus_p int[] := array[0,0]; regen_t int[] := array[1,1]; nb_tours int[] := array[0,0];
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
    n := bs_prive.niv(m[s], 'ventouses'); vent_e[s] := bs_prive.val(c, 'ventouses', n, 'esq'); vent_t[s] := bs_prive.val(c, 'ventouses', n, 'tours'); vent_a[s] := bs_prive.val(c, 'ventouses', n, 'atq');
    n := bs_prive.niv(m[s], 'sabots'); sab_n[s] := bs_prive.val(c, 'sabots', n, 'tous'); sab_r[s] := bs_prive.val(c, 'sabots', n, 'red');
    n := bs_prive.niv(m[s], 'dard'); dard_d[s] := bs_prive.val(c, 'dard', n, 'degats'); dard_t[s] := bs_prive.val(c, 'dard', n, 'tours');
    mass[s] := bs_prive.val(c, 'massue', bs_prive.niv(m[s], 'massue'), 'plus');
    regen[s] := bs_prive.val(c, 'lezard', bs_prive.niv(m[s], 'lezard'), 'regen');
    soin_t[s] := bs_prive.val(c, 'lezard', bs_prive.niv(m[s], 'lezard'), 'soin_touche');
    regen_t[s] := greatest(1, coalesce(nullif(bs_prive.val(c, 'lezard', bs_prive.niv(m[s], 'lezard'), 'tous'), 0), 1))::int;
    -- attaque permanente apportée par certaines pièces (clé « force »)
    atq[s] := atq[s] + coalesce((select sum(bs_prive.val(c, v->>'id', (v->>'niv')::int, 'force')) from jsonb_each(m[s]) e(k, v)), 0);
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
        when 'pieuvre' then tent[s] := tent[s] + bs_prive.cval(c, k, vers, 'chance'); pieuvre_vit[s] := bs_prive.cval(c, k, vers, 'vit'); vent_a[s] := vent_a[s] + bs_prive.cval(c, k, vers, 'atq');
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

  -- Postures : le gagnant de la confrontation gagne +posture_plus dégât (une attaque sur posture_tous) et ×(1 + posture_bonus)
  if (p0, p1) in (('agressif', 'ruse'), ('ruse', 'prudent'), ('prudent', 'agressif')) then bonus[1] := 1 + coalesce((c->>'posture_bonus')::numeric, 0); plus_p[1] := coalesce((c->>'posture_plus')::int, 0); end if;
  if (p1, p0) in (('agressif', 'ruse'), ('ruse', 'prudent'), ('prudent', 'agressif')) then bonus[2] := 1 + coalesce((c->>'posture_bonus')::numeric, 0); plus_p[2] := coalesce((c->>'posture_plus')::int, 0); end if;

  pv := pvmax;
  demarre := case when vit[1] > vit[2] then 1 when vit[1] < vit[2] then 2 when random() < .5 then 1 else 2 end;
  a := demarre;
  while tour < (c->>'tours_max')::int and pv[1] > 0 and pv[2] > 0 loop
    d := 3 - a;
    -- Début du tour : poison, puis régénération
    if pt[a] > 0 then
      pv[a] := pv[a] - pd[a]; pt[a] := pt[a] - 1; b_pois[d] := b_pois[d] + pd[a];
      if journal then j := j || jsonb_build_object('k', 'poison', 'q', a - 1, 'd', pd[a], 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred, am), 'at', t); end if;
      t := t + (du->>'poison')::int;
      exit when pv[a] <= 0;
    end if;
    nb_tours[a] := nb_tours[a] + 1;
    if regen[a] > 0 and pv[a] < pvmax[a] and nb_tours[a] % regen_t[a] = 0 then
      soin := least(regen[a], pvmax[a] - pv[a]); pv[a] := pv[a] + soin; b_regen[a] := b_regen[a] + soin;
      if journal then j := j || jsonb_build_object('k', 'regen', 'q', a - 1, 'd', soin, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred, am), 'at', t); end if;
      t := t + (du->>'regen')::int;
    end if;
    if etourdi[a] then
      -- Tour perdu
      etourdi[a] := false; etourdi_avant[a] := true;
      if journal then j := j || jsonb_build_object('k', 'etourdi', 'q', a - 1, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred, am), 'at', t); end if;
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
        if oeil_pret[a] then e := 0; end if;   -- attaque préparée par la prémonition : impossible à esquiver
        if random() * 100 < e then
          b_esq[d] := b_esq[d] + 1;
          if journal then j := j || jsonb_build_object('k', 'esquive', 'q', a - 1, 'x', jsonb_build_object('e', round(e)), 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred, am), 'at', t); end if;
          t := t + (du->>'esquive')::int;
          if h = 1 then premiere[a] := false; end if;
          continue;
        end if;
        -- 2. Dégâts de base (griffes : pourcentage par frappe)
        dmg := greatest(1, atq[a] - case when et[a] > 0 then am[a] else 0 end) * case when griffes[a] > 0 then griffes[a] / 100 else 1 end;
        if griffes[a] > 0 then p := p || 'griffes'::text; end if;
        -- 3. Bonus de pièces et de combos (première frappe uniquement)
        if h = 1 and premiere[a] then
          if cornes[a] > 0 then dmg := dmg + cornes[a]; p := p || 'charge'::text; end if;
          if taureau[a] > 0 then dmg := dmg + taureau[a]; p := p || 'taureau'::text; end if;
        end if;
        if h = 1 and mass[a] > 0 and nb_att[a] % mass_n = 0 then dmg := dmg + mass[a]; p := p || 'impact'::text; end if;
        -- posture gagnante : +1 dégât, une attaque sur posture_tous (la 1re, la 3e, …)
        if plus_p[a] > 0 and (nb_att[a] - 1) % coalesce((c->>'posture_tous')::int, 1) = 0 then dmg := dmg + plus_p[a] * case when griffes[a] > 0 then griffes[a] / 100 else 1 end; end if;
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
          if vent_e[a] > 0 then em[d] := vent_e[a]; am[d] := vent_a[a]; et[d] := vent_t[a] + 1; p := p || 'adherence'::text; end if;
          if sab_n[a] > 0 and nb_ok[a] % sab_n[a] = 0 and dred[d] < pl_sab then dred[d] := least(pl_sab, dred[d] + sab_r[a]); p := p || 'ecrasement'::text; end if;
        end if;
        for k in select unnest(p) loop b_pouv[a] := jsonb_set(b_pouv[a], array[k], to_jsonb(coalesce((b_pouv[a]->>k)::int, 0) + 1)); end loop;
        if journal then j := j || jsonb_build_object('k', 'coup', 'q', a - 1, 'd', x, 'x', jsonb_build_object('crit', cr, 'p', to_jsonb(p), 'v', soin, 'abs', greatest(0, brut::int - x)), 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred, am), 'at', t); end if;
        t := t + (du->>'coup')::int;
        if h = 1 then premiere[a] := false; end if;
        if soin_t[d] > 0 and pv[d] > 0 and pv[d] < pvmax[d] then
          soin := least(soin_t[d], pvmax[d] - pv[d]); pv[d] := pv[d] + soin; b_regen[d] := b_regen[d] + soin;
          if journal then j := j || jsonb_build_object('k', 'regen', 'q', d - 1, 'd', soin, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred, am), 'at', t); end if;
          t := t + (du->>'regen')::int;
        end if;
        -- Réflexion des piques : non esquivable, jamais critique, pas de chaîne
        if renvoi[d] > 0 and pv[d] > 0 then
          pv[a] := pv[a] - renvoi[d]; b_renvoi[d] := b_renvoi[d] + renvoi[d];
          b_pouv[d] := jsonb_set(b_pouv[d], '{reflexion}', to_jsonb(coalesce((b_pouv[d]->>'reflexion')::int, 0) + 1));
          if journal then j := j || jsonb_build_object('k', 'renvoi', 'q', d - 1, 'd', renvoi[d], 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred, am), 'at', t); end if;
          t := t + (du->>'renvoi')::int;
        end if;
      end loop;
      -- Prémonition : consommée par cette attaque, préparée toutes les oeil_t attaques
      oeil_pret[a] := oeil[a] > 0 and nb_att[a] % oeil_t[a] = 0;
      -- Étourdissement : une chance par tour offensif réussi, jamais deux tours de suite, plafond
      if touche and tent[a] > 0 and pv[d] > 0 and pv[a] > 0 and not etourdi[d] and not etourdi_avant[d] then
        if random() * 100 < least(tent[a], pl_etou) then
          etourdi[d] := true; b_etou[a] := b_etou[a] + 1;
          if pieuvre_vit[a] > 0 then vm[d] := greatest(case when vt[d] > 0 then vm[d] else 0 end, pieuvre_vit[a]); vt[d] := greatest(vt[d], 2); end if;
          b_pouv[a] := jsonb_set(b_pouv[a], '{etourdissement}', to_jsonb(coalesce((b_pouv[a]->>'etourdissement')::int, 0) + 1));
          if journal then j := j || jsonb_build_object('k', 'etourdit', 'q', a - 1, 'pv', to_jsonb(pv), 'st', bs_prive.st(pd, pt, etourdi, vm, vt, em, et, dred, am), 'at', t); end if;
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
  gagne_posture := to_jsonb(array[bonus[1] > 1 or plus_p[1] > 0, bonus[2] > 1 or plus_p[2] > 0]);
  return jsonb_build_object(
    'journal', j, 'gagnant', g, 'pvmax', to_jsonb(pvmax), 'pv', to_jsonb(pv), 'tours', tour, 'demarre', demarre - 1, 'duree', t,
    'posture_gagne', gagne_posture, 'combos', jsonb_build_array(combos[1], combos[2]),
    'bilan', jsonb_build_array(
      jsonb_build_object('degats', faits[1], 'coups', b_coups[1], 'crits', b_crit[1], 'esquives', b_esq[1], 'etourdis', b_etou[1], 'poison', b_pois[1], 'vol', b_vol[1], 'regen', b_regen[1], 'renvoi', b_renvoi[1], 'absorbe', b_abs[1], 'pouvoirs', b_pouv[1]),
      jsonb_build_object('degats', faits[2], 'coups', b_coups[2], 'crits', b_crit[2], 'esquives', b_esq[2], 'etourdis', b_etou[2], 'poison', b_pois[2], 'vol', b_vol[2], 'regen', b_regen[2], 'renvoi', b_renvoi[2], 'absorbe', b_abs[2], 'pouvoirs', b_pouv[2])));
end $$;

-- Caractéristiques affichées : l'attaque compte maintenant la « force » de certaines pièces
create or replace function bs_prive.stats(m jsonb) returns jsonb language plpgsql immutable as $$
declare c jsonb := bs_prive.config(); pv int; vit int; esq numeric; def int; regen int; atq int;
begin
  pv := (c->'base'->>'pv')::int + bs_prive.cval(c, 'tortue', bs_prive.version_combo(c, m, 'tortue'), 'pv')::int
    + coalesce((select sum(bs_prive.val(c, v->>'id', (v->>'niv')::int, 'pv'))::int from jsonb_each(coalesce(m, '{}'::jsonb)) e(k, v)), 0);
  atq := (c->'base'->>'atq')::int + coalesce((select sum(bs_prive.val(c, v->>'id', (v->>'niv')::int, 'force'))::int from jsonb_each(coalesce(m, '{}'::jsonb)) e(k, v)), 0);
  vit := (c->'base'->>'vit')::int + bs_prive.val(c, 'lievre', bs_prive.niv(m, 'lievre'), 'vit')::int;
  esq := least((c->'plafonds'->>'esq')::numeric, (c->'base'->>'esq')::numeric + bs_prive.val(c, 'ailes', bs_prive.niv(m, 'ailes'), 'esq') + bs_prive.val(c, 'lievre', bs_prive.niv(m, 'lievre'), 'esq'));
  def := bs_prive.val(c, 'carapace', bs_prive.niv(m, 'carapace'), 'red')::int + bs_prive.cval(c, 'crabe', bs_prive.version_combo(c, m, 'crabe'), 'red')::int;
  regen := least((c->'plafonds'->>'regen')::int, bs_prive.val(c, 'lezard', bs_prive.niv(m, 'lezard'), 'regen')::int + bs_prive.cval(c, 'tortue', bs_prive.version_combo(c, m, 'tortue'), 'regen')::int);
  return jsonb_build_object('pv', pv, 'atq', atq, 'def', def, 'vit', vit, 'esq', esq, 'crit', (c->'base'->>'crit')::int,
    'regen', regen, 'combos', bs_prive.combos(m));
end $$;
