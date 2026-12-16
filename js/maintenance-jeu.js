// Jeux « en maintenance » : la carte de l'accueil est grisée et la page du jeu affiche un message,
// sauf pour les comptes autorisés (vérifiés par le serveur avec la fonction RPC indiquée).
//   Accueil : <a class="carte dispo en-maintenance" data-maintenance="bc_acces" data-maintenance-href="jeux/x/" data-maintenance-nom="X">
//   Page du jeu : <section data-maintenance-page="bc_acces" hidden> + <main data-maintenance-jeu hidden>
//   (+ data-maintenance-code : la fonction reçoit aussi p_code, le code de l'URL, pour laisser entrer les invités)
(() => {
  const BG = window.BG;
  const cartes = [...document.querySelectorAll(".carte[data-maintenance]")];
  const page = document.querySelector("[data-maintenance-page]");
  const jeu = document.querySelector("[data-maintenance-jeu]");
  let revision = 0;

  async function acces(rpc, args) {
    if (!BG.joueur?.id) return false;
    try { const { data, error } = await BG.sb.rpc(rpc, args); return !error && data === true; } catch { return false; }
  }
  // data-maintenance-code : un invité (lien ?code=XXXX) peut entrer dans la partie où on l'a invité.
  const codePage = page?.hasAttribute("data-maintenance-code") ? new URLSearchParams(location.search).get("code") : null;

  async function verifier() {
    const version = ++revision;
    const rpcs = [...new Set(cartes.map((c) => c.dataset.maintenance).concat(page ? [page.dataset.maintenancePage] : []))];
    const ok = Object.fromEntries(await Promise.all(rpcs.map(async (r) => [r, await acces(r)])));
    if (page && codePage && !ok[page.dataset.maintenancePage]) ok[page.dataset.maintenancePage] = await acces(page.dataset.maintenancePage, { p_code: codePage });
    if (version !== revision) return;
    cartes.forEach((carte) => {
      const autorise = ok[carte.dataset.maintenance];
      carte.classList.toggle("en-maintenance", !autorise);
      if (autorise) carte.href = carte.dataset.maintenanceHref; else carte.removeAttribute("href");
    });
    if (page) {
      const autorise = ok[page.dataset.maintenancePage];
      page.hidden = autorise;
      if (jeu) jeu.hidden = !autorise;
    }
  }

  let dialogue = null;
  function informer(carte) {
    if (!dialogue) {
      dialogue = document.createElement("dialog");
      dialogue.className = "fortune-maintenance-message";
      dialogue.innerHTML = `<h2></h2><p>Le jeu sera disponible quand il sera prêt.</p><form method="dialog"><button class="bouton plein" autofocus>Fermer</button></form>`;
      document.body.appendChild(dialogue);
    }
    dialogue.querySelector("h2").textContent = `Désolé, ${carte.dataset.maintenanceNom || "ce jeu"} est en maintenance.`;
    if (!dialogue.open) dialogue.showModal();
  }
  cartes.forEach((carte) => {
    const bloquer = (event) => {
      if (!carte.classList.contains("en-maintenance") || event.target.closest(".favori")) return;
      event.preventDefault(); event.stopImmediatePropagation(); informer(carte);
    };
    carte.addEventListener("click", bloquer, true);
    carte.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") bloquer(e); });
  });

  const lancer = () => { document.addEventListener("bg:joueur", verifier); verifier(); };
  BG.pret.then(lancer, lancer);
})();
