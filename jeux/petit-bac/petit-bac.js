// Petit Bac Express : affichage et actions. Les règles, les réponses cachées et les points sont gérés par la
// fonction SQL public.petit_bac(action, code, options).
(function () {
  // Catégories proposées dans le salon, rangées par thème. L'hôte coche celles qu'il veut et peut ajouter les siennes.
  const THEMES = [
    ["Les classiques", ["Prénom", "Nom de famille", "Ville", "Pays", "Ville ou pays", "Capitale", "Animal", "Fruit ou légume", "Métier", "Objet",
      "Couleur", "Sport", "Marque", "Partie du corps", "Vêtement", "Moyen de transport", "Instrument de musique", "Fleur ou plante", "Boisson", "Bouffe"]],
    ["Ciné, musique, stars", ["Film", "Série", "Film ou série", "Dessin animé", "Acteur ou actrice", "Chanteur ou chanteuse", "Rappeur", "Rappeur US",
      "Groupe de musique", "Titre de chanson", "Célébrité", "Personnage historique", "Super-héros ou méchant", "Personnage de Disney", "Livre ou BD"]],
    ["Geek", ["Perso de manga", "Anime", "Jeu vidéo", "Perso de jeu vidéo", "Pokémon", "Champion LoL", "YouTubeur ou streamer", "Appli ou site web",
      "Perso de Harry Potter", "Perso de Game of Thrones", "Perso des Simpson"]],
    ["Sport", ["Footballeur", "Club de foot", "Sportif (pas foot)", "Basketteur", "Marque de voiture", "Pilote de F1"]],
    ["Pour rigoler", ["Un truc dans une chambre", "Un truc dans une cuisine", "Un truc qu'on emmène à la plage", "Insulte gentille",
      "Excuse pour être en retard", "Un truc qui pue", "Un cadeau nul", "Nom de chien", "Mot en anglais", "Un truc qu'on dit à sa mère",
      "Une raison de quitter quelqu'un", "Un truc qui fait peur", "Une phobie"]],
  ];
  const PROPOSEES = new Set(THEMES.flatMap(([, liste]) => liste));
  // Une couleur par case de la feuille (même palette que la roue).
  const TEINTES = ["#FFB800", "#FF6B4A", "#FF4F9A", "#8E5BFF", "#2E6BFF", "#12B5A6", "#5BC236"];
  const GRACE_MS = 1600;

  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());
  const simple = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]/g, "");
  const sansArticle = (t) => simple(String(t || "").toLowerCase().trim().replace(/^(les |le |la |l'|l’|un |une |des |the )/, ""));
  const bonneLettre = (t, l) => !!simple(t) && (simple(t)[0] === l.toLowerCase() || sansArticle(t)[0] === l.toLowerCase());

  let moi = null, partie = null, canal = null, sondage = null;
  let tempsReelOk = false, ticSondage = 0;
  let toutesVisibles = false;   // salon : toutes les catégories affichées, ou seulement les classiques
  let tempsEnvoye = null, feuilleDe = null, minuteurSauvegarde = null, dernierEnvoi = "";
  let essaisTemps = 0;
  const DECALAGE_CLIENT = 1200 + Math.random() * 1000;   // l'hôte prévient le serveur en premier

  // ------------------------------------------------------------ Serveur

  let decalage = 0, meilleurAllerRetour = Infinity;
  const maintenant = () => Date.now() + decalage;

  async function appel(action, options = {}, code = partie?.code) {
    if (!moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
    const t0 = Date.now();
    const { data, error } = await BG.sb.rpc("petit_bac", { action, p_code: code ?? null, options });
    const t1 = Date.now();
    if (error) throw new Error(error.message || "Connexion au serveur impossible. Réessaie.");
    // La partie vient d'être modifiée : maj_le est l'heure du serveur, on cale notre horloge dessus.
    if (data?.maj_le && t1 - t0 < meilleurAllerRetour && (!partie || data.version > partie.version)) {
      meilleurAllerRetour = t1 - t0; decalage = new Date(data.maj_le).getTime() - (t0 + t1) / 2;
    }
    return data;
  }

  function recevoir(nouvelle) {
    if (!nouvelle || !nouvelle.id) return;
    if (partie && nouvelle.id === partie.id && nouvelle.version < partie.version) return;
    partie = nouvelle;
    rendu();
  }

  function suivre(p) {
    arreterSuivi();
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.direct("partie:" + p.id, { pb_parties: (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      } })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;   // onglet caché : on ne sollicite pas le serveur pour rien
      if (tempsReelOk && ++ticSondage % 3) return;   // le direct marche : relecture de secours toutes les 12 s seulement
      const { data } = await BG.sb.from("pb_parties").select("*").eq("id", partie.id).maybeSingle();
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
    partie = null; feuilleDe = null;
    history.replaceState(null, "", location.pathname);
    montrer("accueil");
  }

  // ------------------------------------------------------------ Affichage

  const montrer = (nom) => document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
  const pseudo = (id) => partie?.joueurs.find((j) => j.id === id)?.pseudo || "?";

  function rendu() {
    if (!partie) return montrer("accueil");
    if (!partie.joueurs.some((j) => j.id === moi.id)) return quitterVue();
    if (partie.statut === "salon") return renduSalon();
    if (partie.statut === "finie") return renduFin();
    renduJeu();
  }

  // ---------- Salon
  function renduSalon() {
    montrer("salon");
    const hote = partie.hote === moi.id;
    const r = partie.reglages || {};
    $("#salon-code").textContent = partie.code;
    $("#salon-joueurs").innerHTML = partie.joueurs.map((j) => `<div class="puce-joueur" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (j.id === partie.hote ? `<span class="hote">hôte</span>` : "") + `</div>`).join("");
    BG.amis?.blocInviter($("#inviter-amis"), partie.code);

    const pastilles = (zone, valeurs, actuelle, cle, texte = (v) => v) => {
      $(zone).innerHTML = valeurs.map((v) =>
        `<button type="button" class="pastille${actuelle === v ? " actif" : ""}" data-cle="${cle}" data-v="${v}" ${hote ? "" : "disabled"}>${texte(v)}</button>`).join("");
    };
    pastilles("#reglage-manches", [3, 5, 8, 10], r.manches ?? 5, "manches");
    pastilles("#reglage-secondes", [60, 90, 120, 180], r.secondes ?? 60, "secondes", (v) => v + " s");
    pastilles("#reglage-par-manche", [5, 8, 0], r.par_manche ?? 5, "par_manche", (v) => (v ? v : "Toutes"));
    pastilles("#reglage-difficiles", [false, true], !!r.difficiles, "difficiles", (v) => (v ? "Oui" : "Non"));

    const choisies = new Set(r.categories || []);
    // Par défaut on ne montre que les classiques (et les catégories déjà cochées ailleurs) ; « + Plus de catégories » ouvre le reste.
    const autres = [...choisies].filter((c) => !PROPOSEES.has(c));
    const [classiques, ...reste] = THEMES;
    const cocheesAilleurs = reste.flatMap(([, liste]) => liste).filter((c) => choisies.has(c)).concat(autres);
    const puce = (c) => `<button type="button" class="categorie${choisies.has(c) ? " actif" : ""}" data-categorie="${echapper(c)}" ${hote ? "" : "disabled"}>${echapper(c)}</button>`;
    const groupe = (theme, liste) => `<div class="theme-cat"><div class="nom-theme">${echapper(theme)}</div><div class="categories">${liste.map(puce).join("")}</div></div>`;
    let html = groupe(classiques[0], classiques[1]);
    if (toutesVisibles) html += reste.map(([theme, liste]) => groupe(theme, liste)).join("") + (autres.length ? groupe("Autres", autres) : "");
    else if (cocheesAilleurs.length) html += groupe("Aussi choisies", cocheesAilleurs);
    html += `<button type="button" class="plus-categories" id="plus-categories">${toutesVisibles ? "− Moins de catégories" : "+ Plus de catégories"}</button>`;
    $("#reglage-categories").innerHTML = html;
    const perso = r.perso || [];
    const total = choisies.size + perso.length;
    const parManche = r.par_manche ?? 5;
    $("#nb-categories").textContent = `· ${total}` + (parManche && parManche < total ? ` (${parManche} par manche)` : "");
    $("#reglage-perso").innerHTML = (perso.length ? perso.map((c, i) =>
      `<span class="categorie actif perso-puce">${echapper(c)}${hote ? `<button type="button" class="retirer-perso" data-i="${i}" aria-label="Retirer ${echapper(c)}">×</button>` : ""}</span>`).join("")
      : `<span class="vide">${"Aucune"}</span>`);
    $("#form-perso").style.display = hote ? "" : "none";
    $("#bloc-perso").style.display = hote || perso.length ? "" : "none";
    $("#regle-temps").textContent = `${r.secondes ?? 60} s`;

    const n = partie.joueurs.length;
    $("#salon-info").textContent = !hote ? "En attente de l'hôte…"
      : n === 1 ? "Seul : mode entraînement" : `${n} joueurs`;
    $("#lancer").style.display = hote ? "" : "none";
  }

  async function configurer(changements) {
    const r = partie.reglages || {};
    const options = { manches: r.manches, secondes: r.secondes, par_manche: r.par_manche, difficiles: r.difficiles,
      categories: r.categories, perso: r.perso, ...changements };
    $("#erreur-salon").textContent = "";
    try { recevoir(await appel("configurer", options)); } catch (err) { $("#erreur-salon").textContent = err.message; renduSalon(); }
  }
  for (const zone of ["#reglage-manches", "#reglage-secondes", "#reglage-par-manche", "#reglage-difficiles"]) {
    $(zone).addEventListener("click", (e) => {
      const b = e.target.closest("[data-cle]"); if (!b || b.disabled) return;
      const v = b.dataset.cle === "difficiles" ? b.dataset.v === "true" : Number(b.dataset.v);
      configurer({ [b.dataset.cle]: v });
    });
  }
  $("#reglage-categories").addEventListener("click", (e) => {
    if (e.target.closest("#plus-categories")) { toutesVisibles = !toutesVisibles; renduSalon(); return; }
    const b = e.target.closest("[data-categorie]"); if (!b || b.disabled) return;
    const liste = [...(partie.reglages?.categories || [])];
    const i = liste.indexOf(b.dataset.categorie);
    if (i >= 0) liste.splice(i, 1); else liste.push(b.dataset.categorie);
    b.classList.toggle("actif", i < 0);   // tout de suite à l'écran, sans attendre le serveur
    configurer({ categories: liste });
  });
  $("#form-perso").addEventListener("submit", (e) => {
    e.preventDefault();
    const champ = $("#champ-perso"), v = champ.value.trim().replace(/\s+/g, " ");
    if (v.length < 2) return;
    const perso = partie.reglages?.perso || [];
    if (perso.length >= 12) { $("#erreur-salon").textContent = "12 catégories perso au maximum."; return; }
    if (perso.some((c) => c.toLowerCase() === v.toLowerCase())) { champ.value = ""; return; }
    champ.value = "";
    configurer({ perso: [...perso, v] });
  });
  $("#reglage-perso").addEventListener("click", (e) => {
    const b = e.target.closest(".retirer-perso"); if (!b) return;
    const perso = [...(partie.reglages?.perso || [])];
    perso.splice(Number(b.dataset.i), 1);
    configurer({ perso });
  });

  // ---------- Partie
  function cleFeuille() { return `pb:${partie.id}:${partie.manche}`; }
  function mesReponses() { return [...document.querySelectorAll("#feuille input")].map((i) => i.value); }

  // Pendant la roue, la lettre de la manche ne doit se voir nulle part.
  const tirageEnCours = () => partie?.statut === "ecriture" && partie.debut && maintenant() < new Date(partie.debut).getTime();
  function preparerFeuille() {
    const cle = cleFeuille();
    if (feuilleDe === cle) return;
    feuilleDe = cle; dernierEnvoi = "";
    let gardees = [];
    try { gardees = JSON.parse(sessionStorage.getItem(cle) || "[]"); } catch {}
    $("#feuille").innerHTML = partie.categories.map((c, i) =>
      `<label class="case" style="--c:${TEINTES[i % TEINTES.length]}"><span class="nom-cat"><b>${i + 1}</b>${echapper(c)}</span>` +
      `<input data-i="${i}" maxlength="40" spellcheck="false" autocapitalize="words" placeholder="${echapper(tirageEnCours() ? "?" : (partie.lettre || ""))}…" value="${echapper(gardees[i] || "")}"><i class="ok" aria-hidden="true"></i></label>`).join("");
    marquerCases();
  }

  function marquerCases() {
    if (!partie?.lettre) return;
    document.querySelectorAll("#feuille .case").forEach((c) => {
      const v = c.querySelector("input").value;
      c.classList.toggle("remplie", !!v.trim() && bonneLettre(v, partie.lettre));
      c.classList.toggle("fausse", !!v.trim() && !bonneLettre(v, partie.lettre));
    });
  }

  function sauvegarder(immediat = false) {
    clearTimeout(minuteurSauvegarde);
    const envoyer = async () => {
      if (!partie || partie.statut !== "ecriture") return;
      const reps = mesReponses();
      const texte = JSON.stringify(reps);
      if (texte === dernierEnvoi) return;
      dernierEnvoi = texte;
      try { const p = await appel("ecrire", { reponses: reps }); if (p?.version > partie.version) recevoir(p); }
      catch (err) { dernierEnvoi = ""; }
    };
    if (immediat) envoyer(); else minuteurSauvegarde = setTimeout(envoyer, 600);
  }

  $("#feuille").addEventListener("input", () => {
    try { sessionStorage.setItem(cleFeuille(), JSON.stringify(mesReponses())); } catch {}
    marquerCases(); majBoutonStop(); sauvegarder();
  });
  $("#feuille").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const champs = [...document.querySelectorAll("#feuille input")];
    const i = champs.indexOf(e.target);
    if (i >= 0 && i < champs.length - 1) champs[i + 1].focus(); else if (!$("#stop").disabled) direStop();
  });

  function majBoutonStop() {
    const p = partie;
    const ecrire = p?.statut === "ecriture" && maintenant() >= new Date(p.debut).getTime() && maintenant() < new Date(p.fin_phase).getTime();
    const plein = mesReponses().length > 0 && mesReponses().every((v) => v.trim() && bonneLettre(v, p.lettre));
    $("#stop").disabled = !ecrire || !!p.stop_par || !plein;
  }

  async function direStop() {
    $("#erreur-jeu").textContent = "";
    $("#stop").disabled = true;
    try { recevoir(await appel("stop", { reponses: mesReponses() })); }
    catch (err) { $("#erreur-jeu").textContent = err.message; majBoutonStop(); }
  }
  $("#stop").addEventListener("click", direStop);

  function renduJeu() {
    montrer("jeu");
    const p = partie;
    const vue = $("#vue-jeu");
    vue.dataset.statut = p.statut;
    $("#titre-manche").textContent = `Manche ${p.manche}/${p.reglages?.manches || 5}`;
    if (!(p.statut === "ecriture" && maintenant() < new Date(p.debut).getTime())) $("#lettre span").textContent = p.lettre || "?";
    $("#erreur-jeu").textContent = "";
    $("#evenement").textContent = p.dernier_evenement || "";
    $("#lettres-jouees").innerHTML = (p.lettres_jouees || []).map((l) => `<span class="${l === p.lettre ? "actuelle" : ""}">${l}</span>`).join("");

    // Scores, avec qui a tout rempli pendant l'écriture et qui a fini de vérifier pendant le vote.
    const fini = new Set(p.ont_fini || []);
    const points = p.resultat?.points || {};
    $("#scores").innerHTML = [...p.joueurs].sort((a, b) => b.score - a.score).map((j, i) =>
      `<div class="ligne-score${j.id === moi.id ? " moi" : ""}" data-joueur="${j.id}"><span class="rang">${i + 1}</span><span class="initiale">${initiale(j.pseudo)}</span>` +
      `<span class="nom">${echapper(j.pseudo)}${j.id === moi.id ? " <small>toi</small>" : ""}</span>` +
      (p.statut === "ecriture" && fini.has(j.id) ? `<span class="badge-fini">fini</span>` : "") +
      (p.statut === "vote" && fini.has(j.id) ? `<span class="badge-fini">✓</span>` : "") +
      (p.statut === "resultats" ? `<span class="gain">+${points[j.id] || 0}</span>` : "") +
      (p.stop_par === j.id && p.statut !== "resultats" ? `<span class="badge-stop">STOP</span>` : "") +
      `<b>${j.score}</b></div>`).join("");

    if (p.statut === "ecriture") {
      preparerFeuille();
      $("#consigne").textContent = "";
      majBoutonStop();
    } else {
      feuilleDe = null;
    }
    if (p.statut === "vote") renduRevue();
    if (p.statut === "resultats") renduResultat();
  }

  function renduRevue() {
    const p = partie;
    const n = p.joueurs.length;
    $("#consigne").textContent = n > 1 ? "✕ pour refuser une réponse (majorité)" : "";
    $("#revue").innerHTML = (p.revue || []).map((cat, ci) => `<div class="revue-cat"><div class="nom-cat">${echapper(cat.nom)}</div>` +
      cat.reponses.map((r) => {
        const contre = p.contestations?.[`${ci}:${r.j}`] || [];
        const refusee = contre.length * 2 > n - 1;
        const etat = !r.r ? "vide" : !r.lettre ? "hors-lettre" : refusee ? "refusee" : "";
        const moiContre = contre.includes(moi.id);
        const peutContester = n > 1 && r.r && r.lettre && r.j !== moi.id;
        return `<div class="revue-ligne ${etat}${r.j === moi.id ? " mienne" : ""}">` +
          `<span class="qui">${echapper(pseudo(r.j))}</span><span class="rep">${r.r ? echapper(r.r) : "—"}</span>` +
          (etat === "hors-lettre" ? `<span class="motif">mauvaise lettre</span>` : "") +
          (peutContester ? `<button type="button" class="contester${moiContre ? " actif" : ""}" data-cat="${ci}" data-joueur="${r.j}" title="${moiContre ? "Annuler mon refus" : "Refuser cette réponse"}" aria-label="Refuser"><span class="x">✕</span>${contre.length ? `<span class="nb">${contre.length}</span>` : ""}</button>`
            : contre.length ? `<span class="motif">✕ ${contre.length}</span>` : "") + `</div>`;
      }).join("") + `</div>`).join("");
    const fini = (p.ont_fini || []).includes(moi.id);
    $("#pret").disabled = fini;
    const nbValides = (p.ont_fini || []).length, nbJoueurs = (p.joueurs || []).length;
    $("#pret").textContent = fini ? `En attente des autres… (${nbValides}/${nbJoueurs})` : `Valider (${nbValides}/${nbJoueurs} ont validé)`;
  }

  $("#revue").addEventListener("click", async (e) => {
    const b = e.target.closest(".contester"); if (!b) return;
    b.disabled = true;
    try { recevoir(await appel("contester", { cat: Number(b.dataset.cat), joueur: b.dataset.joueur })); }
    catch (err) { $("#erreur-jeu").textContent = err.message; b.disabled = false; }
  });
  $("#pret").addEventListener("click", async () => {
    $("#pret").disabled = true;
    try { recevoir(await appel("pret")); } catch (err) { $("#erreur-jeu").textContent = err.message; $("#pret").disabled = false; }
  });

  function renduResultat() {
    const p = partie, r = p.resultat || {};
    const mes = r.points?.[moi.id] || 0;
    $("#consigne").textContent = p.manche >= (p.reglages?.manches || 5) ? "Dernière manche !" : "";
    const refus = new Set((r.refusees || []).map((x) => `${x.cat}:${x.j}`));
    const pts = {}; for (const d of r.details || []) pts[`${d.cat}:${d.j}`] = d.pts;
    const htmlResultat = `<div class="gros-gain">+${mes}<small>point${mes > 1 ? "s" : ""} pour toi</small></div>` +
      (r.stop ? `<div class="info-stop">${echapper(pseudo(r.stop))} a dit STOP : ${r.stop_bonus ? "+1 bonus 🎯" : "pas de bonus (réponse refusée)"}</div>` : "") +
      `<div class="mes-cases">` + (p.revue || []).map((cat, ci) => {
        const mienne = cat.reponses.find((x) => x.j === moi.id) || {};
        const cle = `${ci}:${moi.id}`;
        const v = pts[cle];
        const motif = !mienne.r ? "vide" : !mienne.lettre ? "mauvaise lettre" : refus.has(cle) ? "refusée" : v === 1 ? "doublon" : "unique";
        return `<div class="ma-case ${v ? "" : "zero"}"><span class="nom-cat">${echapper(cat.nom)}</span><span class="rep">${mienne.r ? echapper(mienne.r) : "—"}</span>` +
          `<span class="motif">${motif}</span><b>+${v || 0}</b></div>`;
      }).join("") + `</div>`;
    // On ne réécrit le bloc que s'il change : sinon l'animation du « +17 » repart à chaque mise à jour.
    if ($("#resultat-manche").dataset.html !== htmlResultat) { $("#resultat-manche").dataset.html = htmlResultat; $("#resultat-manche").innerHTML = htmlResultat; }
  }

  // ---------- Fin
  function renduFin() {
    montrer("fin");
    const p = partie;
    const classes = [...p.joueurs].sort((a, b) => b.score - a.score);
    const gagnants = classes.filter((j) => j.gagne);
    $("#fin-titre").textContent = p.joueurs.length === 1 ? `${classes[0].score} points` :
      gagnants.length === 1 ? `${gagnants[0].pseudo} gagne !` : gagnants.length ? `Égalité !` : "Partie terminée";
    const nbM = p.historique?.length || 0;
    $("#fin-detail").textContent = `${nbM} manche${nbM > 1 ? "s" : ""} · lettres ${(p.lettres_jouees || []).join(", ")}`;
    BG.classementFin($("#fin-classement"), p.joueurs.map((j) => ({ id: j.id, nom: j.pseudo, score: j.score, moi: j.id === moi.id })), { unite: "pt" });
    // Meilleure trouvaille : une réponse unique (2 points), jamais contestée, la plus longue de la partie.
    let top = null;
    for (const h of p.historique || []) {
      const pts = {}; for (const d of h.resultat?.details || []) pts[`${d.cat}:${d.j}`] = d.pts;
      (h.revue || []).forEach((cat, ci) => cat.reponses.forEach((r) => {
        if (pts[`${ci}:${r.j}`] === 2 && (!top || r.r.length > top.r.length)) top = { r: r.r, j: r.j, cat: cat.nom, lettre: h.lettre };
      }));
    }
    $("#fin-trouvaille").innerHTML = top
      ? `<div class="petit-titre">Meilleure trouvaille</div><div class="trouvaille-carte"><b>${echapper(top.r)}</b><span>${echapper(top.cat)} en ${top.lettre} · ${echapper(pseudo(top.j))}</span></div>` : "";
    $("#rejouer").style.display = p.hote === moi.id ? "" : "none";
  }


  // ------------------------------------------------------------ La roue des lettres (début de manche)

  const LETTRES_ROUE = "ABCDEFGHIJLMNOPRSTUV";
  const roue = { cle: null, depart: 0, fin: 0, angle: 0, segment: -1, finie: false };
  let audio = null;
  function son(freq, duree, type = "square", volume = 0.05) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime;
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(volume, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + duree);
      o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + duree + 0.02);
    } catch { /* pas de son, tant pis */ }
  }
  // Le navigateur n'autorise le son qu'après un premier clic : on prépare l'audio dès qu'on touche la page.
  document.addEventListener("pointerdown", () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {} }, { once: true });

  function lancerRoue(p, debut) {
    const cle = `${p.id}:${p.manche}`;
    if (roue.cle === cle) return;
    const lettres = (LETTRES_ROUE + (p.reglages?.difficiles ? "KQWXYZ" : "")).split("").sort();
    const n = lettres.length, pas = 360 / n;
    const cible = Math.max(0, lettres.indexOf(p.lettre));
    Object.assign(roue, { cle, n, pas, depart: maintenant(), fin: Math.max(maintenant() + 900, debut - 450), segment: -1, finie: false,
      angle: -(cible * pas) - 360 * 5 });
    const couleurs = lettres.map((_, i) => TEINTES[i % TEINTES.length]);
    const degrade = couleurs.map((c, i) => `${c} ${i * pas}deg ${(i + 1) * pas}deg`).join(", ");
    const voile = $("#roue-voile");
    voile.innerHTML = `<div class="roue-boite"><div class="roue-titre">Manche ${p.manche} · tirage de la lettre</div>` +
      `<div class="roue-cadre"><div class="roue-fleche"></div><div class="roue" id="roue" style="background:conic-gradient(from ${-pas / 2}deg, ${degrade})">` +
      lettres.map((l, i) => `<span style="transform:translate(-50%,-50%) rotate(${i * pas}deg) translateY(-118px)">${l}</span>`).join("") +
      `</div><div class="roue-centre" id="roue-centre">?</div></div></div>`;
    voile.classList.add("visible");
    requestAnimationFrame(tournerRoue);
  }

  function tournerRoue() {
    if (!roue.cle) return;
    const el = $("#roue");
    if (!el) return;
    const t = maintenant();
    const prog = Math.min(1, (t - roue.depart) / (roue.fin - roue.depart));
    const facile = 1 - Math.pow(1 - prog, 4);           // part vite, ralentit doucement
    const angle = roue.angle * facile;
    el.style.transform = `rotate(${angle}deg)`;
    // Un « tic » à chaque lettre qui passe sous la flèche
    const segment = Math.floor((-angle + roue.pas / 2) / roue.pas);
    if (segment !== roue.segment) { if (roue.segment !== -1) son(1700, 0.025, "square", 0.035); roue.segment = segment; }
    if (prog >= 1 && !roue.finie) {
      roue.finie = true;
      const centre = $("#roue-centre");
      centre.textContent = partie?.lettre || "?";
      centre.classList.add("trouvee");
      son(660, 0.16, "triangle", 0.12); setTimeout(() => son(990, 0.3, "triangle", 0.12), 110);
    }
    if (prog < 1) requestAnimationFrame(tournerRoue);
  }

  function fermerRoue() {
    roue.cle = null;
    const voile = $("#roue-voile");
    voile.classList.remove("visible");
    setTimeout(() => { if (!roue.cle) voile.innerHTML = ""; }, 400);
  }

  // ------------------------------------------------------------ Chrono

  setInterval(() => {
    const p = partie;
    if (!p || !["ecriture", "vote", "resultats"].includes(p.statut) || !p.fin_phase) return;
    const t = maintenant();
    const fin = new Date(p.fin_phase).getTime();
    const debut = p.statut === "ecriture" ? new Date(p.debut).getTime() : null;
    const lettre = $("#lettre");

    if (p.statut === "ecriture" && t < debut) {
      lancerRoue(p, debut);
      $("#lettre span").textContent = "?";
      $("#alerte-stop").textContent = ""; $("#alerte-stop").classList.remove("visible");
      document.querySelectorAll("#feuille input").forEach((i) => { i.placeholder = "?…"; });
      $("#phase").textContent = "Tirage de la lettre…";
      $("#secondes").textContent = "";
      $("#barre").style.width = "100%";
      document.querySelectorAll("#feuille input").forEach((i) => { i.disabled = true; });
      $("#stop").disabled = true;
      return;
    }
    if (roue.cle) fermerRoue();
    if (lettre.dataset.lettre !== p.lettre) {
      lettre.dataset.lettre = p.lettre || "";
      lettre.querySelector("span").textContent = p.lettre || "?";
      document.querySelectorAll("#feuille input").forEach((i) => { i.placeholder = `${p.lettre || ""}…`; });
      lettre.classList.remove("tombe"); void lettre.offsetWidth; lettre.classList.add("tombe");
      const premier = document.querySelector("#feuille input");
      document.querySelectorAll("#feuille input").forEach((i) => { i.disabled = false; });
      premier?.focus();
    }

    const reste = Math.max(0, fin - t);
    const nbCat = (p.categories || []).length || 5;
    const total = p.statut === "ecriture" ? (p.stop_par ? 3000 : (p.reglages?.secondes || 60) * 1000) : p.statut === "vote" ? Math.min(180, 50 + 8 * nbCat) * 1000 : 8000;
    $("#barre").style.width = Math.min(100, (reste / total) * 100) + "%";
    $("#barre").classList.toggle("urgent", p.statut === "ecriture" && (reste < 10000 || !!p.stop_par));
    $("#secondes").textContent = Math.ceil(reste / 1000) + " s";
    $("#phase").textContent = p.statut === "ecriture" ? (p.stop_par ? "STOP !" : "À vos stylos !")
      : p.statut === "vote" ? "Vérification" : "Résultats";

    if (p.statut === "ecriture") {
      const fige = t >= fin;
      document.querySelectorAll("#feuille input").forEach((i) => { i.disabled = fige; });
      if (fige && !$("#feuille").classList.contains("fige")) { $("#feuille").classList.add("fige"); sauvegarder(true); }
      if (!fige) $("#feuille").classList.remove("fige");
      $("#alerte-stop").textContent = p.stop_par ? `${p.stop_par === moi.id ? "Tu as" : pseudo(p.stop_par) + " a"} dit STOP !` : "";
      $("#alerte-stop").classList.toggle("visible", !!p.stop_par);
      majBoutonStop();
    }

    // Fin de phase : on demande au serveur de passer à la suite (une fois par phase).
    const cle = `${p.id}:${p.statut}:${p.manche}:${p.version}`;
    // L'hôte prévient le serveur en premier ; en cas d'échec, on réessaie de moins en moins souvent (2 s, 4 s, 8 s).
    if (t > fin + GRACE_MS + (p.hote === moi?.id ? 0 : DECALAGE_CLIENT) && tempsEnvoye !== cle) {
      tempsEnvoye = cle;
      appel("temps").then((r) => { essaisTemps = 0; recevoir(r); })
        .catch(() => setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, Math.min(8000, 2000 * 2 ** essaisTemps++)));
    }
  }, 100);

  // ------------------------------------------------------------ Boutons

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
  bouton("#creer", "#erreur-accueil", async () => suivre(await appel("creer", {}, null)));
  bouton("#lancer", "#erreur-salon", async () => recevoir(await appel("lancer")));
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter"); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => recevoir(await appel("rejouer")));

  $("#form-rejoindre").addEventListener("submit", async (e) => {
    e.preventDefault(); $("#erreur-accueil").textContent = "";
    try { suivre(await appel("rejoindre", {}, $("#champ-code").value)); }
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
    try { suivre(await appel("rejoindre", {}, code)); }
    catch (err) { montrer("accueil"); $("#erreur-accueil").textContent = err.message; }
  }
  montrer("accueil");
  document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
  BG.pret.then(() => demarrer(BG.joueur));

  // Pour vérifier l'affichage sans serveur : BG.petitBac.apercu(joueur, partie)
  BG.petitBac = { apercu: (j, p) => { moi = j; partie = null; recevoir(p); } };
})();
