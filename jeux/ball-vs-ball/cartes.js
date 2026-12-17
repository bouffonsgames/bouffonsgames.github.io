// Ball vs Ball : les 12 cartes de la draft (3 tours : un pouvoir, un passif, une amélioration).
// Le serveur ne connaît que les identifiants (bvb_cartes_type) ; les effets sont dans ball-vs-ball.js (simulation).
window.BVB = {
  TYPES: [
    { nom: "Pouvoir", choix: "ton pouvoir", couleur: "#ff7a45" },
    { nom: "Passif", choix: "ton passif", couleur: "#9b5cff" },
    { nom: "Amélioration", choix: "ton amélioration", couleur: "#3fa9ff" },
  ],
  CARTES: {
    pics: { type: 0, nom: "Pics de poison", emoji: "🌵", desc: "Toutes les 4 s, plante un pic sur le prochain mur que tu touches (4 pics max). Une boule adverse qui touche un pic est empoisonnée : 3 PV par seconde pendant 3 s." },
    eclair: { type: 0, nom: "Électricité", emoji: "⚡", desc: "Toutes les 4,5 s, un éclair frappe l'adversaire le plus proche (5 dégâts), puis rebondit sur un 2ᵉ adversaire (2 dégâts)." },
    canon: { type: 0, nom: "Canon", emoji: "💣", desc: "Un canon tourne autour de ta boule et vise l'adversaire le plus proche. Toutes les 3 s, il tire un boulet qui rebondit jusqu'à 2 fois sur les murs et fait 5 dégâts." },
    champ: { type: 0, nom: "Champ de force", emoji: "🔮", desc: "Un anneau de plasma entoure ta boule en permanence. Les adversaires peuvent le traverser, mais prennent 2 dégâts toutes les 0,3 s tant qu'ils sont dedans." },
    trou_noir: { type: 0, nom: "Trou noir", emoji: "🌀", desc: "Toutes les 7 s, pendant 2,5 s, attire toutes les autres boules vers toi. Pendant ce temps, tes chocs font +4 dégâts." },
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
