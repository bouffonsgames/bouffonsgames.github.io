// Bestioles · art : le corps commun (identique pour tous les joueurs), le visage et ses expressions,
// les bras et jambes de base.
//
// Repère : viewBox 0 0 240 210, la bestiole regarde vers la droite en vue de trois quarts.
// Le haut du corps (corps, visage, tête, bras, dos, queue) est dessiné dans un groupe décalé de DECALAGE_HAUT
// vers le haut ; les jambes sont dans le repère normal. Les points d'ancrage ci-dessous sont ceux des pièces.

import { nuance, tube, brillance, etoile } from "./materiaux.js?v=design-1";

export const DECALAGE_HAUT = -9;
export const CORPS = { cx: 118, cy: 120, rx: 56, ry: 52 };   // dans le repère du haut du corps
// Points d'attache (haut du corps) et pieds (repère normal) : toutes les pièces s'y accrochent
export const ANCRES = {
  front: { x: 140, y: 76 },        // troisième œil
  corneProche: { x: 136, y: 78 },  // corne côté visage
  corneLoin: { x: 98, y: 82 },     // corne côté dos (derrière le corps)
  bouche: { x: 156, y: 132 },      // crocs
  epaule: { x: 150, y: 156 },      // bras proche (devant le corps, à droite)
  epauleLoin: { x: 84, y: 134 },   // bras éloigné (derrière, à gauche)
  dos: { x: 96, y: 86 },           // ailes, carapace, piques
  croupion: { x: 74, y: 154 },     // départ de la queue
  piedProche: { x: 136, y: 192 },
  piedLoin: { x: 98, y: 192 },
};

// Ordre de rendu (de l'arrière vers l'avant) :
// ombre · jambes éloignées · jambes proches · [haut] pièces « arriere » (queue, ailes, piques) · pièces « loin »
// (cornes, bras éloigné) · corps · pièces « devant » (carapace, bras proche) · visage · pièces « tete » (œil, crocs)
export const COUCHES = ["jambesLoin", "jambes", "arriere", "loin", "corps", "devant", "visage", "tete"];

// ------------------------------------------------------------------ Corps
export function corps(u, c) {
  const { cx, cy, rx, ry } = CORPS;
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${u("corps")}"/>` +
    // petites marques ton sur ton, toujours au même endroit
    `<ellipse cx="88" cy="104" rx="8" ry="6" fill="${u("tache")}" transform="rotate(-20 88 104)"/><ellipse cx="80" cy="126" rx="5.5" ry="4.5" fill="${u("tache")}"/>` +
    `<ellipse cx="100" cy="88" rx="4.5" ry="3.5" fill="${u("tache")}"/><ellipse cx="96" cy="146" rx="6" ry="4" fill="${u("tache")}"/><ellipse cx="112" cy="76" rx="3" ry="2.4" fill="${u("tache")}"/>` +
    // ventre plus clair, lumière de contour à l'arrière, ombre basse, reflet principal
    `<ellipse cx="140" cy="138" rx="30" ry="26" fill="${u("ventre")}"/>` +
    `<path d="M70 150 A56 52 0 0 1 92 74" fill="none" stroke="${nuance(c, 0.6)}" stroke-width="6" stroke-linecap="round" opacity=".28"/>` +
    `<path d="M80 160 Q118 182 158 160" fill="none" stroke="#1A0820" stroke-width="7" stroke-linecap="round" opacity=".12"/>` +
    `<ellipse cx="96" cy="86" rx="20" ry="11" fill="${u("reflet")}" transform="rotate(-32 96 86)"/>` + brillance(90, 82, 6, 3.2, -32, 0.9);
}

// Bras de base (quand l'emplacement Bras est vide)
export const brasBase = (u) => ({
  loin: tube([84, 134, 74, 128, 66, 126, 60, 120], 7, 7.5, u("loin"), { reflet: false }).svg,
  devant: tube([150, 156, 160, 162, 170, 162, 178, 156], 8, 8.5, u("membre")).svg,
});
// Jambes de base (quand l'emplacement Jambes est vide)
export const jambesBase = (u) => ({
  jambesLoin: `<rect x="91" y="146" width="14" height="40" rx="7" fill="${u("loin")}"/><ellipse cx="101" cy="192" rx="13" ry="7" fill="${u("loin")}"/>`,
  jambes: `<rect x="128.5" y="146" width="15" height="40" rx="7.5" fill="${u("membre")}"/><ellipse cx="140" cy="192" rx="14" ry="7.5" fill="${u("membre")}"/>` + brillance(136, 188, 6, 2, 0, 0.45),
});
// Jambe nue réutilisée par les pièces de jambes (x = centre de la jambe)
export const jambe = (u, x, loin, { haut = 146, hauteur = 40, largeur = 15 } = {}) =>
  `<rect x="${x - largeur / 2}" y="${haut}" width="${largeur}" height="${hauteur}" rx="${largeur / 2}" fill="${u(loin ? "loin" : "membre")}"/>`;

