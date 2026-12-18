// Bestioles · art : pièces d'ARMURE propres à la v4 (Écailles, Casque à cornes), niveaux 1 à 3.
// La carapace et les piques sont dans pieces-dos.js.
import { lueur, brillance, scintille } from "./materiaux.js?v=v4-1";
import { CORPS } from "./corps.js?v=v4-1";
import { cornes as cornesSeules } from "./pieces-tete.js?v=v4-1";

// Point du contour du corps, à l'angle donné (degrés), agrandi d'un facteur f
const bord = (deg, f = 1) => {
  const t = deg * Math.PI / 180;
  return [+(CORPS.cx + Math.cos(t) * CORPS.rx * f).toFixed(1), +(CORPS.cy + Math.sin(t) * CORPS.ry * f).toFixed(1)];
};

// Écailles : rangées d'écailles posées sur le dos et le flanc (découpées à la forme du corps),
// niv. 2 crête dorsale, niv. 3 écailles de dragon émeraude bordées d'or et étincelles de régénération.
export const ecailles = (n, u) => {
  const id = `${u.id}-ecailles`;
  const m = n === 1 ? "lezard" : n === 2 ? "lezard-2" : "emeraude";
  const trait = n === 3 ? "#E8C25A" : "#1E5A2A";
  let rangs = "";
  // rangées en arc qui suivent le corps, du croupion vers l'épaule ; plus de surface aux niveaux supérieurs
  const nbRangs = n === 1 ? 3 : n === 2 ? 4 : 5;
  for (let r = 0; r < nbRangs; r++) {
    const f = 1.02 - r * 0.15;
    const a0 = 150 + r * 4, a1 = n === 1 ? 250 : 272 - r * 4;
    const pas = 14 - r;
    for (let a = a0; a <= a1; a += pas) {
      const [x, y] = bord(a, f), t = (a + 90) * Math.PI / 180, R = 8.6 - r * 0.7;
      // écaille : demi-disque orienté vers l'extérieur
      const dx = Math.cos(t) * R, dy = Math.sin(t) * R, ox = Math.cos(a * Math.PI / 180) * R * 1.05, oy = Math.sin(a * Math.PI / 180) * R * 1.05;
      rangs += `<path d="M${(x - dx).toFixed(1)} ${(y - dy).toFixed(1)} Q${(x + ox * 1.6).toFixed(1)} ${(y + oy * 1.6).toFixed(1)} ${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}Z" fill="${u(m)}" stroke="${trait}" stroke-width="1.4"/>`;
      rangs += `<path d="M${(x - dx * .5 + ox * .5).toFixed(1)} ${(y - dy * .5 + oy * .5).toFixed(1)} Q${(x + ox * 1.1).toFixed(1)} ${(y + oy * 1.1).toFixed(1)} ${(x + dx * .3 + ox * .6).toFixed(1)} ${(y + dy * .3 + oy * .6).toFixed(1)}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".5"/>`;
    }
  }
  let s = `<clipPath id="${id}"><ellipse cx="${CORPS.cx}" cy="${CORPS.cy}" rx="${CORPS.rx * 1.08}" ry="${CORPS.ry * 1.08}"/></clipPath>` +
    `<g clip-path="url(#${id})">${rangs}</g>`;
  let arriere = "";
  if (n >= 2) {
    // crête dorsale : petites voiles pointues le long du haut du dos
    for (const a of n === 2 ? [205, 222, 239, 256] : [196, 211, 226, 241, 256, 270]) {
      const [x, y] = bord(a, 0.98), [tx, ty] = bord(a - 4, n === 2 ? 1.3 : 1.4), [bx, by] = bord(a + 7, 0.98);
      arriere += `<path d="M${x} ${y} L${tx} ${ty} Q${(tx + bx) / 2 + 2} ${(ty + by) / 2 + 2} ${bx} ${by}Z" fill="${u(m)}" stroke="${trait}" stroke-width="1.4" stroke-linejoin="round"/>`;
    }
  }
  if (n === 3) {
    arriere = lueur(u, 92, 110, 50, "aura-vert") + arriere;
    s += `<g class="bs-a-monte"><path d="M70 92 h7 M73.5 88.5 v7 M62 132 h6 M65 129 v6 M96 64 h6 M99 61 v6" stroke="#B8FF8A" stroke-width="2.2" stroke-linecap="round"/></g>` +
      scintille(84, 108, 3.6, "#E6FFB0", 0.2) + scintille(76, 148, 3, "#E6FFB0", 0.8);
  }
  return { arriere: arriere || undefined, devant: s };
};

