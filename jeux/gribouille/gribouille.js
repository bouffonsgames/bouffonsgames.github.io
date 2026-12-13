// Gribouille : affichage, dessin et tchat. Le mot, les points et le déroulé sont gérés par la fonction serveur « gribouille ».
// Le dessin passe en direct d'un joueur à l'autre par un canal « broadcast » du temps réel, et il est gardé dans gb_dessins
// (pour retrouver le dessin après un rechargement de page).
(function () {
  const W = 1200, H = 900;                          // taille logique du tableau (les coordonnées envoyées sont dans ce repère)
  const CHOIX_MS = 15000, REVELATION_MS = 6000;
  const COULEURS = [
    "#000000", "#4A4A4A", "#9B9B9B", "#FFFFFF", "#8B5A2B", "#F5D0A9", "#E5484D", "#FF7A45", "#FFC53D", "#FFE45C", "#7BD94A",
    "#1F9D55", "#0B5D3B", "#36CFC9", "#40A9FF", "#2E6BFF", "#1D2F99", "#9254DE", "#5B2A86", "#FF7AB6", "#C41D7F", "#FFD6E7",
  ];
  const TAILLES = [5, 12, 24, 46];
  const NIVEAUX = ["Facile", "Moyen", "Difficile"];

  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());
  const pts = (n) => `${n} pt${n > 1 ? "s" : ""}`;

  let moi = null, partie = null;
  let canal = null, canalTchat = null, canalDessin = null, sondage = null, tempsReelOk = false;
  let secret = { tour: -1, propositions: null, mot: null };
  let demandeSecret = "";

  // ------------------------------------------------------------ Serveur

  let decalage = 0, meilleurAllerRetour = Infinity;
  function calerHorloge(heureServeur, envoi, reception) {
    const allerRetour = reception - envoi;
    if (allerRetour < meilleurAllerRetour) { meilleurAllerRetour = allerRetour; decalage = heureServeur - (envoi + reception) / 2; }
  }
  const maintenant = () => Date.now() + decalage;
  const heure = (d) => (d ? new Date(d).getTime() : 0);

  async function appel(action, donnees = {}) {
    if (!moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
    const t0 = Date.now();
    const { data, error } = await ((action === "creer" || action === "rejoindre")
      // Créer / rejoindre : directement dans la base (instantané), sans réveiller la fonction Edge.
      ? BG.sb.rpc("partie_rapide", { p_jeu: "gribouille", p_action: action, p_code: donnees.code ?? null })
      : BG.sb.functions.invoke("gribouille", { body: { action, ...donnees } }));
    if (data?.maintenant) calerHorloge(data.maintenant, t0, Date.now());
    if (error) throw new Error("Connexion au serveur impossible. Réessaie.");
    if (data?.erreur) throw new Error(data.erreur);
    // Dans le salon : on réveille la fonction du jeu en avance, pour que « Lancer la partie » réponde tout de suite.
    if (action === "creer" || action === "rejoindre") BG.sb.functions.invoke("gribouille", { body: { action: "reveil" } }).catch(() => {});
    return data;
  }

  function recevoir(nouvelle) {
    if (!nouvelle) return;
    if (partie && nouvelle.id === partie.id && nouvelle.version < partie.version) return;
    const avant = partie;
    partie = nouvelle;
    if (avant && avant.id === partie.id) sonsDuChangement(avant, partie);
    if (partie.tour !== tourAffiche) changerDeTour();
    rendu();
    chercherSecret();
  }

  function suivre(p) {
    arreterSuivi();
    partie = null;
    messages = [];
    tourAffiche = null;
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.sb.channel("gb-" + p.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "gb_parties", filter: "id=eq." + p.id }, (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    canalTchat = BG.sb.channel("gb-tchat-" + p.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "gb_messages", filter: "partie_id=eq." + p.id }, (e) => ajouterMessage(e.new))
      .subscribe();
    canalDessin = BG.sb.channel("gb-dessin-" + p.id, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "d" }, ({ payload }) => recevoirTrait(payload))
      .subscribe();
    chargerTchat();
    // Secours : relecture toutes les 4 s si le temps réel décroche, sinon toutes les 12 s ; rien quand l'onglet est caché.
    let tic = 0;
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;
      if (tempsReelOk && ++tic % 3) return;
      const { data } = await BG.sb.from("gb_parties").select("*").eq("id", partie.id).maybeSingle();
      if (data) recevoir(data); else quitterVue();
      if (partie) chargerTchat();   // au cas où le temps réel traîne : le tchat n'a jamais plus de 4 s de retard
    }, 4000);
  }

  function arreterSuivi() {
    for (const c of [canal, canalTchat, canalDessin]) if (c) BG.sb.removeChannel(c);
    if (sondage) clearInterval(sondage);
    canal = canalTchat = canalDessin = sondage = null;
  }

  function quitterVue() {
    arreterSuivi();
    partie = null;
    history.replaceState(null, "", location.pathname);
    montrer("accueil");
  }

  // Ce que moi seul peux voir : les 3 mots si je dessine, le mot si je dessine ou si je l'ai trouvé.
  async function chercherSecret() {
    const p = partie;
    if (!p || !moi) return;
    const jeDessine = p.dessinateur === moi.id;
    const jAiTrouve = p.trouves?.some((t) => t.id === moi.id);
    let besoin = "";
    if (p.statut === "choix" && jeDessine && !(secret.tour === p.tour && secret.propositions)) besoin = "choix";
    if (p.statut === "dessin" && (jeDessine || jAiTrouve) && !(secret.tour === p.tour && secret.mot)) besoin = "mot";
    if (!besoin) return;
    const cle = `${p.tour}:${besoin}`;
    if (demandeSecret === cle) return;
    demandeSecret = cle;
    try {
      const r = await appel("mon_mot", { id: p.id });
      if (r.tour !== partie?.tour) return;
      if (secret.tour !== r.tour) secret = { tour: r.tour, propositions: null, mot: null };
      if (r.propositions) secret.propositions = r.propositions;
      if (r.mot) secret.mot = r.mot;
      rendu();
    } catch { /* on réessaiera au prochain changement */ }
    finally { setTimeout(() => { if (demandeSecret === cle) demandeSecret = ""; }, 1500); }
  }

  // ------------------------------------------------------------ Affichage

  const montrer = (nom) => {
    if (document.body.dataset.vue === nom) return;
    document.body.dataset.vue = nom;
    document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
  };

  function rendu() {
    if (!partie) return montrer("accueil");
    if (!partie.joueurs.some((j) => j.id === moi.id)) return quitterVue();
    if (partie.statut === "salon") return renduSalon();
    if (partie.statut === "finie") return renduFin();
    renduJeu();
  }

  function renduSalon() {
    montrer("salon");
    const p = partie, hote = p.hote === moi.id;
    $("#salon-code").textContent = p.code;
    $("#salon-joueurs").innerHTML = p.joueurs.map((j) => `<div class="puce-joueur" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (j.id === p.hote ? `<span class="hote">hôte</span>` : "") + `</div>`).join("");
    BG.amis?.blocInviter($("#inviter-amis"), p.code);
    const pastilles = (zone, valeurs, actuelle, cle, suffixe) => {
      zone.innerHTML = valeurs.map((v) => `<button type="button" data-v="${v}" class="${v === actuelle ? "actif" : ""}"${hote ? "" : " disabled"}>${v}${suffixe}</button>`).join("");
      zone.querySelectorAll("button").forEach((b) => b.addEventListener("click", async () => {
        if (!hote || Number(b.dataset.v) === actuelle) return;
        try { recevoir((await appel("reglages", { id: p.id, [cle]: Number(b.dataset.v) })).partie); }
        catch (err) { $("#erreur-salon").textContent = err.message; }
      }));
    };
    pastilles($("#reglage-manches"), [2, 3, 4, 5], p.reglages.manches, "manches", "");
    pastilles($("#reglage-secondes"), [60, 80, 100, 120], p.reglages.secondes, "secondes", " s");
    const n = p.joueurs.length;
    $("#salon-info").textContent = !hote ? "En attente de l'hôte…"
      : n < 2 ? "Seul : mode test, hors classement"
      : `${n} joueurs`;
    $("#lancer").style.display = hote ? "" : "none";
    $("#lancer").textContent = n < 2 ? "Tester seul" : "Lancer la partie";
  }

  function nomDe(id) { return partie?.joueurs.find((j) => j.id === id)?.pseudo ?? "Quelqu'un"; }

  function renduMot() {
    const p = partie, zone = $("#gb-mot");
    const jeDessine = p.dessinateur === moi.id;
    const jAiTrouve = p.trouves?.some((t) => t.id === moi.id);
    if (p.statut === "choix") {
      zone.classList.remove("long");
      zone.innerHTML = `<span class="attente">${jeDessine ? "Choisis ton mot" : `${echapper(nomDe(p.dessinateur))} choisit un mot…`}</span>`;
      return;
    }
    if (p.statut === "revelation") { zone.innerHTML = p.revelation?.mot ? `<span class="clair">${echapper(p.revelation.mot)}</span>` : ""; return; }
    const connu = secret.tour === p.tour && secret.mot;
    if ((jeDessine || jAiTrouve) && connu) {
      zone.innerHTML = `<span class="clair${jAiTrouve ? " trouve" : ""}">${echapper(secret.mot)}</span>`;
      return;
    }
    // Une case par lettre, groupées par mot (un mot n'est jamais coupé en deux lignes).
    const indice = [...(p.indice || "")];
    const ancien = [...(zone.dataset.indice || "")];
    const estLettre = (c) => c === "_" || /[\p{L}\p{N}]/u.test(c);
    const lettres = indice.filter(estLettre).length;
    const groupes = [];
    let groupe = "";
    indice.forEach((c, i) => {
      if (c === " ") { if (groupe) groupes.push(groupe); groupe = ""; return; }
      if (c === "_") groupe += `<span class="lettre"></span>`;
      else if (estLettre(c)) groupe += `<span class="lettre${ancien[i] === "_" ? " devoilee" : ""}">${echapper(c)}</span>`;
      else groupe += `<span class="signe">${echapper(c)}</span>`;
    });
    if (groupe) groupes.push(groupe);
    zone.classList.toggle("long", lettres > 14);
    zone.innerHTML = groupes.map((g) => `<span class="groupe">${g}</span>`).join("") + `<span class="nb">${lettres}</span>`;
    zone.dataset.indice = p.indice || "";
  }

  function renduJoueurs(zone, p, fin = false) {
    const tries = [...p.joueurs].sort((a, b) => b.score - a.score || a.pseudo.localeCompare(b.pseudo));
    const gains = p.statut === "revelation" ? p.revelation?.gains || {} : {};
    zone.innerHTML = tries.map((j, i) => {
      const rang = i > 0 && tries[i - 1].score === j.score ? "" : i + 1;
      const dessine = !fin && j.id === p.dessinateur && ["choix", "dessin", "revelation"].includes(p.statut);
      const trouve = !fin && p.statut === "dessin" && p.trouves?.some((t) => t.id === j.id);
      return `<div class="gb-joueur${dessine ? " dessine" : ""}${trouve ? " trouve" : ""}" data-joueur="${j.id}"><span class="rang">${rang}</span>` +
        `<span class="initiale">${initiale(j.pseudo)}</span>` +
        `<span class="nom"><b>${echapper(j.pseudo)}${j.id === moi.id ? '<span class="moi">toi</span>' : ""}</b><small>${pts(j.score)}</small></span>` +
        (gains[j.id] ? `<span class="gain">+${gains[j.id]}</span>` : "") +
        (dessine ? `<span class="crayon" title="Dessine">✏️</span>` : "") + `</div>`;
    }).join("");
  }

  function renduVoile() {
    const p = partie, voile = $("#gb-voile");
    const jeDessine = p.dessinateur === moi.id;
    let html = "";
    if (p.statut === "choix") {
      if (jeDessine) {
        const props = secret.tour === p.tour ? secret.propositions : null;
        html = `<div><h2>Choisis un mot</h2>` + (props
          ? `<div class="gb-propositions">${props.map((m, i) => `<button type="button" class="gb-proposition" data-i="${i}"><b>${echapper(m)}</b><small>${NIVEAUX[i]}</small></button>`).join("")}</div>`
          : `<p>Chargement des mots…</p>`) + `</div>`;
      } else {
        html = `<div><div class="avatar">${initiale(nomDe(p.dessinateur))}</div><h2>${echapper(nomDe(p.dessinateur))} choisit un mot…</h2></div>`;
      }
    } else if (p.statut === "revelation") {
      const r = p.revelation || {};
      const lignes = [...p.joueurs].sort((a, b) => (r.gains?.[b.id] || 0) - (r.gains?.[a.id] || 0)).map((j) => {
        const g = r.gains?.[j.id] || 0;
        return `<div><span>${echapper(j.pseudo)}${j.id === r.dessinateur ? " ✏️" : ""}</span><span class="${g ? "plus" : "zero"}">${g ? "+" + g : "0"}</span></div>`;
      }).join("");
      html = `<div class="gb-revelation">${r.raison ? `<p>${echapper(r.raison)}</p>` : ""}` +
        (r.mot ? `<p>Le mot était</p><div class="mot">${echapper(r.mot)}</div>` : "") + `<div class="gb-gains">${lignes}</div></div>`;
    }
    if (voile.dataset.html !== html) {
      voile.innerHTML = html;
      voile.dataset.html = html;
      voile.querySelectorAll(".gb-proposition").forEach((b) => b.addEventListener("click", () => choisir(Number(b.dataset.i))));
    }
    voile.classList.toggle("visible", !!html);
  }

  function renduJeu() {
    montrer("jeu");
    const p = partie;
    const jeDessine = p.dessinateur === moi.id;
    const jAiTrouve = p.trouves?.some((t) => t.id === moi.id);
    $("#gb-manche").innerHTML = `Manche <strong>${p.manche}</strong>/${p.reglages.manches}`;
    renduMot();
    renduVoile();
    renduJoueurs($("#gb-joueurs"), p);
    const dessinEnCours = p.statut === "dessin" && jeDessine;
    $("#gb-outils").classList.toggle("cache", !dessinEnCours);
    $("#gb-tableau").classList.toggle("peut-dessiner", dessinEnCours);
    $("#gb-dessine-info").textContent = p.statut === "dessin" && !jeDessine
      ? (jAiTrouve ? "Trouvé !" : `${nomDe(p.dessinateur)} dessine…`) : "";
    const champ = $("#gb-champ");
    champ.placeholder = p.statut !== "dessin" ? "Écris un message…"
      : jeDessine && p.joueurs.length === 1 ? "Ton mot…"
      : jeDessine || jAiTrouve ? "Message…" : "Ta réponse…";
    if (montrerTchatEquipe !== (jeDessine || jAiTrouve)) renduTchat();
  }

  function renduFin() {
    montrer("fin");
    const p = partie;
    const tries = [...p.joueurs].sort((a, b) => b.score - a.score);
    const mien = p.joueurs.find((j) => j.id === moi.id);
    const egalite = p.joueurs.filter((j) => j.gagne).length > 1;
    $("#fin-titre").textContent = p.joueurs.length === 1 ? `${mien?.score ?? 0} points` : mien?.gagne ? (egalite ? "Égalité !" : "Tu as gagné !") : `${mien ? 1 + tries.filter((x) => x.score > mien.score).length : "?"}e place`;
    $("#fin-detail").textContent = p.dernier_evenement || "";
    // Ex æquo : même marche du podium.
    const place = (j) => 1 + tries.filter((x) => x.score > j.score).length;
    BG.classementFin($("#fin-podium"), p.joueurs.map((j) => ({ id: j.id, nom: j.pseudo, score: j.score, moi: j.id === moi.id })), { unite: "pt" });
    const hote = p.hote === moi.id;
    $("#rejouer").style.display = hote ? "" : "none";
    $("#erreur-fin").textContent = hote ? "" : "En attente de l'hôte…";
    $("#erreur-fin").style.color = hote ? "" : "var(--gris-texte)";
  }

  // ------------------------------------------------------------ Chrono (10 fois par seconde)

  let tempsEnvoye = "", dernierArc = "", dernierUrgent = null, essaisTemps = 0, cleEssais = "";
  const decalageClient = 1200 + Math.random() * 1000;   // le dessinateur et l'hôte préviennent le serveur en premier
  setInterval(() => {
    const p = partie;
    if (!p || !["choix", "dessin", "revelation"].includes(p.statut) || !p.fin_phase) return;
    const t = maintenant(), fin = heure(p.fin_phase);
    const total = p.statut === "choix" ? CHOIX_MS : p.statut === "revelation" ? REVELATION_MS : p.reglages.secondes * 1000;
    const restant = Math.max(0, fin - t);
    const arc = (119.4 * (1 - Math.min(1, restant / total))).toFixed(1);
    if (arc !== dernierArc) { dernierArc = arc; $("#gb-arc").style.strokeDashoffset = arc; }
    BG.texte("#gb-secondes", Math.ceil(restant / 1000));
    const urgent = p.statut === "dessin" && restant < 10000;
    if (urgent !== dernierUrgent) { dernierUrgent = urgent; $("#gb-chrono").classList.toggle("urgent", urgent); }
    if (p.statut === "dessin" && p.dessinateur === moi.id && restant <= 0) finirTrait();

    // Une échéance est passée : on prévient le serveur (une seule fois par état).
    const marge = 400 + (p.dessinateur === moi?.id || p.hote === moi?.id ? 0 : decalageClient);
    const echeance = t > fin + marge ? "fin" : p.statut === "dessin" && p.prochain_indice && t > heure(p.prochain_indice) + marge ? "indice" : "";
    if (echeance && tempsEnvoye !== `${p.version}:${echeance}`) {
      const cle = `${p.version}:${echeance}`;
      if (cle !== cleEssais) { cleEssais = cle; essaisTemps = 0; }
      tempsEnvoye = cle;
      // Si le serveur rame, on relance de moins en moins souvent (1,5 s, 3 s, 6 s, 8 s) au lieu de l'inonder.
      const pause = Math.min(8000, 1500 * 2 ** essaisTemps++) + Math.random() * 400;
      appel("temps", { id: p.id }).then((r) => recevoir(r.partie)).catch(() => {})
        .finally(() => setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = ""; }, pause));
    }
  }, 100);

  // ------------------------------------------------------------ Dessin

  const toile = $("#toile");
  const ctx = toile.getContext("2d");
  const tableau = $("#gb-tableau");
  const viseur = document.createElement("div");
  viseur.className = "viseur";
  tableau.appendChild(viseur);

  let ops = [];                 // tout ce qui a été fait pendant le tour (traits, remplissages, annulations, effacements)
  const parId = new Map();      // trait en cours de réception, par identifiant
  let tourAffiche = null;
  let chargementTour = null;    // pendant le chargement du dessin enregistré, on met de côté ce qui arrive en direct
  let enAttenteDirect = [];

  let outil = "crayon", couleur = "#000000", taille = TAILLES[1], opacite = 1;
  let trait = null;             // le trait que je suis en train de faire
  let aDiffuser = [];           // points pas encore envoyés en direct
  let aEnregistrer = [];        // opérations pas encore gardées dans la base

  const nouvelId = () => Math.random().toString(36).slice(2, 9);

  function effacerToile() { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); }
  effacerToile();

  // Calque transparent posé sur le tableau : le trait en cours y est redessiné en entier à chaque mouvement
  // (un seul tracé, donc un trait semi-transparent reste uniforme), puis il est posé sur le tableau quand il est fini.
  const calque = document.createElement("canvas");
  calque.width = W; calque.height = H; calque.className = "gb-calque";
  toile.insertAdjacentElement("afterend", calque);
  const cctx = calque.getContext("2d");
  let enCours = null, calquePrevu = false;

  function tracer(c, op) {
    const p = op.p;
    c.save();
    c.globalAlpha = op.a ?? 1;
    c.strokeStyle = op.c; c.fillStyle = op.c; c.lineWidth = op.w; c.lineCap = "round"; c.lineJoin = "round";
    if (p.length < 4) { c.beginPath(); c.arc(p[0], p[1], op.w / 2, 0, Math.PI * 2); c.fill(); c.restore(); return; }
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length - 2; i += 2) c.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    c.lineTo(p[p.length - 2], p[p.length - 1]);
    c.stroke();
    c.restore();
  }
  function dessinerTrait(op) { tracer(ctx, op); }
  function majCalque() {
    if (calquePrevu) return;
    calquePrevu = true;
    requestAnimationFrame(() => {
      calquePrevu = false;
      cctx.clearRect(0, 0, W, H);
      if (enCours) tracer(cctx, enCours);
    });
  }
  // Le trait en cours est fini : on le pose sur le tableau.
  function poserTrait() {
    if (!enCours) return;
    tracer(ctx, enCours);
    enCours = null;
    cctx.clearRect(0, 0, W, H);
  }

  function hexVersRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

  // Pot de peinture : remplit la zone de la même couleur (avec un peu de tolérance pour les bords adoucis).
  function remplir(x0, y0, hex, a = 1) {
    x0 = Math.max(0, Math.min(W - 1, Math.round(x0))); y0 = Math.max(0, Math.min(H - 1, Math.round(y0)));
    const img = ctx.getImageData(0, 0, W, H), d = img.data;
    const i0 = (y0 * W + x0) * 4;
    const cible = [d[i0], d[i0 + 1], d[i0 + 2]];
    const [r, g, b] = hexVersRgb(hex);
    if (Math.abs(cible[0] - r) + Math.abs(cible[1] - g) + Math.abs(cible[2] - b) < 6) return;
    const proche = (i) => Math.abs(d[i] - cible[0]) + Math.abs(d[i + 1] - cible[1]) + Math.abs(d[i + 2] - cible[2]) < 110;
    const vu = new Uint8Array(W * H);
    const pile = [x0, y0];
    while (pile.length) {
      const y = pile.pop(), x = pile.pop();
      let xg = x;
      while (xg >= 0 && !vu[y * W + xg] && proche((y * W + xg) * 4)) xg--;
      xg++;
      let haut = false, bas = false;
      for (let xx = xg; xx < W; xx++) {
        const k = y * W + xx;
        if (vu[k] || !proche(k * 4)) break;
        vu[k] = 1; d[k * 4] += (r - d[k * 4]) * a; d[k * 4 + 1] += (g - d[k * 4 + 1]) * a; d[k * 4 + 2] += (b - d[k * 4 + 2]) * a; d[k * 4 + 3] = 255;
        if (y > 0) { const o = !vu[k - W] && proche((k - W) * 4); if (o && !haut) { pile.push(xx, y - 1); haut = true; } else if (!o) haut = false; }
        if (y < H - 1) { const o = !vu[k + W] && proche((k + W) * 4); if (o && !bas) { pile.push(xx, y + 1); bas = true; } else if (!o) bas = false; }
      }
    }
    // On déborde d'un pixel pour couvrir le liseré adouci du contour.
    const copie = new Uint8Array(vu);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const k = y * W + x;
      if (copie[k] || !(copie[k - 1] || copie[k + 1] || copie[k - W] || copie[k + W])) continue;
      const m = a / 2; d[k * 4] += (r - d[k * 4]) * m; d[k * 4 + 1] += (g - d[k * 4 + 1]) * m; d[k * 4 + 2] += (b - d[k * 4 + 2]) * m;
    }
    ctx.putImageData(img, 0, 0);
  }

  // Les opérations qui comptent encore (les annulations retirent la précédente).
  function opsEffectives() {
    const liste = [];
    for (const op of ops) { if (op.t === "u") liste.pop(); else liste.push(op); }
    return liste;
  }
  function redessiner() {
    effacerToile();
    for (const op of opsEffectives()) {
      if (op.t === "e") effacerToile();
      else if (op.t === "l") { if (op !== enCours) dessinerTrait(op); }
      else if (op.t === "f") remplir(op.x, op.y, op.c, op.a ?? 1);
    }
  }
  function appliquer(op) {
    poserTrait();
    ops.push(op);
    if (op.id) parId.set(op.id, op);
    if (op.t === "u") redessiner();
    else if (op.t === "e") effacerToile();
    else if (op.t === "l") dessinerTrait(op);
    else if (op.t === "f") remplir(op.x, op.y, op.c, op.a ?? 1);
  }

  async function changerDeTour() {
    tourAffiche = partie.tour;
    ops = []; parId.clear(); trait = null; aDiffuser = []; aEnregistrer = [];
    enCours = null; cctx.clearRect(0, 0, W, H);
    effacerToile();
    if (secret.tour !== partie.tour) secret = { tour: partie.tour, propositions: null, mot: null };
    if (!["dessin", "revelation"].includes(partie.statut)) return;
    // Arrivée (ou rechargement) en plein tour : on récupère le dessin déjà fait.
    const tour = partie.tour, id = partie.id;
    chargementTour = tour; enAttenteDirect = [];
    const { data } = await BG.sb.from("gb_dessins").select("traits").eq("partie_id", id).eq("tour", tour).maybeSingle();
    if (tourAffiche !== tour) return;
    chargementTour = null;
    const enregistres = data?.traits || [];
    const connus = new Set(enregistres.map((o) => o.id).filter(Boolean));
    ops = []; parId.clear();
    for (const op of enregistres) { ops.push(op); if (op.id) parId.set(op.id, op); }
    redessiner();
    for (const m of enAttenteDirect) if (!connus.has(m.op?.id ?? m.id)) recevoirTrait(m);
    enAttenteDirect = [];
  }

  // Ce qui arrive en direct du dessinateur
  function recevoirTrait(m) {
    if (!partie || m.tour !== partie.tour || partie.dessinateur === moi.id) return;
    if (chargementTour === m.tour) { enAttenteDirect.push(m); return; }
    if (m.k === "seg") {
      if (enCours && enCours.id !== m.id) poserTrait();
      let op = parId.get(m.id);
      if (!op) { op = { t: "l", id: m.id, c: m.c, w: m.w, p: [] }; if (m.a < 1) op.a = m.a; ops.push(op); parId.set(m.id, op); }
      op.p.push(...m.p);
      enCours = op;
      majCalque();
    } else if (m.k === "fin") {
      if (enCours?.id === m.id) poserTrait();
    } else if (m.k === "op" && m.op && !parId.has(m.op.id)) {
      appliquer(m.op);
    }
  }

  function diffuser(message) {
    canalDessin?.send({ type: "broadcast", event: "d", payload: { tour: partie.tour, ...message } });
  }
  function envoyerPoints() {
    if (!trait || !aDiffuser.length) return;
    diffuser({ k: "seg", id: trait.id, c: trait.c, w: trait.w, a: trait.a ?? 1, p: aDiffuser });
    aDiffuser = [];
  }
  setInterval(envoyerPoints, 45);

  // Les opérations terminées partent dans la base par petits paquets.
  setInterval(async () => {
    if (!aEnregistrer.length || !partie) return;
    const lot = aEnregistrer.splice(0, 60), tour = partie.tour;
    const { error } = await BG.sb.rpc("gb_ajouter_traits", { p_partie: partie.id, p_tour: tour, p_traits: lot });
    if (error && partie?.tour === tour) aEnregistrer.unshift(...lot);
  }, 700);

  function jePeuxDessiner() {
    return partie?.statut === "dessin" && partie.dessinateur === moi?.id && maintenant() < heure(partie.fin_phase);
  }
  function position(e) {
    const r = toile.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)];
  }
  function action(op) {
    appliquer(op);
    diffuser({ k: "op", op });
    aEnregistrer.push(op);
  }

  toile.addEventListener("pointerdown", (e) => {
    if (!jePeuxDessiner() || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    const [x, y] = position(e);
    if (outil === "pot") return action(opacite < 1 ? { t: "f", id: nouvelId(), x, y, c: couleur, a: opacite } : { t: "f", id: nouvelId(), x, y, c: couleur });
    toile.setPointerCapture(e.pointerId);
    poserTrait();
    trait = { t: "l", id: nouvelId(), c: outil === "gomme" ? "#FFFFFF" : couleur, w: outil === "gomme" ? taille * 1.6 : taille, p: [x, y] };
    if (outil !== "gomme" && opacite < 1) trait.a = opacite;
    ops.push(trait); parId.set(trait.id, trait);
    enCours = trait;
    majCalque();
    aDiffuser = [x, y];
  });
  toile.addEventListener("pointermove", (e) => {
    bougerViseur(e);
    if (!trait) return;
    const evts = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const avant = trait.p.length;
    for (const ev of evts.length ? evts : [e]) {
      const [x, y] = position(ev);
      const px = trait.p[trait.p.length - 2], py = trait.p[trait.p.length - 1];
      if (Math.abs(x - px) + Math.abs(y - py) < 3) continue;
      trait.p.push(x, y); aDiffuser.push(x, y);
    }
    if (trait.p.length > avant) majCalque();
  });
  function finirTrait() {
    if (!trait) return;
    envoyerPoints();
    diffuser({ k: "fin", id: trait.id });
    aEnregistrer.push({ ...trait, p: [...trait.p] });
    if (enCours === trait) poserTrait();
    trait = null;
  }
  toile.addEventListener("pointerup", finirTrait);
  toile.addEventListener("pointercancel", finirTrait);
  toile.addEventListener("lostpointercapture", finirTrait);

  let viseurPos = null, viseurPrevu = false, viseurReglage = "";
  function bougerViseur(e) {
    if (!tableau.classList.contains("peut-dessiner")) return;
    viseurPos = [e.clientX, e.clientY];
    if (viseurPrevu) return;
    viseurPrevu = true;
    requestAnimationFrame(() => {
      viseurPrevu = false;
      const r = tableau.getBoundingClientRect();
      const d = Math.max(4, (outil === "gomme" ? taille * 1.6 : taille) * (r.width / W));
      const reglage = `${d}|${outil}|${couleur}|${opacite}`;
      if (reglage !== viseurReglage) {
        viseurReglage = reglage;
        viseur.style.width = viseur.style.height = d + "px";
        viseur.style.background = outil === "gomme" ? "rgba(255,255,255,.6)" : couleur + Math.round(opacite * 85).toString(16).padStart(2, "0");
      }
      viseur.style.transform = `translate3d(${viseurPos[0] - r.left - d / 2}px, ${viseurPos[1] - r.top - d / 2}px, 0)`;
    });
  }

  // Outils
  $("#gb-couleurs").innerHTML = COULEURS.map((c) => `<button type="button" class="gb-couleur${c === couleur ? " actif" : ""}" data-c="${c}" style="background:${c}" aria-label="Couleur ${c}"></button>`).join("");
  $("#gb-tailles").innerHTML = TAILLES.map((t, i) => `<button type="button" class="gb-taille${t === taille ? " actif" : ""}" data-t="${t}" aria-label="Taille ${i + 1}"><i style="width:${[4, 8, 14, 22][i]}px;height:${[4, 8, 14, 22][i]}px"></i></button>`).join("");
  function choisirOutil(o) {
    outil = o;
    document.querySelectorAll("[data-outil]").forEach((b) => b.classList.toggle("actif", b.dataset.outil === o));
    tableau.classList.toggle("pot", o === "pot");
  }
  document.querySelectorAll("[data-outil]").forEach((b) => b.addEventListener("click", () => choisirOutil(b.dataset.outil)));
  $("#gb-couleurs").addEventListener("click", (e) => {
    const b = e.target.closest(".gb-couleur"); if (!b) return;
    couleur = b.dataset.c;
    document.querySelectorAll(".gb-couleur").forEach((x) => x.classList.toggle("actif", x === b));
    if (outil === "gomme") choisirOutil("crayon");
  });
  $("#gb-tailles").addEventListener("click", (e) => {
    const b = e.target.closest(".gb-taille"); if (!b) return;
    taille = Number(b.dataset.t);
    document.querySelectorAll(".gb-taille").forEach((x) => x.classList.toggle("actif", x === b));
  });
  const curseurOpacite = $("#gb-opacite");
  function majOpacite() {
    opacite = Number(curseurOpacite.value) / 100;
    $("#gb-opacite-valeur").textContent = curseurOpacite.value + " %";
    curseurOpacite.style.setProperty("--c", couleur);
    curseurOpacite.style.setProperty("--p", curseurOpacite.value + "%");
    viseurReglage = "";
  }
  curseurOpacite.addEventListener("input", majOpacite);
  $("#gb-couleurs").addEventListener("click", majOpacite);
  majOpacite();

  function annuler() { if (jePeuxDessiner() && opsEffectives().length) action({ t: "u", id: nouvelId() }); }
  $("#gb-annuler").addEventListener("click", annuler);
  $("#gb-effacer").addEventListener("click", () => { if (jePeuxDessiner() && opsEffectives().length) action({ t: "e", id: nouvelId() }); });
  document.addEventListener("keydown", (e) => {
    if (!jePeuxDessiner() || e.target.matches("input, textarea")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return annuler(); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "b") choisirOutil("crayon");
    if (k === "e") choisirOutil("gomme");
    if (k === "f") choisirOutil("pot");
  });

  async function choisir(index) {
    try { recevoir((await appel("choisir", { id: partie.id, index })).partie); }
    catch (err) { noteLocale(err.message, "refus"); }
  }

  // ------------------------------------------------------------ Tchat

  let messages = [];
  let montrerTchatEquipe = false;
  const zoneMessages = $("#gb-messages");

  function visible(m) {
    if (m.genre !== "equipe") return true;
    if (m.joueur === moi.id || m.tour !== partie?.tour) return true;
    return montrerTchatEquipe;
  }
  function htmlMessage(m) {
    if (m.genre === "systeme" || m.genre === "presque" || m.genre === "refus") return `<div class="gb-msg ${m.genre}">${echapper(m.texte)}</div>`;
    if (m.genre === "trouve") return `<div class="gb-msg trouve">${echapper(m.texte)}</div>`;
    return `<div class="gb-msg ${m.genre}${m.attente ? " attente" : ""}"><b>${echapper(m.pseudo)}</b> ${echapper(m.texte)}</div>`;
  }
  function enBas() { return zoneMessages.scrollHeight - zoneMessages.scrollTop - zoneMessages.clientHeight < 60; }
  function renduTchat() {
    const p = partie;
    montrerTchatEquipe = !!p && (p.dessinateur === moi.id || p.trouves?.some((t) => t.id === moi.id));
    zoneMessages.innerHTML = messages.filter(visible).map(htmlMessage).join("");
    zoneMessages.scrollTop = zoneMessages.scrollHeight;
  }
  function ajouterMessage(m) {
    if (messages.some((x) => x.id === m.id && m.id)) return;
    // Mon message « en attente » (affiché tout de suite) est remplacé par le vrai.
    const attente = m.joueur === moi?.id && messages.findIndex((x) => x.attente && x.texte === m.texte);
    if (attente !== false && attente >= 0) { messages[attente] = m; renduTchat(); return; }
    messages.push(m);
    if (messages.length > 250) messages = messages.slice(-200);
    if (!visible(m)) return;
    const enBasAvant = enBas();
    zoneMessages.insertAdjacentHTML("beforeend", htmlMessage(m));
    if (enBasAvant || m.joueur === moi.id || !m.joueur) zoneMessages.scrollTop = zoneMessages.scrollHeight;
  }
  function noteLocale(texte, genre) { ajouterMessage({ id: "l" + Math.random(), texte, genre, tour: partie?.tour }); }
  async function chargerTchat() {
    const id = partie.id;
    const { data } = await BG.sb.from("gb_messages").select("*").eq("partie_id", id).order("id", { ascending: false }).limit(80);
    if (partie?.id !== id) return;
    const ids = new Set(messages.map((m) => m.id));
    const fusion = messages.filter((m) => m.partie_id === id || /^[le]/.test(String(m.id)));
    let change = fusion.length !== messages.length;
    for (const m of (data || []).reverse()) {
      if (ids.has(m.id)) continue;
      const i = fusion.findIndex((x) => x.attente && x.joueur === m.joueur && x.texte === m.texte);
      if (i >= 0) fusion[i] = m; else fusion.push(m);
      change = true;
    }
    if (!change) return;   // rien de neuf : on ne touche pas au tchat (ni au défilement)
    fusion.sort((a, b) => (typeof a.id === "number" && typeof b.id === "number" ? a.id - b.id : 0));
    messages = fusion;
    renduTchat();
  }


  $("#gb-saisie").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#gb-champ"), texte = champ.value.trim();
    if (!texte || !partie) return;
    champ.value = "";
    // Affiché tout de suite chez moi, confirmé dès que le serveur l'a enregistré.
    const enAttente = { id: "e" + Math.random(), joueur: moi.id, pseudo: moi.pseudo, texte, genre: "message", tour: partie.tour, attente: true };
    ajouterMessage(enAttente);
    const retirerAttente = () => { const i = messages.indexOf(enAttente); if (i >= 0) { messages.splice(i, 1); renduTchat(); } };
    try {
      const { data: r, error } = await BG.sb.rpc("gb_deviner", { p_partie: partie.id, p_texte: texte });
      if (error) throw new Error(error.message || "Connexion au serveur impossible. Réessaie.");
      if (r.trouve) retirerAttente();
      chargerTchat();
      if (r.presque) noteLocale(`« ${texte} » : presque !`, "presque");
      if (r.trouve) { secret = { tour: partie.tour, propositions: null, mot: r.mot }; jouer("trouve"); }
      if (r.partie) recevoir(r.partie);
    } catch (err) {
      retirerAttente();
      noteLocale(err.message, "refus");
    }
  });

  // ------------------------------------------------------------ Petits sons (sans fichier)

  let audio = null;
  function jouer(genre) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const notes = genre === "trouve" ? [660, 880] : genre === "tour" ? [523, 659, 784] : genre === "autre" ? [740] : [440, 330];
      notes.forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = "sine"; o.frequency.value = f;
        const t = audio.currentTime + i * 0.09;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.25);
      });
    } catch { /* pas de son, tant pis */ }
  }
  function sonsDuChangement(avant, apres) {
    if (apres.statut === "choix" && avant.tour !== apres.tour && apres.dessinateur === moi.id) jouer("tour");
    if (apres.statut === "dessin" && avant.statut === "dessin" && apres.trouves.length > avant.trouves.length
        && !apres.trouves.slice(avant.trouves.length).some((t) => t.id === moi.id)) jouer("autre");
    if (apres.statut === "revelation" && avant.statut === "dessin" && !apres.revelation?.gains?.[moi.id] && apres.dessinateur !== moi.id) jouer("rate");
  }

  // ------------------------------------------------------------ Boutons

  function bouton(sel, zoneErreur, faire, texteAttente) {
    $(sel).addEventListener("click", async (e) => {
      e.preventDefault();
      const b = e.currentTarget, texte = b.textContent;
      b.disabled = true; $(zoneErreur).textContent = "";
      if (texteAttente) b.textContent = texteAttente;
      try { await faire(); } catch (err) { $(zoneErreur).textContent = err.message; }
      finally { b.disabled = false; if (b.textContent === texteAttente) b.textContent = texte; if (partie?.statut === "salon") renduSalon(); }
    });
  }
  bouton("#creer", "#erreur-accueil", async () => suivre((await appel("creer")).partie));
  bouton("#lancer", "#erreur-salon", async () => recevoir((await appel("lancer", { id: partie.id })).partie), "Lancement…");
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter", { id: partie.id }); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => recevoir((await appel("rejouer", { id: partie.id })).partie));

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
