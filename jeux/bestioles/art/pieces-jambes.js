// Bestioles · art : pièces des JAMBES (Pattes de lièvre, Ventouses, Sabots), niveaux 1 à 3.
// Ancrage : jambe éloignée centrée en x = 98, jambe proche en x = 136, pieds au sol vers y = 192-199.
import { jambe } from "./corps.js?v=design-1";
import { effile, lueur, brillance } from "./materiaux.js?v=design-1";

export const lievre = (n, u) => {
  // pieds de lièvre puissants : niv. 2 touffes de fourrure, niv. 3 chevillères dorées et traits de vitesse
  const pied = (x, loin) => {
    const L = n === 1 ? 26 : n === 2 ? 34 : 38;
    let s = jambe(u, x, loin);
    if (n >= 2) s += `<path d="M${x - 11} 176 q4 -8 11 -6 q7 -5 12 2 q3 6 -2 9 h-17 q-6 -2 -4 -5Z" fill="${u("fourrure")}"/>`;
    s += `<path d="M${x - 12} 196 C${x - 12} 182 ${x + L - 10} 180 ${x + L} 189 C${x + L + 4} 197 ${x} 200 ${x - 12} 196Z" fill="${u(loin ? "ivoire-l" : "fourrure")}"/>`;
    if (!loin) s += `<path d="M${x - 6} 187 C${x + 6} 184 ${x + L - 12} 184 ${x + L - 5} 188" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` + [0, 1, 2].map((i) => `<path d="M${x + L - 6 - i * 6} 191 l2 5" stroke="#C99A6A" stroke-width="1.6" stroke-linecap="round"/>`).join("");
    if (n === 3) s += `<rect x="${x - 9}" y="170" width="18" height="6" rx="3" fill="${u("or")}"/>`;
    return s;
  };
  return {
    loin: pied(98, true),
    devant: pied(136, false) + (n === 3 ? `<g class="bs-a-vitesse"><path d="M84 182 h-22 M80 190 h-30 M84 197 h-16" stroke="#FFE27A" stroke-width="3" stroke-linecap="round"/></g>` : ""),
  };
};

export const ventouses = (n, u) => {
  // pieds souples terminés par des orteils-tentacules, ventouses tournées vers nous
  const pied = (x, loin) => {
    let s = jambe(u, x, loin, { hauteur: 38 });
    const orteils = n === 1 ? [[0, 0, 1]] : n === 2 ? [[-12, -1, 0.85], [13, 0, 0.9]] : [[-18, -2, 0.8], [1, 1, 0.95], [20, -1, 0.85]];
    for (const [dx, dy, k] of orteils) {
      const cx = x + dx, cy = 191 + dy, rx = 17 * k, ry = 9 * k;
      s += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${u(loin ? "tenta-l" : "tenta")}"/>`;
      if (!loin) {
        const nb = n === 1 ? 3 : 2;
        for (let i = 0; i < nb; i++) { const vx = cx - rx * 0.5 + (i + 0.5) * (rx / nb), vr = ry * 0.46; s += `<circle cx="${vx.toFixed(1)}" cy="${(cy + 1).toFixed(1)}" r="${vr.toFixed(1)}" fill="${u("ventouse")}"/><circle cx="${vx.toFixed(1)}" cy="${(cy + 1).toFixed(1)}" r="${(vr * 0.45).toFixed(1)}" fill="#A8326A"/>`; }
        s += `<path d="M${cx - rx * 0.7} ${cy - ry * 0.55} q${rx * 0.6} ${-ry * 0.5} ${rx * 1.2} -1" fill="none" stroke="#fff" stroke-width="1.8" opacity=".6" stroke-linecap="round"/>`;
      }
    }
    if (n === 3 && !loin) s = lueur(u, x, 190, 22, "aura-violet") + s;
    return s;
  };
  return { loin: pied(98, true), devant: pied(136, false) };
};

export const sabots = (n, u) => {
  // sabots denses : niv. 2 fers cloutés, niv. 3 jambières d'acier, piques et étincelles
  const pied = (x, loin) => {
    const w = n === 1 ? 26 : n === 2 ? 30 : 34, h = n === 1 ? 20 : n === 2 ? 22 : 26, lj = n === 3 ? 20 : 16;
    let s = "";
    if (n === 3) s += `<path d="M${x - 12} 150 h24 l-2 ${46 - h} h-20Z" fill="${u("fer")}"/><path d="M${x - 8} 156 v${36 - h} M${x + 8} 156 v${36 - h}" stroke="#56606F" stroke-width="1.6"/>` +
      effile(x - 12, 166, 9, x - 26, 158, x - 20, 166, u("acier"), { reflet: false }) + effile(x + 12, 166, 9, x + 26, 158, x + 20, 166, u("acier"), { reflet: false });
    else s += jambe(u, x, loin, { hauteur: 50 - h, largeur: lj });
    if (n === 1) s += `<path d="M${x - 11} ${198 - h} q3 -7 7 -2 q3 -7 7 -1 q4 -6 8 1 q3 0 1 3Z" fill="${u("loin")}"/>`;
    s += `<path d="M${x - w / 2} 199 L${x - w / 2 + 4} ${199 - h} Q${x} ${194 - h} ${x + w / 2 - 4} ${199 - h} L${x + w / 2} 199 Q${x} 202 ${x - w / 2} 199Z" fill="${u("sabot")}"/>`;
    s += `<path d="M${x + 2} ${200 - h * 0.5} L${x + 3} 199" stroke="#120806" stroke-width="2.6" stroke-linecap="round"/>`;
    if (!loin) s += `<path d="M${x - w / 2 + 6} ${201 - h} Q${x - 2} ${197 - h} ${x + w / 2 - 8} ${200 - h}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2.4" stroke-linecap="round"/>` + brillance(x - w / 4, 199 - h * 0.55, 3, 5, 0, 0.35);
    if (n >= 2) {
      s += `<path d="M${x - w / 2 - 2} 197 Q${x} 203 ${x + w / 2 + 2} 197 L${x + w / 2 + 2} 201 Q${x} 207 ${x - w / 2 - 2} 201Z" fill="${u("fer")}"/>`;
      s += [-0.35, -0.12, 0.12, 0.35].map((k) => `<circle cx="${(x + k * w).toFixed(1)}" cy="${(201 + Math.abs(k) * -4).toFixed(1)}" r="1.5" fill="#3A404C"/>`).join("");
    }
    if (n === 3 && !loin) s += `<g class="bs-a-etincelle"><path d="M${x + 22} 196 l9 -7 M${x + 24} 201 l12 0 M${x - 22} 196 l-9 -7 M${x - 24} 201 l-11 0" stroke="#FFD24A" stroke-width="2.8" stroke-linecap="round"/></g>`;
    return s;
  };
  return { loin: pied(98, true), devant: pied(136, false) };
};
