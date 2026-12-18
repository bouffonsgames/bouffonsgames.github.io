// Bestioles : règles côté interface. Les chiffres ne sont PAS recopiés ici : ils viennent de la configuration
// du serveur (public.bestioles_regles(), même source que les combats). Ce module ne sert qu'à afficher
// (noms, descriptions courtes, caractéristiques, aperçu des greffes) ; le serveur reste seul juge des résultats.
//
// v4, le monstre guerrier : 3 emplacements (arme, armure, pouvoir), 3 cartes par manche (une par emplacement),
// une seule à choisir. Reprendre la même pièce la fait fusionner (niveau 2 puis 3).

export const EMPLACEMENTS = ["arme", "armure", "pouvoir"];
export const NOMS_EMPLACEMENTS = { arme: "Arme", armure: "Armure", pouvoir: "Pouvoir" };
export const ROLES_EMPLACEMENTS = { arme: "ce qui fait mal", armure: "comment tu encaisses", pouvoir: "ton effet spécial" };

export const PIECES = {
  pince:    { noms: ["Pince", "Pince dentelée", "Pince broyeuse"], pouvoir: "Étreinte" },
  griffes:  { noms: ["Griffes", "Griffes acérées", "Griffes de lame"], pouvoir: "Multi-frappe" },
  dard:     { noms: ["Dard", "Dard venimeux", "Dard de scorpion"], pouvoir: "Venin" },
  massue:   { noms: ["Queue massue", "Massue cloutée", "Masse d'armes"], pouvoir: "Coup écrasant" },
  crocs:    { noms: ["Crocs", "Crocs de vampire", "Mâchoire vorace"], pouvoir: "Vampirisme" },
  carapace: { noms: ["Carapace", "Carapace écaillée", "Forteresse"], pouvoir: "Protection" },
  epines:   { noms: ["Piques", "Piques acérées", "Piques de cristal"], pouvoir: "Réflexion" },
  ecailles: { noms: ["Écailles", "Écailles de lézard", "Écailles de dragon"], pouvoir: "Régénération" },
  cornes:   { noms: ["Casque à cornes", "Casque de bélier", "Heaume de démon"], pouvoir: "Robustesse" },
  ailes:    { noms: ["Ailes", "Grandes ailes", "Ailes de tempête"], pouvoir: "Envol" },
  oeil:     { noms: ["Troisième œil", "Œil perçant", "Œil omniscient"], pouvoir: "Prémonition" },
  lievre:   { noms: ["Pattes de lièvre", "Pattes de guépard", "Pattes éclair"], pouvoir: "Bond" },
  sabots:   { noms: ["Sabots", "Sabots ferrés", "Sabots de fer"], pouvoir: "Charge" },
};
export const COMBOS = {
  guepe: "Guêpe", crabe: "Crabe blindé", taureau: "Taureau", predateur: "Prédateur", herisson: "Hérisson", dragon: "Dragon",
};
export const POSTURES = {
  agressif: { nom: "Agressif", bat: "ruse" },
  ruse: { nom: "Rusé", bat: "prudent" },
  prudent: { nom: "Prudent", bat: "agressif" },
};
export const ROMAINS = ["", "I", "II", "III"];

export const nomPiece = (id, niv = 1) => PIECES[id]?.noms[Math.max(1, Math.min(3, niv)) - 1] || id;
const nb = (x) => String(+x).replace(".", ",");
const pl = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

// Valeur d'une pièce à un niveau
export function val(cfg, id, niv, cle) {
  if (!niv || niv < 1) return 0;
  return +(cfg.pieces[id]?.niv[Math.min(3, niv) - 1]?.[cle] ?? 0);
}
export function cval(cfg, combo, v, cle) {
  if (!v || v < 1) return 0;
  return +(cfg.combos[combo]?.v[Math.min(3, v) - 1]?.[cle] ?? 0);
}
export function niveau(morceaux, id) {
  for (const m of Object.values(morceaux || {})) if (m?.id === id) return m.niv || 1;
  return 0;
}
export function versionCombo(cfg, morceaux, combo) {
  const [a, b] = cfg.combos[combo].pieces;
  return Math.min(niveau(morceaux, a), niveau(morceaux, b));
}
export function combos(cfg, morceaux) {
  return Object.keys(cfg.combos).map((k) => ({ k, v: versionCombo(cfg, morceaux, k) })).filter((c) => c.v > 0).sort((a, b) => a.k.localeCompare(b.k));
}

