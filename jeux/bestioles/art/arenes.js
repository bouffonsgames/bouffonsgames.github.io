// Bestioles · art : les 4 arènes (décor de fond du combat), une par tranche de 2 manches.
// Décor en SVG pur, 800×300, cadré par le bas ; quelques particules animées (lucioles, braises).
import { nouvelId } from "./materiaux.js?v=design-1";

// ------------------------------------------------------------------ Arènes
export const ARENES = [
  { id: "colisee", nom: "Le Colisée", ciel: ["#1A1240", "#4A2A8A", "#8A3AB0"], sol: ["#5A4A7A", "#2A2040"], pierre: ["#3A2E5E", "#241C3E"], accent: "#FF4FA0", lumiere: "#B98AFF" },
  { id: "marais", nom: "Le Marais", ciel: ["#0C2430", "#1E4E4A", "#3E7A5A"], sol: ["#3E6A3A", "#1A3420"], pierre: ["#2A4A3A", "#16302A"], accent: "#9EF26A", lumiere: "#B6FF8A" },
  { id: "volcan", nom: "Le Volcan", ciel: ["#1A0608", "#4A1010", "#A8301A"], sol: ["#4A2A22", "#1E100C"], pierre: ["#3A1E1A", "#1E0E0C"], accent: "#FF7A2A", lumiere: "#FFB05A" },
  { id: "cristaux", nom: "La Grotte de cristal", ciel: ["#081430", "#14306A", "#2E5AB0"], sol: ["#2A3E78", "#121E44"], pierre: ["#1E2E5E", "#101A3A"], accent: "#6FE8FF", lumiere: "#9EEBFF" },
];
export const areneDe = (manche) => ARENES[Math.floor(Math.max(0, (manche || 1) - 1) / 2) % ARENES.length];
export function decor(arene) {
  const id = nouvelId("ar");
  const a = typeof arene === "string" ? ARENES.find((x) => x.id === arene) : arene;
  const u = (n) => `url(#${id}-${n})`;
  let fond = "", premier = "";
  // gradins / murs de pierre en arc de cercle
  const mur = (y, h, n, couleur, op = 1) => {
    let r = `<path d="M-20 ${y + h} L-20 ${y + 26} Q400 ${y - 18} 820 ${y + 26} L820 ${y + h}Z" fill="${couleur}" opacity="${op}"/>`;
    for (let i = 0; i < n; i++) { const x = (i + 0.5) * (840 / n) - 20, yy = y + 26 - 44 * Math.sin(Math.PI * (x + 20) / 840) * 0.9 + 4; r += `<rect x="${x - 3}" y="${yy}" width="6" height="${h - 10}" fill="#000" opacity=".18"/>`; }
    return r;
  };
  if (a.id === "colisee" || a.id === "volcan" || a.id === "cristaux" || a.id === "marais") {
    // lune / lueur du ciel
    fond += `<circle cx="${a.id === "volcan" ? 640 : 560}" cy="58" r="${a.id === "volcan" ? 70 : 36}" fill="${u("halo")}"/>`;
  }
  if (a.id === "colisee") {
    fond += mur(70, 150, 14, u("pierre"));
    // arches
    for (let i = 0; i < 7; i++) { const x = 70 + i * 110, y = 112 - 30 * Math.sin(Math.PI * (x + 20) / 840); fond += `<path d="M${x - 22} ${y + 50} L${x - 22} ${y + 18} Q${x} ${y - 6} ${x + 22} ${y + 18} L${x + 22} ${y + 50}Z" fill="#120A26"/><path d="M${x - 14} ${y + 50} L${x - 14} ${y + 22} Q${x} ${y + 6} ${x + 14} ${y + 22} L${x + 14} ${y + 50}Z" fill="${u("halo")}" opacity=".35"/>`; }
    // bannières
    for (const x of [130, 670]) fond += `<path d="M${x - 16} 40 h32 v64 l-16 -10 l-16 10Z" fill="${a.accent}"/><path d="M${x - 16} 40 h32 v6 h-32Z" fill="#000" opacity=".25"/><circle cx="${x}" cy="66" r="7" fill="#FFD0E8" opacity=".85"/>`;
    fond += Array.from({ length: 14 }, (_, i) => `<circle cx="${30 + i * 57}" cy="${30 + (i * 37) % 60}" r="${1 + (i % 3) * 0.6}" fill="#fff" opacity=".6"/>`).join("");
  } else if (a.id === "marais") {
    fond += mur(120, 110, 0, "#10302A", 0.9);
    fond += Array.from({ length: 16 }, (_, i) => { const x = i < 8 ? 6 + i * 22 : 630 + (i - 8) * 24; return `<path d="M${x} 270 q8 -70 -4 -${120 + (i % 3) * 24}" fill="none" stroke="#0A2420" stroke-width="5" stroke-linecap="round"/><ellipse cx="${x - 3}" cy="${158 - (i % 3) * 24}" rx="5" ry="14" fill="#4A3020"/>`; }).join("");
    fond += Array.from({ length: 12 }, (_, i) => `<circle cx="${60 + i * 62}" cy="${50 + (i % 4) * 28}" r="2.4" fill="${a.accent}" class="bs-a-luciole" style="animation-delay:${i * 0.35}s"/>`).join("");
  } else if (a.id === "volcan") {
    fond += `<path d="M-20 230 L80 110 L150 160 L230 70 L330 230Z" fill="#14060A"/><path d="M500 230 L600 90 L660 140 L740 60 L840 230Z" fill="#14060A"/>`;
    fond += `<path d="M226 76 q8 40 -6 84 M736 66 q-10 50 4 100" fill="none" stroke="#FF6A1E" stroke-width="5" opacity=".75" stroke-linecap="round"/>`;
    fond += mur(150, 90, 10, u("pierre"));
    fond += Array.from({ length: 14 }, (_, i) => `<circle cx="${40 + i * 56}" cy="${250 - (i % 5) * 34}" r="2.6" fill="#FFB23B" class="bs-a-braise" style="animation-delay:${i * 0.3}s"/>`).join("");
  } else {
    fond += mur(110, 130, 0, u("pierre"));
    fond += [[30, 250, 50, 150], [100, 260, 32, 100], [700, 250, 56, 170], [770, 260, 34, 110], [630, 262, 26, 70], [180, 262, 22, 60]].map(([x, y, w, h]) =>
      `<path d="M${x - w / 2} ${y} L${x - w / 4} ${y - h} L${x} ${y - h - 24} L${x + w / 4} ${y - h} L${x + w / 2} ${y}Z" fill="${u("cristal")}" opacity=".92"/><path d="M${x} ${y - h - 24} L${x} ${y}" stroke="#fff" stroke-width="1.5" opacity=".5"/>`).join("");
    fond += Array.from({ length: 10 }, (_, i) => `<circle cx="${70 + i * 72}" cy="${40 + (i % 3) * 30}" r="2" fill="${a.accent}" class="bs-a-luciole" style="animation-delay:${i * 0.4}s"/>`).join("");
  }
  // sol de pierre de l'arène, cercle lumineux
  premier += `<ellipse cx="400" cy="270" rx="460" ry="78" fill="${u("sol")}"/>`;
  premier += Array.from({ length: 9 }, (_, i) => `<path d="M${40 + i * 90} ${238 + (i % 2) * 14} l${30 + (i % 3) * 10} ${8 + (i % 2) * 6}" stroke="#000" stroke-width="2" opacity=".18" stroke-linecap="round"/>`).join("");
  premier += `<ellipse cx="400" cy="262" rx="330" ry="40" fill="none" stroke="${a.lumiere}" stroke-width="3" opacity=".45"/><ellipse cx="400" cy="262" rx="330" ry="40" fill="none" stroke="${a.lumiere}" stroke-width="12" opacity=".12"/>`;
  premier += `<ellipse cx="400" cy="250" rx="300" ry="40" fill="${u("lumiere")}"/>`;
  premier += `<path d="M-20 300 L-20 270 L40 262 L90 280 L60 300Z M840 300 L840 266 L770 260 L720 282 L760 300Z" fill="${a.pierre[1]}"/>`;
  return `<svg class="bs-decor" viewBox="0 0 800 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>` +
    `<linearGradient id="${id}-ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a.ciel[0]}"/><stop offset=".6" stop-color="${a.ciel[1]}"/><stop offset="1" stop-color="${a.ciel[2]}"/></linearGradient>` +
    `<linearGradient id="${id}-pierre" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a.pierre[0]}"/><stop offset="1" stop-color="${a.pierre[1]}"/></linearGradient>` +
    `<linearGradient id="${id}-sol" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a.sol[0]}"/><stop offset="1" stop-color="${a.sol[1]}"/></linearGradient>` +
    `<linearGradient id="${id}-cristal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E6FFFF"/><stop offset=".5" stop-color="#6FD8F5"/><stop offset="1" stop-color="#2A5FD0"/></linearGradient>` +
    `<radialGradient id="${id}-halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${a.lumiere}" stop-opacity=".9"/><stop offset=".35" stop-color="${a.lumiere}" stop-opacity=".35"/><stop offset="1" stop-color="${a.lumiere}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="${id}-lumiere" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${a.lumiere}" stop-opacity=".28"/><stop offset="1" stop-color="${a.lumiere}" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="800" height="300" fill="${u("ciel")}"/>${fond}${premier}</svg>`;
}

