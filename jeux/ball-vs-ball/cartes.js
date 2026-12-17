// Ball vs Ball : les cartes de la draft (3 tours : un pouvoir, un passif, une amélioration).
// Les pouvoirs ont un rang (0 Argent, 1 Or, 2 Prismatique) : au tour des pouvoirs, tout le monde reçoit le même rang
// (Argent 50 %, Or 40 %, Prismatique 10 % ; un tour prismatique est complété par des Or tant qu'il y a moins de 3 prismatiques).
// Le serveur ne connaît que les identifiants (bvb_cartes_type) ; les effets sont dans ball-vs-ball.js (simulation).
window.BVB = {
  TYPES: [
    { nom: "Pouvoir", choix: "ton pouvoir", couleur: "#ff7a45" },
    { nom: "Passif", choix: "ton passif", couleur: "#9b5cff" },
    { nom: "Amélioration", choix: "ton amélioration", couleur: "#3fa9ff" },
  ],
  RANGS: [
    { nom: "Argent", emoji: "🥈", couleur: "#aeb8cc" },
    { nom: "Or", emoji: "🥇", couleur: "#ffbe2e" },
    { nom: "Prismatique", emoji: "💎", couleur: "#ff6ad5" },
  ],
  CARTES: {
    pics: { type: 0, rang: 0, nom: "Pics de poison", emoji: "🌵", desc: "Toutes les 3,5 s, plante un pic sur le prochain mur que tu touches (4 pics max). Une boule adverse qui touche un pic est empoisonnée 2,5 s : 4 PV par seconde et −25 % de vitesse." },
    eclair: { type: 0, rang: 1, nom: "Électricité", emoji: "⚡", desc: "Toutes les 5 s, un éclair frappe l'adversaire le plus proche (5 dégâts), puis rebondit sur un 2ᵉ adversaire (2 dégâts)." },
    canon: { type: 0, rang: 1, nom: "Canon", emoji: "💣", desc: "Un canon tourne autour de ta boule et vise l'adversaire le plus proche. Toutes les 3 s, il tire un boulet qui rebondit jusqu'à 2 fois sur les murs et fait 5 dégâts." },
    champ: { type: 0, rang: 1, nom: "Champ de force", emoji: "🔮", desc: "Un anneau de plasma entoure ta boule en permanence. Les adversaires peuvent le traverser, mais prennent 2 dégâts toutes les 0,3 s tant qu'ils sont dedans." },
    trou_noir: { type: 0, rang: 0, nom: "Trou noir", emoji: "🌀", desc: "Toutes les 7 s, pendant 2,5 s, attire toutes les autres boules vers toi. Pendant ce temps, tes chocs font +4 dégâts." },
    parasite: { type: 0, rang: 0, nom: "Parasite", emoji: "🪱", desc: "À chaque choc, tu accroches un parasite à l'adversaire, sans limite. Chaque parasite lui fait 1 dégât par seconde pendant 3 s." },
    missile: { type: 0, rang: 0, nom: "Tête chercheuse", emoji: "🎯", desc: "Toutes les 4,5 s, ton lance-missiles tire un missile qui poursuit l'adversaire le plus proche pendant 3 s. 5 dégâts." },
    taureau: { type: 0, rang: 0, nom: "Taureau", emoji: "🐂", desc: "Toutes les 4,5 s, tu vises la boule la plus proche et tu lui fonces dessus 2 fois plus vite. Le choc pendant la charge fait +6 dégâts." },
    feu: { type: 0, rang: 0, nom: "Maître du feu", emoji: "🔥", desc: "Le mur que tu touches prend feu 3 s. Une boule qui le touche prend 2 dégâts et brûle 3 s : 1 dégât toutes les 0,5 s, mais +25 % de vitesse." },
    bombe: { type: 0, rang: 0, nom: "Bombe", emoji: "🧨", desc: "Toutes les 2,5 s, tu lâches une bombe derrière toi. Elle explose au bout de 2 s : 12 dégâts aux boules proches (pas à toi)." },
    toile: { type: 0, rang: 1, nom: "Spiderman", emoji: "🕸️", desc: "Chaque fois que tu touches un mur, un fil de toile part de ce point jusqu'à ta boule et reste tout le combat. Un adversaire qui traverse tes fils prend 2 dégâts (au plus toutes les 1,8 s)." },
    tourelle: { type: 0, rang: 1, nom: "Tourelle", emoji: "🗼", desc: "Toutes les 6 s, tu poses une tourelle (2 max). Elle vise l'adversaire le plus proche et tire toutes les 1,7 s : 3 dégâts." },
    blast: { type: 0, rang: 1, nom: "Blast", emoji: "💥", desc: "Un canon laser tourne sans arrêt autour de ta boule. Toutes les 5 s, il tire un rayon de 2,5 s qui balaie l'arène, traverse tout, fait 5 dégâts et repousse." },
    ange: { type: 0, rang: 2, nom: "Ange", emoji: "👼", desc: "Ta boule vole avec des ailes en faisant sans arrêt des courbes et esquive bien les adversaires. Toutes les 5 s, elle s'arrête, concentre une boule d'énergie en visant le plus proche, puis tire un gros rayon doré fixe : 8 dégâts toutes les 0,4 s." },
    glace: { type: 0, rang: 1, nom: "Glace", emoji: "🧊", desc: "Ton choc gèle l'adversaire 1,5 s : il ne bouge plus et son pouvoir est en pause. Ta boule revient vers lui : si tu le cognes gelé, +6 dégâts et il dégèle. Une même boule peut être gelée toutes les 3 s." },
    epines: { type: 1, nom: "Épines", emoji: "🦔", desc: "Tes chocs font +3 dégâts à l'autre boule (8 au lieu de 5)." },
    vampire: { type: 1, nom: "Vampire", emoji: "🧛", desc: "À chaque choc, tu récupères 3 PV (sans dépasser ton maximum)." },
    carapace: { type: 1, nom: "Carapace", emoji: "🐢", desc: "Tu prends 2 dégâts de moins par choc et par attaque (minimum 1). Le poison passe quand même." },
    rage: { type: 1, nom: "Rage", emoji: "😡", desc: "Plus tu es bas, plus tu tapes fort : +1 dégât par tranche de 12 PV perdus, jusqu'à +5." },
    turbo: { type: 2, nom: "Turbo", emoji: "🚀", desc: "+30 % de vitesse." },
    geante: { type: 2, nom: "Géante", emoji: "🐘", desc: "Boule 25 % plus grosse (tu touches plus souvent), mais −25 % de vitesse." },
    rebond: { type: 2, nom: "Rebond explosif", emoji: "🏀", desc: "Chaque fois que tu touches un mur, ta vitesse double pendant 0,25 s." },
    mini: { type: 2, nom: "Mini", emoji: "🐭", desc: "Boule 25 % plus petite (plus dure à toucher) et +10 % de vitesse, mais −5 PV." },
  },
};