// Mêmes calculs que bs_prive.stats (vérifiés par tests/bestioles.test.mjs)
export function stats(cfg, m) {
  const arme = m?.arme;
  const atq = (arme && val(cfg, arme.id, arme.niv, "atq")) || cfg.base.atq;
  return {
    pv: cfg.base.pv + Object.values(m || {}).reduce((t, p) => t + val(cfg, p.id, p.niv, "pv"), 0),
    atq,
    frappes: Math.max(1, arme ? val(cfg, arme.id, arme.niv, "frappes") : 0),
    def: val(cfg, "carapace", niveau(m, "carapace"), "red") + cval(cfg, "crabe", versionCombo(cfg, m, "crabe"), "red"),
    regen: val(cfg, "ecailles", niveau(m, "ecailles"), "regen"),
    crit: cfg.base.crit,
    combos: combos(cfg, m),
  };
}

// Applique des choix d'emplacements aux propositions (même logique que bs_prive.appliquer)
export function appliquer(morceaux, offres, choix) {
  const res = { ...(morceaux || {}) }, nouveaux = [];
  for (const e of choix || []) {
    const o = (offres?.liste || []).find((x) => x.e === e);
    if (!o) continue;
    const actuel = res[e];
    if (!actuel) { res[e] = { id: o.id, niv: 1 }; nouveaux.push({ e, id: o.id, niv: 1, type: "nouveau" }); }
    else if (actuel.id === o.id && actuel.niv < 3) { res[e] = { id: o.id, niv: actuel.niv + 1 }; nouveaux.push({ e, id: o.id, niv: actuel.niv + 1, type: "fusion" }); }
  }
  return { morceaux: res, nouveaux };
}
// Le choix est-il complet et légal ? (le serveur revérifie)
export function choixValide(offres, choix) {
  const requis = offres?.requis || 0, liste = offres?.liste || [];
  if ((choix || []).length !== requis) return false;
  return choix.every((e) => liste.some((o) => o.e === e)) && new Set(choix).size === choix.length;
}

