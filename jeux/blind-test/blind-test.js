// Blind Test : affichage, son et actions. Les morceaux, les réponses et les points sont gérés par la fonction serveur "blind-test".
(function () {
  const ECOUTE_MS = 20000, REVELATION_MS = 5000;
  // L'extrait Deezer dure 30 s et commence souvent par de l'instru : on saute les premières secondes
  // (4 + 20 s d'écoute + 5 s de révélation = 29 s, ça tient dans l'extrait).
  const SAUT_DEBUT = 4;
  const THEMES = { "rap-fr": "Rap FR", "rap-us": "Rap US", hits: "Hits", melange: "Mélange", "rap-fr-plus": "Rap FR+", "culture-tubes": "Culture Tubes" };
  const THEMES_PLUS = ["rap-fr-plus"];   // catégories cachées derrière « + Plus de catégories »
  let themesPlusOuverts = false;

  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());

  let moi = null, partie = null, canal = null, sondage = null;
  let tempsReelOk = false, ticSondage = 0;
  let tempsEnvoye = null;
  let essaisTemps = 0, versionEssais = null;
  const pauseTemps = (v) => { if (v !== versionEssais) { versionEssais = v; essaisTemps = 0; } return Math.min(8000, 1000 * 2 ** essaisTemps++); };
  let mesTrouvailles = { manche: 0, artiste: null, titre: null };

  // ------------------------------------------------------------ Serveur

  // Horloge calée sur le serveur : l'extrait démarre et le minuteur tombe à 0 au même moment pour tout le monde.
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
      ? BG.sb.rpc("partie_rapide", { p_jeu: "blind-test", p_action: action, p_code: donnees.code ?? null })
      : BG.sb.functions.invoke("blind-test", { body: { action, ...donnees } }));
    if (data?.maintenant) calerHorloge(data.maintenant, t0, Date.now());
    if (error) throw new Error("Connexion au serveur impossible. Réessaie.");
    if (data?.erreur) throw new Error(data.erreur);
    // Dans le salon : on réveille la fonction du jeu en avance, pour que « Lancer la partie » réponde tout de suite.
    if (action === "creer" || action === "rejoindre") BG.sb.functions.invoke("blind-test", { body: { action: "reveil" } }).catch(() => {});
    return data;
  }

  function recevoir(nouvelle) {
    if (!nouvelle) return;
    if (partie && nouvelle.id === partie.id && nouvelle.version < partie.version) return;
    const avant = partie;
    partie = nouvelle;
    if (partie.manche !== mesTrouvailles.manche || partie.statut === "salon") mesTrouvailles = { manche: partie.manche, artiste: null, titre: null };
    // Page rechargée pendant une manche : on redemande ce qu'on avait déjà trouvé.
    if (!avant && partie.statut === "manche" && partie.trouve?.[moi.id]) {
      appel("mes-trouvailles", { id: partie.id }).then((r) => {
        if (partie?.manche === mesTrouvailles.manche) { Object.assign(mesTrouvailles, r.moi); rendu(); }
      }).catch(() => {});
    }
    rendu();
  }

  function suivre(p) {
    arreterSuivi();
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.direct("partie:" + p.id, { bt_parties: (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      } })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;   // onglet caché : on ne sollicite pas le serveur pour rien
      if (tempsReelOk && ++ticSondage % 3) return;   // le direct marche : relecture de secours toutes les 12 s seulement
      const { data } = await BG.sb.from("bt_parties").select("*").eq("id", partie.id).maybeSingle();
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
    lecteur.pause();
    history.replaceState(null, "", location.pathname);
    montrer("accueil");
  }

  // ------------------------------------------------------------ Son

  const lecteur = new Audio();
  lecteur.preload = "auto";
  let sonBloque = false;
  let volume = 0.8;      // volume choisi par le joueur (le volume réel baisse pendant le fondu de fin)
  try { volume = Number(localStorage.getItem("bg_volume") ?? 0.8); } catch {}
  lecteur.volume = volume;
  let avantMuet = volume || 0.8;
  const curseur = $("#volume");
  function afficherVolume() {
    curseur.value = volume;
    curseur.style.setProperty("--rempli", Math.round(volume * 100) + "%");
    $(".volume").classList.toggle("muet", volume === 0);
    $(".volume").classList.toggle("faible", volume > 0 && volume < 0.4);
    $("#volume-icone").setAttribute("aria-label", volume === 0 ? "Remettre le son" : "Couper le son");
  }
  function changerVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    lecteur.volume = volume;
    afficherVolume();
    try { localStorage.setItem("bg_volume", String(volume)); } catch {}
  }
  curseur.addEventListener("input", (e) => { changerVolume(Number(e.target.value)); if (volume > 0) avantMuet = volume; });
  $("#volume-icone").addEventListener("click", () => {
    if (volume > 0) { avantMuet = volume; changerVolume(0); } else changerVolume(avantMuet || 0.8);
  });
  afficherVolume();

  function jouerDepuis(secondes) {
    if (Math.abs(lecteur.currentTime - secondes) > 0.4 && secondes < (lecteur.duration || 30)) {
      try { lecteur.currentTime = secondes; } catch {}
    }
    const essai = lecteur.play();
    if (essai) essai.then(() => { sonBloque = false; $("#activer-son").classList.remove("visible"); })
      .catch((e) => { if (e.name === "NotAllowedError") { sonBloque = true; $("#activer-son").classList.add("visible"); } });
  }

  // Appelé 10 fois par seconde : charge l'extrait, le lance à l'heure prévue et le garde calé sur le serveur.
  function gererSon() {
    const p = partie;
    const actif = p && (p.statut === "manche" || p.statut === "revelation") && p.extrait;
    if (!actif) { if (!lecteur.paused) lecteur.pause(); return; }
    if (lecteur.dataset.extrait !== p.extrait) {
      lecteur.dataset.extrait = p.extrait;
      lecteur.src = p.extrait;
      lecteur.load();
    }
    // La musique continue pendant la révélation et s'éteint en fondu sur la dernière seconde.
    const resteRevelation = p.statut === "revelation" ? new Date(p.fin_phase).getTime() - maintenant() : Infinity;
    if (resteRevelation <= 0) { if (!lecteur.paused) lecteur.pause(); return; }
    lecteur.volume = volume * Math.max(0, Math.min(1, resteRevelation / 1000));
    const ecoule = (maintenant() - new Date(p.debut).getTime()) / 1000;
    const depuis = ecoule + SAUT_DEBUT;
    if (ecoule < 0 || lecteur.ended || sonBloque) return;
    if (lecteur.paused) jouerDepuis(depuis);
    else if (p.statut === "manche" && Math.abs(lecteur.currentTime - depuis) > 1) jouerDepuis(depuis);
  }

  $("#activer-son").addEventListener("click", () => { sonBloque = false; gererSon(); });

  // ------------------------------------------------------------ Affichage

  const montrer = (nom) => document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));

  function puce(j, o = {}) {
    return `<div class="puce-joueur" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (o.hote ? `<span class="hote">hôte</span>` : "") + `</div>`;
  }

  function rendu() {
    if (!partie) return montrer("accueil");
    if (!partie.joueurs.some((j) => j.id === moi.id)) return quitterVue();
    if (partie.statut === "salon") return renduSalon();
    if (partie.statut === "finie") return renduFin();
    renduJeu();
  }

  function renduSalon() {
    montrer("salon");
    const hote = partie.hote === moi.id;
    const r = partie.reglages;
    $("#salon-code").textContent = partie.code;
    $("#salon-joueurs").innerHTML = partie.joueurs.map((j) => puce(j, { hote: j.id === partie.hote })).join("");
    BG.amis?.blocInviter($("#inviter-amis"), partie.code);
    document.querySelectorAll("[data-theme]").forEach((b) => { b.classList.toggle("actif", b.dataset.theme === r.theme); b.disabled = !hote; });
    // Les catégories en plus s'affichent si on les ouvre, ou si l'hôte en a choisi une.
    const plusVisibles = themesPlusOuverts || THEMES_PLUS.includes(r.theme);
    $("#choix-theme-plus").hidden = !plusVisibles;
    $("#plus-themes").textContent = plusVisibles ? "− Moins de catégories" : "+ Plus de catégories";
    $("#plus-themes").style.display = THEMES_PLUS.includes(r.theme) ? "none" : "";
    document.querySelectorAll("[data-manches]").forEach((b) => { b.classList.toggle("actif", Number(b.dataset.manches) === r.manches); b.disabled = !hote; });
    const n = partie.joueurs.length;
    $("#salon-info").textContent = !hote ? "En attente de l'hôte…"
      : n === 1 ? "Seul : mode entraînement"
      : `${n} joueurs · ${THEMES[r.theme]} · ${r.manches} manches`;
    $("#lancer").style.display = hote ? "" : "none";
  }

  function renduJeu() {
    montrer("jeu");
    const p = partie;
    const revele = p.statut === "revelation";
    const avantDebut = p.statut === "manche" && maintenant() < new Date(p.debut).getTime();
    const platine = $("#platine");
    platine.classList.toggle("revele", revele);
    $("#manche").textContent = `Manche ${p.manche} / ${p.nb_manches} · ${THEMES[p.reglages.theme] || ""}`;

    // Révélation : pochette, titre, artiste
    const derniere = p.historique[p.historique.length - 1];
    const etiquette = $("#etiquette-disque");
    if (revele && derniere) {
      etiquette.style.backgroundImage = derniere.pochette ? `url("${derniere.pochette}")` : "";
      $("#reponse-titre").textContent = derniere.titre;
      $("#reponse-artiste").textContent = derniere.artiste;
      $("#reponse-lien").href = derniere.lien || "#";
      $("#reponse-lien").style.display = derniere.lien ? "" : "none";
    } else etiquette.style.backgroundImage = "";

    // Ce que j'ai trouvé
    const mien = p.trouve?.[moi.id] || {};
    const aArtiste = mien.a != null, aTitre = mien.t != null;
    const tA = $("#t-artiste"), tT = $("#t-titre");
    tA.classList.toggle("ok", aArtiste); tT.classList.toggle("ok", aTitre);
    tA.querySelector(".val").textContent = aArtiste ? (mesTrouvailles.artiste || "Trouvé ✓") : revele && derniere ? derniere.artiste : "?";
    tT.querySelector(".val").textContent = aTitre ? (mesTrouvailles.titre || "Trouvé ✓") : revele && derniere ? derniere.titre : "?";

    // Saisie
    const fini = (aArtiste && aTitre) || mien.passe;
    const peutJouer = p.statut === "manche" && !avantDebut && !fini;
    const champ = $("#champ-reponse");
    const etaitBloque = champ.disabled;
    champ.disabled = !peutJouer;
    // « Passer » : il faut que tout le monde soit d'accord (ceux qui ont déjà tout trouvé comptent comme d'accord).
    const n = p.joueurs.length;
    const pour = p.statut === "manche" ? p.joueurs.filter((j) => { const t = p.trouve?.[j.id]; return t?.passe || (t?.a != null && t?.t != null); }).length : 0;
    const boutonPasser = $("#passer");
    boutonPasser.disabled = !(p.statut === "manche" && !avantDebut && !mien.passe && !(aArtiste && aTitre));
    boutonPasser.textContent = n === 1 ? "Passer" : mien.passe ? `Voté ${pour}/${n}` : pour ? `Passer ${pour}/${n}` : "Passer";
    boutonPasser.classList.toggle("vote-en-cours", n > 1 && pour > 0 && !mien.passe);
    champ.placeholder = revele ? "Morceau suivant…" : mien.passe ? "Passé" :
      fini ? "Bien joué !" : avantDebut ? "Prépare-toi…" : "Artiste ou titre…";
    if (peutJouer && etaitBloque) { champ.value = ""; champ.classList.remove("bon", "rate"); setTimeout(() => champ.focus(), 30); }

    $("#evenement").textContent = p.dernier_evenement || "";
    renduScores($("#scores"), p, true);
    renduMorceaux($("#morceaux"), [...p.historique].reverse());
  }

  function renduScores(zone, p, avecMarques) {
    const tries = [...p.joueurs].sort((a, b) => b.score - a.score || a.pseudo.localeCompare(b.pseudo));
    const meilleur = tries[0]?.score || 0;
    zone.innerHTML = tries.map((j) => {
      const t = (p.statut === "manche" ? p.trouve?.[j.id] : null) || {};
      const marques = !avecMarques || p.statut !== "manche" ? "" : t.passe && t.a == null && t.t == null
        ? `<span class="marques"><span class="marque passe">passe</span></span>`
        : `<span class="marques"><span class="marque${t.a != null ? " ok" : ""}">A</span><span class="marque${t.t != null ? " ok" : ""}">T</span></span>`;
      return `<div class="score${j.score === meilleur && meilleur > 0 ? " premier" : ""}" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>` +
        `<span class="nom">${echapper(j.pseudo)}${j.id === moi.id ? '<span class="moi">toi</span>' : ""}</span>${marques}` +
        `<span class="points">${j.score}</span></div>`;
    }).join("");
  }

  function renduMorceaux(zone, liste) {
    const noms = Object.fromEntries(partie.joueurs.map((j) => [j.id, j.pseudo]));
    const icone = '<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M4 2.5v11l9-5.5-9-5.5Z" fill="currentColor"/></svg>';
    zone.innerHTML = liste.map((m) => {
      const trouveurs = Object.entries(m.trouve || {}).filter(([, t]) => t.a != null || t.t != null).map(([id]) => noms[id]).filter(Boolean);
      return `<div class="morceau">${m.pochette ? `<img src="${echapper(m.pochette)}" alt="" loading="lazy">` : '<span class="sans-pochette"></span>'}` +
        `<div class="infos"><div class="titre">${echapper(m.titre)}</div><div class="artiste">${echapper(m.artiste)}</div></div>` +
        `<span class="qui${trouveurs.length ? "" : " personne"}">${trouveurs.length ? echapper(trouveurs.join(", ")) : "personne"}</span>` +
        (m.lien ? `<a class="ecouter" href="${echapper(m.lien)}" target="_blank" rel="noopener" title="Écouter sur Deezer">${icone}</a>` : "") + `</div>`;
    }).join("") || `<div class="vide">Aucun morceau pour l'instant</div>`;
  }

  function renduFin() {
    montrer("fin");
    const p = partie;
    const tries = [...p.joueurs].sort((a, b) => b.score - a.score);
    const meilleur = tries[0]?.score ?? 0;
    const solo = p.joueurs.length === 1;
    const monScore = p.joueurs.find((j) => j.id === moi.id)?.score ?? 0;
    const trouves = p.historique.filter((m) => m.trouve?.[moi.id] && (m.trouve[moi.id].a != null || m.trouve[moi.id].t != null)).length;
    $("#fin-titre").textContent = solo ? `${monScore} point${monScore > 1 ? "s" : ""}` : monScore === meilleur && meilleur > 0 ? "Tu as gagné !" : "Perdu !";
    $("#fin-detail").textContent = solo ? `${trouves}/${p.historique.length} morceaux trouvés` : p.dernier_evenement || "";
    BG.classementFin($("#podium"), p.joueurs.map((j) => ({ id: j.id, nom: j.pseudo, score: j.score, moi: j.id === moi.id })), { unite: "pt" });
    renduMorceaux($("#fin-morceaux"), p.historique);
    const hote = p.hote === moi.id;
    $("#rejouer").style.display = hote ? "" : "none";
    $("#erreur-fin").textContent = hote ? "" : "En attente de l'hôte…";
    $("#erreur-fin").style.color = hote ? "" : "var(--gris-texte)";
  }

  // ------------------------------------------------------------ Minuteur (10 fois par seconde)

  let dernierDecompte = null;
  setInterval(() => {
    gererSon();
    const p = partie;
    const platine = $("#platine");
    if (!p || !["manche", "revelation"].includes(p.statut) || !p.fin_phase) { platine.classList.remove("joue", "decompte-actif"); return; }
    const t = maintenant();
    const debut = new Date(p.debut).getTime(), fin = new Date(p.fin_phase).getTime();
    const avantDebut = p.statut === "manche" && t < debut;

    platine.classList.toggle("decompte-actif", avantDebut);
    platine.classList.toggle("joue", !avantDebut && !lecteur.paused);
    if (avantDebut) {
      const n = Math.ceil((debut - t) / 1000);
      if (n !== dernierDecompte) {
        dernierDecompte = n;
        const d = $("#decompte");
        d.textContent = n;
        d.classList.remove("tic"); void d.offsetWidth; d.classList.add("tic");   // une animation par chiffre, synchro avec le changement
      }
    } else if (dernierDecompte !== null) { dernierDecompte = null; renduJeu(); }   // fin du décompte : on débloque la saisie

    const total = p.statut === "manche" ? ECOUTE_MS : REVELATION_MS;
    const restant = avantDebut ? total : fin - t;
    $("#barre").style.transform = `scaleX(${Math.max(0, Math.min(1, restant / total))})`;
    $("#barre").classList.toggle("urgent", p.statut === "manche" && restant < 5000);
    BG.texte("#secondes", Math.max(0, Math.ceil(restant / 1000)) + " s");
    BG.texte("#phase", p.statut === "revelation" ? (p.manche < p.nb_manches ? "Morceau suivant…" : "Résultats…")
      : avantDebut ? "Écoute bien…" : "Trouve l'artiste et le titre !");

    // Temps écoulé : on demande la suite au serveur. S'il répond que c'est trop tôt (horloges un peu décalées)
    // ou si la demande échoue, on redemande une seconde plus tard, jusqu'à ce que la partie avance.
    // L'hôte demande la suite en premier ; les autres attendent un peu (la mise à jour arrive en direct entre-temps),
    // pour ne pas envoyer tous la même demande au même instant.
    const delaiSuite = p.hote === moi?.id ? 300 : 1100 + ((moi?.id || "").charCodeAt(0) % 5) * 150;
    if (t > fin + delaiSuite && tempsEnvoye !== p.version) {
      const version = p.version;
      tempsEnvoye = version;
      // Si le serveur rame, les relances s'espacent (1 s, 2 s, 4 s, 8 s).
      appel("temps", { id: p.id })
        .then((r) => { recevoir(r.partie); if (!r.partie || r.partie.version === version) setTimeout(() => { if (tempsEnvoye === version) tempsEnvoye = null; }, pauseTemps(version)); })
        .catch(() => setTimeout(() => { if (tempsEnvoye === version) tempsEnvoye = null; }, pauseTemps(version)));
    }
  }, 100);

  // ------------------------------------------------------------ Actions

  function erreurJeu(message) { $("#erreur-jeu").textContent = message || ""; }

  function afficherGain(n) {
    const champ = $("#champ-reponse").getBoundingClientRect();
    const g = document.createElement("div");
    g.className = "gain"; g.textContent = "+" + n;
    g.style.left = champ.right - 70 + "px"; g.style.top = champ.top - 10 + "px";
    document.body.appendChild(g);
    setTimeout(() => g.remove(), 1200);
  }

  $("#zone-reponse").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#champ-reponse");
    const texte = champ.value.trim();
    if (!texte || champ.dataset.envoi) return;
    champ.dataset.envoi = "1"; erreurJeu("");
    champ.classList.remove("bon", "rate");
    const manche = partie.manche;
    try {
      const r = await appel("proposer", { id: partie.id, texte });
      if (manche === mesTrouvailles.manche) {
        if (r.moi?.artiste) mesTrouvailles.artiste = r.moi.artiste;
        if (r.moi?.titre) mesTrouvailles.titre = r.moi.titre;
      }
      void champ.offsetWidth;
      if (r.gains) { champ.classList.add("bon"); afficherGain(r.gains); champ.value = ""; if (r.message) erreurJeu(r.message); }
      else if (r.rate) { champ.classList.add("rate"); champ.select(); if (r.message) erreurJeu(r.message); }
      else { champ.value = ""; erreurJeu("Déjà trouvé : cherche l'autre réponse !"); }
      recevoir(r.partie);
    } catch (err) { erreurJeu(err.message); }
    finally { delete champ.dataset.envoi; }
  });
  $("#champ-reponse").addEventListener("input", (e) => e.target.classList.remove("rate"));

  $("#passer").addEventListener("click", async (e) => {
    e.currentTarget.disabled = true; erreurJeu("");
    try { recevoir((await appel("passer", { id: partie.id })).partie); } catch (err) { erreurJeu(err.message); rendu(); }
  });

  function bouton(sel, zoneErreur, action, texteAttente) {
    $(sel).addEventListener("click", async (e) => {
      e.preventDefault();
      const b = e.currentTarget, texte = b.textContent;
      b.disabled = true; $(zoneErreur).textContent = "";
      if (texteAttente) b.textContent = texteAttente;
      try { await action(); } catch (err) { $(zoneErreur).textContent = err.message; }
      finally { b.disabled = false; b.textContent = texte; if (partie?.statut === "salon") renduSalon(); }
    });
  }
  bouton("#creer", "#erreur-accueil", async () => suivre((await appel("creer")).partie));
  bouton("#lancer", "#erreur-salon", async () => recevoir((await appel("lancer", { id: partie.id })).partie), "Préparation des morceaux…");
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter", { id: partie.id }); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => recevoir((await appel("rejouer", { id: partie.id })).partie));

  async function reglage(changement) {
    $("#erreur-salon").textContent = "";
    try { recevoir((await appel("reglages", { id: partie.id, ...changement })).partie); }
    catch (err) { $("#erreur-salon").textContent = err.message; }
  }
  document.querySelectorAll("[data-theme]").forEach((b) => b.addEventListener("click", () => reglage({ theme: b.dataset.theme })));
  $("#plus-themes").addEventListener("click", () => {
    themesPlusOuverts = !themesPlusOuverts;
    $("#choix-theme-plus").hidden = !themesPlusOuverts;
    $("#plus-themes").textContent = themesPlusOuverts ? "− Moins de catégories" : "+ Plus de catégories";
  });
  document.querySelectorAll("[data-manches]").forEach((b) => b.addEventListener("click", () => reglage({ manches: Number(b.dataset.manches) })));

  $("#form-rejoindre").addEventListener("submit", async (e) => {
    e.preventDefault(); $("#erreur-accueil").textContent = "";
    try { suivre((await appel("rejoindre", { code: $("#champ-code").value })).partie); }
    catch (err) { $("#erreur-accueil").textContent = err.message; }
  });
  $("#champ-code").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });

  $("#copier-lien").addEventListener("click", async (e) => {
    const lien = location.origin + location.pathname + "?code=" + partie.code;
    try { await navigator.clipboard.writeText(lien); e.target.textContent = "Lien copié !"; } catch { e.target.textContent = lien; }
    setTimeout(() => { e.target.textContent = "Copier le lien d'invitation"; }, 2500);
  });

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

  // Pour vérifier l'affichage sans serveur (aperçus) : BG.blindTest.apercu(joueur, partie)
  BG.blindTest = { apercu: (j, p) => { moi = j; partie = null; recevoir(p); } };
})();
