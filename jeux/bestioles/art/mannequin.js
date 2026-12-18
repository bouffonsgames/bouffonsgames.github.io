// Bestioles · art : mannequin d'entraînement (aperçu des pièces sur l'écran de greffe).
// Sac de toile rembourré de paille sur un poteau de bois, cible cousue, socle. Pas de couleur de joueur.
import { nouvelId } from "./materiaux.js?v=v4-1";

export function mannequin(taille = 120) {
  const id = nouvelId("mq"), u = (n) => `url(#${id}-${n})`;
  return `<svg class="bs-mannequin" viewBox="0 0 120 170" width="${taille}" height="${Math.round(taille * 170 / 120)}" aria-hidden="true">
<defs>
  <linearGradient id="${id}-bois" x1="0" x2="1"><stop offset="0" stop-color="#8A5A32"/><stop offset=".5" stop-color="#B57F4C"/><stop offset="1" stop-color="#6A4024"/></linearGradient>
  <radialGradient id="${id}-toile" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#F2DDB0"/><stop offset=".55" stop-color="#D2B07A"/><stop offset="1" stop-color="#8E6E44"/></radialGradient>
  <radialGradient id="${id}-ombre" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>
<ellipse cx="60" cy="162" rx="40" ry="7" fill="${u("ombre")}"/>
<path d="M36 162 L60 150 L84 162 Z" fill="#5A361C"/>
<rect x="55" y="96" width="10" height="64" rx="3" fill="${u("bois")}"/>
<rect x="18" y="78" width="84" height="9" rx="4.5" fill="${u("bois")}"/>
<path d="M18 80 q-8 -2 -10 4 q6 0 10 3 M102 80 q8 -2 10 4 q-6 0 -10 3" fill="#E8C878" stroke="#A8823E" stroke-width="1"/>
<g class="bs-mq-corps">
  <ellipse cx="60" cy="88" rx="30" ry="34" fill="${u("toile")}" stroke="#7A5A34" stroke-width="2"/>
  <path d="M34 72 q26 8 52 0 M32 100 q28 9 56 0" fill="none" stroke="#7A5A34" stroke-width="1.6" stroke-dasharray="4 3" opacity=".7"/>
  <circle cx="60" cy="88" r="15" fill="#E8463C" stroke="#7A1E18" stroke-width="1.2"/>
  <circle cx="60" cy="88" r="10" fill="#FFF3E0"/>
  <circle cx="60" cy="88" r="5" fill="#E8463C"/>
  <ellipse cx="50" cy="72" rx="9" ry="5" fill="#fff" opacity=".35" transform="rotate(-25 50 72)"/>
  <circle cx="60" cy="44" r="16" fill="${u("toile")}" stroke="#7A5A34" stroke-width="2"/>
  <path d="M52 40 l5 5 M57 40 l-5 5 M64 40 l5 5 M69 40 l-5 5" stroke="#5A3A1E" stroke-width="2" stroke-linecap="round"/>
  <path d="M53 51 q7 -3 14 0" fill="none" stroke="#5A3A1E" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M48 30 q-3 -8 2 -10 q2 6 4 8 M60 28 q0 -9 4 -10 q0 7 -1 10 M70 31 q4 -7 8 -6 q-3 5 -6 8" fill="#E8C878" stroke="#A8823E" stroke-width="1"/>
</g>
</svg>`;
}