// Effet d'une pièce en une phrase courte, avec les vrais chiffres
export function description(cfg, id, niv) {
  const v = (k) => val(cfg, id, niv, k);
  const pv = v("pv") && id !== "cornes" ? ` +${v("pv")} PV.` : "";
  switch (id) {
    case "pince": return `Toutes les ${v("tous")} touches, l'adversaire perd son tour.`;
    case "griffes": return `Frappe ${v("frappes")} fois à chaque attaque.`;
    case "dard": return `Empoisonne : −${v("poison")} PV par tour pendant ${pl(v("tours"), "tour")}.`;
    case "massue": return `Toutes les ${cfg.pieces.massue.tous} attaques : +${v("plus")} dégâts qui traversent l'armure.`;
    case "crocs": return `Récupère ${v("vol")} % des dégâts infligés.`;
    case "carapace": return `Chaque coup reçu fait ${v("red")} de moins.${pv}`;
    case "epines": return `Renvoie ${pl(v("renvoi"), "dégât")} à chaque coup reçu.`;
    case "ecailles": return `Récupère ${v("regen")} PV à chacun de tes tours.`;
    case "cornes": return `+${v("pv")} PV de combat.${v("anti_etourdi") ? " Jamais étourdi." : ""}`;
    case "ailes": return `Esquive 1 attaque sur ${v("tous")}.${v("riposte") ? ` Puis riposte : ${v("riposte")} dégâts.` : ""}`;
    case "oeil": return `Toutes les ${v("tous")} attaques : critique ×${nb(v("mult"))} impossible à esquiver.`;
    case "lievre": return `Frappe en premier, rejoue toutes les ${v("tous")} attaques.${pv}`;
    case "sabots": return `Premier coup du duel : +${v("plus")} dégâts${v("etourdit") ? " et étourdit" : ""}.`;
  }
  return "";
}
// Petits repères chiffrés montrés sur la carte (icône + valeur), au plus 3
export function reperes(cfg, id, niv) {
  const v = (k) => val(cfg, id, niv, k);
  const r = [];
  if (v("atq")) r.push({ i: "attaque", t: v("frappes") > 1 ? `${v("atq")} × ${v("frappes")}` : `${v("atq")}`, titre: "Dégâts d'un coup" });
  if (v("poison")) r.push({ i: "poison", t: `${v("poison")} × ${v("tours")}`, titre: "Poison" });
  if (v("vol")) r.push({ i: "soin", t: `${v("vol")} %`, titre: "Vol de vie" });
  if (v("red")) r.push({ i: "defense", t: `−${v("red")}`, titre: "Dégâts en moins par coup" });
  if (v("renvoi")) r.push({ i: "renvoi", t: `${v("renvoi")}`, titre: "Dégâts renvoyés" });
  if (v("regen")) r.push({ i: "regen", t: `+${v("regen")}`, titre: "PV par tour" });
  if (v("pv")) r.push({ i: "pv", t: `+${v("pv")}`, titre: "PV de combat" });
  if (id === "pince") r.push({ i: "etourdi", t: `1 / ${v("tous")}`, titre: "Étourdit une touche sur" });
  if (id === "massue") r.push({ i: "critique", t: `+${v("plus")}`, titre: "Coup écrasant" });
  if (id === "ailes") r.push({ i: "esquive", t: `1 / ${v("tous")}`, titre: "Esquive une attaque sur" });
  if (id === "oeil") r.push({ i: "critique", t: `×${nb(v("mult"))}`, titre: "Critique préparé" });
  if (id === "lievre") r.push({ i: "vitesse", t: `1 / ${v("tous")}`, titre: "Attaque bonus une fois sur" });
  if (id === "sabots") r.push({ i: "vitesse", t: `+${v("plus")}`, titre: "Dégâts de la charge" });
  return r.slice(0, 3);
}
export function descriptionCombo(cfg, k, v) {
  const c = (cle) => cval(cfg, k, v, cle);
  switch (k) {
    case "guepe": return [c("poison") ? `Venin +${c("poison")} par tour.` : "", c("tours") ? `Venin +${pl(c("tours"), "tour")}.` : ""].filter(Boolean).join(" ");
    case "crabe": return [c("tous") ? `La pince étourdit ${c("tous")} touche plus tôt.` : "", c("red") ? `Encore −${c("red")} par coup reçu.` : ""].filter(Boolean).join(" ");
    case "taureau": return `Charge : +${c("plus")} dégâts.`;
    case "predateur": return `Les prémonitions volent +${c("vol")} % de PV.`;
    case "herisson": return `Les piques renvoient +${c("renvoi")}.`;
    case "dragon": return `Après une esquive, riposte de ${c("riposte")} dégâts.`;
  }
  return "";
}
export const piecesCombo = (cfg, k) => cfg.combos[k].pieces;

// Combos qu'une greffe ferait apparaître ou monter de version
export function combosGagnes(cfg, avant, apres) {
  const a = Object.fromEntries(combos(cfg, avant).map((c) => [c.k, c.v]));
  return combos(cfg, apres).filter((c) => c.v > (a[c.k] || 0));
}
// PV de partie perdus en cas de défaite (même formule que bs_prive.perte)
export function perte(cfg, manche, vivants = 2) {
  const p = cfg.perte;
  const m = Math.max(1, manche);
  return p.base + Math.floor((m - 1) / p.pas) + (p.par_vivants > 0 ? Math.min((m - 1) * (p.rampe ?? 1), Math.floor(Math.max(vivants - p.vivants_min, 0) / p.par_vivants)) : 0);
}
