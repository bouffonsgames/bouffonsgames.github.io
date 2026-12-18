// Bestioles · art : pièces du DOS (Carapace, Ailes, Piques), niveaux 1 à 3.
// Ancrage : le dos (autour de (96, 86)) ; carapace par-dessus le corps (« devant »),
// ailes et piques derrière (« arriere ») pour ne jamais passer devant les yeux.
import { effile, lueur, brillance, scintille } from "./materiaux.js?v=design-1";

export const carapace = (n, u) => {
  // carapace de tortue en dôme qui épouse le dos : bord épais, écailles hexagonales, reflet
  // Forme : croissant entre le contour du corps agrandi et une courbe intérieure (le corps reste visible devant)
  const k = n === 1 ? 1.07 : n === 2 ? 1.13 : 1.16, cx = 118, cy = 120, rx = 56 * k, ry = 52 * k;
  const pt = (deg, f = 1) => { const t = deg * Math.PI / 180; return [(cx + Math.cos(t) * rx * f).toFixed(1), (cy + Math.sin(t) * ry * f).toFixed(1)]; };
  const a0 = n === 1 ? 152 : 146, a1 = n === 1 ? 262 : 270;
  const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
  const forme = `M${x0} ${y0} A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${x1} ${y1} C${+x1 + 16} ${+y1 + 34} ${(+x0 + 58).toFixed(1)} ${(+y0 + 4).toFixed(1)} ${(+x0 + 18).toFixed(1)} ${(+y0 + 8).toFixed(1)}Z`;
  const id = `${u.id}-cara`;
  const [m, mSombre, trait] = n === 3 ? ["bronze", "bronze", "#5A2E06"] : ["tortue", "tortue-sombre", "#123A1E"];
  // écailles : rangée extérieure (le long du bord) et rangée intérieure
  const ecailles = [];
  const pas = n === 1 ? 4 : 5;
  for (let i = 0; i < pas; i++) {
    const d0 = a0 + (i / pas) * (a1 - a0), d1 = a0 + ((i + 1) / pas) * (a1 - a0), dm = (d0 + d1) / 2;
    const p = [pt(d0, 1.02), pt(dm, 1.04), pt(d1, 1.02), pt(d1, 0.8), pt(dm, 0.78), pt(d0, 0.8)];
    ecailles.push(`<path d="M${p.map((q) => q.join(" ")).join(" L")}Z" fill="${u(m)}" stroke="${trait}" stroke-width="2.4" stroke-linejoin="round"/>`);
  }
  for (let i = 0; i < pas - 1; i++) {
    const d0 = a0 + ((i + 0.5) / pas) * (a1 - a0), d1 = a0 + ((i + 1.5) / pas) * (a1 - a0), dm = (d0 + d1) / 2;
    const p = [pt(d0, 0.8), pt(dm, 0.78), pt(d1, 0.8), pt(d1, 0.5), pt(dm, 0.46), pt(d0, 0.5)];
    ecailles.push(`<path d="M${p.map((q) => q.join(" ")).join(" L")}Z" fill="${u(i % 2 ? mSombre : m)}" stroke="${trait}" stroke-width="2.4" stroke-linejoin="round"/>`);
  }
  let s = `<clipPath id="${id}"><path d="${forme}"/></clipPath>` +
    `<path d="${forme}" fill="${u(mSombre)}"/>` + `<g clip-path="url(#${id})">${ecailles.join("")}</g>` +
    `<path d="${forme}" fill="none" stroke="${trait}" stroke-width="3" stroke-linejoin="round"/>`;
  // bord clair de la carapace (côté ventre) et reflet sur le dôme
  const [rx0, ry0] = pt(a0 + 14, 0.96), [rx1, ry1] = pt(a0 + 62, 0.96);
  s += `<path d="M${rx0} ${ry0} A${(rx * 0.96).toFixed(1)} ${(ry * 0.96).toFixed(1)} 0 0 1 ${rx1} ${ry1}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3.4" stroke-linecap="round"/>`;
  if (n >= 2) {
    // bosses cornées le long de l'arête du dôme
    for (const d of n === 2 ? [180, 205, 230, 255] : []) { const [bx, by] = pt(d, 1.0); s += `<ellipse cx="${bx}" cy="${by}" rx="5.4" ry="4.4" fill="${u("os-sombre")}"/><ellipse cx="${+bx - 1.5}" cy="${+by - 1.5}" rx="1.8" ry="1.1" fill="#fff" opacity=".8"/>`; }
  }
  if (n === 3) {
    // forteresse : piques d'acier, joints lumineux, cristal au centre
    let pics = "";
    for (const d of [168, 192, 216, 240, 262]) {
      const [bx, by] = pt(d, 0.98), [tx, ty] = pt(d, 1.34), t = d * Math.PI / 180, nx = -Math.sin(t) * 6.5, ny = Math.cos(t) * 6.5;
      pics += `<path d="M${(+bx - nx).toFixed(1)} ${(+by - ny).toFixed(1)} L${tx} ${ty} L${(+bx + nx).toFixed(1)} ${(+by + ny).toFixed(1)}Z" fill="${u("acier")}"/>`;
    }
    const [gx, gy] = pt(208, 0.64);
    return {
      arriere: lueur(u, 92, 98, 52, "aura-or") + pics,
      devant: s + `<g clip-path="url(#${id})"><path d="${forme}" fill="none" stroke="#FFC23A" stroke-width="1.4" opacity=".9" class="bs-a-lueur"/></g>` +
        `<circle cx="${gx}" cy="${gy}" r="11" fill="${u("aura-bleu")}" class="bs-a-lueur"/><circle cx="${gx}" cy="${gy}" r="6.5" fill="${u("cristal")}"/>` + brillance(+gx - 2, +gy - 3, 2.4, 1.5, 0, 0.9),
    };
  }
  return { devant: s };
};