// ------------------------------------------------------------------ Visage
// Expressions pilotées par l'état de jeu :
// neutre (attente), determine (combat), joie, surprise, douleur, peur, victoire, ko
export const EXPRESSIONS = ["neutre", "determine", "joie", "surprise", "douleur", "peur", "victoire", "ko"];

export function visage(humeur, u, c) {
  const sourcil = nuance(c, -0.7);
  const oeil = (x, y, rx, ry, px, py, pr) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${u("oeil")}"/>` +
    `<circle cx="${x + px}" cy="${y + py}" r="${pr}" fill="${u("iris")}"/><circle cx="${x + px + 0.5}" cy="${y + py + 0.5}" r="${pr * 0.48}" fill="#0E0504"/>` +
    `<circle cx="${x + px - pr * 0.38}" cy="${y + py - pr * 0.42}" r="${pr * 0.34}" fill="#fff"/><circle cx="${x + px + pr * 0.4}" cy="${y + py + pr * 0.4}" r="${pr * 0.14}" fill="#fff" opacity=".85"/>`;
  // œil proche (137, 103) grand, œil éloigné (164, 105) plus étroit (vue de trois quarts)
  const yeux = (px = 3, py = 1, pr = 8.5) => oeil(137, 103, 15, 17.5, px, py, pr) + oeil(164, 105, 10.5, 15.5, px * 0.8, py, pr * 0.8);
  const sourcils = (a, b) => `<path d="${a}" fill="${sourcil}"/><path d="${b}" fill="${sourcil}"/>`;
  const S = {
    neutre: {
      yeux: `<g class="bs-a-cligne">${yeux(3, 0, 8.5)}</g>`,
      sourcils: sourcils("M121 82 Q135 76 151 82 L150 87 Q135 82 122 87Z", "M157 85 Q167 80 177 83 L176 88 Q167 85 158 90Z"),
      bouche: `<path d="M147 130 Q157 137 168 129" fill="none" stroke="#3A0A18" stroke-width="3.2" stroke-linecap="round"/>`,
    },
    determine: {
      yeux: `<g class="bs-a-cligne">${yeux()}</g>`,
      sourcils: sourcils("M120 83 Q135 80 152 92 L149 98 Q135 89 121 91Z", "M157 94 Q167 85 177 86 L177 91 Q167 92 159 99Z"),
      bouche: `<path d="M146 130 Q156 126 168 129 Q160 137 150 136Z" fill="${u("bouche")}"/><path d="M150 134 Q156 132 162 134" fill="none" stroke="#FF8AA0" stroke-width="2" opacity=".6"/>`,
    },
    joie: {
      yeux: `<path d="M124 106 Q137 90 151 106 Q137 99 124 106Z" fill="#2A1020"/><path d="M155 108 Q164 95 174 108 Q164 102 155 108Z" fill="#2A1020"/>`,
      sourcils: sourcils("M122 84 Q136 76 151 83 L150 87 Q136 82 123 89Z", "M157 87 Q167 81 177 85 L176 89 Q167 86 158 92Z"),
      bouche: `<path d="M142 126 Q156 124 172 125 Q168 146 156 147 Q144 144 142 126Z" fill="${u("bouche")}"/><path d="M146 138 Q156 132 166 138 Q160 145 152 144Z" fill="#FF6A8A"/><path d="M144 126 Q156 129 170 126 L169 130 Q156 133 145 130Z" fill="#fff"/>`,
    },
    surprise: {
      yeux: oeil(137, 101, 16, 19, 2, 0, 5) + oeil(164, 103, 11, 17, 1.5, 0, 4.2),
      sourcils: sourcils("M122 77 Q136 69 151 75 L150 79 Q136 74 123 81Z", "M157 80 Q167 74 177 78 L176 82 Q167 79 158 84Z"),
      bouche: `<ellipse cx="157" cy="134" rx="7" ry="9" fill="${u("bouche")}"/><ellipse cx="157" cy="138" rx="4" ry="3.5" fill="#FF6A8A"/>`,
    },
    douleur: {
      yeux: `<path d="M126 97 l16 7 l-16 7" fill="none" stroke="#2A1020" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M175 99 l-12 7 l12 7" fill="none" stroke="#2A1020" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
      sourcils: sourcils("M123 91 Q136 81 150 85 L150 90 Q137 87 125 95Z", "M157 86 Q168 83 177 91 L174 94 Q166 89 158 91Z"),
      bouche: `<path d="M144 128 Q156 124 170 127 L168 140 Q156 137 145 141Z" fill="${u("bouche")}"/><path d="M145 129 Q156 126 169 128 L169 133 Q156 131 145 134Z" fill="#fff"/><path d="M146 137 Q156 134 167 136 L167 140 Q156 137 146 141Z" fill="#fff"/>`,
    },
    peur: {
      yeux: oeil(137, 103, 15, 17.5, -2, 2, 4.8) + oeil(164, 105, 10.5, 15.5, -1.5, 2, 4),
      sourcils: sourcils("M124 91 Q135 80 150 80 L151 84 Q138 85 126 95Z", "M156 82 Q167 80 177 89 L175 92 Q167 86 157 86Z"),
      bouche: `<path d="M145 134 q3 -5 6 0 q3 5 6 0 q3 -5 6 0 q3 5 6 0" fill="none" stroke="#3A0A18" stroke-width="3" stroke-linecap="round"/>` +
        `<path d="M182 90 c-3.5 6 -3.5 9 0 10 c3.5 -1 3.5 -4 0 -10Z" fill="#9EE7FF"/>`,
    },
    victoire: {
      yeux: `${yeux(3, 2, 8.5)}<path d="M121 94 Q137 89 153 97 L153 103 Q137 95 121 100Z" fill="${nuance(c, -0.1)}"/><path d="M154 99 Q164 95 175 97 L175 102 Q164 99 154 104Z" fill="${nuance(c, -0.1)}"/>`,
      sourcils: sourcils("M120 82 Q135 78 152 88 L149 94 Q135 85 121 90Z", "M157 90 Q167 82 177 84 L177 89 Q167 88 159 95Z"),
      bouche: `<path d="M140 124 Q156 124 174 122 Q170 146 156 148 Q142 146 140 124Z" fill="${u("bouche")}"/><path d="M142 124 Q157 128 172 123 L171 129 Q157 133 143 129Z" fill="#fff"/><path d="M147 140 Q156 134 166 140 Q160 147 152 146Z" fill="#FF6A8A"/>` +
        etoile(190, 82, 8, "#FFD24A", 'class="bs-a-scintille"') + etoile(112, 64, 5.5, "#FFD24A", 'class="bs-a-scintille" style="animation-delay:.4s"'),
    },
    ko: {
      yeux: `<path d="M129 96 l16 16 M145 96 l-16 16 M157 99 l12 14 M169 99 l-12 14" stroke="#2A1020" stroke-width="4" stroke-linecap="round"/>`,
      sourcils: "",
      bouche: `<path d="M145 132 Q156 126 168 131" fill="none" stroke="#3A0A18" stroke-width="3" stroke-linecap="round"/><path d="M156 132 q2 12 10 8 q1 -6 -4 -9Z" fill="#FF6A8A"/>` +
        `<g class="bs-a-tourne-ko">${etoile(120, 68, 6, "#FFD24A")}${etoile(150, 60, 6, "#FFD24A")}${etoile(178, 70, 6, "#FFD24A")}</g>`,
    },
  };
  const joues = `<ellipse cx="127" cy="124" rx="7" ry="4" fill="#FF4A7A" opacity=".28"/><ellipse cx="175" cy="124" rx="4" ry="3.2" fill="#FF4A7A" opacity=".24"/>`;
  const choisie = S[humeur] ? humeur : "neutre";
  return EXPRESSIONS.map((h) => `<g class="bs-h bs-h-${h}"${h === choisie ? "" : ' style="display:none"'}>${S[h].yeux}${S[h].sourcils}${S[h].bouche}${["joie", "victoire", "neutre", "determine"].includes(h) ? joues : ""}</g>`).join("");
}
