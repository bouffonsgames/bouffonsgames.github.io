// Bestioles · art : pièces de la QUEUE (Dard, Queue massue, Queue de lézard), niveaux 1 à 3.
// Ancrage : le croupion (74, 154), la queue part vers l'arrière (gauche), derrière le corps (« arriere »).
// Exception : le dard de scorpion (niv. 3) passe au-dessus de la tête ; sa pointe est dans la couche « tete ».
import { tube, effile, lueur, brillance, scintille } from "./materiaux.js?v=design-1";

export const dard = (n, u) => {
  let s = `<g class="bs-a-queue">`, dessus = "";
  if (n === 1) {
    // courte queue terminée par un dard doré recourbé
    s += tube([74, 150, 56, 158, 40, 152, 32, 138], 9, 6, u("membre")).svg;
    s += `<circle cx="32" cy="138" r="9" fill="${u("abeille")}"/>` + effile(31, 134, 15, 22, 100, 22, 118, u("noir"));
  } else if (n === 2) {
    // abdomen d'abeille rayé + dard
    s += tube([76, 152, 66, 156, 58, 152, 52, 146], 9, 9, u("membre"), { reflet: false }).svg;
    s += `<g transform="rotate(-28 34 142)"><ellipse cx="34" cy="142" rx="26" ry="18" fill="${u("abeille")}"/>` +
      [22, 34, 46].map((x) => `<path d="M${x} 125 Q${x - 5} 142 ${x} 159" stroke="#2A1608" stroke-width="7" fill="none" opacity=".9"/>`).join("") +
      brillance(30, 132, 10, 4, 0, 0.6) + `</g>`;
    s += effile(16, 150, 11, -4, 166, 6, 162, u("noir"));
  } else {
    // queue de scorpion segmentée qui passe au-dessus du dos, dard de cristal violet chargé de venin
    const t = tube([76, 156, 14, 158, 10, 62, 66, 48], 10.5, 7.5, u("abeille"));
    s += t.svg;
    for (let i = 1; i <= 8; i++) { const [px, py] = t.B(i / 9), [qx, qy] = t.B(i / 9 + 0.01); const dx = qx - px, dy = qy - py, L = Math.hypot(dx, dy) || 1, r = 10.5 - 3 * i / 9; s += `<path d="M${(px - dy / L * r).toFixed(1)} ${(py + dx / L * r).toFixed(1)} Q${(px + dx / L * 3).toFixed(1)} ${(py + dy / L * 3).toFixed(1)} ${(px + dy / L * r).toFixed(1)} ${(py - dx / L * r).toFixed(1)}" fill="none" stroke="#7A3E00" stroke-width="2.2" opacity=".7"/>`; }
    // vésicule de cristal violet puis aiguillon recourbé vers l'avant
    dessus = lueur(u, 92, 52, 24, "aura-violet") +
      `<ellipse cx="80" cy="47" rx="15" ry="11" fill="${u("cristal-violet")}" transform="rotate(-12 80 47)"/>` + brillance(75, 42, 5, 2.4, -12, 0.85) +
      effile(90, 46, 13, 112, 66, 110, 42, u("cristal-violet")) +
      `<path d="M112 67 c-2.6 5 -2.6 8 0 9 c2.6 -1 2.6 -4 0 -9Z" fill="${u("venin")}" class="bs-a-goutte"/>`;
  }
  return { arriere: s + `</g>`, tete: dessus || undefined };
};

