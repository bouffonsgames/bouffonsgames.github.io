// Bestioles : dessin des créatures (SVG 2.5D modulaire).
// Toutes les bestioles ont le même corps rond et le même visage ; seule la couleur du corps change d'un joueur à l'autre.
// La créature regarde vers la droite, en légère vue de trois quarts : les pièces du côté éloigné sont plus sombres et
// passent derrière le corps. Chaque pièce a trois formes vraiment différentes (niveaux 1, 2 et 3).
// Les animations (respiration, clignement, ailes, queue, pinces) sont faites en CSS (classes bs-a-*, voir bestioles.css).

let compteur = 0;

// ------------------------------------------------------------------ Couleurs
function rgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
function hexa([r, g, b]) {
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
// Éclaircit (t > 0, vers le blanc) ou assombrit (t < 0, vers un brun-noir doux plutôt que vers le gris)
export function nuance(hex, t) {
  const c = rgb(hex);
  const cible = t > 0 ? [255, 255, 255] : [24, 14, 30];
  const k = Math.abs(t);
  return hexa(c.map((v, i) => v + (cible[i] - v) * k));
}

export const TEINTES = ["#FF8A3D", "#4C9BFF", "#3CCB8B", "#B07CFF", "#FF5C8A", "#F2C94C", "#2EC4D6", "#9CA3AF"];
export const TEINTE_SAUVAGE = "#8D7B6A";
export const teinte = (i) => (i < 0 ? TEINTE_SAUVAGE : TEINTES[((i % TEINTES.length) + TEINTES.length) % TEINTES.length]);

// ------------------------------------------------------------------ Matières (dégradés partagés par une même image)
function defs(id, couleur) {
  const g = (nom, arrets, x1 = 0, y1 = 0, x2 = 0, y2 = 1) =>
    `<linearGradient id="${id}-${nom}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${arrets.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`;
  const r = (nom, arrets, cx = 0.38, cy = 0.32, rr = 0.78) =>
    `<radialGradient id="${id}-${nom}" cx="${cx}" cy="${cy}" r="${rr}">${arrets.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;
  return `<defs>
    ${r("corps", [[0, nuance(couleur, 0.38)], [0.45, couleur], [1, nuance(couleur, -0.42)]])}
    ${r("ventre", [[0, nuance(couleur, 0.62)], [1, nuance(couleur, 0.2), 0]], 0.5, 0.4, 0.6)}
    ${r("membre", [[0, nuance(couleur, 0.2)], [1, nuance(couleur, -0.3)]], 0.35, 0.3, 0.9)}
    ${r("loin", [[0, nuance(couleur, -0.2)], [1, nuance(couleur, -0.55)]], 0.35, 0.3, 0.9)}
    ${g("os", [[0, "#FFF8E6"], [0.55, "#EADBB8"], [1, "#B49D72"]])}
    ${g("os-l", [[0, "#D9CBA8"], [1, "#8E7A55"]])}
    ${g("demon", [[0, "#3B1620"], [0.6, "#6E1A2C"], [1, "#2A0E16"]])}
    ${g("braise", [[0, "#FFE08A"], [0.5, "#FF8A2A"], [1, "#E0263A"]])}
    ${g("chitine", [[0, "#FF7A66"], [0.5, "#E0473B"], [1, "#8E1F2B"]])}
    ${g("chitine-l", [[0, "#C4473C"], [1, "#6B1520"]])}
    ${g("armure", [[0, "#8E96A8"], [0.5, "#4B5366"], [1, "#262B38"]])}
    ${g("acier", [[0, "#F4F7FB"], [0.5, "#B9C3D2"], [1, "#6F7D92"]], 0, 0, 1, 1)}
    ${g("lame", [[0, "#E9F6FF"], [0.6, "#8FD3FF"], [1, "#3B7BD9"]], 0, 0, 1, 1)}
    ${g("tenta", [[0, "#C9A4FF"], [0.5, "#9A62F0"], [1, "#5B2BB0"]])}
    ${g("tenta-l", [[0, "#7E4BCF"], [1, "#3E1D80"]])}
    ${g("carapace", [[0, "#8FE0BE"], [0.5, "#3FA585"], [1, "#1F5C4B"]])}
    ${g("bronze", [[0, "#FFD98A"], [0.45, "#C98A2E"], [1, "#6B4314"]])}
    ${g("membrane", [[0, "#E6FBFF", 0.95], [1, "#7FD4F0", 0.7]])}
    ${g("membrane-l", [[0, "#B9E7F5", 0.8], [1, "#4FA9CC", 0.6]])}
    ${g("orage", [[0, "#F2F7FF", 0.95], [0.5, "#9CC8FF", 0.85], [1, "#5B6CFF", 0.7]])}
    ${g("cristal", [[0, "#E8FFFF"], [0.5, "#7EE8F5"], [1, "#2A8FC9"]], 0, 0, 1, 1)}
    ${g("fourrure", [[0, "#FFF4E4"], [1, "#D8BF9E"]])}
    ${g("rose", [[0, "#FFC2D8"], [0.55, "#FF7FAE"], [1, "#C23D74"]])}
    ${g("sabot", [[0, "#6B5A50"], [1, "#2A201C"]])}
    ${g("fer", [[0, "#E3E7EE"], [0.5, "#9AA3B2"], [1, "#4F5868"]])}
    ${g("ambre", [[0, "#FFE29A"], [0.5, "#F2A93B"], [1, "#9C5A10"]])}
    ${g("noir", [[0, "#4A4152"], [1, "#16121C"]])}
    ${g("venin", [[0, "#E4FF9A"], [1, "#4CCB3B"]])}
    ${g("bois", [[0, "#D9A36A"], [0.6, "#A86A35"], [1, "#6B3E1C"]])}
    ${g("lezard", [[0, "#B5F27A"], [0.5, "#5CC24A"], [1, "#2D7A2E"]])}
    ${g("feu", [[0, "#FFF3B0"], [0.4, "#FFB23B"], [1, "#F2452A"]])}
    ${r("aura", [[0, "#FFE58A", 0.85], [0.5, "#FFC23B", 0.35], [1, "#FFC23B", 0]], 0.5, 0.5, 0.5)}
    ${r("aura-v", [[0, "#B9FF7A", 0.8], [1, "#4CCB3B", 0]], 0.5, 0.5, 0.5)}
    ${r("aura-b", [[0, "#9EE7FF", 0.8], [1, "#3B9BFF", 0]], 0.5, 0.5, 0.5)}
    ${r("ombre", [[0, "#000", 0.32], [1, "#000", 0]], 0.5, 0.5, 0.5)}
    ${r("reflet", [[0, "#fff", 0.75], [1, "#fff", 0]], 0.5, 0.5, 0.5)}
  </defs>`;
}

// ------------------------------------------------------------------ Pièces
// Chaque fonction renvoie { arriere, loin, devant } : arriere = derrière tout (ailes, queue), loin = côté éloigné
// (derrière le corps), devant = par-dessus le corps. u(nom) donne l'url d'une matière.
const P = {
  // ---------------- Tête
  cornes(n, u) {
    // Corne : centre de la base (x, y), largeur w, pointe (tx, ty), point de courbure (cx, cy)
    const corne = (x, y, w, tx, ty, cx, cy, m, anneaux = 0, couleurAnneau = "#9C8458") => {
      const pt = (t) => [(1 - t) ** 2 * x + 2 * (1 - t) * t * cx + t * t * tx, (1 - t) ** 2 * y + 2 * (1 - t) * t * cy + t * t * ty];
      const gauche = [], droite = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, [px, py] = pt(t), [qx, qy] = pt(Math.min(1, t + 0.01)), [rx, ry] = pt(Math.max(0, t - 0.01));
        let dx = qx - rx, dy = qy - ry; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
        const demi = (w / 2) * (1 - t) ** 0.9;
        gauche.push([px - dy * demi, py + dx * demi]); droite.push([px + dy * demi, py - dx * demi]);
      }
      let d = "M" + gauche.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" L") + " L" + droite.reverse().map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" L") + "Z";
      let r = `<path d="${d}" fill="${u(m)}"/>`;
      for (let i = 1; i <= anneaux; i++) {
        const t = i / (anneaux + 1.6), [px, py] = pt(t), [qx, qy] = pt(t + 0.01);
        let dx = qx - px, dy = qy - py; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
        const demi = (w / 2) * (1 - t) ** 0.9 * 0.92;
        r += `<path d="M${(px - dy * demi).toFixed(1)} ${(py + dx * demi).toFixed(1)} Q${(px + dx * 3).toFixed(1)} ${(py + dy * 3).toFixed(1)} ${(px + dy * demi).toFixed(1)} ${(py - dx * demi).toFixed(1)}" fill="none" stroke="${couleurAnneau}" stroke-width="1.8" stroke-linecap="round"/>`;
      }
      const [hx, hy] = pt(0.25), [ix, iy] = pt(0.7);
      r += `<path d="M${hx - 2} ${hy} Q${cx - 3} ${cy} ${ix - 1} ${iy}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>`;
      return r;
    };
    if (n === 1) return { loin: corne(106, 92, 13, 100, 60, 98, 76, "os-l") + corne(136, 92, 15, 140, 56, 132, 72, "os") };
    if (n === 2) return { loin: corne(102, 94, 18, 82, 44, 86, 70, "os-l", 3) + corne(134, 92, 21, 152, 36, 128, 56, "os", 4) };
    return { loin: corne(100, 98, 30, 64, 40, 66, 86, "demon", 4, "#B8323A") + `<circle cx="66" cy="42" r="8" fill="${u("aura")}" class="bs-a-lueur"/>` +
      `<circle cx="170" cy="26" r="16" fill="${u("aura")}" class="bs-a-lueur"/>` + corne(134, 96, 36, 172, 24, 118, 46, "demon", 5, "#B8323A") +
      `<path d="M163 33 L170 26 L166 38Z" fill="${u("braise")}"/>` };
  },
  oeil(n, u) {
    const iris = n === 1 ? "#7B3FE4" : n === 2 ? "#E0263A" : "#FFB020";
    const r = n === 1 ? 7.5 : n === 2 ? 9 : 10;
    let s = "";
    if (n === 3) s += `<circle cx="138" cy="88" r="26" fill="${u("aura")}" class="bs-a-lueur"/>` +
      [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M138 88 l${Math.cos(a * Math.PI / 180) * 21} ${Math.sin(a * Math.PI / 180) * 21}" stroke="#FFD66B" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>`).join("");
    s += `<ellipse cx="138" cy="89" rx="${r + 3}" ry="${r + 1}" fill="${nuanceSombre(u)}" opacity=".35"/>`;
    s += `<g class="bs-a-oeil3"><ellipse cx="138" cy="88" rx="${r}" ry="${r - 1.5}" fill="#FFFFFF"/>`;
    s += `<circle cx="140" cy="88" r="${r * 0.55}" fill="${iris}"/><circle cx="140.5" cy="88" r="${r * 0.25}" fill="#130D1A"/><circle cx="137" cy="84.5" r="${r * 0.18}" fill="#fff"/></g>`;
    if (n >= 2) s += [-60, -30, 0, 30, 60].map((a) => { const t = (a - 90) * Math.PI / 180; return `<path d="M${138 + Math.cos(t) * r} ${88 + Math.sin(t) * (r - 1)} l${Math.cos(t) * 5} ${Math.sin(t) * 5}" stroke="#1B1424" stroke-width="2" stroke-linecap="round"/>`; }).join("");
    if (n === 2) s += `<path d="M${138 - r - 2} 88 q${r + 2} ${-r - 6} ${2 * r + 4} 0" fill="none" stroke="#1B1424" stroke-width="2.4" stroke-linecap="round"/>`;
    return { devant: s };
  },
  crocs(n, u) {
    if (n === 1) return { devant: `<g class="bs-croc"><path d="M150 140 l3 9 l4 -9Z" fill="${u("os")}"/><path d="M162 139 l3 9 l3.5 -9Z" fill="${u("os")}"/></g>` };
    if (n === 2) return { devant: `<g class="bs-croc"><path d="M146 140 l2.5 8 l3.5 -8Z M156 141 l3 11 l4 -11Z M166 139 l3 10 l3.5 -10Z" fill="${u("os")}"/><path d="M152 150 l2 -6 l3 6Z M162 151 l2 -6 l3 6Z" fill="${u("os-l")}"/></g>` };
    return { devant: `<g class="bs-croc"><path d="M148 140 c0 10 3 18 6 22 c1 -8 3 -15 5 -22Z" fill="${u("os")}"/><path d="M164 139 c0 10 3 18 6 22 c1 -8 3 -15 5 -22Z" fill="${u("os")}"/>` +
      `<path d="M156 141 l2 6 l3 -6Z" fill="${u("os-l")}"/></g>` +
      `<path d="M154 163 c-2 4 -2 7 0 8 c2 -1 2 -4 0 -8Z" fill="${u("venin")}" class="bs-a-goutte"/><circle cx="170" cy="164" r="3" fill="${u("aura-v")}"/>` };
  },
  // ---------------- Bras (le bras proche est devant, le bras éloigné derrière le corps)
  pince(n, u) {
    const bras = (x, y, loin) => `<path d="M${x} ${y} C${x + 14} ${y + 2} ${x + 22} ${y - 4} ${x + 28} ${y - 10}" fill="none" stroke="${u(loin ? "loin" : "membre")}" stroke-width="${loin ? 10 : 12}" stroke-linecap="round"/>`;
    const pince = (x, y, loin) => {
      const m = loin ? (n === 3 ? "armure" : "chitine-l") : (n === 3 ? "armure" : "chitine");
      const k = n === 1 ? 0.8 : n === 2 ? 1.05 : 1.25;
      let s = `<g transform="translate(${x} ${y}) scale(${k})" class="bs-a-pince">`;
      s += `<path d="M0 0 C6 -16 22 -22 34 -14 C24 -12 14 -8 8 0Z" fill="${u(m)}" class="bs-pince-haut"/>`;
      s += `<path d="M0 0 C6 12 20 16 30 10 C20 8 12 6 8 0Z" fill="${u(m)}" class="bs-pince-bas"/>`;
      s += `<circle cx="1" cy="0" r="8" fill="${u(m)}"/>`;
      if (n >= 2) s += `<path d="M10 -9 l3 4 l3 -5 l3 4 l3 -5 l3 4" fill="none" stroke="${n === 3 ? "#D9DEE8" : "#FFE0D8"}" stroke-width="1.6" stroke-linejoin="round"/>`;
      if (n === 3) s += `<path d="M-2 -8 l-4 -9 l8 5Z M6 -14 l-1 -10 l6 7Z M4 8 l-2 9 l6 -5Z" fill="${u("acier")}"/><path d="M-4 0 h10" stroke="#FFB23B" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>`;
      if (!loin) s += `<path d="M6 -10 C12 -16 20 -18 26 -16" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/>`;
      return s + `</g>`;
    };
    return {
      loin: bras(146, 128, true) + pince(172, 116, true),
      devant: `<g class="bs-bras-proche">` + bras(144, 158, false) + pince(172, 146, false) + `</g>`,
    };
  },
  griffes(n, u) {
    const bras = (x, y, loin) => `<path d="M${x} ${y} C${x + 12} ${y} ${x + 20} ${y - 2} ${x + 24} ${y - 6}" fill="none" stroke="${u(loin ? "loin" : "membre")}" stroke-width="${loin ? 10 : 12}" stroke-linecap="round"/>` +
      `<circle cx="${x + 25}" cy="${y - 6}" r="${loin ? 7 : 8}" fill="${u(loin ? "loin" : "membre")}"/>`;
    const griffes = (x, y, loin) => {
      const m = n === 3 ? "lame" : n === 2 ? "acier" : "os";
      const L = n === 1 ? 10 : n === 2 ? 17 : 26;
      let s = `<g transform="translate(${x} ${y})" ${loin ? 'opacity=".75"' : ""}>`;
      for (const [dy, a] of [[-6, -26], [0, -4], [6, 18]]) {
        const t = a * Math.PI / 180;
        const ex = Math.cos(t) * L, ey = Math.sin(t) * L + dy;
        s += `<path d="M2 ${dy - 2.6} Q${ex * 0.6} ${ey - 4} ${ex} ${ey} Q${ex * 0.55} ${ey + 1} 2 ${dy + 2.6}Z" fill="${u(m)}"/>`;
        if (n === 3) s += `<path d="M4 ${dy} L${ex * 0.9} ${ey}" stroke="#E9FBFF" stroke-width=".9" opacity=".9"/>`;
      }
      return s + `</g>`;
    };
    return {
      loin: bras(146, 128, true) + griffes(174, 122, true),
      devant: `<g class="bs-bras-proche">` + bras(144, 158, false) + griffes(172, 152, false) + (n === 3 ? `<circle cx="190" cy="150" r="16" fill="${u("aura-b")}" class="bs-a-lueur"/>` : "") + `</g>`,
    };
  },
  tentacule(n, u) {
    const tent = (x, y, ondule, loin, dx = 0) => {
      const w = n === 1 ? 7 : n === 2 ? 10 : 11;
      const d = `M${x} ${y} C${x + 18 + dx} ${y + 4} ${x + 10 + dx} ${y + 26} ${x + 30 + dx} ${y + 28} C${x + 42 + dx} ${y + 29} ${x + 46 + dx} ${y + 18} ${x + 38 + dx} ${y + 14}`;
      let s = `<g class="${ondule}"><path d="${d}" fill="none" stroke="${u(loin ? "tenta-l" : "tenta")}" stroke-width="${w}" stroke-linecap="round"/>`;
      if (n >= 2 && !loin) s += [[x + 14 + dx, y + 12], [x + 20 + dx, y + 22], [x + 32 + dx, y + 26]].map(([a, b]) => `<circle cx="${a}" cy="${b + 3}" r="2.3" fill="#FFC2E0"/>`).join("");
      if (n === 3) s += `<circle cx="${x + 38 + dx}" cy="${y + 14}" r="5" fill="#E6C8FF"/><circle cx="${x + 38 + dx}" cy="${y + 14}" r="11" fill="${u("aura")}" class="bs-a-lueur" opacity=".8"/>`;
      return s + `</g>`;
    };
    return {
      loin: tent(146, 124, "bs-a-tenta2", true),
      devant: `<g class="bs-bras-proche">` + tent(148, 160, "bs-a-tenta", false) + (n === 3 ? tent(144, 166, "bs-a-tenta2", false, -8) : "") + `</g>`,
    };
  },
  // ---------------- Dos
  carapace(n, u) {
    if (n === 1) return {
      devant: `<path d="M64 142 C58 104 80 82 112 80 C98 92 92 108 96 130 C88 138 76 142 64 142Z" fill="${u("carapace")}"/>` +
        `<path d="M70 132 C68 108 82 92 104 86" fill="none" stroke="#C8FFE8" stroke-opacity=".55" stroke-width="2.5" stroke-linecap="round"/>`,
    };
    if (n === 2) {
      const hex = (cx, cy, r) => `<path d="M${cx - r} ${cy} l${r / 2} ${-r * 0.87} h${r} l${r / 2} ${r * 0.87} l${-r / 2} ${r * 0.87} h${-r}Z" fill="none" stroke="#1F5C4B" stroke-width="1.8" opacity=".8"/>`;
      return {
        devant: `<path d="M56 150 C46 102 76 72 120 74 C104 90 98 110 102 136 C90 148 72 152 56 150Z" fill="${u("carapace")}"/>` +
          hex(76, 112, 9) + hex(92, 96, 9) + hex(74, 132, 8) + hex(90, 120, 8) + hex(106, 84, 7) +
          `<path d="M62 136 C58 106 78 84 108 80" fill="none" stroke="#DFFFF2" stroke-opacity=".5" stroke-width="2.5" stroke-linecap="round"/>`,
      };
    }
    return {
      devant: `<path d="M50 156 C36 100 70 64 120 68 C104 88 98 112 102 140 C90 154 70 160 50 156Z" fill="${u("bronze")}"/>` +
        `<path d="M58 146 C50 108 76 80 114 76" fill="none" stroke="#FFB23B" stroke-width="2.4" class="bs-a-lueur" opacity=".9"/>` +
        `<path d="M72 150 C66 118 84 94 110 88" fill="none" stroke="#FFB23B" stroke-width="1.6" opacity=".7"/>` +
        [[52, 118, -150], [62, 92, -128], [82, 74, -105], [106, 66, -84]].map(([x, y, a]) => { const t = a * Math.PI / 180; return `<path d="M${x - 6} ${y + 2} L${x + Math.cos(t) * 16} ${y + Math.sin(t) * 16} L${x + 6} ${y - 2}Z" fill="${u("acier")}"/>`; }).join("") +
        `<path d="M60 136 C56 110 74 88 104 80" fill="none" stroke="#FFF2CC" stroke-opacity=".5" stroke-width="2.2" stroke-linecap="round"/>`,
    };
  },
  ailes(n, u) {
    const aile = (loin) => {
      const m = n === 3 ? "orage" : loin ? "membrane-l" : "membrane";
      const k = n === 1 ? 0.7 : n === 2 ? 1 : 1.3;
      const ox = loin ? 104 : 92, oy = loin ? 86 : 92;
      let s = `<g transform="translate(${ox} ${oy}) scale(${k})"><g class="${loin ? "bs-a-aile2" : "bs-a-aile"}">`;
      if (n === 1) s += `<path d="M0 0 C-10 -24 -32 -34 -48 -26 C-40 -16 -34 -6 -28 6 C-18 2 -8 2 0 0Z" fill="${u(m)}"/>`;
      else s += `<path d="M0 0 C-6 -30 -30 -52 -62 -50 C-56 -40 -60 -30 -66 -22 C-56 -18 -54 -10 -58 -2 C-46 -2 -40 4 -38 10 C-24 4 -10 2 0 0Z" fill="${u(m)}"/>`;
      if (n >= 2) s += `<path d="M0 0 L-60 -48 M0 0 L-62 -22 M0 0 L-56 -2 M0 0 L-36 10" stroke="${n === 3 ? "#E9F3FF" : "#3E8FB0"}" stroke-width="1.4" opacity=".75"/>`;
      if (n === 3 && !loin) s += `<path d="M-62 -50 C-56 -40 -60 -30 -66 -22" fill="none" stroke="#fff" stroke-width="2" opacity=".9"/><circle cx="-40" cy="-26" r="26" fill="${u("aura-b")}" class="bs-a-lueur" opacity=".7"/>`;
      return s + `</g></g>`;
    };
    return { arriere: aile(true) + aile(false) };
  },
  epines(n, u) {
    const m = n === 3 ? "cristal" : "os";
    const L = n === 1 ? 18 : n === 2 ? 24 : 30;
    const nb = n === 1 ? 3 : n === 2 ? 5 : 7;
    let s = "";
    for (let i = 0; i < nb; i++) {
      const a = -168 + (i / Math.max(1, nb - 1)) * 92;   // de l'arrière vers le haut de la tête
      const t = a * Math.PI / 180;
      const cx = 116 + Math.cos(t) * 52, cy = 132 + Math.sin(t) * 49;
      const lg = L * (n === 1 ? 1 : 0.85 + 0.3 * Math.sin(i * 1.7 + 1));
      const px = Math.cos(t + 0.35) * 6, py = Math.sin(t + 0.35) * 6;
      s += `<path d="M${cx - px} ${cy - py} L${cx + Math.cos(t) * lg} ${cy + Math.sin(t) * lg} L${cx + px} ${cy + py}Z" fill="${u(m)}"/>`;
      if (n === 3) s += `<path d="M${cx} ${cy} L${cx + Math.cos(t) * lg * 0.9} ${cy + Math.sin(t) * lg * 0.9}" stroke="#fff" stroke-width="1" opacity=".8"/>`;
    }
    if (n === 3) s = `<circle cx="80" cy="96" r="34" fill="${u("aura-b")}" class="bs-a-lueur" opacity=".55"/>` + s;
    return { arriere: s };
  },
  // ---------------- Pattes
  lievre(n, u) {
    const jambe = (x, loin) => {
      const L = n === 1 ? 26 : n === 2 ? 32 : 36;
      let s = `<rect x="${x - 6.5}" y="156" width="13" height="28" rx="6.5" fill="${u(loin ? "loin" : "membre")}"/>`;
      if (n >= 2) s += `<path d="M${x - 9} 176 q3 -6 9 -4 q6 -4 10 2 q2 5 -2 8 h-14 q-5 -2 -3 -6Z" fill="${u(loin ? "os-l" : "fourrure")}"/>`;
      s += `<path d="M${x - 10} 192 C${x - 9} 181 ${x + L - 8} 179 ${x + L} 187 C${x + L + 3} 194 ${x - 2} 197 ${x - 10} 192Z" fill="${u(loin ? "os-l" : "fourrure")}"/>`;
      if (!loin) s += `<path d="M${x - 4} 185 C${x + 6} 182 ${x + L - 10} 182 ${x + L - 4} 186" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>` +
        `<path d="M${x + L - 8} 188 l3 4 M${x + L - 14} 189 l3 4" stroke="#C9A47A" stroke-width="1.5" stroke-linecap="round"/>`;
      if (n === 3) s += `<rect x="${x - 8}" y="172" width="17" height="5" rx="2.5" fill="${u("ambre")}"/>`;
      if (n === 3 && !loin) s += `<g class="bs-a-vitesse"><path d="M${x - 16} 182 h-18 M${x - 14} 189 h-26 M${x - 16} 195 h-14" stroke="#FFD66B" stroke-width="2.4" stroke-linecap="round" opacity=".9"/></g><ellipse cx="${x + 10}" cy="190" rx="30" ry="9" fill="${u("aura")}" class="bs-a-lueur" opacity=".6"/>`;
      return s;
    };
    return { loin: jambe(96, true), devant: jambe(134, false) };
  },
  ventouses(n, u) {
    const jambe = (x, loin) => {
      let s = `<rect x="${x - 6.5}" y="156" width="13" height="28" rx="6.5" fill="${u(loin ? "loin" : "membre")}"/>`;
      const m = loin ? "chitine-l" : "rose";
      const doigts = n === 1 ? [[0, 0]] : n === 2 ? [[-8, -2], [9, 0]] : [[-12, -3], [0, 1], [12, -2]];
      const r = n === 1 ? 12 : n === 2 ? 9 : 8.5;
      for (const [dx, dy] of doigts) {
        const cx = x + dx, cy = 190 + dy;
        if (n >= 2) s += `<path d="M${x} 180 Q${x + dx * 0.6} ${cy - 8} ${cx} ${cy - 2}" fill="none" stroke="${u(loin ? "loin" : "membre")}" stroke-width="6" stroke-linecap="round"/>`;
        s += `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.55}" fill="${u(m)}"/><ellipse cx="${cx}" cy="${cy - 0.5}" rx="${r * 0.5}" ry="${r * 0.24}" fill="#7A1F48" opacity=".75"/>`;
        if (!loin) s += `<path d="M${cx - r * 0.7} ${cy - 2} q${r * 0.7} -3 ${r * 1.2} -1" fill="none" stroke="#fff" stroke-width="1.3" opacity=".6"/>`;
      }
      if (n === 3 && !loin) s = `<ellipse cx="${x}" cy="190" rx="30" ry="10" fill="${u("aura")}" class="bs-a-lueur" opacity=".75"/>` + s;
      return s;
    };
    return { loin: jambe(96, true), devant: jambe(134, false) };
  },
  sabots(n, u) {
    const jambe = (x, loin) => {
      const w = n === 1 ? 20 : n === 2 ? 24 : 28, h = n === 1 ? 14 : n === 2 ? 16 : 18;
      const lj = n === 3 ? 17 : 13;
      let s = `<rect x="${x - lj / 2}" y="156" width="${lj}" height="${44 - h}" rx="${lj / 2}" fill="${u(loin ? "loin" : "membre")}"/>`;
      s += `<path d="M${x - w / 2} 196 L${x - w / 2 + 3} ${196 - h} Q${x} ${193 - h} ${x + w / 2 - 3} ${196 - h} L${x + w / 2} 196Z" fill="${u("sabot")}"/>`;
      s += `<path d="M${x + 1} ${198 - h * 0.55} v${h * 0.55 - 2}" stroke="#120C0A" stroke-width="1.6" opacity=".7"/>`;
      if (!loin) s += `<path d="M${x - w / 2 + 4} ${197 - h} Q${x} ${195 - h} ${x + w / 2 - 4} ${197 - h}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.6"/>`;
      if (n >= 2) s += `<rect x="${x - w / 2 - 1}" y="${194 - h}" width="${w + 2}" height="6" rx="2.5" fill="${u("fer")}"/>`;
      if (n === 3) {
        s += [-9, -3, 3, 9].map((d) => `<circle cx="${x + d}" cy="${197 - h}" r="1.7" fill="#2A2F3A"/>`).join("");
        s += `<rect x="${x - w / 2 - 1}" y="191.5" width="${w + 2}" height="3.5" rx="1.75" fill="${u("acier")}"/>`;
        if (!loin) s += `<g class="bs-a-etincelle"><path d="M${x + 18} 194 l7 -5 M${x + 20} 198 l9 0 M${x - 18} 194 l-7 -5 M${x - 20} 198 l-8 0" stroke="#FFD66B" stroke-width="2.2" stroke-linecap="round"/></g>`;
      }
      return s;
    };
    return { loin: jambe(96, true), devant: jambe(134, false) };
  },
  // ---------------- Queue (toujours à l'arrière, côté gauche)
  dard(n, u, couleur) {
    let s = `<g class="bs-a-queue">`;
    if (n < 3) {
      s += `<path d="M70 150 C48 156 32 146 30 126" fill="none" stroke="${u("membre")}" stroke-width="11" stroke-linecap="round"/>`;
      if (n === 1) s += `<circle cx="30.5" cy="126" r="8" fill="${u("ambre")}"/><path d="M23 122 C26 110 30 100 31 90 C33 100 36 110 38 122Z" fill="${u("noir")}"/><path d="M30 98 l.6 -6" stroke="#fff" stroke-width="1" opacity=".6"/>`;
      else s += `<ellipse cx="29" cy="124" rx="13" ry="15" fill="${u("ambre")}"/><path d="M18 118 h22 M17 126 h24 M19 134 h20" stroke="#5A3208" stroke-width="2.2" opacity=".65"/><path d="M20 112 C24 96 30 84 34 72 C36 86 38 100 38 112Z" fill="${u("noir")}"/><path d="M32 82 l1 -6" stroke="#fff" stroke-width="1.2" opacity=".6"/><path d="M22 116 q6 -8 14 -2" fill="none" stroke="#FFF2C4" stroke-width="2" opacity=".6"/>`;
    } else {
      // queue de scorpion segmentée qui passe au-dessus du dos, dard recourbé et goutte de venin
      const seg = [[68, 152, 11], [52, 150, 10.5], [38, 140, 10], [30, 124, 9.5], [30, 106, 9], [36, 90, 8.5], [46, 76, 8], [58, 66, 7.5]];
      s += seg.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${u("ambre")}"/><path d="M${x - r * 0.7} ${y - r * 0.3} q${r * 0.7} ${-r * 0.6} ${r * 1.4} 0" fill="none" stroke="#FFF2C4" stroke-width="1.4" opacity=".6"/>`).join("");
      s += `<path d="M60 58 C72 52 84 56 86 70 C80 66 74 66 66 72Z" fill="${u("noir")}"/>`;
      s += `<circle cx="86" cy="72" r="12" fill="${u("aura-v")}" class="bs-a-lueur"/><path d="M86 72 c-2 4 -2 7 0 8 c2 -1 2 -4 0 -8Z" fill="${u("venin")}" class="bs-a-goutte"/>`;
    }
    return { arriere: s + `</g>` };
  },
  massue(n, u) {
    let s = `<g class="bs-a-queue"><path d="M70 152 C50 158 34 152 28 138" fill="none" stroke="${u("membre")}" stroke-width="12" stroke-linecap="round"/>`;
    if (n === 1) s += `<ellipse cx="22" cy="128" rx="13" ry="12" fill="${u("bois")}"/><path d="M14 122 q6 -6 14 -2" fill="none" stroke="#F2C894" stroke-width="2" opacity=".7"/>`;
    else if (n === 2) s += `<ellipse cx="20" cy="126" rx="15" ry="14" fill="${u("os")}"/>` +
      [[-90], [-30], [30], [90], [150], [210]].map(([a]) => { const t = a * Math.PI / 180; return `<path d="M${20 + Math.cos(t - 0.3) * 13} ${126 + Math.sin(t - 0.3) * 12} L${20 + Math.cos(t) * 24} ${126 + Math.sin(t) * 22} L${20 + Math.cos(t + 0.3) * 13} ${126 + Math.sin(t + 0.3) * 12}Z" fill="${u("os-l")}"/>`; }).join("");
    else s += `<circle cx="18" cy="124" r="26" fill="${u("aura")}" class="bs-a-lueur" opacity=".7"/><circle cx="18" cy="124" r="16" fill="${u("fer")}"/>` +
      [0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const t = a * Math.PI / 180; return `<path d="M${18 + Math.cos(t - 0.25) * 14} ${124 + Math.sin(t - 0.25) * 14} L${18 + Math.cos(t) * 27} ${124 + Math.sin(t) * 27} L${18 + Math.cos(t + 0.25) * 14} ${124 + Math.sin(t + 0.25) * 14}Z" fill="${u("acier")}"/>`; }).join("") +
      `<circle cx="18" cy="124" r="5" fill="#FFB23B"/><circle cx="13" cy="118" r="4" fill="#fff" opacity=".6"/>`;
    return { arriere: s + `</g>` };
  },
  lezard(n, u) {
    const m = n === 3 ? "lezard" : "lezard";
    let s = `<g class="bs-a-queue"><path d="M72 146 C46 158 18 150 14 124 C12 110 22 102 30 110" fill="none" stroke="${u(m)}" stroke-width="${n === 1 ? 13 : 15}" stroke-linecap="round"/>`;
    s += `<path d="M66 144 C46 152 24 146 20 126" fill="none" stroke="#E6FFC8" stroke-width="2" opacity=".45" stroke-linecap="round"/>`;
    if (n >= 2) s += [[58, 151], [44, 152], [30, 145], [20, 132]].map(([x, y]) => `<path d="M${x - 4} ${y - 6} l4 12" stroke="#1F5A20" stroke-width="3" stroke-linecap="round" opacity=".75"/>`).join("");
    if (n === 3) s += `<g class="bs-a-flamme"><path d="M30 110 C20 96 34 88 28 74 C40 84 44 96 36 108Z" fill="${u("feu")}"/><path d="M30 106 C26 98 32 94 30 86 C36 92 37 100 33 106Z" fill="#FFF6C4"/></g><circle cx="30" cy="96" r="18" fill="${u("aura")}" class="bs-a-lueur" opacity=".8"/>`;
    return { arriere: s + `</g>` };
  },
};
function nuanceSombre() { return "#1B1424"; }

