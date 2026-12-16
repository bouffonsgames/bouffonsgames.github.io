// Pages des jeux aux couleurs du jeu (styles : commun.css, « Salon aux couleurs du jeu »).
// - Page d'entrée (Créer une partie / Rejoindre) : bannière avec l'image du jeu et sa famille, nom, description,
//   bouton « Créer une partie » dans la couleur du jeu, puis le code pour rejoindre.
// - Salon : même bannière, nom du jeu avec le code à droite, joueurs, réglages et bouton « Lancer la partie » colorés.
// Ne fait que réarranger le haut des panneaux : les éléments gardent leurs id, les scripts des jeux continuent de les remplir.
(function () {
  const JEUX = {
    "roland-gamos": ["Roland Gamos", "Musique"], casting: ["Casting", "Culture"], "blind-test": ["Blind Test", "Musique"],
    "plus-ou-moins": ["Plus ou moins", "Culture"], gribouille: ["Gribouille", "Dessin"], "chrono-mots": ["Time's Up", "Mots"],
    "bombe-des-mots": ["Jeu de la bombe", "Mots"], "petit-bac": ["Petit Bac Express", "Mots"], motus: ["Motus", "Mots"], bestioles: ["Bestioles", "Arène"], "chaud-bouillant": ["Chaud Bouillant", "Mots"],
    "nom-de-code": ["Code Name", "Équipes"], "loup-garou": ["Loup-garou", "Bluff"], telephone: ["Gartic Phone", "Dessin"],
    "puissance-4": ["Puissance 4", "Plateau"], "point-barre": ["Qui est le plus ?", "Rigolade"], "ile-de-fortune": ["Monopoly", "Plateau"],
  };
  const SALON_SUR_MESURE = ["ile-de-fortune"];   // salon fait à la main : on n'y touche pas
  const jeu = (location.pathname.match(/\/jeux\/([^/]+)/) || [])[1];
  if (!JEUX[jeu] || document.documentElement.hasAttribute("data-theme-jeu")) return;
  const racine = (document.querySelector('script[src*="js/salon-da.js"]')?.getAttribute("src") || "../../js/salon-da.js").replace(/js\/salon-da\.js.*$/, "");
  const [nom, famille] = JEUX[jeu];

  function banniere() {
    const b = document.createElement("div");
    b.className = "salon-banniere";
    b.innerHTML = `<img src="${racine}img/jeux/${jeu}.webp" alt=""><span class="salon-famille">${famille}</span>`;
    return b;
  }

  // Page d'entrée
  const entree = document.querySelector("#vue-accueil > .panneau");
  if (entree && entree.querySelector("#creer") && !entree.classList.contains("salon-da")) {
    entree.querySelector(":scope > .fortune-affiche")?.remove();
    const titre = entree.querySelector(":scope > h1");
    const etiquette = entree.querySelector(":scope > .etiquette, :scope > .genre-uc");
    const tete = document.createElement("div");
    tete.className = "entree-tete";
    if (titre) tete.appendChild(titre); else tete.insertAdjacentHTML("beforeend", `<h1>${nom}</h1>`);
    if (etiquette) tete.appendChild(etiquette);
    entree.prepend(banniere(), tete);
    entree.classList.add("salon-da", "entree-da");
  }

  // Page de fin : même carte, bannière du jeu, bouton « Rejouer » dans la couleur du jeu.
  const fin = document.querySelector("#vue-fin > .panneau");
  if (fin && !fin.classList.contains("salon-da")) {
    fin.prepend(banniere());
    fin.classList.add("salon-da", "fin-da");
  }

  // Salon
  const salon = document.querySelector("#vue-salon > .panneau");
  const code = salon?.querySelector("#salon-code");
  if (salon && code && !SALON_SUR_MESURE.includes(jeu) && !salon.classList.contains("salon-da")) {
    const entete = document.createElement("div");
    entete.className = "salon-entete";
    entete.innerHTML = `<h1 class="salon-titre">${nom}</h1><div class="salon-code-bloc"><span class="salon-code-titre">Code</span></div>`;
    entete.querySelector(".salon-code-bloc").appendChild(code);
    const lien = salon.querySelector("#copier-lien");
    if (lien) entete.querySelector(".salon-code-bloc").appendChild(lien);
    salon.querySelector(":scope > .etiquette")?.remove();
    salon.prepend(banniere(), entete);
    salon.classList.add("salon-da");
  }
})();