export const ailes = (n, u) => {
  // ailes irisées (lavande, rose, cyan) avec nervures ; niv. 3 grandes ailes de tempête scintillantes
  const aile = (ox, oy, k, angle, loin, classe) => {
    const m = loin ? "iris-aile-l" : n === 3 ? "iris-aile-3" : "iris-aile";
    let s = `<g transform="translate(${ox} ${oy}) rotate(${angle}) scale(${k})"><g class="${classe}">`;
    // aile haute
    s += `<path d="M0 0 C-4 -30 -26 -58 -60 -62 C-76 -62 -82 -50 -72 -38 C-60 -22 -30 -6 0 0Z" fill="${u(m)}"/>`;
    // aile basse (niv. 2 et 3)
    if (n >= 2) s += `<path d="M-4 2 C-24 0 -48 6 -60 18 C-64 26 -56 32 -46 28 C-30 22 -14 12 -4 2Z" fill="${u(m)}" opacity=".9"/>`;
    if (n >= 2) s += `<path d="M0 0 C-10 -24 -30 -46 -58 -56 M-14 -10 C-28 -22 -44 -32 -66 -40 M-24 -24 C-30 -36 -40 -48 -48 -58 M-6 2 C-24 6 -40 12 -54 22" fill="none" stroke="${n === 3 ? "#FFFFFF" : "#8A6FE0"}" stroke-width="1.4" opacity=".7"/>`;
    s += `<path d="M-60 -60 C-72 -58 -78 -50 -70 -40" fill="none" stroke="#fff" stroke-width="2.4" opacity=".85" stroke-linecap="round"/>`;
    if (n === 3 && !loin) s += `<path d="M0 0 C-4 -30 -26 -58 -60 -62 C-76 -62 -82 -50 -72 -38" fill="none" stroke="#FFB8F0" stroke-width="2" opacity=".9"/>` +
      lueur(u, -40, -30, 36, "aura-rose") + scintille(-50, -50, 5, "#fff", 0) + scintille(-28, -38, 4, "#fff", 0.3) + scintille(-62, -28, 4.5, "#fff", 0.6) + scintille(-36, 18, 3.5, "#fff", 0.9);
    return s + `</g></g>`;
  };
  const k = n === 1 ? 0.62 : n === 2 ? 0.86 : 1.04;
  return { arriere: aile(108, 82, k, 8, true, "bs-a-aile2") + aile(96, 88, k, -8, false, "bs-a-aile") };
};

export const epines = (n, u) => {
  // piques le long du dos : niv. 1 trois piques d'os, niv. 2 rangée de cinq piques sombres, niv. 3 éventail de cristal
  const m = n === 3 ? "cristal" : n === 2 ? "os-sombre" : "ivoire";
  const nb = n === 1 ? 4 : n === 2 ? 5 : 7, L = n === 1 ? 24 : n === 2 ? 32 : 36;
  let s = n === 3 ? lueur(u, 84, 82, 48, "aura-bleu") : "";
  for (let i = 0; i < nb; i++) {
    const a = -170 + (i / Math.max(1, nb - 1)) * 96, t = a * Math.PI / 180;
    const cx = 118 + Math.cos(t) * 50, cy = 120 + Math.sin(t) * 46;
    const lg = L * (0.8 + 0.35 * Math.sin((i / Math.max(1, nb - 1)) * Math.PI));
    s += effile(cx, cy, n === 1 ? 13 : n === 3 ? 15 : 14, cx + Math.cos(t) * lg, cy + Math.sin(t) * lg, cx + Math.cos(t + 0.25) * lg * 0.6, cy + Math.sin(t + 0.25) * lg * 0.6, u(m), { finesse: 1 });
  }
  if (n === 3) s += scintille(60, 70, 4, "#fff", 0.2) + scintille(104, 48, 3.5, "#fff", 0.7);
  return { arriere: s };
};
