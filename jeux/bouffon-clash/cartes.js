// Bouffon Clash : les cartes, reprises de Bouffons Masters (frostsuuuu/bouffons-masters, js/cards.js).
// Pour ajouter une carte : copiez une ligne, changez l'id (unique, sans accent), le nom, l'image, la rareté et les stats.
// Après un changement, le serveur doit être mis à jour : outils/bc_sync.py (ou demander à Claude de « synchroniser les cartes »).
//
// ---------- Combat ----------
// pv          : facultatif. Par défaut 2 × défense + 40.
// capacites   : facultatif. Rangées automatiquement : recharge la plus courte en haut, passifs à la fin.
//               Par défaut, les deux capacités de BC.CAPACITES_PAR_DEFAUT ci-dessous.
//   Une capacité = { nom, type, recharge, declencheur, effets: [ ... ], description }
//     type        : "active" (par défaut : le joueur la lance) | "passive" (marche toute seule)
//     recharge    : pour une active. 1 = utilisable à chaque tour, 2 = un tour sur deux…
//     declencheur : pour une passive. "toujours" | "degats_recus" (dégâts directs et poison)
//     description : facultatif, phrase affichée sur la carte
//   Un effet = { type, valeur, cible, tours }
//     type   : "degats" | "soin" | "poison" | "etourdir" | "handicap" | "bouclier" | "energie"   (ancien : "renfort")
//              bouclier : annule la prochaine attaque reçue, jusqu'au début du prochain tour du lanceur.
//              renvoi   : (passif degats_recus) ne prend que (100 − valeur) % des dégâts, valeur % renvoyés à l'attaquant.
//              pvmax    : (passif degats_recus) gagne « valeur » % des dégâts reçus en PV max.
//              energie  : donne « valeur » Bouff'Power à l'équipe. Chaque Bouff'Power = +10 % de dégâts (dégâts et poison).
//     coups  : facultatif, nombre de fois que l'effet est appliqué (ex. 6 coups au hasard : chaque coup tire une nouvelle cible).
//              handicap : la carte ne peut plus rien faire, ses PV passent à 21 (21 max).
//              Celui qui tue une carte handicapée (ou qui l'a empoisonnée) devient handicapé.
//     valeur : un nombre (ex. 30) ou un pourcentage de l'attaque de la carte (ex. "150%").
//              Pour « renfort », c'est le bonus de dégâts en % (ex. 50 = +50 % de dégâts).
//     cible  : "ennemi" (on choisit) | "ennemis2" (deux au choix) | "ennemis" (tous) | "aleatoire" (un ennemi au hasard)
//              "soi" | "allie" (on choisit) | "allies" (toutes nos cartes)
//              Par défaut : "ennemi" pour degats, poison, etourdir ; "soi" pour soin, bouclier, renfort.
//     tours  : durée pour poison (2 par défaut), etourdir (1) et renfort (1).
//   Exemple : { nom: "Coup de boule", recharge: 2, effets: [{ type: "degats", valeur: "150%" }, { type: "etourdir", tours: 1 }] }
window.BC = window.BC || {};

BC.CAPACITES_PAR_DEFAUT = [
  { nom: "Attaque", recharge: 1, effets: [{ type: "degats", valeur: "100%" }] },
  { nom: "Coup spécial", recharge: 3, effets: [{ type: "degats", valeur: "200%" }] },
];

BC.RARETES = [
  { id: "commune",    nom: "Commune",    couleur: "#3ee08f" },
  { id: "rare",       nom: "Rare",       couleur: "#3fa9ff" },
  { id: "epique",     nom: "Épique",     couleur: "#c05cff" },
  { id: "legendaire", nom: "Légendaire", couleur: "#ffa726" },
  { id: "secrete",    nom: "Secrète",    couleur: "#c9c9d6" },
];

