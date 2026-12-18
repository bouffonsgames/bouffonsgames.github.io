// Bestioles · art : couleurs des joueurs, matières (dégradés SVG) et outils de dessin partagés.
// Chaque image SVG reçoit un identifiant unique ; u(nom) renvoie l'url d'une matière de cette image.

let compteur = 0;
export const nouvelId = (prefixe = "bs") => prefixe + (++compteur).toString(36);

// ------------------------------------------------------------------ Couleurs
function rgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
function hexa([r, g, b]) {
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
// Éclaircit (t > 0) ou assombrit (t < 0) vers un violet très sombre plutôt que vers le gris
export function nuance(hex, t) {
  const c = rgb(hex);
  const cible = t > 0 ? [255, 250, 245] : [30, 12, 40];
  const k = Math.abs(t);
  return hexa(c.map((v, i) => v + (cible[i] - v) * k));
}

// Les 8 couleurs de joueurs du guide de direction artistique (corps seulement : les pièces gardent leurs matières)
export const TEINTES = ["#FF654F", "#4C91FF", "#FFC247", "#55CC82", "#A879F7", "#F16CBA", "#35C9DA", "#FF9B42"];
export const NOMS_TEINTES = ["Corail", "Bleu électrique", "Jaune solaire", "Vert menthe", "Violet", "Rose", "Turquoise", "Ambre"];
export const TEINTE_SAUVAGE = "#8E7F92";
export const teinte = (i) => (i < 0 ? TEINTE_SAUVAGE : TEINTES[((i % TEINTES.length) + TEINTES.length) % TEINTES.length]);

// ------------------------------------------------------------------ Matières
export function defs(id, c) {
  const arrets = (a) => a.map(([o, col, op = 1]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${op}"/>`).join("");
  const L = (nom, a, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}-${nom}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${arrets(a)}</linearGradient>`;
  const R = (nom, a, cx = 0.35, cy = 0.3, r = 0.8) => `<radialGradient id="${id}-${nom}" cx="${cx}" cy="${cy}" r="${r}">${arrets(a)}</radialGradient>`;
  return `<defs>
    ${R("corps", [[0, nuance(c, 0.45)], [0.36, nuance(c, 0.1)], [0.76, c], [1, nuance(c, -0.45)]], 0.34, 0.27, 0.86)}
    ${R("ventre", [[0, nuance(c, 0.55), 0.95], [1, nuance(c, 0.3), 0]], 0.5, 0.42, 0.62)}
    ${R("membre", [[0, nuance(c, 0.32)], [0.6, c], [1, nuance(c, -0.4)]], 0.35, 0.3, 0.9)}
    ${R("loin", [[0, nuance(c, -0.12)], [1, nuance(c, -0.55)]], 0.35, 0.3, 0.9)}
    ${R("tache", [[0, nuance(c, -0.3), 0.75], [1, nuance(c, -0.2), 0.35]], 0.5, 0.5, 0.6)}
    ${R("ombre-sol", [[0, "#000", 0.42], [1, "#000", 0]], 0.5, 0.5, 0.5)}
    ${R("reflet", [[0, "#fff", 0.85], [1, "#fff", 0]], 0.5, 0.5, 0.5)}
    ${R("oeil", [[0, "#FFFFFF"], [0.7, "#F3EEF6"], [1, "#C9BFD6"]], 0.45, 0.4, 0.7)}
    ${R("iris", [[0, "#8A4B2A"], [0.55, "#4A2412"], [1, "#1E0C06"]], 0.4, 0.35, 0.75)}
    ${R("bouche", [[0, "#9E1F35"], [1, "#4A0A1C"]], 0.5, 0.3, 0.8)}
    ${L("ivoire", [[0, "#FFF8E8"], [0.45, "#F1DDB8"], [1, "#B9966A"]], 0, 0, 1, 1)}
    ${L("ivoire-l", [[0, "#D8C29C"], [1, "#8E7354"]], 0, 0, 1, 1)}
    ${L("os-sombre", [[0, "#E9D7B8"], [0.55, "#9A7A58"], [1, "#4A3424"]], 0, 0, 1, 1)}
    ${L("demon", [[0, "#5A1420"], [0.55, "#2E0A14"], [1, "#12040A"]], 0, 0, 1, 1)}
    ${L("magma", [[0, "#FFF1A0"], [0.45, "#FF9A1F"], [1, "#E8261C"]])}
    ${L("griffe-rouge", [[0, "#FFE0C8"], [0.35, "#FF6A3A"], [1, "#9A1414"]], 0, 0, 1, 1)}
    ${R("chitine", [[0, "#FF8C8C"], [0.35, "#E8344A"], [0.8, "#A31432"], [1, "#5C0A22"]], 0.3, 0.25, 0.9)}
    ${R("chitine-l", [[0, "#B8314A"], [1, "#4A0A1E"]], 0.3, 0.25, 0.9)}
    ${R("or", [[0, "#FFF6C2"], [0.4, "#FFD24A"], [0.8, "#D98E12"], [1, "#8A4E06"]], 0.3, 0.25, 0.9)}
    ${R("acier", [[0, "#FFFFFF"], [0.35, "#D5DEEA"], [0.8, "#7C8AA0"], [1, "#3E4658"]], 0.3, 0.25, 0.9)}
    ${R("tenta", [[0, "#E7C8FF"], [0.4, "#B276FF"], [0.85, "#6E30C8"], [1, "#3E1680"]], 0.3, 0.25, 0.9)}
    ${R("tenta-l", [[0, "#8E55D8"], [1, "#2E0E66"]], 0.3, 0.25, 0.9)}
    ${R("ventouse", [[0, "#FFE4EE"], [0.6, "#FF9CC2"], [1, "#D9558A"]], 0.4, 0.35, 0.8)}
    ${R("tortue", [[0, "#C8F5B0"], [0.35, "#6ACB5A"], [0.8, "#2E7A3A"], [1, "#143E22"]], 0.3, 0.25, 0.9)}
    ${R("tortue-sombre", [[0, "#7FB86A"], [0.5, "#3E7A3A"], [1, "#15301A"]], 0.3, 0.25, 0.9)}
    ${R("bronze", [[0, "#FFF0B8"], [0.35, "#F2B33A"], [0.8, "#A9600F"], [1, "#5A2E06"]], 0.3, 0.25, 0.9)}
    ${L("iris-aile", [[0, "#FFFFFF", 0.95], [0.4, "#E8D6FF", 0.82], [0.75, "#C9A8FF", 0.7], [1, "#7EE6F5", 0.6]], 0, 0, 1, 1)}
    ${L("iris-aile-l", [[0, "#E6DAFF", 0.72], [1, "#8F7DE0", 0.45]], 0, 0, 1, 1)}
    ${L("iris-aile-3", [[0, "#FFFFFF", 0.96], [0.3, "#FFC6EC", 0.85], [0.65, "#B98AFF", 0.8], [1, "#5FD4FF", 0.75]], 0, 0, 1, 1)}
    ${L("cristal", [[0, "#F0FFFF"], [0.45, "#7EEAF7"], [1, "#2E7FE0"]], 0, 0, 1, 1)}
    ${L("cristal-violet", [[0, "#FBF0FF"], [0.45, "#C79AFF"], [1, "#6A2ED8"]], 0, 0, 1, 1)}
    ${R("fourrure", [[0, "#FFFFFF"], [0.6, "#FFF1DE"], [1, "#D9B994"]], 0.35, 0.3, 0.9)}
    ${R("sabot", [[0, "#9A7A62"], [0.6, "#54382A"], [1, "#22140E"]], 0.35, 0.25, 0.9)}
    ${R("fer", [[0, "#FFFFFF"], [0.4, "#C2CAD6"], [1, "#56606F"]], 0.35, 0.25, 0.9)}
    ${R("abeille", [[0, "#FFF4A8"], [0.4, "#FFCE1F"], [0.85, "#E08E06"], [1, "#9A5400"]], 0.3, 0.25, 0.9)}
    ${R("noir", [[0, "#6E5A4A"], [0.5, "#3A2A22"], [1, "#160E0A"]], 0.3, 0.25, 0.9)}
    ${R("venin", [[0, "#F4FFB0"], [0.6, "#9BEA3A"], [1, "#3E9A18"]], 0.4, 0.35, 0.8)}
    ${L("croc-venin", [[0, "#FFF8E8"], [0.45, "#D9F59A"], [1, "#3EAA24"]])}
    ${R("masse", [[0, "#B07A54"], [0.5, "#6A3E24"], [1, "#2A140A"]], 0.3, 0.25, 0.9)}
    ${L("cuir", [[0, "#C98A52"], [0.5, "#8A5228"], [1, "#4A2810"]], 0, 0, 0.4, 1)}
    ${L("cuir-sombre", [[0, "#6A3A18"], [1, "#3A1E0C"]], 0, 0, 0, 1)}
    ${R("lezard", [[0, "#E6FFAA"], [0.45, "#6ED84A"], [1, "#1E6E2A"]], 0.3, 0.25, 0.9)}
    ${R("lezard-2", [[0, "#C6FF9A"], [0.45, "#3EB85A"], [1, "#0E5A30"]], 0.3, 0.25, 0.9)}
    ${R("emeraude", [[0, "#F0FFD0"], [0.4, "#7CF25A"], [0.8, "#18A050"], [1, "#065A2E"]], 0.3, 0.25, 0.9)}
    ${R("aura-or", [[0, "#FFE27A", 0.9], [0.45, "#FFB52E", 0.4], [1, "#FF8A1E", 0]], 0.5, 0.5, 0.5)}
    ${R("aura-feu", [[0, "#FFD05A", 0.9], [0.5, "#FF5A1E", 0.4], [1, "#E8201A", 0]], 0.5, 0.5, 0.5)}
    ${R("aura-rouge", [[0, "#FFB08A", 0.9], [0.5, "#FF3A2A", 0.4], [1, "#C8101A", 0]], 0.5, 0.5, 0.5)}
    ${R("aura-vert", [[0, "#D9FF8A", 0.9], [0.5, "#6EE03A", 0.35], [1, "#3EA81E", 0]], 0.5, 0.5, 0.5)}
    ${R("aura-bleu", [[0, "#C6F4FF", 0.9], [0.5, "#4FB8FF", 0.35], [1, "#2E6BFF", 0]], 0.5, 0.5, 0.5)}
    ${R("aura-violet", [[0, "#F0D6FF", 0.9], [0.5, "#B36BFF", 0.35], [1, "#7A2EFF", 0]], 0.5, 0.5, 0.5)}
    ${R("aura-rose", [[0, "#FFE0F2", 0.9], [0.5, "#FF8AD0", 0.35], [1, "#C84AFF", 0]], 0.5, 0.5, 0.5)}
  </defs>`;
}

// ------------------------------------------------------------------ Outils de dessin
// Petit reflet brillant
export const brillance = (x, y, rx, ry, angle = -30, op = 0.75) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity="${op}" transform="rotate(${angle} ${x} ${y})"/>`;
// Halo lumineux (dégradé radial, pas de filtre coûteux)
export const lueur = (u, x, y, r, couleur = "aura-or", classe = "bs-a-lueur") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${u(couleur)}" class="${classe}"/>`;
// Étoile à 5 branches
export const etoile = (x, y, r, fill, extra = "") => {
  const p = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; p.push(`${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`); }
  return `<path d="M${p.join(" L")}Z" fill="${fill}" ${extra}/>`;
};
// Scintillement à 4 branches
export const scintille = (x, y, r, fill = "#fff", delai = 0) => `<path d="M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${fill}" class="bs-a-scintille" style="animation-delay:${delai}s"/>`;

// Forme effilée courbe (corne, griffe, pique, dard) : base (x, y) de largeur w, pointe (tx, ty), courbure (cx, cy)
export function effile(x, y, w, tx, ty, cx, cy, fill, { anneaux = 0, couleurAnneau = "#9A7A50", reflet = true, finesse = 0.95 } = {}) {
  const pt = (t) => [(1 - t) ** 2 * x + 2 * (1 - t) * t * cx + t * t * tx, (1 - t) ** 2 * y + 2 * (1 - t) * t * cy + t * t * ty];
  const dir = (t) => { const [a, b] = pt(Math.max(0, t - 0.01)), [c, d] = pt(Math.min(1, t + 0.01)); const L = Math.hypot(c - a, d - b) || 1; return [(c - a) / L, (d - b) / L]; };
  const g = [], dr = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, [px, py] = pt(t), [dx, dy] = dir(t), demi = (w / 2) * (1 - t) ** finesse;
    g.push(`${(px - dy * demi).toFixed(1)} ${(py + dx * demi).toFixed(1)}`); dr.push(`${(px + dy * demi).toFixed(1)} ${(py - dx * demi).toFixed(1)}`);
  }
  let s = `<path d="M${g.join(" L")} L${dr.reverse().join(" L")}Z" fill="${fill}"/>`;
  for (let i = 1; i <= anneaux; i++) {
    const t = i / (anneaux + 1.4), [px, py] = pt(t), [dx, dy] = dir(t), demi = (w / 2) * (1 - t) ** finesse * 0.96;
    s += `<path d="M${(px - dy * demi).toFixed(1)} ${(py + dx * demi).toFixed(1)} Q${(px + dx * 4).toFixed(1)} ${(py + dy * 4).toFixed(1)} ${(px + dy * demi).toFixed(1)} ${(py - dx * demi).toFixed(1)}" fill="none" stroke="${couleurAnneau}" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>`;
  }
  if (reflet) {
    const pts = [0.12, 0.35, 0.6].map((t) => { const [px, py] = pt(t), [dx, dy] = dir(t), demi = (w / 2) * (1 - t) ** finesse * 0.45; return `${(px - dy * demi).toFixed(1)} ${(py + dx * demi).toFixed(1)}`; });
    s += `<path d="M${pts.join(" L")}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return s;
}

// Tube courbe (bras, queue, tentacule) : suite de cercles qui se chevauchent, donne un volume doux.
// points : courbe de Bézier cubique [x0,y0,x1,y1,x2,y2,x3,y3] ; renvoie { svg, B } (B(t) = point de la courbe)
export function tube(points, r0, r1, fill, { pas = 2.2, reflet = true } = {}) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = points;
  const B = (t) => [
    (1 - t) ** 3 * x0 + 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3 * x3,
    (1 - t) ** 3 * y0 + 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3 * y3,
  ];
  let long = 0, prec = B(0);
  for (let i = 1; i <= 20; i++) { const p = B(i / 20); long += Math.hypot(p[0] - prec[0], p[1] - prec[1]); prec = p; }
  const n = Math.max(4, Math.round(long / pas));
  let s = "";
  for (let i = 0; i <= n; i++) { const t = i / n, [px, py] = B(t), r = r0 + (r1 - r0) * t; s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}"/>`; }
  if (reflet) {
    const pts = [];
    for (let i = 1; i <= 8; i++) { const t = i / 9, [px, py] = B(t), r = r0 + (r1 - r0) * t; pts.push(`${(px - r * 0.35).toFixed(1)} ${(py - r * 0.45).toFixed(1)}`); }
    s += `<path d="M${pts.join(" L")}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="${Math.max(1.4, Math.min(r0, r1) * 0.35).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return { svg: s, B };
}
