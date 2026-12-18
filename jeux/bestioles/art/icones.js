// Bestioles · art : icônes (statistiques, statuts, postures, emplacements, combos, états).
// Une seule famille : 32×32, formes pleines et arrondies, dégradé doux + reflet, sans contour noir.
import { nouvelId } from "./materiaux.js?v=v4-1";

// Palette d'icône : [clair, moyen, foncé]
const T = {
  rouge: ["#FFB0A8", "#FF5A5A", "#B01E34"], or: ["#FFF1A8", "#FFC23A", "#C77A06"], orange: ["#FFD3A0", "#FF9B38", "#B8520E"],
  bleu: ["#C6E4FF", "#4C91FF", "#1E4FB0"], cyan: ["#C8F8FF", "#42D4E8", "#127A9A"], vert: ["#D6FFE4", "#5FD892", "#1E8A4E"],
  violet: ["#E8D6FF", "#A66BFF", "#5A2EB0"], rose: ["#FFD6EC", "#ED62B4", "#9A1E6A"], gris: ["#F2EEF8", "#B8AFC8", "#6E6680"],
  ivoire: ["#FFF8E8", "#EAD4A8", "#A8865A"],
};
function icone(dessin, teinte = "or", taille = 20, titre = "") {
  const id = nouvelId("ic"), [a, b, c] = T[teinte] || T.or;
  const g = `url(#${id}-g)`;
  return `<svg class="bs-ico" viewBox="0 0 32 32" width="${taille}" height="${taille}" ${titre ? `role="img" aria-label="${titre}"` : 'aria-hidden="true"'}>` +
    `<defs><linearGradient id="${id}-g" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs>` +
    dessin(g, a, c) + `</svg>`;
}
const reflet = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".55"/>`;

const D = {
  // ---------------- statistiques
  pv: (g) => `<path d="M16 28 C6 21 2 15 2 10 C2 5.5 5.5 3 9 3 C12 3 14.5 5 16 7.5 C17.5 5 20 3 23 3 C26.5 3 30 5.5 30 10 C30 15 26 21 16 28Z" fill="${g}"/>` + reflet(9, 9, 4, 2.6),
  attaque: (g, a, c) => `<path d="M5 27 L19 13 L22 16 L8 30Z M23 4 L28 4 L28 9 L20 17 L15 12Z" fill="${g}"/><path d="M4 22 L10 28 M14 18 L18 22" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>` + reflet(24, 7, 2.4, 1.2),
  defense: (g) => `<path d="M16 2 L28 7 L27 17 C26 23 21 27.5 16 30 C11 27.5 6 23 5 17 L4 7Z" fill="${g}"/><path d="M16 6 L24 9.5 L23.3 17 C22.6 21 19.6 24.2 16 26Z" fill="#fff" opacity=".22"/>` + reflet(10, 10, 3, 2),
  vitesse: (g) => `<path d="M3 20 C8 8 20 3 30 3 C28 13 22 24 9 28 L12 22 L6 23 L10 17Z" fill="${g}"/>` + reflet(21, 8, 4, 1.8),
  esquive: (g) => `<path d="M3 10 Q16 2 29 8 Q18 7 9 13Z M3 18 Q16 10 29 16 Q18 15 9 21Z M5 26 Q16 19 27 24 Q18 23 10 28Z" fill="${g}"/>`,
  critique: (g) => `<path d="M16 1 L19.5 11 L30 9 L22 16.5 L29 25 L18.5 21.5 L16 31 L13.5 21.5 L3 25 L10 16.5 L2 9 L12.5 11Z" fill="${g}"/><circle cx="16" cy="16" r="4" fill="#FFFBE0"/>`,
  regen: (g) => `<path d="M16 29 C7 23 3 17 3 11.5 C3 7 6.5 4 10 4 C12.8 4 14.8 5.6 16 7.6 C17.2 5.6 19.2 4 22 4 C25.5 4 29 7 29 11.5 C29 17 25 23 16 29Z" fill="${g}"/><path d="M16 11 v10 M11 16 h10" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>`,
  // ---------------- statuts et effets
  soin: (g) => `<path d="M12 3 h8 v9 h9 v8 h-9 v9 h-8 v-9 h-9 v-8 h9Z" fill="${g}"/>` + reflet(16, 6.5, 2.6, 1.6),
  poison: (g) => `<circle cx="12" cy="19" r="8" fill="${g}"/><circle cx="23" cy="10" r="5.5" fill="${g}"/><circle cx="24" cy="24" r="3.5" fill="${g}"/>` + reflet(9.5, 16, 3, 2) + reflet(21.5, 8.5, 1.8, 1.2),
  etourdi: (g) => `<path d="M16 16 m-10 0 a10 10 0 1 1 10 10 a7 7 0 1 1 -7 -7 a4 4 0 1 1 4 4" fill="none" stroke="${g}" stroke-width="3.4" stroke-linecap="round"/>`,
  renvoi: (g) => `<path d="M16 2 L19 12 L30 9 L22 17 L28 27 L17 22 L11 30 L11 20 L2 16 L11 12Z" fill="${g}"/><path d="M16 9 L18 14 L23 13 L19 17 L22 22 L17 19.5 L13 24 Z" fill="#fff" opacity=".45"/>`,
  lent: (g) => `<path d="M4 18 Q4 8 16 8 Q26 8 28 16 L28 22 L4 22Z" fill="${g}"/><circle cx="23" cy="14" r="2" fill="#fff"/><path d="M6 26 h20" stroke="${g}" stroke-width="3" stroke-linecap="round"/>`,
  colle: (g) => `<circle cx="10" cy="20" r="6.5" fill="${g}"/><circle cx="22" cy="20" r="6.5" fill="${g}"/><circle cx="10" cy="20" r="2.6" fill="#fff" opacity=".7"/><circle cx="22" cy="20" r="2.6" fill="#fff" opacity=".7"/><path d="M16 4 v8 M12 8 l4 4 l4 -4" stroke="${g}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
  ecrase: (g, a, c) => `<path d="M16 3 L27 7.5 L26 17 C25 22.5 21 26.5 16 29 C11 26.5 7 22.5 6 17 L5 7.5Z" fill="${g}"/><path d="M11 9 L16 16 L13 20 L19 27" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  faible: (g, a, c) => `<path d="M6 25 L20 11 L23 14 L9 28Z" fill="${g}"/><path d="M24 4 v12 M19 11 l5 5 l5 -5" stroke="${c}" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  // ---------------- postures
  agressif: (g, a, c) => `<path d="M4 4 L13 4 L28 19 L24 23 Z M28 4 L19 4 L4 19 L8 23Z" fill="${g}"/><path d="M3 24 L8 29 M29 24 L24 29" stroke="${c}" stroke-width="3.2" stroke-linecap="round"/>`,
  prudent: (g) => `<path d="M16 2 L28 7 L27 17 C26 23 21 27.5 16 30 C11 27.5 6 23 5 17 L4 7Z" fill="${g}"/><path d="M11 16 l4 4 l7 -8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  ruse: (g, a, c) => `<path d="M3 4 L11 11 Q16 9 21 11 L29 4 L27 16 Q27 26 16 29 Q5 26 5 16Z" fill="${g}"/><path d="M10 17 l4 2 M22 17 l-4 2" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><path d="M14 23 L16 25 L18 23" fill="${c}"/>`,
  // ---------------- emplacements
  tete: (g) => `<path d="M7 14 C4 8 6 4 9 3 C9 7 11 9 13 10 Z M25 14 C28 8 26 4 23 3 C23 7 21 9 19 10Z" fill="${g}"/><circle cx="16" cy="19" r="10" fill="${g}"/>` + reflet(12, 14, 3.4, 2.2),
  bras: (g) => `<path d="M4 22 Q6 12 14 12 L18 12 Q22 6 27 6 Q30 10 26 13 Q30 16 26 19 Q22 19 19 17 L14 17 Q10 18 9 24Z" fill="${g}"/>` + reflet(22, 9, 2.6, 1.4),
  dos: (g) => `<path d="M16 26 C9 26 4 21 4 14 C4 7 10 3 16 3 C22 3 28 7 28 14 C28 21 23 26 16 26Z" fill="${g}"/><path d="M16 5 v20 M6 13 h20 M9 7 l14 14 M23 7 L9 21" stroke="#fff" stroke-width="1.6" opacity=".35"/>`,
  pattes: (g) => `<path d="M7 4 h8 v14 q8 0 12 4 q2 4 -2 6 h-18 q-3 0 -3 -3Z" fill="${g}"/>` + reflet(10, 8, 2, 3),
  queue: (g) => `<path d="M4 26 C4 16 10 12 18 12 C24 12 26 8 24 4 C30 6 31 14 26 18 C22 21 15 20 12 24 C10 26 8 28 4 26Z" fill="${g}"/>` + reflet(20, 14, 3, 1.5),
  // ---------------- emplacements v4 : arme, armure, pouvoir
  arme: (g, a, c) => `<path d="M24 3 L29 3 L29 8 L14 23 L9 18Z" fill="${g}"/><path d="M7 16 L16 25 M5 23 L9 27" stroke="${c}" stroke-width="3" stroke-linecap="round"/><path d="M8 21 L3 26 L6 29 L11 24Z" fill="${g}"/>` + reflet(25, 6, 2.2, 1.1),
  armure: (g, a, c) => `<path d="M16 2 L28 6.5 L27 16 C26 23 21.5 27.5 16 30 C10.5 27.5 6 23 5 16 L4 6.5Z" fill="${g}"/><path d="M16 6 L16 26 M8 12 L24 12" stroke="${c}" stroke-width="1.8" opacity=".5"/><circle cx="16" cy="12" r="3" fill="#fff" opacity=".55"/>`,
  pouvoir: (g) => `<path d="M18 2 L7 18 L15 18 L12 30 L25 12 L17 12Z" fill="${g}"/>` + reflet(17, 8, 2, 3),
  // ---------------- combos (emblèmes)
  guepe: (g, a, c) => `<ellipse cx="9" cy="11" rx="7" ry="4.5" fill="#E8F4FF" opacity=".9" transform="rotate(-30 9 11)"/><ellipse cx="23" cy="11" rx="7" ry="4.5" fill="#E8F4FF" opacity=".9" transform="rotate(30 23 11)"/><ellipse cx="16" cy="18" rx="6" ry="9" fill="${g}"/><path d="M10.5 16 h11 M10.5 20.5 h11" stroke="#2A1608" stroke-width="2.4"/><path d="M14 26 L16 31 L18 26Z" fill="#2A1608"/>`,
  crabe: (g) => `<ellipse cx="16" cy="19" rx="9" ry="7" fill="${g}"/><path d="M6 13 C2 10 3 4 7 4 L8 8 L10 5 C12 9 10 13 7 14Z M26 13 C30 10 29 4 25 4 L24 8 L22 5 C20 9 22 13 25 14Z" fill="${g}"/><path d="M8 24 l-4 4 M11 26 l-2 4 M24 24 l4 4 M21 26 l2 4" stroke="${g}" stroke-width="2.2" stroke-linecap="round"/><circle cx="13" cy="15" r="1.6" fill="#fff"/><circle cx="19" cy="15" r="1.6" fill="#fff"/>`,
  predateur: (g) => `<path d="M3 6 Q16 13 29 6 L27 14 Q16 10 5 14Z" fill="${g}"/><path d="M8 12 L10 24 L13 13Z M19 13 L22 24 L24 12Z M14 13 L16 19 L18 13Z" fill="#FFF8E8"/><path d="M3 28 Q16 22 29 28 L27 20 Q16 24 5 20Z" fill="${g}"/>`,
  taureau: (g, a, c) => `<path d="M3 6 C3 12 7 14 11 13 L9 10 C6 10 5 8 3 6Z M29 6 C29 12 25 14 21 13 L23 10 C26 10 27 8 29 6Z" fill="#FFF1D6"/><path d="M9 12 Q16 9 23 12 L22 24 Q16 30 10 24Z" fill="${g}"/><ellipse cx="16" cy="24" rx="4.5" ry="3" fill="${c}" opacity=".6"/><circle cx="12.5" cy="17" r="1.6" fill="#fff"/><circle cx="19.5" cy="17" r="1.6" fill="#fff"/>`,
  pieuvre: (g) => `<path d="M16 3 C23 3 26 8 26 13 C26 16 25 18 24 19 C26 22 28 25 27 28 C25 26 23 24 21 22 C21 25 20 28 18 30 C17 27 16.5 24 16 22 C15.5 24 15 27 14 30 C12 28 11 25 11 22 C9 24 7 26 5 28 C4 25 6 22 8 19 C7 18 6 16 6 13 C6 8 9 3 16 3Z" fill="${g}"/><circle cx="12.5" cy="12" r="2" fill="#fff"/><circle cx="19.5" cy="12" r="2" fill="#fff"/>`,
  tortue: (g, a, c) => `<ellipse cx="15" cy="17" rx="10" ry="8" fill="${g}"/><path d="M15 9 v16 M6 17 h18 M9 11 l12 12 M21 11 L9 23" stroke="${c}" stroke-width="1.5" opacity=".55"/><circle cx="27" cy="14" r="3.6" fill="${g}"/><path d="M8 24 v4 M22 24 v4" stroke="${g}" stroke-width="3" stroke-linecap="round"/>`,
  herisson: (g) => `<path d="M4 24 Q4 12 16 10 Q26 10 28 20 L28 24Z" fill="${g}"/>${[[6, 14, 3, 6], [10, 10, 9, 3], [16, 9, 16, 1], [22, 10, 24, 3], [26, 14, 30, 8]].map(([x, y, tx, ty]) => `<path d="M${x - 2} ${y + 2} L${tx} ${ty} L${x + 3} ${y + 1}Z" fill="#FFF1D6"/>`).join("")}<circle cx="24" cy="19" r="1.6" fill="#fff"/>`,
  dragon: (g, a, c) => `<path d="M4 26 C6 16 12 12 18 13 L22 8 L23 13 C27 14 29 18 28 22 L24 20 L22 26Z" fill="${g}"/><path d="M10 15 L4 6 L13 11Z M14 13 L12 3 L18 10Z" fill="${g}" opacity=".75"/><circle cx="24" cy="16" r="1.5" fill="#fff"/><path d="M28 22 l3 1" stroke="${c}" stroke-width="2"/>`,
  // ---------------- états
  pret: (g) => `<circle cx="16" cy="16" r="13" fill="${g}"/><path d="M10 16 l4 4 l8 -9" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  attente: (g) => `<circle cx="16" cy="16" r="13" fill="${g}"/><path d="M16 9 v7 l5 3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  elimine: (g) => `<circle cx="16" cy="16" r="13" fill="${g}"/><path d="M11 11 l10 10 M21 11 l-10 10" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>`,
  robot: (g) => `<rect x="6" y="9" width="20" height="16" rx="6" fill="${g}"/><path d="M16 3 v6" stroke="${g}" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="3.5" r="2.4" fill="${g}"/><circle cx="12" cy="17" r="2.4" fill="#fff"/><circle cx="20" cy="17" r="2.4" fill="#fff"/>`,
  couronne: (g) => `<path d="M3 24 L5 9 L11 15 L16 5 L21 15 L27 9 L29 24Z" fill="${g}"/><rect x="3" y="24" width="26" height="4" rx="2" fill="${g}"/>` + reflet(10, 18, 3, 1.6),
  chrono: (g, a, c) => `<circle cx="16" cy="18" r="12" fill="${g}"/><rect x="13" y="1.5" width="6" height="4" rx="1.6" fill="${g}"/><circle cx="16" cy="18" r="8.5" fill="#fff" opacity=".3"/><path d="M16 12 v6 l4 3" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>`,
  copier: (g) => `<rect x="10" y="10" width="17" height="19" rx="4" fill="${g}"/><rect x="5" y="3" width="17" height="19" rx="4" fill="${g}" opacity=".55"/>`,
  lien: (g) => `<path d="M14 18 a6 6 0 0 1 0 -8.5 l4 -4 a6 6 0 0 1 8.5 8.5 l-2.5 2.5 M18 14 a6 6 0 0 1 0 8.5 l-4 4 a6 6 0 0 1 -8.5 -8.5 l2.5 -2.5" fill="none" stroke="${g}" stroke-width="3.4" stroke-linecap="round"/>`,
  son: (g) => `<path d="M4 12 h5 l7 -6 v20 l-7 -6 h-5Z" fill="${g}"/><path d="M21 11 a6 6 0 0 1 0 10 M24 7 a11 11 0 0 1 0 18" fill="none" stroke="${g}" stroke-width="2.6" stroke-linecap="round"/>`,
  muet: (g) => `<path d="M4 12 h5 l7 -6 v20 l-7 -6 h-5Z" fill="${g}"/><path d="M21 12 l8 8 M29 12 l-8 8" stroke="${g}" stroke-width="2.8" stroke-linecap="round"/>`,
  aide: (g) => `<circle cx="16" cy="16" r="13" fill="${g}"/><path d="M12 12.5 a4 4 0 1 1 5.6 3.7 c-1 .5 -1.6 1.3 -1.6 2.4 v.8" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><circle cx="16" cy="23.5" r="1.8" fill="#fff"/>`,
  arene: (g) => `<path d="M3 14 Q16 4 29 14 L29 26 Q16 20 3 26Z" fill="${g}"/><path d="M8 22 v-6 M13 20 v-7 M19 20 v-7 M24 22 v-6" stroke="#fff" stroke-width="2" opacity=".5"/>`,
};

// Teinte par défaut de chaque icône
const TEINTE = {
  pv: "rouge", attaque: "orange", defense: "bleu", vitesse: "cyan", esquive: "cyan", critique: "or", regen: "vert",
  soin: "vert", poison: "vert", etourdi: "or", renvoi: "cyan", lent: "bleu", colle: "rose", ecrase: "rouge", faible: "violet",
  agressif: "rouge", prudent: "vert", ruse: "violet",
  tete: "ivoire", bras: "rouge", dos: "vert", pattes: "ivoire", queue: "or", arme: "rouge", armure: "bleu", pouvoir: "violet",
  guepe: "or", crabe: "rouge", predateur: "rouge", taureau: "orange", pieuvre: "violet", tortue: "vert", herisson: "ivoire", dragon: "vert",
  pret: "vert", attente: "gris", elimine: "rouge", robot: "cyan", couronne: "or", chrono: "orange", copier: "gris", lien: "gris",
  son: "gris", muet: "gris", aide: "violet", arene: "violet",
};
// Couleur d'accent de chaque combo (badges, lueur thématique)
export const COULEURS_COMBOS = { guepe: "#FFC23A", crabe: "#FF5A5A", predateur: "#ED3A5A", taureau: "#FF9B38", herisson: "#EAD4A8", dragon: "#5FD892", pieuvre: "#A66BFF", tortue: "#5FD892" };

export const ICONES = Object.keys(D);
export function ico(nom, taille = 20, { teinte, titre = "" } = {}) {
  if (!D[nom]) return "";
  return icone(D[nom], teinte || TEINTE[nom] || "or", taille, titre);
}
