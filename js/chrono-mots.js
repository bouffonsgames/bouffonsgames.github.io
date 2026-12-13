(() => {
  const $ = (id) => document.getElementById(id);
  const afficher = (id, visible) => { $(id).hidden = !visible; };
  const texte = (id, valeur) => { if ($(id).textContent !== valeur) $(id).textContent = valeur; };
  const reponse = $("reponse");
  const themes = [...document.querySelectorAll('input[name="theme"]')];
  const parametre = new URL(location.href).searchParams.get("code")?.trim().toUpperCase();
  const invitation = /^[A-Z]{4}$/.test(parametre || "") ? parametre : null;
  let etat;
  let canal;
  let requete;
  let actionEnCours;
  let resynchroniser = false;
  let echeance = 0;
  let envoi;
  let compositionEnCours;
  let dernierEssai;
  let cleComposition;
  let cleInvitations;
  let messageJeu = "";
  let messageJusqua = 0;
  let prochainTic = 0;
  let signalFin;
  let audio;
  let mute = false;
  try { mute = localStorage.getItem("cm_muet") === "1"; } catch {}

  function reveillerAudio() {
    if (mute || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === "suspended") audio.resume().catch(() => {});
    } catch {}
  }

  function note(frequence, duree, volume, decalage = 0, forme = "sine") {
    if (mute || document.hidden || audio?.state !== "running") return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const debut = audio.currentTime + decalage;
    oscillator.type = forme;
    oscillator.frequency.value = frequence;
    gain.gain.setValueAtTime(volume, debut);
    gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(debut);
    oscillator.stop(debut + duree);
  }

  function buzzer(tour, manche) {
    const cle = manche + ":" + tour;
    if (signalFin === cle) return;
    signalFin = cle;
    note(135, 0.3, 0.04, 0, "triangle");
  }

  function mettreCode(code) {
    const url = new URL(location.href);
    if (code) url.searchParams.set("code", code);
    else url.searchParams.delete("code");
    if (url.href !== location.href) history.replaceState(null, "", url);
  }

  function suivre(code) {
    if (canal) BG.sb.removeChannel(canal);
    canal = null;
    if (!code) return;
    canal = BG.direct("chrono-mots:" + code, { chrono_mots_signaux: ({ new: signal }) => {
        if (etat?.code === code && signal.version > etat.version) demanderEtat();
      } }).subscribe();
  }

  function demanderEtat() {
    if (!etat) return;
    if (requete) resynchroniser = true;
    else appeler("etat");
  }

  async function appeler(action, options = {}, code = etat?.code ?? null) {
    if (requete && actionEnCours === "etat" && action !== "etat") await requete;
    if (requete || (action === "quitter" && !etat)) return;
    if (!window.BG?.joueur) {
      texte("message", window.BG ? "Connecte-toi pour jouer." : "Le service de connexion est indisponible.");
      return;
    }
    let terminer;
    requete = new Promise((resolve) => { terminer = resolve; });
    actionEnCours = action;
    const debut = performance.now();
    try {
      const { data, error } = await BG.sb.rpc("chrono_mots_partie", {
        action, salon: code, options,
      }).abortSignal(AbortSignal.timeout(8000));
      if (error) {
        if (action === "etat" && error.code === "P0001") {
          viderSalon();
        }
        throw new Error(error.code === "P0001" ? error.message :
          error.code === "PGRST202" ? "Le serveur de Time's Up n’est pas encore installé." :
          "Connexion au jeu interrompue. Réessaie dans un instant.");
      }
      texte("message", "");
      if (action === "quitter") viderSalon();
      else {
        const maintenant = performance.now();
        echeance = data.echeance
          ? maintenant + Date.parse(data.echeance) - Date.parse(data.serveur) - (maintenant - debut) / 2
          : 0;
        const precedent = etat;
        etat = data;
        mettreCode(data.code);
        if (precedent?.code !== data.code) suivre(data.code);
        const nouvelleCarte = !precedent || precedent.version !== data.version;
        if (nouvelleCarte) traiterEvenement(precedent);
        afficherEtat(nouvelleCarte || !precedent);
      }
      return true;
    } catch (error) {
      texte("message", error.message);
      return false;
    } finally {
      requete = null;
      terminer();
      queueMicrotask(() => {
        if (resynchroniser && !requete) {
          resynchroniser = false;
          demanderEtat();
        } else if (action !== "repondre") {
          planifierReponse();
        }
      });
    }
  }

  function viderSalon() {
    etat = null;
    echeance = 0;
    reponse.value = "";
    dernierEssai = null;
    cleComposition = null;
    cleInvitations = null;
    clearTimeout(envoi);
    suivre(null);
    mettreCode(null);
    $("inviter-amis").replaceChildren();
    afficherEtat(true);
  }

  function traiterEvenement(avant) {
    clearTimeout(envoi);
    dernierEssai = null;
    messageJeu = "";
    const memeTour = avant?.phase === "jeu" && etat.phase === "jeu" &&
      avant.tour === etat.tour && avant.manche === etat.manche;
    if (!memeTour || etat.evenement !== "passe") reponse.value = "";
    if (!avant) return;

    if (etat.phase === "fin") {
      [392, 494, 587, 784].forEach((freq, i) => note(freq, 0.25, 0.035, i * 0.10));
    } else if (etat.evenement === "trouve") {
      note(580, 0.13, 0.036);
      note(820, 0.16, 0.03, 0.08);
      messageJeu = etat.phase === "transition" ? "Manche terminée !" : "Trouvé ! +1 point";
    } else if (etat.evenement === "passe") {
      note(280, 0.09, 0.025);
      messageJeu = "Carte passée";
    } else if (etat.evenement === "temps" && avant.phase === "jeu") {
      buzzer(avant.tour, avant.manche);
      messageJeu = "Temps écoulé !";
    } else if (etat.evenement === "depart") {
      messageJeu = "Un joueur a quitté la partie.";
    } else if (etat.evenement === "pret" || etat.evenement === "debut") {
      if (etat.evenement === "pret") signalFin = null;
      prochainTic = 0;
    }
    messageJusqua = performance.now() + 1800;
  }

  function nomEquipe(index) {
    return etat.mode === 2 ? "Duo" : index === 0 ? "Équipe orange" : "Équipe bleue";
  }

  function nom(id) {
    return etat.joueurs.find((j) => j.id === id)?.pseudo || "En attente";
  }

  function total(index) { return etat.scores[index] + etat.scores[2 + index]; }

  function bloc(titre) {
    const section = document.createElement("section");
    const h2 = document.createElement("h2");
    h2.textContent = titre;
    section.className = "cm-equipe";
    section.append(h2);
    return section;
  }

  function afficherComposition(hote) {
    const cle = JSON.stringify([etat.mode, etat.hote, etat.joueurs]);
    if (cle === cleComposition || ($("composition").contains(document.activeElement) &&
        document.activeElement.tagName === "SELECT")) return;
    cleComposition = cle;
    const groupes = [];
    for (let i = 0; i < etat.mode / 2; i++) {
      const equipe = bloc(nomEquipe(i));
      for (let place = i * 2; place < i * 2 + 2; place++) {
        const joueur = etat.joueurs.find((j) => j.place === place);
        const ligne = document.createElement("p");
        ligne.textContent = joueur ? joueur.pseudo + (joueur.id === etat.hote ? " · Hôte" : "") : "Place libre";
        if (!joueur?.present) ligne.className = "cm-absent";
        if (joueur && hote && etat.mode === 4) {
          const select = document.createElement("select");
          select.setAttribute("aria-label", "Place de " + joueur.pseudo);
          for (let n = 0; n < 4; n++) {
            select.add(new Option(nomEquipe(Math.floor(n / 2)) + " · Place " + (n % 2 + 1), n));
          }
          select.value = String(joueur.place);
          select.addEventListener("change", () => {
            const placeChoisie = Number(select.value);
            select.blur();
            appeler("placer", { joueur: joueur.id, place: placeChoisie });
          });
          ligne.append(select);
        }
        if (joueur && !joueur.present) {
          ligne.append(" · Absent");
          if (hote && joueur.id !== etat.moi) {
            const retirer = document.createElement("button");
            retirer.type = "button";
            retirer.className = "bouton lien petit";
            retirer.textContent = "Retirer";
            retirer.addEventListener("click", () => appeler("retirer", { joueur: joueur.id }));
            ligne.append(retirer);
          }
        }
        equipe.append(ligne);
      }
      groupes.push(equipe);
    }
    $("composition").replaceChildren(...groupes);
  }

  function afficherSalon() {
    const hote = etat.hote === etat.moi;
    const presents = etat.joueurs.filter((j) => j.present).length;
    const config = `${presents}/${etat.mode} joueurs · ${etat.taille} cartes · 60 s`;
    texte("salon-code", etat.code);
    texte("salon-info", hote ? config : config + " · " + etat.themes.join(", "));
    afficher("reglages", hote);
    afficher("lancer", hote);
    afficher("melanger", hote && etat.mode === 4);
    $("lancer").disabled = presents !== etat.mode;
    $("mode").value = String(etat.mode);
    $("taille").value = String(etat.taille);
    themes.forEach((theme) => { theme.checked = etat.themes.includes(theme.value); });
    afficherComposition(hote);
    actualiserInvitations();
  }

  function actualiserInvitations(force = false) {
    if (etat?.phase !== "salon") return;
    const cle = etat.code + etat.joueurs.map((j) => j.id).join(",");
    if (!force && cle === cleInvitations) return;
    cleInvitations = cle;
    BG.amis?.blocInviter($("inviter-amis"), etat.code, "chrono-mots", etat.joueurs).catch(() => {
      cleInvitations = null;
    });
  }

  function afficherPartie(changement) {
    const enJeu = etat.phase === "jeu";
    const guide = etat.moi === etat.guide;
    const devine = etat.moi === etat.repondant;
    const equipePrete = [etat.guide, etat.repondant].every((id) =>
      etat.joueurs.some((j) => j.id === id && j.present));
    const autreEquipe = !guide && !devine;
    texte("manche", "Manche " + etat.manche + " / 2");
    texte("titre-tour", enJeu
      ? (guide ? "Fais deviner" : devine ? "À toi de deviner" : nomEquipe(etat.equipe) + " en jeu")
      : (etat.mode === 2 ? "Prochain tour" : "Au tour de l’" + nomEquipe(etat.equipe).toLowerCase()));
    const roles = nom(etat.guide) + " fait deviner, " + nom(etat.repondant) + " répond.";
    const regle = etat.manche === 1 ? "Description libre, sans dire le mot." : "Un seul mot comme indice.";
    texte("regle", enJeu && !autreEquipe ? regle : roles + " " + regle +
      (!enJeu && !equipePrete ? " En attente d’un joueur." : ""));
    afficher("temps", enJeu);
    afficher("carte", enJeu && (guide || (devine && !!etat.theme)));
    afficher("mot", enJeu && guide);
    afficher("theme", enJeu && !!etat.theme);
    texte("mot", etat.mot ?? "");
    texte("theme", etat.theme ?? "");
    afficher("reponse", enJeu && devine);
    afficher("passer", enJeu && guide);
    $("passer").disabled = etat.reste <= 1;
    afficher("commencer", !enJeu && !autreEquipe && equipePrete);
    afficher("sauter-tour", !enJeu && autreEquipe && !equipePrete && etat.mode === 4);
    texte("scores", etat.mode === 2
      ? `${total(0)} pts · ${etat.reste} cartes`
      : `Orange ${total(0)} · ${total(1)} Bleue · ${etat.reste} cartes`);
    if (enJeu && devine && changement && !document.hidden &&
        (!document.activeElement || [document.body, reponse, $("commencer")].includes(document.activeElement))) {
      reponse.focus({ preventScroll: true });
    }
  }

  function afficherBilan() {
    const hote = etat.moi === etat.hote;
    const resultat = etat.mode === 2 ? `${total(0)} points ensemble !`
      : total(0) === total(1) ? "Égalité !"
        : nomEquipe(total(0) > total(1) ? 0 : 1) + " gagne !";
    afficher("rejouer", hote);
    afficher("attente-rejouer", !hote);
    $("rejouer").disabled = etat.joueurs.filter((j) => j.present).length !== etat.mode;
    if ($("resultat").textContent === resultat && $("bilan").dataset.scores === etat.scores.join(",")) return;
    texte("resultat", resultat);
    const groupes = [];
    for (let i = 0; i < etat.mode / 2; i++) {
      const equipe = bloc(nomEquipe(i) + " · " + total(i) + " points");
      const b = document.createElement("p");
      b.textContent = `Manche 1 · ${etat.scores[i]} / Manche 2 · ${etat.scores[i + 2]}`;
      equipe.append(b);
      groupes.push(equipe);
    }
    $("bilan").replaceChildren(...groupes);
    $("bilan").dataset.scores = etat.scores.join(",");
  }

  function afficherEtat(changement) {
    const phase = etat?.phase;
    const vue = phase === "transition" || phase === "jeu" ? "partie" : (phase || "accueil");
    for (const section of document.querySelectorAll(".scene .vue")) {
      section.classList.toggle("active", section.id === "vue-" + vue);
    }
    if (phase === "salon") afficherSalon();
    else if (vue === "partie") afficherPartie(changement);
    else if (phase === "fin") afficherBilan();
  }

  function horloge(instant) {
    if (etat?.phase === "jeu") {
      const restant = Math.min(60000, Math.max(0, echeance - instant));
      const secondes = Math.ceil(restant / 1000);
      texte("secondes", String(secondes).padStart(2, "0"));
      $("barre").style.width = restant / 600 + "%";
      $("temps").classList.toggle("cm-orange", secondes <= 30 && secondes > 10);
      $("temps").classList.toggle("cm-rouge", secondes <= 10);
      reponse.readOnly = secondes === 0;
      $("passer").disabled = secondes === 0 || etat.reste <= 1;
      if (secondes === 0) {
        buzzer(etat.tour, etat.manche);
        if (!requete && instant >= prochainTic) {
          prochainTic = instant + 450;
          demanderEtat();
        }
      } else if (instant >= prochainTic) {
        note(secondes <= 10 ? 880 : 650, 0.04, 0.014, 0, "triangle");
        prochainTic = instant + (secondes <= 10 ? 240 : secondes <= 30 ? 490 : 980);
      }
    }
    texte("evenement", instant <= messageJusqua ? messageJeu : "");
    requestAnimationFrame(horloge);
  }

  function planifierReponse() {
    clearTimeout(envoi);
    const valeur = reponse.value.trim();
    if (requete || compositionEnCours || !valeur || valeur === dernierEssai ||
        etat?.phase !== "jeu" || etat.moi !== etat.repondant || performance.now() >= echeance) return;
    const envoyer = async () => {
      if (requete || performance.now() >= echeance || valeur !== reponse.value.trim()) return;
      dernierEssai = valeur;
      await appeler("repondre", { version: etat.version, texte: valeur });
      if (reponse.value.trim() !== valeur || dernierEssai !== valeur) planifierReponse();
    };
    envoi = setTimeout(envoyer, 230);
  }

  function reglages() {
    const options = {
      mode: Number($("mode").value),
      taille: Number($("taille").value),
      themes: themes.filter((theme) => theme.checked).map((theme) => theme.value),
    };
    if (options.themes.length === 0) {
      texte("message", "Choisis au moins un thème.");
      afficherSalon();
      return;
    }
    appeler("configurer", options).then((ok) => { if (!ok && etat?.phase === "salon") afficherSalon(); });
  }

  function actualiserSon() {
    texte("son", mute ? "Réactiver le son" : "Couper le son");
    $("son").setAttribute("aria-pressed", String(mute));
  }

  $("creer").addEventListener("click", () => appeler("creer"));
  $("form-rejoindre").addEventListener("submit", (event) => {
    event.preventDefault();
    appeler("rejoindre", {}, $("champ-code").value.trim().toUpperCase());
  });
  $("reglages").addEventListener("change", reglages);
  $("tous").addEventListener("click", () => { themes.forEach((theme) => { theme.checked = true; }); reglages(); });
  $("copier").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      texte("copier", "Lien copié !");
    } catch {
      texte("message", "Copie le lien depuis la barre d’adresse.");
    }
  });
  for (const action of ["commencer", "sauter-tour", "passer", "melanger", "lancer", "rejouer"]) {
    $(action).addEventListener("click", () => appeler(action, { version: etat.version }));
  }
  for (const id of ["quitter", "quitter-partie"]) $(id).addEventListener("click", () => appeler("quitter"));
  $("retour-jeux").addEventListener("click", () => {
    location.href = "../../";
  });
  $("son").addEventListener("click", () => {
    mute = !mute;
    try { localStorage.setItem("cm_muet", mute ? "1" : "0"); } catch {}
    if (mute) audio?.suspend().catch(() => {});
    else reveillerAudio();
    actualiserSon();
  });
  reponse.addEventListener("compositionstart", () => { compositionEnCours = true; clearTimeout(envoi); });
  reponse.addEventListener("compositionend", () => { compositionEnCours = false; planifierReponse(); });
  reponse.addEventListener("input", planifierReponse);

  document.addEventListener("pointerdown", reveillerAudio);
  document.addEventListener("keydown", reveillerAudio);
  document.addEventListener("bg:amis", () => actualiserInvitations(true));
  function reprendre(joueur) {
    if (!joueur && etat) viderSalon();
    if (joueur && invitation && !etat && !requete && new URL(location.href).searchParams.has("code")) {
      appeler("rejoindre", {}, invitation);
    }
  }

  document.addEventListener("bg:joueur", ({ detail }) => reprendre(detail));
  window.BG?.pret?.then(() => reprendre(BG.joueur));
  window.addEventListener("online", demanderEtat);
  window.addEventListener("pagehide", () => { audio?.suspend().catch(() => {}); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) demanderEtat(); });

  if (invitation) $("champ-code").value = invitation;
  actualiserSon();
  setInterval(demanderEtat, 1700);
  requestAnimationFrame(horloge);
})();
