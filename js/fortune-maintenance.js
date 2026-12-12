(() => {
  const BG = window.BG;
  const carte = document.querySelector(".carte[data-jeu='ile-de-fortune']");
  const jeu = document.querySelector("[data-fortune-jeu]");
  const message = document.querySelector("[data-fortune-maintenance]");
  const pageJeu = carte?.dataset.fortuneHref;
  let revision = 0;

  async function verifier() {
    const version = ++revision;
    const joueur = BG.joueur?.id;
    let autorise = false;
    if (joueur) {
      try {
        const { data, error } = await BG.sb.rpc("fortune_acces");
        autorise = !error && data === true;
      } catch {
        // L’accès doit être confirmé par le serveur.
      }
    }
    if (version !== revision || joueur !== BG.joueur?.id) return false;
    if (carte) {
      carte.classList.toggle("en-maintenance", !autorise);
      if (autorise) carte.href = pageJeu;
      else carte.removeAttribute("href");
    }
    if (jeu) {
      jeu.hidden = !autorise;
      message.hidden = autorise;
      document.dispatchEvent(new CustomEvent("fortune:acces", { detail: autorise }));
    }
  }

  if (carte) {
    const informer = (event) => {
      if (!carte.classList.contains("en-maintenance") || event.target.closest(".favori")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!message.open) message.showModal();
    };
    carte.addEventListener("click", informer, true);
    carte.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") informer(event);
    });
  }

  function surveillerCompte() {
    document.addEventListener("bg:joueur", verifier);
    verifier();
  }
  BG.pret.then(surveillerCompte, surveillerCompte);
})();
