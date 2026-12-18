// Bestioles · assembleur des bestioles (SVG pur, aucune image externe).
// Les dessins sont rangés par famille dans ./art/ :
//   materiaux.js  palette des 8 couleurs guides, dégradés (matières) et outils de dessin
//   corps.js      corps commun, visage et 8 expressions, bras et jambes de base, points d'ancrage
//   pieces-*.js   les pièces × 3 niveaux, dessinées par zone du corps (tête, bras, dos, jambes, queue) ;
//                 pieces-armure.js : écailles et casque à cornes (v4)
//   icones.js     icônes de statistiques, statuts, postures, emplacements, combos, états
//   arenes.js     les 4 arènes
//   effets.js     les effets de combat
//
// Règles : le corps prend la couleur du joueur, jamais les pièces (elles gardent leur matière propre).
// Chaque pièce renvoie ses morceaux par couche ; l'ordre des couches est fixe (voir COUCHES dans corps.js).
import { nouvelId, nuance, defs, TEINTES, NOMS_TEINTES, TEINTE_SAUVAGE, teinte } from "./art/materiaux.js?v=v4-1";
import { DECALAGE_HAUT, corps, brasBase, jambesBase, visage, EXPRESSIONS } from "./art/corps.js?v=v4-1";
import { cornes, oeil, crocs } from "./art/pieces-tete.js?v=v4-1";
import { pince, griffes, tentacule } from "./art/pieces-bras.js?v=v4-1";
import { carapace, ailes, epines } from "./art/pieces-dos.js?v=v4-1";
import { lievre, ventouses, sabots } from "./art/pieces-jambes.js?v=v4-1";
import { dard, massue, lezard } from "./art/pieces-queue.js?v=v4-1";
import { ecailles, casque } from "./art/pieces-armure.js?v=v4-1";

export { nuance, TEINTES, NOMS_TEINTES, TEINTE_SAUVAGE, teinte, EXPRESSIONS };
export { ARENES, areneDe, decor } from "./art/arenes.js?v=v4-1";
export { EFFETS } from "./art/effets.js?v=v4-1";
export { ico, ICONES, COULEURS_COMBOS } from "./art/icones.js?v=v4-1";

// Pièces du jeu (v4) : emplacement de jeu (arme, armure, pouvoir) et zone du corps où elles se dessinent.
// Deux pièces d'emplacements différents n'occupent jamais la même zone qui remplace un membre (bras, jambes).
const P = { pince, griffes, dard, massue, crocs, carapace, epines, ecailles, cornes: casque, ailes, oeil, lievre, sabots };
export const EMPLACEMENT = {
  pince: "arme", griffes: "arme", dard: "arme", massue: "arme", crocs: "arme",
  carapace: "armure", epines: "armure", ecailles: "armure", cornes: "armure",
  ailes: "pouvoir", oeil: "pouvoir", lievre: "pouvoir", sabots: "pouvoir",
};
export const ZONE = {
  pince: "bras", griffes: "bras", dard: "queue", massue: "queue", crocs: "tete",
  carapace: "dos", epines: "dos", ecailles: "corps", cornes: "tete",
  ailes: "dos", oeil: "tete", lievre: "pattes", sabots: "pattes",
};
// Anciennes pièces encore dessinables (galerie, anciennes captures) mais plus proposées en jeu
export const ANCIENNES = { tentacule, ventouses, lezard, cornesSeules: cornes };
// Couleur de niveau (bordures, badges) : 1 gris, 2 bleu, 3 or
export const COULEURS_NIVEAUX = ["", "#9AA3B5", "#4FB8FF", "#FFD24A"];

// ------------------------------------------------------------------ Bestiole complète
// morceaux : { arme: {id, niv}, armure: {id, niv}, pouvoir: {id, niv} }
// options : { taille, humeur, anime, sansOmbre, surbrillance: [emplacements], titre, vue }
export function bestiole(morceaux = {}, couleur = TEINTES[0], options = {}) {
  const id = nouvelId("bs");
  const u = (nom) => `url(#${id}-${nom})`;
  u.id = id;
  const { taille = 160, humeur = "neutre", anime = true, sansOmbre = false, surbrillance = [], titre = "", vue = "0 0 240 210" } = options;
  const C = { jambesLoin: "", jambes: "", arriere: "", loin: "", devant: "", tete: "" };
  const zones = new Set();
  // ordre de dessin : armure (dos, corps), puis pouvoir, puis arme (les armes passent devant)
  for (const e of ["armure", "pouvoir", "arme"]) {
    const m = morceaux?.[e];
    if (!m || !P[m.id]) continue;
    const z = ZONE[m.id]; zones.add(z);
    const r = P[m.id](Math.max(1, Math.min(3, m.niv || 1)), u, couleur);
    const marque = ` class="bs-p bs-p-${m.id}${surbrillance.includes(e) ? " bs-greffe-neuve" : ""}" data-e="${e}"`;
    const g = (x) => `<g${marque}>${x}</g>`;
    if (r.arriere) C.arriere += g(r.arriere);
    if (r.loin) C[z === "pattes" ? "jambesLoin" : "loin"] += g(r.loin);
    if (r.devant) C[z === "pattes" ? "jambes" : "devant"] += g(r.devant);
    if (r.tete) C.tete += g(r.tete);
  }
  if (!zones.has("pattes")) { const b = jambesBase(u); C.jambesLoin += b.jambesLoin; C.jambes += b.jambes; }
  if (!zones.has("bras")) { const b = brasBase(u); C.loin += b.loin; C.devant += b.devant; }
  const ombre = sansOmbre ? "" : `<ellipse cx="118" cy="199" rx="66" ry="9" fill="${u("ombre-sol")}" class="bs-a-ombre"/>`;
  const [, , vw, vh] = vue.split(" ").map(Number);
  return `<svg class="bs-svg${anime ? " bs-anime" : ""}" viewBox="${vue}" width="${taille}" height="${Math.round(taille * vh / vw)}" ${titre ? `role="img" aria-label="${titre}"` : 'aria-hidden="true"'} data-humeur="${humeur}">` +
    defs(id, couleur) + ombre + C.jambesLoin + C.jambes +
    `<g class="bs-a-corps"><g transform="translate(0 ${DECALAGE_HAUT})">` + C.arriere + C.loin + corps(u, couleur) + C.devant +
    `<g class="bs-visage">${visage(humeur, u, couleur)}</g>` + C.tete + `</g></g></svg>`;
}

// Change l'expression d'une bestiole déjà affichée (sans la redessiner)
export function humeur(svg, h) {
  if (!svg) return;
  if (!EXPRESSIONS.includes(h)) h = "neutre";
  svg.dataset.humeur = h;
  svg.querySelectorAll(".bs-h").forEach((g) => { g.style.display = g.classList.contains("bs-h-" + h) ? "" : "none"; });
}

// Vignette d'une pièce (cartes de greffe) : la pièce sur une silhouette neutre, cadrée sur sa zone
const VUES = { tete: "40 -10 200 160", bras: "20 40 220 165", dos: "-10 -5 210 160", corps: "10 20 200 160", pattes: "30 70 200 150", queue: "-20 30 200 150" };
export function piece(id, niv, options = {}) {
  const e = EMPLACEMENT[id];
  return bestiole({ [e]: { id, niv } }, options.couleur || "#6E6680", { taille: options.taille || 120, anime: options.anime ?? false, sansOmbre: true, humeur: "neutre", vue: options.cadre === false ? undefined : VUES[ZONE[id]] });
}
