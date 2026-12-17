// Bestioles : règles côté interface. Les chiffres ne sont PAS recopiés ici : ils viennent de la configuration
// du serveur (public.bestioles_regles(), même source que les combats). Ce module ne sert qu'à afficher
// (noms, descriptions, caractéristiques, aperçu des greffes) ; le serveur reste seul juge des résultats.

export const EMPLACEMENTS = ["tete", "bras", "dos", "pattes", "queue"];
export const NOMS_EMPLACEMENTS = { tete: "Tête", bras: "Bras", dos: "Dos", pattes: "Jambes", queue: "Queue" };

export const PIECES = {
  cornes:    { noms: ["Cornes", "Grandes cornes", "Cornes de démon"], pouvoir: "Charge" },
  oeil:      { noms: ["Troisième œil", "Œil perçant", "Œil omniscient"], pouvoir: "Prémonition" },
  crocs:     { noms: ["Crocs", "Crocs de vampire", "Mâchoire vorace"], pouvoir: "Vampirisme" },
  pince:     { noms: ["Pinces", "Pinces dentelées", "Pinces broyeuses"], pouvoir: "Étreinte" },
  griffes:   { noms: ["Griffes", "Griffes acérées", "Griffes de lame"], pouvoir: "Double frappe" },
  tentacule: { noms: ["Tentacules", "Tentacules à ventouses", "Kraken"], pouvoir: "Étourdissement" },
  carapace:  { noms: ["Carapace", "Carapace écaillée", "Forteresse"], pouvoir: "Protection" },
  ailes:     { noms: ["Ailes", "Grandes ailes", "Ailes de tempête"], pouvoir: "Vol" },
  epines:    { noms: ["Piques", "Piques acérées", "Piques de cristal"], pouvoir: "Réflexion" },
  lievre:    { noms: ["Pattes de lièvre", "Pattes de guépard", "Pattes éclair"], pouvoir: "Vitesse" },
  ventouses: { noms: ["Ventouses", "Ventouses doubles", "Ventouses titan"], pouvoir: "Adhérence" },
  sabots:    { noms: ["Sabots", "Sabots ferrés", "Sabots de fer"], pouvoir: "Écrasement" },
  dard:      { noms: ["Dard", "Dard venimeux", "Dard de scorpion"], pouvoir: "Venin" },
  massue:    { noms: ["Queue massue", "Massue cloutée", "Masse d'armes"], pouvoir: "Impact" },
  lezard:    { noms: ["Queue de lézard", "Queue de salamandre", "Queue de phénix"], pouvoir: "Régénération" },
};
export const COMBOS = {
  guepe: "Guêpe", crabe: "Crabe blindé", predateur: "Prédateur", taureau: "Taureau", pieuvre: "Pieuvre", tortue: "Tortue",
};
export const POSTURES = {
  agressif: { nom: "Agressif", bat: "ruse" },
  ruse: { nom: "Rusé", bat: "prudent" },
  prudent: { nom: "Prudent", bat: "agressif" },
};
export const ROMAINS = ["", "I", "II", "III"];

export const nomPiece = (id, niv = 1) => PIECES[id]?.noms[Math.max(1, Math.min(3, niv)) - 1] || id;
const pct = (v) => `${String(+v).replace(".", ",")} %`;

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
  const b = cfg.base, pl = cfg.plafonds;
  const vt = versionCombo(cfg, m, "tortue"), vc = versionCombo(cfg, m, "crabe");
  return {
    pv: b.pv + cval(cfg, "tortue", vt, "pv") + Object.values(m || {}).reduce((t, p) => t + val(cfg, p.id, p.niv, "pv"), 0),
    atq: b.atq + Object.values(m || {}).reduce((t, p) => t + val(cfg, p.id, p.niv, "force"), 0),
    def: val(cfg, "carapace", niveau(m, "carapace"), "red") + cval(cfg, "crabe", vc, "red"),
    vit: b.vit + val(cfg, "lievre", niveau(m, "lievre"), "vit"),
    esq: Math.min(pl.esq, b.esq + val(cfg, "ailes", niveau(m, "ailes"), "esq") + val(cfg, "lievre", niveau(m, "lievre"), "esq")),
    crit: b.crit,
    regen: Math.min(pl.regen, val(cfg, "lezard", niveau(m, "lezard"), "regen") + cval(cfg, "tortue", vt, "regen")),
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
  if (!choix.every((e) => liste.some((o) => o.e === e))) return false;
  if (liste.length >= 2 && requis === 2 && choix[0] === choix[1]) return false;
  return true;
}

