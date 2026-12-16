// Indications de table. Les transferts et les décisions restent calculés par le serveur.
function loyerAffiche(c, cases, biens) {
  const b = biens[c.id];
  if (!b) return "";
  if (b.hypotheque) return "0 M";
  if (c.type === "ville") {
    const complet = !b.niveau && cases.every(x => x.groupe !== c.groupe || biens[x.id]?.proprio === b.proprio);
    return c.loyers[b.niveau || 0] * (complet ? 2 : 1) + " M";
  }
  const nombre = cases.filter(x => x.type === c.type && biens[x.id]?.proprio === b.proprio).length;
  return c.type === "gare" ? 25 * 2 ** (nombre - 1) + " M" : "Dés ×" + (nombre === 2 ? 10 : 4);
}

// Temps visuels cumulés. On limite le supplément sur les longs trajets de carte.
function rythmeTrajet(trajet) {
  const {pas, attente, cible} = trajet;
  const normal = Math.max(trajet.dureePas ?? 145, Math.min(235, 145 + 1100 / Math.max(1,pas)));
  const intervalles = [attente];
  for (let i=0; i<pas; i++) {
    const duree = cible === 30 && pas-i <= 3 ? [0,610,440,315][pas-i] : normal;
    intervalles.push(intervalles[i] + duree);
  }
  return intervalles;
}

function maisonFortune(hotel, poser) {
  const bloc = document.createElement("span");
  bloc.className = "fortune-maison" + (hotel ? " hotel" : "") + (poser ? " pose" : "");
  for (const face of ["facade","arriere","flanc-g","flanc-d","toit-g","toit-d"]) {
    const pan = document.createElement("i");
    pan.className = face;
    bloc.append(pan);
  }
  return bloc;
}

const dessinsMenu = {
  lancer:"M3 5h16v16H3z M7 9h.1 M11 13h.1 M15 17h.1 M7 2h15v15",
  terminer:"M4 12h16 M14 6l6 6-6 6 M4 5v14",
  inventaire:"M6 4l12-2 3 16-12 3z M3 6l3 15 M10 9l5-1 M11 13l5-1",
  echanger:"M3 8h17l-5-5 M21 16H4l5 5",
  plan:"M3 3h18v18H3z M8 3v18 M16 3v18 M3 8h18 M3 16h18",
  explorer:"M9 10V4H6L2 15a4 4 0 1 0 8 0V9h4v6a4 4 0 1 0 8 0L18 4h-3v6 M2 15a4 4 0 1 1 8 0 M14 15a4 4 0 1 1 8 0",
  construire:"M2 11l10-9 10 9 M5 10v11h14V10 M10 21v-7h4v7",
  encherir:"M4 21h13 M7 7l6-5 5 6-6 5z M14 11l7 8",
  retirer:"M5 5l14 14 M19 5L5 19",
  acheter:"M2 6h20v13H2z M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M5 12h.1 M19 12h.1",
  retour:"M10 5l-7 7 7 7 M4 12h17"
};
function iconeMenu(cle) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  const trait = document.createElementNS(svg.namespaceURI,"path");
  trait.setAttribute("d",dessinsMenu[cle] || dessinsMenu.acheter);
  svg.append(trait);
  return svg;
}