// Casque à cornes : calotte qui coiffe le haut-arrière de la tête (sans cacher les yeux),
// cornes plantées dans le casque. niv. 1 cuir, niv. 2 fer riveté, niv. 3 heaume de démon à fissures de lave.
export const casque = (n, u) => {
  const id = `${u.id}-casque`;
  const [x0, y0] = bord(196, 1.06), [x1, y1] = bord(298, 1.06);
  const dome = `M${x0} ${y0} A${(CORPS.rx * 1.06).toFixed(1)} ${(CORPS.ry * 1.06).toFixed(1)} 0 0 1 ${x1} ${y1} Q${x1 - 26} ${y1 + 20} ${(x0 + x1) / 2 - 6} ${(y0 + y1) / 2 + 12} Q${x0 + 12} ${y0 + 4} ${x0} ${y0}Z`;
  const [m, bande, trait] = n === 1 ? ["cuir", "cuir-sombre", "#3A1E0C"] : n === 2 ? ["fer", "acier", "#2A303A"] : ["demon", "demon", "#120608"];
  // bordure (bandeau) le long du bas du casque
  const rebord = `M${x1} ${y1} Q${x1 - 26} ${y1 + 20} ${(x0 + x1) / 2 - 6} ${(y0 + y1) / 2 + 12} Q${x0 + 12} ${y0 + 4} ${x0} ${y0}`;
  let s = `<clipPath id="${id}"><path d="${dome}"/></clipPath>` +
    `<path d="${dome}" fill="${u(m)}" stroke="${trait}" stroke-width="2.2" stroke-linejoin="round"/>` +
    `<path d="${rebord}" fill="none" stroke="${u(bande)}" stroke-width="${n === 1 ? 7 : 8}" stroke-linecap="round"/>` +
    `<path d="${rebord}" fill="none" stroke="${trait}" stroke-width="1.4" stroke-linecap="round" opacity=".6" transform="translate(0 4)"/>` +
    // reflet du dôme
    `<g clip-path="url(#${id})"><ellipse cx="96" cy="76" rx="22" ry="8" fill="#fff" opacity="${n === 3 ? .16 : .3}" transform="rotate(-24 96 76)"/></g>`;
  if (n === 1) s += `<path d="M84 80 q10 -8 22 -10 M80 92 q12 -10 30 -14" fill="none" stroke="#2A1408" stroke-width="1.4" stroke-dasharray="3 3" opacity=".55"/>`;
  if (n >= 2) {
    // rivets sur le bandeau et crête centrale
    for (const t of [0.12, 0.3, 0.5, 0.7, 0.88]) {
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + 8 * Math.sin(t * Math.PI) + 1;
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.3" fill="${n === 3 ? "#FF7A2A" : "#D9DEE8"}"/>`;
    }
    s += `<g clip-path="url(#${id})"><path d="M74 100 Q92 64 140 60" fill="none" stroke="${trait}" stroke-width="5" opacity=".5"/><path d="M74 97 Q92 62 139 57" fill="none" stroke="#fff" stroke-width="1.6" opacity=".35"/></g>`;
  }
  if (n === 3) s += `<g clip-path="url(#${id})"><path d="M88 74 l8 10 l-4 8 M118 64 l-4 12 l8 6" fill="none" stroke="#FF8A2A" stroke-width="2.2" stroke-linecap="round" class="bs-a-lueur"/></g>` + brillance(100, 70, 4, 2, -20, 0.5);
  const c = cornesSeules(n, u);
  return { arriere: c.arriere, loin: c.loin, devant: s };
};
