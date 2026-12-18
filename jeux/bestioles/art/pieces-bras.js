// Bestioles · art : pièces des BRAS (Pinces, Griffes, Tentacules), niveaux 1 à 3.
// Bras proche : part de l'épaule (150, 156) vers l'avant (couche « devant ») ;
// bras éloigné : part de (84, 134) vers l'arrière, derrière le corps (couche « loin »).
import { tube, lueur, brillance } from "./materiaux.js?v=design-1";

const brasProche = (u, r = 8) => tube([150, 156, 162, 160, 172, 160, 180, 156], r, r - 0.5, u("membre")).svg;
const brasLoin = (u, r = 7) => tube([84, 132, 72, 126, 64, 120, 56, 112], r, r - 0.5, u("loin")).svg;

export const pince = (n, u) => {
  const pince = (x, y, k, angle, loin) => {
    const m = loin ? "chitine-l" : "chitine";
    let s = `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${k})" class="bs-a-pince">`;
    s += `<path d="M-4 4 C2 18 22 24 36 16 C26 14 16 12 8 4Z" fill="${u(m)}" class="bs-pince-bas"/>`;
    s += `<g class="bs-pince-haut"><path d="M-6 -2 C-2 -24 26 -34 44 -18 C40 -12 30 -10 22 -10 C14 -10 6 -6 2 0Z" fill="${u(m)}"/>`;
    if (!loin) s += `<path d="M2 -12 C8 -22 22 -26 34 -21" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>`;
    if (n >= 2) s += `<path d="M24 -10 l3 4 l3 -5 l3 4 l3 -5" fill="none" stroke="${loin ? "#7A1E30" : "#FFD9DE"}" stroke-width="1.8" stroke-linejoin="round"/>`;
    if (n === 3) s += `<path d="M2 -20 l-4 -12 l10 6Z M16 -28 l0 -13 l8 9Z M30 -27 l6 -11 l2 11Z" fill="${u("or")}"/>`;
    s += `</g>`;
    s += `<circle cx="-4" cy="1" r="${n === 3 ? 13 : 11}" fill="${u(m)}"/>`;
    if (n === 3) s += `<circle cx="-4" cy="1" r="13" fill="none" stroke="${loin ? "#8A5A10" : "#FFD24A"}" stroke-width="3"/><circle cx="-4" cy="1" r="4" fill="${u("or")}"/>`;
    else if (!loin) s += brillance(-8, -4, 4, 2.5, -30, 0.7);
    return s + `</g>`;
  };
  // niv. 1 petites pinces, niv. 2 grosses pinces de crabe dentelées, niv. 3 pinces blindées à piques dorées
  const k = n === 1 ? 0.62 : n === 2 ? 0.9 : 1.08;
  return {
    loin: brasLoin(u) + pince(56, 112, k * 0.9, -150, true) + (n === 3 ? lueur(u, 40, 100, 20, "aura-feu") : ""),
    devant: `<g class="bs-bras-proche">${brasProche(u)}${pince(184, 154, k, -6, false)}${n === 3 ? lueur(u, 205, 146, 24, "aura-feu") : ""}</g>`,
  };
};

export const griffes = (n, u) => {
  // niv. 1 courtes griffes d'ivoire, niv. 2 longues griffes recourbées, niv. 3 griffes rouges incandescentes
  const L = n === 1 ? 9 : n === 2 ? 18 : 28, m = n === 3 ? "griffe-rouge" : "ivoire";
  const main = (x, y, angle, loin) => {
    let s = `<g transform="translate(${x} ${y}) rotate(${angle})">`;
    for (const [dy, a] of [[-7, -22], [0, 0], [7, 22]]) {
      const t = a * Math.PI / 180, ex = Math.cos(t) * (L + 8), ey = Math.sin(t) * (L + 8) + dy;
      s += `<path d="M4 ${dy - 4} Q${ex * 0.7} ${ey - 6} ${ex} ${ey + 3} Q${ex * 0.55} ${ey + 1} 4 ${dy + 4}Z" fill="${loin ? u(n === 3 ? "chitine-l" : "ivoire-l") : u(m)}"/>`;
      if (!loin) s += `<path d="M7 ${dy - 2} Q${ex * 0.6} ${ey - 4} ${ex * 0.92} ${ey + 1}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".85"/>`;
    }
    s += `<ellipse cx="0" cy="0" rx="13" ry="15" fill="${loin ? u("loin") : u("membre")}"/>`;
    if (!loin) s += `<path d="M-6 -10 q8 -4 13 2" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2.4" stroke-linecap="round"/>`;
    return s + `</g>`;
  };
  return {
    loin: brasLoin(u) + main(52, 108, -150, true),
    devant: `<g class="bs-bras-proche">${brasProche(u)}${main(184, 154, -4, false)}` +
      (n === 3 ? lueur(u, 214, 152, 24, "aura-rouge") + `<path d="M198 138 l26 -4 M200 156 l30 0 M198 172 l26 6" stroke="#FFD0B0" stroke-width="1.4" opacity=".85" class="bs-a-lueur"/>` : "") + `</g>`,
  };
};

export const tentacule = (n, u) => {
  const tenta = (pts, r0, r1, loin, classe, ventouses) => {
    const t = tube(pts, r0, r1, u(loin ? "tenta-l" : "tenta"));
    let s = `<g class="${classe}">${t.svg}`;
    if (ventouses && !loin) for (let i = 2; i <= 8; i++) { const [px, py] = t.B(i / 10); const r = (r0 + (r1 - r0) * i / 10) * 0.42; s += `<circle cx="${px.toFixed(1)}" cy="${(py + r * 1.3).toFixed(1)}" r="${r.toFixed(1)}" fill="${u("ventouse")}"/><circle cx="${px.toFixed(1)}" cy="${(py + r * 1.3).toFixed(1)}" r="${(r * 0.45).toFixed(1)}" fill="#B03E72"/>`; }
    if (n === 3) { const [px, py] = t.B(1); s += lueur(u, px, py, 12, "aura-violet") + `<circle cx="${px}" cy="${py}" r="4" fill="#F7E6FF"/>`; }
    return s + `</g>`;
  };
  // niv. 1 un tentacule fin, niv. 2 deux tentacules épais à ventouses, niv. 3 « kraken » à pointes lumineuses
  const ep = n === 1 ? [6, 3] : n === 2 ? [9, 4] : [10, 4.5];
  let devant = tenta([150, 158, 176, 160, 196, 184, 214, 166], ep[0], ep[1], false, "bs-a-tenta", true);
  if (n >= 2) devant += tenta([148, 164, 166, 182, 186, 196, 202, 186], ep[0] * 0.9, ep[1], false, "bs-a-tenta2", true);
  if (n === 3) devant = tenta([152, 150, 178, 140, 202, 144, 212, 124], ep[0] * 0.85, ep[1], false, "bs-a-tenta2", true) + devant;
  let loin = tenta([84, 134, 62, 128, 46, 108, 36, 118], ep[0] * 0.9, ep[1], true, "bs-a-tenta2", false);
  if (n >= 2) loin += tenta([86, 146, 62, 152, 44, 140, 30, 150], ep[0] * 0.8, ep[1], true, "bs-a-tenta", false);
  return { loin, devant: `<g class="bs-bras-proche">${devant}</g>` };
};