export const massue = (n, u) => {
  // extrémité lourde : niv. 1 nœud de bois, niv. 2 boule cloutée d'os, niv. 3 masse d'acier à runes brûlantes
  let s = `<g class="bs-a-queue">` + tube([74, 156, 56, 162, 40, 156, 30, 142], 9, 7, u("membre")).svg;
  if (n === 1) s += `<ellipse cx="24" cy="130" rx="15" ry="14" fill="${u("masse")}"/>` + brillance(19, 124, 5, 3, -30, 0.55) + `<path d="M14 136 q8 6 18 0" stroke="#2A140A" stroke-width="1.6" fill="none" opacity=".6"/>`;
  else {
    const R = n === 2 ? 16 : 18, nb = n === 2 ? 7 : 10, m = n === 2 ? "ivoire" : "acier";
    const cx = 22, cy = 128;
    if (n === 3) s += lueur(u, cx, cy, 34, "aura-feu");
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 - 0.4;
      s += effile(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3), n === 2 ? 9 : 10, cx + Math.cos(a) * (R + (n === 2 ? 11 : 15)), cy + Math.sin(a) * (R + (n === 2 ? 11 : 15)), cx + Math.cos(a) * (R + 6), cy + Math.sin(a) * (R + 6), u(m), { reflet: false });
    }
    s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${u(n === 2 ? "masse" : "fer")}"/>` + brillance(cx - 5, cy - 6, 6, 3.5, -30, 0.6);
    if (n === 3) s += `<path d="M${cx - 9} ${cy + 2} h18 M${cx} ${cy - 8} v18" stroke="#FF8A2A" stroke-width="2.4" stroke-linecap="round" class="bs-a-lueur"/><circle cx="${cx}" cy="${cy}" r="4" fill="#FFD05A"/>`;
  }
  return { arriere: s + `</g>` };
};

export const lezard = (n, u) => {
  // queue souple et organique : niv. 1 queue de lézard, niv. 2 queue d'iguane à crête, niv. 3 queue de basilic émeraude
  // avec nageoire en feuille et particules de régénération
  const m = n === 1 ? "lezard" : n === 2 ? "lezard-2" : "emeraude";
  const t = tube([76, 152, 44, 170, 14, 150, 18, 120], n === 1 ? 10 : 12, n === 1 ? 4 : 5, u(m));
  let s = `<g class="bs-a-queue">`;
  if (n >= 2) {
    // crête dorsale
    let crete = "";
    for (let i = 1; i <= 7; i++) { const [px, py] = t.B(i / 8.5), r = (n === 2 ? 7 : 9) * (1 - i / 10); crete += effile(px, py - 6, 7, px - 3, py - 6 - r * 1.5, px, py - 6 - r, u(n === 2 ? "lezard" : "emeraude"), { reflet: false }); }
    s += crete;
  }
  s += t.svg;
  if (n === 1) for (let i = 1; i <= 5; i++) { const [px, py] = t.B(i / 6); s += `<path d="M${(px - 3).toFixed(1)} ${(py - 6).toFixed(1)} l3 6 l3 -6" fill="none" stroke="#2A7A2E" stroke-width="1.6" opacity=".7"/>`; }
  else for (let i = 1; i <= 6; i++) { const [px, py] = t.B(i / 7); s += `<circle cx="${px.toFixed(1)}" cy="${(py + 2).toFixed(1)}" r="${(3 - i * 0.25).toFixed(1)}" fill="${n === 2 ? "#0E4A22" : "#E6FFB0"}" opacity=".85"/>`; }
  if (n === 3) {
    // nageoire en forme de feuille au bout de la queue + régénération
    s += lueur(u, 18, 108, 28, "aura-vert") +
      `<path d="M18 122 C2 112 2 92 16 78 C30 90 32 108 18 122Z" fill="${u("emeraude")}"/><path d="M18 120 C14 106 14 94 16 82" fill="none" stroke="#E6FFB0" stroke-width="1.6" opacity=".8"/>` +
      `<g class="bs-a-monte"><path d="M34 96 h6 M37 93 v6 M4 104 h5 M6.5 101.5 v5" stroke="#B8FF8A" stroke-width="2.2" stroke-linecap="round"/></g>` + scintille(28, 82, 3.5, "#E6FFB0", 0.4);
  }
  return { arriere: s + `</g>` };
};
