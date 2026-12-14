// Undercover : affichage et actions. Les règles et les mots secrets sont gérés par la fonction serveur "undercover".
(function () {
  const DUREES = { indices: 40, choix: 20, vote: 60, devine: 30, exclusion: 20 };
  const MAX_TOURS = 3;
  const INDICE_PASSE = "… (pas d'indice)";
  const NOMS_ROLE = { civil: "Civil", undercover: "Undercover", mrwhite: "Mr White" };

  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());

  let moi = null, partie = null, canal = null, sondage = null;
  let tempsReelOk = false, ticSondage = 0;
  let monMot = null;          // { mot, mr_white } pour la distribution en cours
  let lectureMot = null;       // partie et distribution en cours de chargement
  let tempsEnvoye = null;
  let essaisTemps = 0;
  const DECALAGE_CLIENT = 1200 + Math.random() * 1000;   // l'hôte prévient le serveur en premier
  let monVote = {};           // { manche: cibleId }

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
      ? BG.sb.rpc("partie_rapide", { p_jeu: "undercover", p_action: action, p_code: donnees.code ?? null })
      : BG.sb.functions.invoke("undercover", { body: { action, ...donnees } }));
    if (data?.maintenant) calerHorloge(data.maintenant, t0, Date.now());
    if (error) throw new Error("Connexion au serveur impossible. Réessaie.");
    if (data?.erreur) throw new Error(data.erreur);
    // Dans le salon : on réveille la fonction du jeu en avance, pour que « Lancer la partie » réponde tout de suite.
    if (action === "creer" || action === "rejoindre") BG.sb.functions.invoke("undercover", { body: { action: "reveil" } }).catch(() => {});
    return data;
  }

  function recevoir(nouvelle) {
    if (!nouvelle) return;
    if (partie && nouvelle.id === partie.id) {
      if (nouvelle.version < partie.version) return;
      if (nouvelle.version === partie.version) { lireMonMot(); return; }
    }
    if (!partie || partie.id !== nouvelle.id || partie.numero !== nouvelle.numero || nouvelle.statut === "salon") {
      monMot = null;
      lectureMot = null;
      monVote = {};
      $("#carte-mot").setAttribute("aria-pressed", "false");
      $("#historique-indices").open = false;
    }
    partie = nouvelle;
    rendu();
    montrerAnnonce();
    lireMonMot();
  }

  // Chacun ne peut lire que son propre mot (règle de sécurité côté base).
  async function lireMonMot() {
    if (!partie || partie.statut === "salon" || partie.statut === "finie" || monMot) return;
    const { id, numero } = partie;
    const cle = `${id}:${numero}`;
    if (lectureMot === cle) return;
    lectureMot = cle;
    try {
      const { data } = await BG.sb.from("uc_mots").select("mot, mr_white, manche_distrib").eq("partie_id", id).maybeSingle();
      if (lectureMot === cle && data && data.manche_distrib === numero) {
        monMot = data;
        afficherCarte();
      }
    } finally {
      if (lectureMot === cle) lectureMot = null;
    }
  }

  function suivre(p) {
    arreterSuivi();
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.direct("partie:" + p.id, { uc_parties: (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      } })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;   // onglet caché : on ne sollicite pas le serveur pour rien
      if (tempsReelOk && ++ticSondage % 3) return;   // le direct marche : relecture de secours toutes les 12 s seulement
      const { data } = await BG.sb.from("uc_parties").select("*").eq("id", partie.id).maybeSingle();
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
    partie = null; monMot = null; lectureMot = null;
    history.replaceState(null, "", location.pathname);
    montrer("accueil");
  }

  // ------------------------------------------------------------ Affichage

  const montrer = (nom) => document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));

  function puce(j, o = {}) {
    const c = ["puce-joueur"];
    if (o.sonTour) c.push("son-tour");
    if (j.elimine) c.push("elimine");
    if (j.role) c.push(j.role);
    return `<div class="${c.join(" ")}" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span><span class="nom-joueur">${echapper(j.pseudo)}</span>` +
      (j.exclu ? `<span class="exclu">exclu</span>` : "") +
      (o.hote ? `<span class="hote">hôte</span>` : "") +
      (o.aVote ? `<span class="vote-fait">a voté</span>` : "") +
      (o.aChoisi ? `<span class="choix-fait">a choisi</span>` : "") +
      (j.role ? `<span class="role ${j.role}">${NOMS_ROLE[j.role]}</span>` : j.id === moi.id ? `<span class="moi">toi</span>` : "") +
      `</div>`;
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
    document.querySelectorAll("[data-uc]").forEach((b) => { b.classList.toggle("actif", Number(b.dataset.uc) === r.undercovers); b.disabled = !hote; });
    document.querySelectorAll("[data-mw]").forEach((b) => { b.classList.toggle("actif", (b.dataset.mw === "1") === !!r.mrWhite); b.disabled = !hote; });
    document.querySelectorAll("[data-vote]").forEach((b) => { b.classList.toggle("actif", b.dataset.vote === (r.vote === "public" ? "public" : "anonyme")); b.disabled = !hote; });
    const n = partie.joueurs.length;
    const imposteurs = r.undercovers + (r.mrWhite ? 1 : 0);
    const ok = n >= 3 && n - imposteurs >= 2 && n - imposteurs > imposteurs;
    $("#salon-info").textContent = n < 3 ? "3 joueurs minimum"
      : !ok ? "Trop d'imposteurs pour ce nombre de joueurs"
      : hote ? `${n - imposteurs} civils · ${imposteurs} imposteur${imposteurs > 1 ? "s" : ""}` : "En attente de l'hôte…";
    $("#lancer").style.display = hote ? "" : "none";
    $("#lancer").disabled = !ok;
  }

  function afficherCarte() {
    const carte = $("#carte-mot");
    const ouverte = !!monMot && carte.getAttribute("aria-pressed") === "true";
    carte.disabled = !monMot;
    $("#mot-titre").textContent = ouverte ? (monMot.mr_white ? "Tu joues sans mot" : "Ton mot secret") : "Ta carte privée";
    $("#mot").textContent = ouverte ? (monMot.mr_white ? "Mr White" : monMot.mot) : "";
    $("#mot-aide").textContent = ouverte ? "Masquer ma carte" : monMot ? "Révéler ma carte" : "Distribution en cours…";
  }

  function afficherSaisie(zone, champ, actif) {
    const nouveauTour = actif && !zone.classList.contains("visible");
    zone.classList.toggle("visible", actif);
    if (nouveauTour) {
      champ.value = "";
      if (window.matchMedia("(pointer: fine)").matches) champ.focus({ preventScroll: true });
    }
  }

  function cartesIndices(indices, marquerDernier = false) {
    return indices.map((indice, position) => {
      const passe = indice.texte === INDICE_PASSE;
      const classe = passe ? " passe" : marquerDernier && position === indices.length - 1 ? " recent" : "";
      const auteur = echapper(indice.pseudo) + (indice.joueur === moi.id ? " · toi" : "");
      return `<li class="indice${classe}"><strong class="texte">${passe ? "Tour passé" : echapper(indice.texte)}</strong><span class="qui">${auteur}</span></li>`;
    }).join("");
  }

  function afficherIndices(p) {
    const tour = p.sous_tour || 1;
    const actuels = [];
    const passes = new Map();
    for (const indice of p.indices || []) {
      const manche = Number(indice.manche);
      const sousTour = Number(indice.tour) || 1;
      if (manche === Number(p.manche) && sousTour === Number(tour)) {
        actuels.push(indice);
      } else {
        const cle = `${manche}:${sousTour}`;
        if (!passes.has(cle)) passes.set(cle, { manche, tour: sousTour, indices: [] });
        passes.get(cle).indices.push(indice);
      }
    }
    $("#indices").innerHTML = cartesIndices(actuels, true);
    $("#indices-vides").hidden = actuels.length > 0;
    const remis = actuels.filter((indice) => indice.texte !== INDICE_PASSE).length;
    $("#nombre-indices").textContent = `${remis} reçu${remis > 1 ? "s" : ""}`;

    const groupes = [...passes.values()].sort((a, b) => b.manche - a.manche || b.tour - a.tour);
    $("#historique-indices").hidden = groupes.length === 0;
    $("#anciens-indices").innerHTML = groupes.map((g) =>
      `<section><h3>Manche ${g.manche} · Tour ${g.tour}</h3><ul class="grille-indices">${cartesIndices(g.indices)}</ul></section>`
    ).join("");
  }

  function renduJeu() {
    montrer("jeu");
    const p = partie;
    $("#vue-jeu").dataset.phase = p.statut;
    const moiJ = p.joueurs.find((j) => j.id === moi.id);
    const vivant = moiJ && !moiJ.elimine;
    const courant = p.joueurs[p.tour];

    afficherCarte();
    $("#repere-tour").textContent = `Manche ${p.manche} · Tour ${p.sous_tour || 1}/${MAX_TOURS}`;
    $("#jeu-code").textContent = p.code;
    $("#total-joueurs").textContent = p.joueurs.length;
    const aMoi = courant?.id === moi.id;
    const doitParler = p.statut === "indices" && aMoi;
    const doitDeviner = p.statut === "devine" && aMoi;
    const phase = $("#phase");
    phase.classList.toggle("a-toi", doitParler || doitDeviner);
    let libelle = "";
    if (p.statut === "indices") libelle = aMoi ? "À toi de donner un indice" : `${courant?.pseudo || "Un joueur"} donne son indice…`;
    if (p.statut === "choix") libelle = "Fin du tour d’indices";
    if (p.statut === "vote") libelle = "Vote en cours";
    if (p.statut === "exclusion") libelle = "Vote d’exclusion";
    if (p.statut === "devine") libelle = aMoi ? "Devine le mot des civils !" : `${courant?.pseudo || "Mr White"} tente de deviner le mot…`;
    if (phase.textContent !== libelle) phase.textContent = libelle;
    afficherSaisie($("#zone-indice"), $("#champ-indice"), doitParler);
    afficherSaisie($("#zone-devine"), $("#champ-devine"), doitDeviner);

    // Choix : voter ou refaire un tour
    const enChoix = p.statut === "choix";
    $("#zone-choix").classList.toggle("visible", enChoix);
    if (enChoix) {
      const choix = p.choix || {};
      const monChoix = choix[moi.id];
      document.querySelectorAll("[data-choix]").forEach((b) => {
        b.classList.toggle("choisie", b.dataset.choix === monChoix);
        b.setAttribute("aria-pressed", String(b.dataset.choix === monChoix));
        b.disabled = !vivant || !!monChoix;
      });
      const nb = p.joueurs.filter((j) => !j.elimine).length;
      const faits = Object.keys(choix).length;
      $("#choix-info").textContent = !vivant ? `Éliminé (${faits}/${nb})`
        : monChoix ? `Choix enregistré (${faits}/${nb})`
        : `${faits}/${nb} ont choisi`;
    }

    // Vote
    const enVote = p.statut === "vote";
    $("#zone-vote").classList.toggle("visible", enVote);
    if (enVote) {
      const choix = monVote[p.manche];
      const votePublic = p.reglages?.vote === "public";
      const dejaVote = p.ont_vote.includes(moi.id);
      const derniersIndices = new Map();
      for (const indice of p.indices || []) {
        if (Number(indice.manche) === Number(p.manche) && indice.texte !== INDICE_PASSE) {
          derniersIndices.set(indice.joueur || indice.pseudo, indice.texte);
        }
      }
      $("#cibles").innerHTML = p.joueurs.filter((j) => !j.elimine && j.id !== moi.id).map((j) => {
        const indice = derniersIndices.get(j.id) ?? derniersIndices.get(j.pseudo);
        return `<button class="cible${choix === j.id ? " choisie" : ""}" data-cible="${j.id}" data-joueur="${j.id}" aria-pressed="${choix === j.id}" ${!vivant || dejaVote ? "disabled" : ""}>` +
          `<span class="initiale" aria-hidden="true">${initiale(j.pseudo)}</span><span class="candidat"><strong>${echapper(j.pseudo)}</strong>` +
          `<span class="indice-du-candidat">${indice ? "« " + echapper(indice) + " »" : "Aucun indice"}</span></span>` +
          (votePublic ? pastillesVotants(Object.keys(p.choix || {}).filter((v) => p.choix[v] === j.id)) : "") + `</button>`;
      }).join("");
      const vivants = p.joueurs.filter((j) => !j.elimine).length;
      const progression = $("#progression-vote");
      progression.max = Math.max(1, vivants);
      progression.value = p.ont_vote.length;
      $("#vote-mode").textContent = votePublic ? "Vote public : tout le monde voit qui vote contre qui." : "Vote anonyme : personne ne voit ton choix.";
      $("#vote-info").textContent = !vivant ? `Éliminé (${p.ont_vote.length}/${vivants})`
        : dejaVote ? `Ton vote est enregistré (${p.ont_vote.length}/${vivants})` : `${p.ont_vote.length}/${vivants} ont voté`;
    }

    // Vote d'exclusion d'un joueur inactif
    const enExclusion = p.statut === "exclusion" && p.exclusion;
    $("#zone-exclusion").classList.toggle("visible", !!enExclusion);
    if (enExclusion) {
      const ex = p.exclusion;
      const cibleMoi = ex.cible === moi.id;
      const monChoix = ex.oui.includes(moi.id) ? "oui" : ex.non.includes(moi.id) ? "non" : null;
      $("#zone-exclusion").classList.toggle("cible-moi", cibleMoi);
      $("#exclusion-titre").textContent = cibleMoi ? "Tu sembles inactif !" : `${ex.pseudo} ne joue plus. On l'exclut ?`;
      document.querySelectorAll("[data-exclure]").forEach((b) => {
        b.classList.toggle("choisie", b.dataset.exclure === monChoix);
        b.setAttribute("aria-pressed", String(b.dataset.exclure === monChoix));
        b.disabled = !vivant || !!monChoix;
      });
      const nb = p.joueurs.filter((j) => !j.elimine && j.id !== ex.cible).length;
      $("#exclusion-info").textContent = cibleMoi ? "Appuie sur « Je suis là ! » pour rester."
        : `${ex.oui.length} pour, ${ex.non.length} contre (${ex.oui.length + ex.non.length}/${nb})`;
    }

    $("#evenement").textContent = p.dernier_evenement || "";

    $("#jeu-joueurs").innerHTML = p.joueurs.map((j, i) => puce(j, {
      sonTour: (p.statut === "indices" || p.statut === "devine") && i === p.tour,
      aVote: enVote && p.ont_vote.includes(j.id),
      aChoisi: enChoix && !!(p.choix || {})[j.id],
    })).join("");

    afficherIndices(p);
  }

  function renduFin() {
    montrer("fin");
    const p = partie;
    const r = p.revelation || { roles: {} };
    const monRole = r.roles[moi.id];
    const gagne = p.vainqueur === "civils" ? monRole === "civil"
      : p.vainqueur === "imposteurs" ? monRole !== "civil" : monRole === "mrwhite";
    $("#fin-titre").textContent = gagne ? "Tu as gagné !" : "Perdu !";
    $("#fin-detail").textContent = p.dernier_evenement || "";
    $("#mots-fin").innerHTML = `<div><span>Mot des civils</span><strong>${echapper(r.mot_civil)}</strong></div>` +
      `<div><span>Mot de l'Undercover</span><strong>${echapper(r.mot_undercover)}</strong></div>`;
    $("#fin-roles").innerHTML = p.joueurs.map((j) => puce(j)).join("");
    const hote = p.hote === moi.id;
    $("#rejouer").style.display = hote ? "" : "none";
    $("#erreur-fin").textContent = hote ? "" : "En attente de l'hôte…";
    $("#erreur-fin").style.color = hote ? "" : "var(--gris-texte)";
  }

  // ------------------------------------------------------------ Annonces en grand

  // Chaque décision (élimination, égalité, nouveau tour, exclusion…) s'affiche quelques secondes au milieu de l'écran.
  // Petites photos des votants (vote public).
  function pastillesVotants(ids) {
    if (!ids.length) return "";
    return `<span class="votants-uc">` + ids.map((id) => {
      const j = partie.joueurs.find((x) => x.id === id);
      return j ? `<i class="votant-uc" data-joueur="${j.id}" title="${echapper(j.pseudo)}"><span class="initiale">${initiale(j.pseudo)}</span></i>` : "";
    }).join("") + `</span>`;
  }

  let annonceVue = null, minuterieAnnonce = null;
  function montrerAnnonce() {
    const a = partie?.annonce;
    if (!a) return;
    const cle = partie.id + ":" + a.n;
    if (annonceVue === null) {
      annonceVue = cle;
      // À l'arrivée sur la page, on ne rejoue une annonce que si elle est toute récente.
      if (Date.now() - new Date(partie.maj_le).getTime() > 6000) return;
    } else if (annonceVue === cle) return;
    annonceVue = cle;
    const carte = $("#annonce-carte");
    carte.className = "annonce-carte " + (a.role || a.type || "neutre");
    const avatar = a.pseudo ? initiale(a.pseudo) : ({ info: "🗳️", neutre: "⚖️", alerte: "💤", mrwhite: "🕵️" }[a.type] || "📣");
    $("#annonce-avatar").innerHTML = avatar;
    $("#annonce-titre").textContent = a.titre || "";
    $("#annonce-role").textContent = a.role ? NOMS_ROLE[a.role] : "";
    $("#annonce-role").classList.toggle("visible", !!a.role);
    $("#annonce-texte").textContent = a.texte || "";
    $("#annonce-voix").textContent = a.voix || "";
    $("#annonce-fin").textContent = a.fin || "";
    $("#annonce-detail").innerHTML = (a.detail || []).map((d) =>
      `<div class="ligne-detail"><b>${echapper(d.pseudo)}</b>${pastillesVotants(d.votants || [])}</div>`).join("");
    const fond = $("#annonce");
    fond.classList.remove("visible");
    void fond.offsetWidth;   // relance l'animation
    fond.classList.add("visible");
    clearTimeout(minuterieAnnonce);
    minuterieAnnonce = setTimeout(() => fond.classList.remove("visible"), a.fin ? 5000 : 3800);
  }
  $("#annonce").addEventListener("click", () => $("#annonce").classList.remove("visible"));

  // ------------------------------------------------------------ Minuteur

  setInterval(() => {
    if (!partie || !DUREES[partie.statut] || !partie.fin_phase) return;
    const total = DUREES[partie.statut] * 1000;
    const restant = new Date(partie.fin_phase).getTime() - maintenant();
    $("#barre").style.transform = `scaleX(${Math.max(0, Math.min(1, restant / total))})`;
    $("#barre").classList.toggle("urgent", restant < 5000);
    BG.texte("#secondes", Math.max(0, Math.ceil(restant / 1000)) + " s");
    // L'hôte prévient le serveur en premier ; en cas d'échec, relances espacées (2 s, 4 s, 8 s).
    if (restant < -(800 + (partie.hote === moi?.id ? 0 : DECALAGE_CLIENT)) && tempsEnvoye !== partie.version) {
      tempsEnvoye = partie.version;
      appel("temps", { id: partie.id }).then((r) => { essaisTemps = 0; recevoir(r.partie); })
        .catch(() => setTimeout(() => { tempsEnvoye = null; }, Math.min(8000, 2000 * 2 ** essaisTemps++)));
    }
  }, 200);

  // ------------------------------------------------------------ Actions

  function erreurJeu(message) { $("#erreur-jeu").textContent = message || ""; }

  $("#panneau-joueurs").open = window.matchMedia("(min-width: 1061px)").matches;
  $("#carte-mot").addEventListener("click", (e) => {
    const carte = e.currentTarget;
    carte.setAttribute("aria-pressed", String(carte.getAttribute("aria-pressed") !== "true"));
    afficherCarte();
  });

  $("#zone-indice").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#champ-indice");
    if (champ.disabled || !champ.value.trim()) return;
    const envoyer = e.currentTarget.querySelector("button");
    champ.disabled = envoyer.disabled = true;
    erreurJeu("");
    try { recevoir((await appel("indice", { id: partie.id, texte: champ.value })).partie); champ.value = ""; }
    catch (err) { erreurJeu(err.message); }
    finally { champ.disabled = envoyer.disabled = false; }
  });

  $("#cibles").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cible]");
    if (!b || b.disabled) return;
    const manche = partie.manche;
    monVote[manche] = b.dataset.cible;
    document.querySelectorAll(".cible").forEach((x) => { x.disabled = true; x.classList.toggle("choisie", x === b); });
    erreurJeu("");
    try { recevoir((await appel("voter", { id: partie.id, cible: b.dataset.cible })).partie); }
    catch (err) { delete monVote[manche]; erreurJeu(err.message); rendu(); }
  });

  document.querySelectorAll("[data-choix]").forEach((b) => b.addEventListener("click", async () => {
    if (b.disabled || !partie) return;
    document.querySelectorAll("[data-choix]").forEach((x) => { x.disabled = true; x.classList.toggle("choisie", x === b); });
    erreurJeu("");
    try { recevoir((await appel("choisir", { id: partie.id, choix: b.dataset.choix })).partie); }
    catch (err) { erreurJeu(err.message); rendu(); }
  }));

  document.querySelectorAll("[data-exclure]").forEach((b) => b.addEventListener("click", async () => {
    if (b.disabled || !partie) return;
    document.querySelectorAll("[data-exclure]").forEach((x) => { x.disabled = true; x.classList.toggle("choisie", x === b); });
    erreurJeu("");
    try { recevoir((await appel("exclure", { id: partie.id, choix: b.dataset.exclure })).partie); }
    catch (err) { erreurJeu(err.message); rendu(); }
  }));
  $("#je-suis-la").addEventListener("click", async (e) => {
    e.currentTarget.disabled = true; erreurJeu("");
    try { recevoir((await appel("exclure", { id: partie.id })).partie); }
    catch (err) { erreurJeu(err.message); }
    finally { e.currentTarget.disabled = false; }
  });

  $("#zone-devine").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#champ-devine");
    if (champ.disabled || !champ.value.trim()) return;
    const envoyer = e.currentTarget.querySelector("button");
    champ.disabled = envoyer.disabled = true;
    erreurJeu("");
    try { recevoir((await appel("deviner", { id: partie.id, mot: champ.value })).partie); champ.value = ""; }
    catch (err) { erreurJeu(err.message); }
    finally { champ.disabled = envoyer.disabled = false; }
  });

  function bouton(sel, zoneErreur, action) {
    $(sel).addEventListener("click", async (e) => {
      e.preventDefault();
      const b = e.currentTarget; b.disabled = true; $(zoneErreur).textContent = "";
      try { await action(); } catch (err) { $(zoneErreur).textContent = err.message; }
      finally { b.disabled = false; if (partie?.statut === "salon") renduSalon(); }
    });
  }
  bouton("#creer", "#erreur-accueil", async () => suivre((await appel("creer")).partie));
  bouton("#lancer", "#erreur-salon", async () => recevoir((await appel("lancer", { id: partie.id })).partie));
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter", { id: partie.id }); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => { monVote = {}; recevoir((await appel("rejouer", { id: partie.id })).partie); });

  async function reglage(changement) {
    $("#erreur-salon").textContent = "";
    try { recevoir((await appel("reglages", { id: partie.id, ...changement })).partie); }
    catch (err) { $("#erreur-salon").textContent = err.message; }
  }
  document.querySelectorAll("[data-uc]").forEach((b) => b.addEventListener("click", () => reglage({ undercovers: Number(b.dataset.uc) })));
  document.querySelectorAll("[data-mw]").forEach((b) => b.addEventListener("click", () => reglage({ mrWhite: b.dataset.mw === "1" })));
  document.querySelectorAll("[data-vote]").forEach((b) => b.addEventListener("click", () => reglage({ vote: b.dataset.vote })));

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
})();