// Description d'une pièce à un niveau, avec les vrais chiffres
export function description(cfg, id, niv) {
  const v = (k) => val(cfg, id, niv, k);
  const tours = (n) => `${n} tour${n > 1 ? "s" : ""}`;
  const pv = v("pv") ? ` +${v("pv")} PV de combat.` : "";
  const force = v("force") ? ` +${v("force")} attaque.` : "";
  return (texte() + pv + force).trim();
  function texte() {
  const tous = v("tous") || cfg.pieces[id]?.tous;
  const rythme = (n, mot) => (n > 1 ? `Toutes les ${n} ${mot}s` : `À chaque ${mot}`);
  const mult = (x) => "×" + String(x).replace(".", ",");
  switch (id) {
    case "cornes": return `Premier coup du duel : +${v("plus")} dégâts.`;
    case "oeil": return `${tous > 1 ? `Toutes les ${tous} attaques, la suivante` : "Chaque attaque"} : impossible à esquiver, +${v("bonus")} points de chance de critique (${cfg.plafonds.crit} % max), et un critique fait ${mult(v("mult") || cfg.base.crit_mult)}.`;
    case "crocs": return `Soigne ${pct(v("vol"))} des dégâts infligés.` + (v("bonus_bas") ? ` +${v("bonus_bas")} PV en plus quand l'adversaire est sous la moitié de ses PV (une fois par tour).` : "");
    case "pince": return `Chaque coup réussi retire ${v("vit")} de vitesse à l'adversaire pendant ${tours(v("tours"))}.`;
    case "griffes": return `Frappe 2 fois par attaque, chaque coup à ${v("pct")} % de l'attaque.`;
    case "tentacule": return `${pct(v("chance"))} de chance d'étourdir après une attaque réussie : l'adversaire perd son prochain tour.`;
    case "carapace": return v("red") ? `Chaque coup reçu fait ${v("red")} dégât${v("red") > 1 ? "s" : ""} de moins (au moins 1).` : "";
    case "ailes": return `+${v("esq")} points d'esquive.`;
    case "epines": return `Renvoie ${v("renvoi")} dégâts à chaque coup reçu (impossible à esquiver).`;
    case "lievre": return `+${v("vit")} vitesse et +${v("esq")} points d'esquive. Plus rapide : tu frappes en premier et tu esquives mieux.`;
    case "ventouses": return `Chaque coup réussi retire ${v("esq")} points d'esquive${v("atq") ? ` et ${v("atq")} d'attaque` : ""} à l'adversaire pendant ${tours(v("tours"))}.`;
    case "sabots": return `${v("tous") > 1 ? `Tous les ${v("tous")} coups réussis` : "À chaque coup réussi"}, l'adversaire perd ${v("red")} de défense jusqu'à la fin du duel (${cfg.plafonds.sabots} max).`;
    case "dard": return `Empoisonne : ${v("degats")} dégâts au début de chacun de ses tours pendant ${tours(v("tours"))}.`;
    case "massue": return `Toutes les ${tous} attaques, le premier coup fait +${v("plus")} dégâts.`;
    case "lezard": return `Régénère ${v("regen")} PV au début ${v("tous") > 1 ? `d'un tour sur ${v("tous")}` : "de chacun de tes tours"}.` + (v("soin_touche") ? ` +${v("soin_touche")} PV à chaque coup reçu.` : "");
  }
  return "";
  }
}
export function descriptionCombo(cfg, k, v) {
  const c = (cle) => cval(cfg, k, v, cle);
  switch (k) {
    case "guepe": return `Premier coup du duel ×${String(c("mult")).replace(".", ",")}.`;
    case "crabe": return [c("red") ? `+${c("red")} de protection.` : "", c("vit") ? `Les pinces retirent ${c("vit")} vitesse de plus.` : ""].filter(Boolean).join(" ");
    case "predateur": return `+${c("pct")} % de dégâts contre un adversaire sous la moitié de ses PV.` + (c("vol") ? ` +${c("vol")} points de vampirisme dans ce cas.` : "");
    case "taureau": return `Premier coup du duel : +${c("plus")} dégâts.` + (c("ignore") ? ` Ce coup ignore ${c("ignore")} de défense.` : "");
    case "pieuvre": return `+${c("chance")} points de chance d'étourdir.` + (c("atq") ? ` Les ventouses retirent ${c("atq")} attaque de plus.` : "") + (c("vit") ? ` L'étourdi perd aussi ${c("vit")} vitesse.` : "");
    case "tortue": return `+${c("pv")} PV de combat.` + (c("regen") ? ` +${c("regen")} régénération par tour.` : "");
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
