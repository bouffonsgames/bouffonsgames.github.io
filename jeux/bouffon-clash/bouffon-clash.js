// Bouffon Clash : pour l'instant, la collection de toutes les cartes (les règles du jeu viendront ensuite).
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const RARETES = BC.RARETES, CARTES = BC.CARTES;
  const rang = Object.fromEntries(RARETES.map((r, i) => [r.id, i]));
  const rarete = (id) => RARETES.find((r) => r.id === id) || RARETES[0];
  let filtre = "toutes";

  function carteHTML(c) {
    const r = rarete(c.rarete);
    return `<div class="card r-${r.id}" style="--rc:${r.couleur}" data-card="${esc(c.id)}">
      <div class="card-inner">
        <div class="card-head"><span class="card-name">${esc(c.nom)}</span></div>
        <div class="card-art"><img src="${esc(c.image)}" alt="${esc(c.nom)}" loading="lazy" decoding="async"></div>
        <div class="card-foot">
          <span class="card-rarity">${esc(r.nom)}</span>
          <span class="card-stats"><b title="Attaque">⚔ ${c.attaque}</b><b title="Défense">🛡 ${c.defense}</b></span>
        </div>
      </div>
    </div>`;
  }

  function rendu() {
    const liste = CARTES.filter((c) => filtre === "toutes" || c.rarete === filtre)
      .sort((a, b) => rang[b.rarete] - rang[a.rarete] || (b.attaque + b.defense) - (a.attaque + a.defense));
    $("#bc-grille").innerHTML = liste.map(carteHTML).join("");
    $("#bc-compte").textContent = `${CARTES.length} cartes, reprises de Bouffons Masters`;
    $("#bc-filtres").innerHTML = [`<button type="button" data-f="toutes" class="${filtre === "toutes" ? "actif" : ""}">Toutes · ${CARTES.length}</button>`]
      .concat(RARETES.map((r) => {
        const n = CARTES.filter((c) => c.rarete === r.id).length;
        return n ? `<button type="button" data-f="${r.id}" class="${filtre === r.id ? "actif" : ""}" style="--c:${r.couleur}"><i></i>${esc(r.nom)} · ${n}</button>` : "";
      })).join("");
  }
  $("#bc-filtres").addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (b) { filtre = b.dataset.f; rendu(); } });
  rendu();
})();
