// Salon aux couleurs du jeu : bannière avec l'image du jeu et sa famille, nom du jeu avec le code à droite,
// puis joueurs, réglages et bouton « Lancer la partie » dans la couleur du jeu (styles : commun.css, « Salon aux couleurs du jeu »).
// Ne fait que réarranger le haut du salon : les éléments gardent leurs id, les scripts des jeux continuent de les remplir.
(function () {
  const JEUX = {
    "roland-gamos": ["Roland Gamos", "Musique"], casting: ["Casting", "Culture"], "blind-test": ["Blind Test", "Musique"],
    "plus-ou-moins": ["Plus ou moins", "Culture"], gribouille: ["Gribouille", "Dessin"], "chrono-mots": ["Time's Up", "Mots"],
    "bombe-des-mots": ["Jeu de la bombe", "Mots"], "petit-bac": ["Petit Bac Express", "Mots"], motus: ["Motus", "Mots"],
    "nom-de-code": ["Code Name", "Équipes"], "loup-garou": ["Loup-garou", "Bluff"], telephone: ["Gartic Phone", "Dessin"],
    "puissance-4": ["Puissance 4", "Plateau"], "point-barre": ["Qui est le plus ?", "Rigolade"],
  };
  const jeu = (location.pathname.match(/\/jeux\/([^/]+)/) || [])[1];
  if (!JEUX[jeu] || document.documentElement.hasAttribute("data-theme-jeu")) return;
  const panneau = document.querySelector("#vue-salon > .panneau");
  const code = panneau?.querySelector("#salon-code");
  if (!panneau || !code || panneau.classList.contains("salon-da")) return;

  const racine = (document.querySelector('script[src*="js/salon-da.js"]')?.getAttribute("src") || "../../js/salon-da.js").replace(/js\/salon-da\.js.*$/, "");
  const [nom, famille] = JEUX[jeu];

  const banniere = document.createElement("div");
  banniere.className = "salon-banniere";
  banniere.innerHTML = `<img src="${racine}img/jeux/${jeu}.webp" alt=""><span class="salon-famille">${famille}</span>`;

  const entete = document.createElement("div");
  entete.className = "salon-entete";
  entete.innerHTML = `<h1 class="salon-titre">${nom}</h1><div class="salon-code-bloc"><span class="salon-code-titre">Code</span></div>`;
  entete.querySelector(".salon-code-bloc").appendChild(code);
  const lien = panneau.querySelector("#copier-lien");
  if (lien) entete.querySelector(".salon-code-bloc").appendChild(lien);

  panneau.querySelector(":scope > .etiquette")?.remove();
  panneau.prepend(banniere, entete);
  panneau.classList.add("salon-da");
})();
