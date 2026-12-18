// Bestioles · art : pièces de la TÊTE (Cornes, Troisième œil, Crocs), niveaux 1 à 3.
// Chaque fonction (niveau, u) renvoie les couches à dessiner : loin (derrière le corps), tete (par-dessus le visage).
import { effile, lueur } from "./materiaux.js?v=design-1";

export const cornes = (n, u) => {
  if (n === 1) return {
    // deux petites cornes d'ivoire, courtes et pointues
    loin: effile(100, 80, 16, 92, 54, 92, 68, u("ivoire-l")) + effile(136, 76, 18, 146, 48, 134, 60, u("ivoire")),
  };
  if (n === 2) return {
    // grandes cornes recourbées, annelées, pointes plus sombres
    loin: effile(96, 82, 24, 66, 40, 70, 74, u("ivoire-l"), { anneaux: 3, couleurAnneau: "#7A5A38" }) +
      effile(136, 76, 28, 172, 26, 160, 66, u("os-sombre"), { anneaux: 4 }),
  };
  // cornes de démon : noires, fissures de lave, pointes incandescentes
  return {
    arriere: lueur(u, 170, 20, 22, "aura-feu") + lueur(u, 56, 34, 18, "aura-feu"),
    loin: effile(96, 84, 30, 54, 30, 58, 80, u("demon"), { anneaux: 4, couleurAnneau: "#FF5A2A" }) +
      effile(136, 78, 36, 176, 16, 166, 72, u("demon"), { anneaux: 5, couleurAnneau: "#FF5A2A" }) +
      effile(170, 26, 10, 177, 14, 175, 20, u("magma"), { reflet: false }) + effile(60, 38, 9, 54, 29, 55, 33, u("magma"), { reflet: false }) +
      `<path d="M146 66 q6 -10 4 -20 M154 50 q8 -8 10 -18" stroke="#FF8A2A" stroke-width="2" fill="none" stroke-linecap="round" class="bs-a-lueur"/>`,
  };
};

export const oeil = (n, u) => {
  // troisième œil sur le front, au-dessus des sourcils
  const x = 146, y = 74;
  let s = "";
  if (n === 3) s += lueur(u, x, y, 30, "aura-or") + Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return `<path d="M${(x + Math.cos(a) * 17).toFixed(1)} ${(y + Math.sin(a) * 15).toFixed(1)} L${(x + Math.cos(a) * 26).toFixed(1)} ${(y + Math.sin(a) * 24).toFixed(1)}" stroke="#FFE27A" stroke-width="2" stroke-linecap="round" opacity=".8"/>`; }).join("") +
    `<ellipse cx="${x}" cy="${y}" rx="19" ry="16" fill="none" stroke="#FFD24A" stroke-width="1.6" stroke-dasharray="3 3" opacity=".9" class="bs-a-tourne"/>`;
  const rx = n === 1 ? 9 : n === 2 ? 12 : 13, ry = n === 1 ? 6 : n === 2 ? 10 : 11;
  const iris = n === 1 ? ["#C9A2FF", "#6E30C8"] : n === 2 ? ["#9FE8FF", "#1E7AC8"] : ["#FFF6A0", "#E08A00"];
  s += `<ellipse cx="${x}" cy="${y + 1}" rx="${rx + 4}" ry="${ry + 4}" fill="${u("membre")}"/>`;
  if (n === 2) s += `<ellipse cx="${x}" cy="${y + 1}" rx="${rx + 4}" ry="${ry + 4}" fill="none" stroke="#B276FF" stroke-width="2" opacity=".7"/>`;
  s += `<g class="bs-a-oeil3"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${u("oeil")}"/>`;
  s += `<circle cx="${x + 2}" cy="${y}" r="${ry * 0.75}" fill="${iris[1]}"/><circle cx="${x + 2}" cy="${y}" r="${ry * 0.5}" fill="${iris[0]}" opacity=".55"/>`;
  s += `<ellipse cx="${x + 2}" cy="${y}" rx="${n === 3 ? 1.6 : ry * 0.28}" ry="${ry * 0.55}" fill="#120818"/>`;
  s += `<circle cx="${x - 1}" cy="${y - ry * 0.4}" r="${Math.max(1.4, ry * 0.22)}" fill="#fff"/></g>`;
  if (n === 1) s += `<path d="M${x - rx - 3} ${y - 1} Q${x} ${y - ry - 7} ${x + rx + 3} ${y - 1}" fill="${u("membre")}"/>`;   // paupière mi-close
  if (n >= 2) s += [-50, -25, 0, 25, 50].map((a) => { const t = (a - 90) * Math.PI / 180; return `<path d="M${(x + Math.cos(t) * (rx + 2)).toFixed(1)} ${(y + Math.sin(t) * (ry + 2)).toFixed(1)} l${(Math.cos(t) * 6).toFixed(1)} ${(Math.sin(t) * 6).toFixed(1)}" stroke="#2A1030" stroke-width="2.2" stroke-linecap="round"/>`; }).join("");
  return { tete: s };
};

export const crocs = (n, u) => {
  const croc = (x, y, l, w, m = "ivoire") => `<path d="M${x - w / 2} ${y} Q${x - w / 3} ${y + l * 0.7} ${x + w * 0.15} ${y + l} Q${x + w / 3} ${y + l * 0.5} ${x + w / 2} ${y}Z" fill="${u(m)}"/><path d="M${x - w / 5} ${y + 1} L${x - w / 10} ${y + l * 0.6}" stroke="#fff" stroke-width="1.2" opacity=".8" stroke-linecap="round"/>`;
  if (n === 1) return { tete: `<g class="bs-croc">${croc(150, 133, 9, 6)}${croc(163, 132, 8, 5.5)}</g>` };
  if (n === 2) return { tete: `<g class="bs-croc">${croc(146, 133, 12, 7)}${croc(156, 134, 14, 7.5)}${croc(166, 132, 11, 6.5)}` +
    `<path d="M150 145 Q149 140 151 137 Q154 141 155 145Z" fill="${u("ivoire")}"/><path d="M162 144 Q161 139 163 136 Q166 140 167 144Z" fill="${u("ivoire")}"/></g>` };
  // mâchoire vorace : grands crocs de sabre gorgés de venin vert
  return { tete: lueur(u, 156, 144, 16, "aura-vert") + `<g class="bs-croc">${croc(146, 132, 17, 9, "croc-venin")}${croc(166, 131, 16, 8.5, "croc-venin")}${croc(156, 134, 10, 6.5)}</g>` +
    `<path d="M148 150 c-2.2 4.4 -2.2 7 0 8 c2.2 -1 2.2 -3.6 0 -8Z" fill="${u("venin")}" class="bs-a-goutte"/>` };
};