// ------------------------------------------------------------------ Visage (toutes les expressions)
// humeur : neutre, joie, douleur, surprise, peur, victoire, ko
function visage(humeur) {
  const yeux = {
    neutre: `<g class="bs-a-cligne"><ellipse cx="142" cy="112" rx="8" ry="10" fill="#fff"/><ellipse cx="164" cy="114" rx="6" ry="9" fill="#fff"/>` +
      `<circle cx="145" cy="114" r="5" fill="#16111C"/><circle cx="166" cy="116" r="4.2" fill="#16111C"/><circle cx="143" cy="111" r="1.8" fill="#fff"/><circle cx="164.5" cy="113" r="1.5" fill="#fff"/></g>`,
    joie: `<path d="M134 114 q8 -10 16 0 M158 116 q6 -9 12 0" fill="none" stroke="#16111C" stroke-width="3.2" stroke-linecap="round"/>`,
    douleur: `<path d="M136 106 l12 7 l-12 6 M170 108 l-10 7 l10 6" fill="none" stroke="#16111C" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    surprise: `<circle cx="142" cy="111" r="10" fill="#fff"/><circle cx="164" cy="113" r="8" fill="#fff"/><circle cx="143" cy="112" r="3" fill="#16111C"/><circle cx="165" cy="114" r="2.6" fill="#16111C"/>`,
    peur: `<ellipse cx="142" cy="113" rx="8" ry="10" fill="#fff"/><ellipse cx="164" cy="115" rx="6" ry="9" fill="#fff"/><circle cx="141" cy="116" r="2.6" fill="#16111C"/><circle cx="163" cy="118" r="2.2" fill="#16111C"/>` +
      `<path d="M133 100 l14 -4 M158 100 l12 2" stroke="#16111C" stroke-width="2.6" stroke-linecap="round"/>`,
    ko: `<path d="M136 106 l12 12 M148 106 l-12 12 M158 108 l10 11 M168 108 l-10 11" stroke="#16111C" stroke-width="3" stroke-linecap="round"/>`,
  };
  yeux.victoire = yeux.joie;
  const bouche = {
    neutre: `<path d="M148 134 q8 6 16 0" fill="none" stroke="#16111C" stroke-width="3" stroke-linecap="round"/>`,
    joie: `<path d="M144 131 q11 14 24 0Z" fill="#5A1A2C"/><path d="M149 137 q6 4 12 0" fill="#FF7A9A"/>`,
    douleur: `<path d="M145 136 h22 v6 h-22Z" fill="#fff" stroke="#16111C" stroke-width="2.4" stroke-linejoin="round"/><path d="M152 136 v6 M159 136 v6" stroke="#16111C" stroke-width="1.6"/>`,
    surprise: `<ellipse cx="156" cy="138" rx="5" ry="6.5" fill="#5A1A2C"/>`,
    peur: `<path d="M145 138 q3 -4 6 0 q3 4 6 0 q3 -4 6 0 q3 4 5 0" fill="none" stroke="#16111C" stroke-width="2.4" stroke-linecap="round"/>`,
    ko: `<path d="M146 136 q10 -6 20 0" fill="none" stroke="#16111C" stroke-width="2.6" stroke-linecap="round"/><path d="M156 137 q4 10 10 4 q-2 -4 -6 -5Z" fill="#FF7A9A"/>`,
  };
  bouche.victoire = `<path d="M142 130 q13 18 28 0Z" fill="#5A1A2C"/><path d="M148 138 q8 5 16 0" fill="#FF7A9A"/>`;
  const joues = `<ellipse cx="134" cy="128" rx="6" ry="3.5" fill="#FF6B8A" opacity=".35"/><ellipse cx="172" cy="130" rx="4" ry="3" fill="#FF6B8A" opacity=".3"/>`;
  const sueur = `<path d="M176 96 c-3 5 -3 8 0 9 c3 -1 3 -4 0 -9Z" fill="#9EE7FF"/>`;
  const etoiles = `<path d="M178 82 l2 5 l5 1 l-4 3 l1 5 l-4 -3 l-4 3 l1 -5 l-4 -3 l5 -1Z" fill="#FFD66B"/><path d="M120 70 l1.5 3.5 l3.5 .5 l-2.8 2.2 l.8 3.6 l-3 -2 l-3 2 l.8 -3.6 l-2.8 -2.2 l3.5 -.5Z" fill="#FFD66B"/>`;
  return Object.keys(yeux).map((h) => `<g class="bs-h bs-h-${h}"${h === humeur ? "" : ' style="display:none"'}>${yeux[h]}${bouche[h]}${h === "joie" || h === "victoire" ? joues : ""}${h === "peur" ? sueur : ""}${h === "victoire" ? etoiles : ""}</g>`).join("");
}

// ------------------------------------------------------------------ Bestiole complète
// morceaux : { tete: {id, niv}, bras: …, dos: …, pattes: …, queue: … }
// options : { taille, humeur, anime (animations au repos), sansOmbre, surbrillance: [emplacements], titre }
export function bestiole(morceaux = {}, couleur = TEINTES[0], options = {}) {
  const id = "bs" + (++compteur).toString(36);
  const u = (nom) => `url(#${id}-${nom})`;
  const { taille = 160, humeur = "neutre", anime = true, sansOmbre = false, surbrillance = [], titre = "", vue = "0 0 240 210" } = options;
  const couches = { arriere: "", loin: "", jambesLoin: "", jambes: "", devant: "", tete: "" };
  const ordre = ["queue", "dos", "pattes", "bras", "tete"];
  for (const e of ordre) {
    const m = morceaux?.[e];
    if (!m || !P[m.id]) continue;
    const r = P[m.id](Math.max(1, Math.min(3, m.niv || 1)), u, couleur);
    const marque = surbrillance.includes(e) ? ` class="bs-greffe-neuve" data-e="${e}"` : ` data-e="${e}"`;
    if (r.arriere) couches.arriere += `<g${marque}>${r.arriere}</g>`;
    if (r.loin) couches.loin += `<g${marque}>${r.loin}</g>`;
    if (r.devant) couches[e === "tete" ? "tete" : e === "pattes" ? "jambes" : "devant"] += `<g${marque}>${r.devant}</g>`;
    if (r.loin && e === "pattes") { couches.loin = couches.loin.slice(0, -(`<g${marque}>${r.loin}</g>`).length); couches.jambesLoin += `<g${marque}>${r.loin}</g>`; }
  }
  // Pattes de base si l'emplacement est vide
  const piedsNus = !morceaux?.pattes ? `<rect x="90" y="156" width="12" height="30" rx="6" fill="${u("loin")}"/><ellipse cx="99" cy="190" rx="11" ry="6" fill="${u("loin")}"/>` : "";
  const piedNu = !morceaux?.pattes ? `<rect x="127.5" y="156" width="13" height="30" rx="6.5" fill="${u("membre")}"/><ellipse cx="138" cy="190" rx="12" ry="6.5" fill="${u("membre")}"/><ellipse cx="136" cy="188" rx="6" ry="2" fill="#fff" opacity=".25"/>` : "";
  // Petits bras de base
  const brasNus = !morceaux?.bras ? `<path d="M150 156 q9 2 15 -5" fill="none" stroke="${u("membre")}" stroke-width="10" stroke-linecap="round"/><circle cx="166" cy="150" r="5.5" fill="${u("membre")}"/>` : "";
  const corps = `<g class="bs-a-corps">` +
    `<ellipse cx="116" cy="132" rx="56" ry="52" fill="${u("corps")}"/>` +
    `<ellipse cx="140" cy="150" rx="30" ry="24" fill="${u("ventre")}"/>` +
    `<ellipse cx="96" cy="100" rx="18" ry="11" fill="${u("reflet")}" transform="rotate(-24 96 100)"/>` +
    `<path d="M66 156 C76 176 104 186 130 182" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="5" stroke-linecap="round"/>` +
    couches.devant + couches.tete +
    `<g class="bs-visage">${visage(humeur)}</g>` + brasNus + `</g>`;
  const ombre = sansOmbre ? "" : `<ellipse cx="116" cy="197" rx="64" ry="9" fill="${u("ombre")}" class="bs-a-ombre"/>`;
  return `<svg class="bs-svg${anime ? " bs-anime" : ""}" viewBox="${vue}" width="${taille}" height="${Math.round(taille * +vue.split(" ")[3] / +vue.split(" ")[2])}" ${titre ? `role="img" aria-label="${titre}"` : 'aria-hidden="true"'} data-humeur="${humeur}">` +
    defs(id, couleur) + ombre + piedsNus + couches.jambesLoin + piedNu + couches.jambes + `<g transform="translate(0 -12)">` + couches.arriere + couches.loin + corps + `</g></svg>`;
}

// Change l'expression d'une bestiole déjà affichée (sans la redessiner)
export function humeur(svg, h) {
  if (!svg) return;
  svg.dataset.humeur = h;
  svg.querySelectorAll(".bs-h").forEach((g) => { g.style.display = g.classList.contains("bs-h-" + h) ? "" : "none"; });
}

// Vignette d'une pièce seule (cartes de greffe) : la pièce est dessinée sur une silhouette discrète
export function piece(id, niv, options = {}) {
  const e = { cornes: "tete", oeil: "tete", crocs: "tete", pince: "bras", griffes: "bras", tentacule: "bras", carapace: "dos", ailes: "dos", epines: "dos", lievre: "pattes", ventouses: "pattes", sabots: "pattes", dard: "queue", massue: "queue", lezard: "queue" }[id];
  // Cadrage sur la zone de la pièce (même proportions pour toutes les cartes)
  const vues = { tete: "40 0 200 150", bras: "60 50 200 150", dos: "0 10 200 150", pattes: "30 70 200 150", queue: "-10 30 200 150" };
  return bestiole({ [e]: { id, niv } }, options.couleur || "#5B5566", { taille: options.taille || 120, anime: options.anime ?? false, sansOmbre: true, humeur: "neutre", vue: options.cadre === false ? undefined : vues[e] });
}

// ------------------------------------------------------------------ Arènes (une par tranche de manches)
export const ARENES = [
  { id: "fosse", nom: "La Fosse", ciel: ["#2B2140", "#5B3A5E"], sol: ["#8A5A3C", "#4A2E22"], deco: "rochers" },
  { id: "marais", nom: "Le Marais", ciel: ["#13312E", "#2E5E4E"], sol: ["#3E6B3A", "#1E3A22"], deco: "roseaux" },
  { id: "volcan", nom: "Le Volcan", ciel: ["#2A0E14", "#7A2420"], sol: ["#3A2420", "#160C0C"], deco: "lave" },
  { id: "cristaux", nom: "La Grotte de cristal", ciel: ["#0E1834", "#24407A"], sol: ["#2A3A66", "#121A36"], deco: "cristaux" },
];
export const areneDe = (manche) => ARENES[Math.floor(Math.max(0, (manche || 1) - 1) / 2) % ARENES.length];
export function decor(arene) {
  const id = "ar" + (++compteur).toString(36);
  const a = typeof arene === "string" ? ARENES.find((x) => x.id === arene) : arene;
  let d = "";
  if (a.deco === "rochers") d = `<path d="M0 250 L40 190 L90 230 L140 170 L200 240Z" fill="#1E1630" opacity=".7"/><path d="M620 250 L690 180 L740 220 L800 160 L800 250Z" fill="#1E1630" opacity=".7"/>` +
    `<circle cx="660" cy="70" r="26" fill="#FFE4B0" opacity=".25"/>`;
  if (a.deco === "roseaux") d = Array.from({ length: 14 }, (_, i) => { const x = i < 7 ? 10 + i * 18 : 560 + (i - 7) * 34; return `<path d="M${x} 270 q6 -60 -4 -${110 + (i % 3) * 20}" fill="none" stroke="#0E2A22" stroke-width="5" stroke-linecap="round"/><ellipse cx="${x - 3}" cy="${160 - (i % 3) * 20}" rx="4" ry="12" fill="#3A2A1A"/>`; }).join("") +
    Array.from({ length: 8 }, (_, i) => `<circle cx="${80 + i * 90}" cy="${40 + (i % 3) * 30}" r="2" fill="#D6FF9A" opacity=".7" class="bs-a-luciole" style="animation-delay:${i * 0.4}s"/>`).join("");
  if (a.deco === "lave") d = `<path d="M0 220 L70 130 L120 170 L180 100 L260 220Z" fill="#160A0C"/><path d="M560 220 L640 110 L700 160 L800 90 L800 220Z" fill="#160A0C"/>` +
    `<path d="M176 104 q6 30 -4 60" fill="none" stroke="#FF6A2A" stroke-width="4" opacity=".7"/>` +
    Array.from({ length: 10 }, (_, i) => `<circle cx="${60 + i * 75}" cy="${240 - (i % 4) * 30}" r="2.4" fill="#FFB23B" class="bs-a-braise" style="animation-delay:${i * 0.35}s"/>`).join("");
  if (a.deco === "cristaux") d = [[40, 230, 40, 120], [90, 240, 26, 80], [680, 230, 44, 140], [740, 240, 28, 90], [620, 245, 20, 60]].map(([x, y, w, h]) => `<path d="M${x - w / 2} ${y} L${x - w / 4} ${y - h} L${x} ${y - h - 20} L${x + w / 4} ${y - h} L${x + w / 2} ${y}Z" fill="url(#${id}-cr)" opacity=".85"/>`).join("");
  return `<svg class="bs-decor" viewBox="0 0 800 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>` +
    `<linearGradient id="${id}-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a.ciel[0]}"/><stop offset="1" stop-color="${a.ciel[1]}"/></linearGradient>` +
    `<linearGradient id="${id}-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a.sol[0]}"/><stop offset="1" stop-color="${a.sol[1]}"/></linearGradient>` +
    `<linearGradient id="${id}-cr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CFFAFF"/><stop offset=".5" stop-color="#6FD3F0"/><stop offset="1" stop-color="#2A6FC9"/></linearGradient>` +
    `<radialGradient id="${id}-l" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="800" height="300" fill="url(#${id}-c)"/>${d}` +
    `<ellipse cx="400" cy="262" rx="420" ry="64" fill="url(#${id}-s)"/><ellipse cx="400" cy="250" rx="300" ry="34" fill="url(#${id}-l)"/></svg>`;
}
