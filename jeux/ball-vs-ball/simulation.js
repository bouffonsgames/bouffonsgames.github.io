// Ball vs Ball : la simulation du combat. Tous les écrans calculent exactement le même combat :
// pas fixe de 1/240 s, hasard tiré d'une graine (les départs), aucun Math.random, et une trigonométrie maison
// (sin, cos, atan2 faits avec + − × ÷ et √, qui donnent le même résultat au dernier chiffre sur tous les navigateurs).
// Rien ici ne dessine : la page lit l'état des billes et les événements renvoyés par pas() pour les effets.
// Aussi chargée par Node pour les simulations d'équilibrage (outils/bvb_simulation.mjs).
(function () {
  "use strict";
  const PAS = 1 / 240, RAYON = 48, VITESSE = 420, DEGATS = 5, PV_DEPART = 100;
  // PV de départ selon le nombre de billes : on prend plus de coups à plusieurs.
  // Rythme des pouvoirs selon le nombre de billes : à plusieurs, ils se rechargent plus lentement (sinon on ne suit plus rien).
  // Réglages propres à 3 et 4 joueurs (le 1 contre 1 n'en a pas). Chaque pouvoir garde sa façon de jouer : seuls changent
  // force : multiplicateur des dégâts du pouvoir, par niveau ; choc : ses dégâts de choc, seulement s'ils changent ;
  // lent : rythme de sa recharge, par niveau ou pour tous (1 = comme en 1 contre 1 ; sans valeur : rythmeDe).
  const PLUSIEURS = {
    3: {
      joker: { lent: 1, force: [1, 1, 1] },
      feu: { lent: 1, force: [1, 1, 1] },
      blast: { force: [0.9, 0.95, 1] },
      champ: { force: [0.95, 1, 1.05] },
      portail: { force: [1.25, 1.4, 1.25], choc: [4, 4, 4] },
      roi: { lent: 1, force: [1.1, 0.95, 1.15] },
      glace: { lent: 1, force: [1.2, 1.15, 1.15] },
      prisonnier: { lent: 1, force: [0.9, 0.95, 1.15] },
      tourelle: { lent: [1, 1, 0.9], force: [1.1, 1.15, 1.3] },
      ballon: { force: [0.9, 0.95, 0.9] },
      chaos: { force: [1, 1, 1.05] },
      oeil: { lent: [1, 1, 0.93], force: [1.2, 1.2, 1.3] },
      puante: { lent: 1, force: [1, 1, 1] },
      canon: { lent: 1, force: [1.1, 1.1, 1.1] },
      epee: { force: [1, 1, 1] },
      samourai: { lent: [1.25, 1, 1.2], force: [0.95, 1.25, 1.15] },
      trou_noir: { lent: 1, force: [1, 1, 1], garde: [0.2, 0.22, 0.14] },
      pics: { lent: 1, force: [1, 1, 1.4] },
      bombe: { lent: 0.92, force: [1.25, 1.2, 1.2] },
      miroir: { force: [1.8, 1.8, 2], choc: [4.5, 4.5, 5] },
      eclair: { lent: 1, force: [1, 1, 1.25] },
      toile: { force: [0.9, 0.95, 0.9] },
      ange: { lent: [1.2, 1.2, 1.35], force: [0.9, 0.95, 0.85] },
      chrono: { lent: 1, force: [1.2, 1, 1.25] },
      parasite: { choc: [3.75, 4.75, 4.75], force: [1, 1, 1] },
      batte: { force: [0.95, 0.9, 0.9] },
      missile: { lent: [0.92, 0.92, 0.85], force: [1.25, 1.25, 1.4] },
    },
    4: {
      joker: { lent: 1, force: [1, 1, 1] },
      epee: { force: [1.05, 1.1, 1.1] },
      chaos: { force: [1.155, 1.045, 1.21] },
      tourelle: { lent: [1, 1, 0.85], force: [1.1, 1.15, 1.35] },
      toile: { force: [0.7, 0.85, 0.95] },
      samourai: { lent: [1.5, 1, 1.4], force: [1, 1.35, 1.25] },
      missile: { lent: [0.9, 0.88, 0.82], force: [1.25, 1.3, 1.4] },
      batte: { force: [0.95, 0.9, 0.9] },
      chrono: { lent: 1, force: [1.2, 1, 1.35] },
      blast: { force: [1, 1, 1.05] },
      portail: { force: [1.45, 1.6, 1.7], choc: [4, 4, 4] },
      parasite: { choc: [4, 4.75, 4.75], force: [1, 1, 1] },
      feu: { lent: 1, force: [1.05, 1.05, 1.05] },
      champ: { force: [0.95, 1, 1.05] },
      miroir: { force: [2.2, 2.4, 2.8], choc: [5, 5.5, 5.5] },
      ange: { lent: [1.35, 1.2, 1.6], force: [0.8, 0.8, 0.75] },
      oeil: { lent: [0.95, 0.87, 0.87], force: [1.25, 1.35, 1.35] },
      puante: { lent: 1, force: [1, 1, 1] },
      prisonnier: { lent: 1, force: [0.85, 0.9, 1.2] },
      canon: { lent: 1, force: [1.05, 1.05, 1.25] },
      bombe: { lent: [0.85, 0.88, 0.9], force: [1.25, 1.2, 1.15] },
      ballon: { force: [1, 1, 1] },
      pics: { lent: 1, force: [0.95, 1, 1.4] },
      eclair: { lent: 1, force: [1, 0.85, 1.2] },
      roi: { lent: [1, 1.2, 1], force: [0.95, 0.8, 1.15] },
      glace: { lent: [0.9, 0.95, 0.95], force: [1.25, 1.15, 1.15] },
      trou_noir: { lent: 1, force: [1, 1, 1], garde: [0.38, 0.35, 0.26] },
    },
  };
  const plusieurs = (b, id) => PLUSIEURS[b.nb]?.[id];
  const rythmeDe = (n) => (n >= 4 ? 1.5 : n === 3 ? 1.25 : 1);
  // Dégâts dans la durée (poison, brûlure, parasites, saignement, balle puante) : ils s'additionnent, et tombent d'un seul coup à cet intervalle, en secondes.
  const TOUS_DOT = 2;
  // Mini temps d'arrêt sur les gros coups : tout le combat se fige (pareil sur tous les écrans). seuil : dégâts du coup ; repos : attente entre deux arrêts.
  const ARRET = { seuil: 9, duree: 0.06, mort: 0.14, repos: 0.9 };
  // Côté du terrain selon le nombre de joueurs : autant de place par bille qu'en 1 contre 1. Les départs du serveur sont donnés pour 640, et agrandis ici.
  const tailleArene = (n) => (n >= 4 ? 832 : n === 3 ? 736 : 640);
  let TAILLE = 640, MILIEU = 320;   // le terrain du combat en cours de calcul (posé par creer et pas)
  const poserArene = (t) => { TAILLE = t; MILIEU = t / 2; };
  const pvDepart = (n) => (n >= 4 ? 150 : n === 3 ? 125 : PV_DEPART);
  const ATTENTE_CHOC = 72;   // pas de simulation (0,3 s) entre deux chocs qui blessent, pour la même paire
  const PI = 3.141592653589793, DEMI_PI = 1.5707963267948966, TOUR = 6.283185307179586;
  const S = (sec) => Math.round(sec * 240);

  // ------------------------------------------------------------------ Trigonométrie déterministe
  const S3 = -1 / 6, S5 = 1 / 120, S7 = -1 / 5040, S9 = 1 / 362880, S11 = -1 / 39916800, S13 = 1 / 6227020800, S15 = -1 / 1307674368000;
  const C2 = -0.5, C4 = 1 / 24, C6 = -1 / 720, C8 = 1 / 40320, C10 = -1 / 3628800, C12 = 1 / 479001600, C14 = -1 / 87178291200;
  const sinP = (r) => { const z = r * r; return r + r * z * (S3 + z * (S5 + z * (S7 + z * (S9 + z * (S11 + z * (S13 + z * S15)))))); };
  const cosP = (r) => { const z = r * r; return 1 + z * (C2 + z * (C4 + z * (C6 + z * (C8 + z * (C10 + z * (C12 + z * C14)))))); };
  function sin(x) {
    const q = Math.round(x * 0.6366197723675814), r = (x - q * 1.5707963267948966) - q * 6.123233995736766e-17;
    switch (q & 3) { case 0: return sinP(r); case 1: return cosP(r); case 2: return -sinP(r); default: return -cosP(r); }
  }
  function cos(x) {
    const q = Math.round(x * 0.6366197723675814), r = (x - q * 1.5707963267948966) - q * 6.123233995736766e-17;
    switch (q & 3) { case 0: return cosP(r); case 1: return -sinP(r); case 2: return -cosP(r); default: return sinP(r); }
  }
  const A3 = -1 / 3, A5 = 1 / 5, A7 = -1 / 7, A9 = 1 / 9, A11 = -1 / 11, A13 = 1 / 13, A15 = -1 / 15, A17 = 1 / 17, A19 = -1 / 19;
  function atan01(t) {   // 0 ≤ t ≤ 1 ; deux réductions de moitié de l'angle, puis la série
    t = t / (1 + Math.sqrt(1 + t * t)); t = t / (1 + Math.sqrt(1 + t * t));
    const z = t * t;
    return 4 * t * (1 + z * (A3 + z * (A5 + z * (A7 + z * (A9 + z * (A11 + z * (A13 + z * (A15 + z * (A17 + z * A19)))))))));
  }
  function atan2(y, x) {
    if (x === 0 && y === 0) return 0;
    const ax = Math.abs(x), ay = Math.abs(y);
    let r = ay <= ax ? atan01(ay / ax) : DEMI_PI - atan01(ax / ay);
    if (x < 0) r = PI - r;
    return y < 0 ? -r : r;
  }
  const M = { sin, cos, atan2 };
  const angleNorm = (d) => { d = d % TOUR; if (d > PI) d -= TOUR; else if (d < -PI) d += TOUR; return d; };   // ramène dans ]−π, π]
  const unite = (x, y) => { const d = Math.sqrt(x * x + y * y) || 1; return [x / d, y / d]; };
  const d2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  function distSegment(px, py, ax, ay, bx, by) {   // distance² d'un point à un segment
    const vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy;
    let k = l ? ((px - ax) * vx + (py - ay) * vy) / l : 0; k = k < 0 ? 0 : k > 1 ? 1 : k;
    const dx = px - (ax + vx * k), dy = py - (ay + vy * k); return dx * dx + dy * dy;
  }
  const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ------------------------------------------------------------------ Règles (une valeur, ou [niveau 1, niveau 2, niveau 3])
  const REGLES = {
    // Pouvoirs Argent
    pics: { choc: [4.5, 4.5, 6], periode: 2, max: [10, 15, 999], rayon: 12, poison: [2, 3, 4], duree: 3, ralenti: 0.75 },
    // Trou noir : la bille devient un trou noir. Elle aspire tout ce qui est à sa portée, encaisse pour de vrai les dégâts de ce qu'elle avale, puis les renvoie d'un coup sur toute la map, partagés entre les ennemis.
    trou_noir: { choc: [3.5, 3.8, 3.8], periode: [8, 8.5, 10.5], duree: [2.5, 3, 3], portee: [210, 250, 290], attraction: 1900, avance: 0.3, rend: [1, 1, 1.5], pousse: 700, virage: 9, tire: { bombe: 330, tourelle: 170, pic: 260, nuage: 120 } },
    parasite: { choc: [3.5, 4.5, 6], periode: 0.5, duree: [5, 6, 7], dps: 1 },
    missile: { choc: 3, passe: 0.8, periode: [3.4, 5.4, 9], nombre: [1, 2, 4], degats: [5.5, 6, 7], vitesse: 380, virage: [3.4, 3.8, 3.8], vie: 3, rayon: 7 },
    taureau: { periode: [4.5, 4, 4], duree: [1, 1.2, 3], vitesse: 2, bonus: [6, 8, 8], virage: 3, force: 0.999, forceNiv: [1, 0.627, 0.539] },
    // Dragon de feu (id « feu », l'ancien Pyromane) : souffle = durée, élan = il inspire avant ; ouvre = demi-angle du cône ; mur : le feu laissé là où le souffle touche le bord. brulure, tick, vitesse : pour toute bille en feu.
    feu: { choc: 3.5, periode: [5, 5, 8.25], elan: 0.7, souffle: [0.45, 0.45, 2], suit: [0, 0, 4], portee: [250, 290, 290], ouvre: [0.3, 0.62, 0.62], vise: 9, tous: [0.5, 0.5, 1], degats: [5, 5.5, 5.5], brulure: 3, dps: [2.3, 2.6, 2.8], vitesse: 1.25,
      mur: { duree: [4, 6, 6], longueur: [70, 70, 70], etale: [0, 110, 110], degats: [3.5, 3.75, 4], max: 6 }, boum: { degats: [5, 5.5, 6], pousse: 950, attente: 1 } },
    bombe: { choc: [3.5, 4, 4], periode: [3.5, 3.5, 3.5], meche: 2, jet: [100, 330], rayon: [150, 162, 162], degats: [12, 12, 12], nombre: [2, 2, 3] },
    puante: { choc: 3, periode: [4.25, 5.25, 8], emission: [3, 4, 4], vie: 2.6, nuage: 40, cumul: [3, 4.5, 4.5], max: 6, dps: 0.5, baisse: 0.8, max_points: 48, sortie: 2.07 },
    ballon: { choc: 4, seuil: [25, 22, 22], gonfle: 0.6, vidange: 2, vitesse: 2.3, bonus: [12, 14, 16], reduction: 0.5, virage: 7, pop: 120, popDegats: 20 },
    onde: { periode: [4, 3.5, 3.5], rayon: 190, pousse: [650, 850, 850], degats: [4, 5, 5], ecrase: 5, force: 3.38, forceNiv: [1, 0.776, 0.729] },
    // Pouvoirs Or
    eclair: { choc: 3.5, periode: [4.75, 4.75, 7.5], degats: [7, 9.5, 11], rebond: [3.25, 5, 5], paralysie: [0.25, 0.5, 0.5], foudre: [7, 10, 11], foudreTous: [3.3, 3.3, 6] },
    canon: { choc: 3.5, periode: [2.8, 5, 8], degats: [5, 5, 6], vitesse: 640, rayon: 8, vie: 3.5, rebonds: 2 },
    champ: { choc: [2, 2, 2.5], echo: 0.4, periode: 8, allume: [3, 4, 4], taille: [2.2, 2.3, 2.45], degats: [5, 6.25, 7.75], tous: 0.6, ralenti: 0.65 },
    toile: { choc: 3.5, echo: 0.4, periode: [1.5, 1, 1], degats: [1.3, 1.45, 1.75], attente: [1.1, 1.4, 2.3], max: [6, 8, 8], epais: 3, centre: 36 },
    tourelle: { choc: 3, periode: 6, max: [2, 3, 3], tir: [2.2, 2.9, 4.5], degats: [4, 5, 6], vitesse: 520, rayon: 6, vie: 2, rafale: [1, 1, 2] },
    blast: { choc: 3.5, periode: [4, 7.8, 9], duree: [2.5, 1.8, 1.2], degats: 6.75, attente: [2, 0.5, 0.25], rotation: 0.8, pousse: 900, largeur: 12, rebonds: [0, 2, 2], rayons: [1, 1, 2] },
    // Dragon de glace (id « glace ») : le même souffle, mais il gèle (fige) puis ralentit. mur : la glace laissée là où il touche le bord ; haut : épaisseur des pics (niveau 2) ; gele : l'ennemi reste pris dans la glace du mur (niveau 3)
    glace: { choc: 2.5, periode: [4.5, 4.5, 9.25], elan: 0.7, souffle: [0.45, 0.45, 2], suit: [0, 0, 4], portee: [250, 290, 290], ouvre: [0.3, 0.62, 0.62], vise: 9, tous: [0.5, 0.5, 1], degats: [9, 10.5, 11], fige: 1, ralenti: 0.45, froid: 2,
      mur: { duree: [6, 8, 8], longueur: [105, 110, 110], haut: [0, 24, 24], degats: [7, 7.5, 8.5], gele: [0, 0, 0.9], attente: 0.8, pousse: 0.25, max: 6 } },
    // Reflets (id « miroir ») : des copies de verre de la bille rebondissent sur les murs et se brisent sur l'ennemi. petits : au niveau 3, chaque copie brisée se casse en petites copies.
    miroir: { choc: 4, periode: 6, nombre: [2, 2, 3], vitesse: 430, rayon: 25, vie: [2.5, 3, 3], degats: [6.5, 8.5, 8.5], petits: { nombre: [0, 0, 2], taille: 0.6, degats: 0.25, vie: 1 } },
    // Portail : il ne rebondit pas, il traverse le mur et ressort d'un autre, au hasard de la graine. Chaque passage : vite (vitesse en plus) et bonus (dégâts en plus au prochain choc), max fois au plus ; plafond : vitesse la plus haute. file : lancé à travers un portail, il prend moins de dégâts des fils de Spiderman et du champ de force (il les traverse beaucoup plus souvent). suivi : une tête chercheuse le suit dans son portail, vole encore au moins ce temps-là, et y gagne elle aussi de la vitesse et des dégâts (elanMissile) ; flair : elle tourne mieux vers lui. annonce : les portails s'ouvrent ce temps-là avant le mur. adresse (niveaux 2 et 3) : une fois sur combien il choisit sa sortie : loin de l'ennemi tant qu'il n'est pas à fond, vers lui quand il l'est ; le reste du temps, au hasard. Niveau 3, portes posées sur la map : map (part des sorties), marge (distance aux murs), loin (distance entre deux portes), annonceLibre (elle s'ouvre ce temps-là devant lui), voit (il réagit à un danger qui arrive dans ce temps), surprise (à fond, sans choc prévu avant ce temps, il en pose une pour attaquer), envie (chance d'en poser une juste pour l'élan, quand le mur est à plus de loinDuMur secondes), repos (entre deux portes posées), rate (s'il n'a pas réagi), imprecis (angle de visée, en radians).
    portail: { choc: 3.4, vite: [0.27, 0.3, 0.3], max: [4, 5, 6], bonus: [1.4, 1.75, 1.9], plafond: 2.6, adresse: [0, 0.6, 0.75], suivi: 1.5, annonce: 0.18, map: 0.5, marge: 78, loin: 230, annonceLibre: 0.15, voit: 0.6, envie: 0.35, loinDuMur: 0.6, surprise: 0.9, repos: 1.8, rate: 0.5, imprecis: 0.6, elanMissile: 1.4, flair: 1.4, file: { toile: 0.75, champ: 0.9 } },
    // Joker : il tire 5 cartes (de 1 à haut, ou un joker ; sans signe, la même peut retomber), une par une, puis les lance en éventail vers l'ennemi. Une carte fait la moitié du chiffre écrit dessus (part, arrondie au-dessus) ; dans un combo de poker, chaque carte fait la moitié de l'addition des cartes du combo (sommeCarte). Chaque carte vise l'endroit où sera l'ennemi (anticipe : 1 = visée exacte, avant l'écart du cone).
    // tire : temps entre deux cartes ; montre : temps d'arrêt pour voir le combo (rien : sans combo) ; ecart : angle entre deux cartes tenues ; cone : entre deux cartes lancées ; petites, grosses, jokers : les chances de tirer un 1, un 10 et un joker, par niveau (entre 1 et 10, elles glissent petit à petit) ; sauvage (niveau 3) : le joker prend la valeur qui fait le meilleur combo.
    joker: { choc: 3, periode: [6.7, 5.7, 5.6], nombre: 5, tire: 0.17, montre: 0.8, rien: 0.25, lance: 0.05, ecart: 0.42, cone: [0.1, 0.09, 0.08], tourne: 5, vitesse: 900, anticipe: 1, part: 0.5, rayon: 15, vie: 2.5, petites: [10, 8, 6], grosses: [3, 7, 8], jokers: [2, 6, 10], sauvage: 3, valeurJoker: 15, haut: 10 },
    // Roulette : periode = le temps que met la petite bille à tomber ; en attendant, ses chocs sont faibles (choc). Son prochain choc fait exactement les dégâts du numéro, puis la roulette repart. billes (niveau 3) : la plus grosse compte.
    roulette: { choc: 1.5, periode: [7, 5.5, 5.5], billes: [1, 1, 2] },
    teleporteur: { periode: [4.5, 3.5, 3.5], prepa: 0.5, degats: [6, 8, 8], rayon: 100, retard: 0.5, sauts: [1, 1, 2], entre: 0.4, ecarts: [14, 40, 80], force: 0.92, forceNiv: [1, 0.581, 0.31] },
    oeil: { choc: 3, zone: [3.4, 4, 4], tous: [0.65, 0.7, 1.2], coup: [3.5, 3.5, 4], paliers: [[1, 2.5], [0.7, 1.8], [0.7, 1.8]], maxi: 4, recharge: 2, yeux: [1, 1, 2] },
    // Pouvoirs Prismatiques
    ange: { choc: [3, 3.5, 4], periode: [5, 7.8, 10], charge: 0.9, tir: [0.7, 0.8, 0.8], attente: [0.4, 0.7, 0.5], visee: 4, virageMax: 2.2, virageChange: 0.7,
      evite: [6, 9, 13], regardMur: 2.5, margeMur: 2, mur: [3, 4, 5], portee: 5.5, taille: 0.55, ecart: 1.45, recul: 0.65,
// Niveaux 2 et 3 : de vrais lasers qui partent des yeux (yeux : leur place, en rayons de bille) et suivent l'ennemi (suivi : rad/s ; flou : imprécision en radians, chaque œil se balade autour de la cible). Une valeur par niveau.
      yeux: [[0, -1.22], [-1.35, 0.02], [1.35, 0.02], [0, 1.24]], nombre: [1, 1, 4], tirs: [0.8, 1.6, 1.5], largeurs: [16, 23, 12], degatsNiv: [7, 8, 10], suivi: [2.6, 1.5, 2.75], flou: [0, 0.05, 0.13],
      anneauPv: 25, anneauRayon: 1.5 },
    // Chronomancien : des cadrans posés au sol. ralenti, auraRalenti : vitesse du temps dedans (1 = normal). aura : autour de lui, tout ce qui est ennemi est ralenti, billes et projectiles ; bord : le cadran est posé au hasard, à cette distance des murs. tour : durée d'un tour d'aiguille ; devant : le cadran se pose un peu devant la cible ; ecart : distance entre deux cadrans, en rayons
    chrono: { choc: 3, periode: [5.75, 6, 6.5], rayon: [132, 134, 142], ralenti: [0.25, 0.2, 0.25], tour: [2.4, 2.1, 1.75], degats: [18.5, 23, 30], aura: [135, 135, 135], auraRalenti: [0.45, 0.4, 0.35],
      palier: 0.5, cran: 2, vite: 0.5, elan: 1.6, soin: [8, 10, 6.5],   // palier, cran (niveau 3) : dans le cadran, une bille va 4, puis 6, 8, 10… fois moins vite, un cran toutes les « palier » secondes ; vite (tous les niveaux) : fin accélérée si le Chronomancien est dedans avec un ennemi ; elan (niveau 3) : sa vitesse dans son cadran ; soin (dès le niveau 2) : s'il y est au DONG
      bord: 10, essais: 2, pousse: 260, devant: 45, ecart: 1.45, remonte: 0.55, max: 0, disparait: 0.4,   // max : 0 = « Minuit » est mis de côté depuis le 27 décembre (3 pour le remettre au niveau 3)
      minuit: { remonte: 0.45, dong: 1.15, fin: 1.6, degats: 13 } },
    // Roi : une petite armée d'un seul type de soldat, qui change d'arme toute seule. Une époque par niveau. periode : un soldat tombé revient à chaque recharge
    roi: { choc: 3, periode: [3, 3.25, 4.5], nombre: [4, 5, 6], orbite: 34, garde: 17, large: 9, pv: [10, 12, 13], chocBouclier: 4, chocSoldat: 4, usureRayon: 2.5,
      defense: [2, 2, 3], melee: [2, 3, 3], leve: 0.1, tenue: 0.3, alerte: 190, prevoit: 0.7, pres: 125,
      coupTous: [0.55, 1.8, 2.2], coupPortee: 70, coupDegats: [3, 3.5, 3.75], coupDelai: 0.13, repousse: [0, 330, 260], para: 0.35, paraTous: 2.5,
      tirTous: [2.6, 3, 3.8], tirDegats: [2.5, 3, 3.5], tirVitesse: [330, 500, 560], tirEcart: [0.4, 0.25, 0.1], tirRayon: [6, 5, 4], rafale: [1, 1, 1], rafaleTous: 0.1, renvoiVitesse: 1.15 },
    samourai: { choc: [4, 5, 5], portee: [34, 42, 42], tous: [1.6, 1.5, 1.25], degats: [2.4, 2.75, 3], saigne: [5, 5, 6], dps: [0.6, 1, 1.2], soin: 0.4, coupe: [0.25, 0.4, 0.8], periode: [4.5, 4.7, 9.5],
      superPortee: 75, superDegats: 4.25, superPousse: 650, tornade: [4, 2.5, 4], tornadeTous: 0.8, tornadePortee: [44, 62, 62], tornadeDegats: [3, 3.75, 3.75],
      // slashCount : nombre de grosses coupures (3 à 5) ; comboDegats est leur total, partagé entre elles : changer leur nombre ne change pas l'équilibrage
      slashCount: 4, comboPortee: 46, comboPrepa: 0.16, comboTous: 0.23, comboArret: 0.34, comboDegats: 7, comboFinal: 6, comboPousse: 1700 },
    // Poséidon niveau 1, le Harponneur : personne ne l'approche. Le harpon part sur celui qui vient vers lui, le tient au bout de la chaîne, le fait tourner et le jette contre le mur le plus loin.
    harpon: { arme: 0.14, portee: [240, 330, 330], vitesse: 950, rayon: 10, degats: 3.52, distance: 232, tour: [0.35, 0.6], jet: 1500, mur: 14.1, sonne: 0.15, retour: 0.4, reserve: 2,
      // niveau 2 : tenu par un tentacule, il lance d'un seul geste. tenir + elan + coup : durées ; un peu en arrière (recul), puis un quart de tour (angle) ; depart : direction du lâcher, après la fin du geste
      quart: { tenir: 0.08, elan: 0.26, coup: 0.3, recul: 0.34, angle: 1.49, depart: [0.7, 1.4], distance: 214 } },
    // Poséidon niveau 2, le canon à eau du bras gauche : repousse un ennemi proche jusqu'au mur et l'y colle. Portée comptée depuis le bord de la bille (la moitié du harpon) ; murDegats seulement contre un mur
    jetEau: { portee: 165, longueur: 340, largeur: 14, repos: -2.62, vise: 0.2, tourne: 7, suit: 1.5, duree: 1.3, pousse: 380, murDegats: 2.35, murTous: 0.3, attente: 4, premier: 1, combo: 1.6 },
    // Poséidon niveau 3, la pieuvre : quatre tentacules. Le harpon reste en main (court : il pique ce qui passe tout près) ; prise : une tentacule nue attrape plus loin, ramène, et plante sur le harpon ; encre : l'autre crache une flaque de poison par ses ventouses ; plus le canon du niveau 2
    encre: { premier: 1.6, attente: 6, portee: 440, elan: 0.6, vol: 0.42, rayon: 74, duree: 5, max: 2, ralenti: 0.5, dps: 2.35, poison: 2 },
    court: { arme: 0.24, portee: 172, allonge: 192, distance: 188 },
    prise: { premier: 1.2, attente: 4.5, portee: 340, lance: 0.26, enroule: 0.3, ramene: 0.75, vers: -0.3, detour: 0.7 },
    // niveauMax : 1 = les niveaux 2 (tentacules, canon) et 3 (pieuvre) sont mis de côté depuis le 27 décembre ; leur code reste, 3 pour les remettre
    // glisse : il surfe et choisit sa vitesse, de min à max fois la normale, selon le niveau (jamais tout à fait 0, sinon il perdrait sa direction). Il regarde « horizon » secondes devant lui, toutes les « tous » secondes ; souple : combien elle peut changer par seconde ; avance : PV d'avance pour chercher le choc au lieu de l'éviter
    poseidon: { periode: [3.6, 3.6, 3.6], niveauMax: 1, glisse: { min: [0.5, 0.25, 0.04], max: [1.5, 1.75, 2], horizon: 0.9, tous: 0.05, souple: 5, marge: 10, avance: 15 }, force: 0.852, forceNiv: [1, 1, 1] },
    // Passifs
    epines: { bonus: [0.7, 0.95, 1.1], saigne: 2, dps: 0.15},
    turbo: { vitesse: [1.2, 1.3, 1.42] },
    mini: { taille: [0.7, 0.62, 0.55], vitesse: [1.4, 1.55, 1.7] },
    gros_coeur: { pv: [7, 10, 13], parElimination: 10 },
    regen: { pvs: [0.2, 0.27, 0.34], calme: 3, calmeMult: 1.5},
    lourde: { pousse: [800, 875, 875], mur: 2 },
    stabilisateur: { deplace: [0.25, 0.5, 1], freine: [0.25, 0.5, 0.75] },   // part enlevée : aux poussées, aspirations et colle (1 = immunisé) ; aux ralentis, au gel, à la paralysie et au temps ralenti
    sang_froid: { facteur: [0.75, 0.5, 0.25] },   // ce qui reste de la durée des effets
    glu: { colle: [0.25, 0.5, 0.75], ralenti: [0.65, 0.6, 0.55], duree: [1.25, 1.5, 1.75], repos: 1.5 },   // colle : l'ennemi reste accroché à la bille ; puis ralenti pendant duree ; repos : temps libre avant d'être recollé
    premier_sang: { bonus: [5.5, 8, 10.5], frais: 10 },
    vampire: { soin: [0.12, 0.16, 0.21] },
    carapace: { reduction: [0.095, 0.15, 0.17] },
    rage: { bonus: [0.2, 0.27, 0.34] },
    geante: { taille: [1.15, 1.2, 1.25], vitesse: [0.92, 0.89, 0.86] },   // plus elle est grosse, moins elle va vite ; la taille réduit déjà les dégâts reçus (carrure)
    rebond: { duree: [0.2, 0.3, 0.38] },
    riposte: { part: [0.095, 0.13, 0.2] },
    critique: { chance: [0.14, 0.2, 0.27], mult: 2 },
    recharge: { facteur: [0.8, 0.72, 0.65] },
    explosion: { degats: [30, 50, 70], rayon: [130, 160, 160], pousse: 700 },
    insaisissable: { chance: [0.1, 0.15, 0.21] },
    echo: { echos: [1, 1, 2], retard: 0.5, lent: [1.25, 1.25, 1.25], force: [0.82, 1, 1], suite: 0.9 },   // suite : un pouvoir qui dure (laser, nuage, miroir…) est prolongé de cette part de sa durée
    dernier_souffle: { pv: [1, 4, 10], duree: [1.9, 2.3, 3] },   // une seule fois par manche
    // Pendule du chaos : des bras articulés, une masse au bout. bras : longueurs, du centre de la bille à la masse, pour chaque pendule et chaque niveau ;
    // moteurs : vitesses (rad/s) tirées au hasard, une par bras, tenues un moment (tenue) puis changées ; vite : vitesses de la masse qui donnent les dégâts mini et maxi
    chaos: { choc: 3, bras: [[[110, 86]], [[104, 76, 62]], [[104, 76, 62], [110, 86]]], masse: 23, moteurs: [[2.5, 7], [6, 15], [7, 17]], tenue: [0.3, 1.2],
      degats: [[4.5, 10], [6, 13.5], [6, 13.5]], vite: [200, 950], tous: [0.95, 0.75, 1.65], pousse: 380, max: 1150, echo: 0.4 },
    // Épée volante : pointe vers l'extérieur, elle tourne à vitesse régulière (tour : rad/s) et coupe une fois à chaque passage.
    // ecart : du bord de la bille au pommeau ; garde : du pommeau à la garde ; lame et large : longueur et demi-largeur de la lame, par niveau
    // Batte : comme l'épée, mais solide. long : du manche au bout ; fin, gros : demi-épaisseur du manche et du bout ; pousse : la force du coup ; renvoi : les tirs renvoyés vont un peu plus vite
    batte: { choc: 3, nombre: [1, 1, 2], tour: [3.77, 3.77, 2.51], ecart: 6, long: [82, 100, 100], fin: 5, gros: [9, 12, 15], degats: [8, 9, 9], tous: [0.3, 0.3, 3.2], pousse: [620, 760, 700], renvoi: 1.15, echo: 0.4,
      barbele: { ticks: 4, degats: 1 },   // niveau 3 : l'ennemi cogné saigne, « degats » par seconde, « ticks » fois
      force: 1, forceNiv: [1, 1, 1] },
    epee: { choc: 3, nombre: [1, 1, 2], tour: [3.77, 3.77, 3.14], ecart: 8, garde: 25.2, lame: [57.6, 75.6, 75.6], large: [10.2, 14.4, 14.4], degats: [7.5, 9, 9], tous: [0.3, 0.3, 2.5], pousse: 260, echo: 0.4 },
    // Prisonnier : des chaînes souples attachées à la bille, qui tournent (tour : rad/s) et traînent derrière comme des fouets.
    // maillons, long : nombre et longueur ; courbe : de combien le bout est en retard (rad) ; onde : le serpentement ; epais : demi-largeur de la chaîne
    prisonnier: { choc: [2, 2, 2.5], nombre: [2, 2, 2], tour: 4.3982, maillons: [10, 11, 12], long: 13.4, courbe: 1.15, onde: 0.16, epais: 7.5, degats: [5.75, 6.75, 7], tous: [0.9, 1, 1.5], pousse: 240,
      periode: [8, 8, 10], cellule: { rayon: 85, marge: 36, depart: 1.6, ouvert: 1.15, ferme: 0.4, attente: 5, entre: 0.86, serre: 0.18, mur: 18, sortie: 700, duree: [2, 1.8, 2], degats: [1.2, 1.9, 2], tous: 0.9, brise: 0.4 }, cle: { rayon: 18, delai: 5, loin: 200, bord: 60 },   // niveau 2 : la cellule, posée au hasard. ouvert : un peu plus large tant qu'elle est vide ; entre : on est pris dès que le milieu de la bille passe cette part du rayon ; mur : épaisseur pour les billes dehors. cle (niveau 3) : la clé du cadenas ; au bout de « delai » secondes, il casse tout seul
      echo: 0.4 },
    prolonge: { facteur: [1.35, 1.55, 1.8] },   // Prolongation : la durée du pouvoir est multipliée ; ou ses dégâts, s'il n'a pas de durée
    demesure: { taille: [1.3, 1.5, 1.7] },
    crescendo: { pas: [0.055, 0.075, 0.095], plancher: [0.5, 0.4, 0.4] },
    bulle: { periode: [16, 13, 11] },
    // ---- Passifs du 28 décembre. Argent :
    depart_canon: { vitesse: 2, duree: [6, 8, 12] },
    reveil: { reduction: [0.25, 0.33, 0.4], duree: [8, 9, 10.5] },
    achevement: { sous: 40, bonus: [0.23, 0.32, 0.49] },
    tueur_geants: { bonus: [0.11, 0.19, 0.27] },
    opportuniste: { bonus: [0.21, 0.28, 0.38] },
    sursaut: { sous: 50, soin: [6.5, 10, 13] },
    evasion: { sous: 0.3, vitesse: [1.5, 1.75, 2] },   // sous : part des PV
    repousseur: { seuils: [60, 30], rayon: [240, 320, 420], pousse: 2000, ralenti: 0.35, duree: [4, 5, 6.5] },
    mur_douillet: { tous: [4, 3, 2], soin: [0.65, 0.7, 0.75] },
    deja_pret: { avance: 0.4, vite: [0, 1, 2], acceleration: 2 },   // avance : le pouvoir part 0,4 s après le début ; vite : nombre de recharges suivantes accélérées
    // Or :
    puissance: { bonus: [0.15, 0.23, 0.34] },
    trois_chocs: { tous: 3, mult: [1.9, 2.3, 2.7] },
    coup_de_jus: { avance: [1.05, 1.35, 2.3] },
    brise_armure: { pas: [0.02, 0.03, 0.04], max: [0.17, 0.23, 0.31] },
    retrecisseur: { pas: [0.023, 0.032, 0.041], max: [0.15, 0.2, 0.24] },
    neige: { tous: 5, pv: [1, 1.5, 2], taille: 0.03, fois: 8 },
    elan: { parSec: [0.38, 0.5, 0.75], max: [6.5, 8.5, 11] },
    pacte: { pv: [-20, -18, -16], bonus: [0.37, 0.43, 0.5] },
    douleur: { part: 0.5, retard: 3, efface: [0.095, 0.18, 0.25] },   // efface : la part des dégâts retardés qui disparaît
    aimant: { virage: [1, 1.5, 2] },   // radians par seconde : elle tourne doucement vers l'ennemi le plus proche
    // Prismatiques :
    forme_finale: { sous: 40, duree: [8.5, 12, 13.5], taille: 1.3, vitesse: 1.3, reduction: [0.16, 0.29, 0.31] },   // la taille réduit déjà les dégâts reçus de 18 %
    poupee: { pv: [16, 26, 36], taille: 0.7, repit: 1 },
    intouchable: { duree: [1, 1.25, 1.6], repos: 5 },   // repos : jamais deux fois en moins de 5 s
    copieur: {},
    // ---- Passifs qui grandissent d'une manche à l'autre : le compteur de chaque joueur (j.cumuls) est gardé par le serveur ; la manche en cours compte aussi.
    entrainement: { bonus: [0.025, 0.04, 0.055] },
    rancune: { bonus: [0.06, 0.09, 0.13] },
    acier: { pv: [0.3, 0.4, 0.55] },
    collection: { bonus: [0.035, 0.05, 0.07] },
    croissance: { taille: [0.02, 0.035, 0.045], pv: [3, 4.5, 5.5] },
    moisson: { pas: [0.015, 0.018, 0.025], max: [0.5, 0.65, 0.95] },
    quete: { but: 20, bonus: [0.6, 1, 1.35] },
    evolution: {}, metamorphose: {}, pandore: {}, transmutation: {},   // le serveur change les cartes au début de la manche (bvb_transformer) ; metamorphose : j.forme
  };
  // Mort subite : après « debut » secondes, tous les dégâts montent de « pas » toutes les « tous » secondes (dès le début : +20 %). Jamais en mode test, ni dans le simulateur, ni face à la cible.
  const SUBITE = { debut: 40, tous: 5, pas: 0.2, attire: 0.35 };   // attire : dès le 2e cran, les billes tournent un peu vers l'ennemi le plus proche (radians par seconde et par cran), pour qu'elles finissent par se croiser
  // Élan : plus une bille va vite, plus son choc fait mal (vitesse normale : 5 ; ×1,45 : 6,5 ; ×2 : 8, le maximum). Jamais moins de 5. Le Ballon qui se vide garde ses propres bonus.
  // Carrure : plus une bille est grosse, moins elle prend de dégâts, de toute sorte (Géante : −15 %) ; plus petite, elle en prend plus (Mini : +10 %). Le Ballon gonflé ne compte pas.
  const ELAN = { force: 0.65, max: 1.6 }, CARRURE = { gros: 0.6, petit: 0.4, min: 0.8 };
  const elan = (b) => (b.vidangeFin > b.t || ancre(b) ? 1 : borne(1 + ELAN.force * (Math.sqrt(b.vx * b.vx + b.vy * b.vy) / VITESSE - 1), 1, ELAN.max));
  const carrure = (b) => { const k = b.r0 / RAYON - 1; return k > 0 ? Math.max(CARRURE.min, 1 - CARRURE.gros * k) : 1 - CARRURE.petit * k; };
  const POUVOIRS = ["pics", "trou_noir", "parasite", "missile", "taureau", "feu", "bombe", "puante", "ballon", "onde",
    "eclair", "canon", "champ", "toile", "tourelle", "blast", "glace", "miroir", "teleporteur", "portail", "oeil", "chaos", "epee", "batte",
    "ange", "chrono", "roi", "samourai", "poseidon", "prisonnier", "joker", "roulette"];
  // Pouvoirs sans rien à agrandir : Démesure leur donne des dégâts à la place.
  const SANS_TAILLE = new Set(["parasite", "taureau", "eclair", "ballon", "roulette"]);
  // La roulette : le 0 vert puis 1 à 24, mélangés comme sur une vraie roulette ; une case sur deux est rouge.
  const CASES = [0, 13, 6, 23, 16, 9, 2, 19, 12, 5, 22, 15, 8, 1, 18, 11, 4, 21, 14, 7, 24, 17, 10, 3, 20], ROUGES = new Set(CASES.filter((v, i) => i % 2));

  // ------------------------------------------------------------------ Petites aides
  const nv = (b, id) => b.niv[id] || 0;                 // niveau de la carte (0 = pas la carte)
  const a = (b, id) => !!b.niv[id];
  const vrai = (b, id) => (b.enchaine ? b.enchaine.niv : b.niv)[id] || 0;   // le vrai niveau, même pour une bille enchaînée (Prisonnier niveau 3) : ce qu'elle a déjà posé dans l'arène garde sa force
  // Prolongation (passif Prismatique) : la durée propre à chaque pouvoir, allongée ici d'un seul coup (combat et dessin) ; les autres durées passent par « long ». Un pouvoir permanent ou instantané n'y gagne rien.
  const DUREE_DE = { trou_noir: "duree", puante: "emission", eclair: "paralysie", miroir: "vie", ange: "tirs", feu: "souffle", glace: "souffle", pics: "duree", chrono: "tour" };
  const long = (b) => { const k = vrai(b, "prolonge"); return k ? REGLES.prolonge.facteur[k - 1] : 1; };
  function V(b, id, cle) { const v = REGLES[id][cle], x = Array.isArray(v) ? v[Math.max(1, vrai(b, id)) - 1] : v; return DUREE_DE[id] === cle ? x * long(b) : x; }
  const forcePlusieurs = (b, id) => plusieurs(b, id)?.force[Math.max(1, vrai(b, id)) - 1] ?? 1;
  const chocDe = (b) => { const id = b.enchaine ? b.enchaine.pouvoir : b.pouvoir; return plusieurs(b, id)?.choc?.[Math.max(1, vrai(b, id)) - 1] ?? (id && REGLES[id]?.choc ? V(b, id, "choc") : DEGATS); };   // dégâts de base d'un choc : entre 2 et 6 selon le pouvoir (5 sans pouvoir)
  const V2 = (b, id, v) => (Array.isArray(v) ? v[Math.max(1, vrai(b, id)) - 1] : v);   // même chose pour une valeur rangée plus loin dans la règle
  const vivant = (b) => b.pv > 0;
  const ennemis = (u, w) => u.proprio !== w.proprio;   // (les équipes viendront au chapitre 3)
  const T = (b) => (vrai(b, "demesure") && !SANS_TAILLE.has(b.enchaine ? b.enchaine.pouvoir : b.pouvoir) ? V(b, "demesure", "taille") : 1);   // taille des créations du pouvoir
  function P(b, x) {   // dégâts du pouvoir : force réglée en simulation (par niveau), Démesure (pouvoirs sans taille), Crescendo niveau 3
    const id = b.enchaine ? b.enchaine.pouvoir : b.pouvoir, R = REGLES[id];
    let m = R ? (R.force ?? 1) * (R.forceNiv ? R.forceNiv[Math.max(1, vrai(b, id)) - 1] ?? 1 : 1) : 1;
    const nbF = forcePlusieurs(b, id);
    if (vrai(b, "moisson")) m *= 1 + Math.min(V(b, "moisson", "max"), V(b, "moisson", "pas") * total(b, "moisson"));
    if (vrai(b, "echo") && !permanent(b)) m *= V(b, "echo", "force");
    if (vrai(b, "puissance")) m *= 1 + V(b, "puissance", "bonus");
    return nbF * (x * m);
  }
  const permanent = (b) => b.charge == null || b.pouvoir === "oeil";   // un pouvoir qui agit sans arrêt : rien à recharger
  const PASSIFS_ARGENT = new Set(["epines", "turbo", "mini", "gros_coeur", "regen", "lourde", "stabilisateur", "sang_froid", "glu", "premier_sang", "depart_canon", "reveil", "achevement", "tueur_geants", "opportuniste", "sursaut", "evasion", "repousseur", "mur_douillet", "deja_pret",
    "entrainement", "acier", "rancune", "collection", "transmutation"]);
  const COMPTES = ["acier", "moisson", "quete"];   // compteurs tenus pendant le combat, renvoyés au serveur à la fin
  const total = (b, id) => (b.cumuls[id] || 0) + (b.compte[id] || 0);
  const allieDe = (bs, b) => bs[b.proprio];
  // Adversaires vivants (les vraies billes, pas les clones), du plus proche au plus loin.
  function cibles(bs, b, x = b.x, y = b.y, sauf = null) {
    const l = [];
    for (const w of bs) if (w !== b && vivant(w) && ennemis(b, w) && w !== sauf && !(sauf && sauf.includes?.(w))) l.push(w);
    l.sort((u, v) => (d2(u.x, u.y, x, y) - d2(v.x, v.y, x, y)) || u.place - v.place);
    return l;
  }
  const proche = (bs, b, x, y, sauf) => cibles(bs, b, x, y, sauf)[0];
  function E(bs, e) { bs.ev.push(e); }
  function pret(bs, cle, attente) { const n = bs.n; if (n < (bs.cd[cle] ?? -1)) return false; bs.cd[cle] = n + attente; return true; }
  function retard(bs, b, apres, f) { bs.retards.push({ b, quand: b.t + apres, f }); }
  // Hasard identique sur tous les écrans : graine tirée des départs (envoyés par le serveur).
  function alea(bs) {
    let h = 2166136261;
    for (const b of bs) { h = Math.imul(h ^ Math.round(b.x * 1000), 16777619); h = Math.imul(h ^ Math.round(b.y * 1000), 16777619); h = Math.imul(h ^ Math.round(b.vx * 1000), 16777619); }
    let x = h >>> 0;
    return () => { x = (x + 0x6D2B79F5) >>> 0; let z = x; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
  }

  // ------------------------------------------------------------------ Création du combat
  function rayonDe(cartes, niveaux = []) {
    const niv = {}; cartes.forEach((c, i) => { niv[c] = Math.max(1, Math.min(3, +niveaux[i] || 1)); });
    const b = { niv };
    let r = RAYON;
    if (a(b, "geante")) r = Math.round(RAYON * V(b, "geante", "taille"));
    else if (a(b, "mini")) r = Math.round(RAYON * V(b, "mini", "taille"));
    return r;
  }
  function nouvelleBille(place, cartes, niveaux, x, y, dx, dy, nb) {
    const niv = {}; cartes.forEach((c, i) => { niv[c] = Math.max(1, Math.min(3, +niveaux[i] || 1)); });
    const pv0 = cartes.find((c) => POUVOIRS.includes(c));
    const b = { nb, lent: (Array.isArray(PLUSIEURS[nb]?.[pv0]?.lent) ? PLUSIEURS[nb][pv0].lent[niv[pv0] - 1] : PLUSIEURS[nb]?.[pv0]?.lent) ?? rythmeDe(nb), id: place, place, proprio: place, x, y, vx: 0, vy: 0, kx: 0, ky: 0, cartes, niv, t: 0, dt: 1,
      pouvoir: cartes.find((c) => POUVOIRS.includes(c)) || null,
      charge: 0.5, pret: false, pretBonus: 0, nbDecl: 0,
      poison: null, brulure: null, parasites: [], saigne: null, puantes: {}, morsures: {}, ralentis: [],
      gelFin: -1, gelPar: -1, paraFin: -1, colle: null, boostFin: -1, chargeFin: -1, attireFin: -1, invincibleFin: -1, 
      cumuls: {}, compte: {}, nbChocs: 0, dernierChoc: 0, murs: 0, neiges: 0, repousses: 0, casse: 0, faible: 0, differe: null, formeFin: -1, intouchable: 0,
      dernierCoup: -1e9, touches: {}, ecrase: null, bouclierV: 0, soinAff: 0, froid: 0 };
    b.r0 = rayonDe(cartes, niveaux); b.r = b.r0;
    let v = VITESSE, pv = pvDepart(nb);
    if (a(b, "turbo")) v *= V(b, "turbo", "vitesse");
    if (a(b, "geante")) v *= V(b, "geante", "vitesse");
    if (a(b, "mini")) v *= V(b, "mini", "vitesse");
    if (a(b, "gros_coeur")) pv += V(b, "gros_coeur", "pv");
    if (a(b, "pacte")) pv += V(b, "pacte", "pv");
    b.vitesse = v; b.pvmax = pv; b.pv = pv;
    b.vx = dx * v; b.vy = dy * v;
    if (a(b, "dernier_souffle")) b.souffles = 1;
    if (a(b, "bulle")) b.bulle = { la: true, prochain: 0 };
    return b;
  }
  const PV_SAC = 999;
  function creer(p) {
    const n = p.joueurs.length, bs = [], taille = p.taille || tailleArene(n), k = taille / 640; poserArene(taille); bs.taille = taille;
    if (k !== 1) p = { ...p, joueurs: p.joueurs.map((j) => (j.depart ? { ...j, depart: { ...j.depart, x: j.depart.x * k, y: j.depart.y * k } } : j)) };
    for (let place = 0; place < n; place++) {
      const j = p.joueurs.find((x) => x.place === place) || {}, d = j.depart || {};
      bs.push(nouvelleBille(place, j.cartes || [], j.niveaux || [], +d.x, +d.y, +d.dx, +d.dy, n));
    }
    // Cible du mode test (j.sac) : elle ne fait aucun dégât et ne meurt jamais (ses PV se rechargent d'un coup).
    bs.alea = alea(bs);
    for (const j of p.joueurs) if (j.forme && bs[j.place] && a(bs[j.place], "metamorphose") && !a(bs[j.place], j.forme)) {   // Métamorphose : le passif de cette manche, au niveau de la carte
      const b = bs[j.place], d = j.depart || {}; bs[j.place] = nouvelleBille(b.place, [...b.cartes, j.forme], [...b.cartes.map((x) => nv(b, x)), nv(b, "metamorphose")], +d.x, +d.y, +d.dx, +d.dy, n); bs[j.place].forme2 = j.forme;
    }
    for (const b of [...bs]) if (a(b, "copieur")) copier(bs, b, p.joueurs.find((x) => x.place === b.place), n);
    for (const b of bs) grandir(b, p.joueurs.find((x) => x.place === b.place)?.cumuls);
    p.joueurs.forEach((j) => { if (j.sac && bs[j.place]) { const b = bs[j.place]; b.sac = true; b.pv = b.pvmax = PV_SAC; } });
    bs.n = 0; bs.arret = 0; bs.arretFin = 0; bs.ev = []; bs.cd = {}; bs.retards = []; bs.idObj = 0; bs.clones = [];
    bs.pics = []; bs.feux = []; bs.glaces = []; bs.fils = []; bs.bombes = []; bs.tourelles = []; bs.projs = []; bs.nuages = []; bs.flaques = []; bs.cadrans = []; bs.explosions = [];
    bs.subite = !p.mode_test && !bs.some((b) => b.sac); bs.crans = 0;   // crans : combien de fois la mort subite a fait monter les dégâts
    bs.stats = bs.map(() => ({ inflige: 0, subi: 0, chocs: 0, soin: 0, par: {}, det: {} }));   // det : les mêmes dégâts, répartis entre le pouvoir, les chocs et chaque passif (écran des stats)
    for (const b of bs) { initPouvoir(bs, b); dejaPret(b); }
    return bs;
  }
  // Copieur : au début du combat, il prend un passif au hasard chez un adversaire, au niveau de Copieur (si personne n'en a, un passif Argent).
  const COPIE_SINON = ["epines", "turbo", "gros_coeur", "regen", "lourde", "glu", "premier_sang", "sursaut", "achevement"];
  function copier(bs, b, j, n) {
    const bon = (c) => !POUVOIRS.includes(c) && !NON_COPIES.has(c) && REGLES[c] && !a(b, c) && !(c === "mini" && a(b, "geante")) && !(c === "geante" && a(b, "mini"));
    let l = [...new Set(bs.filter((w) => w !== b).flatMap((w) => w.cartes.filter((c) => c !== w.copie)))].filter(bon);
    if (!l.length) l = COPIE_SINON.filter(bon);
    const c = l[Math.floor(bs.alea() * l.length)], d = j.depart || {}, neuve = nouvelleBille(b.place, [...b.cartes, c], [...b.cartes.map((x) => nv(b, x)), nv(b, "copieur")], +d.x, +d.y, +d.dx, +d.dy, n);
    neuve.copie = c; bs[b.place] = neuve;
  }
  const NON_COPIES = new Set(["copieur", "explosion", "evolution", "metamorphose", "pandore", "transmutation"]);
  const tailleCroissance = (b, cumuls) => (a(b, "croissance") ? 1 + V(b, "croissance", "taille") * ((+cumuls?.croissance || 0) + 1) : 1);
  function grandir(b, cumuls) {   // ce que les manches d'avant ont apporté
    b.cumuls = {}; for (const c of b.cartes) if (+cumuls?.[c] > 0) b.cumuls[c] = +cumuls[c];
    b.compte = {};
    let pv = 0;
    if (a(b, "croissance")) { const k = tailleCroissance(b, b.cumuls); b.r0 *= k; b.r *= k; pv += V(b, "croissance", "pv") * ((b.cumuls.croissance || 0) + 1); }
    if (a(b, "acier")) pv += Math.floor(V(b, "acier", "pv") * (b.cumuls.acier || 0));
    b.pv += pv; b.pvmax += pv;
  }
  const rayonDepart = (j) => rayonDe(j.cartes || [], j.niveaux || []) * tailleCroissance({ niv: Object.fromEntries((j.cartes || []).map((c, i) => [c, Math.max(1, Math.min(3, +j.niveaux?.[i] || 1))])) }, j.cumuls);
  function compter(b, id) { if (!b.clone && a(b, id)) b.compte[id] = (b.compte[id] || 0) + 1; }
  function dejaPret(b) {   // Déjà prêt : le pouvoir part presque tout de suite
    if (!a(b, "deja_pret") || !b.pouvoir || permanent(b)) return;
    if (b.pouvoir === "ballon") b.gonfle = 1;
    else b.charge = Math.max(0, 1 - S(REGLES.deja_pret.avance) / periode(b));
    b.vite = V(b, "deja_pret", "vite") + 1;
  }
  function initPouvoir(bs, b) {
    const id = b.pouvoir;
    if (id === "blast") b.blastA0 = bs.alea() * TOUR;
    if (id === "ange") {
      b.virage = 0; b.tourneV = 0; b.tourneCible = 0; b.faisceaux = [];
    }
    if (id === "oeil") b.yeux = Array.from({ length: V(b, "oeil", "yeux") }, () => ({ cible: null, debut: 0, prochain: 0, coupe: -1 }));
    if (id === "chaos") { b.charge = null; b.pendules = V(b, "chaos", "bras").map((bras, k) => nouveauPendule(bs, b, bras, k)); }   // permanent : pas de recharge
    if (id === "prisonnier") { if (nv(b, "prisonnier") < 2) b.charge = null; b.cellules = []; b.chaineA = angleNorm(bs.alea() * TOUR); }   // les chaînes sont permanentes ; la recharge est celle de la cellule (niveau 2)
    if (id === "batte") { b.charge = null; b.batteA = angleNorm(bs.alea() * TOUR); }   // permanente : pas de recharge
    if (id === "roulette") tirerRoulette(bs, b);
    if (id === "champ" || id === "toile" || id === "portail") b.charge = null;   // permanents : le champ reste allumé, chaque mur touché fait un fil
    if (id === "epee") { b.charge = null; b.epeeA = angleNorm(bs.alea() * TOUR); b.epeeDans = {}; }   // permanente : pas de recharge
    if (id === "roi") initGardes(bs, b);
    if (id === "samourai") { b.katana = 0; b.katanaA = 0; }
    if (id === "poseidon") {
      const niv = Math.min(nv(b, "poseidon"), REGLES.poseidon.niveauMax); b.glisse = b.glisseBut = 1; b.glisseA = 0; b.harpon = { etat: "pret", x: b.x, y: b.y, ang: 0, cible: null, fin: 0, fait: 0 }; b.harpons = 0;
      if (niv >= 2) b.jetEau = { etat: "attend", ang: REGLES.jetEau.repos, cible: null, debut: 0, fin: S(REGLES.jetEau.premier), long: 0, touche: false, mur: false, tick: 0, combo: null, comboFin: -1 };
      if (niv === 3) {
        b.encre = { etat: "attend", debut: 0, fin: S(REGLES.encre.premier), cible: null, x: 0, y: 0 };
        b.prise = { etat: "attend", debut: 0, fin: S(REGLES.prise.premier), cible: null, a0: 0, a1: 0, d0: 0 };
      }
    }
    if (id === "ballon") { b.gonfle = 0; b.charge = 0; b.vidangeFin = -1; }
    if (id === "chrono") { b.chronoFin = -1; b.minuit = null; }   // chronoFin : fin de l'arrêt du temps (niveau 3)
  }

  // Entraînement seulement : la bille change de niveaux en plein combat. Elle repart à neuf, sur place, et ce qui traîne dans l'arène est retiré.
  function changerNiveaux(bs, b, niveaux) {
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, cumuls = b.cumuls, copie = b.copie, neuve = nouvelleBille(b.place, b.cartes, copie ? b.cartes.map((c, i) => (c === copie ? niveaux[b.cartes.indexOf("copieur")] : niveaux[i])) : niveaux, b.x, b.y, b.vx / v, b.vy / v, bs.length);
    for (const k of Object.keys(b)) delete b[k];
    Object.assign(b, neuve); if (copie) b.copie = copie; grandir(b, cumuls);
    for (const k of ["pics", "feux", "glaces", "fils", "bombes", "tourelles", "projs", "nuages", "flaques", "cadrans", "explosions", "retards", "clones"]) bs[k] = [];
    bs.cd = {};
    for (const w of bs) if (w !== b) Object.assign(w, { poison: null, brulure: null, parasites: [], saigne: null, puantes: {}, morsures: {}, ralentis: [], gelFin: -1, paraFin: -1, colle: null, ecrase: null, touches: {}, jete: null, tenuPar: null, arrose: null, lieFin: -1, casse: 0, faible: 0, differe: null });
    initPouvoir(bs, b);
    if (typeof b.charge === "number" && b.pouvoir !== "ballon") b.charge = 0.85;   // le pouvoir part vite, pour le voir tout de suite
  }

  // ------------------------------------------------------------------ Temps : Chronomancien (cadrans au sol, et arrêt complet à Minuit)
  function facteurTemps(bs, proprio, x, y, b) {
    let f = 1;
    if (b && b.pouvoir === "chrono" && b.chronoFin > b.t) return 1;   // deux Chronomanciens actifs restent normaux l'un pour l'autre
    for (const c of bs) if (c.pouvoir === "chrono" && vivant(c) && c.proprio !== proprio && c.chronoFin > c.t) f = 0;
    if (f > 0) for (const c of bs) if (c.pouvoir === "chrono" && vivant(c) && c.proprio !== proprio) { const r = V(c, "chrono", "aura") * T(c); if (r > 0 && d2(x, y, c.x, c.y) < r * r) f = Math.min(f, V(c, "chrono", "auraRalenti")); }
    if (f > 0) for (const q of bs.cadrans) if (q.place !== proprio && q.etat !== "fini" && !bs[q.place].enchaine && d2(x, y, q.x, q.y) < q.r * q.r) { const R = REGLES.chrono, c = bs[q.place], k = b && !b.clone && vrai(c, "chrono") === 3 ? q.depuis?.[b.place] : null; f = Math.min(f, k == null ? V(c, "chrono", "ralenti") : 1 / (1 / R.ralenti[2] + R.cran * Math.floor((bs.n - k) / S(R.palier)))); }
    if (b && f < 1) f = 1 - (1 - f) * glisse(b);
    return f;
  }

  // ------------------------------------------------------------------ Système de dégâts unifié
  // src = { de: bille qui frappe (ou null), type: "choc" | "proj" | "laser" | "zone" | "explosion" | "dot" | "riposte", carte }
  // Ordre : invincibilité → bonus de l'attaquant (Rage, Critique) → esquive (Insaisissable) → Bouclier bulle → réductions
  // (Carapace, Ballon) → anneaux de l'Ange → PV ; puis Vampire, Riposte, stats, Ballon qui gonfle, mort.
  // Stats : partage un coup de m PV entre sa source et les passifs qui l'ont renforcé (la somme fait toujours m).
  function repartir(det, de, source, m, parts, plein) {
    let reste = m;
    const q = plein > 0 ? m / plein : 0, donner = (id, x) => { det[id] = (det[id] || 0) + x; reste -= x; };
    if (parts) for (let i = 0; i < parts.length; i += 2) if (parts[i + 1] > 0) donner(parts[i], parts[i + 1] * q);
    if (source === (de.enchaine ? de.enchaine.pouvoir : de.pouvoir)) {   // les passifs déjà comptés dans P()
      if (vrai(de, "puissance")) { const k = 1 + V(de, "puissance", "bonus"); donner("puissance", reste * (1 - 1 / k)); }
      if (vrai(de, "moisson")) { const k = 1 + Math.min(V(de, "moisson", "max"), V(de, "moisson", "pas") * total(de, "moisson")); if (k > 1) donner("moisson", reste * (1 - 1 / k)); }
    }
    det[source] = (det[source] || 0) + reste;
  }
  function blesser(bs, cible, montant, src) {
    if (!vivant(cible) || !(montant > 0)) return 0;
    if (cible.clone) return 0;
    const de = src.de && src.de.clone ? bs[src.de.proprio] : src.de;
    if (de && de !== cible && !ennemis(de, cible)) return 0;
    if (de && de.sac && de !== cible) return 0;
    if (cible.invincibleFin > cible.t) { E(bs, { quoi: "immunise", place: cible.place, x: cible.x, y: cible.y }); return 0; }
    let m = montant, crit = false; const brut = src.brut;   // brut : dégâts retardés (Douleur différée), déjà calculés quand le coup est tombé
    if (!brut && bs.crans && src.type !== "riposte") m *= 1 + SUBITE.pas * bs.crans;   // mort subite (la Riposte part d'un coup déjà augmenté)
    const dot = src.type === "dot", parts = de && de !== cible && !brut ? [] : null;   // parts : ce que chaque carte ajoute au coup (seulement pour les stats, ne change rien au combat)
    if (parts && src.bonus) { const k = m / montant; for (let i = 0; i < src.bonus.length; i += 2) parts.push(src.bonus[i], src.bonus[i + 1] * k); }
    const fois = (id, k) => { if (parts) parts.push(id, m * (k - 1)); m *= k; };
    if (de && src.type !== "riposte" && !brut) {
      if (a(de, "achevement") && cible.pv <= REGLES.achevement.sous) fois("achevement", 1 + V(de, "achevement", "bonus"));
      if (a(de, "tueur_geants") && cible.pv > de.pv) fois("tueur_geants", 1 + V(de, "tueur_geants", "bonus"));
      if (a(de, "opportuniste") && affaibli(cible)) fois("opportuniste", 1 + V(de, "opportuniste", "bonus"));
      if (a(de, "pacte")) fois("pacte", 1 + V(de, "pacte", "bonus"));
      if (a(de, "entrainement")) fois("entrainement", 1 + V(de, "entrainement", "bonus") * ((de.cumuls.entrainement || 0) + 1));
      if (a(de, "rancune")) fois("rancune", 1 + V(de, "rancune", "bonus") * (de.cumuls.rancune || 0));
      if (a(de, "collection")) fois("collection", 1 + V(de, "collection", "bonus") * de.cartes.filter((c) => PASSIFS_ARGENT.has(c)).length);
      if (src.type === "choc" && src.carte === "choc" && a(de, "quete") && total(de, "quete") >= REGLES.quete.but) fois("quete", 1 + V(de, "quete", "bonus"));
      if (de.faible > 0) m *= 1 - de.faible;   // Rétrécisseur : il l'a touchée
      if (a(de, "rage")) fois("rage", 1 + V(de, "rage", "bonus") * Math.min(1, (1 - de.pv / de.pvmax) / 0.6));
      if (!dot && a(de, "critique") && bs.alea() < V(de, "critique", "chance")) { fois("critique", V(de, "critique", "mult")); crit = true; }
    }
    const plein = m;   // le coup avant les défenses de la cible
    if (!dot && src.type !== "riposte" && a(cible, "insaisissable") && bs.alea() < V(cible, "insaisissable", "chance")) {
      E(bs, { quoi: "esquive", place: cible.place, x: cible.x, y: cible.y }); return 0;
    }
    if (cible.bulle?.la && !brut) {
      cible.bulle.la = false; cible.bulle.prochain = cible.t + S(V(cible, "bulle", "periode"));
      E(bs, { quoi: "bulle", place: cible.place, x: cible.x, y: cible.y });
      return 0;
    }
    if (!brut) m *= carrure(cible) * (1 + cible.casse);
    if (!brut && a(cible, "reveil") && cible.t < S(V(cible, "reveil", "duree"))) m *= 1 - V(cible, "reveil", "reduction");
    if (!brut && cible.formeFin > cible.t) m *= 1 - REGLES.forme_finale.reduction[Math.max(1, vrai(cible, "forme_finale")) - 1];
    if (!brut && a(cible, "carapace")) m *= 1 - V(cible, "carapace", "reduction");
    if (!brut && cible.pouvoir === "ballon" && cible.vidangeFin > cible.t) m *= 1 - REGLES.ballon.reduction;
    if (cible.anneaux && (cible.anneaux[0].pv > 0 || cible.anneaux[1].pv > 0)) {   // Transcendance : les anneaux prennent tout, l'un après l'autre
      const A = cible.anneaux;
      let k = A[0].pv <= 0 ? 1 : A[1].pv <= 0 ? 0 : A[0].pv !== A[1].pv ? (A[0].pv < A[1].pv ? 0 : 1) : de && de.x > cible.x ? 1 : 0;   // celui déjà entamé, sinon celui du côté du coup
      let reste = m;
      for (let fois = 0; fois < 2 && reste > 0 && A[k].pv > 0; fois++) {
        const pris = Math.min(A[k].pv, reste); A[k].pv -= pris; reste -= pris;
        E(bs, { quoi: "anneau", place: cible.place, k, x: cible.x, y: cible.y });
        if (A[k].pv <= 1e-9) {
          A[k].pv = 0; E(bs, { quoi: "anneauBrise", place: cible.place, k, x: cible.x, y: cible.y });
        }
        k = 1 - k;
      }
      return 0;
    }
    if (cible.bouclierV > 0) { const p = Math.min(cible.bouclierV, m); cible.bouclierV -= p; m -= p; if (m <= 0) return 0; }
    if (!brut && a(cible, "douleur")) {   // la moitié du coup n'arrive que plus tard, tout d'un bloc
      const q = cible.differe ||= { quand: cible.t + S(REGLES.douleur.retard), m: 0, de: null, carte: null }, r = m * REGLES.douleur.part;
      q.m += r * (1 - V(cible, "douleur", "efface")); if (de && de !== cible) q.de = de; q.carte = src.carte || src.type; m -= r;
    }
    if (de && !brut && de !== cible && src.carte === de.pouvoir) compter(de, "moisson");
    if (de && a(de, "brise_armure") && !dot && de !== cible) cible.casse = Math.max(cible.casse, Math.min(V(de, "brise_armure", "max"), cible.casse + V(de, "brise_armure", "pas")));
    if (cible.pouvoir === "trou_noir" && cible.attireFin > cible.t && !cible.sac) { cible.avale = (cible.avale || 0) + m; m *= 1 - (plusieurs(cible, "trou_noir")?.garde[Math.max(1, vrai(cible, "trou_noir")) - 1] ?? 0); }   // Trou noir : tout ce qu'il avale sera renvoyé ; à 3 et 4 joueurs il en prend une partie en moins sur lui, mais le total compte en entier
    if (cible.sac && cible.pv - m < 1) cible.pv = cible.pvmax + m;
    cible.pv -= m; cible.dernierCoup = cible.t;
    if (cible.portails > 0) { E(bs, { quoi: "portailPerdu", place: cible.place, n: cible.portails, x: cible.x, y: cible.y }); cible.portails = 0; }   // Portail : le moindre dégât reçu casse son élan (un coup bloqué ne compte pas)
    if (!dot && m >= ARRET.seuil && src.carte !== "samourai" && !cible.sac && bs.n >= bs.arretFin) { bs.arret = S(ARRET.duree); bs.arretFin = bs.n + S(ARRET.repos); }   // le Samouraï a déjà ses propres arrêts
    const st = bs.stats[cible.place]; st.subi += m;
    if (de && de !== cible) { const s2 = bs.stats[de.place]; s2.inflige += m; const c = src.carte || src.type; s2.par[c] = (s2.par[c] || 0) + m; repartir(s2.det, de, c, m, parts, plein); }
    E(bs, { quoi: "degats", place: cible.place, montant: m, type: src.type, carte: src.carte, de: de ? de.place : -1, crit, x: cible.x, y: cible.y });
    if (cible.pouvoir === "ballon" && !(cible.vidangeFin > cible.t)) cible.gonfle = Math.min(1, cible.gonfle + m / V(cible, "ballon", "seuil") * souffleBallon(cible));
    if (de && de !== cible && vivant(de)) {
      if (a(de, "vampire")) soigner(bs, de, m * V(de, "vampire", "soin"), cible);
      if (a(cible, "riposte") && src.type !== "riposte") {
        const r = m * V(cible, "riposte", "part");
        E(bs, { quoi: "riposte", place: cible.place, cible: de.place });
        blesser(bs, de, r, { de: cible, type: "riposte", carte: "riposte" });
      }
    }
    if (cible.pv <= 0) mourir(bs, cible, de, src); else seuils(bs, cible);
    return m;
  }
  const affaibli = (b) => b.dt < 1 || (b.ralentiPas ?? 1) < 1 || b.gelFin > b.t || b.paraFin > b.t || !!b.colle || !!b.poison || !!b.brulure || !!b.saigne || b.parasites.length > 0 || b.ralentis.some((x) => x.fin > b.t);
  // Passifs qui réagissent quand les PV passent sous un seuil : Sursaut, Repousseur, Forme finale.
  function seuils(bs, b) {
    if (b.clone) return;
    if (a(b, "sursaut") && !b.sursaute && b.pv < REGLES.sursaut.sous) {
      b.sursaute = true; const g = Math.min(V(b, "sursaut", "soin"), b.pvmax - b.pv);
      if (g > 0) { b.pv += g; bs.stats[b.place].soin += g; E(bs, { quoi: "soin", place: b.place, montant: Math.round(g), x: b.x, y: b.y, de: null }); }
    }
    if (a(b, "repousseur")) { const l = REGLES.repousseur.seuils; let k = b.repousses; while (k < l.length && b.pv < l[k]) k++; if (k > b.repousses) { b.repousses = k; repousser(bs, b); } }
    if (a(b, "forme_finale") && !b.forme && b.pv < REGLES.forme_finale.sous) {
      const R = REGLES.forme_finale; b.forme = true; b.formeFin = b.t + S(V(b, "forme_finale", "duree")); b.r0 *= R.taille; b.r *= R.taille; E(bs, { quoi: "forme", place: b.place, x: b.x, y: b.y });
    }
  }
  function repousser(bs, b) {
    const R = REGLES.repousseur, rayon = V(b, "repousseur", "rayon"); E(bs, { quoi: "repousse", place: b.place, x: b.x, y: b.y, rayon });
    for (const w of cibles(bs, b)) {
      const lim = rayon + w.r; if (d2(w.x, w.y, b.x, b.y) >= lim * lim) continue;
      const [ux, uy] = unite(w.x - b.x, w.y - b.y); pousser(w, ux * R.pousse, uy * R.pousse); if (!w.clone) w.ralentis.push({ f: R.ralenti, fin: w.t + dureeSubie(w, S(V(b, "repousseur", "duree")), "ralenti") });
    }
  }
  function soigner(bs, b, m, de = null) {
    if (!vivant(b) || b.clone || !(m > 0)) return 0;
    if (b.saigne && b.saigne.fin > b.t) return 0;   // saignement : pas de soins
    const avant = b.pv;
    b.pv = Math.min(b.pvmax, b.pv + m);
    const g = b.pv - avant;
    if (g > 0) {
      bs.stats[b.place].soin += g; b.soinAff += g;
      if (b.soinAff >= 1) { E(bs, { quoi: "soin", place: b.place, montant: Math.floor(b.soinAff), x: b.x, y: b.y, de: de ? [de.x, de.y] : null }); b.soinAff -= Math.floor(b.soinAff); }
    }
    return g;
  }
  // Poupée russe : la bille éclate, et une plus petite en sort, sans pouvoir ni passif. Tout ce qu'elle avait posé disparaît.
  function renaitre(bs, b) {
    const R = REGLES.poupee, pv = V(b, "poupee", "pv"); b.renait = false; couper(bs, b);
    for (const k of ["pics", "feux", "glaces", "fils", "bombes", "tourelles", "projs", "nuages", "flaques"]) bs[k] = bs[k].filter((o) => o.place !== b.place);
    for (const k of ["clones", "cadrans"]) bs[k] = bs[k].filter((o) => (k === "clones" ? o.proprio : o.place) !== b.place);
    for (const k of RANGE) if (b[k] != null) b[k] = null;
    if (b.formeFin > b.t) b.formeFin = -1;
    Object.assign(b, { enchaine: null, niv: {}, pouvoir: null, charge: null, pret: false, pretBonus: 0, souffle: null, pv, pvmax: pv, vitesse: VITESSE, gonfle: 0, bouclierV: 0, differe: null,
      poison: null, brulure: null, parasites: [], saigne: null, puantes: {}, morsures: {}, ralentis: [], casse: 0, faible: 0, gelFin: -1, paraFin: -1, colle: null, r0: Math.round(RAYON * R.taille), r: Math.round(RAYON * R.taille) });
    b.invincibleFin = b.t + S(R.repit); bs.arret = Math.max(bs.arret, S(ARRET.mort)); normaliser(bs, b);
    E(bs, { quoi: "poupee", place: b.place, x: b.x, y: b.y });
  }
  function mourir(bs, b, de, src) {
    if (b.souffles > 0) {   // Dernier souffle : reste en vie, invincible
      b.souffles--; b.pv = V(b, "dernier_souffle", "pv"); b.invincibleFin = b.t + S(V(b, "dernier_souffle", "duree"));
      E(bs, { quoi: "dernierSouffle", place: b.place, x: b.x, y: b.y }); return;
    }
    if (vrai(b, "poupee") && !b.poupee) { b.pv = V(b, "poupee", "pv"); b.poupee = true; b.renait = true; b.invincibleFin = b.t + S(REGLES.poupee.repit); return; }   // elle renaît à la fin du pas (renaitre)
    bs.arret = Math.max(bs.arret, S(ARRET.mort)); b.pvFin = b.pv; b.pv = 0; b.mortN = bs.n;   // l'instant de l'élimination : le classement des manches à 3 joueurs ou plus
    E(bs, { quoi: "mort", place: b.place, x: b.x, y: b.y, de: de ? de.place : -1, carte: src.carte || src.type });
    bs.clones = bs.clones.filter((c) => c.proprio !== b.place); bs.cadrans = bs.cadrans.filter((q) => q.place !== b.place);
    if (de && de !== b && vivant(de) && nv(de, "gros_coeur") === 3) { de.pvmax += REGLES.gros_coeur.parElimination; de.pv += REGLES.gros_coeur.parElimination; }
    if (a(b, "explosion")) {
      const R = V(b, "explosion", "rayon");
      E(bs, { quoi: "explosionFinale", place: b.place, x: b.x, y: b.y, rayon: R });
      for (const w of bs) if (w !== b && vivant(w) && ennemis(b, w)) {
        const lim = R + w.r * 0.5;
        if (d2(w.x, w.y, b.x, b.y) < lim * lim) {
          if (nv(b, "explosion") === 3) { const [ux, uy] = unite(w.x - b.x, w.y - b.y); pousser(w, ux * REGLES.explosion.pousse, uy * REGLES.explosion.pousse); }
          blesser(bs, w, V(b, "explosion", "degats"), { de: b, type: "explosion", carte: "explosion" });
        }
      }
    }
  }
  // Explosion d'un pouvoir (bombe, téléporteur, bulle…) : touche les ennemis de « b » dans le rayon.
  function explosion(bs, b, x, y, R, degats, carte, pousse = 0, ev = true) {
    if (ev) E(bs, { quoi: "explosion", place: b.place, x, y, rayon: R, carte });
    for (const w of bs) {
      if (w === b || !vivant(w) || !ennemis(b, w)) continue;
      const lim = R + w.r * 0.5;
      if (d2(w.x, w.y, x, y) >= lim * lim) continue;
      if (pousse) { const [ux, uy] = unite(w.x - x, w.y - y); pousser(w, ux * pousse, uy * pousse); }
      blesser(bs, w, degats, { de: b, type: "explosion", carte });
    }
  }
  // Recul (Lourde, Onde de choc, explosions…) : le Stabilisateur est moins poussé.
  function pousser(b, fx, fy) {
    if (b.clone) return;
    const k = tient(b); b.kx += fx * k; b.ky += fy * k;
  }
  // Durée d'un effet négatif subi (Sang-froid, Stabilisateur pour le gel et la paralysie).
  function dureeSubie(b, d, quoi) {
    if (a(b, "sang_froid")) d *= V(b, "sang_froid", "facteur");
    if (quoi === "gel" || quoi === "paralysie") d *= glisse(b);
    return Math.round(d);
  }
  function empoisonner(bs, b, de, dps, duree, carte) {
    const fin = b.t + dureeSubie(b, duree, "poison");
    if (!b.poison || b.poison.fin <= b.t) { b.poison = { fin, prochain: b.t + S(TOUS_DOT), dps, de, carte }; E(bs, { quoi: "empoisonne", place: b.place, x: b.x, y: b.y }); }
    else { b.poison.fin = Math.max(b.poison.fin, fin); b.poison.dps = Math.max(b.poison.dps, dps); b.poison.de = de; }
  }
  function bruler(bs, b, de) {
    const fin = b.t + dureeSubie(b, S(REGLES.feu.brulure * (de ? long(de) : 1)), "brulure");
    if (!b.brulure || b.brulure.fin <= b.t) b.brulure = { fin, prochain: b.t + S(TOUS_DOT), de };
    else { b.brulure.fin = Math.max(b.brulure.fin, fin); b.brulure.de = de; }
  }
  function saigner(bs, b, de, dps, duree, carte) {
    const fin = b.t + S(duree);
    if (!b.saigne || b.saigne.fin <= b.t) b.saigne = { fin, prochain: b.t + S(TOUS_DOT), dps, de, carte };
    else { b.saigne.fin = Math.max(b.saigne.fin, fin); b.saigne.dps = Math.max(b.saigne.dps, dps); b.saigne.de = de; b.saigne.carte = carte; }
  }
  function geler(bs, g, par, duree) {
    const d = dureeSubie(g, duree, "gel");
    if (d <= 0) return;
    g.gelFin = g.t + d; g.gelPar = par.place;
    if (g.blastFin > g.t) g.blastFin = g.t;
    g.souffle = null;
    if (g.faisceaux) g.faisceaux = [];
    if (g.yeux) for (const y of g.yeux) if (y.cible != null) { y.cible = null; y.coupe = g.t + S(REGLES.oeil.recharge); }
    E(bs, { quoi: "gel", place: g.place, x: g.x, y: g.y });
  }
  function paralyser(bs, w, duree) {
    const d = dureeSubie(w, duree, "paralysie");
    if (d <= 0) return;
    w.paraFin = Math.max(w.paraFin, w.t + d);
    E(bs, { quoi: "paralyse", place: w.place, x: w.x, y: w.y });
  }
  const tient = (b) => (a(b, "stabilisateur") ? 1 - V(b, "stabilisateur", "deplace") : 1), glisse = (b) => (a(b, "stabilisateur") ? 1 - V(b, "stabilisateur", "freine") : 1);   // Stabilisateur : ce qui reste d'une poussée, d'un ralenti
  const ancre = (b) => b.gelFin > b.t || b.paraFin > b.t || b.lieFin > b.t;   // lieFin : pris dans l'enchaînement du Samouraï (les deux billes)

  // ------------------------------------------------------------------ Vitesse et déplacement
  const dansSonCadran = (bs, b) => bs.cadrans.some((q) => q.place === b.place && q.etat !== "fini" && d2(b.x, b.y, q.x, q.y) < q.r * q.r);
  function vitesseVoulue(bs, b) {
    const t = b.t;
    let v = b.vitesse;
    if (b.boostFin > t) v *= 2;
    if (a(b, "depart_canon") && t < S(V(b, "depart_canon", "duree"))) v *= REGLES.depart_canon.vitesse;
    if (a(b, "evasion") && b.pv < b.pvmax * REGLES.evasion.sous) v *= V(b, "evasion", "vitesse");
    if (b.formeFin > t) v *= REGLES.forme_finale.vitesse;
    if (b.pouvoir === "poseidon") v *= b.glisse;   // il surfe : la vitesse qu'il a choisie
    if (b.pouvoir === "chrono" && nv(b, "chrono") === 3 && dansSonCadran(bs, b)) v *= REGLES.chrono.elan;   // Chronomancien niveau 3 : son cadran l'accélère
    if (b.pouvoir === "trou_noir" && b.attireFin > t) v *= REGLES.trou_noir.avance;   // un trou noir est lourd : il bouge à peine
    if (b.chargeFin > t) v *= REGLES.taureau.vitesse;
    if (b.brulure && b.brulure.fin > t) v *= REGLES.feu.vitesse;
    if (b.vidangeFin > t) v *= REGLES.ballon.vitesse;
    if (b.portails > 0) v = Math.max(v, Math.min(v * (1 + V(b, "portail", "vite") * b.portails), VITESSE * REGLES.portail.plafond));
    {   // ralentissements (le Stabilisateur les sent moins)
      let r = 1;
      if (b.poison && b.poison.fin > t && b.poison.carte === "pics") r *= REGLES.pics.ralenti;
      for (const x of b.ralentis) if (x.fin > t) r = Math.min(r, x.f);
      if (b.ralentiPas < 1) r *= b.ralentiPas;
      v *= 1 - (1 - Math.max(0.35, r)) * glisse(b);
    }
    b.ralentiPas = 1;
    return v;
  }
  function normaliser(bs, b) { const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, c = vitesseVoulue(bs, b); b.vx = b.vx / v * c; b.vy = b.vy / v * c; }
  function virerVers(b, x, y, vitesseAngle) {   // tourne la direction vers un point, sans changer la vitesse
    const voulu = atan2(y - b.y, x - b.x), act = atan2(b.vy, b.vx), v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    const m = vitesseAngle * PAS * b.dt, an = act + borne(angleNorm(voulu - act), -m, m);
    b.vx = cos(an) * v; b.vy = sin(an) * v;
  }
  function tourner(b, rot) { if (rot) { const c = cos(rot), s = sin(rot), vx = b.vx; b.vx = vx * c - b.vy * s; b.vy = vx * s + b.vy * c; } }
  // Glu : après un choc, l'ennemi reste accroché à la bille et la suit ; quand il se décolle, il repart ralenti.
  function coller(bs, b, w, nx, ny) {
    const d = Math.round(S(V(b, "glu", "colle")) * tient(w)); if (d <= 0 || b.colle || w.colle || w.jete || ancre(w) || w.t < (w.colleRepos ?? -1)) return;
    w.colle = { a: b.place, nx, ny, fin: w.t + d }; w.kx = w.ky = 0;
    E(bs, { quoi: "glu", place: b.place, cible: w.place, x: (b.x + w.x) / 2, y: (b.y + w.y) / 2, duree: d * PAS });
  }
  function decoller(bs, w, b) {
    const c = w.colle; w.colle = null; w.colleRepos = w.t + S(REGLES.glu.repos);
    if (b) { const v = Math.sqrt(w.vx * w.vx + w.vy * w.vy) || 1; w.vx = c.nx * v; w.vy = c.ny * v; w.ralentis.push({ f: V(b, "glu", "ralenti"), fin: w.t + dureeSubie(w, S(V(b, "glu", "duree")), "ralenti") }); }
  }
  function suivreColle(bs, w) {   // vrai tant qu'il est accroché
    const c = w.colle, b = bs[c.a];
    if (!vivant(b) || !a(b, "glu") || b.jete || w.jete || w.lieFin > w.t) { decoller(bs, w, null); return false; }
    if (w.t >= c.fin) { decoller(bs, w, b); return false; }
    const l = b.r + w.r; w.x = borne(b.x + c.nx * l, w.r, TAILLE - w.r); w.y = borne(b.y + c.ny * l, w.r, TAILLE - w.r); w.kx = w.ky = 0;
    const dx = b.x - w.x, dy = b.y - w.y, d = Math.sqrt(dx * dx + dy * dy);   // coincé contre un mur : c'est la bille collante qui s'écarte
    if (d < l - 0.01) { const [ux, uy] = d > 0 ? [dx / d, dy / d] : [-c.nx, -c.ny]; b.x = borne(w.x + ux * l, b.r, TAILLE - b.r); b.y = borne(w.y + uy * l, b.r, TAILLE - b.r); const vn = b.vx * ux + b.vy * uy; if (vn < 0) { b.vx -= 2 * vn * ux; b.vy -= 2 * vn * uy; } c.nx = -ux; c.ny = -uy; }
    return true;
  }
  function deplacer(bs, b) {
    if (!vivant(b) || b.dt === 0) return;
    if (b.passe && traverser(bs, b)) return;
    if (b.colle && suivreColle(bs, b)) return;
    const t = b.t;
    if (b.jete) return volerJete(bs, b);
    if (b.pouvoir === "ange" && !ancre(b)) { if (pilotageAnge(bs, b)) return; }
    if (ancre(b)) { b.kx = b.ky = 0; return; }
    if ((b.pouvoir === "feu" || b.pouvoir === "glace") && b.souffle && vrai(b, b.pouvoir) < 3) { b.kx = b.ky = 0; return; }   // les dragons, niveaux 1 et 2 : il s'arrête pour viser et cracher, puis repart
    if (b.chargeFin > t && nv(b, "taureau") === 3 && b.chargeCible != null) { const c = bs[b.chargeCible]; if (vivant(c)) virerVers(b, c.x, c.y, REGLES.taureau.virage); }
    if (b.vidangeFin > t) {   // Ballon qui se vide : trajectoire folle, en courbe
      if (t >= b.vidangeVirage) { b.vidangeRot = (bs.alea() - 0.5) * 2 * REGLES.ballon.virage; b.vidangeVirage = t + S(0.22); }
      tourner(b, b.vidangeRot * PAS * b.dt);
    }
    if (bs.crans > 1 && !b.clone) { const c = proche(bs, b); if (c) virerVers(b, c.x, c.y, SUBITE.attire * (bs.crans - 1)); }   // mort subite
    if (!b.clone && a(b, "aimant")) { const c = proche(bs, b); if (c) virerVers(b, c.x, c.y, V(b, "aimant", "virage")); }
    if (b.tornadeFin > t) { const c = proche(bs, b); if (c) virerVers(b, c.x, c.y, 3); }
    normaliser(bs, b);
    b.x += (b.vx + b.kx) * PAS * b.dt; b.y += (b.vy + b.ky) * PAS * b.dt;
    const f = 1 - 0.02 * b.dt; b.kx *= f; b.ky *= f;
    if (b.pouvoir === "ballon") b.r = b.r0 * (1 + REGLES.ballon.gonfle * b.gonfle);
    let mur = null;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); b.kx = Math.abs(b.kx) * 0.3; mur = { x: 0, y: b.y, cote: 0 }; }
    if (b.x > TAILLE - b.r) { b.x = TAILLE - b.r; b.vx = -Math.abs(b.vx); b.kx = -Math.abs(b.kx) * 0.3; mur = { x: TAILLE, y: b.y, cote: 1 }; }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); b.ky = Math.abs(b.ky) * 0.3; mur = { x: b.x, y: 0, cote: 2 }; }
    if (b.y > TAILLE - b.r) { b.y = TAILLE - b.r; b.vy = -Math.abs(b.vy); b.ky = -Math.abs(b.ky) * 0.3; mur = { x: b.x, y: TAILLE, cote: 3 }; }
    if (mur) { toucheMur(bs, b, mur); if (!b.clone && b.pouvoir === "portail") passerPortail(bs, b, mur); }
    else if (b.pouvoir === "portail" && !b.clone) annoncerPortail(bs, b);
  }
  // --- Portail. La bille entre par une porte et ressort par une autre ; jamais collée à un ennemi si on peut l'éviter.
  // Une porte : { cote, x, y, nx, ny } ; (nx, ny) = le côté par où passe la bille ; cote = son mur, ou -1 posée au milieu de la map (niveau 3).
  const LOIN_DU_COIN = 14, sortieLibre = (bs, b, x, y) => { for (const w of bs) if (w !== b && vivant(w) && d2(x, y, w.x, w.y) < (b.r + w.r + 30) * (b.r + w.r + 30)) return false; return true; };
  function surMur(cote, p, r) { return cote === 0 ? [r, p] : cote === 1 ? [TAILLE - r, p] : cote === 2 ? [p, r] : [p, TAILLE - r]; }
  const porteMur = (cote, p) => { const [x, y] = surMur(cote, p, 0), [nx, ny] = NORMALES[cote]; return { cote, x, y, nx, ny }; };
  // Un point par rapport à une porte : d devant elle, l de côté. Contre un mur, il rebondit dans les coins.
  function devant(F, r, d, l) { const x = F.x + F.nx * d - F.ny * l, y = F.y + F.ny * d + F.nx * l; return F.cote < 0 ? [x, y] : F.cote < 2 ? [x, repli(y, r)] : [repli(x, r), y]; }
  // Pente d'un passage : de combien la bille glisse de côté quand elle avance de 1. À la sortie : l'opposée, pour que sa trajectoire continue comme s'il n'y avait rien entre les deux portes.
  const PENTE = 1.9, pente = (F, vx, vy) => borne((vy * F.nx - vx * F.ny) / (Math.abs(vx * F.nx + vy * F.ny) || 1e-6), -PENTE, PENTE);   // au-delà, il glisserait le long du bord sans fin
  // Niveaux 2 et 3 : à quelle distance il passerait de l'ennemi le plus proche en sortant par là, si personne ne change de direction jusqu'au prochain mur.
  function ecartPrevu(bs, b, F, g, v) {
    const vn = v / Math.sqrt(1 + g * g), vx = (F.nx - F.ny * g) * vn, vy = (F.ny + F.nx * g) * vn, [x, y] = devant(F, b.r, b.r, g * b.r), avant = REGLES.portail.annonce + 2 * b.r / vn; let min = 1e9;
    for (const w of bs) if (w !== b && vivant(w) && ennemis(b, w)) for (let k = 0; k <= 12; k++) {
      const t = k * 0.07, px = x + vx * t, py = y + vy * t; if (px < b.r || py < b.r || px > TAILLE - b.r || py > TAILLE - b.r) break;
      const bouge = ancre(w) ? 0 : w.dt * (avant + t), e = Math.sqrt(d2(px, py, repli(w.x + w.vx * bouge, w.r), repli(w.y + w.vy * bouge, w.r))) - b.r - w.r; if (e < min) min = e;
    }
    return min;
  }
  function choisirPortail(bs, b, A, g1, libre) {   // la sortie : un autre mur, ou (niveau 3) n'importe où sur la map, jamais près de l'entrée
    const R = REGLES.portail, marge = b.r * (1 + Math.abs(g1)) + LOIN_DU_COIN, adresse = V(b, "portail", "adresse"), malin = libre || adresse > 0 && bs.alea() < adresse, plein = (b.portails || 0) + 1 >= V(b, "portail", "max"), v = vitesseVoulue(bs, b), partout = nv(b, "portail") === 3;
    let B = null, mieux = -Infinity;
    for (let k = 0; k < (malin ? 18 : 8); k++) {
      let F;
      if (partout && bs.alea() < R.map) {   // au milieu de la map, tournée n'importe comment (ou vers l'ennemi quand il est à fond)
        const m = Math.max(marge, R.marge), x = m + bs.alea() * (TAILLE - 2 * m), y = m + bs.alea() * (TAILLE - 2 * m), e = plein && malin && bs.alea() < 0.6 ? proche(bs, b, x, y) : null;
        const an = angleNorm(e ? atan2(e.y + e.vy * 0.3 - y, e.x + e.vx * 0.3 - x) + (bs.alea() - 0.5) * R.imprecis : bs.alea() * TOUR); F = { cote: -1, x, y, nx: cos(an), ny: sin(an) };
      } else F = porteMur(A.cote < 0 ? Math.floor(bs.alea() * 4) % 4 : (A.cote + 1 + Math.floor(bs.alea() * 3)) % 4, marge + bs.alea() * (TAILLE - 2 * marge));
      const loin = A.cote >= 0 && F.cote >= 0 || d2(F.x, F.y, A.x, A.y) > R.loin * R.loin, [x, y] = devant(F, b.r, b.r, -g1 * b.r), ok = loin && sortieLibre(bs, b, x, y);
      if (!malin) { if (!B || ok) B = F; if (ok) break; continue; }
      const note = (loin ? 0 : -2000) + (ok ? 0 : -1000) + (plein ? -1 : 1) * Math.min(300, ecartPrevu(bs, b, F, -g1, v));   // pas encore à fond : il fuit l'ennemi ; à fond : il lui fonce dessus
      if (note > mieux) { mieux = note; B = F; }
    }
    b.porte = { A, B, n: bs.n, libre: !!libre };
  }
  function entrer(bs, b, P, g1, l1) {   // elle commence à entrer. l1 : son écart au milieu de la porte quand son centre la passera
    b.passe = { entre: true, A: P, B: b.porte.B, g1, g2: -g1, l1, l2: -l1, d: b.r, x: b.x, y: b.y };
    const vn = b.vx * P.nx + b.vy * P.ny; if (vn > 0) { b.vx -= 2 * vn * P.nx; b.vy -= 2 * vn * P.ny; }   // pas de rebond : elle continue
  }
  // Niveau 3 : il pose une porte devant lui, n'importe où, pour esquiver une bille ou un projectile, ou pour surprendre quand il est à fond.
  function poserPorte(bs, b, mur) {   // mur : dans combien de temps il touche le prochain mur
    const R = REGLES.portail, v = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (v < 60) return;
    const dans = b.r + v * R.annonceLibre, ux = b.vx / v, uy = b.vy / v, x = b.x + ux * dans, y = b.y + uy * dans, plein = (b.portails || 0) >= V(b, "portail", "max");
    if (x < R.marge || y < R.marge || x > TAILLE - R.marge || y > TAILLE - R.marge) return;   // trop près d'un mur : la porte du mur suffira
    const bientot = (o, ox, oy, rr) => {   // dans combien de temps on se touche
      const dx = o.x - b.x, dy = o.y - b.y, wx = ox - b.vx, wy = oy - b.vy, a2 = wx * wx + wy * wy, q = dx * wx + dy * wy, c = dx * dx + dy * dy - rr * rr, D = q * q - a2 * c;
      return q >= 0 || a2 < 1 || D <= 0 ? 1e9 : (-q - Math.sqrt(D)) / a2;
    };
    let danger = 1e9, choc = 1e9;
    for (const w of bs) if (w !== b && vivant(w) && ennemis(b, w)) { const f = ancre(w) ? 0 : w.dt; choc = Math.min(choc, bientot(w, w.vx * f, w.vy * f, b.r + w.r + 4)); if (d2(x, y, w.x, w.y) < (w.r + 30) * (w.r + 30)) return; }
    for (const q of bs.projs) if (!q.arrete && q.place !== b.place && ennemis(bs[q.place], b)) danger = Math.min(danger, bientot(q, q.vx, q.vy, b.r + (q.r || 8) + 4));
    if (!plein) danger = Math.min(danger, choc);
    const surprise = plein && choc > R.surprise && danger > R.voit;
    const envie = !surprise && danger > R.voit;   // rien ne presse : de temps en temps, il en pose une juste pour prendre de l'élan
    if (envie ? plein || mur < R.loinDuMur : danger < R.annonceLibre && !surprise) return;
    if (bs.alea() >= (envie ? R.envie : V(b, "portail", "adresse"))) { b.libreDes = bs.n + S(R.rate); return; }   // il ne l'a pas vu venir
    b.libreDes = bs.n + S(R.repos);
    choisirPortail(bs, b, { cote: -1, x, y, nx: -ux, ny: -uy }, 0, true);
  }
  function suivrePorteLibre(bs, b) {   // il arrive à la porte qu'il a posée
    const { A, n } = b.porte, dx = b.x - A.x, dy = b.y - A.y, d = dx * A.nx + dy * A.ny, l = dy * A.nx - dx * A.ny;
    if (bs.n - n > S(0.7) || Math.abs(l) > 34 || b.vx * A.nx + b.vy * A.ny >= 0) { b.porte = null; return; }   // déviée : il la rate, elle se referme
    if (d <= b.r) { const g = pente(A, b.vx, b.vy); entrer(bs, b, A, g, l + g * d); b.passe.d = Math.max(0.01, d); }
  }
  function annoncerPortail(bs, b) {   // les deux portails s'ouvrent juste avant que la bille touche le mur
    if (b.porte && b.porte.libre) return suivrePorteLibre(bs, b);
    let quand = Infinity, cote = -1, p = 0;
    const essai = (c, d, v, le, vl) => { if (v <= 0) return; const k = (d - b.r) / v; if (k < quand) { quand = k; cote = c; p = le + vl * k; } };
    essai(0, b.x, -b.vx, b.y, b.vy); essai(1, TAILLE - b.x, b.vx, b.y, b.vy); essai(2, b.y, -b.vy, b.x, b.vx); essai(3, TAILLE - b.y, b.vy, b.x, b.vx);
    const R = REGLES.portail, q = b.porte;
    if (quand < R.annonce) {
      const g = penteMur(cote, b.vx, b.vy), F = porteMur(cote, repli(p + g * b.r, b.r));
      if (!q || q.A.cote !== cote) choisirPortail(bs, b, F, pente(F, b.vx, b.vy));
      else { q.A.x = F.x; q.A.y = F.y; }   // même mur : le portail glisse, il n'y a jamais qu'un duo
    }
    else if (q && quand > R.annonce * 2) b.porte = null;   // déviée : elle n'ira pas dans ce mur
    if (!b.porte && nv(b, "portail") === 3 && bs.n % 4 === 0 && bs.n >= (b.libreDes || 0) && b.t > S(0.5)) poserPorte(bs, b, quand);
  }
  const penteMur = (cote, vx, vy) => borne((cote < 2 ? vy : vx) / (Math.abs(cote < 2 ? vx : vy) || 1e-6), -PENTE, PENTE);   // la même, le long du mur
  function passerPortail(bs, b, mur) {   // la bille touche le mur : elle commence à entrer
    if (!vivant(b) || ancre(b) || b.jete || b.colle || b.tenuPar != null) return;
    const centre = (mur.cote < 2 ? b.y : b.x) + penteMur(mur.cote, b.vx, b.vy) * b.r, F = porteMur(mur.cote, repli(centre, b.r)), g1 = pente(F, b.vx, b.vy);   // centre : là où son centre passera le mur
    if (!b.porte || b.porte.A.cote !== mur.cote) choisirPortail(bs, b, F, g1); else { b.porte.A.x = F.x; b.porte.A.y = F.y; }
    entrer(bs, b, porteMur(mur.cote, centre), g1, 0);
  }
  // Pendant le passage, la bille s'enfonce dans la porte (d : distance de son centre à la porte, de r à 0), puis sort de l'autre côté (de 0 à r). Elle garde sa vitesse et son angle : sa trajectoire continue de l'autre côté.
  function rentrer(b) { if (b.passe) { b.x = borne(b.x, b.r, TAILLE - b.r); b.y = borne(b.y, b.r, TAILLE - b.r); } b.passe = b.porte = null; }   // passage interrompu : elle revient entièrement dans l'arène
  function traverser(bs, b) {   // vrai tant qu'elle passe
    const q = b.passe;
    if (b.jete || b.colle || b.tenuPar != null || d2(b.x, b.y, q.x, q.y) > 1600) { rentrer(b); return false; }   // attrapée ou déplacée par autre chose
    if (ancre(b)) { b.kx = b.ky = 0; return true; }
    const v = vitesseVoulue(bs, b), g0 = q.entre ? q.g1 : q.g2, pasV = v / Math.sqrt(1 + g0 * g0) * PAS * b.dt;
    if (q.entre) {
      if (b.vx * q.A.nx + b.vy * q.A.ny > 0 && q.d < b.r) { const l = q.l1 - q.g1 * q.d; q.B = q.A; q.g2 = pente(q.A, b.vx, b.vy); q.l2 = l - q.g2 * q.d; q.entre = false; q.recule = true; }   // un choc l'a repoussée : elle ressort par où elle entrait
      else {
        q.d -= pasV;
        if (q.d <= 0) {   // son centre passe de l'autre côté
          q.d = -q.d; q.entre = false; b.sortie = q.B; b.portails = Math.min(V(b, "portail", "max"), (b.portails || 0) + 1);
          E(bs, { quoi: "portail", place: b.place, x1: q.A.x, y1: q.A.y, x2: q.B.x, y2: q.B.y, nx: q.B.nx, ny: q.B.ny, n: b.portails });
        }
      }
    } else q.d += pasV;
    const F = q.entre ? q.A : q.B, sens = q.entre ? -1 : 1, g = q.entre ? q.g1 : q.g2, vn = v / Math.sqrt(1 + g * g);
    b.vx = (F.nx * sens - F.ny * g) * vn; b.vy = (F.ny * sens + F.nx * g) * vn; b.kx = b.ky = 0;
    if (!q.entre && q.d >= b.r) { q.d = b.r; b.passe = b.porte = null; }   // entièrement dehors : les portes se referment
    [b.x, b.y] = devant(F, b.r, q.d, q.entre ? q.l1 - q.g1 * q.d : q.l2 + q.g2 * q.d); q.x = b.x; q.y = b.y;
    return true;
  }
  function pilotageAnge(bs, b) {   // vole en courbes, esquive les adversaires et les murs ; s'arrête pour le rayon doré
    const R = REGLES.ange;
    if (nv(b, "ange") > 1) { if (b.faisceaux.length) return true; }   // niveaux 2 et 3 : il ne bouge pas de toute la charge et de tout le tir (la visée est dans majAnge)
    else if (b.faisceaux?.length) {   // concentre puis tire : ne bouge plus, mais tourne pour viser pendant la charge
      for (const f of b.faisceaux) if (b.t < f.chargeFin) {
        const w = bs[f.cible] && vivant(bs[f.cible]) ? bs[f.cible] : proche(bs, b);
        if (w) { const d = angleNorm(atan2(w.y - b.y, w.x - b.x) - f.visee), m = R.visee * PAS * b.dt; f.visee += borne(d, -m, m); }
      }
      return true;
    }
    if (b.t >= b.virage) { b.tourneCible = (bs.alea() - 0.5) * 2 * R.virageMax; b.virage = b.t + S(R.virageChange); }
    b.tourneV += (b.tourneCible - b.tourneV) * 0.02;
    let rot = b.tourneV * PAS;
    const w = proche(bs, b), [ux, uy] = unite(b.vx, b.vy);
    if (w) {
      const dx = w.x - b.x, dy = w.y - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1, devant = (dx * ux + dy * uy) / d, portee = b.r * R.portee;
      if (d < portee && devant > 0) rot += (ux * dy - uy * dx > 0 ? -1 : 1) * V(b, "ange", "evite") * PAS * (1 - d / portee) * (0.4 + devant);
    }
    const lx = b.x + ux * b.r * R.regardMur, ly = b.y + uy * b.r * R.regardMur;
    const dm = Math.min(lx, ly, TAILLE - lx, TAILLE - ly), marge = b.r * R.margeMur;
    if (dm < marge) { const f = Math.min(1, 1 - dm / marge), cr = ux * (MILIEU - b.y) - uy * (MILIEU - b.x); rot += (cr > 0 ? 1 : -1) * V(b, "ange", "mur") * PAS * f; }
    tourner(b, rot * b.dt);
    return false;
  }
  function toucheMur(bs, b, mur) {
    const t = b.t;
    E(bs, { quoi: "mur", place: b.place, x: mur.x, y: mur.y, boost: a(b, "rebond") });
    if (b.ecrase && b.ecrase.fin > t) {   // Onde de choc niveau 3 / Lourde niveau 3 : écrasé contre le mur
      const e = b.ecrase; b.ecrase = null;
      E(bs, { quoi: "ecrase", place: b.place, x: mur.x, y: mur.y });
      if (vivant(e.de)) blesser(bs, b, e.degats, { de: e.de, type: "zone", carte: e.carte });
    }
    touchePieges(bs, b, mur);
    if (a(b, "rebond")) b.boostFin = t + S(V(b, "rebond", "duree"));
    if (b.clone) return;
    if (a(b, "mur_douillet") && ++b.murs % V(b, "mur_douillet", "tous") === 0) soigner(bs, b, V(b, "mur_douillet", "soin"));
    const id = b.pouvoir;
    if (id === "toile" || (id === "pics" && (b.pret || b.pretBonus > 0))) {
      if (id === "toile"); else if (b.pret) { b.pret = false; b.charge = 0; declenche(bs, b); echos(bs, b); } else b.pretBonus--;
      if (id === "pics") {
        bs.pics.push({ x: mur.x, y: mur.y, cote: mur.cote, place: b.place, n: bs.n, r: REGLES.pics.rayon * T(b) });
        const miens = bs.pics.filter((q) => q.place === b.place);
        if (miens.length > V(b, "pics", "max")) bs.pics.splice(bs.pics.indexOf(miens[0]), 1);
        E(bs, { quoi: "pic", x: mur.x, y: mur.y, place: b.place });
      } else {
        const fil = { x: mur.x, y: mur.y, place: b.place, n: bs.n, id: ++bs.idObj };
        bs.fils.push(fil);
        if (nv(b, "toile") === 3) {   // vraie toile : un fil relie le milieu de ce fil au milieu du fil le plus proche
          const autres = bs.fils.filter((f) => f.place === b.place && f !== fil && !f.pont);
          autres.sort((u, v) => d2(u.x, u.y, mur.x, mur.y) - d2(v.x, v.y, mur.x, mur.y) || u.id - v.id);
          if (autres[0]) bs.fils.push({ pont: [fil.id, autres[0].id], place: b.place, n: bs.n, id: ++bs.idObj });
        }
        const miens = bs.fils.filter((f) => f.place === b.place && !f.pont);
        if (miens.length > V(b, "toile", "max")) { const vieux = miens[0]; bs.fils = bs.fils.filter((f) => f !== vieux && !(f.pont && f.pont.includes(vieux.id))); }
        E(bs, { quoi: "fil", place: b.place, x: mur.x, y: mur.y });
      }
    }
  }
  // --- Les murs piégés des deux dragons : un morceau de bord { x, y, cote, longueur (de chaque côté), reste }
  const NORMALES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const jumelle = (b) => { const q = b.passe; return !q || q.recule ? null : q.entre ? devant(q.B, b.r, -q.d, q.l2 - q.g2 * q.d) : devant(q.A, b.r, -q.d, q.l1 + q.g1 * q.d); };   // pendant un passage : où est l'autre moitié de la bille (dessin)
  const surPiege = (f, cote, x, y) => f.reste > 0 && f.cote === cote && (cote < 2 ? Math.abs(y - f.y) : Math.abs(x - f.x)) < f.longueur;
  function touchePieges(bs, b, mur) {   // une bille ennemie touche le bord
    if (b.clone) return;
    for (const f of bs.feux) if (surPiege(f, mur.cote, mur.x, mur.y) && ennemis(bs[f.place], b) && pret(bs, `feu:${f.place}:${b.id}`, S(0.5))) {
      const de = bs[f.place]; E(bs, { quoi: "brule", place: b.place, x: mur.x, y: mur.y });
      if (vrai(de, "feu") === 3 && pret(bs, `boum:${f.place}:${b.id}`, S(REGLES.feu.boum.attente))) {   // niveau 3 : le mur explose et la renvoie vers le milieu
        const R = REGLES.feu.boum, [ux, uy] = unite(MILIEU - b.x, MILIEU - b.y), v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        b.vx = ux * v; b.vy = uy * v; pousser(b, ux * R.pousse, uy * R.pousse); E(bs, { quoi: "feuBoum", place: b.place, x: mur.x, y: mur.y });
        blesser(bs, b, P(de, V2(de, "feu", R.degats)), { de, type: "explosion", carte: "feu" });
      } else blesser(bs, b, P(de, V2(de, "feu", REGLES.feu.mur.degats)), { de, type: "zone", carte: "feu" });
      if (vivant(b)) bruler(bs, b, de);
    }
    for (const f of bs.glaces) if (surPiege(f, mur.cote, mur.x, mur.y) && ennemis(bs[f.place], b)) toucheGlace(bs, b, f, mur.x, mur.y);
  }
  function toucheGlace(bs, b, f, x, y) {
    const R = REGLES.glace, de = bs[f.place]; if (!pret(bs, `glace:${f.place}:${b.id}`, S(R.mur.attente))) return;
    E(bs, { quoi: "glaceTouche", place: b.place, x, y, cote: f.cote });
    blesser(bs, b, P(de, V2(de, "glace", R.mur.degats)), { de, type: "zone", carte: "glace" }); if (!vivant(b)) return;
    refroidir(b, 0);
    const g = V2(de, "glace", R.mur.gele); if (g > 0 && !(b.gelFin > b.t)) geler(bs, b, de, S(g));
  }
  function refroidir(b, apres) { const R = REGLES.glace; b.ralentis.push({ f: R.ralenti, fin: b.t + apres + dureeSubie(b, S(R.froid), "ralenti") }); }
  function picsGlace(bs) {   // niveau 2 : la glace dépasse du bord, on rebondit dessus avant le mur
    for (const f of bs.glaces) if (f.haut > 0) for (const b of bs) {
      if (!vivant(b) || !ennemis(bs[f.place], b) || b.jete || b.passe || b.tenuPar != null || ancre(b)) continue;
      const [nx, ny] = NORMALES[f.cote], h = b.r + f.haut * Math.min(1, (f.duree - f.reste) / S(REGLES.glace.mur.pousse), f.reste / S(0.3));
      if (!surPiege(f, f.cote, b.x, b.y)) continue;
      const d = (b.x - f.x) * nx + (b.y - f.y) * ny; if (d >= h) continue;
      const vn = b.vx * nx + b.vy * ny; b.x += nx * (h - d); b.y += ny * (h - d); if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
      const kn = b.kx * nx + b.ky * ny; if (kn < 0) { b.kx -= 1.3 * kn * nx; b.ky -= 1.3 * kn * ny; }
      toucheGlace(bs, b, f, b.x - nx * b.r, b.y - ny * b.r);
    }
  }
  // --- Les deux dragons : il inspire en visant l'ennemi le plus proche, puis crache un cône de feu ou de glace. Là où le souffle atteint le bord, le mur brûle ou gèle.
  function allumer(bs, b, x, y, cote) {
    const R = REGLES.feu.mur, k = T(b), duree = S(V2(b, "feu", R.duree) * long(b)), L = V2(b, "feu", R.longueur) * k, plus = V2(b, "feu", R.etale) * k;
    for (const f of bs.feux) if (f.place === b.place && f.cote === cote && f.reste > 0 && (cote < 2 ? Math.abs(y - f.y) : Math.abs(x - f.x)) < L) { f.reste = Math.max(f.reste, duree - S(0.2)); return; }
    bs.feux.push({ x, y, cote, place: b.place, n: bs.n, reste: duree, duree, longueur: L * 0.4, base: L, but: L + plus });
    const miens = bs.feux.filter((f) => f.place === b.place); if (miens.length > R.max) bs.feux.splice(bs.feux.indexOf(miens[0]), 1);
    E(bs, { quoi: "feuMur", place: b.place, x, y });
  }
  function glacer(bs, b, x, y, cote) {
    const R = REGLES.glace.mur, k = T(b), duree = S(V2(b, "glace", R.duree) * long(b)), L = V2(b, "glace", R.longueur) * k;
    for (const f of bs.glaces) if (f.place === b.place && f.cote === cote && f.reste > 0 && (cote < 2 ? Math.abs(y - f.y) : Math.abs(x - f.x)) < L * 0.6) { f.reste = Math.max(f.reste, Math.min(f.reste + S(0.1), duree - S(0.3))); return; }
    bs.glaces.push({ x, y, cote, place: b.place, n: bs.n, reste: duree, duree, longueur: L, haut: V2(b, "glace", R.haut) * k });
    const miens = bs.glaces.filter((f) => f.place === b.place); if (miens.length > R.max) bs.glaces.splice(bs.glaces.indexOf(miens[0]), 1);
    E(bs, { quoi: "glaceMur", place: b.place, x, y });
  }
  function majSouffle(bs, b, id) {
    const s = b.souffle, R = REGLES[id], t = b.t; if (!s || !(b.dt > 0)) return;
    if (t >= s.fin) { b.souffle = null; return; }
    const suit = V(b, id, "suit");
    if (t < s.debut || suit > 0) {   // il vise tant qu'il inspire ; ensuite la zone ne bouge plus : on peut en sortir. Niveau 3 : il avance et suit l'ennemi pendant tout le souffle
      const c = proche(bs, b); if (c) { const d = angleNorm(atan2(c.y - b.y, c.x - b.x) - s.a), m = (t < s.debut ? R.vise : suit) * PAS * b.dt; s.a = angleNorm(s.a + borne(d, -m, m)); }
      if (t < s.debut) return;
    }
    if (!s.crie) { s.crie = true; E(bs, { quoi: "souffle", place: b.place, a: s.a, glace: id === "glace" }); }
    const dx = cos(s.a), dy = sin(s.a), tx = dx > 0 ? (TAILLE - b.x) / dx : dx < 0 ? -b.x / dx : Infinity, ty = dy > 0 ? (TAILLE - b.y) / dy : dy < 0 ? -b.y / dy : Infinity, mur = Math.min(tx, ty);
    s.long = Math.min(b.r + V(b, id, "portee") * T(b), b.r + 1400 * (t - s.debut) * PAS);   // le souffle avance vite, sans être instantané
    if (mur < s.long) (id === "feu" ? allumer : glacer)(bs, b, borne(b.x + dx * mur, 0, TAILLE), borne(b.y + dy * mur, 0, TAILLE), tx < ty ? (dx > 0 ? 1 : 0) : dy > 0 ? 3 : 2);
    for (const w of bs) {
      if (!vivant(w) || !ennemis(b, w)) continue;
      const ex = w.x - b.x, ey = w.y - b.y, d = Math.sqrt(ex * ex + ey * ey); if (d - w.r * 0.7 > s.long) continue;
      if (Math.abs(angleNorm(atan2(ey, ex) - s.a)) > V(b, id, "ouvre") + w.r * 0.7 / Math.max(d, 1)) continue;
      if (pret(bs, `souffle:${b.place}:${w.id}`, S(V(b, id, "tous")))) { blesser(bs, w, P(b, V(b, id, "degats")), { de: b, type: "zone", carte: id }); if (!vivant(w)) continue; if (id === "feu") bruler(bs, w, b); else { const gel = !w.clone && pret(bs, `fige:${b.place}:${w.id}`, S(3)); refroidir(w, gel ? S(R.fige * long(b)) : 0); if (gel) geler(bs, w, b, S(R.fige * long(b))); } }
    }
  }
  // Position d'un fil de toile : du mur jusqu'à la bille (les ponts relient les milieux de deux fils).
  function segmentFil(bs, f) {
    const b = bs[f.place];
    if (!f.pont) return [f.x, f.y, b.x, b.y];
    const f1 = bs.fils.find((x) => x.id === f.pont[0]), f2 = bs.fils.find((x) => x.id === f.pont[1]);
    if (!f1 || !f2) return null;
    return [(f1.x + b.x) / 2, (f1.y + b.y) / 2, (f2.x + b.x) / 2, (f2.y + b.y) / 2];
  }

  // ------------------------------------------------------------------ Recharge des pouvoirs
  function declenche(bs, b) {   // à chaque déclenchement du pouvoir : Crescendo, Déjà prêt, Intouchable
    b.nbDecl++; if (b.vite > 0) b.vite--;
    if (a(b, "intouchable")) protegerUnMoment(bs, b);
  }
  function protegerUnMoment(bs, b) {
    if (b.t < b.intouchable) return;
    b.intouchable = b.t + S(REGLES.intouchable.repos); b.invincibleFin = Math.max(b.invincibleFin, b.t + S(V(b, "intouchable", "duree")));
    E(bs, { quoi: "intouchable", place: b.place, x: b.x, y: b.y });
  }
  function periode(b) {
    const id = b.pouvoir;
    let p = S(V(b, id, "periode")) * b.lent;
    if (a(b, "recharge")) p *= V(b, "recharge", "facteur");
    if (a(b, "echo")) p *= V(b, "echo", "lent");
    if (a(b, "crescendo")) p *= Math.max(V(b, "crescendo", "plancher"), 1 - V(b, "crescendo", "pas") * b.nbDecl);
    return p;
  }
  const souffleBallon = (b) => (a(b, "recharge") ? 1 / V(b, "recharge", "facteur") : 1) / (a(b, "echo") ? V(b, "echo", "lent") : 1) * (a(b, "crescendo") ? 1 / Math.max(V(b, "crescendo", "plancher"), 1 - V(b, "crescendo", "pas") * b.nbDecl) : 1) * (b.vite > 0 && b.nbDecl > 0 ? REGLES.deja_pret.acceleration : 1);   // le Ballon n'a pas de recharge : il gonfle plus vite
  function echos(bs, b) {   // Écho : le pouvoir se redéclenche 0,5 s plus tard (2 fois au niveau 3)
    if (!a(b, "echo") || permanent(b)) return;
    const nb = V(b, "echo", "echos"), id = b.pouvoir;
    for (let k = 1; k <= nb; k++) retard(bs, b, S(REGLES.echo.retard) * k, () => {
      if (!vivant(b)) return;
      E(bs, { quoi: "echo", place: b.place, x: b.x, y: b.y });
      if (id === "pics" || id === "toile") b.pretBonus++;
      else DECLENCHE[id]?.(bs, b, 0, true);
    });
  }
  function rechargerPouvoir(bs, b) {
    const id = b.pouvoir;
    if (!id || b.charge == null || b.gelFin > b.t) return;
    if (id === "ballon") { b.charge = b.vidangeFin > b.t ? 1 : b.gonfle; return; }
    if (id === "oeil" || b.minuit) return;
    if (b.pret) return;
    b.charge += b.dt * (b.vite > 0 && b.nbDecl > 0 ? REGLES.deja_pret.acceleration : 1) / periode(b);
    if (b.charge < 1) return;
    if (id === "pics" || id === "toile" || id === "parasite") { b.charge = 1; b.pret = true; return; }
    if (id === "roulette") { b.charge = 1; b.pret = true; b.roul.n = b.t; E(bs, { quoi: "roulettePret", place: b.place, v: b.roul.vaut }); return; }   // la petite bille est tombée : le prochain choc fera ce numéro
    b.charge -= 1; declenche(bs, b);
    DECLENCHE[id]?.(bs, b, 0, false);
    echos(bs, b);
  }

  // ------------------------------------------------------------------ Projectiles
  function tirer(bs, b, k, x, y, vx, vy, r, degats, vie, carte, extra = {}) {
    const q = { id: ++bs.idObj, k, x, y, vx, vy, r, degats, reste: vie, place: b.place, carte, rebonds: 0, coupes: {}, ...extra };
    bs.projs.push(q);
    return q;
  }
  function projectiles(bs) {
    for (const q of bs.projs) {
      const dt = facteurTemps(bs, q.place, q.x, q.y, null), proprio = bs[q.place];
      q.reste -= dt;
      if (q.k === "missile") {   // têtes chercheuses
        const c = proprio && proche(bs, proprio, q.x, q.y);
        if (c) {
          const v = Math.sqrt(q.vx * q.vx + q.vy * q.vy), voulu = atan2(c.y - q.y, c.x - q.x), act = atan2(q.vy, q.vx);
          const m = (q.k === "missile" ? V(bs[q.place], "missile", "virage") : 4) * (c.pouvoir === "portail" ? REGLES.portail.flair : 1) * PAS * dt, an = act + borne(angleNorm(voulu - act), -m, m);
          q.vx = cos(an) * v; q.vy = sin(an) * v;
          if (c.pouvoir === "portail") q.reste += dt * 0.7;   // sa cible saute d'un mur à l'autre : il la cherche plus longtemps
        }
      }
      q.x += q.vx * PAS * dt; q.y += q.vy * PAS * dt;
      const rq = q.r;
      if (q.k === "boulet") {   // le boulet de canon rebondit sur les murs
        if (q.x < rq || q.x > TAILLE - rq) { q.vx = -q.vx; q.x = borne(q.x, rq, TAILLE - rq); q.rebonds++; }
        if (q.y < rq || q.y > TAILLE - rq) { q.vy = -q.vy; q.y = borne(q.y, rq, TAILLE - rq); q.rebonds++; }
        if (q.rebonds > REGLES.canon.rebonds) { q.reste = 0; q.arrete = true; E(bs, { quoi: "pschit", x: q.x, y: q.y, place: q.place, k: q.k, dx: q.vx, dy: q.vy }); continue; }
      } else if (q.k === "reflet") {   // une copie de verre rebondit jusqu'à se briser
        if (q.x < rq || q.x > TAILLE - rq) { q.vx = -q.vx; q.x = borne(q.x, rq, TAILLE - rq); }
        if (q.y < rq || q.y > TAILLE - rq) { q.vy = -q.vy; q.y = borne(q.y, rq, TAILLE - rq); }
      } else if (q.x < rq || q.x > TAILLE - rq || q.y < rq || q.y > TAILLE - rq) {
        const c = q.k === "missile" && proprio ? proche(bs, proprio, q.x, q.y) : null;
        if (c && c.sortie && c.pouvoir === "portail") {   // un missile qui poursuit le Portail passe derrière lui : il ressort au même endroit
          const F = c.sortie, vq = Math.sqrt(q.vx * q.vx + q.vy * q.vy); q.vx = F.nx * vq; q.vy = F.ny * vq; q.x = borne(F.x + F.nx * rq, rq, TAILLE - rq); q.y = borne(F.y + F.ny * rq, rq, TAILLE - rq); q.reste = Math.max(q.reste, S(REGLES.portail.suivi)); if (!q.lance) { const k = REGLES.portail.elanMissile; q.lance = true; q.vx *= k; q.vy *= k; q.degats *= k; } E(bs, { quoi: "missilePortail", place: q.place, x: q.x, y: q.y }); continue;
        }
        q.reste = 0; q.arrete = true; E(bs, { quoi: q.k === "missile" ? "missileBoom" : "pschit", x: q.x, y: q.y, place: q.place, k: q.k, dx: -q.vx, dy: -q.vy }); continue;
      }
      if (interceptions(bs, q)) { q.arrete = true; continue; }
      for (const w of bs) {
        if (q.reste <= 0 || !vivant(w) || w.place === q.place || !ennemis(bs[q.place], w) || (q.sauf === w.place && q.reste > q.saufFin)) continue;
        const R = w.anneaux && (w.anneaux[0].pv > 0 || w.anneaux[1].pv > 0) ? w.r * REGLES.ange.anneauRayon : w.r;
        if (d2(w.x, w.y, q.x, q.y) < (R + rq) * (R + rq)) {
          q.reste = 0; q.arrete = true;
          E(bs, { quoi: q.k === "missile" ? "missileBoom" : q.k === "boulet" ? "boom" : q.k === "reflet" ? "refletBrise" : q.k === "carte" ? "carteTouche" : "balleTouche", x: q.x, y: q.y, place: q.place, k: q.k, m: q.m, dx: q.k === "missile" ? q.vx : -q.vx, dy: q.k === "missile" ? q.vy : -q.vy });   // axe de la gerbe
          blesser(bs, w, q.degats, { de: bs[q.place], type: "proj", carte: q.carte });
          if (q.k === "flamme") bruler(bs, w, bs[q.place]);
          if (q.k === "reflet" && !q.petit) petitsReflets(bs, q, w);
        }
      }
      if (q.reste <= 0 && !q.arrete) E(bs, { quoi: q.k === "reflet" ? "refletFin" : "pschit", x: q.x, y: q.y, place: q.place, k: q.k });
    }
    bs.projs = bs.projs.filter((q) => q.reste > 0);
  }
  // Reflets, niveau 3 : la copie brisée se casse en petites copies, qui repartent loin de la bille touchée.
  function petitsReflets(bs, q, w) {
    const b = bs[q.place], R = REGLES.miroir.petits, n = nv(b, "miroir") ? R.nombre[nv(b, "miroir") - 1] : 0; if (!n) return;
    const a0 = atan2(q.y - w.y, q.x - w.x), v = REGLES.miroir.vitesse;
    for (let i = 0; i < n; i++) { const an = angleNorm(a0 + (i - (n - 1) / 2) * 1.5); tirer(bs, b, "reflet", q.x, q.y, cos(an) * v, sin(an) * v, q.r * R.taille, q.degats * R.degats, S(R.vie), "miroir", { petit: true, sauf: w.place, saufFin: S(R.vie - 0.35) }); }
  }
  // Garde bouclier du Roi (bloque), katana du Samouraï (coupe) : true si le projectile est arrêté.
  function interceptions(bs, q) {
    if (q.k === "carte" && q.m > 1) return false;   // Joker : une carte dorée passe à travers les boucliers, les lames et la batte
    for (const m of bs) {
      if (!vivant(m) || !ennemis(bs[q.place], m)) continue;
      const dx = q.x - m.x, dy = q.y - m.y, dd = dx * dx + dy * dy;
      if (m.pouvoir === "batte" && renvoiBatte(bs, m, q)) return false;
      if (m.pouvoir === "roi") {
        for (const g of m.gardes) if (leve(m, g)) {
          const R = g.r + REGLES.roi.large * T(m) + q.r;
          if (d2(g.x, g.y, q.x, q.y) < R * R) {
            blesserGarde(bs, m, g, Math.min(q.degats, DEGATS));
            const c = nv(m, "roi") === 3 && !q.renvoyeRoi ? proche(bs, m, q.x, q.y) : null;
            if (c) {   // niveau 3 : le bouclier d'énergie renvoie le tir sur l'ennemi le plus proche
              const v = Math.sqrt(q.vx * q.vx + q.vy * q.vy) * REGLES.roi.renvoiVitesse, [ux, uy] = unite(c.x - q.x, c.y - q.y);
              q.vx = ux * v; q.vy = uy * v; q.place = m.place; q.rebonds = 0; q.reste = Math.max(q.reste, S(1.5)); q.renvoyeRoi = true;
              E(bs, { quoi: "roiRenvoi", place: m.place, i: g.i, x: q.x, y: q.y }); return false;
            }
            q.reste = 0; E(bs, { quoi: "bloque", place: m.place, i: g.i, x: q.x, y: q.y }); return true;
          }
        }
      }
      if (m.pouvoir === "samourai" && !q.coupes[m.place]) {
        const R = m.r + 26 + q.r;
        if (dd < R * R) {
          q.coupes[m.place] = true;
          if (bs.alea() < V(m, "samourai", "coupe")) {
            q.reste = 0; if (!m.combo) { m.katanaA = atan2(dy, dx); m.katana = m.t; }
            E(bs, { quoi: "coupe", place: m.place, x: q.x, y: q.y, ang: atan2(dy, dx), k: q.k, vx: q.vx, vy: q.vy, r: q.r }); return true;
          }
        }
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ Rayons laser (Blast, rayon doré de l'Ange) : murs, gardes
  function lancerRayon(bs, proprio, ox, oy, dx, dy, rebondsMurs) {
    const segs = [];
    let own = proprio, x = ox, y = oy, rebonds = rebondsMurs;
    for (let it = 0; it < 6; it++) {
      // mur le plus proche
      const tx = dx > 0 ? (TAILLE - x) / dx : dx < 0 ? -x / dx : Infinity, ty = dy > 0 ? (TAILLE - y) / dy : dy < 0 ? -y / dy : Infinity;
      let tmin = Math.max(0, Math.min(tx, ty)), quoi = "mur", obj = null;
      for (const m of bs) {   // gardes bouclier des ennemis du propriétaire actuel du rayon
        if (!vivant(m) || !ennemis(bs[own], m)) continue;
        if (m.pouvoir === "roi") for (const g of m.gardes) if (leve(m, g)) {
          const t2 = intersectionCercle(x, y, dx, dy, g.x, g.y, g.r + REGLES.roi.large * T(m));
          if (t2 != null && t2 < tmin) { tmin = t2; quoi = "garde"; obj = [m, g]; }
        }
      }
      const ex = x + dx * tmin, ey = y + dy * tmin;
      segs.push({ x1: x, y1: y, x2: ex, y2: ey, proprio: own });
      if (quoi === "garde") { segs[segs.length - 1].garde = obj; break; }
      if (rebonds <= 0) break;
      rebonds--;
      if (tx <= ty) dx = -dx; else dy = -dy;
      x = borne(ex, 0.01, TAILLE - 0.01); y = borne(ey, 0.01, TAILLE - 0.01);
    }
    return segs;
  }
  function intersectionCercle(x, y, dx, dy, cx, cy, R) {   // premier t > 0 où la demi-droite entre dans le cercle
    const fx = x - cx, fy = y - cy, bb = fx * dx + fy * dy, c = fx * fx + fy * fy - R * R;
    if (c < 0) return null;   // déjà dedans
    const disc = bb * bb - c;
    if (disc < 0) return null;
    const t2 = -bb - Math.sqrt(disc);
    return t2 > 0 ? t2 : null;
  }
  // Applique les dégâts d'un rayon : chaque bille ennemie du propriétaire du segment, dans la largeur du segment.
  function toucherRayon(bs, b, segs, largeur, degats, attente, carte, pousse, oeil = 0) {   // oeil : l'œil de l'Ange qui touche (pour le dessin) ; ses 4 lasers sur une même bille ne comptent qu'un coup à la fois
    for (const sg of segs) {
      const own = bs[sg.proprio], sdx = sg.x2 - sg.x1, sdy = sg.y2 - sg.y1, L = Math.sqrt(sdx * sdx + sdy * sdy) || 1, ux = sdx / L, uy = sdy / L;
      for (const w of bs) {
        if (!vivant(w) || !ennemis(own, w)) continue;
        const px = w.x - sg.x1, py = w.y - sg.y1, le = px * ux + py * uy;
        if (le < -w.r || le > L + w.r) continue;
        const perp = px * -uy + py * ux;
        if (Math.abs(perp) >= w.r + largeur) continue;
        if (pousse && !ancre(w)) { const sgn = (perp < 0 ? -1 : 1) * tient(w); w.vx += -uy * sgn * pousse * PAS; w.vy += ux * sgn * pousse * PAS; }
        if (pret(bs, `${carte}:${b.place}:${w.place}`, attente)) {
          E(bs, { quoi: carte === "ange" ? "angeTouche" : "blastTouche", place: own.place, cible: w.place, x: w.x, y: w.y, dx: ux, dy: uy, oeil });
          blesser(bs, w, degats, { de: own, type: "laser", carte });
        }
      }
      if (sg.garde && pret(bs, `${carte}:${b.place}:garde`, attente)) blesserGarde(bs, sg.garde[0], sg.garde[1], Math.min(degats, REGLES.roi.usureRayon));
    }
  }
  const angleBlast = (b, k = 0) => b.blastA0 + REGLES.blast.rotation * b.t * PAS + k * PI;

  // ------------------------------------------------------------------ Pouvoirs : déclenchement (k = numéro d'écho qui vise un autre ennemi)
  const DECLENCHE = {
    trou_noir(bs, b, k, echo) { const d = S(V(b, "trou_noir", "duree")); if (!(b.attireFin > b.t)) b.avale = 0; b.attireFin = echo && b.attireFin > b.t ? b.attireFin + d * REGLES.echo.suite : b.t + d; E(bs, { quoi: "trou", place: b.place }); },
    missile(bs, b, k) {
      const nb = V(b, "missile", "nombre"), c = cibles(bs, b)[k] || proche(bs, b), base = c ? atan2(c.y - b.y, c.x - b.x) : atan2(b.vy, b.vx);
      for (let i = 0; i < nb; i++) {
        const an = base + (nb > 1 ? (i - (nb - 1) / 2) * 0.45 : 0), dx = cos(an), dy = sin(an), bout = b.r + 30;
        tirer(bs, b, "missile", b.x + dx * bout, b.y + dy * bout, dx * V(b, "missile", "vitesse"), dy * V(b, "missile", "vitesse"), REGLES.missile.rayon * T(b), P(b, V(b, "missile", "degats")), S(V(b, "missile", "vie")), "missile");
        E(bs, { quoi: "missileTir", place: b.place, x: b.x + dx * bout, y: b.y + dy * bout, dx, dy, i });
      }
    },
    taureau(bs, b, k) {
      const c = cibles(bs, b)[k] || proche(bs, b);
      if (!c || ancre(b)) return;
      [b.vx, b.vy] = unite(c.x - b.x, c.y - b.y); b.chargeFin = b.t + S(V(b, "taureau", "duree")); b.chargeCible = c.place;
      normaliser(bs, b); E(bs, { quoi: "charge", place: b.place });
    },
    bombe(bs, b) {
      // Pluie de bombes : elles partent dans tous les sens autour de la bille, sans viser personne. Le hasard vient de la graine.
      if (!cibles(bs, b).length) return;
      const nb = V(b, "bombe", "nombre"), [d0, d1] = REGLES.bombe.jet, M = 30, a0 = bs.alea() * TOUR;
      for (let i = 0; i < nb; i++) {
        const a = angleNorm(a0 + (i * TOUR) / nb), d = d0 + bs.alea() * (d1 - d0), x = borne(b.x + cos(a) * d, M, TAILLE - M), y = borne(b.y + sin(a) * d, M, TAILLE - M);
        bs.bombes.push({ id: ++bs.idObj, x, y, x0: b.x, y0: b.y, place: b.place, n: bs.n, reste: S(V(b, "bombe", "meche")), meche: S(V(b, "bombe", "meche")), rayon: V(b, "bombe", "rayon") * T(b), degats: P(b, V(b, "bombe", "degats")) });
        E(bs, { quoi: "bombePose", place: b.place, x, y });
      }
    },
    puante(bs, b, k, echo) { b.puanteFin = Math.max(b.puanteFin || -1, b.t) + S(V(b, "puante", "emission")) * (echo ? REGLES.echo.suite : 1); E(bs, { quoi: "puante", place: b.place }); },
    onde(bs, b) {
      const R = REGLES.onde.rayon * T(b), po = V(b, "onde", "pousse");
      E(bs, { quoi: "onde", place: b.place, x: b.x, y: b.y, rayon: R });
      for (const w of bs) {
        if (w === b || !vivant(w) || !ennemis(b, w)) continue;
        const lim = R + w.r * 0.5, dd = d2(w.x, w.y, b.x, b.y);
        if (dd >= lim * lim) continue;
        const [ux, uy] = unite(w.x - b.x, w.y - b.y), f = 0.55 + 0.45 * (1 - Math.sqrt(dd) / lim);
        pousser(w, ux * po * f, uy * po * f);
        if (nv(b, "onde") === 3) w.ecrase = { fin: w.t + S(0.5), de: b, degats: P(b, REGLES.onde.ecrase), carte: "onde" };
        blesser(bs, w, P(b, V(b, "onde", "degats")), { de: b, type: "zone", carte: "onde" });
      }
    },
    eclair(bs, b, k) {
      const c1 = cibles(bs, b)[k] || proche(bs, b);
      if (!c1) return;
      const par = V(b, "eclair", "paralysie");
      E(bs, { quoi: "eclair", dp: b.place, ap: c1.place, place: b.place });
      blesser(bs, c1, P(b, V(b, "eclair", "degats")), { de: b, type: "laser", carte: "eclair" }); paralyser(bs, c1, S(par));
      const touches = [c1];
      let de = c1;
      const max = nv(b, "eclair") >= 2 ? 99 : 1;
      for (let i = 0; i < max; i++) {
        const c2 = proche(bs, b, de.x, de.y, touches);
        if (!c2) break;
        E(bs, { quoi: "eclair", dp: de.place, ap: c2.place, place: b.place });
        blesser(bs, c2, P(b, V(b, "eclair", "rebond")), { de: b, type: "laser", carte: "eclair" }); paralyser(bs, c2, S(par));
        touches.push(c2); de = c2;
      }
    },
    joker(bs, b) { if (b.main) b.mains = (b.mains || 0) + 1; else nouvelleMain(bs, b); },   // une main à la fois : Écho en prépare une autre
    canon(bs, b, k) {
      const niv = nv(b, "canon"), vit = V(b, "canon", "vitesse"), r = REGLES.canon.rayon * T(b), deg = P(b, V(b, "canon", "degats"));
      const dirs = [];
      if (niv === 1) { const c = cibles(bs, b)[k] || proche(bs, b); dirs.push(c ? atan2(c.y - b.y, c.x - b.x) : atan2(b.vy, b.vx)); }
      else for (let i = 0; i < (niv === 3 ? 8 : 4); i++) dirs.push(i * (niv === 3 ? PI / 4 : DEMI_PI));
      for (const an of dirs) {
        const dx = cos(an), dy = sin(an), bout = b.r + 30;
        tirer(bs, b, "boulet", b.x + dx * bout, b.y + dy * bout, dx * vit, dy * vit, r, deg, S(REGLES.canon.vie), "canon");
        E(bs, { quoi: "tir", place: b.place, x: b.x + dx * bout, y: b.y + dy * bout, dx, dy });
      }
    },
    champ(bs, b, k, echo) { b.champFin = Math.max(b.champFin || -1, b.t) + (echo ? S(0.5) : S(V(b, "champ", "allume"))); E(bs, { quoi: "champAllume", place: b.place }); },
    tourelle(bs, b) {
      bs.tourelles.push({ id: ++bs.idObj, x: b.x, y: b.y, place: b.place, n: bs.n, prochain: b.t + S(0.6), salve: 0 });
      const miennes = bs.tourelles.filter((q) => q.place === b.place);
      if (miennes.length > V(b, "tourelle", "max")) bs.tourelles.splice(bs.tourelles.indexOf(miennes[0]), 1);
      E(bs, { quoi: "tourellePose", place: b.place, x: b.x, y: b.y });
    },
    blast(bs, b, k, echo) { const d = S(V(b, "blast", "duree") * long(b)); b.blastFin = echo && b.blastFin > b.t ? b.blastFin + d * REGLES.echo.suite : b.t + d; E(bs, { quoi: "blast", place: b.place }); },
    miroir(bs, b) {   // les copies partent en éventail, dans une direction tirée de la graine
      const n = V(b, "miroir", "nombre"), v = REGLES.miroir.vitesse, r = REGLES.miroir.rayon * T(b), a0 = bs.alea() * TOUR;
      for (let i = 0; i < n; i++) { const an = angleNorm(a0 + (i * TOUR) / n), dx = cos(an), dy = sin(an); tirer(bs, b, "reflet", borne(b.x + dx * r, r, TAILLE - r), borne(b.y + dy * r, r, TAILLE - r), dx * v, dy * v, r, P(b, V(b, "miroir", "degats")), S(V(b, "miroir", "vie")), "miroir"); }
      E(bs, { quoi: "miroir", place: b.place });
    },
    teleporteur(bs, b, k) { b.telePrepa = b.t + S(REGLES.teleporteur.prepa); b.teleSauts = V(b, "teleporteur", "sauts"); b.teleCible = k; E(bs, { quoi: "telePrepa", place: b.place }); },
    ange(bs, b, k) {
      const R = REGLES.ange;
      if (nv(b, "ange") > 1) {   // un laser par œil ; à plusieurs ennemis, les 4 yeux se les partagent
        const l = cibles(bs, b), n = R.nombre[nv(b, "ange") - 1]; if (!l.length) return;
        for (let o = 0; o < n; o++) {
          const w = l[(k + o) % l.length], f = { oeil: o, cible: w.place, visee: 0, chargeFin: b.t + S(R.charge), fin: b.t + S(R.charge + V(b, "ange", "tirs")), parti: false, phase: n > 1 ? bs.alea() * TOUR : 0 }, [ox, oy] = oeilAnge(b, f);
          f.visee = atan2(w.y - oy, w.x - ox); b.faisceaux.push(f);
        }
        E(bs, { quoi: "angeCharge", place: b.place }); return;
      }
      const c = cibles(bs, b)[k] || proche(bs, b);
      b.faisceaux.push({ cible: c ? c.place : -1, visee: c ? atan2(c.y - b.y, c.x - b.x) : atan2(b.vy, b.vx), chargeFin: b.t + S(R.charge), fin: b.t + S(R.charge + V(b, "ange", "tir")), parti: false });
      E(bs, { quoi: "angeCharge", place: b.place });
    },
    prisonnier(bs, b) {   // niveau 2 : une cellule de chaînes s'ouvre au hasard sur la carte, si possible ni sur une bille ni contre une autre cellule
      const R = REGLES.prisonnier.cellule, r = R.rayon, m = r + R.marge; let x = MILIEU, y = MILIEU, mieux = -Infinity;
      for (let q = 0; q < 16 && mieux < 0; q++) {
        const X = m + bs.alea() * (TAILLE - 2 * m), Y = m + bs.alea() * (TAILLE - 2 * m); let libre = Infinity;
        for (const w of bs) if (vivant(w)) { libre = Math.min(libre, Math.sqrt(d2(w.x, w.y, X, Y)) - r - 10); for (const c of w.cellules || []) if (w.t < c.fin) libre = Math.min(libre, Math.sqrt(d2(c.x, c.y, X, Y)) - 2 * r - 50); }
        if (libre > mieux) { mieux = libre; x = X; y = Y; }
      }
      b.cellules.push({ cible: null, x, y, r, debut: b.t, ferme: b.t + S(R.ferme), fin: b.t + S(R.ferme + R.attente), pris: -1, choc: -1e9, sens: b.cellules.length % 2 ? -1 : 1 });
      E(bs, { quoi: "cellule", place: b.place, x, y, rayon: r });
    },
    chrono(bs, b, k) {   // Écho : un cadran de plus
      const R = REGLES.chrono, c = cibles(bs, b)[k] || proche(bs, b); if (!c || b.minuit) return;
      if (!R.max || nv(b, "chrono") < 3) {   // posé au hasard sur la carte, jamais sur un autre de ses cadrans
        const r = V(b, "chrono", "rayon") * T(b), m = Math.min(r + R.bord, MILIEU); let x = 0, y = 0, n = 0;
        const tire = () => { let mieux = Infinity; for (let i = 0; i < R.essais; i++) { const X = m + bs.alea() * (TAILLE - 2 * m), Y = m + bs.alea() * (TAILLE - 2 * m), e = d2(X, Y, c.x, c.y); if (e < mieux) { mieux = e; x = X; y = Y; } } };
        do tire(); while (++n < 10 && bs.cadrans.some((q) => q.place === b.place && q.etat !== "fini" && d2(x, y, q.x, q.y) < (r * R.ecart) ** 2));
        bs.cadrans.push({ id: ++bs.idObj, place: b.place, x, y, r, etat: "tourne", t: 0, vie: 0, suivi: {}, pris: [], depuis: {}, vite: 0 }); E(bs, { quoi: "cadran", place: b.place, x, y, rayon: r }); return;
      }
      const r = V(b, "chrono", "rayon") * T(b), v = Math.sqrt(c.vx * c.vx + c.vy * c.vy) || 1, m = Math.min(r, MILIEU), tenu = c.lieFin > c.t;
      let x = c.x + (tenu ? 0 : c.vx / v * R.devant), y = c.y + (tenu ? 0 : c.vy / v * R.devant);
      for (const q of bs.cadrans) if (q.place === b.place && q.etat !== "fini") {   // jamais l'un sur l'autre
        const e = r * R.ecart, dx = x - q.x, dy = y - q.y, d = Math.sqrt(dx * dx + dy * dy); if (d >= e) continue;
        const ux = d > 1 ? dx / d : c.vx / v, uy = d > 1 ? dy / d : c.vy / v, hors = (sg) => { const X = q.x + ux * e * sg, Y = q.y + uy * e * sg; return Math.max(0, m - X, X - TAILLE + m) + Math.max(0, m - Y, Y - TAILLE + m); };
        const sg = hors(1) <= hors(-1) ? 1 : -1; x = q.x + ux * e * sg; y = q.y + uy * e * sg;
      }
      x = borne(x, m, TAILLE - m); y = borne(y, m, TAILLE - m);
      bs.cadrans.push({ id: ++bs.idObj, place: b.place, x, y, r, etat: "tourne", t: 0, vie: 0, suivi: {}, pris: [] });
      E(bs, { quoi: "cadran", place: b.place, x, y, rayon: r });
    },
    roi(bs, b) {   // renfort : un soldat tombé revient
      const g = b.gardes.find((q) => q.pv <= 0); if (!g) return;
      g.pv = g.pvmax; g.role = "tir"; g.depuis = b.t; g.frappe = -1; g.rafale = 0; g.prochain = b.t + S(0.4); g.tir = b.t + S(0.8);
      E(bs, { quoi: "gardeRevient", place: b.place, i: g.i });
    },
    samourai(bs, b, k, echo) {
      const niv = nv(b, "samourai");
      if (niv === 2) { const d = S(V(b, "samourai", "tornade") * long(b)); if (echo && b.tornadeFin > b.t) { b.tornadeFin += d * REGLES.echo.suite; return; } b.tornadeFin = b.t + d; b.tornadeProchain = b.t; E(bs, { quoi: "tornade", place: b.place }); }
      else { b.superPret = true; E(bs, { quoi: "superPret", place: b.place }); }   // niveau 1 : coup surpuissant ; niveau 3 : enchaînement, dès qu'un ennemi est à portée
    },
    poseidon(bs, b) { b.harpons = Math.min(REGLES.harpon.reserve, b.harpons + 1);   // un harpon de plus, lancé dès que quelqu'un approche
    },
  };
  // Le Parasite se déclenche au prochain choc ; son écho agit sur la même cible.
  DECLENCHE.parasite = (bs, b) => { const w = b.dernierParasite != null ? bs[b.dernierParasite] : null; if (w && vivant(w)) accrocherParasite(bs, b, w); };
  DECLENCHE.feu = DECLENCHE.glace = (bs, b) => {   // un écho pendant le souffle le prolonge
    if (b.souffle && b.t < b.souffle.fin) { b.souffle.fin += S(V(b, b.pouvoir, "souffle")) * REGLES.echo.suite; return; }
    const c = proche(bs, b), R = REGLES[b.pouvoir], debut = b.t + S(R.elan); b.souffle = { a: c ? atan2(c.y - b.y, c.x - b.x) : atan2(b.vy, b.vx), n: b.t, debut, fin: debut + S(V(b, b.pouvoir, "souffle")), long: b.r, crie: false };
    E(bs, { quoi: "inspire", place: b.place });
  };
  // --- Roulette : le numéro est tiré dès que la petite bille part ; le dessin l'y conduit.
  function tirerRoulette(bs, b) {
    const cases = []; for (let i = 0; i < V(b, "roulette", "billes"); i++) cases.push(Math.floor(bs.alea() * CASES.length) % CASES.length);
    const gagne = cases.reduce((x, y) => (CASES[y] > CASES[x] ? y : x)); const avant = b.pret && b.roul ? { vaut: b.roul.vaut, n: b.roul.n } : null; b.roul = { cases, gagne, vaut: CASES[gagne], n: b.t, avant }; b.pret = false; b.charge = 0;
  }
  // --- Joker
  // Le meilleur combo d'une main : { nom, force (0 : rien, puis du plus courant au plus rare), m: multiplicateur de chaque carte }.
  function combo(v) {
    const compte = v.map((x) => v.filter((y) => y === x).length), max = Math.max(...compte), paires = new Set(v.filter((x, i) => compte[i] === 2)).size;
    let bas = 0, long2 = 0;   // la plus longue suite (le joker, 15, n'en fait pas partie)
    for (let x = 1; x <= 13; x++) { let k = 0; while (x + k <= 13 && v.includes(x + k)) k++; if (k > long2) { long2 = k; bas = x; } }
    if (max >= 5) return { nom: "CINQ PAREILS", force: 8, m: compte };
    if (max === 4) return { nom: "CARRÉ", force: 7, m: compte };
    if (long2 >= 5) return { nom: "GRANDE SUITE", force: 6, m: v.map(() => 3), suite: bas * 5 + 10 };
    if (max === 3 && paires) return { nom: "FULL", force: 5, m: compte };
    if (long2 === 4) return { nom: "SUITE", force: 4, m: v.map((x, i) => (x >= bas && x < bas + 4 && v.indexOf(x) === i ? 2 : 1)), suite: bas * 4 + 6 };
    if (max === 3) return { nom: "TRIPLE", force: 3, m: compte };
    if (paires === 2) return { nom: "DOUBLE PAIRE", force: 2, m: compte };
    if (paires === 1) return { nom: "DOUBLE", force: 1, m: compte };
    return { nom: "", force: 0, m: v.map(() => 1) };
  }
  const sommeCarte = (v, C, i) => (C.m[i] > 1 && C.suite ? C.suite : v[i] * C.m[i]);   // une carte d'un combo vaut l'addition de toutes les cartes de ce combo
  function jugerMain(b, H) {   // pose sur chaque carte sa valeur et son multiplicateur ; au niveau 3, le joker choisit sa valeur
    const J = REGLES.joker.valeurJoker, v = H.cartes.map((c) => c.v), points = (w, c) => w.reduce((x, y, i) => x + Math.ceil(sommeCarte(w, c, i) * REGLES.joker.part), 0);
    let mieux = v, C = combo(v);
    if (nv(b, "joker") >= REGLES.joker.sauvage && v.includes(J)) for (let x = 1; x <= REGLES.joker.haut; x++) { const w = v.map((y) => (y === J ? x : y)), c = combo(w); if (c.force > 0 && points(w, c) > points(mieux, C)) { mieux = w; C = c; } }
    H.combo = C; H.cartes.forEach((c, i) => { c.vaut = mieux[i]; c.m = C.m[i]; c.somme = sommeCarte(mieux, C, i); });
  }
  function piocher(bs, b, ne) {   // de 1 à 10 ou un joker, au hasard à chaque carte : la même peut retomber ; les grosses cartes, rares au niveau 1, deviennent courantes
    const R = REGLES.joker, un = V(b, "joker", "petites"), dix = V(b, "joker", "grosses"), chance = (v) => un + (dix - un) * (v - 1) / (R.haut - 1);
    let x = bs.alea() * ((un + dix) * R.haut / 2 + V(b, "joker", "jokers"));
    for (let v = 1; v <= R.haut; v++) { x -= chance(v); if (x < 0) return { v, ne, m: 1 }; }
    return { v: R.valeurJoker, ne, m: 1 };
  }
  function nouvelleMain(bs, b) {
    const H = b.main = { t: 0, cartes: [], etat: "tire", quand: 0, combo: null, montre: null, lancees: 0 }, c = proche(bs, b); H.a = c ? atan2(c.y - b.y, c.x - b.x) : atan2(b.vy, b.vx);
    for (let i = 0; i < REGLES.joker.nombre; i++) H.cartes.push(piocher(bs, b, i * REGLES.joker.tire));
    let s = Math.floor(bs.alea() * 4); for (const c2 of H.cartes) { s = (s + 1 + Math.floor(bs.alea() * 3)) % 4; for (let k = 0; k < 4 && H.cartes.some((q) => q !== c2 && q.v === c2.v && q.s === s); k++) s = (s + 1) % 4; c2.s = s; }   // le signe : seulement pour le dessin, jamais deux fois la même carte
    H.quand = REGLES.joker.nombre * REGLES.joker.tire + 0.12;
  }
  const degatsCarte = (q) => Math.ceil(q.somme * REGLES.joker.part);   // la moitié de l'addition (arrondie au-dessus)
  function viserJoker(b, c) {   // où sera l'ennemi quand la carte arrivera, rebond sur les murs compris
    const R = REGLES.joker, plie = (v) => { const l = TAILLE - 2 * c.r, x = Math.abs(v - c.r) % (2 * l); return c.r + (x > l ? 2 * l - x : x); };
    let x = c.x, y = c.y;
    for (let i = 0; i < 3; i++) { const d = Math.max(0, Math.sqrt((x - b.x) ** 2 + (y - b.y) ** 2) - b.r - c.r) / R.vitesse * R.anticipe; x = plie(c.x + c.vx * d); y = plie(c.y + c.vy * d); }
    return [x, y];
  }
  function majJoker(bs, b) {
    const H = b.main, R = REGLES.joker; if (!H) { if (b.mains > 0) { b.mains--; nouvelleMain(bs, b); } return; }
    if (b.gelFin > b.t) return;
    const avant = H.t; H.t += PAS * b.dt;
    const c = proche(bs, b); if (c) { const m = R.tourne * PAS * b.dt, [x, y] = viserJoker(b, c); H.a = angleNorm(H.a + borne(angleNorm(atan2(y - b.y, x - b.x) - H.a), -m, m)); }   // l'éventail reste tourné vers l'ennemi le plus proche
    for (const q of H.cartes) if (q.ne >= avant && q.ne < H.t) E(bs, { quoi: "jokerCarte", place: b.place });
    if (H.t < H.quand) return;
    if (H.etat === "tire") {
      jugerMain(b, H);
      H.etat = "montre"; H.montre = H.t; H.quand = H.t + (H.combo.force ? R.montre : R.rien);
      if (H.combo.force) E(bs, { quoi: "jokerCombo", place: b.place, nom: H.combo.nom, force: H.combo.force, x: b.x, y: b.y });
    } else {   // il les lance, de gauche à droite
      const i = H.lancees++, q = H.cartes[i], k = i - (H.cartes.length - 1) / 2, a0 = angleNorm(H.a + k * R.ecart), r = R.rayon * T(b), loin = b.r + r, x0 = borne(b.x + cos(a0) * loin, r, TAILLE - r), y0 = borne(b.y + sin(a0) * loin, r, TAILLE - r), vise = c && viserJoker(b, c), an = angleNorm((vise ? atan2(vise[1] - y0, vise[0] - x0) : H.a) + k * V(b, "joker", "cone"));   // chaque carte vise la cible depuis sa place
      q.partie = true; H.quand = H.t + R.lance;
      tirer(bs, b, "carte", x0, y0, cos(an) * R.vitesse, sin(an) * R.vitesse, r, P(b, degatsCarte(q)), S(R.vie), "joker", { v: q.v, vaut: q.vaut, s: q.s, m: q.m });
      E(bs, { quoi: "jokerLance", place: b.place, i });
      if (H.lancees >= H.cartes.length) b.main = null;
    }
  }
  function accrocherParasite(bs, b, w) {
    if (w.clone) return;
    w.parasites.push({ n0: w.t, fin: w.t + dureeSubie(w, S(V(b, "parasite", "duree") * long(b)), "parasite"), prochain: w.t + S(1), dps: P(b, V(b, "parasite", "dps")), de: b.place, ang: bs.alea() * TOUR });
    b.dernierParasite = w.place;
    E(bs, { quoi: "parasite", place: w.place, x: w.x, y: w.y });
  }

  // ------------------------------------------------------------------ Pouvoirs : ce qui se passe à chaque pas
  function aspirer(bs, b) {   // Trou noir : tout ce qui est à sa portée tombe vers lui
    const R = REGLES.trou_noir, L = V(b, "trou_noir", "portee") * T(b), pres = (x, y, r = 0) => d2(x, y, b.x, b.y) < (L + r) * (L + r);
    const avaler = (q, m, type, carte) => { const de = bs[q.place]; E(bs, { quoi: "avale", place: b.place, x: q.x, y: q.y }); if (m > 0) blesser(bs, b, m, { de, type, carte }); };
    for (const w of bs) {
      if (w === b || !vivant(w) || !ennemis(b, w) || ancre(w) || w.passe || !pres(w.x, w.y, w.r)) continue;
      const f = R.attraction * tient(w), [ux, uy] = unite(b.x - w.x, b.y - w.y); w.vx += ux * f * PAS * w.dt; w.vy += uy * f * PAS * w.dt;
    }
    for (const w of bs.clones) if (vivant(w) && ennemis(b, w) && pres(w.x, w.y, w.r)) { const [ux, uy] = unite(b.x - w.x, b.y - w.y); w.vx += ux * R.attraction * PAS * w.dt; w.vy += uy * R.attraction * PAS * w.dt; }
    const contre = (q) => q.place !== b.place && ennemis(bs[q.place], b);
    for (const q of bs.projs) if (contre(q) && q.reste > 0 && pres(q.x, q.y)) {   // les tirs se courbent vers lui
      const v = Math.sqrt(q.vx * q.vx + q.vy * q.vy), act = atan2(q.vy, q.vx), m = R.virage * PAS * b.dt, an = act + borne(angleNorm(atan2(b.y - q.y, b.x - q.x) - act), -m, m);
      q.vx = cos(an) * v; q.vy = sin(an) * v; q.reste = Math.max(q.reste, S(0.2));
    }
    const tirerVers = (q, v) => { const [ux, uy] = unite(b.x - q.x, b.y - q.y), d = v * PAS * b.dt; q.x += ux * d; q.y += uy * d; return d2(q.x, q.y, b.x, b.y) < b.r * b.r; };
    const tomber = (k, v, f) => { let n = 0; for (const q of bs[k]) if (vivant(b) && contre(q) && pres(q.x, q.y) && tirerVers(q, v)) { q.avale = true; n++; f(q); } if (n) bs[k] = bs[k].filter((q) => !q.avale); };
    tomber("bombes", R.tire.bombe, (q) => avaler(q, q.degats, "explosion", "bombe"));
    tomber("pics", R.tire.pic, (q) => avaler(q, P(bs[q.place], V2(bs[q.place], "pics", REGLES.pics.poison)), "zone", "pics"));
    tomber("tourelles", R.tire.tourelle, (q) => avaler(q, P(bs[q.place], V2(bs[q.place], "tourelle", REGLES.tourelle.degats)), "proj", "tourelle"));
    for (const k of ["nuages", "flaques"]) for (const q of bs[k]) if (contre(q) && pres(q.x, q.y) && d2(q.x, q.y, b.x, b.y) > 100) tirerVers(q, R.tire.nuage);
    for (const f of bs.fils) if (!f.pont && contre(f) && pres(f.x, f.y) && vivant(b)) {   // il arrache les fils accrochés près de lui
      bs.fils = bs.fils.filter((g) => g !== f && !(g.pont && g.pont.includes(f.id))); avaler({ place: f.place, x: f.x, y: f.y }, P(bs[f.place], V2(bs[f.place], "toile", REGLES.toile.degats)), "zone", "toile");
    }
  }
  function recracher(bs, b) {   // la fin : tout ce qu'il a avalé repart, sur toute la map, partagé entre les ennemis encore en vie
    const l = bs.filter((w) => w !== b && vivant(w) && ennemis(b, w)), m = (b.avale || 0) * V(b, "trou_noir", "rend") / Math.max(1, l.length); b.avale = 0;
    E(bs, { quoi: "supernova", place: b.place, x: b.x, y: b.y, rayon: TAILLE * 1.35, montant: m });
    for (const w of l) { const [ux, uy] = unite(w.x - b.x, w.y - b.y); pousser(w, ux * REGLES.trou_noir.pousse, uy * REGLES.trou_noir.pousse); if (m > 0 && vivant(w)) blesser(bs, w, m, { de: b, type: "explosion", carte: "trou_noir" }); }
  }
  function majPouvoir(bs, b) {
    const id = b.pouvoir, t = b.t;
    if (!id) return;
    switch (id) {
      case "trou_noir":
        if (b.attireFin > t) aspirer(bs, b);
        else if (b.attireFin > 0) { b.attireFin = -1; recracher(bs, b); }
        break;
      case "puante": majPuante(bs, b); break;
      case "ballon":
        if (b.vidangeFin > t) {
          if (b.vidangeFin - t <= b.dt) {   // fin de la vidange
            b.gonfle = b.encore > 0 ? 1 : 0; b.vidangeFin = -1;   // Écho : il se regonfle d'un coup et repart
            if (nv(b, "ballon") === 3) { E(bs, { quoi: "pop", place: b.place, x: b.x, y: b.y, rayon: REGLES.ballon.pop * T(b) }); explosion(bs, b, b.x, b.y, REGLES.ballon.pop * T(b), P(b, V(b, "ballon", "popDegats")), "ballon", 0, false); }
          } else b.gonfle = Math.max(0, (b.vidangeFin - t) / b.vidangeDuree);
        } else if (b.gonfle >= 1) {
          b.vidangeDuree = S(REGLES.ballon.vidange * long(b));
          b.vidangeFin = t + b.vidangeDuree; b.vidangeVirage = t; if (b.encore > 0) b.encore--; else { declenche(bs, b); b.encore = a(b, "echo") ? V(b, "echo", "echos") : 0; }
          E(bs, { quoi: "vidange", place: b.place, x: b.x, y: b.y });
        }
        break;
      case "champ":
        b.champFin = t + 2;   // toujours allumé
        for (const w of bs) {
          if (w === b || !vivant(w) || !ennemis(b, w)) continue;
          const lim = b.r * V(b, "champ", "taille") * T(b) + w.r * 0.5;
          if (d2(w.x, w.y, b.x, b.y) < lim * lim) {
            if (nv(b, "champ") === 3) w.ralentiPas = Math.min(w.ralentiPas ?? 1, REGLES.champ.ralenti);
            if (pret(bs, `champ:${b.place}:${w.place}`, S(V(b, "champ", "tous")))) { E(bs, { quoi: "champ", place: b.place, cible: w.place }); const degats = P(b, V(b, "champ", "degats")); blesser(bs, w, w.portails > 0 ? degats * REGLES.portail.file.champ : degats, { de: b, type: "zone", carte: "champ" }); }
          }
        }
        break;
      case "toile": case "portail": break;
      case "joker": majJoker(bs, b); break;
      case "epee": majEpee(bs, b); break;
      case "batte": majBatte(bs, b); break;
      case "prisonnier": majPrisonnier(bs, b); break;
      case "chaos": for (let k = 0; k < b.pendules.length; k++) majPendule(bs, b, b.pendules[k], k); break;
      case "blast":
        if (b.blastFin > t) for (let k = 0; k < V(b, "blast", "rayons"); k++) {
          const an = angleBlast(b, k), dx = cos(an), dy = sin(an), ox = b.x + dx * (b.r + 20), oy = b.y + dy * (b.r + 20);
          b["segs" + k] = lancerRayon(bs, b.place, ox, oy, dx, dy, V(b, "blast", "rebonds"));
          toucherRayon(bs, b, b["segs" + k], REGLES.blast.largeur * T(b), P(b, V(b, "blast", "degats")), S(V(b, "blast", "attente")), "blast", REGLES.blast.pousse);
        }
        break;
      case "feu": case "glace": majSouffle(bs, b, id); break;
      case "teleporteur": majTeleporteur(bs, b); break;
      case "oeil": majOeil(bs, b); break;
      case "ange": majAnge(bs, b); break;
      case "chrono": if (b.minuit) majMinuit(bs, b); break;
      case "roi": majGardes(bs, b); break;
      case "samourai": majSamourai(bs, b); break;
      case "poseidon": majPoseidon(bs, b); break;
    }
  }
  function majPuante(bs, b) {
    const R = REGLES.puante;
    if (b.puanteFin > b.t && b.t >= (b.puanteProchain || 0)) {   // la traînée sort par bouffées
      b.puanteProchain = b.t + S(0.1);
      const [ux, uy] = unite(b.vx, b.vy), L = b.r * R.sortie;   // la fumée sort du bout de la cheminée, à l'opposé du mouvement
      bs.nuages.push({ x: borne(b.x - ux * L, 8, TAILLE - 8), y: borne(b.y - uy * L, 8, TAILLE - 8), place: b.place, reste: S(R.vie), vie: S(R.vie), r: R.nuage * T(b), id: ++bs.idObj });
      const miens = bs.nuages.filter((q) => q.place === b.place && !q.petit);
      if (miens.length > R.max_points) bs.nuages.splice(bs.nuages.indexOf(miens[0]), 1);
    }
  }
  function majTeleporteur(bs, b) {
    const R = REGLES.teleporteur, t = b.t;
    for (const dep of b.departs || []) if (dep.quand <= t && !dep.fait) {   // 2ᵉ explosion, là où il était
      dep.fait = true; explosion(bs, b, dep.x, dep.y, R.rayon * T(b), P(b, V(b, "teleporteur", "degats")), "teleporteur");
    }
    if (b.departs) b.departs = b.departs.filter((d) => !d.fait);
    if (b.telePrepa > 0 && t >= b.telePrepa && !ancre(b)) {
      b.telePrepa = -1;
      const c = cibles(bs, b)[b.teleCible || 0] || proche(bs, b);
      if (!c) return;
      const dest = placeLibre(bs, b, c);
      if (!dest) return;
      const ox = b.x, oy = b.y;
      b.x = dest[0]; b.y = dest[1]; b.kx = b.ky = 0;
      E(bs, { quoi: "teleporte", place: b.place, de: [ox, oy], x: b.x, y: b.y });
      explosion(bs, b, b.x, b.y, R.rayon * T(b), P(b, V(b, "teleporteur", "degats")), "teleporteur");
      (b.departs ||= []).push({ x: ox, y: oy, quand: t + S(R.retard), debut: t, fait: false });
      if (--b.teleSauts > 0) { b.telePrepa = t + S(R.entre); b.teleCible = (b.teleCible || 0) + 1; }
    }
  }
  // Une place près de la cible, jamais dans un mur (même à moitié), jamais sur une autre bille.
  function placeLibre(bs, b, c) {
    const base = atan2(b.y - c.y, b.x - c.x) + (bs.alea() - 0.5) * 1.2;
    for (const plus of REGLES.teleporteur.ecarts) for (let k = 0; k < 12; k++) {
      const an = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (PI / 6), dist = c.r + b.r + plus;
      const x = c.x + cos(an) * dist, y = c.y + sin(an) * dist;
      if (x < b.r + 2 || x > TAILLE - b.r - 2 || y < b.r + 2 || y > TAILLE - b.r - 2) continue;
      let ok = true;
      for (const w of bs) if (w !== b && vivant(w) && d2(w.x, w.y, x, y) < (w.r + b.r + 6) * (w.r + b.r + 6)) { ok = false; break; }
      if (ok) return [x, y];
    }
    return null;
  }
  function majOeil(bs, b) {
    const R = REGLES.oeil, t = b.t, zone = b.r * V(b, "oeil", "zone") * T(b), [p1, p2] = V(b, "oeil", "paliers");
    const prises = b.yeux.map((y) => y.cible);
    for (const y of b.yeux) {
      if (b.gelFin > t) { y.cible = null; continue; }
      if (y.cible != null) {
        const w = bs[y.cible], lim = zone + w.r * 0.5;
        if (!vivant(w) || d2(w.x, w.y, b.x, b.y) > lim * lim || t - y.debut >= S(R.maxi * long(b))) {   // la cible sort, ou 4 s accroché : on coupe
          y.cible = null; y.coupe = t + S(R.recharge) * b.lent; E(bs, { quoi: "oeilCoupe", place: b.place }); continue;
        }
        if (t >= y.prochain) {
          y.prochain = t + S(V(b, "oeil", "tous")) * b.lent;
          const ecoule = (t - y.debut) * PAS, dg = ecoule >= p2 ? 3 : ecoule >= p1 ? 2 : 1;
          if (gardeSurLeChemin(bs, b, w)) continue;
          E(bs, { quoi: "oeilTouche", place: b.place, cible: w.place, x: w.x, y: w.y, palier: dg });
          blesser(bs, w, P(b, dg * V(b, "oeil", "coup")), { de: b, type: "laser", carte: "oeil" });
        }
      } else if (t >= y.coupe) {
        const l = cibles(bs, b).filter((w) => !prises.includes(w.place) && d2(w.x, w.y, b.x, b.y) < (zone + w.r * 0.5) * (zone + w.r * 0.5));
        if (l[0]) { y.cible = l[0].place; y.debut = t; y.prochain = t; prises.push(l[0].place); E(bs, { quoi: "oeilAccroche", place: b.place, cible: l[0].place }); }
      }
    }
  }
  // Garde bouclier du Roi entre l'attaquant et la cible : il prend le coup.
  function gardeSurLeChemin(bs, b, w) {
    if (w.pouvoir !== "roi") return false;
    for (const g of w.gardes) if (leve(w, g) && distSegment(g.x, g.y, b.x, b.y, w.x, w.y) < g.r * g.r) { blesserGarde(bs, w, g, 1); E(bs, { quoi: "bloque", place: w.place, i: g.i, x: g.x, y: g.y }); return true; }
    return false;
  }
  const oeilAnge = (b, f) => { const o = REGLES.ange.yeux[f.oeil]; return [borne(b.x + o[0] * b.r, 0, TAILLE), borne(b.y + o[1] * b.r, 0, TAILLE)]; };
  function majAnge(bs, b) {
    const R = REGLES.ange, t = b.t, k = nv(b, "ange") - 1;
    for (const f of b.faisceaux) {
      let ox, oy;
      if (f.oeil >= 0) {   // niveaux 2 et 3 : l'œil suit sa cible, pendant la charge et pendant tout le tir
        [ox, oy] = oeilAnge(b, f); let w = bs[f.cible]; if (!w || !vivant(w)) { w = proche(bs, b); if (w) f.cible = w.place; }
        if (w && d2(w.x, w.y, ox, oy) > 100) { const h = (t - f.chargeFin) * PAS, flou = R.flou[k] * (0.65 * sin(h * 3.1 + f.phase) + 0.35 * sin(h * 7.3 + f.phase * 2.7)), d = angleNorm(atan2(w.y - oy, w.x - ox) + flou - f.visee), m = (t < f.chargeFin ? R.visee : V(b, "ange", "suivi")) * PAS * b.dt; f.visee = angleNorm(f.visee + borne(d, -m, m)); }
      }
      if (t >= f.chargeFin && !f.parti) { f.parti = true; if (!(f.oeil > 0)) E(bs, { quoi: "angeTir", place: b.place }); }
      if (t >= f.chargeFin && t < f.fin) {
        const dx = cos(f.visee), dy = sin(f.visee); if (!(f.oeil >= 0)) { ox = b.x + dx * (b.r + 10); oy = b.y + dy * (b.r + 10); }
        f.segs = lancerRayon(bs, b.place, ox, oy, dx, dy, 0);
        toucherRayon(bs, b, f.segs, R.largeurs[k] * T(b), P(b, R.degatsNiv[k]), S(R.attente[k]), "ange", 0, f.oeil > 0 ? f.oeil : 0);
      }
    }
    b.faisceaux = b.faisceaux.filter((f) => f.fin > t);
  }
  // --- Roi et son armée. role : « bouclier » (un danger va toucher le Roi), « arme » (ennemi proche, sans danger), « tir » (sinon)
  const leve = (b, g) => g.pv > 0 && g.role === "bouclier" && b.t >= g.depuis + S(REGLES.roi.leve);   // bouclier bien en place
  function initGardes(bs, b) {
    const R = REGLES.roi, n = V(b, "roi", "nombre");
    b.gardes = Array.from({ length: n }, (_, i) => ({ i, role: "tir", ang: i * TOUR / n, ext: 0, pv: V(b, "roi", "pv"), pvmax: V(b, "roi", "pv"), x: b.x + cos(i * TOUR / n) * (b.r + R.orbite * T(b)), y: b.y + sin(i * TOUR / n) * (b.r + R.orbite * T(b)), r: R.garde * T(b), vise: 0, but: null, cible: null, depuis: 0, tenu: 0,
      prochain: 0, frappe: -1, tir: S(0.7 + i * V(b, "roi", "tirTous") / n), rafale: 0, suite: 0 }));
  }
  function blesserGarde(bs, roi, g, m) {
    if (g.pv <= 0) return;
    g.pv -= m; E(bs, { quoi: "gardeTouche", place: roi.place, i: g.i, x: g.x, y: g.y });
    if (g.pv <= 0) { g.pv = 0; g.frappe = -1; g.rafale = 0; E(bs, { quoi: "gardeMort", place: roi.place, i: g.i, x: g.x, y: g.y }); }
  }
  function changerRole(g, role, t) { if (g.role !== role) { g.role = role; g.depuis = t; g.frappe = -1; g.rafale = 0; } }
  // Ordres : qui prend le bouclier, l'arme de près ou l'arme à distance, et à quel angle autour du Roi
  function ordresRoi(bs, b) {
    const R = REGLES.roi, t = b.t, ligne = b.r + R.orbite * T(b), menaces = [], proches = [], vivants = b.gardes.filter((g) => g.pv > 0);
    for (const q of bs.projs) {   // projectile dont la trajectoire passe sur le Roi
      if (q.reste <= 0 || !ennemis(bs[q.place], b)) continue;
      const dx = b.x - q.x, dy = b.y - q.y, v = Math.sqrt(q.vx * q.vx + q.vy * q.vy) || 1, av = (dx * q.vx + dy * q.vy) / v;
      if (av > 0 && av < R.alerte && Math.abs(dx * q.vy - dy * q.vx) / v < b.r + q.r + 14) menaces.push([atan2(-dy, -dx), av / v]);
    }
    for (const w of cibles(bs, b)) {
      const dx = w.x - b.x, dy = w.y - b.y, an = atan2(dy, dx), ecart = Math.sqrt(dx * dx + dy * dy) - w.r - ligne;
      if ((w.blastFin > w.t) || (w.faisceaux && w.faisceaux.some((f) => w.t >= f.chargeFin)) || (w.yeux && w.yeux.some((y) => y.cible === b.place))) { menaces.push([an, 0.25]); continue; }   // rayon en cours
      if (ecart > R.pres) continue;
      const u = w.vx + w.kx - b.vx - b.kx, v = w.vy + w.ky - b.vy - b.ky, quand = borne(-(dx * u + dy * v) / (u * u + v * v || 1), 0, R.prevoit), px = dx + u * quand, py = dy + v * quand, touche = w.r + b.r + 14;
      if (quand > 0 && px * px + py * py < touche * touche) menaces.push([an, quand]); else proches.push([an, w]);   // va-t-il toucher le Roi ?
    }
    menaces.sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    for (const g of b.gardes) { g.but = null; g.cible = null; }
    const deux = menaces.length ? [menaces[0], menaces.find((m) => Math.abs(angleNorm(m[0] - menaces[0][0])) > 0.6)].filter(Boolean) : [];
    const ranger = (l, an, pas) => { l.sort((p, q) => angleNorm(p.ang - an) - angleNorm(q.ang - an) || p.i - q.i); l.forEach((g, k) => { g.but = an + (k - (l.length - 1) / 2) * pas; }); };
    const libres = (an, n, max) => vivants.filter((g) => g.but == null && Math.abs(angleNorm(g.ang - an)) <= max).sort((p, q) => Math.abs(angleNorm(p.ang - an)) - Math.abs(angleNorm(q.ang - an)) || p.i - q.i).slice(0, n);
    for (const [an] of deux) { const l = libres(an, Math.ceil(Math.min(vivants.length, V(b, "roi", "defense")) / deux.length), 4); for (const g of l) { changerRole(g, "bouclier", t); g.tenu = t + S(R.tenue); } ranger(l, an, 0.4); }
    for (const [an, w] of proches) { const l = libres(an, V(b, "roi", "melee"), 1.9).filter((g) => g.role !== "bouclier" || t >= g.tenu); for (const g of l) { changerRole(g, "arme", t); g.cible = w.place; } ranger(l, an, 0.48); }
    const reste = vivants.filter((g) => g.but == null).sort((p, q) => angleNorm(p.ang) - angleNorm(q.ang) || p.i - q.i), base = reste.length ? reste[0].ang : 0;
    reste.forEach((g, k) => { if (g.role !== "bouclier" || t >= g.tenu) changerRole(g, "tir", t); g.but = base + k * TOUR / reste.length + 0.12; g.calme = true; });
    for (const g of vivants) if (!reste.includes(g)) g.calme = false;
  }
  function majGardes(bs, b) {
    const R = REGLES.roi, t = b.t, niv = nv(b, "roi"), k = T(b), dt = PAS * b.dt, fige = b.gelFin > t || b.paraFin > t;   // Roi gelé ou paralysé : son armée s'arrête aussi
    if (bs.n % 6 === 0 && !fige) ordresRoi(bs, b);
    for (const g of b.gardes) {
      if (g.pv <= 0) continue;
      const c = g.cible != null && vivant(bs[g.cible]) ? bs[g.cible] : null;
      if (!fige && g.but != null) { const d = angleNorm(g.but - g.ang), m = (g.calme ? 1.6 : 8) * dt; g.ang = angleNorm(g.ang + borne(d * (g.calme ? 1 : Math.min(1, 14 * dt)), -m, m)); }
      const ext = g.role === "arme" && c && t < g.prochain && t > g.prochain - S(V(b, "roi", "coupTous")) && g.frappe > 0 ? 26 : g.role === "arme" ? 8 : g.role === "bouclier" ? 4 : 0;   // il s'avance pour frapper
      g.ext += borne(ext - g.ext, -260 * dt, 260 * dt);
      const o = b.r + (R.orbite + g.ext) * k; g.x = borne(b.x + cos(g.ang) * o, g.r, TAILLE - g.r); g.y = borne(b.y + sin(g.ang) * o, g.r, TAILLE - g.r);
      const v = c || proche(bs, b, g.x, g.y); if (v) { const d = Math.sqrt(d2(v.x, v.y, g.x, g.y)), av = g.role === "tir" ? Math.min(0.5, d / V(b, "roi", "tirVitesse")) * 0.8 : 0; g.vise = atan2(v.y + v.vy * av - g.y, v.x + v.vx * av - g.x); }
      if (fige) continue;
      if (g.role === "arme" && c && t >= g.depuis + S(0.12)) {
        const lim = c.r + R.coupPortee * k - 15, tout = d2(c.x, c.y, g.x, g.y) < lim * lim;
        if (g.frappe > 0 && t >= g.frappe) {
          g.frappe = -1;
          if (tout) {
            E(bs, { quoi: "gardeFrappe", place: b.place, i: g.i, cible: c.place, x: c.x - cos(g.vise) * c.r, y: c.y - sin(g.vise) * c.r, ang: g.vise });
            blesser(bs, c, P(b, V(b, "roi", "coupDegats")), { de: b, type: "choc", carte: "roi" });
            if (niv === 3 && vivant(c) && pret(bs, `matraque:${b.place}:${c.place}`, S(R.paraTous))) paralyser(bs, c, S(R.para));
          }
        } else if (g.frappe < 0 && t >= g.prochain && tout) { g.frappe = t + S(R.coupDelai); g.prochain = t + S(V(b, "roi", "coupTous")) * b.lent; E(bs, { quoi: "gardeCoup", place: b.place, i: g.i }); }
      }
      if (g.role === "tir" && v) {
        if (g.rafale > 0 && t >= g.suite || g.rafale <= 0 && t >= g.tir && t >= g.depuis + S(0.25)) {
          if (g.rafale <= 0) { g.rafale = V(b, "roi", "rafale"); g.tir = t + S(V(b, "roi", "tirTous") * b.lent * (0.9 + 0.2 * bs.alea())); }
          g.rafale--; g.suite = t + S(R.rafaleTous);
          const an = g.vise + (bs.alea() - 0.5) * V(b, "roi", "tirEcart"), vt = V(b, "roi", "tirVitesse");
          tirer(bs, b, ["lance", "fleche", "tirRoi"][niv - 1], g.x + cos(an) * 12, g.y + sin(an) * 12, cos(an) * vt, sin(an) * vt, V(b, "roi", "tirRayon") * k, P(b, V(b, "roi", "tirDegats")), S(2.4), "roi");
          E(bs, { quoi: "roiTir", place: b.place, i: g.i, x: g.x, y: g.y, ang: an, niv });
        }
      }
    }
    // Une bille ennemie rebondit sur les boucliers levés ; elle bouscule les autres soldats et leur fait perdre des PV.
    for (const g of b.gardes) if (g.pv > 0) for (const w of bs) {
      if (w === b || !vivant(w) || !ennemis(b, w)) continue;
      const haut = leve(b, g), R2 = w.r + g.r + (haut ? R.large * k - 4 : 0), dd = d2(w.x, w.y, g.x, g.y);
      if (dd >= R2 * R2 || dd === 0) continue;
      if (!haut) { if (g.role !== "bouclier" && pret(bs, `soldat:${b.place}:${g.i}:${w.place}`, S(0.5))) blesserGarde(bs, b, g, R.chocSoldat); continue; }
      const d = Math.sqrt(dd), nx = (w.x - g.x) / d, ny = (w.y - g.y) / d, vn = w.vx * nx + w.vy * ny;
      if (!ancre(w)) { w.x = borne(g.x + nx * R2, w.r, TAILLE - w.r); w.y = borne(g.y + ny * R2, w.r, TAILLE - w.r); }
      if (vn < 0 && !ancre(w)) { w.vx -= 2 * vn * nx; w.vy -= 2 * vn * ny; }
      if (pret(bs, `garde:${b.place}:${w.place}`, ATTENTE_CHOC)) { const f = V(b, "roi", "repousse"); if (f) pousser(w, nx * f, ny * f); blesserGarde(bs, b, g, R.chocBouclier); E(bs, { quoi: "bloque", place: b.place, i: g.i, x: g.x + nx * g.r, y: g.y + ny * g.r, choc: true }); }
    }
  }
  // --- Samouraï
  function coupKatana(bs, b, w, degats, dps) {
    b.katanaA = atan2(w.y - b.y, w.x - b.x); b.katana = b.t;
    E(bs, { quoi: "katana", place: b.place, cible: w.place, ang: b.katanaA, x: w.x, y: w.y });
    blesser(bs, w, degats, { de: b, type: "choc", carte: "samourai" });
    if (vivant(w)) saigner(bs, w, b, P(b, dps), V(b, "samourai", "saigne") * long(b), "samourai");
  }
  // Niveau 3, l'enchaînement : les deux billes sont bloquées ; quelques grosses coupures espacées, temps d'arrêt, puis un coup final qui envoie l'ennemi au loin.
  function majCombo(bs, b) {
    const R = REGLES.samourai, c = b.combo, w = c.w, t = b.t;
    if (!vivant(w) || b.gelFin > t || b.paraFin > t || b.colle) { b.combo = null; b.lieFin = t; b.katana = t; E(bs, { quoi: "comboRate", place: b.place }); return; }   // cible morte, ou Samouraï arrêté par un autre
    b.lieFin = t + 3; w.lieFin = w.t + 3; b.kx = b.ky = w.kx = w.ky = 0;
    if (t < c.prochain) return;
    const an = atan2(w.y - b.y, w.x - b.x), n = Math.max(3, Math.min(5, R.slashCount));
    if (c.k < n) {
      c.k++; c.prochain = t + S(c.k === n ? R.comboArret : R.comboTous);
      E(bs, { quoi: "comboCoup", place: b.place, cible: w.place, k: c.k, sur: n, dernier: c.k === n, x: w.x, y: w.y, ang: an });
      coupKatana(bs, b, w, P(b, V(b, "samourai", "comboDegats") / n), V(b, "samourai", "dps"));
      return;
    }
    b.combo = null; b.lieFin = t; w.lieFin = w.t;
    const [ux, uy] = unite(w.x - b.x, w.y - b.y), v = Math.sqrt(w.vx * w.vx + w.vy * w.vy);
    w.vx = ux * v; w.vy = uy * v; pousser(w, ux * R.comboPousse, uy * R.comboPousse);
    E(bs, { quoi: "comboFin", place: b.place, cible: w.place, x: w.x, y: w.y, ang: an });
    coupKatana(bs, b, w, P(b, V(b, "samourai", "comboFinal")), V(b, "samourai", "dps"));
  }
  function majSamourai(bs, b) {
    const R = REGLES.samourai, t = b.t;
    if (b.combo) { majCombo(bs, b); return; }
    if (ancre(b)) return;
    if (b.tornadeFin > t) {   // tornade de coups : frappe en boucle tout autour
      if (t >= b.tornadeProchain) {
        b.tornadeProchain = t + S(R.tornadeTous); b.katana = t; b.katanaA += 1.9;
        for (const w of cibles(bs, b)) { const lim = b.r + w.r + V(b, "samourai", "tornadePortee") * T(b); if (d2(w.x, w.y, b.x, b.y) < lim * lim) coupKatana(bs, b, w, P(b, V(b, "samourai", "tornadeDegats")), V(b, "samourai", "dps")); }
        E(bs, { quoi: "tornadeCoup", place: b.place, ang: b.katanaA });
      }
      return;
    }
    if (t - b.katana < S(V(b, "samourai", "tous")) * b.lent) return;
    const c = proche(bs, b);
    if (!c) return;
    const trois = nv(b, "samourai") === 3, portee = (b.superPret ? (trois ? R.comboPortee : R.superPortee) : V(b, "samourai", "portee")) * T(b), lim = b.r + c.r + portee;
    if (d2(c.x, c.y, b.x, b.y) >= lim * lim) return;
    if (b.superPret && trois) {
      if (c.lieFin > c.t) return;   // déjà au bout d'un harpon : l'enchaînement attend
      b.superPret = false; b.combo = { w: c, k: 0, prochain: t + S(R.comboPrepa) }; b.lieFin = t + 3; c.lieFin = c.t + 3;
      E(bs, { quoi: "comboDebut", place: b.place, cible: c.place, x: c.x, y: c.y }); return;
    }
    if (b.superPret) {   // coup surpuissant : plus grosse zone, repousse, plus de dégâts
      b.superPret = false;
      E(bs, { quoi: "superCoup", place: b.place, x: b.x, y: b.y, rayon: b.r + portee });
      for (const w of cibles(bs, b)) {
        const l2 = b.r + w.r + portee;
        if (d2(w.x, w.y, b.x, b.y) < l2 * l2) { const [ux, uy] = unite(w.x - b.x, w.y - b.y); pousser(w, ux * R.superPousse, uy * R.superPousse); coupKatana(bs, b, w, P(b, V(b, "samourai", "superDegats")), V(b, "samourai", "dps")); }
      }
      b.katana = t; return;
    }
    coupKatana(bs, b, c, P(b, V(b, "samourai", "degats")), V(b, "samourai", "dps"));
  }
  // --- Poséidon niveaux 1 et 2 : le harpon
  function proieHarpon(bs, b) {   // celui qui sera sur lui le plus tôt : la distance, moins le chemin qu'il fait vers lui
    let c = null, min = Infinity; const R = REGLES.harpon;
    for (const w of cibles(bs, b)) {
      const dx = w.x - b.x, dy = w.y - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d > (b.prise ? b.r + REGLES.court.portee : porteeHarpon(b)) * T(b) || w.lieFin > w.t || w.jete) continue;
      const vers = -((w.vx + w.kx - b.vx) * dx + (w.vy + w.ky - b.vy) * dy) / d, note = d - 0.6 * vers;
      if (note < min) { min = note; c = w; }
    }
    return c;
  }
  function lacherHarpon(bs, b, prise) {
    const h = b.harpon, w = h.cible != null ? bs[h.cible] : null;
    if (prise && w && !w.jete) { w.lieFin = w.t; w.tenuPar = null; }
    h.etat = "retour"; h.cible = null; h.fin = b.t + S(REGLES.harpon.retour);
  }
  function planterHarpon(bs, b, w) {
    const R = REGLES.harpon, h = b.harpon, dx = w.x - b.x, dy = w.y - b.y;
    const fait = blesser(bs, w, P(b, R.degats), { de: b, type: "proj", carte: "poseidon" }), tenu = fait > 0 && vivant(w) && !a(w, "stabilisateur") && !(w.lieFin > w.t);
    E(bs, { quoi: "harponTouche", place: b.place, cible: w.place, x: h.x, y: h.y, ang: h.ang, tenu });
    if (!tenu) return lacherHarpon(bs, b, false);
    if (b.jetEau) return prendreElan(bs, b, w, dx, dy);
    // Niveau 1. Il sera lâché vers le mur le plus loin de Poséidon. Sens et longueur du tour : environ un tour, sans racler les murs.
    const murs = [[TAILLE - b.x, 0], [b.x, Math.PI], [TAILLE - b.y, DEMI_PI], [b.y, -DEMI_PI]]; let dir = murs[0]; for (const m of murs) if (m[0] > dir[0]) dir = m;
    const a0 = atan2(dy, dx), D = Math.max(R.distance * T(b), b.r + w.r + 24); let mieux = null, min = Infinity;
    for (const sens of [1, -1]) {
      let tour = (sens * (dir[1] - sens * DEMI_PI - a0)) % TOUR; if (tour < 0) tour += TOUR; if (tour < TOUR * 0.35) tour += TOUR;
      let cout = Math.abs(tour / TOUR - 1) * 0.4;
      for (let i = 1; i <= 12; i++) { const an = a0 + sens * tour * i / 12, x = b.x + cos(an) * D, y = b.y + sin(an) * D; cout += Math.max(0, w.r - x, x - TAILLE + w.r, w.r - y, y - TAILLE + w.r) / 600; }
      if (cout < min) { min = cout; mieux = [sens, tour]; }
    }
    Object.assign(h, { etat: "tient", cible: w.place, a0, d0: Math.sqrt(dx * dx + dy * dy), D, sens: mieux[0], tour: mieux[1], dir: dir[1], debut: b.t, duree: S(R.tour[0] + R.tour[1] * mieux[1] / TOUR), fait: 0 });
    w.tenuPar = b.place; w.lieFin = w.t + 3;
  }
  // Niveau 2 : un seul geste, d'un côté ou de l'autre au hasard (l'autre côté si celui-là racle nettement un mur) ; le mur touché en dépend.
  function prendreElan(bs, b, w, dx, dy) {
    const Q = REGLES.harpon.quart, h = b.harpon, a0 = atan2(dy, dx), D = Math.max((b.prise ? REGLES.court.distance : Q.distance) * T(b), b.r + w.r + (b.prise ? 50 : 60)), fin = Q.angle - Q.recul;
    const cout = (sens) => { let c = 0; for (let i = 0; i <= 6; i++) { const an = a0 + sens * (Q.angle * i / 6 - Q.recul), x = b.x + cos(an) * D, y = b.y + sin(an) * D; c += Math.max(0, w.r - x, x - TAILLE + w.r) + Math.max(0, w.r - y, y - TAILLE + w.r); } return c; };
    let sens = bs.alea() < 0.5 ? 1 : -1; const lache = Q.depart[0] + (Q.depart[1] - Q.depart[0]) * bs.alea();
    if (cout(sens) > cout(-sens) + 120) sens = -sens;
    Object.assign(h, { etat: "tient", cible: w.place, a0, d0: Math.sqrt(dx * dx + dy * dy), D, sens, dir: a0 + sens * (fin + lache), debut: b.t, fait: 0 });
    w.tenuPar = b.place; w.lieFin = w.t + 3;
  }
  const doux = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const porteeHarpon = (b) => REGLES.harpon.portee[Math.max(1, nv(b, "poseidon")) - 1];   // depuis le centre de la bille, selon le niveau
  function majHarpon(bs, b) {
    const R = REGLES.harpon, h = b.harpon, t = b.t, bloque = ancre(b);
    if (h.etat === "pret") {
      const c = proieHarpon(bs, b); h.x = b.x; h.y = b.y;
      if (c && b.harpons > 0 && !bloque) { b.harpons--; h.etat = "arme"; h.cible = c.place; h.fin = t + S(b.prise ? REGLES.court.arme : R.arme); E(bs, { quoi: "harponArme", place: b.place }); }
    }
    if (h.etat === "arme") {
      const c = vivant(bs[h.cible]) ? bs[h.cible] : null; if (!c || bloque) return lacherHarpon(bs, b, false);
      const d = Math.sqrt(d2(c.x, c.y, b.x, b.y)) / (R.vitesse); h.ang = atan2(c.y + c.vy * d - b.y, c.x + c.vx * d - b.x); h.x = b.x; h.y = b.y;
      if (b.prise) {   // niveau 3 : le harpon reste en main, il pique à bout de bras
        if (t < h.fin) return;
        h.ang = atan2(c.y - b.y, c.x - b.x); const dc = Math.sqrt(d2(c.x, c.y, b.x, b.y)); h.x = c.x - cos(h.ang) * c.r; h.y = c.y - sin(h.ang) * c.r;
        if (dc - b.r > REGLES.court.allonge * T(b)) return lacherHarpon(bs, b, false);
        for (const g of c.gardes || []) if (leve(c, g) && distSegment(g.x, g.y, b.x, b.y, h.x, h.y) < (g.r + REGLES.roi.large) * (g.r + REGLES.roi.large)) { blesserGarde(bs, c, g, DEGATS); E(bs, { quoi: "bloque", place: c.place, i: g.i, x: g.x, y: g.y }); return lacherHarpon(bs, b, false); }
        return planterHarpon(bs, b, c);
      }
      if (t >= h.fin) { h.etat = "lance"; h.parcouru = b.r; h.x = b.x + cos(h.ang) * b.r; h.y = b.y + sin(h.ang) * b.r; E(bs, { quoi: "harponLance", place: b.place, ang: h.ang }); }
      return;
    }
    if (h.etat === "sert") return;   // niveau 3 : il attend l'ennemi que la tentacule ramène
    if (h.etat === "lance") {
      const pasH = R.vitesse * PAS * b.dt; h.x += cos(h.ang) * pasH; h.y += sin(h.ang) * pasH; h.parcouru += pasH;
      for (const w of cibles(bs, b)) {
        if (w.gardes) for (const g of w.gardes) if (leve(w, g) && d2(g.x, g.y, h.x, h.y) < (g.r + REGLES.roi.large) * (g.r + REGLES.roi.large)) { blesserGarde(bs, w, g, DEGATS); E(bs, { quoi: "bloque", place: w.place, i: g.i, x: h.x, y: h.y }); return lacherHarpon(bs, b, false); }   // arrêté par un bouclier du Roi
        const lim = w.r + R.rayon * T(b);
        if (d2(w.x, w.y, h.x, h.y) < lim * lim) return planterHarpon(bs, b, w);
      }
      if (h.parcouru > (porteeHarpon(b) + 40) * T(b) || h.x < 4 || h.x > TAILLE - 4 || h.y < 4 || h.y > TAILLE - 4) lacherHarpon(bs, b, false);
      return;
    }
    if (h.etat === "tient") {
      const w = bs[h.cible]; if (!vivant(w) || bloque) return lacherHarpon(bs, b, true);
      let u, an, d;
      if (b.jetEau) {   // niveau 2 : il arme son geste, puis fouette
        const Q = R.quart, ec = (t - h.debut) * PAS, arme = doux((ec - Q.tenir) / Q.elan); u = borne((ec - Q.tenir - Q.elan) / Q.coup, 0, 1);
        const coup = u * u * (1.5 - 0.5 * u); an = h.a0 + h.sens * (Q.angle * coup - Q.recul * arme); d = h.d0 + (h.D - h.d0) * arme; h.fait = coup;
      } else {
        u = Math.min(1, (t - h.debut) / h.duree); const q = Math.min(1, u * 2.4); an = h.a0 + h.sens * h.tour * u * (0.25 + 0.75 * u); d = h.d0 + (h.D - h.d0) * q * q * (3 - 2 * q); h.fait = u;
      }
       w.lieFin = w.t + 3; w.kx = w.ky = 0;
      w.x = borne(b.x + cos(an) * d, w.r, TAILLE - w.r); w.y = borne(b.y + sin(an) * d, w.r, TAILLE - w.r); 
      // Coincé près d'un mur : Poséidon s'écarte pour garder sa proie à bout de chaîne.
      const ex = b.x - w.x, ey = b.y - w.y, e = Math.sqrt(ex * ex + ey * ey), manque = Math.min(7 * b.dt, b.r + w.r + 40 * T(b) - e);
      if (manque > 0) { const [ux, uy] = e > 1 ? [ex / e, ey / e] : unite(MILIEU - w.x + 1, MILIEU - w.y); b.x = borne(b.x + ux * manque, b.r, TAILLE - b.r); b.y = borne(b.y + uy * manque, b.r, TAILLE - b.r); }
      h.ang = atan2(w.y - b.y, w.x - b.x); h.x = w.x - cos(h.ang) * w.r; h.y = w.y - sin(h.ang) * w.r;
      if (u >= 1) {
        w.jete = { dx: cos(h.dir), dy: sin(h.dir), de: b.place, fin: w.t + S(1.2) };
        E(bs, { quoi: "harponJet", place: b.place, cible: w.place, x: w.x, y: w.y, ang: h.dir }); lacherHarpon(bs, b, false);
        if (b.jetEau) { b.jetEau.combo = w.place; b.jetEau.comboFin = t + S(REGLES.jetEau.combo); }   // le canon à eau peut finir le travail
      }
      return;
    }
    if (t >= h.fin) h.etat = "pret";   // retour en main
  }
  function volerJete(bs, w) {   // lâché : file tout droit jusqu'au mur
    const j = w.jete, R = REGLES.harpon, v = R.jet * PAS * w.dt; w.lieFin = w.t + 3; w.kx = w.ky = 0; w.x += j.dx * v; w.y += j.dy * v;
    let mur = null;
    if (w.x <= w.r) mur = { x: 0, y: w.y, cote: 0, n: 0 }; else if (w.x >= TAILLE - w.r) mur = { x: TAILLE, y: w.y, cote: 1, n: Math.PI };
    if (w.y <= w.r && (!mur || j.dy < -0.5)) mur = { x: w.x, y: 0, cote: 2, n: DEMI_PI }; else if (w.y >= TAILLE - w.r && (!mur || j.dy > 0.5)) mur = { x: w.x, y: TAILLE, cote: 3, n: -DEMI_PI };
    const face = mur && cos(mur.n) * j.dx + sin(mur.n) * j.dy < -0.5;   // le mur visé, pas celui qu'il longe
    w.x = borne(w.x, w.r, TAILLE - w.r); w.y = borne(w.y, w.r, TAILLE - w.r);
    if (!face && w.t < j.fin) return;
    const de = bs[j.de], m = Math.sqrt(w.vx * w.vx + w.vy * w.vy) || w.vitesse, an = (mur ? mur.n : atan2(-j.dy, -j.dx)) + (bs.alea() - 0.5) * 1.8;
    w.jete = null; w.tenuPar = null; w.lieFin = w.t + S(R.sonne); w.vx = cos(an) * m; w.vy = sin(an) * m;
    if (!mur) return;
    E(bs, { quoi: "harponMur", place: w.place, de: j.de, x: mur.x, y: mur.y, ang: mur.n });
    blesser(bs, w, P(de, R.mur), { de, type: "zone", carte: "poseidon" });
    if (vivant(w)) toucheMur(bs, w, mur);
  }
  // --- Poséidon niveaux 2 et 3 : le canon à eau. attend (recharge) → pret → vise → tire
  const prisAilleurs = (b, w) => w.lieFin > w.t && w.arrose !== b.place;   // au bout d'un harpon, dans un enchaînement, ou sous le jet d'un autre
  function proieJet(bs, b) {   // le plus proche à portée ; plus loin seulement pour celui que le harpon vient de jeter
    const R = REGLES.jetEau, j = b.jetEau, h = b.harpon, k = T(b); let c = null, min = Infinity;
    for (const w of cibles(bs, b)) {
      const d = Math.sqrt(d2(w.x, w.y, b.x, b.y)) - b.r, suite = j.combo === w.place && j.comboFin > b.t;
      if (d > (suite ? R.longueur : R.portee) * k || (!suite && prisAilleurs(b, w)) || w.tenuPar === b.place && !w.jete || (h.cible === w.place && h.etat !== "retour")) continue;
      const note = suite ? -1 : d; if (note < min) { min = note; c = w; }
    }
    return c;
  }
  function finirJet(bs, b, tire) {
    const R = REGLES.jetEau, j = b.jetEau, w = j.cible != null ? bs[j.cible] : null;
    if (w && w.arrose === b.place) { w.arrose = null; if (!w.jete && w.tenuPar == null && w.lieFin <= w.t + 3) w.lieFin = w.t; }
    if (tire) E(bs, { quoi: "jetFin", place: b.place });
    j.etat = tire ? "attend" : "pret"; j.cible = null; j.touche = j.mur = false; j.fin = b.t + (tire ? S(R.attente) * (a(b, "recharge") ? V(b, "recharge", "facteur") : 1) : 0);
  }
  function majJet(bs, b) {
    const R = REGLES.jetEau, j = b.jetEau, t = b.t, bloque = ancre(b), k = T(b);
    if (j.etat === "attend") { if (t < j.fin) return; j.etat = "pret"; }
    if (j.etat === "pret") {
      const c = bloque ? null : proieJet(bs, b); if (!c) return;
      j.etat = "vise"; j.cible = c.place; j.ang = R.repos; j.debut = t; j.fin = t + S(R.vise);
    }
    const w = bs[j.cible], dx = w.x - b.x, dy = w.y - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1, ecart = angleNorm(atan2(dy, dx) - j.ang), pasA = (j.etat === "vise" ? R.tourne : R.suit) * PAS * b.dt;
    if (!vivant(w) || bloque) return finirJet(bs, b, j.etat === "tire");
    j.ang = angleNorm(j.ang + borne(ecart, -pasA, pasA));
    if (j.etat === "vise") {
      if (d - b.r > R.longueur * k || t > j.fin + S(1.2) || (w.tenuPar === b.place && !w.jete)) return finirJet(bs, b, false);
      if (t < j.fin || Math.abs(ecart) > 0.12 || w.jete || prisAilleurs(b, w)) return;
      j.etat = "tire"; j.debut = t; j.fin = t + S(R.duree); j.tick = 0; j.mur = false; E(bs, { quoi: "jetTire", place: b.place, cible: w.place, ang: j.ang });
    }
    if (t >= j.fin) return finirJet(bs, b, true);
    const ux = cos(j.ang), uy = sin(j.ang), devant = dx * ux + dy * uy, cote = Math.abs(dx * uy - dy * ux);
    j.touche = devant > 0 && d - b.r <= R.longueur * k && cote < w.r + R.largeur * k && !w.jete && !prisAilleurs(b, w);
    j.long = j.touche ? Math.max(b.r, d - w.r) : b.r + R.longueur * k;
    if (!j.touche) { j.mur = false; return; }
    const lourd = a(w, "stabilisateur"), v = R.pousse * (lourd ? 0.5 : 1) * (0.35 + 0.65 * Math.min(1, (t - j.debut) / S(0.35))) * PAS * w.dt;   // Stabilisateur : poussé deux fois moins, jamais bloqué
    const x = w.x + ux * v, y = w.y + uy * v, mur = x < w.r || x > TAILLE - w.r || y < w.r || y > TAILLE - w.r;
    if (!mur) { w.x = x; w.y = y; } else { w.x = borne(w.x, w.r, TAILLE - w.r); w.y = borne(w.y, w.r, TAILLE - w.r); }
    if (!lourd) { w.arrose = b.place; w.lieFin = w.t + 3; w.kx = w.ky = 0; }
    if (mur && !j.mur) { E(bs, { quoi: "jetMur", place: b.place, cible: w.place, x: w.x, y: w.y }); if (!j.tick) j.tick = t + S(0.15); }
    j.mur = mur;
    if (mur && t >= j.tick) { j.tick = t + S(R.murTous); blesser(bs, w, P(b, R.murDegats), { de: b, type: "zone", carte: "poseidon" }); }
  }
  // --- Poséidon niveau 3 : la tentacule qui crache le poison. attend → elan (elle arme son geste) → vol (les gouttes en l'air) → flaque
  function majEncre(bs, b) {
    const R = REGLES.encre, e = b.encre, t = b.t;
    if (e.etat === "attend") {
      if (t < e.fin || ancre(b)) return;
      const c = proche(bs, b); if (!c || d2(c.x, c.y, b.x, b.y) > R.portee * R.portee * T(b) * T(b)) return;
      e.etat = "elan"; e.debut = t; e.fin = t + S(R.elan); e.cible = c.place; e.x = c.x; e.y = c.y; E(bs, { quoi: "encreElan", place: b.place }); return;
    }
    if (e.etat === "elan") {
      if (ancre(b)) { e.etat = "attend"; e.fin = t + S(1); return; }
      const w = bs[e.cible], k = w.lieFin > w.t ? 0 : R.vol * 0.7, r = R.rayon * T(b) * 0.8;   // vise un peu devant lui
      if (vivant(w)) { e.x = borne(w.x + w.vx * k, r, TAILLE - r); e.y = borne(w.y + w.vy * k, r, TAILLE - r); }
      if (t >= e.fin) { e.etat = "vol"; e.debut = t; e.fin = t + S(R.vol); E(bs, { quoi: "encreLance", place: b.place, x: e.x, y: e.y }); }
      return;
    }
    if (t < e.fin) return;
    e.etat = "attend"; e.fin = t + S(R.attente) * (a(b, "recharge") ? V(b, "recharge", "facteur") : 1);
    bs.flaques.push({ x: e.x, y: e.y, place: b.place, r: R.rayon * T(b), reste: S(R.duree), vie: S(R.duree), id: ++bs.idObj });
    const miennes = bs.flaques.filter((q) => q.place === b.place); if (miennes.length > R.max) bs.flaques.splice(bs.flaques.indexOf(miennes[0]), 1);
    E(bs, { quoi: "encreFlaque", place: b.place, x: e.x, y: e.y });
  }
  // --- Pendule du chaos. Chaque articulation a une position (depuis le centre de la bille) et une vitesse ; les longueurs des bras sont fixes ;
  // un moteur par bras, qui change d'avis au hasard. Les bras s'entraînent l'un l'autre : un rien au départ donne un tout autre mouvement.
  function nouveauPendule(bs, b, bras, k) {
    let [ux, uy] = unite(bs.alea() - 0.5, bs.alea() - 0.5); if (k > 0) { ux = -b.pendules0[0]; uy = -b.pendules0[1]; } b.pendules0 = [ux, uy];   // le 2ᵉ part à l'opposé du 1ᵉʳ
    const g = 1 + (T(b) - 1) * 0.35, L = bras.map((v) => v * g), p = { L, x: [], y: [], vx: [], vy: [], w: [], fin: [], ax: b.vx, ay: b.vy }; let d = 0;   // Démesure : la masse grandit, les bras un peu
    for (const l of L) { d += l; p.x.push(ux * d); p.y.push(uy * d); p.vx.push(0); p.vy.push(0); p.w.push(0); p.fin.push(0); }
    return p;
  }
  function majPendule(bs, b, p, numero) {
    const R = REGLES.chaos, h = b.dt / S(1), n = p.L.length, der = n - 1, rm = R.masse * T(b), cote = bs.cote || TAILLE; if (!(h > 0)) return;
    const dx0 = (b.vx - p.ax) * 0.35, dy0 = (b.vy - p.ay) * 0.35; p.ax = b.vx; p.ay = b.vy;   // la bille rebondit : les bras partent dans l'autre sens
    for (let i = 0; i < n; i++) {
      if (b.t >= p.fin[i]) { const m = R.moteurs[i]; p.w[i] = (m[0] + bs.alea() * (m[1] - m[0])) * (bs.alea() < 0.5 ? -1 : 1); p.fin[i] = b.t + S(R.tenue[0] + bs.alea() * (R.tenue[1] - R.tenue[0])); }
      p.vx[i] -= dx0; p.vy[i] -= dy0;
    }
    for (let i = 0; i < n; i++) {   // chaque moteur pousse son bras vers sa vitesse, et repousse le bras d'avant
      const px = i ? p.x[i - 1] : 0, py = i ? p.y[i - 1] : 0, pvx = i ? p.vx[i - 1] : 0, pvy = i ? p.vy[i - 1] : 0, ux = (p.x[i] - px) / p.L[i], uy = (p.y[i] - py) / p.L[i];
      const f = (p.w[i] * p.L[i] - ((p.vy[i] - pvy) * ux - (p.vx[i] - pvx) * uy)) * (i ? 4 : 5) * h;
      p.vx[i] -= uy * f; p.vy[i] += ux * f; if (i) { p.vx[i - 1] += uy * f * 0.5; p.vy[i - 1] -= ux * f * 0.5; }
    }
    const X = [], Y = []; for (let i = 0; i < n; i++) { X.push(p.x[i] + p.vx[i] * h); Y.push(p.y[i] + p.vy[i] * h); }
    for (let k = 0; k < 14; k++) {   // les longueurs, les murs, et la bille qu'on ne traverse pas
      for (let i = der; i >= 0; i--) {
        const q = i === der ? rm : 12; X[i] = borne(X[i], q - b.x, cote - q - b.x); Y[i] = borne(Y[i], q - b.y, cote - q - b.y);
        if (i) { const min = b.r + (i === der ? rm + 3 : 16), d = Math.sqrt(X[i] * X[i] + Y[i] * Y[i]) || 1; if (d < min) { X[i] *= min / d; Y[i] *= min / d; } }
      }
      for (let i = der; i > 0; i--) { const dx = X[i] - X[i - 1], dy = Y[i] - Y[i - 1], d = Math.sqrt(dx * dx + dy * dy) || 1, e = (d - p.L[i]) / d, m = i === der ? 0.65 : 0.5; X[i - 1] += dx * e * m; Y[i - 1] += dy * e * m; X[i] -= dx * e * (1 - m); Y[i] -= dy * e * (1 - m); }
      const d = Math.sqrt(X[0] * X[0] + Y[0] * Y[0]) || 1; X[0] *= p.L[0] / d; Y[0] *= p.L[0] / d;
    }
    for (let i = 0; i < n; i++) {
      p.vx[i] = (X[i] - p.x[i]) / h; p.vy[i] = (Y[i] - p.y[i]) / h; p.x[i] = X[i]; p.y[i] = Y[i];
      const v = Math.sqrt(p.vx[i] * p.vx[i] + p.vy[i] * p.vy[i]), max = R.max; if (v > max) { p.vx[i] *= max / v; p.vy[i] *= max / v; }
    }
    const mx = b.x + X[der], my = b.y + Y[der];
    for (const w of bs) {
      if (!vivant(w) || !ennemis(b, w)) continue;
      const lim = w.r + rm; if (d2(mx, my, w.x, w.y) >= lim * lim || !pret(bs, `chaos:${b.place}:${w.place}`, S(V(b, "chaos", "tous")) * b.lent)) continue;
      const [ux, uy] = unite(w.x - mx, w.y - my), rvx = p.vx[der] + b.vx - w.vx, rvy = p.vy[der] + b.vy - w.vy, v = Math.sqrt(rvx * rvx + rvy * rvy), q = borne((v - R.vite[0]) / (R.vite[1] - R.vite[0]), 0, 1), choc = Math.max(0, rvx * ux + rvy * uy);
      const degats = P(b, V(b, "chaos", "degats")[0] + (V(b, "chaos", "degats")[1] - V(b, "chaos", "degats")[0]) * q);
      E(bs, { quoi: "chaosCoup", place: b.place, cible: w.place, x: mx + ux * rm, y: my + uy * rm, force: q }); b.nbDecl++;
      pousser(w, ux * R.pousse * (0.4 + 0.6 * q), uy * R.pousse * (0.4 + 0.6 * q)); blesser(bs, w, degats, { de: b, type: "choc", carte: "chaos" });
      p.vx[der] -= ux * choc * 1.6; p.vy[der] -= uy * choc * 1.6;   // la masse rebondit
    }
  }
  // --- Épée volante. Elle ne coupe un ennemi qu'une fois par passage : il faut qu'elle le quitte pour le couper à nouveau.
  const tailleEpee = (b) => 1 + (T(b) - 1) * 0.5;   // Démesure
  function vitesseTour(b) {
    return 1 / b.lent;
  }
  function majEpee(bs, b) {
    const R = REGLES.epee, k = nv(b, "epee") - 1, g = tailleEpee(b), h = b.dt / S(1); if (!(h > 0)) return;
    b.epeeA = angleNorm(b.epeeA + V(b, "epee", "tour") * vitesseTour(b) * h);
    const r0 = b.r + R.ecart, r1 = r0 + (R.garde + R.lame[k]) * g;
    for (let i = 0; i < R.nombre[k]; i++) {
      const s = i ? -1 : 1, ux = cos(b.epeeA) * s, uy = sin(b.epeeA) * s;
      for (const w of bs) {
        const cle = i * 100 + w.place; if (!vivant(w) || !ennemis(b, w)) { b.epeeDans[cle] = false; continue; }
        const dx = w.x - b.x, dy = w.y - b.y, l = borne(dx * ux + dy * uy, r0, r1), px = dx - ux * l, py = dy - uy * l, lim = w.r + R.large[k] * g * 0.75;
        if (px * px + py * py >= lim * lim) { b.epeeDans[cle] = false; continue; }
        if (b.epeeDans[cle]) continue; b.epeeDans[cle] = true;
        if (!pret(bs, `epee:${b.place}:${i}:${w.place}`, S(V(b, "epee", "tous")))) continue;
        const [vx, vy] = unite(dx * 0.7 / (Math.sqrt(dx * dx + dy * dy) || 1) - uy, dy * 0.7 / (Math.sqrt(dx * dx + dy * dy) || 1) + ux), degats = P(b, R.degats[k]), x = b.x + ux * l, y = b.y + uy * l;   // poussé dans le sens de la lame, et un peu vers l'extérieur
        E(bs, { quoi: "epeeCoup", place: b.place, cible: w.place, x, y, dx: -uy, dy: ux, force: 1 }); b.nbDecl++;
        pousser(w, vx * R.pousse, vy * R.pousse); blesser(bs, w, degats, { de: b, type: "choc", carte: "epee" });
      }
    }
  }
  // --- Batte. Un mur qui tourne : les ennemis et les tirs ne passent pas à travers, elle les cogne et les renvoie dans le sens du coup.
  const grosBatte = (R, k, f) => R.fin + (R.gros[k] - R.fin) * borne(f * 2.2 - 0.6, 0, 1);   // demi-épaisseur à la fraction f de la longueur : fin au manche, gros au bout
  function majBatte(bs, b) {
    const R = REGLES.batte, k = nv(b, "batte") - 1, g = tailleEpee(b), h = b.dt / S(1); if (!(h > 0)) return;
    b.batteA = angleNorm(b.batteA + V(b, "batte", "tour") * vitesseTour(b) * h); const r0 = b.r + R.ecart, L = R.long[k] * g;
    for (let i = 0; i < R.nombre[k]; i++) {
      const s = i ? -1 : 1, ux = cos(b.batteA) * s, uy = sin(b.batteA) * s;
      for (const w of bs) {
        if (!vivant(w) || !ennemis(b, w) || w.jete || w.tenuPar != null) continue;
        const dx = w.x - b.x, dy = w.y - b.y, l = borne(dx * ux + dy * uy, r0, r0 + L), px = dx - ux * l, py = dy - uy * l, d = Math.sqrt(px * px + py * py), lim = w.r + grosBatte(R, k, (l - r0) / L) * g;
        if (d >= lim) continue;
        const nx = d > 0.5 ? px / d : -uy, ny = d > 0.5 ? py / d : ux, sort = Math.min(lim - d, 6), fixe = ancre(w) || w.dt === 0;   // jamais plus de 6 par pas : une bille coincée contre un mur ne saute pas
        if (!fixe) {
          w.x = borne(w.x + nx * sort, w.r, TAILLE - w.r); w.y = borne(w.y + ny * sort, w.r, TAILLE - w.r);
          const vn = w.vx * nx + w.vy * ny, kn = w.kx * nx + w.ky * ny; if (vn < 0) { w.vx -= 2 * vn * nx; w.vy -= 2 * vn * ny; } if (kn < 0) { w.kx -= kn * nx; w.ky -= kn * ny; }   // elle rebondit dessus comme sur un mur
        }
        if (!pret(bs, `batte:${b.place}:${i}:${w.place}`, S(V(b, "batte", "tous")))) continue;
        const [vx, vy] = unite(nx * 0.8 - uy, ny * 0.8 + ux), degats = P(b, R.degats[k]), x = b.x + ux * l, y = b.y + uy * l;   // envoyée dans le sens du coup
        E(bs, { quoi: "batteCoup", place: b.place, cible: w.place, x: w.x - nx * w.r, y: w.y - ny * w.r, dx: vx, dy: vy, force: 1 }); b.nbDecl++;
        if (!fixe && tient(w) > 0) { const v = Math.sqrt(w.vx * w.vx + w.vy * w.vy) || 1, k = tient(w), [ax, ay] = k === 1 ? [vx, vy] : unite(vx * k + w.vx / v * (1 - k), vy * k + w.vy / v * (1 - k)); w.vx = ax * v; w.vy = ay * v; }
        pousser(w, vx * R.pousse[k], vy * R.pousse[k]);
        if (blesser(bs, w, degats, { de: b, type: "choc", carte: "batte" }) > 0 && k === 2 && vivant(w)) w.saigne = { fin: w.t + S(R.barbele.ticks) + 1, prochain: w.t + S(TOUS_DOT), dps: P(b, V2(b, "batte", R.barbele.degats)), pas: 1, de: b, carte: "batte" };   // niveau 3 : les barbelés font saigner
      }
    }
  }
  function renvoiBatte(bs, m, q) {   // un tir touche une batte de m : il repart dans l'autre sens, et devient le sien
    const R = REGLES.batte, k = nv(m, "batte") - 1, g = tailleEpee(m), r0 = m.r + R.ecart, L = R.long[k] * g, dx = q.x - m.x, dy = q.y - m.y;
    for (let i = 0; i < R.nombre[k]; i++) {
      const s = i ? -1 : 1, ux = cos(m.batteA) * s, uy = sin(m.batteA) * s, l = borne(dx * ux + dy * uy, r0, r0 + L), px = dx - ux * l, py = dy - uy * l, lim = q.r + grosBatte(R, k, (l - r0) / L) * g + 3; if (px * px + py * py >= lim * lim) continue;
      if (q.k === "missile" && q.place !== m.place && !q.devie) { q.devie = true; const c = bs.alea(); if (c < REGLES.missile.passe) return false; }   // un missile sur deux passe entre deux coups de batte
      else if (q.devie && q.k === "missile") return false;
      const v = Math.sqrt(q.vx * q.vx + q.vy * q.vy), [ix, iy] = unite(q.vx, q.vy), [vx, vy] = unite(-uy - ix * 0.8, ux - iy * 0.8);
      q.vx = vx * v * R.renvoi; q.vy = vy * v * R.renvoi; q.place = m.place; q.rebonds = 0; q.reste = Math.max(q.reste, S(1.5)); E(bs, { quoi: "batteRenvoi", place: m.place, x: q.x, y: q.y, dx: vx, dy: vy }); return true;
    }
    return false;
  }
  // --- Prisonnier. La forme d'une chaîne (les trois premiers maillons, avec la pince, restent droits dans l'axe de la bille) : p = x, y de chaque articulation, a = direction de chaque maillon (tampons réutilisés). Le dessin lit la même chose.
  const CHAINE = { p: new Float64Array(2 * 24), a: new Float64Array(24), echelle: 1 };
  function chaine(b, i) {
    const R = REGLES.prisonnier, n = V(b, "prisonnier", "maillons"), g = CHAINE.echelle = b.vitrine ? b.r / RAYON : tailleEpee(b), A = b.chaineA + i * TOUR / V(b, "prisonnier", "nombre"), t = b.t * PAS;
    let x = b.x + cos(A) * (b.r - 1), y = b.y + sin(A) * (b.r - 1); CHAINE.p[0] = x; CHAINE.p[1] = y;
    for (let j = 0; j < n; j++) {
      const u = Math.max(0, j - 2) / (n - 3), d = A - R.courbe * u + R.onde * u * sin(t * 5.2 - u * 6.3 + i * 2.1); CHAINE.a[j] = d;
      x += cos(d) * R.long * g; y += sin(d) * R.long * g; CHAINE.p[2 * j + 2] = x; CHAINE.p[2 * j + 3] = y;
    }
    return CHAINE;
  }
  function majPrisonnier(bs, b) {
    const R = REGLES.prisonnier, h = b.dt / S(1), n = V(b, "prisonnier", "maillons"); if (!(h > 0)) return;
    b.chaineA = angleNorm(b.chaineA + R.tour * vitesseTour(b) * h);
    for (let i = 0; i < V(b, "prisonnier", "nombre"); i++) {
      const c = chaine(b, i), g = c.echelle;
      for (const w of bs) {
        if (!vivant(w) || !ennemis(b, w)) continue;
        let x = 0, y = 0, touche = false;
        for (let j = n; j > 0 && !touche; j--) if (d2(w.x, w.y, c.p[2 * j], c.p[2 * j + 1]) < (w.r + R.epais * g) ** 2) { touche = true; x = c.p[2 * j]; y = c.p[2 * j + 1]; }
        if (!touche || !pret(bs, `prisonnier:${b.place}:${w.place}`, S(V(b, "prisonnier", "tous")) * b.lent)) continue;
        const [ux, uy] = unite(w.x - b.x, w.y - b.y), [vx, vy] = unite(ux * 0.8 - uy, uy * 0.8 + ux), degats = P(b, V(b, "prisonnier", "degats")), [nx, ny] = unite(w.x - x, w.y - y);
        E(bs, { quoi: "chaineCoup", place: b.place, cible: w.place, x: w.x - nx * w.r, y: w.y - ny * w.r, dx: vx, dy: vy, force: 1 }); b.nbDecl++;
        pousser(w, vx * R.pousse, vy * R.pousse); blesser(bs, w, degats, { de: b, type: "choc", carte: "prisonnier" });
      }
    }
  }
  // La cellule (niveau 2). Vide, on y entre librement. Le premier ennemi qui entre est enfermé : il rebondit sur les chaînes, et chaque rebond lui fait mal.
  // Dès lors c'est un mur pour toutes les autres billes, le Prisonnier compris, jusqu'à ce qu'elle éclate.
  function rayonCellule(b, c) {
    const R = REGLES.prisonnier.cellule, k = 1 - borne((b.t - c.debut) / (c.ferme - c.debut), 0, 1), o = c.pris < 0 ? 1 : 1 - borne((b.t - c.pris) / S(R.serre), 0, 1);
    return c.r * (1 + (R.ouvert - 1) * o * o + (R.depart - R.ouvert) * k * k);
  }
  // Niveau 3 : la bille enfermée est enchaînée. Plus de pouvoir ni de passifs, même après la cellule, jusqu'à ce qu'elle ramasse la clé (ou que le cadenas casse tout seul) : il ne lui reste que sa bille et ses PV.
  // On range son équipement et ce qu'elle était en train de faire ; tout ce qu'elle tenait est lâché.
  const RANGE = ["harpon", "harpons", "jetEau", "encre", "prise", "pendules", "bulle", "souffles"];
  function couper(bs, w) {   // tout ce que fait son pouvoir s'arrête net
    const t = w.t;
    if (w.combo) { w.combo.w.lieFin = w.combo.w.t; w.combo = null; w.lieFin = t; }
    if (w.prise) lacherPrise(bs, w, true); if (w.jetEau) finirJet(bs, w, w.jetEau.etat === "tire"); if (w.harpon && w.harpon.etat !== "pret") lacherHarpon(bs, w, true);
    if (w.vidangeFin > t) w.gonfle = 0;
    w.portails = 0; w.sortie = null; w.main = null; w.mains = 0; rentrer(w);
    w.attireFin = w.chargeFin = w.boostFin = w.invincibleFin = w.esquiveFin = w.vidangeFin = -1;
    for (const k of ["blastFin", "champFin", "tornadeFin", "telePrepa", "chronoFin"]) if (w[k] != null) w[k] = -1;
    if (w.faisceaux) w.faisceaux = []; if (w.departs) w.departs = []; if (w.minuit) w.minuit = null;
    if (w.yeux) for (const y of w.yeux) y.cible = null;
    if (w.cellules) for (const c of w.cellules) c.fin = Math.min(c.fin, t);
    for (const q of bs.cadrans) if (q.place === w.place) q.pris = [];
    bs.retards = bs.retards.filter((r) => r.b !== w);
  }
  function enchainer(bs, w, par) {
    if (w.enchaine) { w.enchaine.cle = null; w.enchaine.debut = w.t; return; } const t = w.t;   // déjà enchaînée et reprise : une nouvelle clé viendra après
    couper(bs, w);
    const e = { niv: w.niv, pouvoir: w.pouvoir, par: par.place, debut: t, etat: {} }; for (const k of RANGE) if (w[k] != null) { e.etat[k] = w[k]; w[k] = null; }
    w.enchaine = e; w.niv = {}; w.pouvoir = null; E(bs, { quoi: "enchaine", place: w.place, par: par.place, x: w.x, y: w.y });
  }
  function majCle(bs, w) {   // la cellule a éclaté : une clé apparaît, assez loin ; seule la bille enchaînée peut la prendre, en passant dessus
    const R = REGLES.prisonnier.cle, e = w.enchaine; if (!vivant(w) || !vivant(bs[e.par])) return dechainer(bs, w, "fin");
    if (!e.cle) {
      let x = 0, y = 0, q = 0; do { x = R.bord + bs.alea() * (TAILLE - 2 * R.bord); y = R.bord + bs.alea() * (TAILLE - 2 * R.bord); } while (++q < 16 && d2(x, y, w.x, w.y) < R.loin * R.loin);
      e.cle = { x, y, debut: w.t, fin: w.t + S(R.delai) }; E(bs, { quoi: "cle", place: w.place, par: e.par, x, y });
    }
    if (d2(w.x, w.y, e.cle.x, e.cle.y) < (w.r + R.rayon) ** 2) dechainer(bs, w, "cle"); else if (w.t >= e.cle.fin) dechainer(bs, w, "casse");
  }
  function dechainer(bs, w, par) { const e = w.enchaine; w.enchaine = null; w.niv = e.niv; w.pouvoir = e.pouvoir; Object.assign(w, e.etat); E(bs, { quoi: "dechaine", place: w.place, par: e.par, x: w.x, y: w.y, comment: par }); }
  const enferme = (bs, w) => bs.some((b) => vivant(b) && b.cellules?.some((c) => c.cible === w.place && b.t < c.fin));
  function majCellules(bs, b) {
    const R = REGLES.prisonnier.cellule;
    for (const c of b.cellules) {
      if (b.t >= c.fin || b.t < c.ferme) continue;
      if (c.cible == null) {   // ouverte : qui entre ?
        let mieux = c.r * R.entre;
        for (const w of bs) if (vivant(w) && ennemis(b, w) && !w.jete) { const d = Math.sqrt(d2(w.x, w.y, c.x, c.y)); if (d < mieux && !enferme(bs, w)) { mieux = d; c.cible = w.place; } }
        if (c.cible == null) continue;
        c.pris = b.t; c.fin = b.t + S(R.serre + V2(b, "prisonnier", R.duree) * long(b)); c.jeu = mieux; E(bs, { quoi: "cellulePrise", place: b.place, cible: c.cible, x: c.x, y: c.y, rayon: c.r }); if (nv(b, "prisonnier") === 3) enchainer(bs, bs[c.cible], b);
      }
      const w = bs[c.cible], dx = w.x - c.x, dy = w.y - c.y, d = Math.sqrt(dx * dx + dy * dy), k = borne((b.t - c.pris) / S(R.serre), 0, 1), bord = Math.max(0, c.r - w.r), max = bord + Math.max(0, c.jeu - bord) * (1 - k);
      if (!vivant(w) || w.jete || d > c.r + w.r * 0.5) { c.fin = b.t; continue; }   // morte, emportée ou téléportée : la cellule casse
      if (d > max && d > 0) {
        const nx = dx / d, ny = dy / d, v = w.vx * nx + w.vy * ny, e = w.kx * nx + w.ky * ny, fixe = ancre(w); w.x = c.x + nx * max; w.y = c.y + ny * max;
        if (e > 0) { w.kx -= 1.3 * e * nx; w.ky -= 1.3 * e * ny; }
        if (v > 0 && !fixe && w.dt > 0) { w.vx -= 2 * v * nx; w.vy -= 2 * v * ny; }
        if (v + e > 0 && k === 1 && !fixe && pret(bs, `cellule:${b.place}:${w.place}`, S(R.tous))) {
          c.choc = b.t; c.nx = nx; c.ny = ny; E(bs, { quoi: "celluleCoup", place: b.place, cible: w.place, x: w.x + nx * w.r, y: w.y + ny * w.r, dx: -nx, dy: -ny });
          blesser(bs, w, P(b, V2(b, "prisonnier", R.degats)), { de: b, type: "zone", carte: "prisonnier" });
        }
      }
      for (const o of bs) murCellule(bs, b, c, o, w);
    }
    for (const c of b.cellules) if (b.t >= c.fin && !c.brisee) { c.brisee = true; E(bs, { quoi: "celluleBrise", place: b.place, x: c.x, y: c.y, rayon: c.r }); }
    if (b.cellules.length && b.t >= b.cellules[0].fin + S(R.brise)) b.cellules.shift();
  }
  function murCellule(bs, b, c, o, w) {   // cellule fermée : les billes dehors rebondissent dessus ; celles qui étaient à cheval sont repoussées dehors, sans à-coup
    if (o === w || !vivant(o) || o.jete || ancre(o) || !(o.dt > 0)) return;
    const R = REGLES.prisonnier.cellule, dx = o.x - c.x, dy = o.y - c.y, d = Math.sqrt(dx * dx + dy * dy), D = c.r + R.mur + o.r; if (d >= D || enferme(bs, o)) return;
    let [nx, ny] = d > 1 ? [dx / d, dy / d] : unite(o.vx, o.vy); const v = o.vx * nx + o.vy * ny, e = o.kx * nx + o.ky * ny, pas = Math.min(D - d, R.sortie * PAS);
    if (v < 0) { o.vx -= 2 * v * nx; o.vy -= 2 * v * ny; if (D - d < 12 && pret(bs, `celluleMur:${b.place}:${o.place}`, S(0.15))) E(bs, { quoi: "celluleMur", place: b.place, x: o.x - nx * o.r, y: o.y - ny * o.r, dx: nx, dy: ny }); }
    if (e < 0) { o.kx -= 1.3 * e * nx; o.ky -= 1.3 * e * ny; }
    const X = c.x + nx * D, Y = c.y + ny * D;
    if (X < o.r || X > TAILLE - o.r || Y < o.r || Y > TAILLE - o.r) {   // coincée entre la cellule et un mur : elle glisse le long, vers le milieu de la carte
      const s = (MILIEU - c.x) * -ny + (MILIEU - c.y) * nx >= 0 ? 1 : -1; o.x += -ny * s * pas; o.y += nx * s * pas;
    }
    o.x = borne(o.x + nx * pas, o.r, TAILLE - o.r); o.y = borne(o.y + ny * pas, o.r, TAILLE - o.r);
  }
  // --- Chronomancien. Un cadran : tourne (un tour d'aiguille, les ennemis dedans sont ralentis) → remonte (niveaux 2 et 3 : les échappés sont ramenés dedans)
  // → DONG → fini (il s'efface) ou reste (niveau 3 : il attend les autres). Au troisième, c'est Minuit : le temps s'arrête et tous sonnent ensemble.
  function suivreCadran(bs, q, b) {   // le chemin de chaque ennemi passé dans le cadran, depuis le point où il était le plus au centre
    for (const w of bs) {
      if (!vivant(w) || !ennemis(b, w)) continue;
      const d = Math.sqrt(d2(w.x, w.y, q.x, q.y)), dedans = d < q.r; let c = q.suivi[w.place];
      if (dedans && (!c || !c.dedans || d < c.min)) c = q.suivi[w.place] = { min: d, dedans: true, n: bs.n, tr: [] };
      if (!c) continue;
      c.dedans = dedans; if (dedans) c.n = bs.n;
      if (bs.n % 6 === 0 || !c.tr.length) { c.tr.push([w.x, w.y]); if (c.tr.length > 90) c.tr.splice(1, 1); }
    }
  }
  const libre = (w) => vivant(w) && !(w.lieFin > w.t) && !w.jete && nv(w, "stabilisateur") < 3;   // le Stabilisateur niveau 3 ne remonte jamais le temps
  function ramener(bs, w, tr) {   // tr : son chemin, ou null s'il est déjà dedans (il est seulement retenu)
    if (tr) E(bs, { quoi: "rembobine", place: w.place, x: w.x, y: w.y, tr: tr.slice() });
    return { place: w.place, tr: tr && [...tr, [w.x, w.y]] };
  }
  function tenirPris(bs, pris, u, dernier) {
    for (const c of pris) {
      const w = bs[c.place]; if (!vivant(w) || w.jete) continue;
      w.lieFin = dernier ? w.t : w.t + 3; w.kx = w.ky = 0; if (!c.tr) continue;
      const p = (1 - u * u * (3 - 2 * u)) * (c.tr.length - 1), i = Math.min(c.tr.length - 2, Math.floor(p)), f = p - i;
      if (i < 0) continue;
      w.x = borne(c.tr[i][0] + (c.tr[i + 1][0] - c.tr[i][0]) * f, w.r, TAILLE - w.r); w.y = borne(c.tr[i][1] + (c.tr[i + 1][1] - c.tr[i][1]) * f, w.r, TAILLE - w.r);
    }
  }
  function sonner(bs, b, q, degats) {
    let n = 0; const R = REGLES.chrono;
    for (const w of bs) if (vivant(w) && ennemis(b, w) && d2(w.x, w.y, q.x, q.y) < q.r * q.r) {
      n++; const [ux, uy] = unite(w.x - q.x, w.y - q.y); pousser(w, ux * R.pousse, uy * R.pousse); blesser(bs, w, P(b, degats), { de: b, type: "zone", carte: "chrono" });
    }
    E(bs, { quoi: "dong", place: b.place, x: q.x, y: q.y, rayon: q.r, touches: n, minuit: !!b.minuit });
  }
  function majCadrans(bs) {
    if (!bs.cadrans.length) return;
    const R = REGLES.chrono;
    for (const q of bs.cadrans.slice()) {
      const b = bs[q.place], dt = facteurTemps(bs, q.place, q.x, q.y, null), niv = nv(b, "chrono"); if (!vivant(b) || b.enchaine) continue;   // enchaîné : ses cadrans s'arrêtent
      q.vie += dt; if (b.minuit || !(dt > 0)) continue;
      if (q.etat === "fini") { q.t += dt; continue; }
      if (q.etat !== "remonte") suivreCadran(bs, q, b);
      if (q.depuis) {
        let pris = false; for (const w of bs) if (vivant(w) && ennemis(b, w)) { if (d2(w.x, w.y, q.x, q.y) < q.r * q.r) { q.depuis[w.place] ??= bs.n; pris = true; } else delete q.depuis[w.place]; }
        if (pris && !q.vite && q.etat === "tourne" && d2(b.x, b.y, q.x, q.y) < q.r * q.r) { q.vite = Math.max(1, (S(V(b, "chrono", "tour")) - q.t) / S(R.vite)); E(bs, { quoi: "cadranVite", place: b.place, x: q.x, y: q.y, rayon: q.r }); }   // lui et un ennemi dedans : l'aiguille file, et DONG
      }
      if (q.etat === "reste") continue;
      q.t += dt * (q.vite || 1);
      if (q.etat === "tourne") {
        if (q.t < S(V(b, "chrono", "tour"))) continue;
        if (R.max && niv === 3 && bs.cadrans.filter((o) => o.place === b.place && o.etat === "reste").length >= R.max - 1) { minuit(bs, b, q); continue; }
        q.t = 0;
        if (niv === 3 && !q.vite) for (const w of bs) { const c = q.suivi[w.place]; if (c && libre(w)) q.pris.push(ramener(bs, w, c.dedans ? null : c.tr)); }
        q.etat = "remonte"; if (q.pris.some((c) => c.tr)) continue;
      } else if (q.t < S(R.remonte)) { tenirPris(bs, q.pris, q.t / S(R.remonte), false); continue; }
      tenirPris(bs, q.pris, 1, true); q.pris = []; q.t = 0; q.etat = R.max && niv === 3 ? "reste" : "fini"; q.sonne = q.vie; sonner(bs, b, q, V(b, "chrono", "degats")); if (niv >= 2 && d2(b.x, b.y, q.x, q.y) < q.r * q.r) soigner(bs, b, V(b, "chrono", "soin"));
    }
    bs.cadrans = bs.cadrans.filter((q) => q.etat !== "fini" || q.t < S(R.disparait));
  }
  function minuit(bs, b, q) {
    q.etat = "reste"; q.t = 0; b.chronoFin = b.t + S(REGLES.chrono.minuit.fin); b.minuit = { debut: b.t, pris: null, sonne: false };
    E(bs, { quoi: "minuit", place: b.place, x: b.x, y: b.y });
  }
  function majMinuit(bs, b) {
    const R = REGLES.chrono.minuit, m = b.minuit, t = b.t - m.debut, miens = bs.cadrans.filter((q) => q.place === b.place && q.etat === "reste");
    if (!m.pris) {
      if (t < S(R.remonte)) return;
      m.pris = [];
      for (const w of bs) {   // chacun revient dans le dernier cadran où il est passé
        if (!ennemis(b, w) || !libre(w)) continue;
        let c = null; for (const q of miens) { const o = q.suivi[w.place]; if (o && (!c || o.n > c.n)) c = o; }
        if (c) m.pris.push(ramener(bs, w, miens.some((q) => d2(w.x, w.y, q.x, q.y) < q.r * q.r) ? null : c.tr));
      }
    }
    if (!m.sonne) {
      const u = Math.min(1, (t - S(R.remonte)) / S(R.dong - R.remonte - 0.1)); tenirPris(bs, m.pris, u, false);
      if (t < S(R.dong)) return;
      m.sonne = true; for (const q of miens) { q.etat = "fini"; q.t = 0; q.sonne = q.vie; if (vivant(b)) sonner(bs, b, q, V(b, "chrono", "degats")); }
      return;
    }
    if (t >= S(R.fin)) { tenirPris(bs, m.pris, 1, true); b.minuit = null; b.chronoFin = -1; }
  }
  function flaques(bs) {
    if (!bs.flaques.length) return;
    for (const q of bs.flaques) q.reste -= facteurTemps(bs, q.place, q.x, q.y, null);
    bs.flaques = bs.flaques.filter((q) => q.reste > 0);
    const R = REGLES.encre;
    for (const q of bs.flaques) { const b = bs[q.place]; for (const w of bs) {
      if (!vivant(w) || !ennemis(b, w) || d2(w.x, w.y, q.x, q.y) > (q.r + w.r * 0.45) * (q.r + w.r * 0.45)) continue;
      w.ralentiPas = Math.min(w.ralentiPas ?? 1, R.ralenti); empoisonner(bs, w, b, P(b, R.dps), S(R.poison), "poseidon");
    } }
  }
  // --- Poséidon niveau 3 : la tentacule qui attrape. attend → lance (elle s'allonge) → enroule → ramene, puis plante l'ennemi sur le harpon
  function lacherPrise(bs, b, rate) {
    const p = b.prise, w = p.cible != null ? bs[p.cible] : null, h = b.harpon;
    if (w && w.tenuPar === b.place && !w.jete && h.etat !== "tient") { w.tenuPar = null; w.lieFin = w.t; }
    if (rate) { E(bs, { quoi: "priseRate", place: b.place }); if (h.etat === "sert") lacherHarpon(bs, b, false); }
    p.etat = "attend"; p.cible = null; p.fin = b.t + S(REGLES.prise.attente) * (a(b, "recharge") ? V(b, "recharge", "facteur") : 1);
  }
  function majPrise(bs, b) {
    const R = REGLES.prise, p = b.prise, h = b.harpon, t = b.t, k = T(b);
    if (p.etat === "attend") {
      if (t < p.fin || ancre(b) || h.etat !== "pret") return;
      let c = null, min = Infinity;
      for (const w of cibles(bs, b)) {   // trop loin pour le harpon, à portée de la tentacule, et libre
        const d = Math.sqrt(d2(w.x, w.y, b.x, b.y)) - b.r;
        if (d <= REGLES.court.portee * k || d > R.portee * k || d >= min || w.lieFin > w.t || w.jete || a(w, "stabilisateur") || (b.jetEau.cible === w.place)) continue;
        min = d; c = w;
      }
      if (!c) return;
      p.etat = "lance"; p.cible = c.place; p.debut = t; p.fin = t + S(R.lance); h.etat = "sert"; h.cible = c.place; h.ang = atan2(c.y - b.y, c.x - b.x); E(bs, { quoi: "prise", place: b.place, cible: c.place }); return;
    }
    const w = bs[p.cible], dx = w.x - b.x, dy = w.y - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    if (!vivant(w) || ancre(b) || h.etat !== "sert") return lacherPrise(bs, b, true);
    h.ang = atan2(dy, dx); h.x = b.x; h.y = b.y;
    if (p.etat === "lance") {
      if (t < p.fin) return;
      if (d - b.r > (R.portee + 50) * k || w.lieFin > w.t || w.jete) return lacherPrise(bs, b, true);
      p.etat = "enroule"; p.debut = t; p.fin = t + S(R.enroule); w.tenuPar = b.place; E(bs, { quoi: "priseTient", place: b.place, cible: w.place, x: w.x, y: w.y });
    }
    w.lieFin = w.t + 3; w.kx = w.ky = 0;
    if (p.etat === "enroule") {
      if (t < p.fin) return;
      p.etat = "ramene"; p.debut = t; p.fin = t + S(R.ramene); p.a0 = h.ang; p.a1 = p.a0 + borne(angleNorm(R.vers - p.a0), -R.detour, R.detour); p.d0 = d;
    }
    const u = doux((t - p.debut) / S(R.ramene)), D = Math.max(REGLES.court.distance * k, b.r + w.r + 50), an = p.a0 + (p.a1 - p.a0) * u, r = p.d0 + (D - p.d0) * u;
    w.x = borne(b.x + cos(an) * r, w.r, TAILLE - w.r); w.y = borne(b.y + sin(an) * r, w.r, TAILLE - w.r); h.ang = atan2(w.y - b.y, w.x - b.x);
    if (t < p.fin) return;
    w.lieFin = w.t; w.tenuPar = null; h.x = w.x - cos(h.ang) * w.r; h.y = w.y - sin(h.ang) * w.r; planterHarpon(bs, b, w); lacherPrise(bs, b, false);
  }
  // La glisse : il essaie sept vitesses dans sa tête et garde celle qui le fait passer entre les tirs, éviter les billes, ou les percuter quand il est devant aux PV.
  const repli = (x, r) => { const m = TAILLE - 2 * r; let y = (x - r) % (2 * m); if (y < 0) y += 2 * m; return r + (y > m ? 2 * m - y : y); };   // une position future, rebonds sur les murs compris
  function majGlisse(bs, b) {
    const R = REGLES.poseidon.glisse, niv = nv(b, "poseidon") - 1, bas = R.min[niv], haut = R.max[niv];
    if (b.t >= b.glisseA) {
      b.glisseA = b.t + S(R.tous); const l = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, ux = b.vx / l, uy = b.vy / l, base = b.vitesse, n = 15; let mieux = Infinity, but = 1;
      for (let o = 0; o < 7; o++) {
        const f = bas + (haut - bas) * o / 6; let cout = (f < 1 ? (1 - f) * 3.4 : (f - 1) * 0.2) + Math.abs(f - b.glisseBut) * 0.3;   // à danger égal, il préfère foncer que freiner, et ne change pas d'avis
        for (const q of bs.projs) {
          if (q.reste <= 0 || !ennemis(bs[q.place], b)) continue; const m = (b.r + q.r + R.marge) ** 2;
          for (let k = 1; k <= n; k++) { const t = R.horizon * k / n; if (d2(repli(b.x + ux * base * f * t, b.r), repli(b.y + uy * base * f * t, b.r), q.x + q.vx * t, q.y + q.vy * t) < m) { cout += 10 * (1.2 - k / n); break; } }
        }
        for (const w of bs) {
          if (!vivant(w) || !ennemis(b, w) || w.jete || w.tenuPar === b.place) continue; const fixe = ancre(w) || w.dt === 0 ? 0 : w.dt, veut = b.pv >= w.pv + R.avance && w.pouvoir !== "samourai" && w.pouvoir !== "taureau", m = (b.r + w.r + (veut ? 0 : R.marge)) ** 2;
          for (let k = 1; k <= n; k++) { const t = R.horizon * k / n; if (d2(repli(b.x + ux * base * f * t, b.r), repli(b.y + uy * base * f * t, b.r), repli(w.x + w.vx * fixe * t, w.r), repli(w.y + w.vy * fixe * t, w.r)) < m) { cout += (veut ? -5 : 6) * (1.2 - k / n); break; } }
        }
        if (cout < mieux - 1e-9) { mieux = cout; but = f; }
      }
      if (Math.abs(but - b.glisse) > 0.4 && Math.abs(but - 1) > 0.2 && pret(bs, `glisse:${b.place}`, S(0.7))) E(bs, { quoi: "glisse", place: b.place, vite: but > 1 });
      b.glisseBut = but;
    }
    b.glisse += borne(b.glisseBut - b.glisse, -R.souple * PAS * b.dt, R.souple * PAS * b.dt);
  }
  function majPoseidon(bs, b) {
    majGlisse(bs, b);
    if (b.jetEau) majJet(bs, b);
    if (b.encre) { majEncre(bs, b); majPrise(bs, b); }
    majHarpon(bs, b);
  }

  // ------------------------------------------------------------------ Objets posés : pics, nuages, bombes, tourelles, fils
  function objets(bs) {
    flaques(bs); majCadrans(bs);
    for (const q of bs.pics) for (const b of bs) {
      if (!vivant(b) || !ennemis(bs[q.place], b)) continue;
      if (d2(b.x, b.y, q.x, q.y) < (b.r + q.r) * (b.r + q.r)) empoisonner(bs, b, bs[q.place], P(bs[q.place], V(bs[q.place], "pics", "poison")), S(V(bs[q.place], "pics", "duree")), "pics");
    }
    for (const f of bs.feux) f.reste -= facteurTemps(bs, f.place, f.x, f.y, null);
    for (const f of bs.feux) f.longueur = f.duree - f.reste < S(0.25) && bs.n - f.n < S(0.25) ? f.base * (0.4 + 0.6 * (bs.n - f.n) / S(0.25)) : f.base + (f.but - f.base) * Math.min(1, (bs.n - f.n) / S(2.5));   // niveau 2 : le feu s'étale le long du mur
    if (bs.feux.length) bs.feux = bs.feux.filter((f) => f.reste > 0);
    for (const f of bs.glaces) f.reste -= facteurTemps(bs, f.place, f.x, f.y, null);
    if (bs.glaces.length) bs.glaces = bs.glaces.filter((f) => f.reste > 0); picsGlace(bs);
    // Balle puante : le poison se cumule tant qu'on reste dans la traînée
    for (const q of bs.nuages) q.reste -= facteurTemps(bs, q.place, q.x, q.y, null);
    if (bs.nuages.length) bs.nuages = bs.nuages.filter((q) => q.reste > 0);
    for (const b of bs) {
      if (!vivant(b) || (!bs.nuages.length && !Object.keys(b.puantes).length)) continue;
      const dedans = {};
      for (const q of bs.nuages) if (!dedans[q.place] && ennemis(bs[q.place], b) && d2(b.x, b.y, q.x, q.y) < (q.r + b.r * 0.6) * (q.r + b.r * 0.6)) dedans[q.place] = true;
      for (const pl in dedans) {
        const src = bs[pl], e = b.puantes[pl] ||= { piles: 0, prochain: b.t + S(TOUS_DOT), du: 0 };
        e.piles = Math.min(REGLES.puante.max, e.piles + V(src, "puante", "cumul") * PAS * b.dt);
      }
      for (const pl in b.puantes) {
        const e = b.puantes[pl], src = bs[pl];
        if (!dedans[pl]) e.piles -= REGLES.puante.baisse * PAS * b.dt / (a(b, "sang_froid") ? V(b, "sang_froid", "facteur") : 1);
        if (e.piles <= 0) { delete b.puantes[pl]; goutte(bs, b, e, 0, true, src, "puante"); continue; }
        goutte(bs, b, e, P(src, V(src, "puante", "dps") * e.piles), false, src, "puante"); if (!vivant(b)) break;
        if (nv(src, "puante") === 3 && e.piles >= 1 && b.t >= (e.trainee || 0)) {   // poison contagieux : l'empoisonné laisse sa petite traînée
          e.trainee = b.t + S(0.2);
          bs.nuages.push({ x: b.x, y: b.y, place: src.place, reste: S(1.2), vie: S(1.2), r: REGLES.puante.nuage * 0.6 * T(src), petit: true, id: ++bs.idObj });
          if (bs.nuages.length > 160) bs.nuages.splice(bs.nuages.findIndex((q) => q.petit), 1);
        }
      }
    }
    // Bombes : explosent au bout de leur mèche
    for (const q of bs.bombes) {
      q.reste -= facteurTemps(bs, q.place, q.x, q.y, null);
      if (q.reste <= 0) { const b = bs[q.place]; E(bs, { quoi: "bombeBoom", place: q.place, x: q.x, y: q.y, rayon: q.rayon }); explosion(bs, b, q.x, q.y, q.rayon, q.degats, "bombe", 0, false); }
    }
    if (bs.bombes.length) bs.bombes = bs.bombes.filter((q) => q.reste > 0);
    // Tourelles : tirent sur l'adversaire le plus proche
    if (bs.tourelles.length) bs.tourelles = bs.tourelles.filter((q) => vivant(bs[q.place]));
    for (const q of bs.tourelles) {
      const b = bs[q.place], dt = facteurTemps(bs, q.place, q.x, q.y, null); if (b.enchaine) continue;   // enchaîné : ses tourelles se taisent
      q.horloge = (q.horloge ?? q.prochain - S(0.6)) + dt;
      if (q.horloge < q.prochain) continue;
      const rafale = V(b, "tourelle", "rafale");
      q.salve = (q.salve || 0) + 1;
      q.prochain = q.horloge + (q.salve < rafale ? S(0.12) : S(V(b, "tourelle", "tir")) * b.lent);
      if (q.salve >= rafale) q.salve = 0;
      const c = proche(bs, b, q.x, q.y);
      if (!c) continue;
      const [dx, dy] = unite(c.x - q.x, c.y - q.y), T2 = T(b);
      tirer(bs, b, "balle", q.x + dx * 22 * T2, q.y + dy * 22 * T2, dx * V(b, "tourelle", "vitesse"), dy * V(b, "tourelle", "vitesse"), REGLES.tourelle.rayon * T2, P(b, V(b, "tourelle", "degats")), S(REGLES.tourelle.vie), "tourelle");
      E(bs, { quoi: "tourelleTir", place: q.place, id: q.id, x: q.x + dx * 22, y: q.y + dy * 22, dx, dy });
    }
    // Fils de toile : chaque fil traversé fait 1 dégât (petite attente par fil et par bille)
    for (const b of bs) if (vivant(b) && b.pouvoir === "toile") {
      const ep = REGLES.toile.epais * T(b);
      const segs = [];
      for (const f of bs.fils) if (f.place === b.place) { const s = segmentFil(bs, f); if (s) segs.push([f, s]); }
      for (const w of bs) {
        if (!vivant(w) || !ennemis(b, w)) continue;
        const lim = (w.r + ep) * (w.r + ep), centre = b.r + REGLES.toile.centre;
        if (d2(w.x, w.y, b.x, b.y) < centre * centre) continue;   // tout près de Spiderman, les fils se rejoignent : pas de dégâts
        for (const [f, s] of segs) if (distSegment(w.x, w.y, s[0], s[1], s[2], s[3]) < lim && pret(bs, `toile:${f.id}:${w.place}`, S(V(b, "toile", "attente")) * b.lent)) {
          E(bs, { quoi: "toile", place: b.place, cible: w.place, x: w.x, y: w.y });
          const degats = P(b, V(b, "toile", "degats")); blesser(bs, w, w.portails > 0 ? degats * REGLES.portail.file.toile : degats, { de: b, type: "zone", carte: "toile" }); if (!vivant(w)) break;
        }
      }
    }
  }

  // ------------------------------------------------------------------ Effets dans la durée : poison, brûlure, parasites, saignement, régénération, bulle
  // Les petits dégâts continus s'accumulent dans q.du, et tombent en un seul chiffre toutes les TOUS_DOT secondes, ou quand l'effet s'arrête.
  function goutte(bs, b, q, dps, fini, de, carte) {
    q.du = (q.du || 0) + (vivant(b) ? dps * PAS * b.dt : 0);
    if (!fini && b.t < q.prochain) return 0;
    q.prochain = b.t + S(TOUS_DOT); const m = q.du; q.du = 0;
    return m > 0.05 ? blesser(bs, b, m, { de: de && vivant(de) ? de : null, type: "dot", carte }) : 0;
  }
  function durees(bs, b) {
    const t = b.t;
    if (b.poison) { const q = b.poison, fini = q.fin <= t; if (fini) b.poison = null; goutte(bs, b, q, q.dps, fini, q.de, q.carte); }
    if (b.brulure) { const q = b.brulure, fini = q.fin <= t; if (fini) b.brulure = null; goutte(bs, b, q, q.de ? P(q.de, V(q.de, "feu", "dps")) : V2(b, "feu", REGLES.feu.dps), fini, q.de, "feu"); }
    if (b.parasites.length) {   // tous les parasites d'une même bille mordent ensemble : un seul chiffre
      for (const q of b.parasites) { const m = b.morsures[q.de] ||= { prochain: t + S(TOUS_DOT), du: 0 }; m.du += q.dps * PAS * b.dt; }
      b.parasites = b.parasites.filter((q) => q.fin > t);
    }
    for (const pl in b.morsures) { const reste = b.parasites.some((q) => q.de === +pl), m = b.morsures[pl]; if (!reste) delete b.morsures[pl]; goutte(bs, b, m, 0, !reste, bs[pl], "parasite"); }
    if (b.saigne) {
      const q = b.saigne, fini = q.fin <= t; if (fini) b.saigne = null;
      const de = q.de, m = goutte(bs, b, q, q.dps, fini, de, q.carte);
      if (m > 0 && q.carte === "samourai" && vivant(de)) soigner(bs, de, m * V(de, "samourai", "soin"), b);   // le Samouraï se soigne du saignement
    }
    b.ralentis = b.ralentis.filter((x) => x.fin > t);
    if (b.differe && t >= b.differe.quand) { const q = b.differe; b.differe = null; blesser(bs, b, q.m, { de: q.de && vivant(q.de) ? q.de : null, type: "dot", carte: q.carte, brut: true }); if (!vivant(b)) return; }
    if (b.formeFin > 0 && t >= b.formeFin) { b.formeFin = -1; b.r0 /= REGLES.forme_finale.taille; b.r /= REGLES.forme_finale.taille; E(bs, { quoi: "formeFin", place: b.place, x: b.x, y: b.y }); }
    if (a(b, "neige") && b.neiges < REGLES.neige.fois && t >= S(REGLES.neige.tous) * (b.neiges + 1)) { const k = RAYON * REGLES.neige.taille; b.neiges++; b.r0 += k; b.r += k; const g = V(b, "neige", "pv"); b.pvmax += g; b.pv += g; }
    if (a(b, "regen")) soigner(bs, b, V(b, "regen", "pvs") * PAS * b.dt * (nv(b, "regen") === 3 && t - b.dernierCoup > S(REGLES.regen.calme) ? REGLES.regen.calmeMult : 1));
    if (b.bulle && !b.bulle.la && t >= b.bulle.prochain) { b.bulle.la = true; E(bs, { quoi: "bulleForme", place: b.place }); }
  }

  // ------------------------------------------------------------------ Chocs entre billes (et clones), toujours dans le même ordre
  // detail : rempli avec [carte, dégâts ajoutés, …], pour les stats.
  function bonusChoc(bs, b, cible, detail) {
    let d = 0;
    if (a(b, "epines")) { const x = V(b, "epines", "bonus"); d += x; detail.push("epines", x); }
    if (b.chargeFin > b.t) { const x = P(b, V(b, "taureau", "bonus")); d += x; detail.push("taureau", x); }
    if (b.vidangeFin > b.t) { const x = P(b, V(b, "ballon", "bonus")); d += x; detail.push("ballon", x); }
    if (b.portails > 0) { const x = P(b, V(b, "portail", "bonus")) * b.portails; d += x; detail.push("portail", x); }
    if (!b.clone && !cible.clone) {
      if (a(b, "elan")) { const x = Math.min(V(b, "elan", "max"), V(b, "elan", "parSec") * (b.t - b.dernierChoc) * PAS); d += x; detail.push("elan", x); b.dernierChoc = b.t; }
    }
    if (a(b, "premier_sang") && !cible.clone) {
      const k = cible.place, dern = b.touches[k];
      if (dern == null || (nv(b, "premier_sang") === 3 && b.t - dern >= S(REGLES.premier_sang.frais))) { const x = V(b, "premier_sang", "bonus"); d += x; detail.push("premier_sang", x); E(bs, { quoi: "premierSang", place: b.place, cible: k }); }
      b.touches[k] = b.t;
    }
    if (!b.clone && !cible.clone && a(b, "trois_chocs") && ++b.nbChocs % REGLES.trois_chocs.tous === 0) { const x = (chocDe(b) * elan(b) + d) * (V(b, "trois_chocs", "mult") - 1); d += x; detail.push("trois_chocs", x); }
    return d;
  }
  function apresChoc(bs, b, w, nx, ny) {   // effets du choc de b sur w (nx, ny : de b vers w)
    if (!b.clone && !w.clone) {   // compteurs gardés pour toute la partie
      if (a(b, "acier") && vivant(b)) { const k = V(b, "acier", "pv"), n0 = total(b, "acier"); compter(b, "acier"); const g = Math.floor(k * (n0 + 1)) - Math.floor(k * n0); b.pvmax += g; b.pv += g; }
      if (a(b, "quete")) { compter(b, "quete"); if (total(b, "quete") === REGLES.quete.but) E(bs, { quoi: "quete", place: b.place, x: b.x, y: b.y }); }
    }
    if (!vivant(w) || w.clone) return;
    const prop = b.clone ? bs[b.proprio] : b;
    if (b.pouvoir === "parasite" || (b.clone && false)) {
      if (b.pret) { b.pret = false; b.charge = 0; declenche(bs, b); accrocherParasite(bs, b, w); echos(bs, b); }
    }
    if (nv(prop, "parasite") === 3) {   // contagion : une bille qui porte nos parasites en donne à ceux qu'elle touche
      // (géré dans chocs() : w porteur → b)
    }
    if (b.pouvoir === "eclair" && nv(b, "eclair") === 3 && pret(bs, `foudre:${b.place}`, S(V(b, "eclair", "foudreTous")) * b.lent)) { E(bs, { quoi: "foudre", place: b.place, cible: w.place, x: w.x, y: w.y }); blesser(bs, w, P(b, V(b, "eclair", "foudre")), { de: b, type: "laser", carte: "eclair" }); }
    if (!b.clone && a(b, "glu")) coller(bs, b, w, nx, ny);
    if (a(b, "lourde")) { pousser(w, nx * V(b, "lourde", "pousse"), ny * V(b, "lourde", "pousse")); if (nv(b, "lourde") === 3) w.ecrase = { fin: w.t + S(0.5), de: prop, degats: REGLES.lourde.mur, carte: "lourde" }; }
    if (!b.clone && a(b, "retrecisseur")) w.faible = Math.max(w.faible, Math.min(V(b, "retrecisseur", "max"), w.faible + V(b, "retrecisseur", "pas")));
    if (!b.clone && a(b, "coup_de_jus") && b.pouvoir && !permanent(b)) { if (b.pouvoir === "ballon") b.gonfle = Math.min(1, b.gonfle + 0.05 * V(b, "coup_de_jus", "avance")); else if (!b.pret) b.charge = Math.min(1, b.charge + S(V(b, "coup_de_jus", "avance")) / periode(b)); }
    if (nv(b, "epines") === 3) saigner(bs, w, prop, V(b, "epines", "dps"), REGLES.epines.saigne, "epines");
  }
  function chocs(bs) {
    const corps = bs.clones.length ? [...bs, ...bs.clones] : bs, n = bs.n;
    for (let i = 0; i < corps.length; i++) for (let k = i + 1; k < corps.length; k++) {
      const u = corps[i], w = corps[k];
      if (!vivant(u) || !vivant(w)) continue;
      if (u.colle?.a === w.place && !w.clone || w.colle?.a === u.place && !u.clone) continue;   // collés par la Glu : ils bougent ensemble
      if (u.tenuPar === w.place || w.tenuPar === u.place) continue;   // au bout du harpon : pas de choc avec Poséidon
      const ru = u.anneaux && (u.anneaux[0].pv > 0 || u.anneaux[1].pv > 0) ? u.r * REGLES.ange.anneauRayon : u.r;
      const rw = w.anneaux && (w.anneaux[0].pv > 0 || w.anneaux[1].pv > 0) ? w.r * REGLES.ange.anneauRayon : w.r;
      const dx = w.x - u.x, dy = w.y - u.y, dd = dx * dx + dy * dy, somme = ru + rw;
      if (dd >= somme * somme || dd === 0) continue;
      const d = Math.sqrt(dd), nx = dx / d, ny = dy / d, recouvre = somme - d;
      // Une bille gelée, paralysée, collée ou figée dans le temps ne bouge pas : l'autre rebondit dessus comme sur un mur.
      const fu = ancre(u) || u.dt === 0, fw = ancre(w) || w.dt === 0;
      if (fu && !fw) { w.x += nx * recouvre; w.y += ny * recouvre; } else if (fw && !fu) { u.x -= nx * recouvre; u.y -= ny * recouvre; }
      else { u.x -= nx * recouvre / 2; u.y -= ny * recouvre / 2; w.x += nx * recouvre / 2; w.y += ny * recouvre / 2; }
      const vu = fu ? 0 : u.vx * nx + u.vy * ny, vw = fw ? 0 : w.vx * nx + w.vy * ny;
      if (vu - vw <= 0) continue;
      if (fu && fw) continue;
      if (fw) { u.vx -= 2 * vu * nx; u.vy -= 2 * vu * ny; }
      else if (fu) { w.vx -= 2 * vw * nx; w.vy -= 2 * vw * ny; }
      else { u.vx += (vw - vu) * nx; u.vy += (vw - vu) * ny; w.vx += (vu - vw) * nx; w.vy += (vu - vw) * ny; }
      if (!fu) normaliser(bs, u); if (!fw) normaliser(bs, w);
      if (!ennemis(u, w)) continue;   // alliés (le Chronomancien et ses clones) : ils rebondissent, sans dégâts
      const cle = u.id * 1000 + w.id;
      if (n - (bs.cd["choc" + cle] ?? -1e9) < ATTENTE_CHOC) continue;
      bs.cd["choc" + cle] = n;
      const base = (b) => (b.pouvoir === "roulette" && b.pret && !b.clone ? P(b, b.roul.vaut) : chocDe(b) * elan(b));   // Roulette : exactement le numéro
      const duW = [], duU = [];
      let versW = base(u) + bonusChoc(bs, u, w, duW), versU = base(w) + bonusChoc(bs, w, u, duU);
      if (u.pouvoir === "roulette" && u.pret && !u.clone) duW.push("roulette", base(u)); if (w.pouvoir === "roulette" && w.pret && !w.clone) duU.push("roulette", base(w));
      for (const q of [u, w]) if (q.pouvoir === "roulette" && q.pret && !q.clone) { E(bs, { quoi: "rouletteChoc", place: q.place, v: q.roul.vaut, x: u.x + nx * u.r, y: u.y + ny * u.r }); declenche(bs, q); tirerRoulette(bs, q); }
      for (const q of [u, w]) if (q.portails > 0) { E(bs, { quoi: "portailChoc", place: q.place, n: q.portails, x: u.x + nx * u.r, y: u.y + ny * u.r }); q.portails = 0; }   // Portail : la vitesse gagnée part dans le choc
      if (u.chargeFin > u.t) { u.chargeFin = u.t; E(bs, { quoi: "chargeChoc", place: u.place }); }
      if (w.chargeFin > w.t) { w.chargeFin = w.t; E(bs, { quoi: "chargeChoc", place: w.place }); }
      E(bs, { quoi: "choc", x: u.x + nx * u.r, y: u.y + ny * u.r, nx, ny, p1: u.place, p2: w.place, force: Math.max(versW, versU) });
      if (!u.clone) bs.stats[u.place].chocs++; if (!w.clone) bs.stats[w.place].chocs++;
      const pu = u.clone ? bs[u.proprio] : u, pw = w.clone ? bs[w.proprio] : w;
      if (versW > 0) blesser(bs, w, versW, { de: pu, type: "choc", carte: "choc", bonus: duW });
      if (versU > 0) blesser(bs, u, versU, { de: pw, type: "choc", carte: "choc", bonus: duU });
      // Parasite niveau 3 : contagion
      for (const [porteur, autre] of [[u, w], [w, u]]) if (!autre.clone && porteur.parasites?.length) {
        for (const q of porteur.parasites) { const src = bs[q.de]; if (src && vivant(src) && nv(src, "parasite") === 3 && src !== autre && ennemis(src, autre) && pret(bs, `contagion:${q.de}:${autre.place}`, S(1.5))) { accrocherParasite(bs, src, autre); break; } }
      }
      apresChoc(bs, u, w, nx, ny); apresChoc(bs, w, u, -nx, -ny);
    }
  }

  // ------------------------------------------------------------------ Un pas de simulation
  function pas(bs) {
    bs.ev = []; if (TAILLE !== (bs.taille || 640)) poserArene(bs.taille || 640);
    if (bs.arret > 0) { bs.arret--; return bs.ev; }   // temps d'arrêt : rien ne bouge
    bs.n++;
    if (bs.subite && bs.n >= S(SUBITE.debut) && (bs.n - S(SUBITE.debut)) % S(SUBITE.tous) === 0) { bs.crans++; E(bs, { quoi: "subite", cran: bs.crans, place: -1 }); }
    const corps = bs.clones.length ? [...bs, ...bs.clones] : bs;
    for (const b of corps) { if (!vivant(b)) continue; b.dt = facteurTemps(bs, b.proprio, b.x, b.y, b); b.t += b.dt; }
    if (bs.retards.length) {
      const prets = bs.retards.filter((r) => r.b.t >= r.quand && vivant(r.b));
      bs.retards = bs.retards.filter((r) => !(r.b.t >= r.quand) && vivant(r.b));
      for (const r of prets) r.f();
    }
    for (const b of bs) if (vivant(b) && b.dt > 0) majPouvoir(bs, b);
    for (const b of corps) deplacer(bs, b);
    for (const b of bs) if (b.cellules?.length && vivant(b)) majCellules(bs, b);
    for (const b of bs) if (b.enchaine && !enferme(bs, b)) majCle(bs, b);
    for (const b of bs) if (vivant(b) && b.dt > 0) rechargerPouvoir(bs, b);
    projectiles(bs);
    objets(bs);
    for (const b of bs) if (vivant(b) && b.dt > 0) durees(bs, b);
    chocs(bs);
    for (const b of bs) if (b.renait) renaitre(bs, b);
    departager(bs);
    return bs.ev;
  }
  const compte = (bs) => bs.map((b) => Object.fromEntries(COMPTES.filter((c) => b.compte[c] > 0).map((c) => [c, b.compte[c]])));   // à renvoyer au serveur : ce que chacun a gagné pendant ce combat
  const termine = (bs) => { let n = 0; for (const b of bs) if (vivant(b)) n++; return n <= 1; };
  // Classement d'une manche : la position de chaque place (0 = 1ᵉʳ). Éliminées au même instant = même position.
  const finDe = (b) => (vivant(b) ? Infinity : b.mortN ?? -1);
  const mieux = (w, b) => finDe(w) > finDe(b) || (finDe(w) === finDe(b) && !vivant(w) && w.pvFin > b.pvFin);
  const classement = (bs) => bs.map((b) => bs.filter((w) => w !== b && mieux(w, b)).length);
  // Jamais d'égalité : si les dernières billes meurent au même instant, celle qui finit le plus haut gagne, même en négatif (−2 bat −5).
  // À PV finaux égaux : celle qui a fait le plus de dégâts dans le combat, puis le hasard de la graine.
  function departager(bs) {
    for (const b of bs) if (vivant(b)) return;
    const l = bs.filter((b) => b.mortN === bs.n); if (l.length < 2) return;
    const tirage = l.map(() => bs.alea()), i = l.map((_, k) => k).sort((p, q) => l[q].pvFin - l[p].pvFin || bs.stats[l[q].place].inflige - bs.stats[l[p].place].inflige || tirage[q] - tirage[p])[0], g = l[i];
    g.pv = 0.01; delete g.mortN;   // elle survit de justesse (affichée à 1 PV)
    bs.ev = bs.ev.filter((e) => !(e.quoi === "mort" && e.place === g.place));
    E(bs, { quoi: "justesse", place: g.place, x: g.x, y: g.y, fins: l.map((b) => ({ place: b.place, pv: b.pvFin, x: b.x, y: b.y })) });
  }

  // Jauge de recharge du pouvoir, de 0 à 1 (null = rien à afficher).
  function progres(b) {
    const id = b.pouvoir;
    if (id === "portail") return b.portails > 0 ? b.portails / V(b, "portail", "max") : 0;   // la jauge montre l'élan gagné
    if (!id || b.charge == null || id === "roulette") return null;   // la roulette montre elle-même où elle en est
    if (id === "oeil") {
      const y = b.yeux[0];
      if (y.cible != null) return 1;
      return y.coupe > b.t ? borne(1 - (y.coupe - b.t) / S(REGLES.oeil.recharge), 0, 1) : 1;
    }
    return borne(b.charge, 0, 1);
  }
  // Ailes de l'Ange : deux points de chaque côté de la bille, perpendiculaires à sa direction (décoratives).
  function ailes(b) {
    const [ux, uy] = unite(b.vx, b.vy), e = b.r * REGLES.ange.ecart, rec = b.r * REGLES.ange.recul;
    return [[b.x - uy * e - ux * rec, b.y + ux * e - uy * rec], [b.x + uy * e - ux * rec, b.y - ux * e - uy * rec]];
  }
  // Combat complet (pour les tests et l'équilibrage) : renvoie les PV finaux, la durée et les stats.
  function simuler(p, maxSec = 300) {
    const bs = creer(p);
    let n = 0;
    while (n < 240 * maxSec && !termine(bs)) { pas(bs); n++; }
    return { copies: bs.map((b) => b.copie || null), pv: bs.map((b) => Math.max(0, b.pv)), secondes: n * PAS, gagnant: bs.filter(vivant).length === 1 ? bs.find(vivant).place : -1, stats: bs.stats };
  }

  const SIM = { chocDe, degatsCarte, PLUSIEURS, PAS, get TAILLE() { return TAILLE; }, tailleArene, poserArene, RAYON, VITESSE, DEGATS, PV_DEPART, pvDepart, rythmeDe, ARRET, S, M, REGLES, POUVOIRS, SANS_TAILLE,
    CASES, ROUGES, combo, jugerMain, piocher, jumelle, creer, pas, termine, classement, vivant, a, nv, V, T, progres, ailes, angleBlast, rayonDe, rayonDepart, compte, long, SUBITE, segmentFil, simuler, facteurTemps, unite, changerNiveaux, majPendule, tailleEpee, chaine, rayonCellule };
  if (typeof window !== "undefined") (window.BVB = window.BVB || {}).sim = SIM;
  if (typeof module !== "undefined" && module.exports) module.exports = SIM;
})();
