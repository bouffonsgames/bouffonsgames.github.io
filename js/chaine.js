// Moteur commun des jeux "en chaîne" (Roland Gamos, Casting…). Chaque page définit window.CHAINE :
//   { jeu, sourceVide, placeholder(nom), bilan(n) }
// Les règles sont appliquées par la fonction serveur "chaine" ; la page affiche l'état reçu en temps réel.
(function () {
  const CFG = window.CHAINE;
  // Une page peut proposer plusieurs modes (ex. Casting : acteurs ou films) via CFG.modes.
  let mode = CFG.jeu;
  const cfg = () => ({ ...CFG, ...(CFG.modes?.[partie?.jeu ?? mode] ?? {}) });
  const jeuxDeLaPage = CFG.modes ? Object.keys(CFG.modes) : [CFG.jeu];
  const TOUR_SECONDES = 30;
  const VOTE_SECONDES = 20;

  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (pseudo) => echapper((pseudo || "?")[0].toUpperCase());
  // Certaines personnes n'ont pas de photo : on garde alors un carré gris.
  const vignette = (src) => src ? `<img src="${echapper(src)}" alt="" loading="lazy">` : `<span class="sans-photo"></span>`;
  const sansInvites = (t) => String(t)
    .replace(/\s*[([][^)\]]*\b(feat|ft|featuring|with|avec)\b[^)\]]*[)\]]/gi, "")
    .replace(/\s+[-–]?\s*\b(feat|ft|featuring)\b\.?\s.*$/i, "").trim() || String(t);
  function poserImage(img, src) { if (src) img.src = src; else img.removeAttribute("src"); }

  let moi = null;          // { id, pseudo }
  let partie = null;       // état reçu du serveur
  let canal = null;        // abonnement temps réel
  let sondage = null;      // relecture de secours
  let tempsEnvoye = null;  // version pour laquelle on a déjà signalé la fin du temps
  let tempsReelOk = false, essaisTemps = 0;
  const decalageClient = 1200 + Math.random() * 1000;   // l'hôte prévient le serveur en premier
  let tourVu = null;       // pour mettre le curseur dans le champ quand c'est notre tour
  let revelationVue = null;

  // ------------------------------------------------------------ Serveur

  // Horloge : l'ordinateur de chacun n'est pas forcément à l'heure exacte. On mesure l'écart avec le serveur
  // (qui décide de la fin des tours) pour que le minuteur affiché tombe à 0 au même moment pour tout le monde.
  let decalage = 0, meilleurAllerRetour = Infinity;
  function calerHorloge(heureServeur, envoi, reception) {
    const allerRetour = reception - envoi;
    if (allerRetour < meilleurAllerRetour) { meilleurAllerRetour = allerRetour; decalage = heureServeur - (envoi + reception) / 2; }
  }
  const maintenant = () => Date.now() + decalage;

  async function appel(action, donnees = {}) {
    if (!moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
    const t0 = Date.now();
    const { data, error } = await ((action === "creer" || action === "rejoindre")
      // Créer / rejoindre : directement dans la base (instantané), sans réveiller la fonction Edge.
      ? BG.sb.rpc("partie_rapide", { p_jeu: "chaine", p_action: action, p_code: donnees.code ?? null, p_mode: partie?.jeu ?? mode, p_jeux: jeuxDeLaPage })
      : BG.sb.functions.invoke("chaine", { body: { action, jeu: partie?.jeu ?? mode, jeux: jeuxDeLaPage, ...donnees } }));
    if (data?.maintenant) calerHorloge(data.maintenant, t0, Date.now());
    if (error) throw new Error("Connexion au serveur impossible. Réessaie.");
    if (data?.erreur) throw new Error(data.erreur);
    // Dans le salon : on réveille la fonction du jeu en avance, pour que « Lancer la partie » réponde tout de suite.
    if (action === "creer" || action === "rejoindre") BG.sb.functions.invoke("chaine", { body: { action: "reveil" } }).catch(() => {});
    return data;
  }

  function recevoir(nouvelle) {
    if (!nouvelle) return;
    if (partie && nouvelle.id === partie.id && nouvelle.version < partie.version) return;
    partie = nouvelle;
    rendu();
  }

  function suivre(p) {
    arreterSuivi();
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.sb.channel("rg-" + p.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "rg_parties", filter: "id=eq." + p.id }, (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    // Filet de sécurité : toutes les 4 s si le temps réel décroche, sinon toutes les 12 s ; rien quand l'onglet est caché.
    let tic = 0;
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;
      if (tempsReelOk && ++tic % 3) return;
      const { data } = await BG.sb.from("rg_parties").select("*").eq("id", partie.id).maybeSingle();
      if (data) recevoir(data); else quitterVue();
    }, 4000);
  }

  function arreterSuivi() {
    if (canal) BG.sb.removeChannel(canal);
    if (sondage) clearInterval(sondage);
    canal = sondage = null;
  }

  function quitterVue() {
    arreterSuivi();
    partie = null;
    history.replaceState(null, "", location.pathname);
    montrer("accueil");
  }

  // ------------------------------------------------------------ Affichage

  function montrer(nom) {
    document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
  }

  function puce(j, options = {}) {
    const classes = ["puce-joueur"];
    if (options.sonTour) classes.push("son-tour");
    if (j.elimine) classes.push("elimine");
    return `<div class="${classes.join(" ")}" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (options.hote ? `<span class="hote">hôte</span>` : "") +
      (j.id === moi.id ? `<span class="moi">toi</span>` : "") + `</div>`;
  }

  function rendu() {
    if (partie?.statut !== "finie") {
      revelationVue = null;
      const boite = $("#fin-revelation");
      if (boite) { boite.hidden = true; boite.removeAttribute("aria-busy"); boite.replaceChildren(); }
    }
    if (!partie) return montrer("accueil");
    if (!partie.joueurs.some((j) => j.id === moi.id)) return quitterVue();
    if (partie.statut === "salon") return renduSalon();
    if (partie.statut === "en_cours") return renduJeu();
    return renduFin();
  }

  function renduSalon() {
    montrer("salon");
    const hote = partie.hote === moi.id;
    $("#salon-code").textContent = partie.code;
    const etiquetteMode = $("#salon-mode");
    if (etiquetteMode) etiquetteMode.textContent = cfg().nomMode ? `Mode ${cfg().nomMode}` : "";
    $("#salon-joueurs").innerHTML = partie.joueurs.map((j) => puce(j, { hote: j.id === partie.hote })).join("");
    BG.amis?.blocInviter($("#inviter-amis"), partie.code);
    const n = partie.joueurs.length;
    $("#salon-info").textContent = n < 2
      ? "2 joueurs minimum"
      : hote ? `${n} joueurs` : "En attente de l'hôte…";
    $("#lancer").style.display = hote ? "" : "none";
    $("#lancer").disabled = n < 2;
  }

  function renduJeu() {
    montrer("jeu");
    const dernier = partie.chaine.at(-1);
    const joueur = partie.joueurs[partie.tour];
    const vote = partie.vote;
    const aMoi = !vote && joueur?.id === moi.id;
    const depart = !dernier;   // chaîne vide : le joueur choisit librement par qui on commence
    if (cfg().titreActuel) $("#titre-actuel").textContent = cfg().titreActuel;
    if (cfg().titreVote) $("#titre-vote").textContent = cfg().titreVote;

    if (depart) {
      poserImage($("#artiste-image"), "");
      $("#artiste-nom").textContent = aMoi ? "À toi de lancer" : `${joueur?.pseudo ?? "…"} choisit`;
      $("#artiste-exemple").textContent = aMoi ? `N'importe quel ${cfg().motDepart}`
        : "";
    } else {

    poserImage($("#artiste-image"), dernier.artiste.image);
    $("#artiste-nom").textContent = dernier.artiste.nom;
    const brutes = dernier.oeuvres?.length ? dernier.oeuvres : dernier.exemple ? [dernier.exemple] : [];
    // Les titres « (feat. Ninho & Naps) » donneraient la réponse suivante : on enlève les invités du titre.
    const oeuvres = partie.jeu === "rap" ? [...new Set(brutes.map(sansInvites))] : brutes;
    $("#artiste-exemple").innerHTML = dernier.source === "depart"
      ? "Point de départ" + (dernier.pseudo ? ` · choisi par ${echapper(dernier.pseudo)}` : " · tiré au hasard")
      : echapper(dernier.pseudo) + (dernier.source === "vote" && !oeuvres.length ? " · validé au vote" : "") +
        (oeuvres.length ? `<div class="oeuvres">${oeuvres.slice(0, 12).map((o) => `<span>${echapper(o)}</span>`).join("")}` +
          (oeuvres.length > 12 ? `<span class="plus">+${oeuvres.length - 12}</span>` : "") + `</div>` : "");
    }

    const qui = $("#qui-joue");
    qui.className = aMoi ? "a-toi" : "";
    qui.textContent = vote ? "Vote en cours" : aMoi ? "À toi !" : `C'est à ${joueur?.pseudo ?? "…"}`;

    const champ = $("#champ-artiste");
    if (!aMoi) { champ.disabled = true; champ.value = ""; fermerSuggestions(); }
    else if (champ.disabled && !envoiEnCours) {
      champ.disabled = false;
      const cle = partie.id + ":" + partie.version;
      if (tourVu !== cle) { tourVu = cle; champ.focus(); $("#erreur-jeu").textContent = ""; }
    }
    champ.placeholder = !aMoi ? "Attends ton tour…" : depart ? `N'importe quel ${cfg().motDepart}…` : cfg().placeholder(dernier.artiste.nom);

    const zoneVote = $("#zone-vote");
    zoneVote.classList.toggle("visible", !!vote);
    $("#zone-saisie").style.display = vote ? "none" : "";
    if (vote) {
      const votants = partie.joueurs.filter((j) => !j.elimine && j.id !== vote.par);
      const nbVotes = Object.keys(vote.votes || {}).length;
      const peutVoter = votants.some((j) => j.id === moi.id) && !(moi.id in (vote.votes || {}));
      $("#vote-question").innerHTML = `${echapper(dernier.artiste.nom)} × ${echapper(vote.artiste.nom)}<br>` +
        `<span class="vote-detail">proposé par ${echapper(vote.pseudo)} · ${echapper(cfg().sourceVide)}</span>`;
      $("#vote-boutons").style.display = peutVoter ? "" : "none";
      $("#vote-info").textContent = vote.par === moi.id ? `Vote… (${nbVotes}/${votants.length})`
        : peutVoter ? `Ça existe ? (${nbVotes}/${votants.length})` : `A voté (${nbVotes}/${votants.length})`;
    }

    $("#evenement").textContent = partie.dernier_evenement || "";
    $("#jeu-joueurs").innerHTML = partie.joueurs.map((j, i) => puce(j, { sonTour: i === partie.tour && !j.elimine })).join("");
    $("#chaine").innerHTML = [...partie.chaine].reverse().map((m) =>
      `<li>${vignette(m.artiste.image)}<div><div class="nom">${echapper(m.artiste.nom)}</div>` +
      `<div class="par">${m.source === "depart" ? "départ" + (m.pseudo ? " · " + echapper(m.pseudo) : "") : echapper(m.pseudo)}</div></div>` +
      (m.source === "vote" ? `<span class="vote">au vote</span>` : "") + `</li>`).join("");
  }

  function renduFin() {
    montrer("fin");
    const gagnant = partie.joueurs.find((j) => j.id === partie.gagnant);
    $("#fin-titre").textContent = !gagnant ? "Partie terminée" : gagnant.id === moi.id ? "Tu as gagné !" : `${gagnant.pseudo} gagne !`;
    const feats = Math.max(0, partie.chaine.length - 1);
    $("#fin-detail").textContent = `${cfg().bilan(feats)} ${partie.dernier_evenement || ""}`;
    rendreRevelation();
    BG.classementFin?.($("#fin-classement"), partie.joueurs.map((j) => ({
      id: j.id, nom: j.pseudo, moi: j.id === moi.id, rang: j.id === partie.gagnant ? 1 : 2,
      statut: j.id === partie.gagnant ? "Vainqueur" : "Éliminé",
    })), { sansScore: true });
    const hote = partie.hote === moi.id;
    $("#rejouer").style.display = hote ? "" : "none";
    $("#erreur-fin").textContent = hote ? "" : "En attente de l'hôte…";
    $("#erreur-fin").style.color = hote ? "" : "var(--gris-texte)";
  }

  // This card lives only on the final screen. The server independently checks the
  // winner, membership and final timeout before looking up any unused feature.
  async function rendreRevelation() {
    const boite = $("#fin-revelation");
    if (!boite) return;
    const restants = partie?.joueurs?.filter(j => !j.elimine) || [];
    if (!cfg().revelationFin || partie?.jeu !== "rap" || partie.statut !== "finie" ||
        restants.length !== 1 || restants[0].id !== partie.gagnant ||
        !partie.chaine.length || !String(partie.dernier_evenement || "").includes("(temps écoulé)")) {
      boite.hidden = true; revelationVue = null; return;
    }
    const cle = partie.id + ":" + partie.version;
    if (revelationVue === cle) return;
    revelationVue = cle; boite.hidden = false; boite.setAttribute("aria-busy", "true");
    boite.innerHTML = '<div class="revelation-etiquette">LE FEAT MANQUÉ</div><p class="revelation-attente">On retrouve une réponse que vous aviez sous les yeux…</p>';
    try {
      const resultat = await appel("revelation", { id: partie.id });
      if (revelationVue !== cle || partie?.statut !== "finie") return;
      if (resultat.indisponible) throw new Error("Source momentanément indisponible");
      const r = resultat.revelation;
      if (!r) {
        boite.innerHTML = '<div class="revelation-etiquette">LE FEAT MANQUÉ</div><p class="revelation-attente">Aucun autre feat vérifié trouvé parmi les artistes encore disponibles dans cette chaîne.</p>';
      } else {
        const titre = r.oeuvres?.[0] || "";
        const lien = /^https:\/\/www\.deezer\.com\/(track|search)\//.test(r.lien || "") ? r.lien : "";
        boite.innerHTML = '<div class="revelation-etiquette">MAIS OUI, IL Y AVAIT…</div>' +
          '<div class="revelation-artiste"><div class="revelation-portrait"><span>' + initiale(r.artiste.nom) + '</span>' + vignette(r.artiste.image) + '</div>' +
          '<div><p>Tu pouvais jouer</p><h2>' + echapper(r.artiste.nom) + '</h2><div class="revelation-duo">avec ' + echapper(r.avec.nom) + '</div></div></div>' +
          '<div class="revelation-morceau"><span>LE FEAT</span><strong>' + echapper(titre) + '</strong></div>' +
          (lien ? '<a class="revelation-ecouter" href="' + echapper(lien) + '" target="_blank" rel="noopener noreferrer">Écouter sur Deezer ↗</a>' : '');
        const image = boite.querySelector("img");
        if (image) image.addEventListener("error", () => image.remove(), { once:true });
      }
    } catch {
      if (revelationVue !== cle || partie?.statut !== "finie") return;
      boite.innerHTML = '<div class="revelation-etiquette">LE FEAT MANQUÉ</div><p class="revelation-attente">La réponse ne charge pas pour le moment.</p><button type="button" class="bouton leger petit" data-revelation-reessayer>Réessayer</button>';
      boite.querySelector("[data-revelation-reessayer]").addEventListener("click", () => { revelationVue = null; rendreRevelation(); });
    } finally {
      if (revelationVue === cle) boite.removeAttribute("aria-busy");
    }
  }

  // ------------------------------------------------------------ Minuteur

  setInterval(() => {
    if (!partie || partie.statut !== "en_cours" || !partie.fin_tour) return;
    const total = (partie.vote ? VOTE_SECONDES : TOUR_SECONDES) * 1000;
    const restant = new Date(partie.fin_tour).getTime() - maintenant();
    const barre = $("#barre");
    barre.style.transform = `scaleX(${Math.max(0, Math.min(1, restant / total))})`;
    barre.classList.toggle("urgent", restant < 5000);
    BG.texte("#secondes", Math.max(0, Math.ceil(restant / 1000)) + " s");
    // Temps écoulé : n'importe quel joueur prévient le serveur, qui vérifie lui-même l'heure.
    const attente = 800 + (partie.hote === moi?.id ? 0 : decalageClient);
    if (restant < -attente && tempsEnvoye !== partie.version) {
      tempsEnvoye = partie.version;
      appel("temps", { id: partie.id }).then((r) => { essaisTemps = 0; recevoir(r.partie); })
        // Échec (serveur lent) : on réessaie de moins en moins souvent (2 s, 4 s, 8 s).
        .catch(() => setTimeout(() => { tempsEnvoye = null; }, Math.min(8000, 2000 * 2 ** essaisTemps++)));
    }
  }, 200);

  // ------------------------------------------------------------ Saisie de l'artiste

  let suggestions = [];
  let choix = -1;
  let attente = null;
  let derniereRecherche = 0;
  let attenteExterne = null;
  const cacheBase = new Map();
  const normaliser = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  async function chercherDansLaBase(q) {
    const jeu = partie?.jeu ?? mode;
    const cle = jeu + ":" + normaliser(q);
    if (cacheBase.has(cle)) return cacheBase.get(cle);
    const { data, error } = await BG.sb.rpc("rechercher_noms", { p_jeu: jeu, p_q: normaliser(q), p_limite: 7 });
    if (error) throw error;
    const liste = (data || []).map((e) => ({ id: e.id, nom: e.nom, image: e.image, detail: e.detail }));
    cacheBase.set(cle, liste);
    return liste;
  }
  let envoiEnCours = false;

  function fermerSuggestions() { $("#suggestions").classList.remove("visible"); suggestions = []; choix = -1; }

  function afficherSuggestions() {
    const boite = $("#suggestions");
    if (!suggestions.length) return fermerSuggestions();
    boite.innerHTML = suggestions.map((a, i) =>
      `<div class="suggestion${i === choix ? " choisie" : ""}" data-i="${i}">${vignette(a.image)}` +
      `<div><div class="nom">${echapper(a.nom)}</div><div class="fans">${echapper(a.detail || "")}</div></div></div>`).join("");
    boite.classList.add("visible");
  }

  $("#champ-artiste").addEventListener("input", (e) => {
    clearTimeout(attente);
    const q = e.target.value.trim();
    if (q.length < 2) return fermerSuggestions();
    // 1) Notre base, interrogée directement (tolère les fautes, classe par précision puis popularité) : quasi instantané.
    // 2) Un peu plus tard, la source externe (Deezer / Wikidata) complète avec ce que la base ne connaît pas encore.
    const numero = ++derniereRecherche;
    const fusionner = (liste) => {
      if (numero !== derniereRecherche || $("#champ-artiste").disabled) return;
      const vus = new Set(suggestions.map((a) => String(a.id)));
      const avant = suggestions.length;
      suggestions = [...suggestions, ...liste.filter((a) => !vus.has(String(a.id)))].slice(0, 7);
      if (avant === 0 && suggestions.length) choix = 0;
      afficherSuggestions();
    };
    attente = setTimeout(() => {
      chercherDansLaBase(q).then((liste) => {
        if (numero !== derniereRecherche) return;
        suggestions = []; choix = -1;   // on remplace la liste précédente d'un coup (pas de clignotement)
        fusionner(liste);
      }, () => {});
    }, 60);
    clearTimeout(attenteExterne);
    attenteExterne = setTimeout(() => {
      if (numero !== derniereRecherche) return;
      appel("chercher", { q }).then((r) => fusionner(r.resultats || []), () => {});
    }, 450);
  });

  $("#champ-artiste").addEventListener("keydown", (e) => {
    if (!suggestions.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); choix = (choix + 1) % suggestions.length; afficherSuggestions(); }
    if (e.key === "ArrowUp") { e.preventDefault(); choix = (choix - 1 + suggestions.length) % suggestions.length; afficherSuggestions(); }
    if (e.key === "Enter" && choix >= 0) { e.preventDefault(); proposer(suggestions[choix]); }
    if (e.key === "Escape") fermerSuggestions();
  });

  $("#suggestions").addEventListener("mousedown", (e) => {
    const ligne = e.target.closest(".suggestion");
    if (ligne) { e.preventDefault(); proposer(suggestions[Number(ligne.dataset.i)]); }
  });

  async function proposer(artiste) {
    if (!artiste || envoiEnCours) return;
    const champ = $("#champ-artiste");
    fermerSuggestions();
    envoiEnCours = true;
    champ.value = artiste.nom;
    champ.disabled = true;
    $("#erreur-jeu").style.color = "var(--gris-texte)";
    $("#erreur-jeu").textContent = "Vérification du feat…";
    try {
      const r = await appel("jouer", { id: partie.id, artisteId: artiste.id });
      $("#erreur-jeu").textContent = "";
      envoiEnCours = false;
      recevoir(r.partie);
    } catch (err) {
      envoiEnCours = false;
      $("#erreur-jeu").style.color = "";
      $("#erreur-jeu").textContent = err.message;
      champ.value = "";
      champ.disabled = false;
      champ.focus();
      rendu();
    }
  }

  // ------------------------------------------------------------ Boutons

  function bouton(selecteur, erreur, action) {
    $(selecteur).addEventListener("click", async (e) => {
      e.preventDefault();
      const b = e.currentTarget;
      b.disabled = true;
      $(erreur).textContent = "";
      try { await action(b); } catch (err) { $(erreur).textContent = err.message; }
      finally { b.disabled = false; if (partie?.statut === "salon") renduSalon(); }
    });
  }

  // Choix du mode avant de créer la partie (pages à plusieurs modes).
  function choisirMode(m) {
    mode = m;
    document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("actif", b.dataset.mode === m));
    if (cfg().regle) $("#regle").textContent = cfg().regle;
  }
  document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => choisirMode(b.dataset.mode)));
  if (CFG.modes) choisirMode(mode);

  bouton("#creer", "#erreur-accueil", async () => suivre((await appel("creer")).partie));

  $("#form-rejoindre").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#erreur-accueil").textContent = "";
    try { suivre((await appel("rejoindre", { code: $("#champ-code").value })).partie); }
    catch (err) { $("#erreur-accueil").textContent = err.message; }
  });
  $("#champ-code").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });

  bouton("#lancer", "#erreur-salon", async () => recevoir((await appel("lancer", { id: partie.id })).partie));
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter", { id: partie.id }); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => recevoir((await appel("rejouer", { id: partie.id })).partie));

  $("#copier-lien").addEventListener("click", async (e) => {
    const lien = location.origin + location.pathname + "?code=" + partie.code;
    try { await navigator.clipboard.writeText(lien); e.target.textContent = "Lien copié !"; }
    catch { e.target.textContent = lien; }
    setTimeout(() => { e.target.textContent = "Copier le lien d'invitation"; }, 2500);
  });

  document.querySelectorAll("[data-vote]").forEach((b) => b.addEventListener("click", async () => {
    $("#erreur-jeu").textContent = "";
    try { recevoir((await appel("voter", { id: partie.id, valide: b.dataset.vote === "1" })).partie); }
    catch (err) { $("#erreur-jeu").style.color = ""; $("#erreur-jeu").textContent = err.message; }
  }));

  // ------------------------------------------------------------ Démarrage

  async function demarrer(joueur) {
    if (!joueur || moi) return;
    moi = joueur;
    const code = new URLSearchParams(location.search).get("code");
    if (!code) return montrer("accueil");
    try { suivre((await appel("rejoindre", { code })).partie); }
    catch (err) { montrer("accueil"); $("#erreur-accueil").textContent = err.message; }
  }

  montrer("accueil");
  document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
  BG.pret.then(() => demarrer(BG.joueur));
})();