BC.CARTES = [
  {"id": "killian-accart", "nom": "Accart", "image": "cartes/killian-accart.webp", "rarete": "commune", "attaque": 13, "defense": 17},
  {"id": "tayshan", "nom": "Tayshan", "image": "cartes/tayshan.webp", "rarete": "commune", "attaque": 20, "defense": 14},
  {"id": "esteban", "nom": "Esté", "image": "cartes/esteban.webp", "rarete": "commune", "attaque": 16, "defense": 14},
  {"id": "elouan-chauve", "nom": "Elouan Chauve", "image": "cartes/elouan-chauve.webp", "rarete": "rare", "attaque": 51, "defense": 44},
  {"id": "evan-calvitie", "nom": "Evan Calvitie", "image": "cartes/evan-calvitie.webp", "rarete": "epique", "attaque": 78, "defense": 72},
  {"id": "seif", "nom": "Seif", "image": "cartes/seif.webp", "rarete": "rare", "attaque": 52, "defense": 46},
  {"id": "ajmol", "nom": "Ajmol", "image": "cartes/ajmol.webp", "rarete": "rare", "attaque": 61, "defense": 54},
  {"id": "krimi-chatte", "nom": "Krimi Chatte", "image": "cartes/krimi-chatte.webp", "rarete": "legendaire", "attaque": 111, "defense": 104},
  {"id": "mikha-albinos", "nom": "Mikha Albinos", "image": "cartes/mikha-albinos.webp", "rarete": "rare", "attaque": 49, "defense": 47},
  {"id": "monsieur-kouaye", "nom": "Monsieur Kouaye", "image": "cartes/monsieur-kouaye.webp", "rarete": "epique", "attaque": 80, "defense": 90},
  {"id": "petit-nael-gilles-verdez", "nom": "Naël x Gilles Verdez", "image": "cartes/petit-nael-gilles-verdez.webp", "rarete": "epique", "attaque": 84, "defense": 84},
  {"id": "cousin-baveux", "nom": "Cousin baveux", "image": "cartes/cousin-baveux.webp", "rarete": "secrete", "attaque": 139, "defense": 126, "pv": 21, "capacites": [{"nom": "Handicap", "type": "passive", "declencheur": "toujours", "effets": [{"type": "handicap", "cible": "soi"}]}]},
  {"id": "josue", "nom": "Josué Auschwitz", "image": "cartes/josue.webp", "rarete": "epique", "attaque": 75, "defense": 80},
  {"id": "yass-merguez", "nom": "Yass Merguez", "image": "cartes/yass-merguez.webp", "rarete": "rare", "attaque": 55, "defense": 49},
  {"id": "krimi-jeu-des-memes", "nom": "Krimi Jeu des Mèmes", "image": "cartes/krimi-jeu-des-memes.webp", "rarete": "legendaire", "attaque": 114, "defense": 108, "capacites": [{"nom": "Amassage", "recharge": 2, "effets": [{"type": "energie", "valeur": 1}]}, {"nom": "Bombardement", "recharge": 3, "effets": [{"type": "degats", "valeur": 30, "coups": 6, "cible": "aleatoire"}]}, {"nom": "Protection judaïque", "recharge": 3, "effets": [{"type": "bouclier", "cible": "allie"}]}]},
  {"id": "massy", "nom": "Massy", "image": "cartes/massy.webp", "rarete": "commune", "attaque": 16, "defense": 15},
  {"id": "quentin-bedo", "nom": "Quentin Bédo", "image": "cartes/quentin-bedo.webp", "rarete": "rare", "attaque": 46, "defense": 53},
  {"id": "tony-draou-bossu", "nom": "Tony Draou Bossu", "image": "cartes/tony-draou-bossu.webp", "rarete": "epique", "attaque": 82, "defense": 71},
  {"id": "mr-laouer", "nom": "Mr. Laouer", "image": "cartes/mr-laouer.webp", "rarete": "rare", "attaque": 52, "defense": 50},
  {"id": "paul-vrai-calvitie", "nom": "Paul vrai calvitie", "image": "cartes/paul-vrai-calvitie.webp", "rarete": "rare", "attaque": 55, "defense": 59},
  {"id": "oulmou", "nom": "Oulmou", "image": "cartes/oulmou.webp", "rarete": "commune", "attaque": 16, "defense": 19},
  {"id": "tsm", "nom": "TSM", "image": "cartes/tsm.webp", "rarete": "commune", "attaque": 18, "defense": 13},
  {"id": "frosty", "nom": "Frosty", "image": "cartes/frosty.webp", "rarete": "commune", "attaque": 22, "defense": 18},
  {"id": "le-bottier", "nom": "Le Bottier", "image": "cartes/le-bottier.webp", "rarete": "commune", "attaque": 14, "defense": 19},
  {"id": "laps-chose", "nom": "Laps Chose", "image": "cartes/laps-chose.webp", "rarete": "rare", "attaque": 47, "defense": 54},
  {"id": "aylann", "nom": "Aylann", "image": "cartes/aylann.webp", "rarete": "commune", "attaque": 19, "defense": 16},
  {"id": "will", "nom": "Will", "image": "cartes/will.webp", "rarete": "rare", "attaque": 59, "defense": 50},
  {"id": "ismael", "nom": "Ismael", "image": "cartes/ismael.webp", "rarete": "commune", "attaque": 22, "defense": 18},
  {"id": "evan-linkedin", "nom": "Evan Linkedin", "image": "cartes/evan-linkedin.webp", "rarete": "rare", "attaque": 49, "defense": 63},
  {"id": "zuzurl", "nom": "ZuzuRL", "image": "cartes/zuzurl.webp", "rarete": "rare", "attaque": 65, "defense": 48},
  {"id": "gp-vouille-gp-zennadi", "nom": "GP Zennadi x GP Vouille", "image": "cartes/gp-vouille-gp-zennadi.webp", "rarete": "legendaire", "attaque": 113, "defense": 122, "capacites": [{"nom": "Double baffe des grands-pères", "recharge": 1, "effets": [{"type": "degats", "valeur": 20, "cible": "ennemis2"}]}, {"nom": "Alliance familiale", "recharge": 5, "effets": [{"type": "etourdir", "cible": "ennemis", "tours": 1}, {"type": "bouclier", "cible": "soi"}, {"type": "energie", "valeur": 2}, {"type": "soin", "valeur": 50, "cible": "allies"}]}, {"nom": "Respect des anciens", "type": "passive", "declencheur": "degats_recus", "effets": [{"type": "renvoi", "valeur": 50}]}]},
  {"id": "solane-aviateur", "nom": "Solane aviateur", "image": "cartes/solane-aviateur.webp", "rarete": "rare", "attaque": 59, "defense": 52},
  {"id": "bat", "nom": "Bat", "image": "cartes/bat.webp", "rarete": "commune", "attaque": 19, "defense": 17},
  {"id": "cerfio", "nom": "Cerfion", "image": "cartes/cerfio.webp", "rarete": "epique", "attaque": 82, "defense": 78},
  {"id": "evan-jonesy", "nom": "Evan Jonesy", "image": "cartes/evan-jonesy.webp", "rarete": "rare", "attaque": 51, "defense": 55},
  {"id": "bebe-bat-blm", "nom": "Bébé Bat BLM", "image": "cartes/bebe-bat-blm.webp", "rarete": "rare", "attaque": 52, "defense": 51},
  {"id": "hmd", "nom": "HMD", "image": "cartes/hmd.webp", "rarete": "commune", "attaque": 17, "defense": 16},
  {"id": "nabil", "nom": "Nabil", "image": "cartes/nabil.webp", "rarete": "commune", "attaque": 17, "defense": 20},
  {"id": "bebe-nael", "nom": "Bébé Nael", "image": "cartes/bebe-nael.webp", "rarete": "rare", "attaque": 49, "defense": 51},
  {"id": "krimi-pipi-chien", "nom": "Krimi Pipi Chien", "image": "cartes/krimi-pipi-chien.webp", "rarete": "epique", "attaque": 86, "defense": 77},
  {"id": "oulmou-buzz-cut", "nom": "Oulmou Buzz Cut", "image": "cartes/oulmou-buzz-cut.webp", "rarete": "epique", "attaque": 84, "defense": 81},
  {"id": "mikha", "nom": "Mikha", "image": "cartes/mikha.webp", "rarete": "commune", "attaque": 18, "defense": 15},
  {"id": "adam", "nom": "Adam", "image": "cartes/adam.webp", "rarete": "commune", "attaque": 16, "defense": 16},
  {"id": "cooki", "nom": "Cooki", "image": "cartes/cooki.webp", "rarete": "commune", "attaque": 18, "defense": 21},
  {"id": "frosty-baillone", "nom": "Frosty Bailloné", "image": "cartes/frosty-baillone.webp", "rarete": "rare", "attaque": 49, "defense": 58},
  {"id": "maxence-lahont", "nom": "Maxence Lahont", "image": "cartes/maxence-lahont.webp", "rarete": "rare", "attaque": 53, "defense": 57},
  {"id": "evan-leon", "nom": "Evan Léon", "image": "cartes/evan-leon.webp", "rarete": "rare", "attaque": 61, "defense": 47},
  {"id": "nachita", "nom": "Nachita", "image": "cartes/nachita.webp", "rarete": "commune", "attaque": 15, "defense": 23},
  {"id": "ritchie", "nom": "Ritchie", "image": "cartes/ritchie.webp", "rarete": "commune", "attaque": 23, "defense": 16},
  {"id": "luna", "nom": "Luna", "image": "cartes/luna.webp", "rarete": "commune", "attaque": 16, "defense": 20},
  {"id": "mimi", "nom": "Mimi", "image": "cartes/mimi.webp", "rarete": "commune", "attaque": 14, "defense": 21},
  {"id": "big-aubert", "nom": "Big Aubert", "image": "cartes/big-aubert.webp", "rarete": "legendaire", "attaque": 110, "defense": 118, "capacites": [{"nom": "Écrasement", "recharge": 2, "effets": [{"type": "degats", "valeur": 50, "cible": "ennemis"}]}, {"nom": "Empiffrement", "recharge": 2, "effets": [{"type": "soin", "valeur": 50, "cible": "soi"}]}, {"nom": "Boss final", "type": "passive", "declencheur": "degats_recus", "effets": [{"type": "pvmax", "valeur": 50}]}]},
  {"id": "steven", "nom": "Steven", "image": "cartes/steven.webp", "rarete": "commune", "attaque": 15, "defense": 19},
  {"id": "bat-chez-legend-hair", "nom": "Bat chez Légend'Hair", "image": "cartes/bat-chez-legend-hair.webp", "rarete": "epique", "attaque": 80, "defense": 78},
  {"id": "krimi-petit", "nom": "Krimi Petit", "image": "cartes/krimi-petit.webp", "rarete": "rare", "attaque": 48, "defense": 49},
  {"id": "evan-enfant", "nom": "Evan enfant", "image": "cartes/evan-enfant.webp", "rarete": "commune", "attaque": 17, "defense": 15},
  {"id": "nael-enfant", "nom": "Nael enfant", "image": "cartes/nael-enfant.webp", "rarete": "commune", "attaque": 16, "defense": 21},
  {"id": "mathis-enfant", "nom": "Mathis enfant", "image": "cartes/mathis-enfant.webp", "rarete": "commune", "attaque": 20, "defense": 18},
  {"id": "tayshan-enfant", "nom": "Tayshan enfant", "image": "cartes/tayshan-enfant.webp", "rarete": "commune", "attaque": 23, "defense": 15},
];
