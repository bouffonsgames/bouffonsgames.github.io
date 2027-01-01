// Ball vs Ball : de 2 à 4 joueurs, chaque joueur est une bille avec sa photo de profil.
// 1. Draft : 1 pouvoir, puis 2 passifs (cartes.js), avec un rang commun à chaque tour.
// 2. Placement : chacun appuie dans sa zone, tire vers l'arrière pour viser, puis lâche.
// 3. Combat : le serveur donne une heure de départ ; chaque écran rejoue exactement la même simulation (simulation.js).
//    Le premier écran qui voit la fin l'envoie au serveur.
(() => {
  let TAILLE = 640, MILIEU = 320, ECH = 1;   // le terrain affiché : 640 à 2 joueurs, plus grand à 3 et 4 (voir cadrer) ; ECH : agrandissement par rapport à 640, la taille connue du serveur
  const RAYON = 48, ANNEAU = 6;   // ANNEAU : épaisseur du contour de couleur
  const COULEURS = [
    { nom: "Rouge", bille: "#ee2638", fond: "#ff4d5e", bord: "#d6283f", zone: "rgba(255,77,94,.16)", lueur: "rgba(255,77,94,.6)" },
    { nom: "Bleu", bille: "#1f86f2", fond: "#3fa9ff", bord: "#1677c9", zone: "rgba(63,169,255,.16)", lueur: "rgba(63,169,255,.6)" },
    { nom: "Vert", bille: "#14bd68", fond: "#3ee08f", bord: "#17a35e", zone: "rgba(62,224,143,.15)", lueur: "rgba(62,224,143,.6)" },
    { nom: "Jaune", bille: "#f7ae0c", fond: "#ffc83d", bord: "#d19a00", zone: "rgba(255,200,61,.15)", lueur: "rgba(255,200,61,.6)" },
  ];
  // Zones de départ (comme le serveur, bvb_zone) : 2 = moitiés, 3 = bandes verticales, 4 = carrés.
  function zone(place, n) {
    if (n === 4) { const c = place % 2, l = Math.floor(place / 2); return { x0: c * MILIEU, x1: (c + 1) * MILIEU, y0: l * MILIEU, y1: (l + 1) * MILIEU }; }
    const w = TAILLE / (n === 3 ? 3 : 2);
    return { x0: place * w, x1: (place + 1) * w, y0: 0, y1: TAILLE };
  }
  const nbJoueurs = (p) => p.joueurs.length;
  // Rendu de l'arène (arene.js) : thème de la map, cache statique, réactions des murs. Les camps colorent les liserés.
  const arenes = {}; let arene = null;
  const MAPS = ["ardoise", "temple", "desert"], CLE_MAP = "bvb-map-simulation"; let mapSim = MAPS[0];   // la map au choix, dans la simulation seulement ; les vraies parties gardent la première
  try { const lue = localStorage.getItem(CLE_MAP); if (MAPS.includes(lue)) mapSim = lue; } catch { /* stockage bloqué */ }
  function cadrer(p) {   // à appeler avant de dessiner ou de lire un doigt : le terrain de cette partie
    const t = p ? p.taille || BVB.sim.tailleArene(nbJoueurs(p)) : 640; TAILLE = t; MILIEU = t / 2; ECH = t / 640; BVB.grand = ECH; BVB.sim.poserArene(t);
    const map = p?.local ? mapSim : MAPS[0];
    arene = arenes[map + t] ||= BVB.arenaRenderer ? BVB.arenaRenderer.creer({ taille: t, marge: 12, theme: map,
      camps: (n) => Array.from({ length: Math.max(2, n) }, (_, i) => ({ couleur: COULEURS[i].fond, zone: zone(i, Math.max(2, n)) })) }) : null;
  }
  cadrer(null);
  const places = (p) => Array.from({ length: nbJoueurs(p) }, (_, i) => i);

  const jeu = BG.partieCommune({
    rpc: "ball_vs_ball", table: "bvb_parties", minJoueurs: 2, salonJoueursPerso: true, optionsLancer: { bonus: true },   // bonus : en Classique, le vainqueur d'une manche améliore un passif de plus
    rendu: { salon: renduSalon, jeu: renduJeu, fin: renduFin },
    tic,
    avantRendu: (p, avant) => { adapterDuel(p); if (montrerVS(p, avant)) ouvrirVS(p); },
    // Pendant le draft et le choix, le serveur envoie à tous une partie sans les choix (supabase/96) : on lui demande la nôtre.
    demarrage: () => demanderSimulation(),
    partiel: (p) => p.joueurs.some((j) => j.id === jeu.moi?.id && j.cache),
    completer: async (p) => { const { data, error } = await BG.sb.rpc("bvb_voir", { p_code: p.code }); if (error) throw error; return data; },
  });
  const { $, echapper: esc } = jeu;
  const moi = () => jeu.partie?.joueurs.find((j) => j.id === jeu.moi?.id) || {};
  const joueurPlace = (p, place) => p.joueurs.find((j) => j.place === place) || {};
  // Manches (mode Classique) : 1 = le build, 2 et 4 = un nouveau passif, 3 et 5 = une amélioration.
  const classique = (p) => p?.mode === "classique";
  const duel = (p) => nbJoueurs(p) + (p.partis?.length || 0) === 2;   // 1 contre 1 : premier à 3 ; sinon 5 manches aux points
  const roleManche = (m) => (m <= 1 ? "build" : m === 2 || m === 4 ? "passif" : "amelioration");
  const etapeBonus = (p) => p?.statut === "choix" && moi().etape === "bonus";   // le vainqueur de la manche, après son choix normal
  const ameliore = (p) => p?.statut === "choix" && (roleManche(p.manche) === "amelioration" || etapeBonus(p));
  const NOMS_ROLES = { build: "Le build", passif: "Nouveau passif", amelioration: "Amélioration" };
  const scoreDe = (j) => +j?.score || 0;

  // ------------------------------------------------------------ Photos de profil
  const photos = {};
  function photo(j) {
    if (!j?.avatar) return null;
    if (!photos[j.avatar]) { const im = new Image(); im.decoding = "async"; im.src = j.avatar; photos[j.avatar] = im; }
    const im = photos[j.avatar];
    return im.complete && im.naturalWidth ? im : null;
  }
  const pastille = (j, place) => j?.avatar
    ? `<span class="bvb-pp" style="--c:${COULEURS[place]?.fond || "#888"}"><img src="${esc(j.avatar)}" alt=""></span>`
    : `<span class="bvb-pp" style="--c:${COULEURS[place]?.fond || "#888"}"><b>${jeton(j)}</b></span>`;

  // Sans photo : l'initiale ; 🎯 pour une bille test ; l'emoji de son pouvoir pour l'adversaire du simulateur.
  const jeton = (j) => j?.adverse && !j.sac ? BVB.CARTES[(j.cartes || [])[0]]?.emoji || "🤖" : j?.bot ? "🤖" : j?.test ? "🎯" : esc((j?.pseudo || "?")[0].toUpperCase());

  // ------------------------------------------------------------ Salon
  // La simulation est ouverte à tout le monde. Les pouvoirs en test (BVB.EN_TEST), eux, restent au compte de l'auteur (colonne « tirage » de bvb_acces_maintenance), dans la bibliothèque comme dans la simulation.
  // Les images des cartes, prêtes avant le premier choix (sur ordinateur seulement : ailleurs, elles ne servent pas).
  if (matchMedia("(min-width: 1240px)").matches) addEventListener("load", () => setTimeout(() => {
    for (const k of [0, 1, 2]) for (const n of [`carte_${k}_1`, `carte_${k}_2`, `carte_${k}_3`, `etoile_${k}`]) new Image().src = `sprites/cartes/${n}.webp`;
    for (const id in BVB.CARTES) if (montrable(id)) new Image().src = `sprites/icones/${id}.webp`;
  }, 1500));
  let voitTests = false; const montrable = (id) => !BVB.CARTES[id].retiree && (voitTests || !BVB.EN_TEST.has(id));
  function demanderSimulation() {
    BG.sb?.rpc("bvb_tirage_permis").then(({ data, error }) => { voitTests = !error && data === true;
      if (voitTests) { renduBiblio(); if (jeu.partie && simulable(jeu.partie)) jeu.rendu(); }
      else if (!error) { const C = [duo.local.moi, ...duo.local.advs, duo.test.adv].filter((c) => BVB.EN_TEST.has(c.cartes[0])); for (const c of C) c.cartes[0] = c === duo.local.moi ? "prisonnier" : "ange"; }   // un autre compte sur le même appareil
    }, () => {});
  }
  // ------------------------------------------------------------ Classé (supabase/95) : mon Elo, et une partie contre un bot. L'Elo est compté par le serveur à la fin de la partie.
  let classe = null, classement = null;   // classe : { elo, parties, victoires, en_cours } ; classement : { total, joueurs }
  // Rangs du classé : on commence à 1000, en Bronze. min : l'Elo d'entrée.
  const RANGS_ELO = [{ nom: "Bronze", min: 0, c: ["#f0b48a", "#cc8052", "#96532f"] }, { nom: "Argent", min: 1100, c: ["#f3f7ff", "#b9c6dc", "#8090ad"] }, { nom: "Or", min: 1300, c: ["#fff0a8", "#f5b93f", "#c17d1b"] },
    { nom: "Diamant", min: 1550, c: ["#e2fbff", "#7fd6f5", "#3f94d6"] }, { nom: "Maître", min: 1800, c: ["#ffd3f3", "#c07bf0", "#7a3fc4"] }];
  const rangElo = (elo) => { let i = 0; while (i < RANGS_ELO.length - 1 && elo >= RANGS_ELO[i + 1].min) i++; return i; };
  // Écusson d'un rang : deux faces, une lumière à gauche et une étoile.
  const ecusson = (i) => { const [a, b, c] = RANGS_ELO[i].c; return `<svg class="bvb-ecusson" viewBox="0 0 100 112" aria-hidden="true"><path fill="${c}" d="M50 2 94 18v42c0 24-18 40-44 50C24 100 6 84 6 60V18Z"/><path fill="${b}" d="M50 12v86C29 89 15 77 15 59V25Z"/><path fill="${b}" opacity=".62" d="M50 12v86c21-9 35-21 35-39V25Z"/><path fill="${a}" d="m50 27 8.6 17.8 19.6 2.7-14.3 13.6 3.5 19.4L50 71.200l-17.400 9.300 3.500-19.400-14.300-13.600 19.600-2.700Z"/><path fill="#fff" opacity=".45" d="M50 27v44.200L32.600 80.500l3.500-19.400-14.300-13.600 19.600-2.700Z"/></svg>`; };
  async function rpcClasse(action) {
    if (!jeu.moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
    const { data, error } = await BG.sb.rpc("bvb_classe", { action });
    if (error) throw new Error(error.message || "Connexion au serveur impossible. Réessaie.");
    return data;
  }
  function renduClasse() {
    const c = classe, d = c ? c.parties - c.victoires : 0;
    jeu.poser("#bvb-elo", `<small>Ton Elo</small><b>${c ? c.elo : "…"}</b><span>${!c ? "" : !c.parties ? "Aucune partie classée" : `${c.victoires} victoire${c.victoires > 1 ? "s" : ""} · ${d} défaite${d > 1 ? "s" : ""}`}</span>`);
    const i = c ? rangElo(c.elo) : 0, r = RANGS_ELO[i], suite = RANGS_ELO[i + 1], part = !c ? 0 : !suite ? 100 : Math.max(3, Math.min(100, (c.elo - (i ? r.min : 800)) / (suite.min - (i ? r.min : 800)) * 100));   // Bronze : la barre part de 800
    jeu.poser("#bvb-rang", !c ? "" : `${ecusson(i)}<b>${r.nom}</b><div class="bvb-rang-barre" style="--p:${part.toFixed(1)}%;--c:${r.c[1]}"><i></i></div><small>${suite ? `Encore ${suite.min - c.elo} points pour ${suite.nom}` : "Le plus haut rang"}</small>`);
    const l = classement?.joueurs, ligne = (j) => { const k = rangElo(j.elo); return `<li class="${j.moi ? "moi" : ""}"><span class="place">${j.place <= 3 ? ["🥇", "🥈", "🥉"][j.place - 1] : j.place}</span>${j.avatar ? `<span class="bvb-pp"><img src="${esc(j.avatar)}" alt="" loading="lazy"></span>` : `<span class="bvb-pp"><b>${esc((j.pseudo || "?")[0].toUpperCase())}</b></span>`}<span class="nom"><b>${esc(j.pseudo)}</b><small><i>${RANGS_ELO[k].nom} · </i>${j.victoires} V · ${j.parties - j.victoires} D</small></span>${ecusson(k)}<b class="elo">${j.elo}</b></li>`; };
    jeu.poser("#bvb-classement", `<h2>Classement</h2>` + (!l ? `<p>Chargement…</p>` : !l.length ? `<p>Personne n'a encore fini de partie classée. À toi de prendre la première place !</p>` : `<ol>${l.map(ligne).join("")}</ol>`) +
      `<div class="bvb-rangs">${RANGS_ELO.map((x, k) => `<span class="${c && k === i ? "actif" : ""}">${ecusson(k)}<b>${x.nom}</b><small>${k ? "dès " + x.min : "départ"}</small></span>`).join("")}</div>`);
    $("#classe-quittee").textContent = !c?.en_cours ? "" : c.compte ? "Tu as quitté ta partie : elle compte comme une défaite." : "Tu as quitté ta partie pendant la manche 1 contre un bot : elle ne compte pas.";
  }
  async function ouvrirClasse() {
    if (!jeu.moi) return BG.ouvrirPseudo();
    $("#erreur-classe").textContent = ""; renduClasse(); jeu.montrer("classe");
    BG.sb.rpc("bvb_classement").then(({ data, error }) => { if (!error && data) { classement = data; renduClasse(); } }, () => {});
    try { classe = await rpcClasse("etat"); renduClasse(); } catch (err) { $("#erreur-classe").textContent = err.message; }
  }
  $("#ouvrir-classe")?.addEventListener("click", ouvrirClasse);
  $("#quitter-classe")?.addEventListener("click", () => jeu.montrer("accueil"));
  // Recherche de partie : une petite fenêtre. On demande au serveur toutes les 2 s s'il y a quelqu'un ; à tout moment, on peut prendre un bot.
  let recherche = null;   // { debut, minuteur, occupe }
  const fermerRecherche = () => { if (!recherche) return; clearInterval(recherche.minuteur); recherche = null; $("#bvb-recherche").hidden = true; };
  async function lancerClasse() {   // ouvre la recherche ; une partie quittée est abandonnée par le serveur
    if (recherche) return;
    const c = await rpcClasse("etat"); classe = c;
    const s = recherche = { avant: c.en_cours, debut: Date.now(), dernier: 0, occupe: false }, j = jeu.moi, m = $("#bvb-recherche");
    $("#recherche-titre").textContent = "Recherche d'un adversaire"; $("#recherche-erreur").textContent = ""; $("#recherche-bot").disabled = $("#recherche-annuler").disabled = false; m.classList.remove("trouve");
    jeu.poser("#recherche-moi", `<span class="bvb-pp">${j.avatar ? `<img src="${esc(j.avatar)}" alt="">` : `<b>${esc((j.pseudo || "?")[0].toUpperCase())}</b>`}</span><b>${esc(j.pseudo)}</b><small>${RANGS_ELO[rangElo(c.elo)].nom} · ${c.elo}</small>`);
    jeu.poser("#recherche-autre", `<span class="bvb-pp vide"><b>?</b></span><b>…</b><small>&nbsp;</small>`);
    m.hidden = false; $("#recherche-bot").focus();
    const tour = async () => {
      if (recherche !== s) return;
      const sec = Math.floor((Date.now() - s.debut) / 1000); if (!s.trouve) $("#recherche-temps").textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
      if (s.occupe || Date.now() - s.dernier < 1900) return;
      s.occupe = true; s.dernier = Date.now();
      try {
        const p = await rpcClasse("chercher"); if ($("#recherche-erreur").textContent) $("#recherche-erreur").textContent = "";
        if (p?.id) return trouve(s, p);
      } catch (err) { if (recherche === s) $("#recherche-erreur").textContent = err.message; }
      s.occupe = false;
    };
    s.minuteur = setInterval(tour, 250); tour();
  }
  // Un adversaire est là : on le montre un instant, puis la partie s'ouvre. La partie existe déjà : elle s'ouvre même si on vient de fermer la fenêtre.
  function trouve(s, p) {
    if (recherche !== s) { fermerRecherche(); return jeu.suivre(p); }
    s.trouve = true; s.occupe = true; BVB.son("choix");
    const a = p.joueurs.find((j) => j.id !== jeu.moi.id) || {};
    $("#recherche-titre").textContent = "Adversaire trouvé !"; $("#recherche-temps").textContent = ""; $("#recherche-bot").disabled = $("#recherche-annuler").disabled = true; $("#bvb-recherche").classList.add("trouve");
    jeu.poser("#recherche-autre", `<span class="bvb-pp">${a.avatar ? `<img src="${esc(a.avatar)}" alt="">` : `<b>${esc((a.pseudo || "?")[0].toUpperCase())}</b>`}</span><b>${esc(a.pseudo || "?")}</b><small>${a.elo != null ? `${RANGS_ELO[rangElo(+a.elo)].nom} · ${+a.elo}` : ""}</small>`);
    setTimeout(() => { fermerRecherche(); jeu.suivre(p); }, 1500);
  }
  $("#recherche-bot")?.addEventListener("click", async () => {
    const s = recherche; if (!s || s.trouve) return; s.occupe = true; $("#recherche-bot").disabled = $("#recherche-annuler").disabled = true;
    try { const p = await rpcClasse("lancer"); if (p.joueurs.some((j) => j.bot)) { fermerRecherche(); jeu.suivre(p); BVB.son("choix"); } else trouve(s, p); }   // un vrai joueur vient de nous trouver : c'est lui qu'on joue
    catch (err) { s.occupe = false; $("#recherche-erreur").textContent = err.message; $("#recherche-bot").disabled = $("#recherche-annuler").disabled = false; }
  });
  async function annulerRecherche() {
    const s = recherche; if (!s || s.trouve) return; fermerRecherche();
    try { const c = await rpcClasse("annuler"); classe = c; if (c.en_cours && c.en_cours !== s.avant && !jeu.partie) jeu.suivre(await rpcClasse("lancer")); else renduClasse(); } catch { /* sans nouvelles de nous, le serveur nous retire de la file en quelques secondes */ }
  }
  $("#recherche-annuler")?.addEventListener("click", annulerRecherche);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && recherche) annulerRecherche(); });
  $("#lancer-classe")?.addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true; $("#erreur-classe").textContent = "";
    try { await lancerClasse(); } catch (err) { $("#erreur-classe").textContent = err.message; }
    b.disabled = false;
  });
  // « Nouvelle partie classée » : la même recherche, depuis l'écran de fin.
  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.("#rejouer"); if (!b || !jeu.partie?.classee) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (b.disabled) return;
    b.disabled = true; $("#erreur-fin").textContent = "";
    try { await lancerClasse(); } catch (err) { $("#erreur-fin").textContent = err.message; }
    b.disabled = false;
  }, true);
  // Quitter pendant une partie classée : tout de suite, sans attendre les 45 s. On peut relancer une recherche dans la foulée.
  const fermerAbandon = () => { $("#bvb-abandon").hidden = true; };
  $("#quitter-partie")?.addEventListener("click", () => {
    const p = jeu.partie; if (!p?.classee) return;
    $("#abandon-info").textContent = p.joueurs.some((j) => j.test) && (p.manche || 1) < 2 ? "C'est la manche 1 contre un bot : tu ne perds pas d'Elo." : "Elle comptera comme une défaite, et tu perdras de l'Elo.";
    $("#erreur-abandon").textContent = ""; $("#bvb-abandon").hidden = false; $('[data-abandon="non"]').focus();
  });
  $("#bvb-abandon")?.addEventListener("click", async (e) => {
    const choix = e.target.id === "bvb-abandon" ? "non" : e.target.closest("[data-abandon]")?.dataset.abandon; if (!choix) return;
    if (choix === "non" || !jeu.partie?.classee) return fermerAbandon();
    const l = [...$("#bvb-abandon").querySelectorAll("button")]; l.forEach((b) => (b.disabled = true));
    try { await jeu.appel("quitter"); fermerAbandon(); jeu.quitterVue(); await ouvrirClasse(); if (choix === "jouer") await lancerClasse(); }
    catch (err) { $($("#bvb-abandon").hidden ? "#erreur-classe" : "#erreur-abandon").textContent = err.message; }
    l.forEach((b) => (b.disabled = false));
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fermerAbandon(); });
  // Partie classée en cours : la page dit au serveur qu'on est là. Sans nouvelles pendant 45 s, on a quitté (supabase/103).
  let presence = { id: null, t: 0 };
  setInterval(() => {
    const p = jeu.partie; if (!p?.classee || p.statut === "finie" || p.statut === "salon") return;
    if (presence.id === p.id && Date.now() - presence.t < 10000) return;
    presence = { id: p.id, t: Date.now() }; rpcClasse("present").catch(() => { if (presence.id === p.id) presence.t = Date.now() - 7000; });
  }, 1000);
  // Fin d'un combat classé : le serveur refait le combat et annonce le vainqueur (supabase/functions/bvb-verifier). On insiste tant que le combat n'est pas validé.
  async function verifierCombat(p) {
    for (let essai = 0; jeu.partie?.id === p.id && jeu.partie.numero === p.numero && jeu.partie.statut === "combat"; essai++) {
      let attente = Math.min(8000, 1000 * 2 ** essai);
      try {
        const { data, error } = await BG.sb.functions.invoke("bvb-verifier", { body: { code: p.code } });
        if (!error && data?.partie) return jeu.recevoir(data.partie);
        if (!error && data?.attendre) attente = Math.min(8000, data.attendre + 200);
      } catch { /* nouvel essai */ }
      await new Promise((ok) => setTimeout(ok, attente));
    }
  }
  // Fin d'une partie classée : on laisse la partie et on revient à son Elo.
  $("#retour-classe")?.addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { await jeu.appel("quitter"); jeu.quitterVue(); await ouvrirClasse(); } catch (err) { $("#erreur-fin").textContent = err.message; }
    b.disabled = false;
  });
  function renduFinClasse(p) {
    const el = $("#fin-elo"), e = p.classee && (p.elo?.joueurs ? p.elo.joueurs[jeu.moi?.id] : p.elo); el.hidden = !e; $("#retour-classe").hidden = !p.classee;
    if (e) jeu.poser(el, `<small>Ton Elo</small><b>${e.apres}</b><span class="${e.gain < 0 ? "perdu" : "gagne"}">${e.gain < 0 ? "−" : "+"}${Math.abs(e.gain)}</span>${ecusson(rangElo(e.apres))}${rangElo(e.apres) !== rangElo(e.avant) ? `<em>${rangElo(e.apres) > rangElo(e.avant) ? "Tu passes en" : "Tu redescends en"} ${RANGS_ELO[rangElo(e.apres)].nom}${rangElo(e.apres) > rangElo(e.avant) ? " !" : ""}</em>` : ""}`);
    if (!$("#rejouer").disabled) $("#rejouer").textContent = p.classee ? "Nouvelle partie classée" : "Revanche";
  }
  function renduSalon(p) {
    const hote = p.hote === jeu.moi.id;
    const liste = [p.joueurs.find((j) => j.id === p.hote), ...p.joueurs.filter((j) => j.id !== p.hote)];
    const siege = (j, place) => j
      ? `<div class="bvb-siege" data-place="${place}">${pastille(j, place)}<b>${esc(j.pseudo)}</b><small>${[j.id === jeu.moi.id ? "Toi" : j.test ? "Entraînement" : "", COULEURS[place].nom].filter(Boolean).join(" · ")}</small></div>`
      : `<div class="bvb-siege vide" data-place="${place}"><span class="bvb-pp vide"><b>?</b></span><b>En attente…</b><small>Invite un ami</small></div>`;
    const sieges = liste.map((j, i) => siege(j, i));
    if (liste.length < 4) sieges.push(siege(null, liste.length));
    jeu.poser("#bvb-duel", sieges.join(`<span class="vs">VS</span>`));
    const test = p.joueurs.some((j) => j.test);
    jeu.poser("#bvb-test", !hote ? (p.mode_test ? `<span class="bvb-mode-test actif">🧪 Mode test activé : toutes les cartes au choix</span>` : "")
      : (p.joueurs.length < 4 ? `<button type="button" class="bouton bvb-bouton-test" data-test="ajouter_test">🎯 Ajouter une bille test</button>` : "") +
        (test ? `<button type="button" class="bouton lien" data-test="retirer_test">Retirer les billes test</button>` : ""));
    const n = p.joueurs.length, modes = [
      ["rapide", "⚡ Partie rapide", "Une seule manche"],
      ["classique", "🏆 Classique", n > 2 ? "5 manches, aux points" : "BO5 : premier à 3 manches"]];
    jeu.poser("#bvb-mode", hote
      ? `<div class="bvb-modes" role="group" aria-label="Mode de jeu">${modes.map(([m, t, d]) => `<button type="button" class="bvb-mode${(p.mode || "rapide") === m ? " actif" : ""}" data-mode="${m}" aria-pressed="${(p.mode || "rapide") === m}"><b>${t}</b><small>${d}</small></button>`).join("")}</div>` +
        (classique(p) ? `<p class="bvb-mode-aide">On garde son pouvoir toute la partie. Manche 1 : 1 pouvoir et 2 passifs · manches 2 et 4 : un nouveau passif · manches 3 et 5 : on améliore son pouvoir ou un passif · le vainqueur d'une manche améliore un passif en plus.</p>` : "")
      : `<p class="bvb-mode-info">${classique(p) ? `🏆 Mode Classique · ${n > 2 ? "5 manches, aux points" : "premier à 3 manches"}` : "⚡ Partie rapide · une seule manche"}</p>`);
    $("#lancer").textContent = classique(p) ? "Lancer la partie" : "Lancer le combat";
    $("#salon-info").textContent = p.joueurs.length < 2 ? "Invite des amis (jusqu'à 4 joueurs), ou entraîne-toi contre des billes test."
      : `${p.joueurs.length} joueurs${hote ? "" : " · en attente de l'hôte…"}`;
  }
  $("#bvb-mode").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-mode]"); if (!b || b.classList.contains("actif")) return;
    b.disabled = true; $("#erreur-salon").textContent = "";
    try { jeu.recevoir(await jeu.appel("mode", { mode: b.dataset.mode })); BVB.son("choix"); } catch (err) { $("#erreur-salon").textContent = err.message; }
    b.disabled = false;
  });
  $("#bvb-test").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-test]"); if (!b) return;
    b.disabled = true; $("#erreur-salon").textContent = "";
    try { jeu.recevoir(await jeu.appel(b.dataset.test)); } catch (err) { $("#erreur-salon").textContent = err.message; }
    b.disabled = false;   // le bouton reste le même d'un ajout à l'autre : on le réactive toujours
  });

  // ------------------------------------------------------------ Simulation (simulation.js : identique sur tous les écrans)
  const SIM = BVB.sim, { PAS, S, REGLES } = SIM;
  // Passifs Argent et Or : invisibles (demandé le 27 décembre). Leurs effets marchent, mais rien ne se dessine ; seuls les Prismatiques se voient. Ici, « a » répond « non » pour eux.
  // Un passif n'a de dessin que si on en a absolument besoin pour comprendre le combat (demandé le 28 décembre) : transformation, renaissance, invincibilité, coup absorbé. Tous les autres, Prismatiques compris, sont invisibles.
  const PASSIFS_VISIBLES = new Set(["bulle", "dernier_souffle", "forme_finale", "poupee", "intouchable"]);
  const cachee = (id) => BVB.CARTES[id]?.type === 1 && !PASSIFS_VISIBLES.has(id);
  const a = (b, id) => SIM.a(b, id) && !cachee(id), nv = SIM.nv, V = SIM.V, vivant = SIM.vivant, versUnite = SIM.unite, ailes = SIM.ailes, angleBlast = SIM.angleBlast;
  const CANON_LONG = 30;   // longueur du canon qui dépasse de la boule
  const termine = SIM.termine;
  const enVie = (b) => vivant(b) && !b.clone;

  // État affiché du combat en cours (rejoué depuis le départ si on arrive en retard).
  let sim = null;
  // Explosions et impacts en couches (impacts.js). La balle de tourelle utilise le même préréglage que le canon, en plus petit.
  function impact(s, preset, e, taille = 1) {
    if (!BVB.ImpactVFXSystem) return false;
    const base = BVB.ImpactVFXSystem.PRESETS[preset].radius;
    (s.vfx ??= new BVB.ImpactVFXSystem()).spawn({ preset, x: e.x, y: e.y, radius: preset === "bomb" ? e.rayon : base * taille * (e.k === "balle" ? 0.66 : 1), angle: e.dx || e.dy ? Math.atan2(e.dy, e.dx) : undefined,
      seed: Math.round(e.x * 7 + e.y * 13), color: COULEURS[e.place]?.fond });
    return true;
  }
  const etatAffiche = (bs, extra = {}) => ({ bs, n: 0, fini: false, envoye: false, fx: BVB.effets(), sam: BVB.SamouraiVFX && bs.some((b) => b.pouvoir === "samourai") ? new BVB.SamouraiVFX() : null, po: BVB.harponneur && bs.some((b) => b.pouvoir === "poseidon") ? BVB.harponneur.etat() : null, secousse: 0, flashEcran: 0, compte: null, fete: false,
    flash: bs.map(() => 0), mort: bs.map(() => 0), traces: bs.map(() => []), ecrase: bs.map(() => ({ f: 0, a: 0 })), rot: bs.map(() => 0),
    elec: bs.map(() => 0), bouclier: bs.map(() => 0), canonAng: bs.map(() => 0), recul: bs.map(() => 0), aile: bs.map(() => 0), filFlash: bs.map(() => 0),
    tRecul: {}, bombeClics: {}, tAng: {}, esquive: bs.map(() => 0), souffle: bs.map(() => 0), sangFroid: bs.map(() => 0), apparait: bs.map(() => 1), oeilA: bs.map(() => 0),
    gluFils: [], fantomes: [], cle: BVB.chrono ? bs.map(BVB.chrono.etat) : [], masses: BVB.chaos ? bs.map((b) => BVB.chaos.etat(b)) : [], nids: BVB.parasite ? bs.map(BVB.parasite.etat) : [], noeuds: BVB.ballon ? bs.map(BVB.ballon.etat) : [], champs: BVB.champ ? bs.map(BVB.champ.etat) : [], pot: bs.map((b) => ({ a: Math.atan2(-b.vy, -b.vx), t: 0 })), tic: 0, gonfle: bs.map(() => 0), murs: arene ? arene.tampon() : null,
    ange: bs.map((b) => (b.pouvoir === "ange" && BVB.ange ? BVB.ange.etat() : null)), ...extra });
  // Passifs qui changent ou grandissent d'une manche à l'autre : quelques mots au-dessus de ma bille, au début du combat.
  function annoncesDebut(p) {
    const j = (p.joueurs || []).find((x) => x.id === jeu.moi?.id), l = []; if (!j) return l;
    const nom = (c) => BVB.CARTES[c]?.nom || c, cu = j.cumuls || {}, a_ = (c) => (j.cartes || []).includes(c), v = (c, cle) => { const x = REGLES[c][cle]; return Array.isArray(x) ? x[Math.max(1, +j.niveaux?.[j.cartes.indexOf(c)] || 1) - 1] : x; };
    for (const x of j.changes || []) l.push(x.vers ? `${nom(x.de)} → ${nom(x.vers)}` : `${nom(x.carte)} : niveau ${x.niveau}`);
    if (a_("metamorphose") && j.forme) l.push(`Métamorphose : ${nom(j.forme)}`);
    if (a_("entrainement") && cu.entrainement) l.push(`Entraînement : +${Math.round(v("entrainement", "bonus") * (cu.entrainement + 1) * 100)} %`);
    if (a_("rancune") && cu.rancune) l.push(`Rancune : +${Math.round(v("rancune", "bonus") * cu.rancune * 100)} %`);
    if (a_("acier") && cu.acier) l.push(`Cœur d'acier : +${Math.floor(v("acier", "pv") * cu.acier)} PV`);
    if (a_("croissance") && cu.croissance) l.push(`Croissance : +${Math.round(v("croissance", "pv") * (cu.croissance + 1))} PV`);
    if (a_("moisson") && cu.moisson) l.push(`Moissonneur : +${Math.round(Math.min(v("moisson", "max"), v("moisson", "pas") * cu.moisson) * 100)} %`);
    if (a_("quete")) l.push(cu.quete >= REGLES.quete.but ? "Quête réussie : chocs renforcés" : `Quête : ${cu.quete || 0} / ${REGLES.quete.but} chocs`);
    l.place = j.place; return l;
  }
  function preparerSim(p) {
    const cle = `${p.id}:${p.numero}:${duo.relance}`;
    if (sim?.cle === cle) return sim;
    sim = etatAffiche(SIM.creer(p), { cle, numero: p.numero, pour: { id: p.id, manche: p.manche || 1 }, ...(duo.relance ? { horloge: -1.5 } : {}), annonces: annoncesDebut(p) });   // combat relancé sur place : son propre compte à rebours
    enPause = unPas = false; redessiner = true;
    return sim;
  }
  // Stats du dernier combat (dégâts par carte), gardées pour l'écran de choix qui suit, même si on recharge la page.
  let statsManche = null;
  function garderStats(s) {
    if (!s.pour || simulable(jeu.partie)) return;
    statsManche = { ...s.pour, joueurs: s.bs.map(({ place }) => { const q = s.bs.stats[place]; return q && { inflige: q.inflige, subi: q.subi, soin: q.soin, det: q.det }; }) };
    try { sessionStorage.setItem("bvb_stats", JSON.stringify(statsManche)); } catch { /* stockage refusé */ }
  }
  function finirStats() {   // un autre écran a fini avant le nôtre : on termine le calcul du combat
    const s = sim; if (!s?.pour || s.fini || simulable(jeu.partie)) return;
    for (let k = 0; k < 240 * 300 && !termine(s.bs); k++) SIM.pas(s.bs);
    s.fini = true; garderStats(s);
  }
  function statsDe(p, place) {   // celles de la manche d'avant, si on les a
    if (!statsManche) try { statsManche = JSON.parse(sessionStorage.getItem("bvb_stats")); } catch { /* rien */ }
    return p.statut === "choix" && statsManche?.id === p.id && statsManche.manche === (p.manche || 1) - 1 ? statsManche.joueurs[place] : null;
  }
  function avancerSim(p, maintenant) {
    cadrer(p);
    const s = preparerSim(p);
    const cible = Math.floor(Math.max(0, maintenant - new Date(p.debut).getTime()) / 1000 / PAS);
    while (s.n < cible && !s.fini) {
      const ev = SIM.pas(s.bs); s.n++;
      if (ev.length && cible - s.n < 60) ev.forEach((e) => effet(s, e));   // arrivé en retard : pas d'effets pour ce qui est déjà passé
      if (ev.length && termine(s.bs)) { s.fini = true; garderStats(s); finir(s); }
    }
  }
  const VIOLET = "#b26bff", BLEU_ONDE = "#4fb3ff";
  // Les effets sont rangés par importance : un gros moment garde tout (secousse, éclair blanc, particules) ; le reste est discret, et encore plus à 3 et 4 joueurs.
  const GROS = new Set(["mort", "justesse", "subite", "bombeBoom", "supernova", "dong", "minuit", "angeTir", "comboFin", "superCoup", "feuBoum", "pop", "vidange", "explosionFinale", "anneauBrise", "dernierSouffle", "forme", "poupee", "bulle", "enchaine", "cellulePrise"]);
  const discret = (s) => { const n = s.bs.length; return n >= 4 ? 0.35 : n === 3 ? 0.45 : n === 2 ? 0.65 : 1; };
  function effet(s, e) {
    const gros = GROS.has(e.quoi) || (e.quoi === "degats" && e.type !== "dot" && e.montant >= SIM.ARRET.seuil) || (e.quoi === "choc" && e.force >= SIM.ARRET.seuil);
    const d = gros ? 1 : discret(s), sec = s.secousse || 0, fl = s.flashEcran || 0;
    s.fx.densite = d; effetBrut(s, e, gros); s.fx.densite = 1;
    if (!gros && d < 1) { s.secousse = Math.max(sec, Math.min(s.secousse, 5 * d)); s.flashEcran = Math.max(fl, Math.min(s.flashEcran, 0.12 * d)); }
    if (s.vfx) s.vfx.shake = s.bs.length >= 3 ? 0.55 : 0.8;
  }
  function effetBrut(s, e, fort) {
    const fx = s.fx, C = (i) => COULEURS[i]?.fond || "#ffffff", b = s.bs[e.place], son = s.muet ? () => {} : BVB.son, R = Math.random;
    switch (e.quoi) {
      case "degats": {
        s.flash[e.place] = 1;
        if (s.ange?.[e.place]) BVB.ange.touche(s.ange[e.place], e.montant);
        const cpt = s.compteurs?.[e.place];
        if (cpt?.actif && e.carte === "samourai") {   // enchaînement : un seul nombre qui grimpe, au lieu d'un texte par coup
          cpt.total += e.montant; cpt.txt = `−${Math.round(cpt.total)}`; cpt.pop = 1; if (cpt.fin) { cpt.actif = false; cpt.vie = 1; }
          break;
        }
        const m = Math.max(1, Math.round(e.montant)), lent = e.type === "dot", gros = fort;
        const col = e.carte === "pics" || e.carte === "puante" ? "#58ff9e" : e.carte === "parasite" ? "#c48bff" : e.carte === "feu" && lent ? "#ff9a3c"
          : lent && (e.carte === "samourai" || e.carte === "epines") ? "#ff4a5e" : e.type === "riposte" ? "#ff6a7a" : gros ? "#ffd23d" : "#ffffff";
        fx.texte(e.x, e.y - b.r - 16, `−${m}`, col, { taille: gros ? Math.min(54, 36 + m * 0.6) : lent ? 21 : m < 4 ? 22 : 27, vie: gros ? 1.15 : 0.85 });
        if (gros) { fx.anneau(e.x, e.y, b.r * 0.9, b.r + 44, 0.3, 7, "#ffd23d"); s.secousse = Math.max(s.secousse, Math.min(14, 6 + m * 0.35)); }
        if (e.crit && !cachee("critique")) { fx.texte(e.x, e.y - b.r - 52, "CRIT !", "#ffd23d", { taille: 34, vie: 0.85, vy: -40 }); s.secousse = Math.max(s.secousse, 8); son("crit", 1, 60); }
        if ((e.carte === "pics" || e.carte === "puante") && lent) { son("poison", 1, 60); for (let k = 0; k < 6; k++) fx.bulle(e.x + (R() - 0.5) * b.r, e.y + (R() - 0.5) * b.r, "#58ff9e"); }
        else if (a(b, "carapace")) s.bouclier[e.place] = 1;
        break;
      }
      case "soin": fx.texte(e.x + b.r * 0.9, e.y - b.r * 0.4, `+${e.montant}`, a(b, "regen") && !e.de ? "#5dff8f" : "#ff7890", { taille: 19, vy: -35, vie: 0.8 }); if (e.de && !cachee("vampire")) { fx.soin(e.de, e.place, e.x, e.y); son("soin", 1, 80); } break;
      case "choc": {
        const f = e.force;
        fx.choc(e.x, e.y, e.nx, e.ny, C(e.p1), C(e.p2), f);
        s.secousse = Math.max(s.secousse, 4 + f * 0.8);
        const ang = Math.atan2(e.ny, e.nx);
        s.ecrase[e.p1] = { f: 1, a: ang }; s.ecrase[e.p2] = { f: 1, a: ang };
        if (s.ange?.[e.p1]) BVB.ange.choc(s.ange[e.p1], f); if (s.ange?.[e.p2]) BVB.ange.choc(s.ange[e.p2], f);
        son("choc", Math.min(1.6, 0.6 + f / 12));
        break;
      }
      case "portail": {   // Portail : elle entre dans un mur et ressort d'un autre
        const c2 = C(e.place), g = e.n;
        s.traces[e.place].length = 0;
        fx.lueur(e.x1, e.y1, 110, 0.18, c2); fx.lueur(e.x2, e.y2, 130 + g * 14, 0.22, "#ffffff");
        const { nx, ny } = e;
        for (let k = 0; k < 8 + g * 2; k++) { const z = (R() - 0.5) * 90, v = 200 + R() * 320; fx.trait(e.x2 - ny * z, e.y2 + nx * z, nx * v - ny * z * 2, ny * v + nx * z * 2, 0.22 + R() * 0.15, 2.5, k % 2 ? c2 : "#ffffff"); }
        son("vwoosh", 0.45 + g * 0.1, 60); break;
      }
      case "portailChoc": if (e.n > 1) { fx.anneau(e.x, e.y, 10, 40 + e.n * 24, 0.35, 3 + e.n, C(e.place)); fx.lueur(e.x, e.y, 60 + e.n * 40, 0.2, "#ffffff"); s.secousse = Math.max(s.secousse, 4 + e.n * 2); for (let k = 0; k < e.n * 6; k++) { const an = R() * 6.28, v = 250 + R() * 120 * e.n; fx.trait(e.x, e.y, Math.cos(an) * v, Math.sin(an) * v, 0.28, 3, k % 2 ? C(e.place) : "#ffffff"); } if (e.n > 2) son("boom", 0.2 + e.n * 0.1); } break;
      case "portailPerdu":   // Portail : un coup reçu a cassé son élan
        fx.anneau(e.x, e.y, b.r + 14 + e.n * 8, b.r, 0.22, 3 + e.n * 0.6, C(e.place));
        for (let k = 0; k < 4 + e.n * 3; k++) { const an = R() * 6.28, v = 90 + R() * 170; fx.eclat(e.x + Math.cos(an) * b.r, e.y + Math.sin(an) * b.r, Math.cos(an) * v, Math.sin(an) * v, 0.3 + R() * 0.25, 3 + R() * 4, k % 2 ? C(e.place) : "#8b93a7"); }
        if (e.n > 1) son("vwoosh", 0.25, 120); break;
      case "roulettePret": { const c2 = BVB.roulette.teinte(e.v) === "#1b1d26" ? "#ffd23d" : BVB.roulette.teinte(e.v); fx.anneau(b.x, b.y, b.r + 50, b.r + 80 + e.v, 0.35, 4, "#ffd23d"); for (let k = 0; k < 6 + e.v; k++) { const an = R() * 6.28, v = 120 + R() * 200; fx.eclat(b.x + Math.cos(an) * (b.r + 54), b.y + Math.sin(an) * (b.r + 54), Math.cos(an) * v, Math.sin(an) * v, 0.35 + R() * 0.3, 3 + R() * 4, k % 2 ? "#ffd23d" : c2); } son("crit", 0.35 + e.v / 48, 60); break; }   // Roulette
      case "rouletteChoc": {
        if (!e.v) { fx.texte(e.x, e.y - 40, "0", "#5dff8f", { taille: 40, vie: 1 }); son("pschit", 1, 50); break; }
        const g = e.v / 24; fx.anneau(e.x, e.y, 8, 50 + g * 110, 0.35, 4 + g * 6, "#ffd23d"); fx.lueur(e.x, e.y, 80 + g * 170, 0.22, "#ffe9a0"); s.secousse = Math.max(s.secousse, 3 + g * 14);
        for (let k = 0; k < 8 + g * 34; k++) { const an = R() * 6.28, v = 160 + R() * (200 + g * 260); fx.eclat(e.x, e.y, Math.cos(an) * v, Math.sin(an) * v, 0.35 + R() * 0.45, 3 + R() * 6, ["#ffd23d", "#fff6cf", "#e0182d"][k % 3]); }
        son("boom", 0.25 + g * 0.75); break;
      }
      case "jokerCarte": son("vwoosh", 0.22, 40); break;   // Joker
      case "jokerCombo": {   // plus le combo est rare, plus c'est gros
        const g = Math.min(9, e.force);
        fx.anneau(b.x, b.y, b.r, b.r + 50 + g * 12, 0.4, 4 + g * 0.6, "#ffd23d"); fx.lueur(b.x, b.y, 120 + g * 24, 0.25, "#ffe9a0"); if (g > 2) s.secousse = Math.max(s.secousse, 3 + g);
        for (let k = 0; k < 8 + g * 5; k++) { const an = R() * 6.28, v = 140 + R() * 220; fx.eclat(b.x + Math.cos(an) * b.r, b.y + Math.sin(an) * b.r, Math.cos(an) * v, Math.sin(an) * v, 0.4 + R() * 0.4, 3 + R() * 5, k % 2 ? "#ffd23d" : "#fff6cf"); }
        son("crit", Math.min(1, 0.45 + g * 0.07), 60); break;
      }
      case "jokerLance": son("vwoosh", 0.5, 30); break;
      case "carteTouche": for (let k = 0; k < (e.m > 1 ? 16 : 8); k++) { const an = R() * 6.28, v = 130 + R() * 240; fx.eclat(e.x, e.y, Math.cos(an) * v, Math.sin(an) * v, 0.25 + R() * 0.3, 3 + R() * 5, e.m > 1 ? (k % 2 ? "#ffd23d" : "#fff6cf") : k % 2 ? "#ffffff" : C(e.place)); } if (e.m > 1) fx.anneau(e.x, e.y, 6, 50, 0.25, 4, "#ffd23d"); son("choc", e.m > 1 ? 0.7 : 0.4, 40); break;
      case "missilePortail": fx.lueur(e.x, e.y, 60, 0.15, "#ffffff"); son("vwoosh", 0.3, 60); break;
      case "mur":
        if (b.pouvoir === "portail") break;   // il ne cogne pas le mur : il le traverse
        if (arene) arene.impact(s.murs, e.x, e.y, COULEURS[e.place]?.fond, e.boost && !cachee("rebond") ? 1.25 : 1);
        if (e.boost && !cachee("rebond")) { fx.rebond(e.x, e.y); son("rebond", 1, 50); } else { fx.poussiere(e.x, e.y); son("mur", 1, 70); } break;
      case "eclair": fx.eclair(e.dp, e.ap, e.rouge ? "#ff4a5e" : "#6fd0ff"); s.elec[e.ap] = 0.5; s.flashEcran = Math.max(s.flashEcran, e.rouge ? 0.05 : 0.14); s.secousse = Math.max(s.secousse, 6); son("eclair", e.rouge ? 0.6 : 1, 40); break;
      case "foudre": fx.eclair([e.x + (R() - 0.5) * 30, e.y - 260], e.cible, "#9fe0ff", 0.3); s.elec[e.cible] = 0.4; son("eclair", 0.7, 60); break;
      case "paralyse": s.elec[e.place] = Math.max(s.elec[e.place], 0.5); break;
      case "tir": { const l = BVB.canon ? BVB.canon.bout(b, nv(b, "canon")) : b.r + CANON_LONG; fx.tir(b.x + e.dx * l, b.y + e.dy * l, e.dx, e.dy, C(e.place)); } s.recul[e.place] = 1; if (nv(b, "canon") === 1) s.canonAng[e.place] = Math.atan2(e.dy, e.dx); son("tir", 1, 40); break;
      case "boom": if (!impact(s, "cannon", e)) { fx.explosion(e.x, e.y, 0.8); s.secousse = Math.max(s.secousse, 9); } son("boom", 0.8); break;
      case "pschit": if (e.k === "boulet" || e.k === "balle" || e.k === "missile") { if (!impact(s, e.k === "missile" ? "missile" : "cannon", e, 0.75)) fx.pschit(e.x, e.y); } else fx.pschit(e.x, e.y); son("pschit", 1, 50); break;
      case "pic": fx.pic(e.x, e.y, C(e.place)); son("pic"); break;
      case "empoisonne": if (b.poison?.carte === "poseidon") for (let k = 0; k < 9; k++) fx.bulle(e.x + (R() - 0.5) * b.r * 2.2, e.y + b.r * (0.5 + 0.5 * R()), "#a67bff"); else fx.empoisonne(e.x, e.y); son("empoisonne", 1, 100); if (a(b, "sang_froid")) s.sangFroid[e.place] = 1; break;
      case "champ": { const o = s.bs[e.place], w = s.bs[e.cible], an = Math.atan2(w.y - o.y, w.x - o.x); fx.eclair([o.x + Math.cos(an) * o.r, o.y + Math.sin(an) * o.r], e.cible, "#c77dff", 0.16); son("zap", 1, 60); break; }
      case "chaosCoup":   // Pendule du chaos (chaos.js) : la masse touche
        fx.anneau(e.x, e.y, 4, 24 + 26 * e.force, 0.22, 4, "#fff3cf"); for (let k = 0; k < 7; k++) { const an = R() * 6.28, v = 120 + R() * 260; fx.point(e.x, e.y, Math.cos(an) * v, Math.sin(an) * v, 0.35, 3, k % 2 ? "#ffe0a0" : C(e.place)); }
        s.secousse = Math.max(s.secousse, 3 + 7 * e.force); son("garde", 0.6 + 0.4 * e.force); break;
      case "chaineCoup": {   // Prisonnier (prisonnier.js) : un coup de chaîne, lourd et métallique
        const f = e.force, an = Math.atan2(e.dy, e.dx); if (f > 0.5) fx.anneau(e.x, e.y, 6, 34, 0.2, 4, "#ffffff");
        for (let k = 0; k < 9 * f; k++) { const q = an + (R() - 0.5) * 1.6, u = 200 + R() * 320; if (k % 3) fx.trait(e.x, e.y, Math.cos(q) * u, Math.sin(q) * u, 0.24, 3.5, k % 2 ? "#ffffff" : "#c3cde2"); else fx.point(e.x, e.y, Math.cos(q) * u * 0.6, Math.sin(q) * u * 0.6, 0.35, 3, C(e.place)); }
        s.secousse = Math.max(s.secousse, 6 * f); son("garde", 0.55 + 0.4 * f, 60); break;
      }
      case "cellule": fx.anneau(e.x, e.y, e.rayon * 1.6, e.rayon * 1.15, 0.35, 4, C(e.place)); son("vwoosh", 0.5); break;   // Prisonnier niveau 2 : une cellule s'ouvre
      case "cellulePrise": fx.anneau(e.x, e.y, e.rayon * 1.35, e.rayon * 1.75, 0.3, 6, C(e.place)); s.secousse = Math.max(s.secousse, 5); son("pose", 1); son("garde", 0.9); break;   // quelqu'un est entré : elle se referme
      case "enchaine": for (let k = 0; k < 12; k++) { const q = k / 12 * 6.28, b = s.bs[e.place], u = 90 + R() * 160; fx.trait(e.x + Math.cos(q) * b.r, e.y + Math.sin(q) * b.r, Math.cos(q) * u, Math.sin(q) * u, 0.28, 3, k % 2 ? "#ffffff" : C(e.par)); } son("pose", 1.2); son("garde", 1, 40); break;   // niveau 3 : la bille est enchaînée
      case "cle": fx.anneau(e.x, e.y, 60, 30, 0.3, 4, C(e.place)); son("bulleForme", 1); break;   // la clé du cadenas apparaît
      case "dechaine": if (e.comment === "cle") { fx.anneau(e.x, e.y, 40, 96, 0.35, 5, "#ffffff"); son("soin", 1); } for (let k = 0; k < 14; k++) { const q = R() * 6.28, b = s.bs[e.place], u = 140 + R() * 260; fx.point(e.x + Math.cos(q) * b.r * 0.7, e.y + Math.sin(q) * b.r * 0.7, Math.cos(q) * u, Math.sin(q) * u, 0.45, 4, k % 3 ? "#c3cde2" : C(e.par)); } son("degel", 0.8); break;
      case "celluleMur": for (let k = 0; k < 5; k++) { const q = Math.atan2(e.dy, e.dx) + (R() - 0.5) * 2, u = 120 + R() * 180; fx.trait(e.x, e.y, Math.cos(q) * u, Math.sin(q) * u, 0.2, 2.5, "#dfe6f6"); } son("garde", 0.3, 80); break;   // une autre bille rebondit dehors
      case "celluleCoup": for (let k = 0; k < 7; k++) { const q = Math.atan2(-e.dy, -e.dx) + (R() - 0.5) * 2.4, u = 160 + R() * 260; fx.trait(e.x - e.dx * 8, e.y - e.dy * 8, Math.cos(q) * u, Math.sin(q) * u, 0.22, 3, k % 2 ? "#ffffff" : C(e.place)); } s.secousse = Math.max(s.secousse, 3); son("garde", 0.6, 60); break;
      case "celluleBrise": for (let k = 0; k < 14; k++) { const q = R() * 6.28, u = 120 + R() * 200; fx.point(e.x + Math.cos(q) * e.rayon, e.y + Math.sin(q) * e.rayon, Math.cos(q) * u, Math.sin(q) * u, 0.35, 3, k % 2 ? "#dfe6f6" : C(e.place)); } son("degel", 0.5); break;
      case "batteCoup": {   // Batte (batte.js) : un gros coup sourd, et l'ennemi s'envole
        const f = e.force, an = Math.atan2(e.dy, e.dx); if (f > 0.5) fx.anneau(e.x, e.y, 6, 46, 0.22, 6, "#fff3cf");
        for (let k = 0; k < 10 * f; k++) { const q = an + (R() - 0.5) * 1.5, u = 260 + R() * 420; if (k % 3) fx.trait(e.x, e.y, Math.cos(q) * u, Math.sin(q) * u, 0.26, 4, k % 2 ? "#ffffff" : C(e.place)); else fx.point(e.x, e.y, Math.cos(q) * u * 0.5, Math.sin(q) * u * 0.5, 0.4, 3.5, "#e3a560"); }
        s.secousse = Math.max(s.secousse, 9 * f); son("choc", 0.6 + 0.6 * f, 40); son("pop", 0.9 * f); break;
      }
      case "batteRenvoi": fx.anneau(e.x, e.y, 4, 26, 0.18, 4, "#ffffff"); for (let k = 0; k < 5; k++) { const q = Math.atan2(e.dy, e.dx) + (R() - 0.5), u = 240 + R() * 260; fx.trait(e.x, e.y, Math.cos(q) * u, Math.sin(q) * u, 0.2, 3, k % 2 ? "#ffffff" : C(e.place)); } son("pop", 1); break;
      case "epeeCoup": {   // Épée volante (epee.js) : une coupure franche, dans le sens de la lame
        const f = e.force, v = 620 * f; for (const k of [-1, 1]) for (let q = 0; q < 2; q++) fx.trait(e.x, e.y, e.dx * v * k * (1 - q * 0.35), e.dy * v * k * (1 - q * 0.35), 0.24, 5 - 2 * q, q ? C(e.place) : "#ffffff");
        for (let k = 0; k < 6; k++) { const an = Math.atan2(e.dy, e.dx) + (R() - 0.5) * 1.1, u = 160 + R() * 260; fx.point(e.x, e.y, Math.cos(an) * u, Math.sin(an) * u, 0.32, 3, k % 2 ? "#ffffff" : C(e.place)); }
        s.secousse = Math.max(s.secousse, 5 * f); son("katana", 0.35 + 0.4 * f, 60); break;
      }
      case "champAllume": son("zap", 1.2); break;
      case "avale": fx.anneau(e.x, e.y, 4, 30, 0.28, 4, "#ffcf8a"); break;   // Trou noir : il vient d'avaler quelque chose
      case "trou": s.secousse = Math.max(s.secousse, 5); son("trou"); break;
      case "supernova": if (BVB.coeur) etatCoeur(s, e.place).finir = true; if (!BVB.trou?.exploser(etatTrou(s, e.place), e.x, e.y, e.rayon)) { fx.anneau(e.x, e.y, 50, e.rayon, 0.6, 10, "#ffb95c"); fx.anneau(e.x, e.y, 50, e.rayon * 0.8, 0.5, 5, "#ffe9c4"); } s.secousse = 12 + Math.min(16, e.montant); s.flashEcran = Math.min(0.5, 0.15 + e.montant * 0.015); son("boom", 1.6); break;
      case "justesse":   // elles meurent au même instant : on montre les PV finaux, la plus haute gagne
        for (const q of e.fins) { const v = Math.round(q.pv * 10) / 10, gagne = q.place === e.place; fx.texte(borne(q.x, 60, TAILLE - 60), Math.max(40, q.y - 74), `${v < 0 ? "−" : ""}${String(Math.abs(v)).replace(".", ",")} PV`, gagne ? "#5dff8f" : "#ff5a5a", { taille: gagne ? 34 : 26, vie: 2.2, vy: -8 }); }
        fx.texte(MILIEU, 104, "DE JUSTESSE !", "#ffd23d", { taille: 54, vie: 2, vy: -10 }); s.secousse = Math.max(s.secousse, 12); break;
      case "mort": fx.mort(e.x, e.y, C(e.place), b.r); s.secousse = 22; s.flashEcran = 0.75; son("mort"); break;
      case "explosionFinale": fx.explosion(e.x, e.y, 1.5); fx.anneau(e.x, e.y, 20, e.rayon, 0.5, 8, "#ff4a2e"); son("boom", 1.4); break;
      case "explosion":
        if (e.carte === "teleporteur") { fx.anneau(e.x, e.y, 10, e.rayon, 0.4, 6, VIOLET); fx.lueur(e.x, e.y, e.rayon * 2, 0.3, "#c48bff"); for (let k = 0; k < 16; k++) { const an = R() * 6.28, v = 120 + R() * 360; fx.point(e.x, e.y, Math.cos(an) * v, Math.sin(an) * v, 0.45, 3, k % 2 ? "#e2c8ff" : VIOLET); } fx.explosion(e.x, e.y, 0.5); s.secousse = Math.max(s.secousse, 11); son("boom", 0.9); }
        else { fx.explosion(e.x, e.y, 0.9); fx.anneau(e.x, e.y, 10, e.rayon, 0.4, 5, "#ffd27a"); son("boom", 0.9); }
        break;
      // --- pouvoirs
      case "angeCharge": son("angeCharge"); break;
      case "angeTir": s.secousse = Math.max(s.secousse, 10); s.flashEcran = Math.max(s.flashEcran, BVB.rayonAnge ? 0.14 : 0.25); son("angeTir"); break;
      case "angeTouche":
        {
          if (BVB.rayonAnge) BVB.rayonAnge.impact(fx, s.bs[e.place], s.bs[e.cible], e);
          else { for (let k = 0; k < 14; k++) fx.trait(e.x, e.y, (R() - 0.5) * 600, (R() - 0.5) * 600, 0.25, 3, k % 2 ? "#ffd76a" : "#ffffff"); fx.lueur(e.x, e.y, 90, 0.2, "#ffe08a"); }
          son("zap", e.oeil > 0 ? 0.4 : 1, 90);
        }
        break;
      case "anneau": s.flash[e.place] = 0.5; if (s.ange?.[e.place]) BVB.ange.anneauTouche(s.ange[e.place], e.k, fx, b); son("pose", 0.5, 60); break;
      case "anneauBrise": if (s.ange?.[e.place] && BVB.ange.anneauBrise(s.ange[e.place], e.k, fx, b)) { s.secousse = Math.max(s.secousse, 12); son("degel"); break; }
        for (let k = 0; k < 18; k++) { const an = R() * 6.28, v = 150 + R() * 350; fx.eclat(e.x + Math.cos(an) * b.r * 1.4, e.y + Math.sin(an) * b.r * 1.4, Math.cos(an) * v, Math.sin(an) * v, 0.8, 7, "#ffd23d"); } s.secousse = Math.max(s.secousse, 12); son("degel"); break;
      case "subite":   // mort subite : grande annonce, puis un rappel à chaque cran
        if (e.cran === 1) { fx.texte(MILIEU, 104, "MORT SUBITE !", "#ff4a4a", { taille: 66, vie: 1.9, vy: -14 }); s.secousse = Math.max(s.secousse, 14); s.flashEcran = Math.max(s.flashEcran, 0.16); son("subite"); }
        else s.secousse = Math.max(s.secousse, 6);
        fx.texte(MILIEU, e.cran === 1 ? 156 : 60, `Dégâts +${Math.round(e.cran * SIM.SUBITE.pas * 100)} %`, "#ffd23d", { taille: 30, vie: 1.6, vy: -10 }); break;
      case "brule": fx.explosion(e.x, e.y, 0.35); son("feu", 1, 80); break;
      case "feuMur": son("feu", 0.6, 120); break;   // les flammes : feu.js
      case "inspire": break;
      case "souffle": s.secousse = Math.max(s.secousse, 9); son(e.glace ? "gel" : "feu", 1.4); break;   // les dragons : le cône est dessiné par dragon.js
      case "feuBoum": e.dx = MILIEU - e.x; e.dy = MILIEU - e.y; if (!impact(s, "missile", e, 1.4)) fx.explosion(e.x, e.y, 0.9); s.secousse = Math.max(s.secousse, 12); son("boom", 0.9, 80); break;
      case "glaceMur": for (let k = 0; k < 8; k++) fx.point(e.x + (R() - 0.5) * 60, e.y + (R() - 0.5) * 60, (R() - 0.5) * 60, (R() - 0.5) * 60, 0.6, 2.6, "#bfeaff", { coeur: "#ffffff" }); son("gel", 0.5, 120); break;
      case "glaceTouche": fx.verre(e.x, e.y, 22); s.secousse = Math.max(s.secousse, 5); son("degel", 0.7, 80); break;
      case "fil": fx.anneau(e.x, e.y, 2, 18, 0.25, 2, "#ffffff"); son("toile", 1, 80); break;
      case "toile": fx.anneau(e.x, e.y, 6, 40, 0.3, 2.5, "#eef2ff"); for (let k = 0; k < 6; k++) fx.trait(e.x, e.y, (R() - 0.5) * 400, (R() - 0.5) * 400, 0.2, 1.5, "#ffffff"); s.filFlash[e.place] = 1; son("zap", 0.7, 80); break;
      case "tourellePose": fx.anneau(e.x, e.y, 6, 46, 0.35, 3, C(e.place)); son("pose"); break;
      case "tourelleTir": s.tRecul[e.id] = 1; s.tAng[e.id] = Math.atan2(e.dy, e.dx); if (!BVB.tourelle?.pret()) fx.lueur(e.x, e.y, 34, 0.12, C(e.place)); son("pew", 1, 40); break;
      case "balleTouche": if (e.k === "balle" && impact(s, "cannon", e)) { son("choc", 0.35, 40); break; } for (let k = 0; k < 8; k++) fx.trait(e.x, e.y, (R() - 0.5) * 380, (R() - 0.5) * 380, 0.2, 2, e.k === "flamme" ? "#ff9a3c" : C(e.place)); if (e.k === "flamme") fx.flammes(e.x, e.y); son("choc", 0.35, 40); break;
      case "missileTir": fx.tir(e.x, e.y, e.dx, e.dy, C(e.place)); s.recul[e.place] = 1; s.canonAng[e.place] = Math.atan2(e.dy, e.dx) - ((e.i || 0) - (V(b, "missile", "nombre") - 1) / 2) * (V(b, "missile", "nombre") > 1 ? 0.45 : 0); son("missile", 1, 60); break;
      case "missileBoom": if (!impact(s, "missile", e)) { fx.explosion(e.x, e.y, 0.55); s.secousse = Math.max(s.secousse, 7); } son("boom", 0.6); break;
      case "blast": s.secousse = Math.max(s.secousse, 4); son("laser"); break;
      case "blastTouche": for (let k = 0; k < 10; k++) fx.trait(e.x, e.y, (R() - 0.5) * 520, (R() - 0.5) * 520, 0.22, 2.5, k % 2 ? "#ff2d6f" : "#ffffff"); son("zap", 1, 90); break;
      case "charge": fx.anneau(b.x, b.y, b.r, b.r + 40, 0.35, 4, "#ff5a3c"); for (let k = 0; k < 10; k++) fx.fumee(b.x - b.vx * 0.05, b.y - b.vy * 0.05, (R() - 0.5) * 120, (R() - 0.5) * 120, 0.7, 10, 170); son("taureau"); break;
      case "chargeChoc": s.secousse = Math.max(s.secousse, 12); break;
      case "bombePose": son("pose", 0.6, 80); break;
      case "bombeBoom": if (!impact(s, "bomb", e)) { fx.explosion(e.x, e.y, 1.25); fx.anneau(e.x, e.y, 20, e.rayon, 0.45, 6, "#ffcf6a"); s.secousse = Math.max(s.secousse, 14); } son("boom", 1.2); break;
      case "gel": fx.givre(e.x, e.y, b.r); son("gel"); if (a(b, "sang_froid")) s.sangFroid[e.place] = 1; break;
      case "degel": fx.verre(e.x, e.y, b.r); s.secousse = Math.max(s.secousse, 10); son("degel"); break;
      case "parasite": for (let k = 0; k < 6; k++) fx.point(e.x + (R() - 0.5) * b.r, e.y + (R() - 0.5) * b.r, (R() - 0.5) * 120, (R() - 0.5) * 120, 0.4, 3, "#c48bff"); son("parasite", 1, 70); if (a(b, "sang_froid")) s.sangFroid[e.place] = 1; break;
      case "puante": son("puante", 1, 200); break;
      case "vidange": son("pfffrrt"); fx.anneau(b.x, b.y, b.r, b.r + 30, 0.3, 3, "#ffffff"); break;
      case "pop": fx.anneau(e.x, e.y, 10, e.rayon, 0.35, 7, C(e.place)); fx.anneau(e.x, e.y, 6, e.rayon * 0.7, 0.3, 3, "#ffffff"); for (let k = 0; k < 20; k++) { const an = R() * 6.28, v = 200 + R() * 400; fx.eclat(e.x, e.y, Math.cos(an) * v, Math.sin(an) * v, 0.6, 7, C(e.place)); } s.secousse = Math.max(s.secousse, 14); son("pop", 1.4); break;
      case "onde":
        for (const [r0, d, c, l] of [[b.r, 0.45, BLEU_ONDE, 9], [b.r * 0.8, 0.55, "#9fdcff", 5], [b.r * 0.6, 0.65, "#ffffff", 3]]) fx.anneau(e.x, e.y, r0, e.rayon, d, l, c);
        for (let k = 0; k < 18; k++) { const an = k / 18 * 6.283, v = 600 + R() * 200; fx.trait(e.x + Math.cos(an) * b.r, e.y + Math.sin(an) * b.r, Math.cos(an) * v, Math.sin(an) * v, 0.22, 2.5, k % 2 ? "#9fdcff" : "#ffffff"); }
        fx.lueur(e.x, e.y, e.rayon * 1.4, 0.25, BLEU_ONDE); s.secousse = Math.max(s.secousse, 12); son("onde"); break;
      case "ecrase": fx.explosion(e.x, e.y, 0.4); fx.texte(e.x, e.y - 30, "ÉCRASÉ !", "#ffd23d", { taille: 22, vie: 0.7 }); s.secousse = Math.max(s.secousse, 10); son("choc", 1.4); break;
      case "miroir": fx.lueur(b.x, b.y, b.r * 3, 0.16, "#dff6ff"); fx.anneau(b.x, b.y, b.r, b.r + 34, 0.3, 4, "#dff6ff"); son("miroir"); break;
      case "refletBrise": briserReflet(fx, e.x, e.y, C(e.place), 1); s.secousse = Math.max(s.secousse, 4); son("choc", 0.4, 40); son("miroir", 1, 60); break;   // Reflets : la copie se brise sur l'ennemi
      case "refletFin": briserReflet(fx, e.x, e.y, C(e.place), 0.45); son("miroir", 0.35, 60); break;
      case "telePrepa": son("vwoosh", 0.5); break;
      case "teleporte": {
        const [ox, oy] = e.de;
        fx.lueur(ox, oy, 120, 0.3, VIOLET); for (let k = 0; k < 14; k++) { const an = R() * 6.28, v = 80 + R() * 200; fx.point(ox, oy, Math.cos(an) * v, Math.sin(an) * v, 0.5, 3, "#d9b8ff"); }
        s.fantomes.push({ x: ox, y: oy, r: b.r, place: e.place, vie: 0.25, max: 0.25, rapetisse: true });
        fx.anneau(e.x, e.y, 6, b.r + 34, 0.4, 5, VIOLET); s.apparait[e.place] = 0;
        son("vwoosh");
        break;
      }
      case "oeilAccroche": son("bourdon", 0.6, 100); break;
      case "oeilTouche": { const c = e.palier >= 3 ? "#ffffff" : e.palier === 2 ? "#ff9a3c" : "#ff3b3b"; for (let k = 0; k < 3 + e.palier * 2; k++) fx.point(e.x + (R() - 0.5) * 16, e.y + (R() - 0.5) * 16, (R() - 0.5) * 160, (R() - 0.5) * 160, 0.3, 2.2, c); son("bourdon", 0.4 + e.palier * 0.3, 60); break; }
      case "cadranVite": fx.anneau(e.x, e.y, e.rayon * 1.35, e.rayon, 0.45, 6, "#fff3cf"); for (const d of [0, 110, 210, 300, 380]) setTimeout(() => son("tictac", 1.1), d); break;   // lui et un ennemi dedans : l'aiguille file
      case "cadran": son("tictac"); son("vwoosh", 0.35); break;   // Chronomancien (chrono.js)
      case "dong":
        if (e.minuit) { if (!(s.dongN > s.bs.n - 60)) { s.dongN = s.bs.n; fx.texte(MILIEU, TAILLE - 46, "DONG !", "#ffd23d", { taille: 52, vie: 1 }); s.secousse = Math.max(s.secousse, 14); } }   // les trois sonnent d'un coup : un seul grand texte
        else if (e.touches) { fx.texte(borne(e.x, 80, TAILLE - 80), e.y - e.rayon < 60 ? e.y + e.rayon + 6 : e.y - e.rayon - 2, "DONG !", "#ffd23d", { taille: 34, vie: 0.8 }); s.secousse = Math.max(s.secousse, 10); }
        son("dong", e.touches ? 1 : 0.45, 60); break;
      case "minuit": fx.anneau(e.x, e.y, b.r, TAILLE, 0.8, 6, "#fff3cf"); fx.texte(MILIEU, 70, "MINUIT", "#ffffff", { taille: 46, vie: 1.1 }); s.flashEcran = Math.max(s.flashEcran, 0.25); son("chrono"); break;
      case "rembobine": s.fantomes.push({ rembobine: e.tr, x: e.x, y: e.y, r: b.r, place: e.place, vie: 0.55, max: 0.55 }); son("rembobine", 1, 100); break;
      case "gardeCoup": case "gardeFrappe": case "roiTir": case "bloque": case "roiRenvoi": case "gardeTouche": case "gardeMort": case "gardeRevient":   // l'armée du Roi (roi.js)
        BVB.roi?.evenement(e, b, fx, son); if (e.quoi === "bloque" && e.choc) s.secousse = Math.max(s.secousse, 4); break;
      case "katana": s.sam?.evenement(e, s.bs); if (!b.combo) son("katana", 0.8, 60); break;
      case "coupe": s.sam?.evenement(e, s.bs); son("katana", 1, 40); son("garde", 0.5, 40); break;
      case "superPret": s.sam?.evenement(e, s.bs); son("katana", 0.4); break;
      case "superCoup": s.sam?.evenement(e, s.bs); son("katana", 1.5); son("vwoosh", 0.7); break;
      case "tornade": s.sam?.evenement(e, s.bs); son("vent"); break;
      case "tornadeCoup": son("katana", 0.4, 70); break;
      case "comboRate": s.sam?.evenement(e, s.bs); for (const k in s.compteurs) { const c = s.compteurs[k]; if (c.de === e.place && c.actif) { c.actif = false; c.vie = 0.6; } } break;
      case "comboDebut": s.sam?.evenement(e, s.bs); (s.compteurs ??= {})[e.cible] = { de: e.place, total: 0, txt: "", pop: 0, actif: true, fin: false, vie: 1, x: e.x, y: e.y }; son("katana", 1.4); son("vwoosh", 0.8); break;
      case "comboCoup": s.sam?.evenement(e, s.bs); son("katana", 1.2 + e.k * 0.08); son("garde", 0.5); if (e.dernier) son("vwoosh", 0.9); break;
      case "comboFin": s.sam?.evenement(e, s.bs); if (s.compteurs?.[e.cible]) s.compteurs[e.cible].fin = true; s.flashEcran = Math.max(s.flashEcran, 0.14); son("katana", 1.8); son("boom", 0.9); break;
      case "harponArme": case "harponLance": case "harponJet": case "jetTire": case "jetFin": s.po?.evenement(e, s.bs, son); break;   // Poséidon niveaux 1 et 2 (poseidon.js)
      case "glisse": son("vague", e.vite ? 0.3 : 0.16, 120); break;   // Poséidon change de vitesse sur l'eau
      case "jetMur": s.po?.evenement(e, s.bs, son); s.secousse = Math.max(s.secousse, 4); break;
      case "harponTouche": s.po?.evenement(e, s.bs, son); s.secousse = Math.max(s.secousse, 5); break;
      case "harponMur": s.po?.evenement(e, s.bs, son); s.secousse = Math.max(s.secousse, 12); s.ecrase[e.place] = { f: 1, a: e.ang }; break;
      case "encreElan": case "encreLance": case "prise": case "priseRate": s.po?.evenement(e, s.bs, son); break;   // Poséidon niveau 3
      case "encreFlaque": s.po?.evenement(e, s.bs, son); s.secousse = Math.max(s.secousse, 4); break;
      case "priseTient": s.po?.evenement(e, s.bs, son); s.secousse = Math.max(s.secousse, 4); break;
      // --- passifs
      case "esquive": if (cachee("insaisissable")) break; s.esquive[e.place] = 1; fx.texte(e.x, e.y - b.r - 20, "esquive", "#bfe8ff", { taille: 20, vie: 0.7 }); son("esquive", 1, 60); break;
      case "bulle": if (cachee("bulle")) break; for (let k = 0; k < 26; k++) { const an = R() * 6.28, v = 120 + R() * 320; fx.eclat(e.x + Math.cos(an) * b.r * 1.2, e.y + Math.sin(an) * b.r * 1.2, Math.cos(an) * v, Math.sin(an) * v, 0.7, 5, k % 3 ? "#ffe08a" : "#ffffff"); } son("bulle"); break;
      case "bulleForme": if (cachee("bulle")) break; son("bulleForme", 0.6, 100); break;
      case "riposte": if (cachee("riposte")) break; fx.eclair(e.place, e.cible, "#ff4a5e", 0.18); son("zap", 0.6, 60); break;
      case "quete": fx.texte(e.x, e.y - b.r - 34, "QUÊTE RÉUSSIE", "#ffffff", { taille: 26, vie: 1.4 }); son("bulleForme"); break;
      case "forme": fx.anneau(e.x, e.y, b.r, b.r + 60, 0.4, 6, "#ffffff"); fx.texte(e.x, e.y - b.r - 34, "FORME FINALE", "#ffffff", { taille: 26, vie: 1.3 }); son("souffle"); break;   // pas de dessin sur la bille (demandé) : elle grossit, et c'est écrit une fois
      case "formeFin": break;
      case "poupee": { const c = C(e.place); s.flashEcran = Math.max(s.flashEcran, 0.4); s.secousse = Math.max(s.secousse, 14); fx.anneau(e.x, e.y, 30, 130, 0.45, 8, "#ffd23d"); for (let k = 0; k < 24; k++) { const an = R() * 6.28, v = 120 + R() * 280; fx.eclat(e.x + Math.cos(an) * 30, e.y + Math.sin(an) * 30, Math.cos(an) * v, Math.sin(an) * v, 0.6, 7, k % 3 ? c : "#ffd23d"); } fx.texte(e.x, e.y - 60, "POUPÉE RUSSE", "#ffe08a", { taille: 26, vie: 1.3 }); son("mort", 0.6); break; }
      case "intouchable": fx.anneau(e.x, e.y, b.r, b.r + 34, 0.3, 5, "#ffffff"); son("bulleForme", 0.6, 100); break;
      case "repousse": break;   // Repousseur : passif Argent, invisible
      case "dernierSouffle": s.souffle[e.place] = 1; s.flashEcran = Math.max(s.flashEcran, 0.6); fx.anneau(e.x, e.y, b.r, b.r + 80, 0.5, 6, "#ffffff"); fx.texte(e.x, e.y - b.r - 24, "DERNIER SOUFFLE", "#ffffff", { taille: 22, vie: 1.1 }); son("souffle"); break;
      case "immunise": break;
      case "echo": if (cachee("echo")) break; fx.anneau(e.x, e.y, b.r, b.r + 18, 0.3, 2, "#cfd8ff"); break;
      case "glu": if (cachee("glu")) break; s.gluFils.push({ a: e.place, b: e.cible, vie: 0.6, max: 0.6 }); son("glu", 1, 80); break;
      case "premierSang": if (cachee("premier_sang")) break; fx.texte(s.bs[e.cible].x, s.bs[e.cible].y - s.bs[e.cible].r - 40, "PREMIER SANG", "#ff4a5e", { taille: 18, vie: 0.8 }); break;
    }
  }
  // Effets continus, à chaque image : traînées, flammes, bulles de poison, spirales du trou noir…
  const borne01 = (v) => Math.max(0, Math.min(1, v));
  const progres = (b) => SIM.progres(b);
  function emettre(s, dt) { s.fx.densite = Math.min(1, discret(s) + 0.2); emettreTout(s, dt); s.fx.densite = 1; }
  function emettreTout(s, dt) {
    const fx = s.fx, R = Math.random, n = s.bs.n || 0;
    const plusProche = (x, y, sauf) => s.bs.filter((o) => o.place !== sauf && enVie(o)).sort((u, v) => ((u.x - x) ** 2 + (u.y - y) ** 2) - ((v.x - x) ** 2 + (v.y - y) ** 2))[0];
    s.bs.forEach((b, i) => {
      s.recul[i] = Math.max(0, s.recul[i] - dt * 5);
      s.aile[i] = Math.max(0, s.aile[i] - dt * 4); s.filFlash[i] = Math.max(0, s.filFlash[i] - dt * 4);
      s.esquive[i] = Math.max(0, s.esquive[i] - dt * 2.5); s.souffle[i] = Math.max(0, s.souffle[i] - dt * 1.5); s.sangFroid[i] = Math.max(0, s.sangFroid[i] - dt * 2);
      s.apparait[i] = Math.min(1, s.apparait[i] + dt * 4);
      if (!vivant(b)) return;
      if ((a(b, "canon") && nv(b, "canon") === 1) || a(b, "missile")) {   // canon et lance-missiles visent l'adversaire le plus proche
        const c = plusProche(b.x, b.y, b.place);
        if (c) s.canonAng[i] = tourner(s.canonAng[i], Math.atan2(c.y - b.y, c.x - b.x), dt * 10);
      }
      if (b.pouvoir === "oeil") { const y = b.yeux[0], c = y.cible != null ? s.bs[y.cible] : plusProche(b.x, b.y, b.place); if (c) s.oeilA[i] = tourner(s.oeilA[i], Math.atan2(c.y - (b.y - b.r - 14), c.x - b.x), dt * 8); }
    });
    for (const q of s.bs.tourelles || []) {   // les tourelles tournent vers leur cible
      s.tRecul[q.id] = Math.max(0, (s.tRecul[q.id] || 0) - dt * 5);
      const c = plusProche(q.x, q.y, q.place);
      if (c) s.tAng[q.id] = tourner(s.tAng[q.id] ?? Math.atan2(c.y - q.y, c.x - q.x), Math.atan2(c.y - q.y, c.x - q.x), dt * 8);
    }
    for (const g of s.gluFils) g.vie -= dt; s.gluFils = s.gluFils.filter((g) => g.vie > 0);
    for (const k in s.compteurs) { const c = s.compteurs[k]; c.pop = Math.max(0, c.pop - dt * 6); if (!c.actif && (c.vie -= dt) <= 0) delete s.compteurs[k]; }
    for (const f of s.fantomes) f.vie -= dt; s.fantomes = s.fantomes.filter((f) => f.vie > 0);
    s.sam?.maj(dt, s.bs); s.po?.maj(dt, s.bs);
    for (const b of s.bs) if (b.pouvoir === "roi") BVB.roi?.maj(dt, b);
    emettreCartes(s, dt, n);
    // Tic-tac des cadrans du Chronomancien : de plus en plus pressé avant le DONG
    let presse = -1; for (const q of s.bs.cadrans || []) if (q.etat === "tourne") presse = Math.max(presse, q.t / S(V(s.bs[q.place], "chrono", "tour")));
    if (!s.muet && presse >= 0) { s.tic -= dt; if (s.tic <= 0) { s.tic = 0.5 - 0.36 * presse; BVB.son("tictac"); } } else s.tic = 0.3;
    s.bs.forEach((b, i) => {
      const tr = s.traces[i];
      if (vivant(b)) { tr.push([b.x, b.y]); if (tr.length > 12) tr.shift(); } else if (tr.length) tr.shift();
      s.ecrase[i].f = Math.max(0, s.ecrase[i].f - dt * 6);
      s.bouclier[i] = Math.max(0, s.bouclier[i] - dt * 3);
      if (!vivant(b)) return;
      const v = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v;
      s.rot[i] += dt * 0.6;   // rotation lente des épines (même vitesse que dans le menu)
      if (b.poison?.fin > b.t && R() < 30 * dt) fx.bulle(b.x + (R() - 0.5) * b.r * 1.4, b.y + (R() - 0.3) * b.r, b.poison.carte === "poseidon" ? "#a67bff" : "#58ff9e");
      if (Object.keys(b.puantes || {}).length && R() < 22 * dt) fx.bulle(b.x + (R() - 0.5) * b.r * 1.4, b.y + (R() - 0.3) * b.r, "#9be66a");
      const rg = rageNiv(b);
      if (rg > 0 && R() < (4 + rg * 4) * dt) { const an = R() * 6.28; fx.feu(b.x + Math.cos(an) * b.r * 0.9, b.y + Math.sin(an) * b.r * 0.9, -ux * 55 + (R() - 0.5) * 35, -uy * 55 - 45, 0.4, 7 + rg * 1.8, ["#ffe066", "#ff7a2e", "#ff2e2e", "#6a0010"]); }
      emettrePassifs(fx, b, dt, s.muet ? performance.now() / 1000 % 600 : (tAffiche % 600000) / 1000);
      if (a(b, "turbo") && R() < 45 * dt) fx.feu(b.x - ux * b.r * 0.9, b.y - uy * b.r * 0.9, -ux * 140 + (R() - 0.5) * 60, -uy * 140 + (R() - 0.5) * 60, 0.3, 11, ["#ffffff", "#9fe8ff", "#3fa9ff", "#2a3cff"]);
      if (b.boostFin > b.t && !cachee("rebond") && R() < 60 * dt) fx.trait(b.x + (R() - 0.5) * b.r * 1.4, b.y + (R() - 0.5) * b.r * 1.4, -ux * 600, -uy * 600, 0.18, 2.5, "#ffe066");
      if (b.attireFin > b.t && R() < 16 * dt) fx.spirale(i, R() * 6.28, 170 + R() * 130, 2.5, R() < 0.5 ? "#ffcf8a" : COULEURS[i].fond, -1);
      if (s.elec[i] > 0 || b.paraFin > b.t) {   // paralysie : petites étincelles bleues
        s.elec[i] = Math.max(0, s.elec[i] - dt);
        if (R() < 30 * dt) { const a1 = R() * 6.28, a2 = a1 + 1 + R() * 2; fx.eclair([b.x + Math.cos(a1) * b.r, b.y + Math.sin(a1) * b.r], [b.x + Math.cos(a2) * b.r * 1.15, b.y + Math.sin(a2) * b.r * 1.15], "#6fd0ff", 0.1); }
      }
      if (a(b, "eclair")) {   // l'éclair se charge : petits arcs autour de la boule
        const pr = progres(b);
        if (pr > 0.75 && R() < (pr - 0.75) * 90 * dt) { const a1 = R() * 6.28; fx.eclair([b.x + Math.cos(a1) * b.r * 0.9, b.y + Math.sin(a1) * b.r * 0.9], [b.x + Math.cos(a1 + 0.9) * (b.r + 16), b.y + Math.sin(a1 + 0.9) * (b.r + 16)], "#9fe0ff", 0.08); }
      }
      if (b.saigne?.fin > b.t && !cachee(b.saigne.carte) && R() < 9 * dt) { const an = 0.4 + R() * 2.3; fx.point(b.x + Math.cos(an) * b.r * 0.9, b.y + Math.sin(an) * b.r * 0.9, (R() - 0.5) * 10, 30, 1, 2.4, "#e0213f", { gravite: 260, frein: 0.99, retrecit: false, coeur: "#ff4a66" }); }
    });
    for (const q of s.bs.pics || []) if (R() < 2.5 * dt) {   // le poison goutte des pics
      const [nx, ny] = q.x <= 0 ? [1, 0] : q.x >= TAILLE ? [-1, 0] : q.y <= 0 ? [0, 1] : [0, -1];
      fx.point(q.x + nx * 26 + ny * (R() - 0.5) * 20, q.y + ny * 26 + nx * (R() - 0.5) * 20, nx * 25, ny * 25, 0.9, 2.5, "#58ff9e");
    }
    s.flashEcran = Math.max(0, s.flashEcran - dt * 2.5);
  }
  const rageNiv = (b) => a(b, "rage") ? Math.min(5, Math.floor((b.pvmax - b.pv) / 12)) : 0;   // seulement pour l'intensité des flammes
  function emettreCartes(s, dt, n) {
    const fx = s.fx, R = Math.random;
    for (const b of s.bs) {
      if (!vivant(b)) continue;
      const v = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v, i = b.place;
      if (b.brulure?.fin > b.t && R() < 30 * dt) { const an = R() * 6.28; fx.feu(b.x + Math.cos(an) * b.r * 0.8, b.y + Math.sin(an) * b.r * 0.8, -ux * 50 + (R() - 0.5) * 40, -uy * 50 - 40, 0.4, 10); }
      if (a(b, "feu") && R() < 6 * dt) { const an = R() * 6.28; fx.point(b.x + Math.cos(an) * b.r, b.y + Math.sin(an) * b.r, (R() - 0.5) * 30, -40, 0.7, 2.2, "#ffb347"); }
      if (a(b, "glace") && R() < 7 * dt) { const an = R() * 6.28; fx.point(b.x + Math.cos(an) * b.r * 1.05, b.y + Math.sin(an) * b.r * 1.05, (R() - 0.5) * 25, (R() - 0.5) * 25, 0.9, 2.4, "#bfeaff", { coeur: "#ffffff" }); }
      if (b.gelFin > b.t && R() < 12 * dt) { const an = R() * 6.28; fx.point(b.x + Math.cos(an) * b.r, b.y + Math.sin(an) * b.r, 0, 0, 0.5, 2, "#ffffff"); }
      if (b.chargeFin > b.t) {
        if (R() < 50 * dt) fx.fumee(b.x - ux * b.r, b.y - uy * b.r, -ux * 60 + (R() - 0.5) * 60, -uy * 60 + (R() - 0.5) * 60, 0.5, 9, 165);
        if (R() < 40 * dt) fx.trait(b.x + (R() - 0.5) * b.r * 1.4, b.y + (R() - 0.5) * b.r * 1.4, -ux * 650, -uy * 650, 0.16, 2.5, "#ff7a5a");
      }
      if (b.pouvoir === "ange" && BVB.rayonAnge) BVB.rayonAnge.particules(fx, b, s.ange?.[i], dt, null, TAILLE, s.bs);
      else if (b.pouvoir === "ange") for (const f of b.faisceaux || []) if (b.t < f.chargeFin && R() < 60 * dt) {
        const px = b.x + Math.cos(f.visee) * (b.r + 20), py = b.y + Math.sin(f.visee) * (b.r + 20), an = R() * 6.28, d = 40 + R() * 30;
        fx.point(px + Math.cos(an) * d, py + Math.sin(an) * d, -Math.cos(an) * d * 3, -Math.sin(an) * d * 3, 0.3, 2.2, "#ffe08a");
      }
      if (b.blastFin > b.t) for (let k = 0; k < V(b, "blast", "rayons"); k++) {   // étincelles au bout du rayon
        const segs = b["segs" + k], dern = segs?.[segs.length - 1];
        if (dern && R() < 50 * dt) fx.trait(dern.x2, dern.y2, (R() - 0.5) * 500, (R() - 0.5) * 500, 0.2, 2, R() < 0.5 ? "#ff2d6f" : "#ffd0e0");
      }
      if (b.pouvoir === "ballon") {
        if (b.vidangeFin > b.t && R() < 70 * dt) { const kx = b.x - ux * (b.r + 6), ky = b.y - uy * (b.r + 6); fx.fumee(kx, ky, -ux * 260 + (R() - 0.5) * 120, -uy * 260 + (R() - 0.5) * 120, 0.35, 7, 225); }
        const pal = Math.floor(b.gonfle * 4);
        if (pal > s.gonfle[i] && !(b.vidangeFin > b.t)) { if (!s.muet) BVB.son("pop", 0.35); fx.anneau(b.x, b.y, b.r - 4, b.r + 10, 0.2, 2, "#ffffff"); }
        s.gonfle[i] = pal;
      }
      if (b.pouvoir === "teleporteur" && b.telePrepa > b.t && R() < 70 * dt) fx.spirale(i, R() * 6.28, b.r + 30 + R() * 50, 1.2, R() < 0.5 ? VIOLET : "#e2c8ff");
      if (b.pouvoir === "onde" && progres(b) > 0.9 && R() < 30 * dt) { const an = R() * 6.28, d = b.r + 40; fx.point(b.x + Math.cos(an) * d, b.y + Math.sin(an) * d, -Math.cos(an) * 160, -Math.sin(an) * 160, 0.25, 2, "#9fdcff"); }
      if (b.pouvoir === "samourai" && b.tornadeFin > b.t && !BVB.samourai?.pret() && R() < 40 * dt) { const an = R() * 6.28, d = b.r + 30; fx.trait(b.x + Math.cos(an) * d, b.y + Math.sin(an) * d, -Math.sin(an) * 500, Math.cos(an) * 500, 0.15, 2, "#ffffff"); }
      if (b.invincibleFin > b.t && R() < 25 * dt) { const an = R() * 6.28; fx.point(b.x + Math.cos(an) * b.r, b.y + Math.sin(an) * b.r, 0, -30, 0.5, 2.4, "#ffffff"); }
    }
    for (const b of s.bs) if (b.portails > 1 && vivant(b) && R() < b.portails * 14 * dt) { const v = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v, z = (R() - 0.5) * b.r * 1.8; fx.trait(b.x - ux * b.r - uy * z, b.y - uy * b.r + ux * z, -ux * 260, -uy * 260, 0.25, 2.5, R() < 0.5 ? C(b.place) : "#ffffff"); }   // Portail : traits de vitesse
    for (const q of s.bs.projs || []) {
      const v = Math.hypot(q.vx, q.vy) || 1, ux = q.vx / v, uy = q.vy / v;
      if (q.k === "flamme") fx.feu(q.x - ux * 6, q.y - uy * 6, -ux * 80 + (R() - 0.5) * 50, -uy * 80 + (R() - 0.5) * 50, 0.3, 10);
    }
    for (const q of s.bs.bombes || []) {   // un clic à chaque clignotement du voyant
      const n = BVB.bombe ? BVB.bombe.clics(1 - q.reste / q.meche) : 0;
      if (n > (s.bombeClics[q.id] ??= n) && !s.muet) BVB.son("clic", n / 9, 25);
      s.bombeClics[q.id] = n;
    }
    for (const b of s.bs) if (b.pouvoir === "feu" && b.souffle && b.t >= b.souffle.debut && vivant(b)) s.secousse = Math.max(s.secousse, nv(b, "feu") === 3 ? 1.8 : 3.2);   // la caméra tremble un peu pendant le crachat
  }
  function finir(s) {
    if (s.envoye || moi().place == null || simulable(jeu.partie)) return;   // simulateur : rien à envoyer au serveur
    s.envoye = true;
    const pv = s.bs.map((b) => Math.ceil(Math.max(0, b.pv))), vivants = s.bs.filter(vivant);
    const gagnant = vivants.length === 1 ? vivants[0].place : -1;   // jamais 0 vivant : la simulation départage (departager)
    const classement = SIM.classement(s.bs);   // à 3 joueurs ou plus, les points dépendent de l'ordre des éliminations
    // Laisse le temps de voir le dernier choc avant l'écran suivant.
    const partie = jeu.partie;
    setTimeout(async () => {
      if (partie.classee) return verifierCombat(partie);
      try { jeu.recevoir(await jeu.appel("fin", { gagnant, pv, duree: Math.round(s.n * PAS), classement, cumuls: SIM.compte(s.bs), numero: s.numero })); } catch { /* un autre écran l'a déjà envoyé */ }
    }, 1600);
  }

  // ------------------------------------------------------------ Placement (appuyer, tirer vers l'arrière, lâcher)
  const canvasJeu = $("#bvb-canvas"), ctxJeu = canvasJeu.getContext("2d");
  let canvas = canvasJeu, ctx = ctxJeu;   // la démo du draft dessine sur sa propre toile avec les mêmes fonctions
  let visee = null;      // { x, y, tx, ty } pendant l'appui
  let monDepart = null;  // départ envoyé (en attendant la réponse)
  const zoneDe = (place) => { cadrer(jeu.partie); const z = zone(place, nbJoueurs(jeu.partie)); return { x0: z.x0 + RAYON, x1: z.x1 - RAYON, y0: z.y0 + RAYON, y1: z.y1 - RAYON }; };
  // Le mur de la map est dessiné autour du terrain : la vue fait TAILLE + 2 × cadre, le terrain reste en 0…TAILLE.
  const cadreVue = () => (arene ? arene.cadre : 0);
  const teinte = (nom, defaut) => arene?.theme.palette[nom] || defaut;   // couleurs posées sur le sol, selon la map
  function pointCanvas(e) {
    cadrer(jeu.partie);
    const r = canvas.getBoundingClientRect(), C = cadreVue(), vue = TAILLE + 2 * C;
    return { x: (e.clientX - r.left) / r.width * vue - C, y: (e.clientY - r.top) / r.height * vue - C };
  }
  const borne = (v, a, b) => Math.max(a, Math.min(b, v));
  function peutViser() { const p = jeu.partie, m = moi(); return p?.statut === "placement" && m.place != null && !m.depart && !monDepart; }
  let alerte = "";
  canvas.addEventListener("pointerdown", (e) => {
    if (!peutViser()) return;
    const pt = pointCanvas(e), z = zoneDe(moi().place);
    if (pt.x < z.x0 - RAYON || pt.x > z.x1 + RAYON || pt.y < z.y0 - RAYON || pt.y > z.y1 + RAYON) { alerte = "Appuie dans ta zone !"; return; }
    alerte = "";
    canvas.setPointerCapture(e.pointerId);
    visee = { x: borne(pt.x, z.x0, z.x1), y: borne(pt.y, z.y0, z.y1), tx: pt.x, ty: pt.y };
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => { if (!visee) return; const pt = pointCanvas(e); visee.tx = pt.x; visee.ty = pt.y; });
  async function lacher() {
    if (!visee) return;
    const v = visee; visee = null;
    const dx = v.x - v.tx, dy = v.y - v.ty;
    if (Math.sqrt(dx * dx + dy * dy) < 24) { alerte = "Garde le doigt appuyé et tire vers l'arrière pour viser."; return; }
    monDepart = { x: v.x / ECH, y: v.y / ECH, a: Math.atan2(dy, dx) };   // le serveur ne connaît que le terrain de 640
    try { jeu.recevoir(await jeu.appel("placer", monDepart)); }
    catch (err) { monDepart = null; $("#erreur-jeu").textContent = err.message; }
  }
  canvas.addEventListener("pointerup", lacher);
  canvas.addEventListener("pointercancel", () => { visee = null; });

  // ------------------------------------------------------------ Rendu
  // Le symbole d'une carte : son emoji ; et, dans la nouvelle présentation (da.css), son icône (sprites/icones, blanche, colorée selon le rang). Hexagone = pouvoir, rond = passif.
  const symbole = (id) => { const c = BVB.CARTES[id]; return c.type < 2 && !c.retiree ? `<span class="bvb-ic r${c.rang ?? 0}" style="--m:url(sprites/icones/${id}.webp)"><em>${c.emoji}</em></span>` : c.emoji; };
  const petitesCartes = (ids = [], niveaux = []) => ids.length ? `<span class="bvb-mini-cartes">${ids.map((id, i) => { const c = BVB.CARTES[id], nv2 = +niveaux[i] || 1; return c ? `<i class="${c.type ? "" : "pv "}r${c.rang ?? 0}" data-fiche="${id}:${Math.min(3, nv2)}" role="img" aria-label="${esc(`${c.nom}, niveau ${nv2} : ${BVB.COURTS?.[id]?.[Math.min(3, nv2) - 1] || c.desc}`)}">${symbole(id)}${nv2 > 1 ? `<sup>${nv2}</sup>` : ""}</i>` : ""; }).join("")}</span>` : "";
  function majBarres(p, pv, pvmax) {
    const depart = BVB.sim.pvDepart(nbJoueurs(p));
    const el = jeu.poser("#bvb-barres", places(p).map((place) => {
      const j = joueurPlace(p, place), v = pv ? pv[place] : depart;
      return `<div class="bvb-barre${v <= 0 ? " ko" : ""}" data-b="${place}">${pastille(j, place)}<div class="bvb-barre-infos"><b>${esc(j.pseudo || "?")}${j.id === jeu.moi.id ? `<span class="bvb-toi"> (toi)</span>` : ""}</b>` +
        `<div class="bvb-jauge">${(j.cartes || []).includes("gros_coeur") && !cachee("gros_coeur") ? `<b class="bvb-coeur" aria-hidden="true">❤️</b>` : ""}<i style="width:${Math.min(100, v / (pvmax?.[place] || depart) * 100)}%"></i></div>${petitesCartes(j.cartes, j.niveaux)}</div><span>${v}</span></div>`;
    }).join(""));
    if (el) el.dataset.n = nbJoueurs(p);
  }
  // ------------------------------------------------------------ Choix secrets : pendant le draft et le choix, on ne montre d'un adversaire que son avancement.
  // Ce qu'il a choisi pour cette manche (son choix, puis le bonus du vainqueur).
  const nouveautes = (j) => { const l = [j.etape === "bonus" ? null : j.dernier_choix, j.premier_choix || (j.etape === "bonus" ? j.dernier_choix : null)].filter(Boolean).reverse(); return l.length === 2 && JSON.stringify(l[0]) === JSON.stringify(l[1]) ? [l[0]] : l; };
  // Ses cartes à la manche d'avant : on défait ses choix, du dernier au premier.
  function cartesAvant(j) {
    const cartes = [...(j.cartes || [])], niveaux = cartes.map((c, i) => Math.max(1, Math.min(3, +(j.niveaux || [])[i] || 1)));
    if (!j.cache) for (const d of nouveautes(j).reverse()) {
      const i = cartes.lastIndexOf(d.carte); if (i < 0) continue;
      if (d.type === "amelioration") niveaux[i] = Math.max(1, niveaux[i] - 1); else { cartes.splice(i, 1); niveaux.splice(i, 1); }
    }
    return { cartes, niveaux };
  }
  const tenueAvant = (p, j) => (p.statut === "draft" ? { cartes: [], niveaux: [] } : cartesAvant(j));
  const secret = (p) => !p.mode_test && !p.local && (p.statut === "draft" || p.statut === "choix");
  const vuDe = (p, j) => (!secret(p) || j.id === jeu.moi?.id ? j : { ...j, ...(p.statut === "draft" ? { cartes: [], niveaux: [] } : cartesAvant(j)) });
  const prises = (j) => (Number.isInteger(j.avance) ? j.avance : (j.cartes || []).length + (+j.extra || 0));   // draft : combien de cartes il a déjà
  // Score de la partie, toujours visible en Classique : « Manche 3 · Batzizi 2 – 1 Adam ».
  const eloDe = (p, j) => (p.classee && Number.isFinite(+j.elo) && j.elo != null ? ` <small class="bvb-elo-j">${+j.elo}</small>` : "");   // partie classée : l'Elo de chacun au début de la partie
  function renduScore(p) {
    const el = $("#bvb-score"); if (!el) return;
    el.hidden = !classique(p);
    if (!classique(p)) return;
    const js = places(p).map((pl) => joueurPlace(p, pl)), nom = (j) => `<span class="bvb-score-nom">${esc(j.pseudo || "?")}${eloDe(p, j)}</span>`;
    const milieu = duel(p) && js.length === 2
      ? `<span class="bvb-score-j">${pastille(js[0], 0)}${nom(js[0])}</span><b class="bvb-score-chiffres">${scoreDe(js[0])}<i>–</i>${scoreDe(js[1])}</b><span class="bvb-score-j d">${nom(js[1])}${pastille(js[1], 1)}</span>`
      : js.map((j) => `<span class="bvb-score-j">${pastille(j, j.place)}${nom(j)}<b>${scoreDe(j)}</b></span>`).join("");
    const m = Math.min(5, p.manche || 1), points = (j, cote) => `<span class="bvb-points ${cote}" data-b="${j.place}" aria-hidden="true">${[0, 1, 2].map((k) => `<i${k < scoreDe(j) ? ` class="plein"` : ""}></i>`).join("")}</span>`;
    el.dataset.n = js.length;
    jeu.poser("#bvb-score", `<span class="bvb-score-manche"><b>${p.classee ? "🏅 " : ""}Manche ${m}${duel(p) ? "" : "<small> / 5</small>"}</b><small>${NOMS_ROLES[roleManche(m)]}</small></span>` +
      `<span class="bvb-score-milieu${duel(p) ? " duel" : ""}">${milieu}</span><span class="bvb-score-format">${duel(p) ? "Premier à 3" : "Points"}</span>` + (duel(p) && js.length === 2 ? points(js[0], "g") + points(js[1], "d") : ""));
  }
  // Mode test : barre d'outils au-dessus du jeu (retour au menu, retour au choix des cartes).
  const essai = (p) => p.mode_test && !classique(p);
  function renduOutils(p) {
    const hote = p.hote === jeu.moi.id, el = $("#bvb-outils");
    el.hidden = !(p.mode_test && hote);
    jeu.poser("#bvb-outils", el.hidden ? "" : `<button type="button" class="bvb-outil" data-outil="salon">← Menu</button>` +
      (essai(p) && !p.local && (p.statut === "placement" || p.statut === "combat") ? `<button type="button" class="bvb-outil" data-outil="retour">🃏 Changer de cartes</button>` : "") +
      (p.local ? `<label class="bvb-outil bvb-choix-map">🗺️ Map <select data-map>${MAPS.map((id) => `<option value="${id}"${id === mapSim ? " selected" : ""}>${esc(BVB.mapThemes[id].nom)}</option>`).join("")}</select></label>` : ""));
  }
  document.addEventListener("change", (e) => {   // simulation : la map choisie dans la liste, sans toucher au combat en cours
    const l = e.target.closest?.("[data-map]"); if (!l || !MAPS.includes(l.value)) return;
    mapSim = l.value; BVB.son("choix"); redessiner = true;
    try { localStorage.setItem(CLE_MAP, mapSim); } catch { /* stockage bloqué */ }
  });
  async function outil(action) {
    if (ouvriers.length) arreterBilan();
    if (jeu.partie?.local) { jeu.partie = sim = null; BVB.horloge = null; duo.relance = 0; return jeu.montrer("accueil"); }   // quitter la simulation
    if (envoiChoix) return;
    envoiChoix = true; BVB.son("choix");
    const m = moi(), i = (m.cartes || []).length - 1, reprise = action === "retour" && jeu.partie?.statut === "draft" && i >= 0 ? [m.cartes[i], +(m.niveaux || [])[i] || 1] : null;
    try {
      const p = await jeu.appel(action);
      if (reprise) niveauTest = reprise[1];
      jeu.recevoir(p);
      if (reprise && jeu.partie?.statut === "draft") { selection = reprise[0]; majSelection(); }   // la carte reprise reste sélectionnée
    } catch (err) { for (const z of ["#erreur-jeu", "#erreur-fin"]) $(z).textContent = err.message; }
    envoiChoix = false;
  }
  function renduJeu(p) {
    $("#quitter-partie").hidden = !p.classee;
    renduOutils(p);
    const draft = p.statut === "draft", choix = p.statut === "choix";
    $("#bvb-draft").hidden = !(draft || choix);
    document.querySelector(".bvb-arene").hidden = draft || choix;
    renduScore(p);
    if (draft) renduDraft(p);
    if (choix) renduChoix(p);
    if (draft || choix || p.statut === "placement") {   // nouvelle manche (ou revanche) : barres remises à neuf
      if (choix) finirStats();
      sim = null;
      const da = (draft || choix) && document.documentElement.hasAttribute("data-bvb-da");   // nouvelle présentation : toujours l'adversaire de la manche d'avant, même en mode test
      const vu = da ? { ...p, joueurs: p.joueurs.map((j) => (j.id === jeu.moi?.id ? j : { ...j, ...tenueAvant(p, j) })) } : secret(p) ? { ...p, joueurs: p.joueurs.map((j) => vuDe(p, j)) } : p;   // jamais les vraies cartes des adversaires : ni leurs logos, ni les PV qui les trahissent
      const pv = places(vu).map((place) => { const j = joueurPlace(vu, place); return j.sac ? 999 : billeSeule(j.cartes || [], j.niveaux || []).pvmax + BVB.sim.pvDepart(nbJoueurs(p)) - BVB.sim.pvDepart(1); });
      majBarres(vu, pv, pv);
    }
    if (p.statut === "placement" && moi().depart) monDepart = null;
    if (p.statut !== "placement") { visee = null; monDepart = null; }
    if (p.statut === "combat") preparerSim(p);
    renduLabo(p);
    $("#erreur-jeu").textContent = "";
  }
  // ------------------------------------------------------------ Draft : 3 tours, 1 carte parmi 3 à chaque tour
  // Carte du draft ou de la bibliothèque. niv : niveau affiché (2 ou 3 : on montre aussi ce qui change).
  // Dessin choisi par l'utilisateur (29 décembre) : la couleur dit le rang, les étoiles disent le niveau, l'image dit le type
  // (la vraie bille du joueur pour un pouvoir, dessinée par majMinis ; un symbole dans un rond pour un passif).
  const ETOILE = (() => {
    const p = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 24 : 46, an = i * Math.PI / 5; return [50 + r * Math.sin(an), 52 - r * Math.cos(an)].map((v) => v.toFixed(1)).join(" "); });
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="e4" d="M${p.join("L")}Z"/>${p.map((q, i) => `<path class="e${[1, 2, 1, 3, 2, 3, 3, 2, 1, 0][i]}" d="M50 52L${q}L${p[(i + 1) % 10]}Z"/>`).join("")}</svg>`;
  })();
  const ZOOM = { epee: 108, batte: 112, tourelle: 108, trou_noir: 108, chaos: 112, prisonnier: 125, ange: 120, roi: 112, feu: 118, glace: 118, champ: 112, blast: 125, bombe: 118, chrono: 125, toile: 125, samourai: 125, miroir: 118, portail: 118, joker: 112, roulette: 86, pics: 135, oeil: 130 };   // pouvoirs qui prennent de la place (145 sinon)
  // À 3 et 4 joueurs, certains pouvoirs ont des dégâts réglés à part (PLUSIEURS dans simulation.js) : la carte le dit.
  function mentionPlusieurs(id, niv) {
    const n = jeu.partie ? nbJoueurs(jeu.partie) : 2, r = BVB.sim.PLUSIEURS[n]?.[id]; if (!r) return "";
    const pc = Math.round((r.force[niv - 1] - 1) * 100), choc = r.choc?.[niv - 1], txt = [Math.abs(pc) >= 5 ? `dégâts du pouvoir ${pc > 0 ? "+" : "−"}${Math.abs(pc)} %` : "", choc != null && choc !== [].concat(BVB.sim.REGLES[id].choc).at(Math.min(niv, [].concat(BVB.sim.REGLES[id].choc).length) - 1) ? `chocs : ${String(choc).replace(".", ",")} dégâts` : ""].filter(Boolean).join(", ");
    return txt && `<span class="bvb-carte-niv bvb-carte-plusieurs"><b>À ${n} joueurs</b> ${txt}</span>`;
  }
  // Nouvelles cartes (da.css) : un texte court, celui du niveau montré (textes_courts.js). Caché partout ailleurs.
  const insecable = (x) => x.replace(/([\d+−]) (%|s\b|PV|fois|dégâts?\b)/g, "$1\u00a0$2").replace(/ ([:!])/g, "\u00a0$1");
  // Petite fenêtre au survol d'une carte prise (plaques, fin de partie) : ce qu'elle fait au niveau où elle est. Les plaques sont redessinées
  // à chaque coup : on suit donc la souris, pas l'élément.
  let fiche = null, ficheCle = "", ficheSuivi = 0, sourisX = 0, sourisY = 0;
  function cacherFiche() { ficheCle = ""; clearInterval(ficheSuivi); fiche?.classList.remove("la"); }
  function majFiche(cible) {
    const el = cible?.closest?.("[data-fiche]"); if (!el) { if (ficheCle) cacherFiche(); return; }
    const r = el.getBoundingClientRect(), cle = `${el.dataset.fiche}:${Math.round(r.left)}:${Math.round(r.top)}`; if (cle === ficheCle) return;
    const [id, n] = el.dataset.fiche.split(":"), c = BVB.CARTES[id]; if (!c) return;
    if (!fiche) { fiche = document.createElement("div"); fiche.className = "bvb-fiche"; fiche.setAttribute("aria-hidden", "true"); document.body.append(fiche); }
    fiche.dataset.rang = c.rang ?? 0; fiche.dataset.niv = n; fiche.classList.toggle("pv", !c.type);
    fiche.innerHTML = `<span class="bvb-fiche-ic">${symbole(id)}</span><div><b>${esc(c.nom)}</b><small>${BVB.TYPES[c.type].nom} · Niveau ${n}<span>${"<i></i>".repeat(+n)}</span></small></div><p>${esc(insecable(BVB.COURTS?.[id]?.[n - 1] || c.desc))}</p>`;
    const pl = el.closest(".bvb-barre"), z = pl && getComputedStyle(pl).display === "grid" ? pl.getBoundingClientRect() : null;   // juste sous la plaque, à sa largeur ; ailleurs, sous la carte
    fiche.style.width = z ? `${z.width}px` : "";
    const w = fiche.offsetWidth, h = fiche.offsetHeight, sous = z ? z.bottom + 8 : r.bottom + 14, bas = sous + h < innerHeight;   // ou au-dessus s'il n'y a pas la place
    fiche.style.left = `${Math.max(10, Math.min(document.documentElement.clientWidth - w - 10, z ? z.left : r.left + r.width / 2 - w / 2))}px`; fiche.style.top = `${Math.max(10, bas ? sous : (z || r).top - h - 10)}px`;
    fiche.classList.add("la"); ficheCle = cle; clearInterval(ficheSuivi);
    ficheSuivi = setInterval(() => majFiche(document.elementFromPoint(sourisX, sourisY)), 200);   // l'écran a changé sous la souris
  }
  if (matchMedia("(hover: hover)").matches) {
    addEventListener("pointermove", (e) => { sourisX = e.clientX; sourisY = e.clientY; majFiche(e.target); }, { passive: true });
    document.documentElement.addEventListener("pointerleave", cacherFiche); addEventListener("scroll", cacherFiche, { passive: true });
  }
  const texteCourt = (id, niv) => { const x = BVB.COURTS?.[id]?.[niv - 1]; return x ? `<span class="bvb-carte-court${BVB.CARTES[id].type ? "" : " pv"}"><small>${BVB.TYPES[BVB.CARTES[id].type].nom}${niv > 1 ? ` · Niveau ${niv}` : ""}</small>${esc(insecable(x))}</span>` : ""; };
  const carteHTML = (id, attrs = "", niv = 1, extra = "", balise = "button") => {
    const c = BVB.CARTES[id]; if (!c) return "";
    const ty = BVB.TYPES[c.type], rg = c.rang != null ? BVB.RANGS[c.rang] : null, enCours = BVB.EN_COURS?.has(id);
    const plus = niv >= 2 && c.niv2 ? `<span class="bvb-carte-niv"><b>Niv 2</b> ${esc(c.niv2)}</span>${niv >= 3 && c.niv3 ? `<span class="bvb-carte-niv n3"><b>Niv 3</b> ${esc(c.niv3)}</span>` : ""}` : "";
    return `<${balise}${balise === "button" ? ` type="button"` : ""} class="bvb-carte rang-${c.rang ?? 0}${enCours ? " en-cours" : ""}" style="--t:${ty.couleur}${rg ? `;--rg:${rg.couleur}` : ""};--nom:${Math.min(28, 385 / c.nom.length).toFixed(1)}px" ${attrs}>` +
      `<span class="bvb-etoiles n${niv}" role="img" aria-label="Niveau ${niv}">${ETOILE.repeat(niv)}</span>` +
      `<span class="bvb-carte-art">${c.type === 0 ? `<canvas class="bvb-mini" data-mini="${id}" data-niv="${niv}" style="--z:${ZOOM[id] || 145}cqw" width="10" height="10" aria-hidden="true"></canvas><span class="bvb-carte-emoji pv">${symbole(id)}</span>` : `<span class="bvb-carte-emoji">${symbole(id)}</span>`}</span>` +
      `<b class="bvb-carte-nom">${esc(c.nom)}</b><span class="bvb-carte-type">${ty.nom}${rg ? `<span class="bvb-carte-rg"> ${rg.nom}</span>` : ""}</span>${extra}` +
      `${enCours ? `<span class="bvb-chantier" title="Pas encore codée : elle n'a pas encore d'effet en combat">🚧 En construction</span>` : ""}<span class="bvb-carte-desc">${esc(c.desc)}</span>${texteCourt(id, niv)}${plus}${mentionPlusieurs(id, niv)}</${balise}>`;
  };
  // ------------------------------------------------------------ Entraînement seul contre une cible : vitesse, pause, image par image, niveaux
  // Le combat suit alors un temps local (s.horloge, en secondes depuis le départ) au lieu de l'heure du serveur.
  let vitesse = 1, enPause = false, unPas = false, redessiner = true, coteVu = 0, tAffiche = 0;
  const labo = (p) => !!p && p.statut === "combat" && !!p.mode_test && (simulable(p) || p.joueurs.some((j) => j.sac)) && p.joueurs.filter((j) => !j.test).length === 1;
  const niveauxLabo = (s, m) => s.niveaux || (m.cartes || []).map((c, i) => Math.max(1, Math.min(3, +(m.niveaux || [])[i] || 1)));
  function renduLabo(p) {
    const el = $("#bvb-labo"); el.hidden = !labo(p);
    if (el.hidden) { BVB.horloge = null; return jeu.poser("#bvb-labo", ""); }
    const m = moi(), s = preparerSim(p), nvx = niveauxLabo(s, m);
    const b = (attr, txt, actif, titre = "") => `<button type="button" ${attr} class="${actif ? "actif" : ""}" aria-pressed="${!!actif}"${titre ? ` title="${titre}"` : ""}>${txt}</button>`;
    jeu.poser("#bvb-labo", `<div class="bvb-niveaux" role="group" aria-label="Vitesse du combat">${enAttente(p) ? "" : b(`data-labo="pause"`, enPause ? "▶ Reprendre" : "⏸ Pause", enPause, "Espace") + b(`data-labo="pas"`, "Image +1", false, "Flèche droite")}` +
      [[0.25, "×0,25"], [0.5, "×0,5"], [1, "×1"], [2, "×2"]].map(([v, t]) => b(`data-vitesse="${v}"`, t, v === vitesse)).join("") + `</div>` +
      (simulable(p) ? `<button type="button" class="bvb-outil lancer" data-duel="lancer">${enAttente(p) ? "✅ Prêt, lancer le combat" : "↻ Relancer le combat"}</button>${bilanHTML(p)}<div class="bvb-camps">${campHTML(p, "moi")}${reglagesAdv(p).map((_, k) => campHTML(p, k)).join("")}</div>` +
        (p.local && p.joueurs.length < 4 ? `<button type="button" class="bvb-outil" data-duel="ajouter">＋ Ajouter un joueur</button>` : "") : "") +
      (simulable(p) ? [] : m.cartes || []).map((id, i) => { const c = BVB.CARTES[id]; return c ? `<div class="bvb-niveaux" role="group" aria-label="Niveau de ${esc(c.nom)}">${c.emoji} ${esc(c.nom)}${[1, 2, 3].map((v) => b(`data-labo-niveau="${i}:${v}"`, v, v === nvx[i])).join("")}</div>` : ""; }).join(""));
  }
  function actionLabo(b) {
    const p = jeu.partie; if (!labo(p)) return;
    const s = preparerSim(p);
    if (enAttente(p) && b.dataset.labo) { if (b.dataset.labo === "pause") lancerDuel(p); return; }   // Espace lance le combat
    if (b.dataset.vitesse) { vitesse = +b.dataset.vitesse; enPause = false; }
    else if (b.dataset.labo === "pause") enPause = !enPause;
    else if (b.dataset.labo === "pas") { enPause = true; unPas = true; }
    else if (b.dataset.laboNiveau && !s.fini) {
      const [i, v] = b.dataset.laboNiveau.split(":").map(Number), m = moi(), nvx = niveauxLabo(s, m).slice(); nvx[i] = v;
      changerNiveauxDirect(s, m, nvx);
    }
    redessiner = true; renduLabo(p);
  }
  function changerNiveauxDirect(s, m, niveaux) {
      s.niveaux = niveaux;
      SIM.changerNiveaux(s.bs, s.bs[m.place], s.niveaux);
      if (s.ange?.[m.place]) s.ange[m.place] = BVB.ange.etat();
      s.gluFils = []; s.fantomes = [];
      BVB.son("choix");
  }

  // ------------------------------------------------------------ Simulateur : on choisit les cartes de toutes les billes (de 2 à 4 dans la partie locale)
  // Tout se passe sur cet écran, le serveur n'en sait rien. Deux entrées : le bouton « Simulation » de l'accueil (partie locale, p.local),
  // et le mode test à deux billes, où la cible peut devenir un vrai adversaire (vrais PV, dégâts, un gagnant).
  const CLE_DUEL = "bvb_simulation", duo = { cle: null, moi: null, departs: null, relance: 0, attente: false,   // attente : on règle les cartes, le combat ne part qu'au bouton
    local: { moi: camp("prisonnier"), advs: [camp("ange")] }, test: { adv: camp(null) } };   // pouvoir null = cible aux PV infinis
  function camp(pouvoir) { return { cartes: [pouvoir, null, null], niveaux: [1, 1, 1] }; }
  try {
    const lu = JSON.parse(localStorage.getItem(CLE_DUEL) || "null"), bon = (c) => c && Array.isArray(c.cartes) && Array.isArray(c.niveaux) && c.cartes.length === 3 && c.cartes.every((id, i) => id == null || (BVB.CARTES[id]?.type === (i ? 1 : 0) && !BVB.CARTES[id].retiree));
    if (bon(lu?.local?.moi) && lu.local.moi.cartes[0]) duo.local.moi = lu.local.moi; const advs = lu?.local?.advs || [lu?.local?.adv]; if (Array.isArray(advs) && advs.length > 0 && advs.length < 4 && advs.every(bon) && (advs.length === 1 || advs.every((c) => c.cartes[0]))) duo.local.advs = advs; if (bon(lu?.test?.adv)) duo.test.adv = lu.test.adv;
  } catch { /* réglages illisibles : on garde ceux de départ */ }
  const garderDuel = () => { try { localStorage.setItem(CLE_DUEL, JSON.stringify({ local: duo.local, test: duo.test })); } catch { /* stockage bloqué */ } };
  function simulable(p) { return !!p && !!p.mode_test && !classique(p) && p.statut !== "salon" && (p.local || p.joueurs.length === 2) && p.joueurs.filter((j) => j.test).length === p.joueurs.length - 1; }
  const reglagesAdv = (p) => (p.local ? duo.local.advs : [duo.test.adv]);   // un réglage par adversaire
  const contreCible = (p) => !reglagesAdv(p)[0].cartes[0];   // la cible (PV infinis) n'existe que seule
  function reglageMoi(p) {   // en mode test : les cartes prises au draft, tant qu'on ne les change pas ici
    if (p.local) return duo.local.moi;
    if (duo.moi) return duo.moi;
    const m = moi(), r = camp(null); let k = 1;
    (m.cartes || []).forEach((id, i) => { const z = BVB.CARTES[id]?.type === 0 ? 0 : k++; if (z < 3) { r.cartes[z] = id; r.niveaux[z] = +(m.niveaux || [])[i] || 1; } });
    return r;
  }
  function equiper(j, c) { j.cartes = c.cartes.filter(Boolean); j.niveaux = c.niveaux.filter((_, i) => c.cartes[i]); }
  // Avant chaque affichage : pose les choix du simulateur sur la partie reçue.
  function adapterDuel(p) {
    if (!simulable(p)) { if (!p.local) duo.relance = 0; return; }
    const m = p.joueurs.find((j) => !j.test), advs = reglagesAdv(p);
    if (p.local && p.joueurs.length !== advs.length + 1) p.joueurs = [m, ...advs.map((_, k) => ({ id: `adversaire${k}`, test: true, place: k + 1 }))];
    p.joueurs.filter((j) => j.test).forEach((autre, k) => {
      const adv = advs[k]; autre.adverse = true; autre.sac = !adv.cartes[0]; autre.pseudo = autre.sac ? "Cible" : nomAdv(p, k); equiper(autre, autre.sac ? camp(null) : adv);
    });
    if (p.statut !== "combat") return;
    const cle = `${p.id}:${p.numero}`;
    if (duo.cle !== cle) { duo.cle = cle; duo.moi = duo.departs = null; duo.relance = p.local ? 1 : 0; duo.attente = !!p.local; }
    if (p.local || duo.moi) equiper(m, reglageMoi(p));
    if (p.local && !duo.departs) duo.departs = tirerDeparts(p);
    if (duo.departs) for (const j of p.joueurs) j.depart = duo.departs[j.place];
  }
  const nomAdv = (p, k) => (reglagesAdv(p).length > 1 ? `Adversaire ${k + 1}` : "Adversaire");
  const tirerDeparts = (p) => { const n = reglagesAdv(p).length + 1; return Array.from({ length: n }, (_, k) => departHasard(k, n)); };
  function departHasard(place, n) {   // comme le serveur : un point de sa zone et une direction au hasard (dans un terrain de 640)
    cadrer({ joueurs: { length: n }, taille: 640 });
    const z = zone(place, n), an = Math.random() * Math.PI * 2, d = (a0, b0) => a0 + RAYON + Math.random() * (b0 - a0 - 2 * RAYON);
    return { x: Math.round(d(z.x0, z.x1)), y: Math.round(d(z.y0, z.y1)), dx: Math.cos(an), dy: Math.sin(an) };
  }
  const enAttente = (p) => duo.attente && p?.statut === "combat" && simulable(p);
  function preparerDuel(p) {   // une carte change : les billes reviennent au départ et attendent
    if (!duo.attente || !duo.departs) duo.departs = tirerDeparts(p);
    duo.attente = true; duo.relance++; enPause = false; adapterDuel(p); jeu.rendu();
  }
  function lancerDuel(p) {
    if (!duo.attente) { duo.departs = tirerDeparts(p); duo.relance++; }
    duo.attente = enPause = false; adapterDuel(p); jeu.rendu();
  }
  function changerNombre(p, retirer = null) {   // ajouter un joueur, ou en retirer un (son rang parmi les adversaires)
    const advs = duo.local.advs; if (!p.local || (retirer == null ? advs.length >= 3 : advs.length <= 1)) return;
    if (ouvriers.length) arreterBilan();
    if (retirer == null) {
      const pris = [duo.local.moi, ...advs].map((c) => c.cartes[0]), libre = ["ange", "samourai", "roi", "prisonnier"].filter((id) => !pris.includes(id));   // il arrive avec un pouvoir que personne n'a encore
      if (contreCible(p)) advs[0] = camp(libre.shift()); advs.push(camp(libre[0] || "canon"));
    } else advs.splice(retirer, 1);
    duo.departs = null; garderDuel(); BVB.son("choix"); preparerDuel(p);
  }
  function ouvrirSimulation() {
    if (!jeu.moi) return BG.ouvrirPseudo?.();
    duo.numero = (duo.numero || 0) + 1; vitesse = 1;
    jeu.recevoir({ id: "simulation", local: true, code: null, hote: jeu.moi.id, statut: "combat", mode: "rapide", mode_test: true, manche: 1, version: duo.numero, numero: duo.numero, debut: new Date().toISOString(), fin_phase: null,
      joueurs: [{ id: jeu.moi.id, pseudo: jeu.moi.pseudo || "Toi", avatar: jeu.moi.avatar || BG.joueur?.avatar || null, place: 0 }, ...duo.local.advs.map((_, k) => ({ id: `adversaire${k}`, test: true, place: k + 1 }))] });
    window.scrollTo({ top: 0 });
  }
  function campHTML(p, qui) {
    const toi = qui === "moi", c = toi ? reglageMoi(p) : reglagesAdv(p)[qui], j = toi ? moi() : p.joueurs.filter((x) => x.test)[qui], place = j?.place ?? 1, seul = !toi && !c.cartes[0], plusieurs = !toi && reglagesAdv(p).length > 1;
    const liste = (i) => {
      const ids = Object.keys(BVB.CARTES).filter((id) => BVB.CARTES[id].type === (i ? 1 : 0) && montrable(id) && !BVB.EN_COURS?.has(id)), autre = i ? c.cartes[3 - i] : null;
      const interdit = (id) => id === autre || (id === "geante" && autre === "mini") || (id === "mini" && autre === "geante");
      return (i ? `<option value="">Aucun passif</option>` : !toi && !plusieurs ? `<option value="">🎯 Cible : PV infinis, aucun dégât</option>` : "") +
        [2, 1, 0].map((r) => `<optgroup label="${BVB.RANGS[r].nom}">${ids.filter((id) => BVB.CARTES[id].rang === r).map((id) => `<option value="${id}"${id === c.cartes[i] ? " selected" : ""}${i && interdit(id) ? " disabled" : ""}>${BVB.CARTES[id].emoji} ${esc(BVB.CARTES[id].nom)}</option>`).join("")}</optgroup>`).join("");
    };
    return `<div class="bvb-camp" role="group" aria-label="${toi ? "Tes cartes" : `Cartes : ${nomAdv(p, qui)}`}" style="--c:${COULEURS[place].fond}"><div class="bvb-camp-haut"><b class="bvb-camp-titre">${toi ? "Toi" : nomAdv(p, qui)}</b>${plusieurs ? `<button type="button" class="bvb-camp-retirer" data-duel="retirer" data-qui="${qui}" aria-label="Retirer ${nomAdv(p, qui)}">Retirer</button>` : ""}</div>` +
      [0, 1, 2].filter((i) => !i || !seul).map((i) => `<div class="bvb-camp-ligne"><select data-duel-carte="${qui}:${i}" aria-label="${i ? `Passif ${i}` : "Pouvoir"}">${liste(i)}</select>` +
        `<span class="bvb-camp-niv" role="group" aria-label="Niveau">${[1, 2, 3].map((v) => `<button type="button" data-duel-niveau="${qui}:${i}:${v}" aria-label="Niveau ${v}" aria-pressed="${!!c.cartes[i] && v === c.niveaux[i]}"${c.cartes[i] ? "" : " disabled"}>${v}</button>`).join("")}</span></div>`).join("") + `</div>`;
  }
  // Un choix change : le combat s'arrête et attend qu'on le lance. Seule exception, contre une cible, son propre niveau change en direct.
  function reglerDuel(qui, i, cle, valeur) {
    const p = jeu.partie; if (!simulable(p)) return;
    if (ouvriers.length) arreterBilan();
    const c = qui === "moi" ? reglageMoi(p) : reglagesAdv(p)[qui]; if (!c) return; c[cle][i] = valeur;
    if (qui === "moi" && !p.local) duo.moi = c;
    garderDuel(); BVB.son("choix");
    if (p.statut !== "combat") { adapterDuel(p); return jeu.rendu(); }
    if (qui === "moi" && cle === "niveaux" && !duo.attente && contreCible(p)) { adapterDuel(p); changerNiveauxDirect(preparerSim(p), moi(), moi().niveaux.slice()); redessiner = true; return renduLabo(p); }
    preparerDuel(p);
  }
  // --- 100 combats d'un coup : les mêmes règles, sans affichage, calculées à côté (Workers) pour que la page reste fluide.
  const LOT = 100;
  let bilan = null, ouvriers = [];   // bilan : { cle, vises, faits, v: [toi, chaque adversaire, égalités], temps, pv: [PV restants de chacun, quand il gagne] }
  const cleBilan = (p) => JSON.stringify([p.id, reglageMoi(p), reglagesAdv(p)]);
  function arreterBilan() { ouvriers.forEach((o) => o.terminate()); ouvriers = []; if (bilan) { bilan.vises = bilan.faits; if (!bilan.faits) bilan = null; } }
  function simulerCent(p) {
    if (ouvriers.length || contreCible(p)) return;
    const cle = cleBilan(p), camps = [reglageMoi(p), ...reglagesAdv(p)], n = camps.length, vide = () => ({ cle, vises: 0, faits: 0, v: Array(n + 1).fill(0), temps: 0, pv: Array(n).fill(0) }); if (bilan?.cle !== cle) bilan = vide();
    const b = bilan, equipes = camps.map((c) => { const j = {}; equiper(j, c); return j; }); b.vises += LOT; b.erreur = false; BVB.son("choix");
    const parties = Array.from({ length: LOT }, (_, i) => {   // les billes changent de place à chaque combat : personne n'est avantagé par son côté
      const tour = i % n; return { tour, p: { joueurs: equipes.map((e, k) => { const place = (k + tour) % n; return { place, ...e, depart: departHasard(place, n) }; }) } };
    });
    const code = `self.window = self; importScripts(${JSON.stringify(document.querySelector('script[src*="simulation.js"]').src)}); onmessage = (e) => { for (const { p, tour } of e.data) { const r = BVB.sim.simuler(p); postMessage({ tour, g: r.gagnant, pv: r.pv, s: r.secondes }); } };`;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" })), nb = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    ouvriers = Array.from({ length: nb }, (_, k) => {
      const o = new Worker(url);
      o.onmessage = ({ data: r }) => {
        if (bilan !== b) return;
        const qui = r.g < 0 ? n : (r.g - r.tour + n) % n; b.v[qui]++; b.faits++; b.temps += r.s; if (qui < n) b.pv[qui] += r.pv[r.g];
        if (b.faits >= b.vises) { ouvriers.forEach((x) => x.terminate()); ouvriers = []; URL.revokeObjectURL(url); BVB.son("victoire"); }
        if (labo(jeu.partie)) renduLabo(jeu.partie);
      };
      o.onerror = () => { arreterBilan(); bilan = { ...vide(), erreur: true }; if (labo(jeu.partie)) renduLabo(jeu.partie); };
      o.postMessage(parties.filter((_, i) => i % nb === k)); return o;
    });
    renduLabo(p);
  }
  function bilanHTML(p) {
    if (contreCible(p)) return "";   // contre la cible, personne ne gagne
    const b = bilan?.cle === cleBilan(p) ? bilan : null, calcul = b && ouvriers.length > 0, camps = [moi(), ...p.joueurs.filter((j) => j.test)], n = camps.length, nuls = b?.v[n];
    const bouton = calcul ? `<button type="button" class="bvb-outil" data-duel="stop">Arrêter · ${b.faits} / ${b.vises}</button>` : `<button type="button" class="bvb-outil" data-duel="cent">🎲 Simuler ${LOT} combats${b?.faits ? " de plus" : ""}</button>`;
    if (!b || !b.faits) return bouton + (b?.erreur ? `<p class="bvb-bilan-note">Le calcul n'a pas pu démarrer sur ce navigateur.</p>` : "");
    const pc = (n) => Math.round(n / b.faits * 100), nom = (j) => { const c = BVB.CARTES[(j.cartes || [])[0]]; return `${c.emoji} ${esc(c.nom)} ${(j.niveaux || [])[0] || 1}`; };
    const cote = (i) => `<div class="bvb-bilan-cote" style="--c:${COULEURS[camps[i].place].fond}"><span>${nom(camps[i])}${i ? "" : " (toi)"}</span><b>${pc(b.v[i])} %</b><small>${b.v[i]} victoire${b.v[i] > 1 ? "s" : ""}${b.v[i] ? ` · ${Math.round(b.pv[i] / b.v[i])} PV restants en moyenne` : ""}</small></div>`;
    return bouton + `<div class="bvb-bilan" role="status"><div class="bvb-bilan-cotes" data-n="${n}">${camps.map((_, i) => cote(i)).join("")}</div>` +
      `<div class="bvb-bilan-barre" aria-hidden="true">${(n > 2 ? [...camps.keys(), n] : [0, 2, 1]).map((i) => `<i style="flex:${b.v[i]};background:${i < n ? COULEURS[camps[i].place].fond : "#9a97ad"}"></i>`).join("")}</div>` +
      `<p class="bvb-bilan-note">${b.faits} combats · ${Math.round(b.temps / b.faits)} s en moyenne${nuls ? ` · ${nuls} égalité${nuls > 1 ? "s" : ""}` : ""}</p></div>`;
  }
  document.addEventListener("change", (e) => { const l = e.target.closest?.("[data-duel-carte]"); if (!l) return; const [qui, i] = l.dataset.duelCarte.split(":"); reglerDuel(qui, +i, "cartes", l.value || null); });
  document.addEventListener("click", (e) => {
    const n = e.target.closest("[data-duel-niveau]"); if (n) { const [qui, i, v] = n.dataset.duelNiveau.split(":"); return reglerDuel(qui, +i, "niveaux", +v); }
    const b = e.target.closest("[data-duel]"); if (!b) return;
    if (b.dataset.duel === "cent") return simulable(jeu.partie) && simulerCent(jeu.partie);
    if (b.dataset.duel === "ajouter" || b.dataset.duel === "retirer") return simulable(jeu.partie) && changerNombre(jeu.partie, b.dataset.duel === "retirer" ? +b.dataset.qui : null);
    if (b.dataset.duel === "stop") { arreterBilan(); return renduLabo(jeu.partie); }
    if (b.dataset.duel === "ouvrir") ouvrirSimulation(); else if (simulable(jeu.partie)) { BVB.son("choix"); lancerDuel(jeu.partie); }
  });
  document.addEventListener("keydown", (e) => {
    if (!labo(jeu.partie) || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea, select, button, a")) return;
    const quoi = e.code === "Space" ? "pause" : e.code === "ArrowRight" ? "pas" : null;
    if (quoi) { e.preventDefault(); actionLabo({ dataset: { labo: quoi } }); }
  });
  let envoiChoix = false, dernierTour = null, selection = null, survol = null, niveauTest = 1;
  // Rang du tour (Argent, Or, Prismatique) : le même pour tous, tiré par le serveur (p.rangs). Sinon, celui des cartes proposées.
  const rangOffre = (offre = []) => { const r = offre.map((id) => BVB.CARTES[id]?.rang).filter((x) => x != null); return r.length ? Math.max(...r) : null; };
  const rangTour = (p, tour, offre) => Number.isInteger(p.rangs?.[tour]) ? p.rangs[tour] : rangOffre(offre);
  const bandeauRang = (r) => { if (r == null) return ""; const rg = BVB.RANGS[r]; return `<div class="bvb-bandeau rang-${r}" style="--rg:${rg.couleur}">${rg.emoji} Tour ${rg.nom}</div>`; };
  function renduDraft(p) {
    const m = moi(), mes = m.cartes || [], tour = prises(m), rang = rangTour(p, tour, m.offre);
    if (m.place != null && tour !== dernierTour) { dernierTour = tour; selection = survol = null; if (tour < 3) BVB.son(p.mode_test || rang == null ? "carte" : rang === 2 ? "rangPrisma" : rang ? "rangOr" : "rangArgent"); }
    const autres = p.joueurs.filter((j) => j.id !== m.id).map((j) => `<span>${pastille(j, j.place)} ${esc(j.pseudo)} · ${j.sac ? "cible sans pouvoir" : j.adverse ? (j.cartes || []).map((id) => `${BVB.CARTES[id].emoji} ${esc(BVB.CARTES[id].nom)}`).join(", ") : j.pret || prises(j) >= 3 ? "✅ prêt" : `${prises(j)}/3`}</span>`).join("");
    structureCartes();
    jeu.poser("#bvb-resultat", "");
    // Mode test : on choisit aussi le niveau de la carte (1 à 3).
    const choixNiveau = p.mode_test ? `<div class="bvb-niveaux" role="group" aria-label="Niveau de la carte">Niveau :${[1, 2, 3].map((v) =>
      `<button type="button" data-niveau="${v}" class="${v === niveauTest ? "actif" : ""}" aria-pressed="${v === niveauTest}">${v}</button>`).join("")}</div>` : "";
    // Mode test : revenir sur sa dernière carte, ou lancer sans prendre les suivantes.
    const der = BVB.CARTES[mes[tour - 1]], actions = !essai(p) || !tour ? "" : `<div class="bvb-test-actions"><button type="button" class="bvb-outil" data-outil="retour">↩ Changer ${der ? `${der.emoji} ${esc(der.nom)}` : "ma carte"}</button>` +
      (m.pret ? "" : `<button type="button" class="bvb-outil lancer" data-outil="pret">▶ Lancer avec ${tour === 1 ? "cette carte" : `ces ${tour} cartes`}</button>`) + `</div>`;
    jeu.poser("#bvb-draft-haut", m.place == null ? `<p>Les joueurs choisissent leurs cartes…</p>` : essai(p) && (m.pret || tour >= 3)
      ? `<h2>${m.pret ? "✅ Tu es prêt" : "Tes 3 cartes"}</h2>${actions}${m.pret ? `<p class="bvb-attente">En attente des autres joueurs…</p>` : ""}`
      : tour < 3
      ? `${classique(p) ? `<p class="bvb-manche-titre">Manche 1 · Le build</p>` : ""}${p.mode_test ? `<div class="bvb-bandeau test">🧪 Mode test · toutes les cartes</div>` : bandeauRang(rang)}<h2>Tour ${tour + 1} / 3 · Choisis ${BVB.TOURS[tour].choix}${(m.offre || []).some((id) => mes.includes(id)) ? ", ou une amélioration" : ""}</h2>${actions}${choixNiveau}` +
        `${offreHTML(p, m)}${DETAIL}` +
        `<p class="bvb-draft-aide">Clique sur une carte pour voir ta bille avec, puis valide.</p><button type="button" class="bouton plein" id="bvb-valider" hidden>Valider</button>`
      : `<h2>✅ Ta bille est prête</h2><p class="bvb-attente">En attente des autres joueurs…</p>`);
    jeu.poser("#bvb-draft-autres", simulable(p) ? `<div class="bvb-camps">${campHTML(p, 0)}</div>` : autres);
    majSelection();
  }
  // Draft et écran entre les manches : même structure (résultat de la manche, choix, aperçu de la bille, les autres joueurs).
  function structureCartes() {
    const zone = $("#bvb-draft");
    if (zone.querySelector("#bvb-draft-haut")) return;
    zone.innerHTML = `<div id="bvb-resultat"></div><div class="bvb-choix-zone"><div id="bvb-draft-haut"></div>` +
      `<figure class="bvb-apercu"><canvas id="bvb-apercu" width="300" height="300"></canvas><figcaption id="bvb-apercu-titre"></figcaption></figure>` +
      `<div id="bvb-draft-autres" class="bvb-autres"></div></div>`;
  }
  // Les 3 cartes proposées, chacune avec un reroll, remis à neuf à chaque choix. Une carte qu'on a déjà = une amélioration.
  const niveauDe = (m, id) => Math.max(1, Math.min(3, +(m.niveaux || [])[(m.cartes || []).indexOf(id)] || 1));
  const aDeja = (m, id) => (m.cartes || []).includes(id);
  let emplacementNeuf = null;   // { place, t } : seul l'emplacement relancé rejoue son arrivée
  function offreHTML(p, m) {
    if (p.mode_test) return `<div class="bvb-offre tout">${(m.offre || []).map((id) => carteHTML(id, `data-choisir="${id}"`, niveauTest)).join("")}</div>`;
    const offre = m.offre || [], rel = Array.isArray(m.relances) ? m.relances : [1, 1, 1], ame = ameliore(p), neuf = emplacementNeuf && Date.now() - emplacementNeuf.t < 1500 ? emplacementNeuf.place : null;
    const reste = !ame || (m.cartes || []).filter((id, i) => (i || !etapeBonus(p)) && niveauDe(m, id) < 3).length > offre.length;   // amélioration : rien d'autre à montrer
    return `<div class="bvb-offre places${neuf != null ? " calme" : ""}" style="--n:${Math.max(1, offre.length)}">${offre.map((id, k) => {
      const monte = aDeja(m, id), n = monte ? niveauDe(m, id) : 0, nb = +rel[k] || 0, nom = BVB.CARTES[id]?.nom || "";
      return `<div class="bvb-place${monte ? " monte" : ""}${neuf === k ? " neuf" : ""}">${monte && !ame ? `<span class="bvb-ruban">⬆ Amélioration</span>` : ""}` +
        carteHTML(id, `data-choisir="${id}"`, monte ? n + 1 : 1, monte ? `<span class="bvb-montee">Niv ${n} → ${n + 1}</span>` : "") +
        (reste ? `<button type="button" class="bvb-reroll" data-reroll="${k}" ${nb < 1 ? "disabled" : ""} aria-label="Changer ${esc(nom)}${nb < 1 ? " : déjà fait" : ""}">🎲 Reroll</button>` : "") + `</div>`;
    }).join("")}</div>`;
  }
  const ORDINAUX = ["1ᵉʳ", "2ᵉ", "3ᵉ", "4ᵉ", "5ᵉ", "6ᵉ", "7ᵉ", "8ᵉ", "9ᵉ"];
  const largeDA = matchMedia("(min-width: 1240px)"), grandeDA = () => largeDA.matches && document.documentElement.hasAttribute("data-bvb-da");   // les plaques et les nouvelles cartes sont affichées
  // Résultat de la manche qui vient de finir.
  function resultatHTML(p) {
    const res = p.resultat || {}, faites = (p.historique || []).filter((h) => !h.rejouee), h = faites[faites.length - 1];
    if (!h) return "";
    const g = joueurPlace(p, h.gagnant), toi = g.id === jeu.moi.id, pv = res.pv?.[h.gagnant];
    const titre = toi ? `🏆 Tu gagnes la manche ${h.manche}\u00a0!` : `${esc(g.pseudo || "?")} gagne la manche\u00a0${h.manche}`;
    let corps = "";
    if (duel(p)) corps = `<div class="bvb-resultat-duel">${pastille(g, h.gagnant)}<span>${pv != null ? `Il lui restait <b>${pv} PV</b>.` : ""}</span></div>`;
    else {
      const cl = h.classement || [], lignes = places(p).filter((pl) => cl[pl] != null).sort((x, y) => cl[x] - cl[y]);
      corps = `<ol class="bvb-resultat-classement">${lignes.map((pl) => { const j = joueurPlace(p, pl), pos = cl[pl];
        return `<li class="${j.id === jeu.moi.id ? "moi" : ""}"><span class="pos">${ORDINAUX[pos]}</span>${pastille(j, pl)}<span class="nom">${esc(j.pseudo || "?")}</span><b>+${Math.max(0, 3 - pos)}</b></li>`; }).join("")}</ol>`;
    }
    const bonus = toi && moi().gagnant_manche && !etapeBonus(p) ? `<p class="bvb-bonus vainqueur">🏆 Bonus du vainqueur : après ce choix, tu amélioreras un passif en plus.</p>` : "";
    if (grandeDA())   // nouvelle présentation (da.css) : une petite ligne, rien d'autre (les points sont en haut, le bonus a son propre écran)
      return `<p class="bvb-resultat-ligne" data-b="${h.gagnant}">${toi ? `Manche ${h.manche} gagnée` : duel(p) && moi().place != null ? `Manche ${h.manche} perdue` : titre}</p>`;
    return `<div class="bvb-resultat${toi ? " victoire" : ""}"><h2>${titre}</h2>${corps}${bonus}</div>`;
  }
  let dernierChoix = null;
  function renduChoix(p) {
    const m = moi(), role = roleManche(p.manche), fait = !!m.choix_fait, cle = `${p.id}:${p.numero}:${p.manche}:${m.etape || ""}`;
    const resume = (d) => { const c = d && BVB.CARTES[d.carte]; return c ? (d.type === "amelioration" ? `${symbole(d.carte)} ${esc(c.nom)} passe au niveau ${d.niveau}` : `${symbole(d.carte)} ${esc(c.nom)} rejoint ta bille`) : ""; };
    if (cle !== dernierChoix) { dernierChoix = cle; selection = survol = null; BVB.son("carte"); }
    structureCartes();
    jeu.poser("#bvb-resultat", resultatHTML(p));
    const titre = `<p class="bvb-manche-titre">Manche ${p.manche} · ${NOMS_ROLES[role]}</p>`;
    let haut;
    if (m.place == null) haut = `${titre}<p class="bvb-attente">Les joueurs préparent la manche ${p.manche}…</p>`;
    else if (fait) {
      haut = `${titre}<h2>✅ ${[resume(m.premier_choix), resume(m.dernier_choix)].filter(Boolean).join("<br>✅ ") || "C'est noté"}</h2><p class="bvb-attente">En attente des autres joueurs…</p>`;
    } else if (etapeBonus(p)) {   // le vainqueur : un passif de plus à améliorer (la carte 0 est le pouvoir)
      haut = `<p class="bvb-manche-titre">🏆 Bonus du vainqueur</p><h2>Améliore un passif en plus</h2><p class="bvb-draft-aide sous">✅ ${resume(m.premier_choix)}. Tu as gagné la manche : un de tes passifs gagne un niveau de plus.</p>` +
        `${offreHTML(p, m)}${DETAIL}` +
        `<button type="button" class="bouton plein" id="bvb-valider" hidden>Valider</button>`;
    } else if (role === "passif") {
      const choixNiveau = p.mode_test ? `<div class="bvb-niveaux" role="group" aria-label="Niveau de la carte">Niveau :${[1, 2, 3].map((v) =>
        `<button type="button" data-niveau="${v}" class="${v === niveauTest ? "actif" : ""}" aria-pressed="${v === niveauTest}">${v}</button>`).join("")}</div>` : "";
      haut = `${titre}${p.mode_test ? `<div class="bvb-bandeau test">🧪 Mode test · tous les passifs</div>` : bandeauRang(Number.isInteger(p.rang_choix) ? p.rang_choix : rangOffre(m.offre))}` +
        `<h2>${(m.offre || []).some((id) => aDeja(m, id)) ? "Un nouveau passif, ou une amélioration ?" : "Choisis un nouveau passif"}</h2>${choixNiveau}` +
        `${offreHTML(p, m)}${DETAIL}` +
        `<button type="button" class="bouton plein" id="bvb-valider" hidden>Valider</button>`;
    } else {
      haut = `${titre}<h2>Améliore une carte</h2><p class="bvb-draft-aide sous">Ton pouvoir ou un de tes passifs gagne un niveau.</p>` +
        `${offreHTML(p, m)}${DETAIL}` +
        `<button type="button" class="bouton plein" id="bvb-valider" hidden>Valider</button>`;
    }
    jeu.poser("#bvb-draft-haut", haut);
    jeu.poser("#bvb-draft-autres", p.joueurs.filter((j) => j.id !== m.id).map((j) => `<span>${pastille(j, j.place)} ${esc(j.pseudo)} · ${j.choix_fait ? "✅ prêt" : "⏳ choisit…"}</span>`).join(""));
    majSelection();
  }
  const DETAIL = `<div class="bvb-detail" aria-live="polite"></div>`;   // sur téléphone : les cartes sont petites, celle qu'on touche s'affiche en grand ici
  function majDetail(p, amel) {
    const el = document.querySelector("#bvb-draft-haut .bvb-detail"); if (!el) return;
    const m = moi(), i = (m.cartes || []).indexOf(selection), niv = amel ? Math.min(3, (+(m.niveaux || [])[i] || 1) + 1) : p?.mode_test ? niveauTest : 1, cle = selection ? `${selection}:${niv}` : "";
    if ((el.dataset.cle || "") === cle) return;
    el.dataset.cle = cle; el.innerHTML = selection ? carteHTML(selection, "", niv, amel ? `<span class="bvb-montee">Niv ${niv - 1} → ${niv}</span>` : "", "div") : "";
  }
  // Carte sélectionnée : surlignée, bouton « Valider », et la bille de l'aperçu la porte.
  function majSelection() {
    document.querySelectorAll(".bvb-offre [data-choisir]").forEach((b) => b.classList.toggle("choisie", b.dataset.choisir === selection));
    const v = $("#bvb-valider"), c = selection && BVB.CARTES[selection];
    const p = jeu.partie, amel = !p?.mode_test && aDeja(moi(), survol || selection);
    majDetail(p, !p?.mode_test && aDeja(moi(), selection));
    if (v) {
      v.hidden = !c;
      if (c && aDeja(moi(), selection)) { const m = moi(), i = (m.cartes || []).indexOf(selection); v.innerHTML = `Améliorer ${symbole(selection)} ${esc(c.nom)} au niveau ${Math.min(3, (+(m.niveaux || [])[i] || 1) + 1)}`; }
      else if (c) v.innerHTML = `Valider ${symbole(selection)} ${esc(c.nom)}${p?.mode_test ? ` (niveau ${niveauTest})` : ""}`;
    }
    const tt = $("#bvb-apercu-titre"), vu = (survol || selection) && BVB.CARTES[survol || selection];
    const mi = moi(), mes = (mi.cartes || []).map((id) => BVB.CARTES[id]).filter(Boolean), niv = (i) => +(mi.niveaux || [])[i] || 1;
    if (tt) tt.textContent = [...mes.map((c, i) => `${c.emoji} ${c.nom}${niv(i) > 1 ? ` ${niv(i)}` : ""}${amel && c === vu ? ` → ${Math.min(3, niv(i) + 1)}` : ""}`),
      vu && !mes.includes(vu) ? `${vu.emoji} ${vu.nom} (aperçu)` : ""].filter(Boolean).join("  ·  ");
  }
  async function valider(id) {
    if (!id || envoiChoix) return;
    envoiChoix = true; BVB.son("choix");
    const p = jeu.partie, amel = ameliore(p);
    try { jeu.recevoir(await jeu.appel(amel ? "ameliorer" : "choisir", amel || !p?.mode_test ? { carte: id } : { carte: id, niveau: niveauTest })); if (etapeBonus(jeu.partie) && p?.statut === "choix") $("#bvb-draft-haut")?.scrollIntoView({ block: "center", behavior: "smooth" }); else if (p?.mode_test) window.scrollTo({ top: 0, behavior: "smooth" }); } catch (err) { $("#erreur-jeu").textContent = err.message; }
    envoiChoix = false;
  }
  async function reroll(place) {
    if (envoiChoix) return;
    envoiChoix = true; BVB.son("carte");
    const avant = (moi().offre || [])[place];
    try { const p = await jeu.appel("reroll", { place }); if (selection === avant) selection = null; survol = null; emplacementNeuf = { place, t: Date.now() }; $("#erreur-jeu").textContent = ""; jeu.recevoir(p); } catch (err) { $("#erreur-jeu").textContent = err.message; }
    envoiChoix = false;
  }
  document.addEventListener("mouseover", (e) => {
    const b = e.target.closest?.(".bvb-offre [data-choisir]"), id = b ? b.dataset.choisir : null;
    if (id !== survol) { survol = id; majSelection(); }
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("#bvb-valider")) return valider(selection);
    const o = e.target.closest("[data-outil]"); if (o) return outil(o.dataset.outil);
    const l = e.target.closest("[data-labo], [data-vitesse], [data-labo-niveau]"); if (l) return actionLabo(l);
    const nv = e.target.closest("[data-niveau]");
    if (nv) { niveauTest = +nv.dataset.niveau; BVB.son("choix"); if (jeu.partie?.statut === "draft") renduDraft(jeu.partie); if (jeu.partie?.statut === "choix") renduChoix(jeu.partie); return; }
    const rr = e.target.closest("[data-reroll]"); if (rr) return reroll(+rr.dataset.reroll);
    const b = e.target.closest("[data-choisir]"); if (!b) return;
    if (selection === b.dataset.choisir) return valider(selection);   // 2ᵉ clic sur la même carte = valider
    selection = b.dataset.choisir; BVB.son("choix"); majSelection();
  });
  // Bibliothèque des cartes (accueil et salon)
  function renduBiblio() {
    document.querySelectorAll("[data-bvb-biblio]").forEach((el) => {
      el.innerHTML = `<h2>Les cartes</h2><p class="bvb-biblio-aide">Avant chaque combat, chacun choisit 1 pouvoir, puis 2 passifs (1 carte parmi 3 à chaque fois). Le bouton 🎲 sous une carte la remplace : 3 fois par emplacement pour toute la partie, et +1 si tu perds une manche. Une carte que tu as déjà peut revenir : la prendre l'améliore. À chaque tour, tout le monde tombe sur le même rang : Argent (40 %), Or (40 %) ou Prismatique (20 %). Chaque carte peut monter jusqu'au niveau 3 : clique sur une carte pour la voir en combat et lire ses niveaux.</p>` +
        `<p class="bvb-biblio-aide">En mode Classique, on garde son pouvoir toute la partie, et on gagne une carte entre les manches : un nouveau passif aux manches 2 et 4, un niveau de plus sur une carte aux manches 3 et 5. Le vainqueur d'une manche améliore en plus un de ses passifs. En 1 contre 1, le premier à 3 manches gagne ; à plusieurs, on joue 5 manches aux points.</p>` +
        BVB.TYPES.map((ty, i) => {
          const ids = Object.keys(BVB.CARTES).filter((id) => BVB.CARTES[id].type === i && montrable(id)), grille = (l) => `<div class="bvb-biblio-grille">${l.map((id) => carteHTML(id, `data-apercu="${id}" title="Voir en combat"`)).join("")}</div>`;
          const rangs = [...new Set(ids.map((id) => BVB.CARTES[id].rang).filter((r) => r != null))].sort();
          return `<h3 style="color:${ty.couleur}">${ty.nom}s</h3>` + (rangs.length
            ? rangs.map((r) => `<h4 class="bvb-biblio-rang rang-${r}" style="--rg:${BVB.RANGS[r].couleur}">${BVB.RANGS[r].emoji} ${BVB.RANGS[r].nom}</h4>` + grille(ids.filter((id) => BVB.CARTES[id].rang === r))).join("")
            : grille(ids));
        }).join("");
    });
  }
  // Bibliothèque : clic sur une carte = petite fenêtre avec un vrai combat de démonstration en boucle.
  let demoCarte = null;
  function ouvrirApercu(id) {
    const c = BVB.CARTES[id]; if (!c) return;
    let m = $("#bvb-modale");
    if (!m) {
      m = document.createElement("div"); m.id = "bvb-modale"; m.className = "bvb-modale"; m.hidden = true;
      m.innerHTML = `<div class="bvb-modale-boite" role="dialog" aria-modal="true"><button type="button" class="bvb-modale-fermer" aria-label="Fermer">×</button>` +
        `<canvas id="bvb-modale-canvas" width="420" height="420"></canvas><div id="bvb-modale-carte"></div></div>`;
      document.body.appendChild(m);
      m.addEventListener("click", (e) => { if (e.target === m || e.target.closest(".bvb-modale-fermer")) fermerApercu(); });
    }
    const ty = BVB.TYPES[c.type];
    const rg = c.rang != null ? BVB.RANGS[c.rang] : null;
    $("#bvb-modale-carte").innerHTML = `<span class="bvb-modale-type" style="color:${ty.couleur}">${ty.nom}${rg ? ` · <span style="color:${rg.couleur}">${rg.nom}</span>` : ""}</span><h3>${c.emoji} ${esc(c.nom)}</h3><p>${esc(c.desc)}</p>` +
      (c.niv2 ? `<p class="bvb-modale-niv"><b>Niveau 2</b> ${esc(c.niv2)}</p>` : "") + (c.niv3 ? `<p class="bvb-modale-niv n3"><b>Niveau 3</b> ${esc(c.niv3)}</p>` : "") +
      (BVB.EN_COURS?.has(id) ? `<p class="bvb-modale-chantier">🚧 Carte en construction : elle n'a pas encore d'effet en combat.</p>` : "") +
      `<div class="bvb-niveaux bvb-modale-niveaux" role="group" aria-label="Niveau de la démo">Voir au niveau :${[1, 2, 3].map((v) => `<button type="button" data-demo-niveau="${v}" class="${v === 1 ? "actif" : ""}">${v}</button>`).join("")}</div>`;
    m.hidden = false;
    demoCarte = creerDemoCarte(id);
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-demo-niveau]"); if (!b || !demoCarte) return;
    document.querySelectorAll("[data-demo-niveau]").forEach((x) => x.classList.toggle("actif", x === b));
    demoCarte = creerDemoCarte(demoCarte.id, +b.dataset.demoNiveau);
  });
  function fermerApercu() { const m = $("#bvb-modale"); if (m) m.hidden = true; demoCarte = null; }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-apercu]"); if (b) ouvrirApercu(b.dataset.apercu); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && demoCarte) fermerApercu(); });
  renduBiblio();

  function consigne(p, t) {
    if (p.statut === "choix") {
      const reste = Math.max(0, Math.ceil((new Date(p.fin_phase).getTime() - t) / 1000));
      if (reste > 30 && !grandeDA()) return `Résultat de la manche ${Math.max(1, p.manche - 1)}`;
      return `${etapeBonus(p) ? "🏆 Bonus du vainqueur" : `Manche ${p.manche} · ${NOMS_ROLES[roleManche(p.manche)]}`} <span class="bvb-secondes${reste <= 5 ? " urgent" : ""}">${reste} s</span>`;
    }
    if (p.statut === "draft") {
      const reste = Math.max(0, Math.ceil((new Date(p.fin_phase).getTime() - t) / 1000));
      if (p.mode_test) return "🧪 Mode test · prends ton temps";
      return `Draft des cartes <span class="bvb-secondes${reste <= 5 ? " urgent" : ""}">${reste} s</span>`;
    }
    const m = moi();
    if (p.statut === "placement") {
      const reste = Math.max(0, Math.ceil((new Date(p.fin_phase).getTime() - t) / 1000));
      const attente = p.joueurs.filter((j) => j.id !== m.id && !j.depart && !j.place_fait).map((j) => esc(j.pseudo));
      const n = nbJoueurs(p);
      const nomZone = n === 4 ? ["en haut à gauche", "en haut à droite", "en bas à gauche", "en bas à droite"][m.place] : n === 3 ? ["à gauche", "au milieu", "à droite"][m.place] : ["à gauche", "à droite"][m.place];
      const txt = m.place == null ? "Les joueurs choisissent leur départ…"
        : m.depart || monDepart ? `✅ Prêt ! ${attente.length ? `En attente de ${attente.join(", ")}…` : ""}`
        : alerte ? `<b>${esc(alerte)}</b>`
        : `Appuie dans <b style="color:${COULEURS[m.place].fond}">ta zone ${COULEURS[m.place].nom.toLowerCase()} (${nomZone})</b>, garde appuyé et tire vers l'arrière pour viser, puis lâche.`;
      const rejouee = classique(p) && p.resultat?.rejouee ? `<b class="bvb-rejouee">🤝 Égalité : on rejoue la manche ${p.manche} avec les mêmes cartes !</b><br>` : "";
      return p.mode_test && reste > 30 ? `${rejouee}${txt}` : `${rejouee}${txt} <span class="bvb-secondes${reste <= 5 ? " urgent" : ""}">${reste} s</span>`;
    }
    if (p.statut === "combat") {
      const avant = new Date(p.debut).getTime() - t;
      if (simulable(p) && sim?.fini) {
        const v = sim.bs.filter(vivant), g = v.length === 1 ? joueurPlace(p, v[0].place) : null, c = BVB.CARTES[(g?.cartes || [])[0]];
        return g ? `🏆 <b style="color:${COULEURS[g.place].fond}">${c ? `${c.emoji} ${esc(c.nom)}` : esc(g.pseudo)}${g.test ? "" : " (toi)"}</b> gagne en ${Math.round(sim.n * PAS)} s, il lui reste ${Math.ceil(v[0].pv)} PV` : "🤝 Égalité : les dernières billes tombent en même temps";
      }
      if (enAttente(p)) return "Choisis les cartes des billes, puis lance le combat";
      return avant > 0 ? "Prêts…" : p.joueurs.some((j) => j.sac) ? "🎯 Entraînement : la cible ne fait aucun dégât et ne meurt jamais" : sim?.bs.crans ? `💀 Mort subite · dégâts +${Math.round(sim.bs.crans * SIM.SUBITE.pas * 100)} %` : "Combat !";
    }
    return "";
  }

  const rayonDe = (cartes = [], niveaux = []) => SIM.rayonDe(cartes, niveaux);
  // Couleur de chaque pouvoir (jauge de recharge)
  const COULEUR_POUVOIR = { pics: "#3ee08f", trou_noir: "#b07bff", parasite: "#c48bff", missile: "#ff5a5a", taureau: "#ff7a45", feu: "#ff8a2e", bombe: "#ffcf6a",
    puante: "#8fe05a", ballon: "#ff8ad8", onde: "#4fb3ff", eclair: "#6fd0ff", canon: "#ffb347", champ: "#c77dff", chaos: "#ffb347", epee: "#cfd9f2", batte: "#e3a560", prisonnier: "#c3cde2", toile: "#e8ecff", tourelle: "#9fb3c8",
    blast: "#ff2d6f", glace: "#9fdcff", miroir: "#dff6ff", portail: "#b26bff", joker: "#ffd23d", roulette: "#ffd23d", teleporteur: "#b26bff", oeil: "#ff3b3b", ange: "#ffd76a", chrono: "#dfe6ff", roi: "#ffd23d",
    samourai: "#ff4a5e", poseidon: "#3fa9ff" };
  const couleurPouvoir = (b) => COULEUR_POUVOIR[b.pouvoir] || "#ffffff";
  // Ombres courtes des accessoires posés sur la bille (couronne, chapeau, masque, casque, corde, harpon) : même dessin, rejoué en ombre par boule.js
  const optBille = { radius: RAYON, baseColor: "", hasPortrait: false, portrait: null };
  const harponTenu = (g, b, po) => po.main(g, b, po.b[b.place % 4]);
  function ombresAccessoires(s, b, temps, coul) {
    const M = BVB.marbre;
    if (b.pouvoir === "poseidon" && b.harpon && BVB.harponneur?.pret()) { if (s.po && !b.jetEau && (b.harpon.etat === "pret" || b.harpon.etat === "arme")) M.ombres(ctx, b.x, b.y, b.r, coul, harponTenu, b, s.po); M.ombres(ctx, b.x, b.y, b.r, coul, BVB.harponneur.couronne, b, temps); }
    else if (b.pouvoir === "roi" && BVB.roi?.pret()) M.ombres(ctx, b.x, b.y, b.r, coul, BVB.roi.couronne, b, temps, nv(b, "roi"));
    else if (b.pouvoir === "chrono" && BVB.chrono?.pret()) M.ombres(ctx, b.x, b.y, b.r, coul, BVB.chrono.chapeau, b, temps);
    else if (b.pouvoir === "samourai" && BVB.samourai?.pret()) M.ombres(ctx, b.x, b.y, b.r, coul, BVB.samourai.coiffe, b, temps, nv(b, "samourai"));
  }
  // PV à 1, 2 et 3 chiffres : ils remplissent presque la pastille. Leur taille ne dépend que de la bille (jamais de la map) et ils restent toujours dedans.
  const police = (x) => `900 ${x}px 'Bricolage Grotesque', system-ui, sans-serif`, POLICE_PV = [21.5, 21, 19].map(police), POLICE_PV_CORDE = [19, 19, 17].map(police), MILIEU_PV = 36.9;
  function ecrirePV(pv, couleur, b, gene) {   // dans le repère de la bille ; gene : petite plaque sous le chiffre quand un accessoire passe derrière
    const corde = b?.pouvoir === "samourai";   // la corde du Samouraï passe juste au-dessus des PV
    ctx.font = (corde ? POLICE_PV_CORDE : POLICE_PV)[Math.min(3, String(pv).length) - 1]; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    const m = ctx.measureText(String(pv)), milieu = corde ? 38.6 : MILIEU_PV;
    if (gene > 0) { const l = m.width + 9; ctx.save(); ctx.globalAlpha *= gene; ctx.fillStyle = BVB.marbre.tons(couleur).k(0.66); ctx.beginPath(); ctx.roundRect(-l / 2, milieu - 9.6, l, 19.2, 9.6); ctx.fill(); ctx.restore(); }
    BVB.marbre.texte(ctx, String(pv), 0, milieu + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, couleur, 0.7);
  }
  function dessinerBoule(x, y, j, place, pv, flash, mort, R = RAYON, ecr = null, o = {}) {
    const c = COULEURS[place], ech = (1 + mort * 0.5) * R / RAYON * (o.ech ?? 1), alpha = (1 - mort) * (o.alpha ?? 1);
    if (alpha <= 0) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(ech, ech);
    if (ecr?.tasse) { const f = ecr.tasse; ctx.scale(1 + 0.06 * f, 1 - 0.16 * f); }
    else if (ecr?.f > 0) { const f = Math.sin(ecr.f * Math.PI) * ecr.f; ctx.rotate(ecr.a); ctx.scale(1 - 0.2 * f, 1 + 0.14 * f); ctx.rotate(-ecr.a); }
    const im = photo(j);
    optBille.radius = RAYON; optBille.baseColor = o.bord || c.bille; optBille.hasPortrait = !!im; optBille.portrait = im;
    BVB.marbre.drawMarbleShading(ctx, optBille);   // volume, reflet, contre-jour et photo (boule.js)
    if (!im) { ctx.font = "900 34px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; BVB.marbre.texte(ctx, jeton(j), 0, 2, c.bille); }
    BVB.marbre.reflet(ctx, RAYON, optBille.baseColor, !!im);
    if (o.b) { ctx.save(); ctx.scale(1 / ech, 1 / ech); ctx.translate(-x, -y); ombresAccessoires(o.s, o.b, o.temps, c.bille); ctx.restore(); }
    let gene = 0;   // Blast : quand une griffe passe derrière les PV, une petite plaque de la couleur de la bille garde le chiffre lisible
    if (o.b?.pouvoir === "blast") {   // niveau 3 : un seul vaisseau, le même des deux côtés ; ses attaches occupent plus de place
      const trois = nv(o.b, "blast") === 3, tour = trois ? Math.PI : 2 * Math.PI, d = angleBlast(o.b, 0) - Math.PI / 2; dessinerEmetteur(o.b, place, 0, o.temps); gene = borne01(((trois ? 1.24 : nv(o.b, "blast") === 2 ? 1.18 : 1.1) - Math.abs(d - Math.round(d / tour) * tour)) / 0.18);
    }
    if (o.b?.pouvoir === "parasite") BVB.parasite?.ruche(ctx, o.s.nids[o.i], nv(o.b, "parasite"), o.b, o.s.bs, c.bille, progres(o.b) ?? 1, o.temps);
    if (o.b?.pouvoir === "ballon") BVB.ballon?.noeud(ctx, o.s.noeuds[o.i], nv(o.b, "ballon"), place, c.bille, flash, o.rouge || 0);   // la peinture de la bille se prolonge jusqu'au nœud
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, RAYON, 0, Math.PI * 2); ctx.clip();
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.45})`; ctx.fillRect(-RAYON, -RAYON, RAYON * 2, RAYON * 2); }
    if (o.rouge > 0) { ctx.fillStyle = `rgba(255,40,40,${o.rouge * 0.45})`; ctx.fillRect(-RAYON, -RAYON, RAYON * 2, RAYON * 2); }
    ctx.restore();
    if (pv != null) {   // PV en bas de la bille, sur sa partie sombre
      ecrirePV(pv, c.bille, o.b, gene);
    }
    ctx.restore();
  }
  function fleche(x, y, ang, couleur) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = couleur; ctx.fillStyle = couleur; ctx.lineWidth = 6; ctx.setLineDash([10, 9]);
    ctx.beginPath(); ctx.moveTo(RAYON + 6, 0); ctx.lineTo(RAYON + 110, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(RAYON + 128, 0); ctx.lineTo(RAYON + 104, -14); ctx.lineTo(RAYON + 104, 14); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  const fondCache = {};
  function fondArene(px) {   // décor de l'arène, dessiné une seule fois (un peu plus grand pour les secousses)
    const cle = px + ":" + TAILLE; if (fondCache[cle]) return fondCache[cle];
    const c = document.createElement("canvas"), k = px / TAILLE; c.width = c.height = Math.round((TAILLE + 24) * k);
    const g = c.getContext("2d"); g.scale(k, k); g.translate(12, 12);
    const d = g.createLinearGradient(0, 0, 0, TAILLE); d.addColorStop(0, "#1b2758"); d.addColorStop(1, "#10173a");
    g.fillStyle = d; g.fillRect(-12, -12, TAILLE + 24, TAILLE + 24);
    const l = g.createRadialGradient(MILIEU, MILIEU * 0.8, 40, MILIEU, MILIEU, TAILLE * 0.75); l.addColorStop(0, "rgba(90,120,255,.16)"); l.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = l; g.fillRect(0, 0, TAILLE, TAILLE);
    g.strokeStyle = "rgba(140,170,255,.07)"; g.lineWidth = 1;
    for (let x = 40; x < TAILLE; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, TAILLE); g.moveTo(0, x); g.lineTo(TAILLE, x); g.stroke(); }
    const v = g.createRadialGradient(MILIEU, MILIEU, TAILLE * 0.35, MILIEU, MILIEU, TAILLE * 0.75); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,10,.45)");
    g.fillStyle = v; g.fillRect(-12, -12, TAILLE + 24, TAILLE + 24);
    g.strokeStyle = "rgba(120,160,255,.35)"; g.lineWidth = 3; g.strokeRect(1.5, 1.5, TAILLE - 3, TAILLE - 3);
    g.strokeStyle = "rgba(120,160,255,.12)"; g.lineWidth = 10; g.strokeRect(5, 5, TAILLE - 10, TAILLE - 10);
    fondCache[cle] = c;
    return c;
  }
  // Une bille de la partie : options de dessin (apparition du Téléporteur, translucide après une esquive, clignote avant l'Explosion finale…)
  function optionsBoule(s, b, i, temps) {
    const o = { s, b, i, temps };
    if (s.apparait[i] < 1) o.ech = 0.35 + 0.65 * ease(s.apparait[i]);
    if (b.pouvoir === "teleporteur" && b.telePrepa > b.t) o.ech = (o.ech ?? 1) * (1 - 0.25 * borne01(1 - (b.telePrepa - b.t) / S(0.5)));
    if (s.esquive[i] > 0) o.alpha = 1 - 0.55 * s.esquive[i];
    if (a(b, "explosion") && b.pv < b.pvmax * 0.3) o.rouge = 0.5 + 0.5 * Math.sin(temps * 14);
    return o;
  }
  // Écrase la bille juste avant l'Onde de choc (elle se tasse).
  function ecrasement(s, b, i) { if (b.pouvoir === "onde" && vivant(b)) { const pr = progres(b) ?? 0; if (pr > 0.88) return { tasse: (pr - 0.88) / 0.12 }; } return s.ecrase[i]; }
  function dessiner(p, t, sDemo = null) {   // le Samouraï décale l'affichage des billes (recul, fente, gel) ; les positions exactes sont remises juste après
    const sam = (sDemo || (p.statut === "combat" ? sim : null))?.sam, bs = (sDemo || sim)?.bs;
    sam?.poser(bs); try { dessinerImage(p, t, sDemo); } finally { sam?.rendre(bs); }
  }
  function dessinerImage(p, t, sDemo) {
    cadrer(p);
    const dpr = window.devicePixelRatio || 1, cote = canvas.clientWidth || TAILLE;
    if (canvas.width !== Math.round(cote * dpr) || canvas.height !== canvas.width) canvas.width = canvas.height = Math.round(cote * dpr);
    const C = cadreVue(), k = canvas.width / (TAILLE + 2 * C);
    ctx.setTransform(k, 0, 0, k, C * k, C * k); BVB.marbre.ecran = k;
    const s = sDemo || (p.statut === "combat" ? sim : null);
    if (sDemo?.zoom) {   // aperçu zoomé : caméra zoomée qui suit ta bille (sans sortir de l'arène)
      const z = 1.55, b = s.bs[s.p.joueurs[0].place], demi = TAILLE / 2 / z;
      const cx = borne(b.x, demi, TAILLE - demi), cy = borne(b.y, demi, TAILLE - demi);
      s.cam ||= { x: cx, y: cy }; s.cam.x += (cx - s.cam.x) * 0.1; s.cam.y += (cy - s.cam.y) * 0.1;
      ctx.translate(MILIEU, MILIEU); ctx.scale(z, z); ctx.translate(-s.cam.x, -s.cam.y);
    }
    if (s?.vfx) ctx.translate(s.vfx.shakeX, s.vfx.shakeY);
    if (s?.sam) ctx.translate(s.sam.sx, s.sam.sy);
    if (s?.secousse > 0.3) { const sc = Math.min(12, s.secousse); ctx.translate((Math.random() - 0.5) * sc, (Math.random() - 0.5) * sc); }
    if (arene) { arene.fond(ctx, canvas, nbJoueurs(p)); if (s) arene.dessinerImpacts(ctx, s.murs); }
    else ctx.drawImage(fondArene(canvas.width), -12, -12, TAILLE + 24, TAILLE + 24);

    const m = moi();
    if (p.statut === "placement") {
      // Les zones de départ, séparées.
      const n = nbJoueurs(p);
      places(p).forEach((place) => {
        const z = zone(place, n), cx = (z.x0 + z.x1) / 2, cy = (z.y0 + z.y1) / 2;
        ctx.fillStyle = COULEURS[place].zone; ctx.fillRect(z.x0 + 3, z.y0 + 3, z.x1 - z.x0 - 6, z.y1 - z.y0 - 6);
        if (m.place === place && !m.depart && !monDepart) {
          ctx.strokeStyle = COULEURS[place].fond; ctx.lineWidth = 4; ctx.setLineDash([14, 10]);
          ctx.strokeRect(z.x0 + 10, z.y0 + 10, z.x1 - z.x0 - 20, z.y1 - z.y0 - 20); ctx.setLineDash([]);
        }
        ctx.fillStyle = teinte("texteSol", "rgba(255,255,255,.65)"); ctx.font = "800 17px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center";
        ctx.fillText(`${joueurPlace(p, place).pseudo || "?"}`, cx, z.y0 + 54);
        const j = joueurPlace(p, place);
        if (place !== m.place && (j.depart || j.place_fait)) { ctx.fillStyle = teinte("texteSolFort", "#fff"); ctx.font = "800 22px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.fillText("✅ Prêt", cx, cy); }
      });
      ctx.strokeStyle = teinte("separation", "rgba(255,255,255,.5)"); ctx.lineWidth = 4; ctx.setLineDash([16, 12]); ctx.beginPath();
      if (n === 4) { ctx.moveTo(MILIEU, 10); ctx.lineTo(MILIEU, TAILLE - 10); ctx.moveTo(10, MILIEU); ctx.lineTo(TAILLE - 10, MILIEU); }
      else for (let i = 1; i < n; i++) { const x = TAILLE * i / n; ctx.moveTo(x, 10); ctx.lineTo(x, TAILLE - 10); }
      ctx.stroke(); ctx.setLineDash([]);
      // Ma boule : pendant la visée, ou une fois choisie. Celle de l'adversaire reste secrète jusqu'au combat.
      const d = visee ? { x: visee.x, y: visee.y, a: Math.atan2(visee.y - visee.ty, visee.x - visee.tx), tire: Math.hypot(visee.x - visee.tx, visee.y - visee.ty) }
        : (m.depart || monDepart) ? { ...(m.depart || monDepart), x: (m.depart || monDepart).x * ECH, y: (m.depart || monDepart).y * ECH, tire: 99 } : null;
      if (d && m.place != null) {
        if (visee) { ctx.strokeStyle = teinte("visee", "rgba(255,255,255,.35)"); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(visee.x, visee.y); ctx.lineTo(visee.tx, visee.ty); ctx.stroke(); }
        if (d.tire >= 24) fleche(+d.x, +d.y, +d.a, COULEURS[m.place].fond);
        dessinerBoule(+d.x, +d.y, m, m.place, null, 0, 0, SIM.rayonDepart(m));
      }
    } else if (s) {
      const n = s.bs.n || 0, temps = (t % 600000) / 1000, pos = posDe(s);   // petit nombre : les angles énormes cassent le dessin des arcs
      const chrono = s.bs.find((b) => b.pouvoir === "chrono" && vivant(b) && b.chronoFin > b.t);
      dessinerSubite(s);
      dessinerZones(s, n, temps);
      s.fx.dessinerFumee(ctx); s.vfx?.drawUnder(ctx);   // fumée et boule de feu sous les billes : la photo et les PV restent lisibles
      for (const q of s.bs.pics || []) dessinerPic(q, n, temps);
      for (const b of s.bs) if (vivant(b) && b.pouvoir === "trou_noir") dessinerTrou(s, b, temps);
      s.bs.forEach((b, i) => !s.sam?.fige(i) && dessinerTrace(s.traces[i], b, COULEURS[i].fond, b.boostFin > b.t && !cachee("rebond")));
      dessinerSol(s, n, temps, p);
      const duel = s.bs.some((b) => vivant(b) && b.combo); s.sombre = (s.sombre || 0) + ((duel ? 1 : 0) - (s.sombre || 0)) * 0.2;   // enchaînement du Samouraï : l'arène s'assombrit, les billes restent éclairées
      if (s.sombre > 0.02) { ctx.fillStyle = `rgba(4,6,22,${0.2 * s.sombre})`; ctx.fillRect(0, 0, TAILLE, TAILLE); }
      s.sam?.dessous(ctx, s.bs); s.po?.dessous(ctx, s.bs);
      const avant = new Date(p.debut).getTime() - t;
      for (const f of s.fantomes) if (f.rembobine) dessinerFantome(s, p, f);   // retour en arrière : les silhouettes passent sous les billes
      for (const b of s.bs) if (vivant(b) && b.blastFin > b.t) dessinerRayonsBlast(b, temps);
      if (BVB.prisonnier) for (const b of s.bs) if (b.cellules?.length && vivant(b)) BVB.prisonnier.cellules(ctx, b, COULEURS[b.place].fond);
      if (BVB.prisonnier) for (const b of s.bs) if (b.enchaine?.cle && vivant(b)) BVB.prisonnier.cle(ctx, b, COULEURS[b.place].fond, temps);
      if (BVB.prisonnier) for (const b of s.bs) if (b.pouvoir === "prisonnier" && vivant(b)) BVB.prisonnier.dessiner(ctx, b, COULEURS[b.place].fond, temps);
      if (BVB.batte) for (const b of s.bs) if (b.pouvoir === "batte" && vivant(b)) BVB.batte.dessiner(ctx, b, nv(b, "batte"), COULEURS[b.place].fond, temps, SIM.tailleEpee(b));
      if (BVB.epee) for (const b of s.bs) if (b.pouvoir === "epee" && vivant(b)) BVB.epee.dessiner(ctx, b, nv(b, "epee"), COULEURS[b.place].fond, temps, SIM.tailleEpee(b));
      if (BVB.chaos) s.bs.forEach((b, i) => { if (b.pendules && vivant(b)) BVB.chaos.dessiner(ctx, b, s.masses[i], temps, SIM.T(b)); });   // sous toutes les billes : jamais devant une photo
      s.bs.forEach((b, i) => {
        if (chrono && b === chrono) return;   // dessiné en couleurs par-dessus le gris
        if (!b.passe || !vivant(b)) return dessinerBilleComplete(s, p, b, i, n, temps, avant);
        const j2 = SIM.jumelle(b);   // dans un portail : une moitié de chaque côté, coupée net à la porte
        if (j2) { ctx.save(); couperPorte(b.passe.entre ? b.passe.B : b.passe.A); dessinerBoule(j2[0], j2[1], joueurPlace(p, i), i, Math.ceil(b.pv), s.flash[i], 0, b.r, null, {}); ctx.restore(); }
        ctx.save(); couperPorte(b.passe.entre ? b.passe.A : b.passe.B);
        dessinerBilleComplete(s, p, b, i, n, temps, avant); ctx.restore();
      });
      eblouirPortes(s);
      BVB.feu?.billes(ctx, s, s.bs);
      for (const b of s.bs) if (vivant(b) && b !== chrono) dessinerDessus(s, b, n, temps);
      dessinerImpactsBlast(s, temps);
      for (const f of s.fantomes) if (!f.rembobine) dessinerFantome(s, p, f);
      s.sam?.dessus(ctx, s.bs);   // lames, croissants, coupures, éclats
      for (const k in s.compteurs) dessinerCompteur(s, s.compteurs[k], +k);
      s.vfx?.drawOver(ctx); s.fx.dessiner(ctx, pos);
      arene?.dessus(ctx, canvas);   // calque de mur d'une map en image, s'il y en a un
      if (chrono) {   // le Chronomancien ralentit l'arène : tout passe en noir et blanc, sauf lui
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "saturation"; ctx.fillStyle = "hsl(0,0%,50%)"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = "rgba(30,34,50,.18)"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
        dessinerBilleComplete(s, p, chrono, chrono.place, n, temps, avant);
        dessinerDessus(s, chrono, n, temps);
      }
      s.fx.dessinerTextes(ctx);
      if (s.flashEcran > 0) { ctx.fillStyle = `rgba(255,255,255,${s.flashEcran * 0.45})`; ctx.fillRect(0, 0, TAILLE, TAILLE); }
      if (avant > -700 && !enAttente(p)) {
        const go = avant <= 0, frac = go ? -avant / 700 : (avant % 1000) / 1000;
        if (!go) { ctx.fillStyle = "rgba(10,14,34,.35)"; ctx.fillRect(0, 0, TAILLE, TAILLE); }
        const ech = go ? 1 + frac * 0.6 : 1 + 0.9 * Math.pow(frac, 8), txt = go ? "GO !" : String(Math.ceil(avant / 1000));
        ctx.save(); ctx.globalAlpha = go ? 1 - frac : 1; ctx.translate(MILIEU, MILIEU); ctx.scale(ech, ech);
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.font = "900 120px 'Bricolage Grotesque', system-ui, sans-serif";
        ctx.lineWidth = 14; ctx.strokeStyle = "rgba(10,10,30,.8)"; ctx.strokeText(txt, 0, 0);
        ctx.fillStyle = go ? "#ffd23d" : "#fff"; ctx.fillText(txt, 0, 0); ctx.restore();
      }
    }
  }
  // Trou noir : la bille s'effondre, disparaît le temps de l'aspiration, puis ressort d'un coup de l'explosion. Renvoie vrai si la bille n'est pas à dessiner.
  function billeAvalee(s, b, j, i, x, y, temps) {
    if (!BVB.coeur || b.pouvoir !== "trou_noir" || !(b.attireFin > b.t)) return false; const E = etatCoeur(s, i);
    if (E.age < BVB.coeur.CHUTE) {
      if (!E.cliche) {   // une seule photo de la bille, sans ses PV
        const c = (s.cliches ||= [])[i] ||= document.createElement("canvas"), N = 240, avant = ctx; c.width = c.height = N; ctx = c.getContext("2d");
        try { ctx.setTransform(N / 2.5 / RAYON, 0, 0, N / 2.5 / RAYON, N / 2, N / 2); dessinerBoule(0, 0, j, i, null, 0, 0, RAYON); } finally { ctx = avant; } E.cliche = c;
      }
      BVB.coeur.effondrer(ctx, E, x, y, b.r, E.cliche, COULEURS[i].fond);
    }
    return true;
  }
  const renaissance = (s, b, i, temps) => { const u = b.pouvoir === "trou_noir" && s.coeurs?.[i] ? (temps - s.coeurs[i].fin) / 0.32 : 2; return u < 0 || u >= 1.5 ? 1 : Math.max(0.05, 1 - Math.exp(-4 * u) * Math.cos(u * 5)); };
  function dessinerBilleComplete(s, p, b, i, n, temps, avant) {
    const et = vivant(b) ? s.sam?.ecraser(b.place) : null;   // le Samouraï s'étire avec son coup (bille et costume ensemble)
    if (et) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(et.a); ctx.scale(et.x, et.y); ctx.rotate(-et.a); ctx.translate(-b.x, -b.y); }
    if (vivant(b)) derriere(s, b, i, n, temps);
    if (vivant(b) && a(b, "echo")) {   // Écho : une silhouette fantôme qui suit la bille
      const tr = s.traces[i], q = tr[Math.max(0, tr.length - 8)];
      if (q) dessinerBoule(q[0], q[1], joueurPlace(p, i), i, null, 0, 0, b.r, null, { alpha: 0.22 });
    }
    const st = vivant(b) ? s.ange?.[i] : null, tr = b.pouvoir === "trou_noir" && vivant(b) && b.charge > 0.94 ? (b.charge - 0.94) * 40 : 0;   // le Trou noir tremble juste avant de s'effondrer
    const tx = st ? st.ox * b.r : tr * Math.sin(temps * 97), ty = st ? st.oy * b.r : tr * Math.cos(temps * 113);
    if (!vivant(b) || !billeAvalee(s, b, joueurPlace(p, i), i, b.x, b.y, temps)) dessinerBoule(b.x + tx, b.y + ty, joueurPlace(p, i), i, vivant(b) ? Math.ceil(b.pv) : 0, s.flash[i], s.mort[i], b.r * (vivant(b) ? renaissance(s, b, i, temps) : 1), ecrasement(s, b, i), optionsBoule(s, b, i, temps));
    if (vivant(b)) devant(s, b, i, n, temps);
    if (et) ctx.restore();
    if (b.pouvoir === "prisonnier" && vivant(b)) {
      BVB.prisonnier?.plaques(ctx, b);
      let g = 0; for (let k = 0; k < V(b, "prisonnier", "nombre"); k++) { const d = SIM.chaine(b, k).a[0] - Math.PI / 2; g = Math.max(g, borne01((0.95 - Math.abs(d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI)) / 0.18)); }
      if (g > 0) { ctx.save(); ctx.translate(b.x + tx, b.y + ty); ctx.scale(b.r / RAYON, b.r / RAYON); ecrirePV(Math.ceil(b.pv), COULEURS[i].bille, b, g); ctx.restore(); }   // une attache passe en bas : les PV restent par-dessus
    }
    if (b.enchaine && vivant(b)) BVB.prisonnier?.enchaine(ctx, b.x, b.y, b.r, b.enchaine.par, (b.t - b.enchaine.debut) / S(1));
    if (avant > 0) fleche(b.x, b.y, Math.atan2(b.vy, b.vx), COULEURS[i].fond);
  }
  function dessinerFantome(s, p, f) {
    const k = f.vie / f.max;
    if (f.rembobine) {   // on rembobine : la silhouette refait son trajet à l'envers
      const tr = f.rembobine; if (tr.length < 2) return;
      const idx = Math.floor((1 - k) * (tr.length - 1)), j = tr.length - 1 - idx;
      for (let g = 0; g < 5; g++) { const q = tr[Math.max(0, j - g * 3)]; if (q) dessinerBoule(q[0], q[1], joueurPlace(p, f.place), f.place, null, 0, 0, f.r, null, { alpha: 0.4 * (0.4 + 0.6 * k) * (1 - g / 5), bord: "#dfe6ff" }); }
      return;
    }
    dessinerBoule(f.x, f.y, joueurPlace(p, f.place), f.place, null, 0, 0, f.r, null, { alpha: k * 0.8, ech: f.rapetisse ? 0.3 + 0.7 * k : 1, bord: VIOLET });
  }

  // --- Zones au sol : Œil infernal, Chronomancien, aura de glace, champ, nuages de la Balle puante, départ du Téléporteur
  // Mort subite : le bord de l'arène bat en rouge comme un cœur, de plus en plus vite (dégradé peint une seule fois)
  let bordRouge = null;
  function dessinerSubite(s) {
    const c = s.bs.crans; if (!c) return;
    if (!bordRouge) { bordRouge = document.createElement("canvas"); bordRouge.width = bordRouge.height = 320; const g = bordRouge.getContext("2d"); for (let k = 0; k < 4; k++) { g.setTransform(1, 0, 0, 1, 160, 160); g.rotate(k * Math.PI / 2); g.translate(-160, -160); const d = g.createLinearGradient(0, 0, 0, 74); d.addColorStop(0, "rgba(255,34,34,.95)"); d.addColorStop(.25, "rgba(255,30,30,.42)"); d.addColorStop(1, "rgba(255,20,20,0)"); g.fillStyle = d; g.beginPath(); g.moveTo(0, 0); g.lineTo(320, 0); g.lineTo(246, 74); g.lineTo(74, 74); g.closePath(); g.fill(); } }
    const duree = Math.max(0.42, 1.05 - 0.09 * c), t = s.bs.n * PAS / duree, u = t - Math.floor(t), coup = Math.max(Math.exp(-u * duree * 7), u * duree > 0.16 ? 0.7 * Math.exp(-(u * duree - 0.16) * 7) : 0);
    if (Math.floor(t) !== s.battement) { s.battement = Math.floor(t); if (!s.muet) BVB.son("battement", Math.min(1, 0.55 + c * 0.08), 250); }
    ctx.save(); ctx.globalAlpha = Math.min(1, (0.34 + 0.05 * c) + 0.55 * coup); ctx.drawImage(bordRouge, 0, 0, TAILLE, TAILLE); ctx.restore();
  }
  function dessinerZones(s, n, temps) {
    const bs = s.bs;
    if (BVB.chrono) for (const q of bs.cadrans || []) dessinerCadran(q, bs[q.place]);
    if (BVB.chrono) for (const b of bs) if (b.pouvoir === "chrono" && vivant(b) && V(b, "chrono", "aura") > 0) BVB.chrono.aura(ctx, b, V(b, "chrono", "aura") * SIM.T(b), temps, nv(b, "chrono"));
    for (const b of bs) {
      if (!vivant(b)) continue;
      if (b.pouvoir === "oeil") {
        const R = b.r * V(b, "oeil", "zone") * SIM.T(b);
        ctx.save(); ctx.fillStyle = "rgba(255,40,40,.05)"; ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 6.283); ctx.fill();
        ctx.strokeStyle = "rgba(255,70,70,.22)"; ctx.lineWidth = 2; ctx.setLineDash([4, 10]); ctx.lineDashOffset = -temps * 12; ctx.stroke(); ctx.restore();
      }
      if (b.pouvoir === "teleporteur") for (const d of b.departs || []) {   // cercle qui se remplit au sol avant la 2ᵉ explosion
        const R = REGLES.teleporteur.rayon * SIM.T(b), f = borne01((b.t - d.debut) / (d.quand - d.debut));
        ctx.save(); ctx.strokeStyle = "rgba(178,107,255,.75)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(d.x, d.y, R, 0, 6.283); ctx.stroke();
        ctx.fillStyle = "rgba(178,107,255,.28)"; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.arc(d.x, d.y, R, -Math.PI / 2, -Math.PI / 2 + f * 6.283); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }
    if (bs.nuages?.length) BVB.puante?.nuages(ctx, bs.nuages, temps);   // Balle puante : la fumée (puante.js)
  }
  const dessinerCadran = (q, b) => BVB.chrono?.cadran(ctx, q, b, S(V(b, "chrono", "tour")), S(REGLES.chrono.remonte), S(REGLES.chrono.disparait));
  const remonteTemps = (bs, b) => { if (b.minuit) return !b.minuit.sonne; for (const q of bs.cadrans || []) if (q.place === b.place && q.etat === "remonte") return true; return false; };
  // --- Objets posés dans l'arène, projectiles, rayons
  function dessinerSol(s, n, temps, p) {
    const bs = s.bs;
    if (BVB.feu) BVB.feu.sol(ctx, s, bs, bs.feux, COULEURS, temps);   // Dragon de feu : souffle, murs en flammes, braises
    if (BVB.dragon) { if (bs.glaces?.length) BVB.dragon.mursGlace(ctx, bs.glaces, COULEURS, n, temps); for (const b of bs) if (b.pouvoir === "glace" && b.souffle && vivant(b)) BVB.dragon.souffle(ctx, b, temps); }   // Dragon de glace
    dessinerPortes(s, bs, n, temps);
    for (const b of bs) if (vivant(b) && b.pouvoir === "toile") {   // fils de toile : du mur jusqu'à la bille
      const fl = s.filFlash?.[b.place] || 0, ep = SIM.T(b);
      ctx.save(); ctx.lineCap = "round";
      for (const f of bs.fils || []) if (f.place === b.place) {
        const sg = SIM.segmentFil(bs, f); if (!sg) continue;
        const neuf = Math.min(1, (n - f.n) * PAS / 0.15), x2 = sg[0] + (sg[2] - sg[0]) * neuf, y2 = sg[1] + (sg[3] - sg[1]) * neuf;
        ctx.strokeStyle = `rgba(235,240,255,${0.18 + 0.35 * fl})`; ctx.lineWidth = 5 * ep; ctx.beginPath(); ctx.moveTo(sg[0], sg[1]); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = `rgba(250,252,255,${0.7 + 0.3 * fl})`; ctx.lineWidth = 1.6 * ep; ctx.beginPath(); ctx.moveTo(sg[0], sg[1]); ctx.lineTo(x2, y2); ctx.stroke();
        if (!f.pont) { ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.arc(f.x, f.y, 3.5, 0, 6.283); ctx.fill(); }
      }
      ctx.restore();
    }
    for (const q of bs.bombes || []) dessinerBombePosee(q, n, temps);
    const spritesT = BVB.tourelle?.pret();   // les balles passent sous les tourelles : elles sortent du tube
    if (spritesT) for (const q of bs.projs || []) if (q.k === "balle") BVB.tourelle.balle(ctx, q.x, q.y, Math.atan2(q.vy, q.vx), q.place, q.r / 6);
    for (const q of bs.tourelles || []) dessinerTourelle(q.x, q.y, s.tAng?.[q.id] ?? 0, s.tRecul?.[q.id] || 0, q.place, Math.min(1, (n - q.n) * PAS / 0.3), SIM.T(bs[q.place]));
    for (const q of bs.projs || []) if (q.k === "reflet") dessinerReflet(q, joueurPlace(p, q.place)); else if (q.k === "carte") BVB.joker.lancee(ctx, q, temps, (COULEURS[q.place] || COULEURS[0]).fond); else if (!(spritesT && q.k === "balle")) dessinerProjectile(q, temps);
    for (const b of bs) if (vivant(b) && b.pouvoir === "samourai") dessinerColere(s, b, temps);
    for (const g of s.gluFils) {   // Glu : filets de colle verte entre les deux billes
      const u = bs[g.a], w = bs[g.b]; if (!u || !w) continue;
      const k = g.vie / g.max;
      ctx.save(); ctx.strokeStyle = `rgba(140,230,90,${0.75 * k})`; ctx.lineCap = "round";
      for (let j = -1; j <= 1; j++) { ctx.lineWidth = 3 - Math.abs(j); ctx.beginPath(); ctx.moveTo(u.x + j * 6, u.y - j * 4); ctx.quadraticCurveTo((u.x + w.x) / 2 + j * 10, (u.y + w.y) / 2 + 14 * (1 - k), w.x - j * 6, w.y + j * 4); ctx.stroke(); }
      ctx.restore();
    }
  }
  function dessinerProjectile(q, temps) {
    const c = COULEURS[q.place] || COULEURS[0], e = q.r / (q.k === "missile" ? 7 : q.k === "boulet" ? 8 : 6);
    if (BVB.roi?.projectile(ctx, q)) return;
    if (q.k === "missile" && BVB.missile?.pret()) BVB.missile.trainee(ctx, q);
    if (q.k === "missile") return dessinerMissile(q.x, q.y, Math.atan2(q.vy, q.vx), q.place, temps, e);
    if (q.k === "boulet") return dessinerBombe(q, temps);
    ctx.save();
    if (q.k === "flamme") { ctx.globalCompositeOperation = "lighter"; const t2 = q.r * 3; ctx.drawImage(BVB.halo("#ff8a2e"), q.x - t2, q.y - t2, t2 * 2, t2 * 2); ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * 0.55, 0, 6.283); ctx.fill(); }
    else if (q.k === "fleche") {
      ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(q.vy, q.vx)); ctx.scale(e, e);
      ctx.strokeStyle = "#8a5a2a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(8, 0); ctx.stroke();
      ctx.fillStyle = "#ffd23d"; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(6, -4); ctx.lineTo(6, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.fond; ctx.fillRect(-13, -3, 5, 6);
    } else { ctx.globalCompositeOperation = "lighter"; const t2 = 14 * e; ctx.drawImage(BVB.halo(c.fond), q.x - t2, q.y - t2, t2 * 2, t2 * 2); ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(q.x, q.y, 3.5 * e, 0, 6.283); ctx.fill(); }
    ctx.restore();
  }
  const RAYON_OR = { couches: [[62, "rgba(255,190,40,.16)"], [36, "rgba(255,205,70,.45)"], [18, "rgba(255,230,140,.9)"], [7, "#ffffff"]], bout: "#ffd76a", taille: 70 };
  const RAYON_RENVOI = { couches: [[34, "rgba(150,230,255,.18)"], [18, "rgba(150,230,255,.5)"], [8, "rgba(220,245,255,.9)"], [3.5, "#ffffff"]], bout: "#bfeaff", taille: 40 };
  function dessinerRayon(ox, oy, ex, ey, k, st = RAYON_OR) {
    const fl = 0.85 + Math.random() * 0.3;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    for (const [w, c] of st.couches) { ctx.strokeStyle = c; ctx.lineWidth = w * k * fl; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey); ctx.stroke(); }
    ctx.globalAlpha = Math.min(1, k); ctx.drawImage(BVB.halo(st.bout), ex - st.taille, ey - st.taille, st.taille * 2, st.taille * 2); ctx.drawImage(BVB.halo("#ffffff"), ox - st.taille / 2, oy - st.taille / 2, st.taille, st.taille);
    ctx.restore();
  }
  // Lasers de l'Ange : rendu en couches de rayon-ange.js (charge, tir, impacts). Ci-dessous, l'ancien dessin, gardé en secours.
  function dessinerRayonAnge(s, b, temps, bout) {
    if (BVB.rayonAnge) return BVB.rayonAnge.dessiner(ctx, b, s?.ange?.[b.place], temps, bout, TAILLE, bout ? null : s?.bs);
    for (const f of b.faisceaux || []) {
      const dx = Math.cos(f.visee), dy = Math.sin(f.visee);
      if (b.t < f.chargeFin) {
        const fr = 1 - (f.chargeFin - b.t) / S(REGLES.ange.charge), rr = 7 + fr * 24, px = b.x + dx * (b.r + 26), py = b.y + dy * (b.r + 26);
        ctx.save(); ctx.setLineDash([5, 9]); ctx.lineDashOffset = -temps * 60; ctx.strokeStyle = `rgba(255,215,106,${0.15 + 0.35 * fr})`; ctx.lineWidth = 2;
        const [vx, vy] = bout || boutRayon(px, py, dx, dy); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(vx, vy); ctx.stroke(); ctx.setLineDash([]);
        ctx.globalCompositeOperation = "lighter"; ctx.drawImage(BVB.halo("#ffd76a"), px - rr * 3, py - rr * 3, rr * 6, rr * 6); ctx.drawImage(BVB.halo("#ffffff"), px - rr * 1.4, py - rr * 1.4, rr * 2.8, rr * 2.8);
        ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.arc(px, py, rr * (0.55 + 0.08 * Math.sin(temps * 30)), 0, 6.283); ctx.fill();
        ctx.restore();
      } else {
        const reste = (f.fin - b.t) * PAS, ecoule = V(b, "ange", "tir") - reste, k = Math.min(1, ecoule / 0.08, reste / 0.2) * SIM.T(b);
        if (bout) dessinerRayon(b.x + dx * (b.r + 10), b.y + dy * (b.r + 10), bout[0], bout[1], k, RAYON_OR);
        else for (const sg of f.segs || []) dessinerRayon(sg.x1, sg.y1, sg.x2, sg.y2, k, sg.proprio !== b.place ? RAYON_RENVOI : RAYON_OR);
      }
    }
  }
  // Bout d'un rayon : là où il touche le bord de l'arène.
  function boutRayon(ox, oy, dx, dy) {
    const tx = dx > 0 ? (TAILLE - ox) / dx : dx < 0 ? -ox / dx : Infinity, ty = dy > 0 ? (TAILLE - oy) / dy : dy < 0 ? -oy / dy : Infinity, l = Math.max(0, Math.min(tx, ty));
    return [ox + dx * l, oy + dy * l];
  }
  function dessinerTourelle(x, y, ang, recul, place, apparition = 1, taille = 1) {
    if (BVB.tourelle?.pret()) return BVB.tourelle.dessiner(ctx, x, y, ang, recul, place, ease(apparition) * taille);   // sprites ; sinon, dessin de secours
    const c = COULEURS[place], e = ease(apparition), rc = recul > 0 ? Math.sin(recul * Math.PI) * 6 : 0;
    ctx.save(); ctx.translate(x, y); ctx.scale(e * 1.2 * taille, e * 1.2 * taille);
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(2, 5, 22, 20, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "#07080f"; ctx.lineWidth = 2;
    const g = ctx.createLinearGradient(0, -20, 0, 20); g.addColorStop(0, "#8a90ad"); g.addColorStop(0.5, "#3a3f58"); g.addColorStop(1, "#1a1c2c");
    ctx.fillStyle = g; ctx.beginPath(); for (let k = 0; k < 8; k++) { const an = k * Math.PI / 4 + Math.PI / 8; ctx[k ? "lineTo" : "moveTo"](Math.cos(an) * 20, Math.sin(an) * 20); } ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = c.fond; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.283); ctx.stroke();
    ctx.fillStyle = "#c9cde4"; for (let k = 0; k < 4; k++) { const an = k * Math.PI / 2 + Math.PI / 4; ctx.beginPath(); ctx.arc(Math.cos(an) * 17, Math.sin(an) * 17, 1.6, 0, 6.283); ctx.fill(); }
    ctx.rotate(ang);
    ctx.fillStyle = metalFut(-5, 5); ctx.strokeStyle = "#07080f"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(4 - rc, -4.5, 22, 9, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c.fond; ctx.beginPath(); ctx.roundRect(22 - rc, -6, 6, 12, 2); ctx.fill(); ctx.stroke();
    const h = ctx.createRadialGradient(-3, -3, 1, 0, 0, 11); h.addColorStop(0, "#e6e9ff"); h.addColorStop(0.4, c.fond); h.addColorStop(1, c.bord);
    ctx.fillStyle = h; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(performance.now() / 150); ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  const metalFut = (y0, y1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, "#c4c9e0"); g.addColorStop(0.4, "#4a4f6c"); g.addColorStop(1, "#14162a"); return g; };
  function dessinerMissile(x, y, ang, place, temps, e = 1) {
    if (BVB.missile?.pret()) return BVB.missile.voler(ctx, x, y, ang, place, temps, e);   // sprites ; sinon, dessin de secours
    const c = COULEURS[place];
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(e, e);
    ctx.globalCompositeOperation = "lighter"; const fl = 8 + Math.random() * 6; ctx.drawImage(BVB.halo("#ffb347"), -14 - fl, -fl / 2 - 4, fl * 2, fl + 8); ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = c.fond; ctx.strokeStyle = "#07080f"; ctx.lineWidth = 1.2;
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-14, sg * 8); ctx.lineTo(-5, sg * 3); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    const g = ctx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, "#c9cde0"); g.addColorStop(1, "#6d728c");
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-11, -3.8, 18, 7.6, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ff3b4e"; ctx.beginPath(); ctx.moveTo(7, -3.8); ctx.quadraticCurveTo(15, 0, 7, 3.8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function dessinerBombePosee(q, n, temps) {
    const pr = borne01(1 - q.reste / q.meche), c = COULEURS[q.place], apparition = ease(Math.min(1, (n - q.n) * PAS / 0.2)), e = q.rayon / 130;
    ctx.save();
    if (BVB.bombe?.pret()) { ctx.strokeStyle = c.fond; ctx.globalAlpha = 0.14 + 0.36 * pr; } else ctx.strokeStyle = `rgba(255,80,60,${0.12 + 0.35 * pr})`;
    ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -temps * 30;
    ctx.beginPath(); ctx.arc(q.x, q.y, q.rayon, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    if (BVB.bombe?.pret()) { ctx.restore(); 
      const f = q.x0 == null ? 1 : Math.min(1, ((q.meche - q.reste) * PAS) / 0.36), k = 1 - (1 - f) * (1 - f), h = f < 1 ? 4 * f * (1 - f) : 0;   // lancée depuis la bille, en cloche
      return BVB.bombe.dessiner(ctx, q.x0 == null ? q.x : q.x0 + (q.x - q.x0) * k, q.y0 == null ? q.y : q.y0 + (q.y - q.y0) * k, q.place, apparition * Math.max(1, e * 0.85), pr, q.meche * PAS, h, (1 - k) * -5); }   // sprites ; sinon, dessin de secours
    ctx.translate(q.x, q.y); ctx.scale(apparition * 1.25 * Math.max(1, e * 0.85), apparition * 1.25 * Math.max(1, e * 0.85));
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(2, 9, 13, 6, 0, 0, 6.283); ctx.fill();
    const g = ctx.createRadialGradient(-4, -5, 1, 0, 0, 13); g.addColorStop(0, "#8a8fae"); g.addColorStop(0.45, "#2a2d40"); g.addColorStop(1, "#08090f");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 12, 0, 6.283); ctx.fill();
    ctx.strokeStyle = c.fond; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 12, 0.2, 2.9); ctx.stroke();
    ctx.fillStyle = "#3a3d4a"; ctx.fillRect(-3.5, -15, 7, 5);
    ctx.strokeStyle = "#c9a26b"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -15); ctx.quadraticCurveTo(5, -20, 6, -14); ctx.stroke();
    const cl = Math.sin(pr * pr * 60) > 0;   // clignote de plus en plus vite
    if (cl) { ctx.globalCompositeOperation = "lighter"; ctx.drawImage(BVB.halo("#ff3b2e"), -12, -12, 24, 24); ctx.globalCompositeOperation = "source-over"; }
    ctx.fillStyle = cl ? "#ff5040" : "#5a1010"; ctx.beginPath(); ctx.arc(-4, -3, 2.6, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  // --- Modèles portés par la bille
  // Ailes de l'Ange (vues de face, comme sur les esquisses) : une paire au niveau 1, 4 ailes en X aux niveaux 2 et 3.
  const BORD_AILE = [[1.0, -0.95], [0.97, -0.62], [0.84, -0.36], [0.64, -0.15], [0.38, -0.02], [0.06, 0.04]];
  function formeAile(L, fill, lw, couches, glow) {
    const festons = (k) => { for (let i = 0; i < BORD_AILE.length - 1; i++) { const [ax, ay] = BORD_AILE[i], [bx, by] = BORD_AILE[i + 1], dx = bx - ax, dy = by - ay; ctx.quadraticCurveTo(((ax + bx) / 2 + dy * 0.42) * k, ((ay + by) / 2 - dx * 0.42) * k, bx * k, by * k); } };
    ctx.save(); ctx.scale(L, L); ctx.lineJoin = "round"; ctx.lineCap = "round";
    const chemin = () => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-0.02, -0.5, 0.4, -0.92, 1.0, -0.95); festons(1); ctx.closePath(); };
    if (glow > 0) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = glow; ctx.drawImage(BVB.halo("#dff3ff"), -0.3, -1.3, 1.7, 1.7); ctx.restore(); }
    chemin(); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = "#1a1c2c"; ctx.lineWidth = lw / L;
    for (const k of couches) { ctx.beginPath(); ctx.moveTo(BORD_AILE[0][0] * k, BORD_AILE[0][1] * k); for (let i = 0; i < BORD_AILE.length - 1; i++) { const [ax, ay] = BORD_AILE[i], [bx, by] = BORD_AILE[i + 1], dx = bx - ax, dy = by - ay; ctx.quadraticCurveTo(((ax + bx) / 2 + dy * 0.38) * k, ((ay + by) / 2 - dx * 0.38) * k, bx * k, by * k); } ctx.stroke(); }
    chemin(); ctx.lineWidth = lw * 1.4 / L; ctx.stroke();
    ctx.restore();
  }
  function paireAiles(r, temps, L, fill, lw, couches, decal, glow, bas = false) {
    const ph = temps * Math.PI * 2 * 2.2 + decal, rot = Math.sin(ph) * 0.28 + 0.1, ech = 0.85 + 0.15 * Math.cos(ph);
    for (const sg of [1, -1]) { ctx.save(); ctx.translate(sg * r * 0.7, bas ? r * 0.25 : -r * 0.2); ctx.scale(sg * ech, bas ? -1 : 1); ctx.rotate(bas ? 0.25 - rot * 0.6 : -rot); formeAile(L, fill, lw, couches, glow); ctx.restore(); }
  }
  function dessinerAiles(b, i, s, temps) {
    const fl = s.aile?.[i] || 0, e = b.r / 52, niv = nv(b, "ange");
    ctx.save(); ctx.translate(b.x, b.y);
    if (niv >= 2) paireAiles(b.r, temps + 0.12, b.r * 1.35, "#f4f8ff", 2.8 * e, [0.7, 0.45], 0.9, 0, true);
    paireAiles(b.r, temps, b.r * (niv >= 2 ? 1.6 : 1.45), "#ffffff", 3 * e, [0.74, 0.48], 0, 0.15 + 0.6 * fl);
    ctx.restore();
  }
  function dessinerAureole(b, temps) {   // auréole dorée au-dessus de la bille
    const e = b.r / 52, y = -b.r - 16 * e + Math.sin(temps * 2.5) * 3 * e - (nv(b, "ange") >= 2 ? 26 * e : 0);
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(e, e);
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.6; ctx.drawImage(BVB.halo("#ffe08a"), -48, y / e - 20, 96, 40); ctx.restore();
    const g = ctx.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, "#b07800"); g.addColorStop(0.5, "#fff2b0"); g.addColorStop(1, "#c88a00");
    ctx.strokeStyle = g; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(0, y / e, 30, 9, 0, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, y / e - 1, 30, 9, 0, 3.6, 4.6); ctx.stroke();
    ctx.restore();
  }
  function dessinerOeilAnge(x, y, taille, cible, temps) {   // œil blanc qui regarde la cible
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#1a1c2c"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-taille, 0); ctx.quadraticCurveTo(0, -taille * 0.9, taille, 0); ctx.quadraticCurveTo(0, taille * 0.9, -taille, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    const an = cible ? Math.atan2(cible.y - y, cible.x - x) : Math.sin(temps) * 0.5, px = Math.cos(an) * taille * 0.3, py = Math.sin(an) * taille * 0.2;
    ctx.fillStyle = "#0b0b14"; ctx.beginPath(); ctx.arc(px, py, taille * 0.38, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(px - taille * 0.12, py - taille * 0.14, taille * 0.11, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  const YEUX_ANGE = [[-1.05, 0], [1.05, 0], [0, 1.08]];
  function dessinerAnneauxAnge(b, temps, devantSeulement) {   // Transcendance : 2 anneaux dorés verticaux croisés
    for (let k = 0; k < 2; k++) {
      const an = b.anneaux?.[k]; if (an && an.pv <= 0) continue;
      const vie = an ? an.pv / REGLES.ange.anneauPv : 1, R = b.r * REGLES.ange.anneauRayon, larg = R * (0.55 + 0.12 * Math.sin(temps * 1.3 + k * 1.6));
      ctx.save(); ctx.translate(b.x + (k ? 1 : -1) * b.r * 0.12, b.y);
      ctx.strokeStyle = "#ffd23d"; ctx.globalAlpha = 0.55 + 0.45 * vie; ctx.lineWidth = 5 * b.r / 48;
      ctx.beginPath(); ctx.ellipse(0, 0, larg, R, 0, devantSeulement ? -Math.PI / 2 : Math.PI / 2, devantSeulement ? Math.PI / 2 : Math.PI * 1.5); ctx.stroke();
      ctx.strokeStyle = "rgba(255,250,220,.7)"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }
  }
  function dessinerCornes(b, temps) {
    const an = Math.atan2(b.vy, b.vx), e = b.r / 48 * (SIM.a(b, "demesure") ? 1.3 : 1);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(an); ctx.scale(e, e);
    for (const sg of [-1, 1]) {
      const g = ctx.createLinearGradient(30, sg * 30, 62, sg * 22); g.addColorStop(0, "#f3e6c8"); g.addColorStop(0.7, "#d9c49a"); g.addColorStop(1, "#3a2a1a");
      ctx.fillStyle = g; ctx.strokeStyle = "#2a1d10"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(28, sg * 26); ctx.quadraticCurveTo(46, sg * 46, 64, sg * 24); ctx.quadraticCurveTo(48, sg * 32, 38, sg * 18); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  function dessinerLanceur(b, ang, recul, place) {
    if (BVB.missile?.pret()) return BVB.missile.lanceur(ctx, b, ang, recul, place, nv(b, "missile"), recul > 0 ? 0 : progres(b) ?? 1);
    const c = COULEURS[place], rc = recul > 0 ? Math.sin(recul * Math.PI) * 7 : 0;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
    const x0 = b.r - 8 - rc;
    ctx.fillStyle = metalFut(-12, 12); ctx.strokeStyle = "#07080f"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x0, -12, 32, 24, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c.fond; ctx.fillRect(x0 + 6, -12, 5, 24);
    for (const y of [-5.5, 5.5]) { ctx.fillStyle = "#05060c"; ctx.beginPath(); ctx.arc(x0 + 32, y, 4, 0, 6.283); ctx.fill(); ctx.fillStyle = "#ff3b4e"; ctx.beginPath(); ctx.arc(x0 + 30, y, 2, 0, 6.283); ctx.fill(); }
    ctx.restore();
  }
  // Blast (blast.js) : le rayon passe sous les billes, pour que la photo et les PV restent nets ; ses impacts et le blaster, au-dessus.
  const oRayon = { x1: 0, y1: 0, x2: 0, y2: 0, temps: 0, k: 1, echelle: 1, theme: "blast", bouche: 0, fin: false }, oImpact = { x: 0, y: 0, nx: 1, ny: 0, temps: 0, k: 1, echelle: 1, theme: "blast", taille: 1, graine: 0 }, oBlaster = { x: 0, y: 0, r: 48, angle: 0, place: 0, charge: 0, tir: 0, reste: 1, temps: 0, theme: "blast", couleur: "", niv: 1 };
  const memeCamp = (u, w) => (u.proprio ?? u.place) === (w.proprio ?? w.place);
  const forceBlast = (b) => { const reste = (b.blastFin - b.t) * PAS, e = V(b, "blast", "duree") * SIM.long(b) - reste; return reste <= 0 ? 0 : Math.min(borne01(e / 0.08) * (1 + 0.45 * Math.max(0, 1 - e / 0.28)), borne01(reste / 0.2)); };   // il claque à l'allumage, puis se referme
  function dessinerRayonsBlast(b, temps) {
    const k = forceBlast(b); if (k <= 0 || !BVB.blast) return; oRayon.temps = temps; oRayon.k = k; oRayon.echelle = SIM.T(b) * (nv(b, "blast") === 3 ? 0.84 : 1);   // niveau 3 : deux rayons, un peu plus fins pour garder l'arène lisible
    for (let i = 0; i < V(b, "blast", "rayons"); i++) { const l = b["segs" + i] || []; for (let j = 0; j < l.length; j++) { const g = l[j]; oRayon.x1 = g.x1; oRayon.y1 = g.y1; oRayon.x2 = g.x2; oRayon.y2 = g.y2; oRayon.theme = g.proprio !== b.place ? "renvoi" : "blast"; oRayon.bouche = j ? 0 : BVB.blast.reglages.bouche[nv(b, "blast")] * b.r / 48 - b.r - 22; oRayon.fin = j === l.length - 1; BVB.blast.rayon(ctx, oRayon); } }
  }
  function impactBlast(x, y, nx, ny, taille, graine) { oImpact.x = x; oImpact.y = y; oImpact.nx = nx; oImpact.ny = ny; oImpact.taille = taille; oImpact.graine = graine; BVB.blast.impact(ctx, oImpact); }
  function dessinerImpactsBlast(s, temps) {
    if (BVB.blast) for (const b of s.bs) {
      if (!vivant(b) || !(b.blastFin > b.t)) continue; oImpact.temps = temps; oImpact.k = Math.min(1, forceBlast(b)); oImpact.echelle = SIM.T(b);
      for (let i = 0; i < V(b, "blast", "rayons"); i++) { const l = b["segs" + i] || []; for (let j = 0; j < l.length; j++) {
        const g = l[j], dx = g.x2 - g.x1, dy = g.y2 - g.y1, L = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / L, uy = dy / L; oImpact.theme = g.proprio !== b.place ? "renvoi" : "blast";
        const mur = g.renvoi == null && !g.garde, nx = mur ? (g.x2 < 1 ? 1 : g.x2 > TAILLE - 1 ? -1 : 0) : -ux, ny = mur ? (g.y2 < 1 ? 1 : g.y2 > TAILLE - 1 ? -1 : 0) : -uy;
        impactBlast(g.x2, g.y2, nx || (ny ? 0 : -ux), ny, j === l.length - 1 ? 1.15 : 0.85, i * 7 + j);
        for (const w of s.bs) {   // chaque ennemi traversé : un éclat là où le rayon entre, un plus petit là où il ressort
          if (!vivant(w) || memeCamp(s.bs[g.proprio], w)) continue; const px = w.x - g.x1, py = w.y - g.y1, le = px * ux + py * uy, perp = px * -uy + py * ux; if (Math.abs(perp) >= w.r + REGLES.blast.largeur * SIM.T(b)) continue;
          const p = Math.max(-w.r * 0.96, Math.min(w.r * 0.96, perp)), h = Math.sqrt(w.r * w.r - p * p);
          for (let q = -1; q < 2; q += 2) { const u = le + q * h; if (u < 0 || u > L) continue; const ax = (q * h * ux + p * uy) / w.r, ay = (q * h * uy - p * ux) / w.r; impactBlast(w.x + ax * w.r, w.y + ay * w.r, ax, ay, q < 0 ? 0.95 : 0.6, w.place * 11 + q); }
        }
      } }
    }
  }
  function dessinerEmetteur(b, place, k = 0, temps = 0) {   // dans le repère de la bille : il s'écrase et disparaît avec elle
    const f = forceBlast(b); oBlaster.couleur = COULEURS[place].bille; oBlaster.niv = nv(b, "blast"); oBlaster.angle = angleBlast(b, k); oBlaster.place = place; oBlaster.charge = progres(b) ?? 0; oBlaster.tir = Math.min(1, f); oBlaster.reste = (b.blastFin - b.t) * PAS / V(b, "blast", "duree"); oBlaster.temps = temps; BVB.blast?.[oBlaster.niv === 3 ? "vaisseau" : "blaster"](ctx, oBlaster);
  }
  function dessinerGele(b) {   // boule prise dans la glace
    const reste = (b.gelFin - b.t) * PAS, k = Math.min(1, reste / 0.2);
    ctx.save(); ctx.globalAlpha = k;
    const g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, 2, b.x, b.y, b.r + 6); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(0.5, "rgba(170,225,255,.45)"); g.addColorStop(1, "rgba(110,190,255,.6)");
    ctx.fillStyle = g; ctx.strokeStyle = "rgba(230,248,255,.95)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); for (let i = 0; i < 9; i++) { const an = i * 0.698 + 0.2, r = b.r + 6 + (i % 2) * 4; ctx[i ? "lineTo" : "moveTo"](b.x + Math.cos(an) * r, b.y + Math.sin(an) * r); } ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 1.3;
    for (const [a1, a2] of [[0.6, 2.2], [3.4, 4.3], [5.0, 0.2]]) { ctx.beginPath(); ctx.moveTo(b.x + Math.cos(a1) * b.r * 0.2, b.y + Math.sin(a1) * b.r * 0.2); ctx.lineTo(b.x + Math.cos(a2) * b.r * 0.9, b.y + Math.sin(a2) * b.r * 0.9); ctx.stroke(); }
    ctx.restore();
  }
  const ease = (e) => { const c = 1.7, x = e - 1; return 1 + (c + 1) * x * x * x + c * x * x; };   // petit dépassement à l'arrivée
  function dessinerPic(q, n, temps) {
    const ang = q.x <= 0 ? 0 : q.x >= TAILLE ? Math.PI : q.y <= 0 ? Math.PI / 2 : q.y >= TAILLE ? -Math.PI / 2 : n * 0.05, gr = ease(Math.min(1, (n - q.n) * PAS / 0.3)) * (q.r / 12);
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(ang); ctx.scale(gr, gr);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.45 + 0.2 * Math.sin(temps * 5 + q.n);
    ctx.drawImage(BVB.halo("#3ee08f"), -30, -50, 100, 100);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    if (BVB.pics?.pret()) { BVB.pics.mur(ctx, COULEURS[q.place].fond); ctx.restore(); return; }   // sinon, l'ancien dessin
    for (const [dy, L, w] of [[-14, 24, 8], [14, 24, 8], [0, 38, 11]]) {
      const g = ctx.createLinearGradient(0, 0, L, 0); g.addColorStop(0, "#0b6b3a"); g.addColorStop(0.6, "#3ee08f"); g.addColorStop(1, "#e4fff0");
      ctx.fillStyle = g; ctx.strokeStyle = COULEURS[q.place].fond; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, dy - w); ctx.lineTo(L, dy * 1.3); ctx.lineTo(0, dy + w); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(2, dy - w * 0.4); ctx.lineTo(L * 0.85, dy * 1.3); ctx.stroke();
    }
    ctx.fillStyle = COULEURS[q.place].bord; ctx.beginPath(); ctx.roundRect(-5, -24, 8, 48, 3); ctx.fill();
    ctx.restore();
  }
  const etatTrou = (s, place) => (s.trous ||= [])[place] ||= BVB.trou.etat();
  function dessinerTrou(s, b, temps) {   // la galaxie, sous les billes : petite au repos, grande pendant l'aspiration (trou.js)
    if (!BVB.trou) return; if (s.coeurs?.[b.place]?.finir) { s.coeurs[b.place].finir = false; s.coeurs[b.place].fin = temps; } const actif = b.attireFin > b.t; if (actif && BVB.coeur && s === vitrine) etatCoeur(s, b.place).vitrine = 2.5 - (b.attireFin - b.t) * PAS; const reste = actif ? (b.attireFin - b.t) * PAS : 0;
    if (actif && BVB.coeur) return BVB.coeur.dessous(ctx, etatCoeur(s, b.place), b.x, b.y, rayonCoeur(s, b), disqueCoeur(s, b), reste, temps, COULEURS[b.place].fond);   // la bille est devenue un trou noir (coeur-noir.js)
    const E = etatTrou(s, b.place), niv = nv(b, "trou_noir"), apercu = s === vitrine; E.clair = apercu;
    BVB.trou.dessiner(ctx, E, b.x, b.y, b.r, niv, -1, 0, b.charge || 0, temps, apercu ? Math.min(1, VC * 0.9 / (b.r * BVB.trou.reglages.disque[niv])) : SIM.T(b) > 1.01 ? 0.92 : 1, COULEURS[b.place].fond);
  }
  // Trou noir ouvert : la bille devient le trou. Un disque noir cerclé de lumière ; au milieu, ce qu'il a avalé jusqu'ici ; en bas, les PV.
  const etatCoeur = (s, place) => (s.coeurs ||= [])[place] ||= BVB.coeur.etat();
  const rayonCoeur = (s, b) => (s === vitrine ? b.r * 0.68 : b.r);   // dans la vitrine, plus petit : le disque doit tenir en entier
  const disqueCoeur = (s, b) => (s === vitrine ? Math.min(4.2, VC * 0.98 / rayonCoeur(s, b)) : V(b, "trou_noir", "portee") * SIM.T(b) / b.r);   // le disque s'étire jusqu'où il aspire
  function dessinerCoeurNoir(s, b, temps) {
    const reste = (b.attireFin - b.t) * PAS; if (!(reste > 0)) return;
    const k = rayonCoeur(s, b) / RAYON, m = Math.round((b.avale || 0) * V(b, "trou_noir", "rend")), E = etatCoeur(s, b.place); if (b.avale === 0) E.m = 0;
    if (m > (E.m || 0)) { E.n = temps; BVB.coeur.absorber(E, Math.min(1, (m - (E.m || 0)) / 12), temps); } E.m = m; const bond = Math.max(0, 1 - Math.abs(temps - (E.n ?? -9)) / 0.28);
    BVB.coeur.dessus(ctx, E, b.x, b.y, rayonCoeur(s, b), disqueCoeur(s, b), COULEURS[b.place].fond);
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); ctx.globalAlpha = E.ouvert;
    if (m > 0) { const z = 1 + 0.3 * bond; ctx.save(); ctx.translate(0, -15); ctx.scale(z, z); ctx.font = "900 38px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = bond > 0.3 ? "#fff6df" : "#ffc45e"; ctx.fillText(m, 0, 0); ctx.restore(); }
    ctx.globalAlpha = 1; if (s !== vitrine) ecrirePV(Math.ceil(b.pv), "#04030a", b, 1); ctx.restore();
  }
  function dessinerOndeRepos(b, temps) {   // Onde de choc : anneaux bleus qui partent vers l'extérieur (le même style que le Trou noir)
    const pr = progres(b) ?? 0, R = b.r;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const ph = (temps * 0.6 + i / 3) % 1, r = R + 6 + ph * 34;
      ctx.strokeStyle = `rgba(79,179,255,${(0.35 + 0.4 * pr) * (1 - ph)})`; ctx.lineWidth = 3 - ph * 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, temps * 2 + i * 2, temps * 2 + i * 2 + 1.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x, b.y, r, temps * 2 + i * 2 + Math.PI, temps * 2 + i * 2 + Math.PI + 1); ctx.stroke();
    }
    if (pr > 0.85) { ctx.globalAlpha = (pr - 0.85) / 0.15; const t2 = R * 2.2; ctx.drawImage(BVB.halo(BLEU_ONDE), b.x - t2, b.y - t2, t2 * 2, t2 * 2); }
    ctx.restore();
  }
  function dessinerTrace(tr, b, couleur, boost) {
    if (tr.length < 2) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    for (let k = 1; k < tr.length; k++) {
      const f = k / tr.length;
      ctx.strokeStyle = BVB.rgba(boost ? "#ffd23d" : couleur, (boost ? 0.22 : 0.1 + 0.05 * (b.portails || 0)) * f); ctx.lineWidth = b.r * 1.7 * f;
      ctx.beginPath(); ctx.moveTo(tr[k - 1][0], tr[k - 1][1]); ctx.lineTo(tr[k][0], tr[k][1]); ctx.stroke();
    }
    ctx.restore();
  }
  function dessinerBombe(q, temps) {   // boulet de canon
    if (BVB.canon?.pret()) return BVB.canon.boulet(ctx, q);
    const R = q.r + 5, c = COULEURS[q.place], ang = Math.atan2(-q.vy, -q.vx);
    ctx.save(); ctx.translate(q.x, q.y);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.75; ctx.drawImage(BVB.halo(c.fond), -R * 3.2, -R * 3.2, R * 6.4, R * 6.4);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 1, 0, 0, R); g.addColorStop(0, "#8a8fae"); g.addColorStop(0.4, "#2a2d40"); g.addColorStop(1, "#08090f");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill(); ctx.strokeStyle = c.fond; ctx.lineWidth = 2.5; ctx.stroke();
    const mx = Math.cos(ang) * (R + 6), my = Math.sin(ang) * (R + 6);
    ctx.strokeStyle = "#c9a26b"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(Math.cos(ang) * R, Math.sin(ang) * R); ctx.lineTo(mx, my); ctx.stroke();
    ctx.globalCompositeOperation = "lighter"; const t = 8 + Math.random() * 5; ctx.drawImage(BVB.halo("#ffd27a"), mx - t, my - t, t * 2, t * 2);
    ctx.restore();
  }
  // Pics de poison : 3 cristaux verts qui tournent autour de la boule (combat et menu).
  function cristauxPics(b, temps) {
    if (BVB.pics?.pret()) return BVB.pics.bille(ctx, b, nv(b, "pics"), temps);
    const e = b.r / 70;
    for (let k = 0; k < 3; k++) {
      const an = temps * 0.42 + k * 2.094, x = b.x + Math.cos(an) * (b.r + 4 * e), y = b.y + Math.sin(an) * (b.r + 4 * e);
      ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.scale(e, e);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5; ctx.drawImage(BVB.halo("#3ee08f"), -10, -30, 60, 60); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      const g = ctx.createLinearGradient(0, 0, 30, 0); g.addColorStop(0, "#0b6b3a"); g.addColorStop(0.6, "#3ee08f"); g.addColorStop(1, "#e4fff0");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(30, 0); ctx.lineTo(0, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  // Particules permanentes des cartes, identiques en combat et dans le menu.
  function emettrePassifs(fx, b, dt, temps) {
    const R = Math.random;
    if (a(b, "pics") && R() < 3 * dt) {   // le poison goutte du bout des cristaux
      const an = BVB.pics ? BVB.pics.angle(nv(b, "pics"), temps, Math.floor(R() * 12)) : temps * 0.42 + Math.floor(R() * 3) * 2.094, d = b.r * 1.45;
      fx.point(b.x + Math.cos(an) * d, b.y + Math.sin(an) * d, Math.cos(an) * 25, Math.sin(an) * 25, 0.8, 2.5 * b.r / 70 + 0.8, "#58ff9e");
    }
    if (a(b, "vampire") && R() < 6 * dt) {   // Vampire : des gouttes de sang tombent doucement de la boule
      const an = 0.35 + R() * 2.45;
      fx.point(b.x + Math.cos(an) * b.r * 0.92, b.y + Math.sin(an) * b.r * 0.92, (R() - 0.5) * 12, 20, 1.1, 2 + b.r / 32, "#e0213f", { gravite: 220, frein: 0.99, retrecit: false, coeur: "#ff4a66" });
    }
    if (a(b, "regen") && R() < 2.5 * dt) fx.croix?.(b.x + (R() - 0.5) * b.r * 1.4, b.y + (R() - 0.2) * b.r, "#5dff8f");   // Régénération : petites croix vertes qui montent
  }
  // Champ de force : une bulle élastique (champ.js), toujours allumée.
  const dessinerChamp = (s, b, i, temps, murs) => BVB.champ?.dessiner(ctx, s.champs[i], b, b.r * V(b, "champ", "taille") * SIM.T(b), b.champFin > b.t, s.bs, temps, murs);
  // Reflets : une copie de verre de la bille (photo en transparence), dessinée une fois par joueur puis réutilisée.
  const refletsPrets = [];
  function imageReflet(place, j) {
    const im = photo(j), c = COULEURS[place] || COULEURS[0], q = refletsPrets[place];
    if (q && q.im === im && q.coul === c.bille && q.nom === j?.pseudo) return q.cv;
    const cv = document.createElement("canvas"), g = cv.getContext("2d"), N = 200, m = N / 2, R = 92; cv.width = cv.height = N;
    g.save(); g.beginPath(); g.arc(m, m, R, 0, 6.283); g.clip();
    g.fillStyle = BVB.rgba(c.bille, 0.34); g.fillRect(0, 0, N, N);
    if (im) { const e = Math.max(N / im.naturalWidth, N / im.naturalHeight), l = im.naturalWidth * e, h = im.naturalHeight * e; g.globalAlpha = 0.5; g.drawImage(im, m - l / 2, m - h / 2, l, h); g.globalAlpha = 1; }
    else { g.globalAlpha = 0.6; g.fillStyle = "#ffffff"; g.font = "900 76px 'Bricolage Grotesque', system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(jeton(j), m, m + 5); g.globalAlpha = 1; }
    let d = g.createRadialGradient(m, m, R * 0.5, m, m, R); d.addColorStop(0, "rgba(223,246,255,0)"); d.addColorStop(0.75, "rgba(223,246,255,.22)"); d.addColorStop(1, "rgba(240,252,255,.8)"); g.fillStyle = d; g.fillRect(0, 0, N, N);
    g.fillStyle = "rgba(255,255,255,.2)"; g.beginPath(); g.moveTo(-10, 120); g.lineTo(120, -10); g.lineTo(165, -10); g.lineTo(-10, 165); g.fill();   // reflet en biais d'une vitre
    g.beginPath(); g.moveTo(60, 210); g.lineTo(210, 60); g.lineTo(210, 78); g.lineTo(78, 210); g.fill();
    g.fillStyle = "rgba(255,255,255,.75)"; g.beginPath(); g.ellipse(m - 36, m - 50, 24, 11, -0.65, 0, 6.283); g.fill();
    g.restore();
    g.lineWidth = 7; g.strokeStyle = c.bille; g.beginPath(); g.arc(m, m, R, 0, 6.283); g.stroke();
    g.lineWidth = 3; g.strokeStyle = "#ffffff"; g.beginPath(); g.arc(m, m, R - 3, 0, 6.283); g.stroke();
    refletsPrets[place] = { im, coul: c.bille, nom: j?.pseudo, cv };
    return cv;
  }
  // Portail : une porte en bois dans le mur (porte.js). ouv : 0 (absente) à 1 (grande ouverte).
  const anglePorte = (F) => Math.atan2(-F.nx, F.ny);   // F : une porte de la simulation (x, y, et la direction d'où vient la bille)
  function dessinerPorte(an, x, y, place, ouv, temps) {
    if (ouv <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(an); BVB.porte.dessiner(ctx, (COULEURS[place] || COULEURS[0]).fond, ouv, temps); ctx.restore();
  }
  function couperPorte(F) { const an = anglePorte(F); ctx.translate(F.x, F.y); ctx.rotate(an); ctx.beginPath(); ctx.rect(-300, 0, 600, 600); ctx.clip(); ctx.rotate(-an); ctx.translate(-F.x, -F.y); }   // on ne voit que ce qui est devant la porte
  function eblouirPortes(s) {   // la lumière des portes, par-dessus la bille qui passe
    if (s.portes) for (const q of s.portes) for (let k = 0; k < 2; k++) { const F = k ? q.o.B : q.o.A; ctx.save(); ctx.translate(F.x, F.y); ctx.rotate(anglePorte(F)); BVB.porte.eblouir(ctx, q.k); ctx.restore(); }
  }
  function dessinerPortes(s, bs, n, temps) {
    const l = s.portes ||= [], dt = Math.min(0.05, Math.max(0, temps - (s.portesT ?? temps))); s.portesT = temps;
    for (const b of bs) if (b.pouvoir === "portail") BVB.porte.charger();   // prête avant la première ouverture
    for (const b of bs) if (b.porte && !l.some((q) => q.o === b.porte)) l.push({ o: b.porte, place: b.place, k: 0 });
    for (let i = l.length - 1; i >= 0; i--) {   // ils s'ouvrent juste avant le mur et se referment dès que la bille est sortie
      const q = l[i], o = q.o, la = bs[q.place].porte === o; q.k = la ? Math.min(1, q.k + dt / 0.17) : q.k - dt / 0.2;
      if (q.k <= 0 && !la) { l.splice(i, 1); continue; }
      dessinerPorte(anglePorte(o.A), o.A.x, o.A.y, q.place, q.k, temps); dessinerPorte(anglePorte(o.B), o.B.x, o.B.y, q.place, q.k, temps);
    }
  }
  function dessinerReflet(q, j) {
    const v = Math.hypot(q.vx, q.vy) || 1, ux = q.vx / v, uy = q.vy / v, c = COULEURS[q.place] || COULEURS[0], cv = imageReflet(q.place, j), reste = q.reste / S(1), k = Math.min(1, reste / 0.4), t2 = q.r * 200 / 184;
    ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = c.bille;
    for (let i = 1; i < 4; i++) { ctx.globalAlpha = 0.13 * k; ctx.lineWidth = q.r * (1.7 - i * 0.42); ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - ux * q.r * (0.9 + i * 0.75), q.y - uy * q.r * (0.9 + i * 0.75)); ctx.stroke(); }   // traînée
    ctx.globalAlpha = 0.35 + 0.65 * k; ctx.drawImage(cv, q.x - t2, q.y - t2, t2 * 2, t2 * 2);
    ctx.restore();
  }
  function briserReflet(fx, x, y, coul, f) {
    const R = Math.random;
    fx.lueur(x, y, 130 * f, 0.16, "#ffffff"); fx.anneau(x, y, 8, 62 * f + 10, 0.28, 4, "#dff6ff");
    for (let k = 0, n = Math.round(20 * f); k < n; k++) { const an = R() * 6.28, v = (150 + R() * 380) * (0.5 + f / 2); fx.eclat(x + Math.cos(an) * 10, y + Math.sin(an) * 10, Math.cos(an) * v, Math.sin(an) * v, 0.35 + R() * 0.4, 4 + R() * 8 * f, k % 3 === 0 ? coul : k % 3 === 1 ? "#dff6ff" : "#ffffff"); }
    for (let k = 0; k < 8 * f; k++) { const an = R() * 6.28; fx.trait(x, y, Math.cos(an) * 460, Math.sin(an) * 460, 0.2, 2.5, "#ffffff"); }
  }
  // Œil infernal : petite tour avec un œil rouge qui suit la cible, laser qui chauffe (rouge, orange, blanc)
  function dessinerOeil(s, b, temps) {
    const e = b.r / 48, x = b.x, y = b.y - b.r - 4 * e, an = s.oeilA[b.place];
    for (const yx of b.yeux || []) if (yx.cible != null) {
      const w = s.bs[yx.cible]; if (!w || !vivant(w)) continue;
      const ecoule = (b.t - yx.debut) * PAS, [p1, p2] = V(b, "oeil", "paliers"), pal = ecoule >= p2 ? 3 : ecoule >= p1 ? 2 : 1;
      const st = pal === 3 ? [[14, "rgba(255,255,255,.25)"], [7, "rgba(255,240,220,.8)"], [3, "#ffffff"]] : pal === 2 ? [[10, "rgba(255,140,40,.25)"], [5, "rgba(255,150,60,.8)"], [2, "#fff0d0"]] : [[6, "rgba(255,40,40,.25)"], [3, "rgba(255,60,60,.85)"], [1.2, "#ffd0d0"]];
      const ex = x + Math.cos(an) * 10 * e, ey = y - 14 * e + Math.sin(an) * 4 * e, fl = 0.85 + Math.random() * 0.3;
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (const [lw, c] of st) { ctx.strokeStyle = c; ctx.lineWidth = lw * fl; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(w.x, w.y); ctx.stroke(); }
      ctx.drawImage(BVB.halo(pal === 3 ? "#ffffff" : pal === 2 ? "#ff9a3c" : "#ff3b3b"), w.x - 18, w.y - 18, 36, 36);
      ctx.restore();
    }
    const nb = (b.yeux || []).length;
    for (let k = 0; k < nb; k++) {
      const ox = nb > 1 ? (k ? 13 : -13) * e : 0;
      ctx.save(); ctx.translate(x + ox, y); ctx.scale(e, e);
      const g = ctx.createLinearGradient(-8, 0, 8, 0); g.addColorStop(0, "#2a2238"); g.addColorStop(0.5, "#5a4a6a"); g.addColorStop(1, "#1a1424");
      ctx.fillStyle = g; ctx.strokeStyle = "#07080f"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-8, 6); ctx.lineTo(-6, -12); ctx.lineTo(6, -12); ctx.lineTo(8, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#3a2e48"; ctx.fillRect(-9, -15, 18, 4); ctx.strokeRect(-9, -15, 18, 4);
      ctx.fillStyle = "#1a0006"; ctx.beginPath(); ctx.ellipse(0, -21, 8, 6, 0, 0, 6.283); ctx.fill(); ctx.stroke();
      const cible = b.yeux[k].cible != null;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = cible ? 1 : 0.6; ctx.drawImage(BVB.halo("#ff2020"), -14, -35, 28, 28); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.fillStyle = "#ff3030"; ctx.beginPath(); ctx.arc(Math.cos(an) * 3, -21 + Math.sin(an) * 2, 3.2, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(Math.cos(an) * 3 - 1, -22 + Math.sin(an) * 2, 1, 0, 6.283); ctx.fill();
      ctx.restore();
    }
  }
  // Samouraï : chapeau conique en paille beige, toujours à l'endroit ; arc de coupe du katana
  function dessinerChapeau(b, temps) {
    if (BVB.samourai?.pret()) return BVB.samourai.coiffe(ctx, b, temps, nv(b, "samourai"));   // sprites ; sinon, dessin de secours
    const e = b.r / 48, y = b.y - b.r * 0.62;
    ctx.save(); ctx.translate(b.x, y); ctx.scale(e, e);
    ctx.strokeStyle = "rgba(106,74,42,.8)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-34, 5); ctx.quadraticCurveTo(-50, 52, -12, 77 + Math.sin(temps * 3)); ctx.moveTo(34, 5); ctx.quadraticCurveTo(50, 52, 12, 77 + Math.sin(temps * 3)); ctx.stroke();   // cordelette, le long du bord de la bille
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(0, 6, 52, 9, 0, 0, 6.283); ctx.fill();
    const g = ctx.createLinearGradient(-50, 0, 50, 0); g.addColorStop(0, "#c9a86a"); g.addColorStop(0.5, "#f1dcac"); g.addColorStop(1, "#b8955a");
    ctx.fillStyle = g; ctx.strokeStyle = "#7a5a2a"; ctx.lineWidth = 2; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(-54, 4); ctx.quadraticCurveTo(-20, -10, 0, -30); ctx.quadraticCurveTo(20, -10, 54, 4); ctx.quadraticCurveTo(0, 12, -54, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(122,90,42,.55)"; ctx.lineWidth = 1;   // paille tressée
    for (let k = 1; k < 6; k++) { const f = k / 6; ctx.beginPath(); ctx.moveTo(-54 * (1 - f), 4 - 34 * f + 4 * f * f); ctx.quadraticCurveTo(0, 10 - 36 * f, 54 * (1 - f), 4 - 34 * f + 4 * f * f); ctx.stroke(); }
    for (let k = -4; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(k * 12.5, 4 + Math.abs(k) * 0.6); ctx.stroke(); }
    ctx.restore();
  }
  function dessinerKatana(b, temps) {
    const R = REGLES.samourai, ecoule = (b.t - b.katana) * PAS;
    if (b.tornadeFin > b.t && !BVB.samourai?.pret()) {   // secours : cercle de coupes blanches qui tourne
      const r = b.r + R.tornadePortee * SIM.T(b);
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (let k = 0; k < 3; k++) { const deb = temps * 14 + k * 2.09; ctx.strokeStyle = `rgba(255,255,255,${0.7 - k * 0.15})`; ctx.lineWidth = 6 - k * 1.5; ctx.beginPath(); ctx.arc(b.x, b.y, r - k * 6, deb, deb + 1.5); ctx.stroke(); }
      ctx.restore();
    }
    if (BVB.samourai?.pret()) return BVB.samourai.dos(ctx, b, temps, nv(b, "samourai"));   // le coup lui-même est dessiné par-dessus les billes (dessinerDessus)
    if (ecoule < 0.18) {   // arc de coupe visible à chaque coup
      const k = 1 - ecoule / 0.18, r = b.r + (b.superPret === false && ecoule < 0.02 ? R.superPortee : R.portee) * SIM.T(b), an = b.katanaA;
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * k})`; ctx.lineWidth = 7 * k + 2; ctx.beginPath(); ctx.arc(b.x, b.y, r, an - 0.9 + (1 - k) * 0.6, an + 0.9); ctx.stroke();
      ctx.strokeStyle = `rgba(255,120,140,${0.5 * k})`; ctx.lineWidth = 14 * k; ctx.beginPath(); ctx.arc(b.x, b.y, r - 6, an - 0.6, an + 0.8); ctx.stroke();
      ctx.restore();
    }
    // le katana dans son fourreau, en travers derrière la bille
    const e = b.r / 48;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(-0.8); ctx.scale(e, e);
    ctx.fillStyle = "#1a1016"; ctx.strokeStyle = "#07080f"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(-b.r / e - 18, -3.5, 40, 7, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = b.superPret ? "#ff4a5e" : "#d8d8e8"; ctx.beginPath(); ctx.roundRect(b.r / e - 14, -2.5, 34, 5, 2); ctx.fill();
    ctx.restore();
  }
  function dessinerCompteur(s, c, place) {   // total de l'enchaînement, du côté opposé au Samouraï pour ne cacher personne
    if (!c.txt) return;
    const w = s.bs[place], b = s.bs[c.de];
    if (c.actif && w && b) { const d = Math.hypot(w.x - b.x, w.y - b.y) || 1; c.x = w.x + (w.x - b.x) / d * (w.r + 34); c.y = w.y + (w.y - b.y) / d * (w.r + 30); }
    const t = (c.fin ? 62 : 30 + Math.min(16, c.total * 1.6)) * (1 + 0.35 * c.pop), x = Math.max(50, Math.min(TAILLE - 50, c.x)), y = Math.max(44, Math.min(TAILLE - 24, c.y)) - (c.actif ? 0 : (1 - c.vie) * 26);
    ctx.save(); ctx.globalAlpha = c.actif ? 1 : Math.min(1, c.vie * 2.5); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `900 ${Math.round(t)}px 'Bricolage Grotesque', system-ui, sans-serif`;
    ctx.fillStyle = "rgba(6,8,28,.55)"; ctx.fillText(c.txt, x, y + t * 0.07); ctx.fillStyle = c.fin ? "#ffd23d" : "#ffffff"; ctx.fillText(c.txt, x, y); ctx.restore();
  }
  function dessinerColere(s, b, temps) {
    if (s.sam) { b.sortiSam = s.sam.sorti(b.place); b.claqueSam = s.sam.claque(b.place); }
    if (nv(b, "samourai") > 1) {   // colère : monte juste avant le pouvoir, pleine pendant l'enchaînement ou la tornade, puis retombe
      const pr = progres(b), vise = b.tornadeFin > b.t || b.combo ? 1 : b.superPret ? 0.8 : pr > 0.85 ? (pr - 0.85) * 4 : 0;   // niveau 3 : lames chargées, il attend sa proie
      b.rageSam = (b.rageSam || 0) + (vise - (b.rageSam || 0)) * (vise > (b.rageSam || 0) ? 0.3 : 0.06);
    }
  }
  function dessinerPoseidon(s, b, temps) {   // la couronne ; le harpon du niveau 1 est à côté de la bille, les bras des niveaux 2 et 3 sont sous les billes (po.dessous)
    BVB.harponneur?.couronne(ctx, b, temps); if (s.po && !(b.jetEau && BVB.harponneur.pret2()) && (b.harpon.etat === "pret" || b.harpon.etat === "arme")) s.po.main(ctx, b, s.po.b[b.place % 4]);
  }
  // Passifs : Lourde (bord épais métal), Stabilisateur (anneau gris), Sang-froid (flocon), Recharge rapide et Crescendo (aiguilles), Bouclier bulle
  function dessinerPassifs(s, b, i, temps) {
    if (a(b, "lourde")) { ctx.save(); const g = ctx.createLinearGradient(b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r); g.addColorStop(0, "#e8ecf8"); g.addColorStop(0.5, "#6a7088"); g.addColorStop(1, "#2a2e40"); ctx.strokeStyle = g; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 1, 0, 6.283); ctx.stroke(); ctx.restore(); }
    if (a(b, "stabilisateur")) { ctx.save(); ctx.strokeStyle = "rgba(190,196,210,.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 4, 0, 6.283); ctx.stroke(); for (let k = 0; k < 4; k++) { const an = k * Math.PI / 2; ctx.beginPath(); ctx.moveTo(b.x + Math.cos(an) * (b.r + 1), b.y + Math.sin(an) * (b.r + 1)); ctx.lineTo(b.x + Math.cos(an) * (b.r + 8), b.y + Math.sin(an) * (b.r + 8)); ctx.stroke(); } ctx.restore(); }
    if (a(b, "sang_froid")) {
      const x = b.x + b.r * 0.72, y = b.y - b.r * 0.72, gl = s.sangFroid[i];
      ctx.save(); ctx.translate(x, y);
      if (gl > 0) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = gl; ctx.drawImage(BVB.halo("#9fdcff"), -20, -20, 40, 40); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; }
      ctx.strokeStyle = "#cfefff"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(4.5, -2.5); ctx.lineTo(6, 0); ctx.lineTo(4.5, 2.5); ctx.moveTo(-4.5, -2.5); ctx.lineTo(-6, 0); ctx.lineTo(-4.5, 2.5); ctx.stroke(); }
      ctx.restore();
    }
    const aiguille = (vit, col, r) => { const an = temps * vit; ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(b.x + Math.cos(an) * (b.r + 3), b.y + Math.sin(an) * (b.r + 3)); ctx.lineTo(b.x + Math.cos(an) * (b.r + r), b.y + Math.sin(an) * (b.r + r)); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(b.x + Math.cos(an) * (b.r + r), b.y + Math.sin(an) * (b.r + r), 2.5, 0, 6.283); ctx.fill(); ctx.restore(); };
    if (a(b, "recharge")) aiguille(2.2, "#9fe8ff", 14);
    if (a(b, "crescendo")) aiguille(1.5 + 1.2 * Math.min(6, b.nbDecl || 0), "#ff9ad8", 18);
    if (s.annonces?.length && s.fx && b.place === s.annonces.place && s.bs.n > S(0.2)) {   // ce qui a changé pour moi depuis la manche d'avant, écrit une fois au début du combat
      s.annonces.forEach((t, k) => s.fx.texte(MILIEU, 26 + 23 * k, t, "#ffffff", { taille: 18, vie: 3, vy: 0 })); s.annonces.length = 0;
    }
    if (b.copie && s.fx && !(s.copies ||= {})[i] && s.bs.n > S(0.4)) { s.copies[i] = 1; s.fx.texte(borne(b.x, 110, TAILLE - 110), Math.max(40, b.y - b.r - 26), `copie : ${BVB.CARTES[b.copie]?.nom || b.copie}`, "#ffffff", { taille: 21, vie: 2, vy: -8 }); }   // Copieur : dit une fois, au début, ce qu'il a copié
    if (b.bulle?.la && !cachee("bulle")) {   // bulle dorée
      ctx.save(); const r = b.r + 9;
      const g = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.4, r * 0.2, b.x, b.y, r); g.addColorStop(0, "rgba(255,250,220,.1)"); g.addColorStop(0.8, "rgba(255,215,106,.12)"); g.addColorStop(1, "rgba(255,215,106,.45)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = "rgba(255,226,140,.85)"; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, r - 5, 3.6, 4.3); ctx.stroke();
      ctx.restore();
    }
    if (b.bouclierV > 0) { ctx.save(); ctx.strokeStyle = `rgba(255,70,100,${0.4 + 0.4 * b.bouclierV / 20})`; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 6, 0, 6.283); ctx.stroke(); ctx.restore(); }
    if (s.souffle[i] > 0 || b.invincibleFin > b.t) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.max(s.souffle[i], 0.35 + 0.25 * Math.sin(temps * 16)); const t2 = b.r * 2; ctx.drawImage(BVB.halo("#ffffff"), b.x - t2, b.y - t2, t2 * 2, t2 * 2); ctx.restore(); }
  }
  // Premier sang : petite goutte rouge sur les ennemis pas encore touchés
  function dessinerPremierSang(s, b, temps) {
    {
      for (const w of s.bs) {
        if (w === b || !vivant(w)) continue;
        const dern = b.touches?.[w.place], frais = dern == null || (nv(b, "premier_sang") === 3 && b.t - dern >= S(REGLES.premier_sang.frais));
        if (!frais) continue;
        const x = w.x - w.r * 0.75, y = w.y - w.r * 0.8 + Math.sin(temps * 3 + b.place) * 2;
        ctx.save(); ctx.translate(x, y); ctx.fillStyle = "#e0213f"; ctx.strokeStyle = "#5a0010"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(7, 1, 0, 6); ctx.quadraticCurveTo(-7, 1, 0, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.beginPath(); ctx.arc(-1.5, 0, 1.4, 0, 6.283); ctx.fill(); ctx.restore();
      }
    }
  }
  const jaugeVisible = () => BVB.jauge ?? false;   // retirée partout, mode test compris (demandé) ; BVB.jauge = true dans la console la remet
  function dessinerJauge(b, temps) {   // recharge du pouvoir, autour de la bille
    if (!jaugeVisible()) return;
    const pr = progres(b);
    if (pr != null) {
      const col = couleurPouvoir(b), r = b.r + (a(b, "carapace") ? 12 : 8) + (b.bulle?.la && !cachee("bulle") ? 6 : 0);
      ctx.save(); ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.globalAlpha = pr >= 1 ? 0.6 + 0.4 * Math.sin(temps * 12) : 0.9;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, -Math.PI / 2, -Math.PI / 2 + pr * 6.283); ctx.stroke();
      ctx.restore();
    }
  }
  function dessinerCheminee(s, b, i, temps) {   // Balle puante : la cheminée suit l'arrière de la bille
    const et = s.pot[i], actif = b.puanteFin > b.t; et.a = tourner(et.a, Math.atan2(-b.vy, -b.vx), Math.min(1, Math.max(0, temps - et.t) * 13)); et.t = temps;
    const repos = V(b, "puante", "emission") / V(b, "puante", "periode");   // la recharge continue pendant le jet : le hublot remonte ensuite
    BVB.puante?.cheminee(ctx, b, et.a, borne01(actif ? (b.puanteFin - b.t) / S(V(b, "puante", "emission")) : b.nbDecl ? (b.charge - repos) / (1 - repos) : b.charge), temps, actif);
  }
  function derriere(s, b, i, n, temps) {
    if (b.pouvoir === "puante") dessinerCheminee(s, b, i, temps);
    if (b.pouvoir === "roulette" && vivant(b)) BVB.roulette.dessiner(ctx, b, temps);
    if (b.pouvoir === "joker") BVB.joker.charger();   // les cartes sont prêtes avant la première main
    if (b.main) BVB.joker.main(ctx, b, SIM.T(b), temps);
    if (b.pouvoir === "chrono") BVB.chrono?.derriere(ctx, b, s.cle[i], nv(b, "chrono"), temps, remonteTemps(s.bs, b));
    if (b.pouvoir === "ange" && vivant(b)) {
      const st = s.ange?.[i];
      if (st && BVB.ange.pret()) { BVB.ange.maj(st, b, temps); dessinerJauge(b, temps); BVB.ange.arriere(ctx, b, st, nv(b, "ange"), temps, ecrasement(s, b, i)); }
      else { dessinerAiles(b, i, s, temps); if (nv(b, "ange") === 3) dessinerAnneauxAnge(b, temps, false); }
    }
    if (b.pouvoir === "parasite") { BVB.parasite?.pret(); BVB.parasite?.pretRuche(); }   // charge les images avant le premier choc
    if (b.pouvoir === "ballon") BVB.ballon?.ficelle(ctx, b, s.noeuds[i], temps, nv(b, "ballon"), b.vidangeFin > b.t);
    if (b.pouvoir === "onde") dessinerOndeRepos(b, temps);
    if (b.pouvoir === "samourai") dessinerKatana(b, temps);
    if (b.chargeFin > b.t) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.55; const t2 = b.r * 1.9; ctx.drawImage(BVB.halo("#ff4a2e"), b.x - t2, b.y - t2, t2 * 2, t2 * 2); ctx.restore(); }
    if (b.brulure?.fin > b.t) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.4; const t2 = b.r * 1.7; ctx.drawImage(BVB.halo("#ff8a2e"), b.x - t2, b.y - t2, t2 * 2, t2 * 2); ctx.restore(); }
    if (b.pouvoir === "feu" || b.pouvoir === "glace") BVB.dragon?.derriere(ctx, b, b.pouvoir, nv(b, b.pouvoir), temps);
    if (a(b, "pics")) cristauxPics(b, temps);
    if (a(b, "champ")) dessinerChamp(s, b, i, temps, s === vitrine ? 0 : TAILLE);
    if (b.pouvoir === "teleporteur" && b.telePrepa > b.t) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.6; const t2 = b.r * 2.1; ctx.drawImage(BVB.halo(VIOLET), b.x - t2, b.y - t2, t2 * 2, t2 * 2); ctx.restore(); }
    const rg = rageNiv(b);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const pulse = 0.5 + 0.5 * Math.sin(temps * 3);
    if (rg > 0) { const t = b.r * (1.7 + rg * 0.08) * (1 + 0.05 * Math.sin(temps * 12)); ctx.globalAlpha = 0.22 + rg * 0.06; ctx.drawImage(BVB.halo("#ff3b2e"), b.x - t, b.y - t, t * 2, t * 2); }
    if (a(b, "carapace")) { const t = b.r * 1.7; ctx.globalAlpha = 0.14 + 0.12 * pulse; ctx.drawImage(BVB.halo("#6ef0dc"), b.x - t, b.y - t, t * 2, t * 2); }
    if (b.poison?.fin > b.t || Object.keys(b.puantes || {}).length) { const t = b.r * 1.8; ctx.globalAlpha = 0.4 + 0.15 * Math.sin(temps * 8); ctx.drawImage(BVB.halo(b.poison?.carte === "poseidon" ? "#8f63ee" : "#3ee08f"), b.x - t, b.y - t, t * 2, t * 2); }
    if (s.elec[i] > 0 || b.paraFin > b.t) { const t = b.r * 2; ctx.globalAlpha = Math.min(1, Math.max(s.elec[i] * 2, b.paraFin > b.t ? 0.6 : 0)); ctx.drawImage(BVB.halo("#6fd0ff"), b.x - t, b.y - t, t * 2, t * 2); }
    ctx.restore();
    if (a(b, "epines")) {   // couronne d'épines qui tourne avec la boule
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(s.rot[i]);
      for (let k = 0; k < 12; k++) {
        ctx.rotate(Math.PI / 6);
        ctx.fillStyle = "rgba(240,240,248,.9)"; ctx.strokeStyle = COULEURS[i].bord; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(b.r - 3, -5); ctx.lineTo(b.r + 8.5, 0); ctx.lineTo(b.r - 3, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }
  // Tourne un angle vers un autre par le plus court chemin.
  function tourner(de, vers, f) { let d = vers - de; d = Math.atan2(Math.sin(d), Math.cos(d)); return de + d * Math.min(1, f); }
  function dessinerCanon(b, ang, recul, place, petit = 1) {
    if (BVB.canon?.pret()) return BVB.canon.dessiner(ctx, b, ang, recul, place, nv(b, "canon"));   // sprites ; sinon, dessin de secours
    const c = COULEURS[place], L = CANON_LONG * petit, rc = recul > 0 ? Math.sin(recul * Math.PI) * 8 : 0;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.scale(1, petit);
    const x0 = b.r - 6 - rc, x1 = b.r + L - rc;
    const g = ctx.createLinearGradient(0, -13, 0, 13); g.addColorStop(0, "#b8bdd8"); g.addColorStop(0.3, "#4a4f6c"); g.addColorStop(0.75, "#1c1f33"); g.addColorStop(1, "#0d0e1a");
    ctx.fillStyle = g; ctx.strokeStyle = "#07080f"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, -13); ctx.lineTo(x1 - 6, -9); ctx.lineTo(x1 - 6, 9); ctx.lineTo(x0, 13); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#2b2f48";
    for (const f of [0.35, 0.65]) { const x = x0 + (x1 - x0) * f, h = 13 - 4 * f + 1.5; ctx.beginPath(); ctx.roundRect(x - 2.5, -h, 5, h * 2, 2); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = c.fond; ctx.beginPath(); ctx.roundRect(x1 - 8, -12, 10, 24, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#04050a"; ctx.beginPath(); ctx.ellipse(x1 + 1, 0, 3, 7, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = c.bord; ctx.beginPath(); ctx.arc(b.r - 6, 0, 14, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#c9cde4"; ctx.beginPath(); ctx.arc(b.r - 6, 0, 4.5, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function devant(s, b, i, n, temps) {
    if (a(b, "canon")) {
      const niv = nv(b, "canon");
      if (niv === 1) dessinerCanon(b, s.canonAng[i], s.recul[i], i);
      else for (let k = 0; k < (niv === 3 ? 8 : 4); k++) dessinerCanon(b, k * (niv === 3 ? Math.PI / 4 : Math.PI / 2), s.recul[i], i, niv === 3 && k % 2 ? 0.6 : 0.75);
    }
    if (a(b, "missile")) { const nb = V(b, "missile", "nombre"); for (let k = 0; k < nb; k++) dessinerLanceur(b, s.canonAng[i] + (nb > 1 ? (k - (nb - 1) / 2) * 0.45 : 0), s.recul[i], i); }
    if (a(b, "taureau")) dessinerCornes(b, temps);
    if (b.pouvoir === "feu" || b.pouvoir === "glace") BVB.dragon?.devant(ctx, b, b.pouvoir, nv(b, b.pouvoir), temps);
    if (b.pouvoir === "chrono") BVB.chrono?.chapeau(ctx, b, temps);
    if (b.pouvoir === "roi" && BVB.roi?.pret()) BVB.roi.couronne(ctx, b, temps, nv(b, "roi"));
    if (b.pouvoir === "poseidon") dessinerPoseidon(s, b, temps);
    if (b.pouvoir === "ange") {
      const niv = nv(b, "ange"), st = s.ange?.[i], sprites = !!st && BVB.ange.pret();
      if (!sprites) { if (niv === 3) dessinerAnneauxAnge(b, temps, true); dessinerAureole(b, temps); }
      if (sprites && niv < 2) BVB.ange.avant(ctx, b, st, niv, temps, ecrasement(s, b, i));
      if (niv >= 2) {
        const cible = b.faisceaux?.length ? s.bs[b.faisceaux[0].cible] : null;   // les rayons sont dessinés par-dessus les billes (dessinerDessus)
        const o = sprites ? BVB.ange.oeilHaut(b, st) : null, ox = o ? o[0] : b.x, oy = o ? o[1] : b.y - b.r - 14 * b.r / 52;
        if (sprites) BVB.ange.avant(ctx, b, st, niv, temps, ecrasement(s, b, i));
        else {
          dessinerOeilAnge(ox, oy, 11 * b.r / 52, cible, temps);
          if (niv === 3) for (const [dx, dy] of YEUX_ANGE) dessinerOeilAnge(b.x + dx * b.r * 0.92, b.y + dy * b.r * 0.92, 7 * b.r / 52, cible, temps);
        }
      }
    }
    if (b.pouvoir === "oeil") dessinerOeil(s, b, temps);
    if (b.parasites?.length) BVB.parasite?.larves(ctx, b, temps);
    if (b.brulure?.fin > b.t) { ctx.save(); ctx.fillStyle = `rgba(255,120,40,${0.22 + 0.1 * Math.sin(temps * 14)})`; ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 2, 0, 6.283); ctx.fill(); ctx.restore(); }
    if (b.gelFin > b.t) dessinerGele(b);
    ctx.save();
    if (b.poison?.fin > b.t || Object.keys(b.puantes || {}).length) {
      const encre = b.poison?.carte === "poseidon"; ctx.fillStyle = `rgba(${encre ? "122,70,224" : "62,224,143"},${(encre ? 0.22 : 0.34) + (encre ? 0.08 : 0.12) * Math.sin(temps * 8)})`; ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 2, 0, 6.283); ctx.fill();
      ctx.strokeStyle = encre ? "#a67bff" : "#58ff9e"; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); ctx.lineDashOffset = -temps * 30; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 4, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "20px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("☠️", b.x + b.r * 0.72, b.y - b.r * 0.72);
    }
    if (a(b, "carapace")) {   // bouclier hexagonal, qui brille doucement et s'allume quand il encaisse
      const f = Math.max(s.bouclier[i], 0.4 + 0.25 * (0.5 + 0.5 * Math.sin(temps * 3)));
      ctx.strokeStyle = `rgba(110,240,220,${0.32 + 0.5 * f})`; ctx.lineWidth = 2.2 + f * 2;
      ctx.beginPath(); for (let k = 0; k <= 6; k++) { const an = k * Math.PI / 3 + Math.PI / 6, r = b.r + 6 + f * 4; ctx[k ? "lineTo" : "moveTo"](b.x + Math.cos(an) * r, b.y + Math.sin(an) * r); } ctx.stroke();
      if (f > 0) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = f * 0.35; const t = b.r * 1.9; ctx.drawImage(BVB.halo("#6ef0dc"), b.x - t, b.y - t, t * 2, t * 2); }
    }
    ctx.restore();
    if (b.saigne?.fin > b.t && !cachee(b.saigne.carte)) { ctx.save(); ctx.fillStyle = `rgba(200,10,40,${0.18 + 0.08 * Math.sin(temps * 10)})`; ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 2, 0, 6.283); ctx.fill(); ctx.restore(); }
    dessinerPassifs(s, b, i, temps);
    if (!(b.pouvoir === "ange" && s.ange?.[i] && BVB.ange.pret())) dessinerJauge(b, temps);   // celle de l'Ange est tout au fond, derrière ses ailes (derriere)
    if (b.pouvoir === "ange" && s.ange?.[i] && BVB.ange.pret()) BVB.ange.devantTout(ctx, b, s.ange[i], nv(b, "ange"), temps, ecrasement(s, b, i));
    if (b.pouvoir === "samourai") dessinerChapeau(b, temps);   // après la jauge : elle passe derrière le chapeau
  }
  // Par-dessus toutes les billes : rayon de l'Ange, gardes du Roi, gouttes de Premier sang
  function dessinerDessus(s, b, n, temps) {
    if (b.pouvoir === "ange") {
      dessinerRayonAnge(s, b, temps);
    }
    if (b.pouvoir === "roi" && BVB.roi?.pret()) BVB.roi.armee(ctx, b, temps, nv(b, "roi"));
    if (b.pouvoir === "roulette") BVB.roulette.numero(ctx, b);
    if (b.pouvoir === "trou_noir" && b.attireFin > b.t) dessinerCoeurNoir(s, b, temps);
    if (b.main) BVB.joker.nom(ctx, b, SIM.T(b), temps);
    if (a(b, "premier_sang")) dessinerPremierSang(s, b, temps);
  }

  // Vitrine du draft : ta bille en grand, immobile, avec l'effet de chaque carte (celles choisies + celle regardée), à leur niveau.
  const VT = 380, VC = VT / 2;   // la vitrine a ses propres unités : 380 × 380, bille au centre
  const BOUT_V = [0, 0];
  function boutVitrine(b, cx, cy) { const a2 = b.faisceaux?.[0]?.visee ?? 0; BOUT_V[0] = cx + Math.cos(a2) * VT; BOUT_V[1] = cy + Math.sin(a2) * VT; return BOUT_V; }
  let vitrine = null;
  const billeSeule = (cartes, niveaux, x = 100, y = 100) => SIM.creer({ joueurs: [{ place: 0, cartes, niveaux, depart: { x, y, dx: 0, dy: -1 } }] })[0];
  function creerVitrine(m, cartes, niveaux, cle) {
    const b = billeSeule(cartes, niveaux, VC, VC), pl = m.place, R = Math.round(SIM.rayonDe(cartes, niveaux) * (b.jetEau || b.pendules ? 1.12 : b.pouvoir === "chrono" ? 1.08 : b.chaineA != null ? (b.charge == null ? 1.04 : 0.76) : b.epeeDans || b.batteA != null ? 1.12 : b.pouvoir === "feu" || b.pouvoir === "glace" ? 1.15 : 1.45));   // Poséidon niveau 2, Pendule du chaos, Épée et Prisonnier : plus petit, pour laisser la place aux bras
    b.place = pl; b.proprio = pl; b.r = b.r0 = R; b.pv = 45; b.pvmax = 100; b.x = VC; b.y = VC; b.vx = 0; b.vy = -1; b.t = 0;
    const etat = etatAffiche([b, b, b, b].map((x, i) => (i === pl ? b : { place: i, cartes: [], niv: {}, pv: 0, r: 1, x: -999, y: -999, vx: 0, vy: 0, t: 0 })), { cle, t: 0, minuteurs: {}, bombes: [], missiles: [], balles: [], bombesP: [], vise: -0.6, tAng: -0.5, tRecul: 0, b, pl, R });
    etat.bs.n = 0; etat.bs.cote = VC * 2; etat.bs.alea = Math.random; etat.bs.cd = {}; etat.bs.ev = []; etat.bs.tourelles = []; etat.bs.projs = []; etat.bs.nuages = [];
    return etat;
  }
  function majVitrine(dt) {
    const cv = $("#bvb-apercu"), m = moi(), p = jeu.partie;
    if (!cv || m.place == null || !cv.offsetParent) return;
    const { cartes, niveaux } = tenueMoi(p, m), cle = `${m.id}:${cartes.join(",")}:${niveaux.join(",")}`;
    if (!vitrine || vitrine.cle !== cle) vitrine = creerVitrine(m, cartes, niveaux, cle);
    animerVitrine(vitrine, cv, m, dt);
  }
  // Ma bille pendant un choix : mes cartes, avec celle que je regarde.
  function tenueMoi(p, m) {
    // Draft : les cartes prises + celle regardée. Entre les manches : toutes ses cartes, + le passif regardé, ou + 1 niveau sur la carte regardée.
    const choix = p?.statut === "choix", amel = !p?.mode_test && aDeja(m, survol || selection), vu = m.choix_fait ? null : survol || selection;
    const mes = choix ? m.cartes || [] : (m.cartes || []).slice(0, 3);
    let cartes = mes, niveaux = mes.map((c, i) => Math.max(1, Math.min(3, +(m.niveaux || [])[i] || 1)));
    if (vu && amel) { const i = mes.indexOf(vu); if (i >= 0) niveaux = niveaux.map((n, k) => (k === i ? Math.min(3, n + 1) : n)); }
    else if (vu && (choix || prises(m) < 3) && !mes.includes(vu)) { cartes = [...mes, vu]; niveaux = [...niveaux, p?.mode_test ? niveauTest : 1]; }
    return { cartes, niveaux };
  }
  // Nouvelle présentation (da.css) : pendant un choix, chaque bille est sous sa plaque. La mienne en direct ;
  // celles des adversaires comme à la manche d'avant (nues à la première), jamais ce qu'ils sont en train de choisir.
  let cotes = [];
  const nombre = (x) => (x > 0 && x < 1 ? (Math.ceil(x * 10) / 10).toString().replace(".", ",") : String(Math.round(x)));
  function statsHTML(p, place, tenue) {   // la bille (PV, choc, vitesse), puis d'où sont venus ses dégâts à la manche d'avant
    const b = billeSeule(tenue.cartes, tenue.niveaux), st = statsDe(p, place), choc = SIM.chocDe(b) + (a(b, "epines") ? V(b, "epines", "bonus") : 0);
    const base = `<div class="bvb-stats-base"><span><b>${Math.round(b.pvmax + SIM.pvDepart(nbJoueurs(p)) - SIM.pvDepart(1))}</b>PV</span><span><b>${(Math.round(choc * 10) / 10).toString().replace(".", ",")}</b>par choc</span><span><b>${Math.round(b.vitesse / SIM.VITESSE * 100)} %</b>vitesse</span></div>`;
    if (!st) return `${base}<p>${p.statut === "choix" ? "Pas de stats pour la manche d'avant." : "Les dégâts s'affichent après le premier combat."}</p>`;
    const l = Object.entries(st.det).filter(([id, x]) => x > 0.05 && (id === "choc" || BVB.CARTES[id])).sort((x, y) => y[1] - x[1]), max = l[0]?.[1] || 1;
    return `${base}<h3><span>Dégâts, manche ${statsManche.manche}</span><b>${nombre(st.inflige)}</b></h3><ul>${l.map(([id, x]) => { const c = BVB.CARTES[id];
      return `<li><span>${id === "choc" ? "💥 Chocs" : `${symbole(id)} ${esc(c.nom)}`}</span><b>${nombre(x)}</b><i style="width:${(x / max * 100).toFixed(1)}%"></i></li>`; }).join("")}</ul>` +
      `<p>Encaissés : <b>${nombre(st.subi)}</b>${st.soin >= 0.5 ? ` · Soignés : <b>${nombre(st.soin)}</b>` : ""}</p>`;
  }
  function majCotes(p, dt) {
    const zone = $("#bvb-cotes"), ps = places(p), cle0 = `${p.id}:${ps.join()}`;
    if (!zone || !document.documentElement.hasAttribute("data-bvb-da")) return;
    if (zone.dataset.cle !== cle0) { zone.dataset.cle = cle0; cotes = []; zone.innerHTML = ps.map((pl) => `<div class="bvb-cote" data-b="${pl}"><div class="bvb-cote-bille"><canvas aria-hidden="true"></canvas></div><div class="bvb-stats"></div></div>`).join(""); }
    const els = zone.children; if (!els[0]?.offsetParent) return;
    const garde = vitrine;
    try {
      ps.forEach((pl, i) => {
        const j = joueurPlace(p, pl), mien = j.id === jeu.moi?.id, tenue = mien ? tenueMoi(p, moi()) : tenueAvant(p, j);
        const cle = `${j.id}:${tenue.cartes.join(",")}:${tenue.niveaux.join(",")}`, cv = els[i].firstChild.firstChild;
        if (cotes[i]?.cle !== cle) {
          const v = cotes[i] = creerVitrine(j, tenue.cartes, tenue.niveaux, cle); v.muet = true;
          cv.style.transform = `scale(${Math.max(0.9, Math.min(1.2, 66 / v.R)).toFixed(3)})`;
        }
        const cs = `${cle}:${p.statut}:${p.manche}`;
        if (els[i].dataset.cs !== cs) { els[i].dataset.cs = cs; els[i].lastChild.innerHTML = statsHTML(p, pl, tenue); }
        vitrine = cotes[i]; animerVitrine(cotes[i], cv, j, dt);
      });
    } finally { vitrine = garde; }
  }
  // Avance la vitrine v de dt et la dessine dans cv (dessin = false : seulement le temps qui passe).
  function animerVitrine(v, cv, m, dt, dessin = true) {
    cadrer({ taille: 640 });   // la vitrine est réglée pour le petit terrain
    const fx = v.fx, b = v.b, pl = v.pl, R = v.R, cx = VC, cy = VC, R0 = Math.random;
    v.t += dt; b.t = v.t / PAS; v.bs.n = Math.floor(b.t);
    const a1 = (id) => a(b, id), id = b.pouvoir;
    const chaque = (cle2, sec, f) => { v.minuteurs[cle2] ??= sec * 0.35; v.minuteurs[cle2] -= dt; if (v.minuteurs[cle2] <= 0) { v.minuteurs[cle2] = sec; f(); } };
    const bord = (ang, d = 0) => [cx + Math.cos(ang) * (R + d), cy + Math.sin(ang) * (R + d)];
    const cycle = (sec, actif) => { const T2 = S(sec), ph = b.t % T2; return ph < S(actif) ? b.t + S(actif) - ph : -1; };   // vrai pendant « actif » secondes toutes les « sec »
    // --- état de la bille pour les dessins du combat
    if (b.charge != null) b.charge = id === "ballon" ? b.charge : (v.t / (id ? V(b, id, "periode") || 4 : 4)) % 1;
    if (b.pendules) for (let k = 0, m = Math.min(12, Math.round(dt / PAS)); k < m; k++) b.pendules.forEach((q, i) => SIM.majPendule(v.bs, b, q, i));
    b.attireFin = a1("trou_noir") ? cycle(4, 2.5) : -1;
    b.chargeFin = a1("taureau") ? cycle(3, 0.7) : -1;
    b.blastFin = a1("blast") ? cycle(4.5, 2) : -1;
    if (a1("blast")) for (let k = 0; k < V(b, "blast", "rayons"); k++) { const an = angleBlast(b, k), ox = cx + Math.cos(an) * (R + 20), oy = cy + Math.sin(an) * (R + 20); b["segs" + k] = [{ x1: ox, y1: oy, x2: cx + Math.cos(an) * VT, y2: cy + Math.sin(an) * VT, proprio: pl }]; }
    b.champFin = a1("champ") ? b.t + 10 : -1;   // toujours allumé
    if (id === "epee") b.epeeA += V(b, "epee", "tour") * dt;
    if (id === "batte") b.batteA += V(b, "batte", "tour") * dt;
    if (id === "prisonnier") { b.vitrine = true; b.chaineA += REGLES.prisonnier.tour * dt; }
    if (id === "roulette") {   // carte : la petite bille court, tombe sur le 16, et le numéro s'affiche
      const tm = v.t % 4.2; b.roul = { cases: [4], gagne: 4, vaut: 16, n: b.t - (tm > 2.6 ? tm - 2.6 : tm) * 240, avant: { vaut: 16, n: b.t - (tm + 1.6) * 240 } }; b.pret = tm > 2.6; b.charge = Math.min(1, tm / 2.6);
    }
    if (id === "joker") {   // carte : cinq cartes tirées une par une, un double qui sort et se dore, puis elles partent
      const J = SIM.REGLES.joker, tm = v.t % 3.4, H = v.mainJ ||= { cartes: [3, 6, 4, 3, 7].map((x, i) => ({ v: x, s: [1, 0, 3, 2, 1][i], vaut: x, m: x === 3 ? 2 : 1, somme: x === 3 ? 6 : x, ne: i * J.tire })), a: -Math.PI / 2, montre: null, t: 0 };
      H.t = tm; H.montre = tm > 1.1 ? 1.1 : null; b.main = tm < 2.4 ? H : null;
      if (tm < 2.4) v.lanceesJ = null; else { v.lanceesJ ||= H.cartes.map((q, i) => ({ v: q.v, s: q.s, vaut: q.v, m: q.m, r: 15 * SIM.T(b), vx: Math.cos(H.a + (i - 2) * 0.3) * 330, vy: Math.sin(H.a + (i - 2) * 0.3) * 330, x: cx + Math.cos(H.a + (i - 2) * J.ecart) * (b.r + 16), y: cy + Math.sin(H.a + (i - 2) * J.ecart) * (b.r + 16) })); for (const q of v.lanceesJ) { q.x += q.vx * dt; q.y += q.vy * dt; } }
    }
    if (id === "miroir") {   // carte : les copies de verre sortent de la bille, rebondissent sur les bords et se brisent
      const l = (v.reflets ||= []), T0 = 2.6, r0 = 32 * SIM.T(b), n = V(b, id, "nombre");
      chaque("reflets", T0, () => { l.length = 0; const a0 = v.reflets.lance ? R0() * 6.283 : -0.55; v.reflets.lance = 1; for (let i = 0; i < n; i++) { const an = a0 + i * 6.283 / n; l.push({ x: cx + Math.cos(an) * R * 0.6, y: cy + Math.sin(an) * R * 0.6, vx: Math.cos(an) * 260, vy: Math.sin(an) * 260, r: r0, place: pl, reste: S(1.9) }); } fx.anneau(cx, cy, R, R + 34, 0.3, 4, "#dff6ff"); });
      const zone = VT * 0.42 * (ZOOM.miroir / 145);
      for (const q of l) { if (q.reste <= 0) continue; q.x += q.vx * dt; q.y += q.vy * dt; q.reste -= dt / PAS; if (Math.abs(q.x - cx) > zone) q.vx = -Math.abs(q.vx) * Math.sign(q.x - cx); if (Math.abs(q.y - cy) > zone) q.vy = -Math.abs(q.vy) * Math.sign(q.y - cy); if (q.reste <= 0) briserReflet(fx, q.x, q.y, COULEURS[pl].bille, 0.9); }
    }
    if (id === "teleporteur") b.telePrepa = cycle(3, 0.6);
    if (id === "chrono") {   // un cadran sous la bille : un tour, le retour en arrière au niveau 3, puis il sonne
      const q = (v.cad ||= { id: 1, place: pl, x: 320, y: 60, r: 56, etat: "tourne", t: 0, vie: 0, sonne: null }), T1 = V(b, "chrono", "tour"), T2 = nv(b, "chrono") === 3 ? REGLES.chrono.remonte : 0, ph = v.t % (T1 + T2 + 1.2);
      q.vie = S(ph); q.etat = ph < T1 ? "tourne" : ph < T1 + T2 ? "remonte" : "fini"; q.t = S(ph < T1 ? ph : ph < T1 + T2 ? ph - T1 : ph - T1 - T2); q.sonne = q.etat === "fini" ? S(T1 + T2) : null; v.bs.cadrans = q.etat === "remonte" ? (v.cads ||= [q]) : null;
    }
    if (id === "ballon") { const ph = (v.t % 6) / 6; if (ph < 0.75) { b.gonfle = ph / 0.75; b.vidangeFin = -1; } else { b.gonfle = 1 - (ph - 0.75) / 0.25; b.vidangeFin = b.t + 10; } b.charge = b.vidangeFin > b.t ? 1 : b.gonfle; b.r = R * (1 + REGLES.ballon.gonfle * b.gonfle * 0.6); }
    if (id === "samourai") { chaque("katana", 1.1, () => { b.katana = b.t; b.katanaA = -2.4 + R0() * 1.6; v.sam?.evenement({ quoi: "katana", place: pl, ang: b.katanaA }, v.bs); }); v.sam?.maj(dt, v.bs); if (nv(b, "samourai") === 2) b.tornadeFin = cycle(5, 1.5); }
    if (id === "roi") BVB.roi?.vitrine(dt, b, cx, cy, R, v.t);
    if (id === "poseidon") { v.po ??= BVB.harponneur?.etat(); const h = b.harpon, ph = v.t % 2.6; h.etat = ph > 1.9 && ph < 2.25 ? "arme" : "pret"; h.ang = b.jetEau ? -0.9 : -1.2; if (b.jetEau) { const j = b.jetEau, q = v.t % 5.2, avant = j.etat; h.etat = "pret"; j.etat = q > 2.6 && q < 2.9 ? "vise" : q >= 2.9 && q < 4.1 ? "tire" : "attend"; j.ang = -2.62 - 0.62 * borne01((q - 2.6) / 0.3); j.long = VT; if (avant === "tire" && j.etat === "attend") v.po?.evenement({ quoi: "jetFin", place: pl }, v.bs, () => {}); if (j.etat === "tire" && avant !== "tire") v.po?.evenement({ quoi: "jetTire", place: pl }, v.bs, () => {}); } if (b.encre) {   // la tentacule qui crache son poison
        const e = b.encre, q = v.t % 5.2, avant = e.etat; e.x = -260; e.y = VC + 150; e.etat = q > 0.6 && q < 1.2 ? "elan" : q >= 1.2 && q < 1.62 ? "vol" : "attend";
        if (e.etat !== avant) { e.debut = b.t; if (e.etat === "elan") v.po?.evenement({ quoi: "encreElan", place: pl }, v.bs, () => {}); if (e.etat === "vol") v.po?.evenement({ quoi: "encreLance", place: pl }, v.bs, () => {}); }
      }
      v.po?.maj(dt, v.bs); if (v.po && h.etat === "pret") v.po.b[pl % 4].an = -1.2; }
    if (id === "ange") {   // les lasers en boucle (objets réutilisés à chaque image) ; aux niveaux 2 et 3, les yeux suivent une cible imaginaire qui se promène
      const niv = nv(b, "ange"), R1 = REGLES.ange, duree = R1.charge + R1.tirs[niv - 1], ph = b.t % S(duree + 1.6), l = (v.faisceaux1 ||= Array.from({ length: R1.nombre[niv - 1] }, (_, o) => ({ oeil: niv > 1 ? o : undefined, visee: 0, chargeFin: 0, fin: 0, parti: true, segs: null })));
      const an = -2.2 + Math.sin(v.t * 0.5) * 0.9, an2 = -0.7 + Math.sin(v.t * 0.9) * 1.1, tx = cx + Math.cos(an2) * VC * 0.92, ty = cy + Math.sin(an2) * VC * 0.92;
      for (const f of l) { const o = R1.yeux[f.oeil]; f.visee = o ? Math.atan2(ty - cy - o[1] * b.r, tx - cx - o[0] * b.r) : an; f.chargeFin = b.t - ph + S(R1.charge); f.fin = b.t - ph + S(duree); }
      b.faisceaux = ph < S(duree) ? l : (v.faisceaux0 ||= []);
      if (BVB.rayonAnge) BVB.rayonAnge.particules(fx, b, v.ange?.[pl], dt, boutVitrine(b, cx, cy), VT, null);
    }
    if (id === "onde") chaque("onde", 2.2, () => effet(v, { quoi: "onde", place: pl, x: cx, y: cy, rayon: 170 }));
    if (b.bulle) b.bulle.la = (v.t % 5) < 3.8;
    if (id === "puante") {
      const e = V(b, "puante", "emission"); b.puanteFin = cycle(V(b, "puante", "periode"), e); b.nbDecl = 1;
      if (b.puanteFin > b.t) chaque("puante", 0.1, () => v.bs.nuages.push({ x: cx + (R0() - 0.5) * 8, y: cy + R * REGLES.puante.sortie, reste: S(1.3), vie: S(1.3), r: 34, id: (v.idN = (v.idN || 0) + 1), place: pl }));
    }
    for (const q of v.bs.nuages) { q.reste -= dt / PAS; q.y += 50 * dt; } v.bs.nuages = v.bs.nuages.filter((q) => q.reste > 0);
    v.rot[pl] += dt * 0.6;
    // --- effets qui tournent en boucle
    if (b.attireFin > b.t && R0() < 14 * dt) fx.spirale(pl, R0() * 6.28, R + 80 + R0() * 60, 2.5, R0() < 0.5 ? "#ffcf8a" : COULEURS[pl].fond, -1);
    if (a1("eclair")) {
      if (R0() < 14 * dt) { const an = R0() * 6.28; fx.eclair(bord(an, -4), bord(an + 0.7, 14), "#9fe0ff", 0.09); }
      chaque("eclair", 1.8, () => { const an = R0() * 6.28; fx.eclair(bord(an), [cx + Math.cos(an) * 180, cy + Math.sin(an) * 180], "#6fd0ff", 0.3); v.flashV = 0.5; });
    }
    v.recul[pl] = Math.max(0, v.recul[pl] - dt * 5);
    v.canonAng[pl] = tourner(v.canonAng[pl], v.vise, dt * 6);
    if (a1("canon")) chaque("canon", 1.5, () => {
      const niv = nv(b, "canon"), dirs = niv === 1 ? [v.canonAng[pl]] : Array.from({ length: niv === 3 ? 8 : 4 }, (_, k) => k * (niv === 3 ? Math.PI / 4 : Math.PI / 2));
      for (const an of dirs) { const [x, y] = bord(an, BVB.canon ? BVB.canon.bout(b, niv) - b.r : CANON_LONG); v.bombes.push({ x, y, vx: Math.cos(an) * 230, vy: Math.sin(an) * 230, place: pl, r: 8 * SIM.T(b) }); fx.tir(x, y, Math.cos(an), Math.sin(an), COULEURS[pl].fond); }
      v.recul[pl] = 1; v.vise = v.canonAng[pl] + 1.3 + R0() * 2.2;
    });
    for (const q of v.bombes) { q.x += q.vx * dt; q.y += q.vy * dt; if (Math.hypot(q.x - cx, q.y - cy) > 175) { if (!impact(v, "cannon", { x: q.x, y: q.y, dx: -q.vx, dy: -q.vy, place: pl })) fx.explosion(q.x, q.y, 0.45); q.fin = true; } }
    v.bombes = v.bombes.filter((q) => !q.fin);
    emettrePassifs(fx, b, dt, performance.now() / 1000 % 600);
    if (a1("missile")) chaque("missile", 2, () => {
      const nb = V(b, "missile", "nombre");
      for (let k = 0; k < nb; k++) { const an = v.canonAng[pl] + (nb > 1 ? (k - (nb - 1) / 2) * 0.45 : 0), [x, y] = bord(an, CANON_LONG); v.missiles.push({ x, y, an, vire: (R0() < 0.5 ? -1 : 1) * (1 + R0()) }); fx.tir(x, y, Math.cos(an), Math.sin(an), COULEURS[pl].fond); }
      v.recul[pl] = 1; v.vise = v.canonAng[pl] + 1.5 + R0() * 2;
    });
    for (const q of v.missiles) {
      q.an += q.vire * dt; q.x += Math.cos(q.an) * 210 * dt; q.y += Math.sin(q.an) * 210 * dt;
      if (!BVB.missile?.pret()) fx.feu(q.x - Math.cos(q.an) * 13, q.y - Math.sin(q.an) * 13, -Math.cos(q.an) * 50, -Math.sin(q.an) * 50, 0.2, 6);
      if (Math.hypot(q.x - cx, q.y - cy) > 170) { if (!impact(v, "missile", { x: q.x, y: q.y, dx: Math.cos(q.an), dy: Math.sin(q.an), place: pl })) fx.explosion(q.x, q.y, 0.4); q.fin = true; }
    }
    v.missiles = v.missiles.filter((q) => !q.fin);
    const tx = cx + R + 44, ty = cy + R * 0.7;   // tourelle posée à côté de la bille
    if (a1("tourelle")) {
      v.tRecul2 = Math.max(0, (v.tRecul2 || 0) - dt * 5); v.tVise ??= -0.4; v.tAng2 = tourner(v.tAng2 ?? -0.5, v.tVise, dt * 6);
      chaque("tourelle", 1.3, () => { const an = v.tAng2; v.balles.push({ x: tx + Math.cos(an) * 24, y: ty + Math.sin(an) * 24, vx: Math.cos(an) * 320, vy: Math.sin(an) * 320 }); v.tRecul2 = 1; v.tVise = -2.6 + R0() * 2.4; });
    }
    for (const q of v.balles) { q.x += q.vx * dt; q.y += q.vy * dt; if (q.x < 0 || q.y < 0 || q.x > VT || q.y > VT) q.fin = true; }
    v.balles = v.balles.filter((q) => !q.fin);
    if (a1("bombe")) chaque("bombe", 2.4, () => { for (let k = 0; k < V(b, "bombe", "nombre"); k++) { const an = R0() * 6.28, d = R + 40 + R0() * 30; v.bombesP.push({ x: cx + Math.cos(an) * d, y: cy + Math.sin(an) * d, t0: v.t }); } });
    for (const q of v.bombesP) { q.x = borne(q.x, 20, VT - 20); q.y = borne(q.y, 20, VT - 20); if (v.t - q.t0 > 1.8) { if (!impact(v, "bomb", { x: q.x, y: q.y, rayon: 78, place: pl })) fx.explosion(q.x, q.y, 0.7); q.fin = true; } }
    v.bombesP = v.bombesP.filter((q) => !q.fin);
    if (a1("glace") && R0() < 9 * dt) { const an = R0() * 6.28; fx.point(cx + Math.cos(an) * R * 1.05, cy + Math.sin(an) * R * 1.05, (R0() - 0.5) * 25, 18, 1.2, 2.6, "#bfeaff", { coeur: "#ffffff" }); }
    if (a1("taureau") && b.chargeFin > b.t && R0() < 40 * dt) fx.fumee(cx + (R0() - 0.5) * R, cy + R, (R0() - 0.5) * 60, 60, 0.5, 9, 165);
    if (id === "teleporteur" && b.telePrepa > b.t && R0() < 70 * dt) fx.spirale(pl, R0() * 6.28, R + 30 + R0() * 50, 1.2, R0() < 0.5 ? VIOLET : "#e2c8ff");
    if (id === "ballon" && b.vidangeFin > b.t && R0() < 60 * dt) fx.fumee(cx, cy + b.r + 6, (R0() - 0.5) * 120, 260, 0.35, 7, 225);
    if (a1("carapace")) chaque("carapace", 2.2, () => { v.bouclier[pl] = 1; });
    v.bouclier[pl] = Math.max(0, v.bouclier[pl] - dt * 2.5);
    if (a1("rage")) { const rg = rageNiv(b); if (R0() < (4 + rg * 4) * dt) { const an = R0() * 6.28; fx.feu(cx + Math.cos(an) * R * 0.9, cy + Math.sin(an) * R * 0.9, (R0() - 0.5) * 35, -45, 0.4, 7 + rg * 1.8, ["#ffe066", "#ff7a2e", "#ff2e2e", "#6a0010"]); } }
    if (a1("turbo") && R0() < 40 * dt) { const an = Math.PI * 0.5 + (R0() - 0.5) * 0.5; const [x, y] = bord(an, -6); fx.feu(x, y, Math.cos(an) * 120, Math.sin(an) * 120, 0.32, 12, ["#ffffff", "#9fe8ff", "#3fa9ff", "#2a3cff"]); }
    if (a1("rebond")) chaque("rebond", 1.7, () => { fx.anneau(cx, cy, R, R + 50, 0.4, 4, "#ffc83d"); for (let k = 0; k < 10; k++) { const an = R0() * 6.28; const [x, y] = bord(an, 2); fx.trait(x, y, Math.cos(an) * 300, Math.sin(an) * 300, 0.25, 2.5, "#ffe066"); } });
    if (a1("insaisissable")) chaque("esquive", 2.6, () => { v.esquive[pl] = 1; fx.texte(cx, cy - R - 20, "esquive", "#bfe8ff", { taille: 20, vie: 0.7 }); });
    v.esquive[pl] = Math.max(0, v.esquive[pl] - dt * 2.5);
    if (a1("critique")) chaque("crit", 2.4, () => fx.texte(cx + R * 0.6, cy - R - 10, "CRIT !", "#ffd23d", { taille: 30, vie: 0.8, vy: -40 }));
    if (a1("dernier_souffle")) chaque("souffle", 3.5, () => { v.souffle[pl] = 1; fx.anneau(cx, cy, R, R + 60, 0.5, 5, "#ffffff"); });
    v.souffle[pl] = Math.max(0, v.souffle[pl] - dt * 1.5);
    if (a1("sang_froid")) chaque("sangfroid", 2.8, () => { v.sangFroid[pl] = 1; });
    v.sangFroid[pl] = Math.max(0, v.sangFroid[pl] - dt * 2);
    if (a1("riposte")) chaque("riposte", 2.2, () => { const an = R0() * 6.28; fx.eclair(bord(an), [cx + Math.cos(an) * 175, cy + Math.sin(an) * 175], "#ff4a5e", 0.2); });
    if (a1("glu")) chaque("glu", 2, () => { const an = R0() * 6.28; for (let k = 0; k < 8; k++) fx.point(cx + Math.cos(an) * R, cy + Math.sin(an) * R, Math.cos(an + (R0() - 0.5)) * 120, Math.sin(an + (R0() - 0.5)) * 120, 0.6, 3, "#8ce65a"); });
    fx.maj(dt, () => [cx, cy, R]); v.vfx?.update(dt);
    v.flashV = Math.max(0, (v.flashV || 0) - dt * 3);
    if (!dessin) return;
    // --- dessin (fond transparent)
    const dpr = window.devicePixelRatio || 1, cote = cv.clientWidth || 280;
    if (cv.width !== Math.round(cote * dpr) || cv.height !== cv.width) cv.width = cv.height = Math.round(cote * dpr);
    const c2 = cv.getContext("2d"), k = cv.width / VT;
    canvas = cv; ctx = c2;
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(k, 0, 0, k, 0, 0); BVB.marbre.ecran = k;
      const temps = performance.now() / 1000 % 600, s = v;
      if (id === "oeil") { const Z = b.r * V(b, "oeil", "zone") * 0.5; ctx.save(); ctx.fillStyle = "rgba(255,40,40,.06)"; ctx.beginPath(); ctx.arc(cx, cy, Z, 0, 6.283); ctx.fill(); ctx.restore(); }
      if (id === "chrono" && v.cad) dessinerCadran(v.cad, b);
      if (id === "chrono") BVB.chrono?.aura(ctx, b, V(b, id, "aura") * b.r / SIM.RAYON, temps, nv(b, id));
      if (id === "feu" || id === "glace") {   // les dragons : le bas de la carte est le mur piégé
        const lg = id === "glace", q = (v.piege ||= { x: cx, y: VT, cote: 3, place: pl, n: 7, reste: 1e6, duree: 2e6, longueur: 150, haut: 0 }), l = (v.pieges ||= [q]); q.haut = lg ? [0, 24, 24][nv(b, "glace") - 1] : 0; if (!lg) q.longueur = nv(b, "feu") > 1 ? 150 : 95;
        if (lg) BVB.dragon?.mursGlace(ctx, l, COULEURS, 0, temps);
        { const e = S(REGLES[id].elan), D = S(V(b, id, "souffle")), T2 = e + D + S(2.2), ph = b.t % T2, z = (v.souffle ||= { a: 0, n: 0, debut: 0, fin: 0, long: 0, vue: 150 }); b.souffle = ph < e + D ? z : null; z.n = b.t - ph; z.debut = z.n + e; z.fin = z.debut + D; z.a = nv(b, id) === 3 ? 1.57 + 1.15 * Math.sin(b.t * PAS * 1.7) : Math.floor(b.t / T2) % 2 ? 2.5 : 0.64; z.long = R + Math.min(150, 1400 * (b.t - z.debut) * PAS); if (lg) BVB.dragon?.souffle(ctx, b, temps); else { const l1 = (v.seule ||= [b]); l1[0] = b; BVB.feu?.sol(ctx, v, l1, l, COULEURS, temps); } }
      }
      if (v.bs.nuages.length) dessinerZones({ bs: Object.assign([], { nuages: v.bs.nuages }) }, 0, temps);
      fx.dessinerFumee(ctx); v.vfx?.drawUnder(ctx);
      if (a1("trou_noir")) dessinerTrou(s, b, temps);
      for (const q of v.bombes) dessinerBombe(q, temps);
      if (a1("toile")) {   // fils de toile vers les bords
        ctx.save(); ctx.lineCap = "round";
        for (let k2 = 0; k2 < 7; k2++) {
          const an = k2 * 0.898 + 0.3, x = cx + Math.cos(an) * VT * 0.7, y = cy + Math.sin(an) * VT * 0.7, ox = Math.sin(temps * 1.3 + k2) * 4;
          ctx.strokeStyle = "rgba(235,240,255,.22)"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + cx) / 2 + ox, (y + cy) / 2 - ox, cx, cy); ctx.stroke();
          ctx.strokeStyle = "rgba(250,252,255,.8)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + cx) / 2 + ox, (y + cy) / 2 - ox, cx, cy); ctx.stroke();
        }
        ctx.restore();
      }
      for (const q of v.bombesP) dessinerBombePosee({ x: q.x, y: q.y, x0: cx, y0: cy, place: pl, n: 0, reste: S(1.8 - (v.t - q.t0)), meche: S(1.8), rayon: 60 * SIM.T(b) }, S(v.t - q.t0), temps);
      if (a1("tourelle")) dessinerTourelle(tx, ty, v.tAng2 ?? -0.5, v.tRecul2 || 0, pl, 1, SIM.T(b));
      if (id === "portail") {   // carte : un portail de chaque côté, et la bille qui file de l'un à l'autre
        const L = VT * 0.44 * (ZOOM.portail / 145) + 8;
        dessinerPorte(-Math.PI / 2, cx - L, cy, pl, 1, temps); dessinerPorte(Math.PI / 2, cx + L, cy, pl, 1, temps);
        ctx.save(); ctx.beginPath(); ctx.rect(cx - L, 0, 2 * L, VT); ctx.clip();
        for (let k = 0; k < 6; k++) { const u = ((v.t * 1.1 + 0.12 - k * 0.07) % 1 + 1) % 1 * 2 * L, x = u < L ? cx + u : cx - 2 * L + u; dessinerBoule(x, cy, m, pl, null, 0, 0, b.r * 0.8, null, { alpha: 0.42 - k * 0.065 }); }
        ctx.restore();
      }
      if (id === "joker" && v.lanceesJ) for (const q of v.lanceesJ) BVB.joker.lancee(ctx, q, temps, COULEURS[pl].fond);
      if (id === "miroir" && v.reflets) for (const q of v.reflets) if (q.reste > 0) dessinerReflet(q, m);
      for (const q of v.missiles) dessinerMissile(q.x, q.y, q.an, pl, temps);
      for (const q of v.balles) if (BVB.tourelle?.pret()) BVB.tourelle.balle(ctx, q.x, q.y, Math.atan2(q.vy, q.vx), pl, SIM.T(b)); else { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(BVB.halo(COULEURS[pl].fond), q.x - 14, q.y - 14, 28, 28); ctx.restore(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(q.x, q.y, 3.5, 0, 6.283); ctx.fill(); }
      if (a1("blast") && b.blastFin > b.t) dessinerRayonsBlast(b, temps);
      v.po?.dessous(ctx, v.bs);
      if (id === "prisonnier" && nv(b, id) > 1) BVB.prisonnier?.apercu(ctx, v.t, VC * 2, pl, COULEURS[pl].fond, nv(b, id) === 3);
      if (id === "prisonnier") BVB.prisonnier?.dessiner(ctx, b, COULEURS[pl].fond, temps);
      if (id === "batte") BVB.batte?.dessiner(ctx, b, nv(b, "batte"), COULEURS[pl].fond, temps, SIM.tailleEpee(b));
      if (id === "epee") BVB.epee?.dessiner(ctx, b, nv(b, "epee"), COULEURS[pl].fond, temps, SIM.tailleEpee(b));
      if (b.pendules) BVB.chaos?.dessiner(ctx, b, s.masses[pl], temps, SIM.T(b));
      derriere(s, b, pl, 0, temps);
      if (a1("turbo") || a1("rebond")) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35; const t2 = R * 1.6; ctx.drawImage(BVB.halo(a1("rebond") ? "#ffd23d" : "#3fa9ff"), cx - t2, cy - t2, t2 * 2, t2 * 2); ctx.restore(); }
      if (a1("echo")) { const dx = Math.sin(temps * 1.6) * 14, dy = 10 + Math.cos(temps * 1.6) * 6; dessinerBoule(cx + dx, cy + dy, m, pl, null, 0, 0, b.r, null, { alpha: 0.22 }); }
      const sa = v.ange?.[pl];   // l'Ange tremble et recule : la bille suit ses ailes
      if (!billeAvalee(s, b, m, pl, cx, cy, temps)) dessinerBoule(cx + (sa ? sa.ox * b.r : 0), cy + (sa ? sa.oy * b.r : 0), m, pl, null, v.flashV * 0.4, 0, b.r, ecrasement(s, b, pl), optionsBoule(s, b, pl, temps));
      if (b.pouvoir === "roulette") BVB.roulette.numero(ctx, b);
      if (a1("trou_noir") && b.attireFin > b.t) { b.avale = Math.round((V(b, "trou_noir", "duree") - (b.attireFin - b.t) * PAS) * 6); dessinerCoeurNoir(s, b, temps); }
      if (b.pouvoir === "prisonnier") BVB.prisonnier?.plaques(ctx, b);
      if (b.pouvoir === "samourai") dessinerColere(s, b, temps);
      devant(s, b, pl, 0, temps); s.sam?.dessus(ctx, s.bs);
      if (b.pouvoir === "roi" && BVB.roi?.pret()) BVB.roi.armee(ctx, b, temps, nv(b, "roi"));
      if (b.pouvoir === "ange") dessinerRayonAnge(s, b, temps, boutVitrine(b, cx, cy));
      v.vfx?.drawOver(ctx); fx.dessiner(ctx, () => [cx, cy, R]);
      fx.dessinerTextes(ctx);
    } finally { canvas = canvasJeu; ctx = ctxJeu; }
  }
  // ------------------------------------------------------------ Écran VS : au début de chaque manche, les billes se cognent puis les cartes se révèlent (5 s, une seule fois).
  const VS = { fin: 5000, choc: 800, noms: 1000, cartes: 1150, dernier: 2250, fondu: 260 }, vsVus = new Set();
  let vs = null;
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Seulement si on vient de voir la fin des choix : page rechargée, retard, égalité rejouée, simulation et mode test n'ont pas d'écran.
  function montrerVS(p, avant) {
    if (p.statut !== "placement" || p.local || p.mode_test || !avant || avant.id !== p.id || moi().place == null) return false;
    if (avant.statut !== "draft" && avant.statut !== "choix" && !(classique(p) && avant.manche !== p.manche)) return false;
    const cle = `${p.id}:${p.numero}`, t = jeu.maintenant();
    if (vsVus.has(cle) || document.hidden || new Date(p.fin_phase).getTime() - t < 28000 || t - new Date(p.maj_le ?? t).getTime() > 1500) return false;
    vsVus.add(cle); return true;
  }
  const puceVS = (id, niv, neuf) => { const c = BVB.CARTES[id]; return !c ? "" : `<span class="vs-carte${neuf ? " neuf" : ""}"><span class="vs-puce${c.type ? "" : " pv"}"><i class="dos"></i><i class="face rang-${c.rang ?? 0}"><b>${symbole(id)}</b><span class="vs-etoiles">${ETOILE.repeat(niv)}</span></i></span><small>${esc(c.nom)}</small></span>`; };
  function ouvrirVS(p) {
    fermerVS(true);
    const js = [moi(), ...places(p).map((pl) => joueurPlace(p, pl)).filter((j) => j.id !== jeu.moi.id)], n = js.length, premiere = !classique(p) || (p.manche || 1) <= 1;
    const deco = BVB.mapThemes?.[MAPS[0]]?.decor?.image, image = typeof deco === "function" ? deco(640) : deco;
    const el = document.createElement("div"); el.className = "bvb-vs"; el.dataset.n = n; el.setAttribute("role", "button"); el.tabIndex = 0; el.setAttribute("aria-label", "Écran de début de manche. Touche pour passer.");
    const camps = js.map((j) => {
      const niv = (j.cartes || []).map((c, i) => Math.max(1, Math.min(3, +(j.niveaux || [])[i] || 1))), neufs = premiere ? [] : nouveautes(j).map((d) => d.carte);
      const ordre = (j.cartes || []).map((id, i) => ({ id, niv: niv[i], rang: neufs.indexOf(id) })).sort((x, y) => (x.rang < 0) === (y.rang < 0) ? x.rang - y.rang : x.rang < 0 ? -1 : 1);   // la nouveauté en dernier
      return { j, ordre, html: `<section class="vs-camp" style="--c:${COULEURS[j.place]?.fond || "#888"}"><div class="vs-bille"><canvas></canvas></div><b class="vs-nom">${esc(j.pseudo || "?")}${n > 2 && classique(p) ? ` <em>${scoreDe(j)} pt${scoreDe(j) > 1 ? "s" : ""}</em>` : p.classee && j.elo != null ? ` <em>${+j.elo}</em>` : ""}</b><div class="vs-cartes">${ordre.map((c) => puceVS(c.id, c.niv, c.rang >= 0)).join("")}</div></section>` };
    });
    el.innerHTML = `<div class="vs-fond"${image ? ` style="background-image:url('${image}')"` : ""}></div>` +
      `<div class="vs-camps">${camps.map((c) => c.html).join("")}</div>` +
      (classique(p) ? `<div class="vs-tete">${p.classee ? "🏅 " : ""}Manche ${Math.min(5, p.manche || 1)}${duel(p) && n === 2 ? `<b>${scoreDe(js[0])} – ${scoreDe(js[1])}</b>` : ""}</div>` : "") +
      `<div class="vs-centre"><i></i><b>VS</b></div><div class="vs-passer">Touche pour passer</div>`;
    document.body.appendChild(el);
    const sections = [...el.querySelectorAll(".vs-camp")];
    vs = { el, id: p.id, t: 0, minuteurs: [], billes: camps.map(({ j }, i) => { const cv = sections[i].querySelector("canvas"), niv = (j.cartes || []).map((c, k) => +(j.niveaux || [])[k] || 1), v = creerVitrine(j, j.cartes || [], niv, "vs"); v.muet = true; const taille = Math.max(0.88, Math.min(1.45, 60 / v.R)); cv.style.transform = `scale(${taille.toFixed(3)})`; return { v, cv, j, taille }; }) };   // les billes ont à peu près la même taille, quelle que soit leur tenue
    const s = vs, plus = (ms, f) => s.minuteurs.push(setTimeout(() => { if (vs === s) f(); }, ms));
    el.addEventListener("click", () => fermerVS()); s.touche = (e) => { if (e.key === "Escape" || ((e.key === "Enter" || e.key === " ") && document.activeElement === el)) { e.preventDefault(); fermerVS(); } }; document.addEventListener("keydown", s.touche);
    el.focus({ preventScroll: true });
    plus(VS.fin - VS.fondu, () => fermerVS());
    if (calme() || !el.animate) { el.classList.add("calme"); return; }
    // Les billes arrivent, se touchent au milieu, puis reculent à leur place.
    const cadre = el.getBoundingClientRect(), mx = cadre.width / 2, my = n === 2 ? null : cadre.height / 2, anime = (e, k, o) => e.animate(k, { fill: "both", ...o }), v3 = (x, y, e = "") => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) ${e}`;
    s.billes.forEach(({ v, cv, taille }) => {
      const b = cv.parentElement, r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = mx - cx, dy = (my ?? cy) - cy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const rayon = r.width * v.R * taille / VT * (n === 2 ? 1 : 1.4), tx = dx - ux * rayon, ty = dy - uy * rayon, loin = n === 2 ? cadre.width * 0.25 + r.width * 0.5 : d + r.width * 0.5;
      anime(b, [{ transform: v3(-ux * loin, -uy * loin), easing: "cubic-bezier(.3,.15,.75,.75)" }, { transform: v3(tx, ty), offset: 0.55, easing: "cubic-bezier(.15,.7,.3,1)" }, { transform: v3(-ux * 10, -uy * 10), offset: 0.85, easing: "ease-out" }, { transform: v3(0, 0) }], { duration: VS.choc / 0.55 });
    });
    const centre = el.querySelector(".vs-centre");
    anime(centre.querySelector("i"), [{ transform: "scale(.2)", opacity: 0.55 }, { transform: "scale(1)", opacity: 0 }], { delay: VS.choc, duration: 520, easing: "cubic-bezier(.15,.7,.3,1)", fill: "forwards" });
    anime(centre.querySelector("b"), [{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.12)", opacity: 1, offset: 0.55 }, { transform: "scale(1)", opacity: 1 }], { delay: VS.choc, duration: 320, easing: "ease-out" });
    plus(VS.choc, () => BVB.son("choc", 1));
    // Pseudos, puis les cartes : même rang des deux côtés en même temps. Manche 2 et plus : seules les nouveautés se retournent.
    const visibles = sections.map((x) => [...x.querySelectorAll(".vs-carte")]), aRetourner = visibles.map((l) => (premiere ? l : l.filter((x) => x.classList.contains("neuf")))), max = Math.max(1, ...aRetourner.map((l) => l.length));
    const debut = premiere ? VS.cartes : 1500, pas = Math.min(premiere ? 380 : 420, (VS.dernier - debut) / Math.max(1, max - 1));
    sections.forEach((x, i) => {
      anime(x.querySelector(".vs-nom"), [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { delay: VS.noms - 60, duration: 220, easing: "ease-out" });
      visibles[i].forEach((c) => {
        const k = aRetourner[i].indexOf(c);
        anime(c, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { delay: VS.noms, duration: 220, easing: "ease-out" });
        if (k < 0) return;
        const quand = debut + k * pas;
        anime(c.querySelector(".vs-puce"), [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0) scale(1.1)", offset: 0.75 }, { transform: "rotateY(0) scale(1)" }], { delay: quand, duration: 340, easing: "ease-out" });
        anime(c.querySelector("small"), [{ opacity: 0 }, { opacity: 1 }], { delay: quand + 170, duration: 160 });
      });
    });
    for (let k = 0; k < max; k++) plus(debut + k * pas + 60, () => BVB.son(premiere ? "carte" : "choix", 0.7));
  }
  function fermerVS(net = false) {
    const s = vs; if (!s) return; vs = null;
    s.minuteurs.forEach(clearTimeout); document.removeEventListener("keydown", s.touche);
    if (net || calme() || !s.el.animate) return s.el.remove();
    s.el.style.pointerEvents = "none"; s.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: VS.fondu, fill: "forwards", easing: "ease-in" }).onfinish = () => s.el.remove(); setTimeout(() => s.el.remove(), VS.fondu + 200);
  }
  function majVS(dt) {
    if (jeu.partie?.id !== vs.id || jeu.partie.statut !== "placement") return fermerVS(true);
    const net = vs.el.classList.contains("calme"); if (net && vs.t > 0.6) return;   // animations réduites : les billes ne bougent pas
    vs.t += dt; for (const { v, cv, j } of vs.billes) animerVitrine(v, cv, j, net ? 0 : dt);
  }

  // Images des cartes : la bille du joueur avec le pouvoir, fixe (une photo de la vitrine à un bon moment). Une seule par image affichée,
  // et refaite deux ou trois fois au début, le temps que les dessins et la photo du joueur soient chargés.
  const POSE = { trou_noir: 1.6, miroir: 1.35, portail: 1, joker: 1.6, roulette: 2.9, bombe: 1.5, eclair: 0.66, feu: 0.05, glace: 0.05, puante: 0.9, blast: 0.05 }, POSE_BASE = 0.5,   // le moment de la photo, en secondes
     REPRISES = [0, 900, 3000, 8000];
  let minisVus = 0;
  function majMinis(now) {
    if (now - minisVus < 60) return; minisVus = now;
    const m = { place: 0, ...(jeu.moi || {}), ...(jeu.partie ? moi() : {}) }; m.place ??= 0;
    const qui = `${m.place}:${m.avatar || ""}:${m.pseudo || ""}`;
    for (const cv of document.querySelectorAll("canvas.bvb-mini")) {
      const e = (cv.mini ||= { n: 0, t: 0 }), large = cv.clientWidth;
      if (e.qui !== qui || e.large !== large) { e.qui = qui; e.large = large; e.n = 0; e.t = now; }
      if (!large || e.n >= REPRISES.length || now - e.t < REPRISES[e.n]) continue;
      const z = cv.getBoundingClientRect(); if (z.bottom < -200 || z.top > innerHeight + 200) continue;
      e.n++;
      const id = cv.dataset.mini, garde = vitrine;
      try {
        const v = vitrine = creerVitrine(m, [id], [+cv.dataset.niv || 1], "mini"); v.muet = true; if (id === "blast") v.b.blastA0 = -1.05;   // le Blast pointe toujours en haut à droite
        for (let k = 0, n = Math.round((POSE[id] ?? POSE_BASE) * 30); k < n; k++) animerVitrine(v, cv, m, 1 / 30, false);
        animerVitrine(v, cv, m, 1 / 60);
      } finally { vitrine = garde; }
      return;
    }
  }
  // Bibliothèque : vrai combat de démonstration en boucle, au niveau choisi.
  const POUVOIR_DEMO = { recharge: "missile", echo: "missile", crescendo: "missile", demesure: "blast", prolonge: "blast", deja_pret: "bombe", puissance: "blast", coup_de_jus: "missile", intouchable: "missile" };
  const PV_DEMO = { sursaut: 54, evasion: 29, repousseur: 64, forme_finale: 44, poupee: 8 };   // passifs qui ne se voient qu'avec peu de PV
  function creerDemoCarte(id, niv = 1) {
    const j = jeu.partie ? moi() : {}, me = { ...(jeu.moi || {}), ...j }, c = BVB.CARTES[id];
    const cartes = c?.type === 1 && POUVOIR_DEMO[id] ? [POUVOIR_DEMO[id], id] : [id], niveaux = cartes.map((x) => (x === id ? niv : 1));
    const p = { statut: "combat", taille: 640, debut: new Date(0).toISOString(), joueurs: [
      { id: me.id || "toi", pseudo: me.pseudo || "Toi", avatar: me.avatar, place: 0, cartes, niveaux, depart: { x: 170, y: 430, dx: 0.8, dy: -0.6 } },
      { id: "c1", pseudo: "Cible", test: true, place: 1, cartes: [], depart: { x: 470, y: 200, dx: -0.55, dy: 0.83 } },
      { id: "c2", pseudo: "Cible", test: true, place: 2, cartes: [], depart: { x: 480, y: 500, dx: -0.7, dy: -0.7 } },
    ] };
    const bs = SIM.creer(p);
    if (bs[0].charge != null && bs[0].pouvoir !== "ballon") bs[0].charge = 0.85;   // le pouvoir part vite pour qu'on le voie
    if (id === "rage" || id === "explosion") bs[0].pv = 40;   // la Rage ne se voit que quand on a perdu des PV
    if (id === "ballon") bs[0].gonfle = 0.7;
    if (PV_DEMO[id]) bs[0].pv = PV_DEMO[id];
    return etatAffiche(bs, { id, niv, p, t: 0, muet: true });
  }
  function majDemoCarte(dt) {
    const cv = $("#bvb-modale-canvas");
    if (!demoCarte || !cv) return;
    if (demoCarte.t > 10) demoCarte = creerDemoCarte(demoCarte.id, demoCarte.niv);   // rejoue en boucle
    const s = demoCarte; cadrer(s.p);
    s.t += dt;
    const cible = Math.floor(s.t / PAS);
    while (s.n < cible) {
      const ev = SIM.pas(s.bs); s.n++;
      ev.forEach((e) => { if (e.quoi !== "mort") effet(s, e); });
      s.bs.forEach((b, i) => { const bas = i === 0 && (s.id === "rage" || s.id === "explosion") ? 15 : i === 0 && PV_DEMO[s.id] ? (b.poupee || s.id !== "poupee" ? 6 : 0) : 30; if (b.pv < bas) { b.pv = i === 0 && bas === 15 ? 40 : b.pvmax; } });   // personne ne meurt dans la démo
    }
    emettre(s, dt);
    s.fx.maj(dt, posDe(s)); s.vfx?.update(dt);
    s.flash = s.flash.map((f) => Math.max(0, f - dt * 4));
    s.secousse = Math.max(0, s.secousse * Math.pow(0.004, dt) - dt * 4) * 0.6;
    canvas = cv; ctx = cv.getContext("2d");
    try { dessiner(s.p, performance.now(), s); } finally { canvas = canvasJeu; ctx = ctxJeu; }
  }
  const posDe = (s) => (place) => { const b = s.bs[place]; return b ? [b.x, b.y, b.r] : null; };
  let dernier = performance.now();
  function boucle(now) {
    let dt = Math.min(0.05, (now - dernier) / 1000); dernier = now;
    try {
      if (vs) majVS(dt);
      majDemoCarte(dt); majMinis(now);
      const p = jeu.partie;
      if (p && (p.statut === "draft" || p.statut === "choix")) {
        const t = jeu.maintenant();
        jeu.poser("#bvb-consigne", consigne(p, t)); majVitrine(dt); majCotes(p, dt);
        // Entre deux manches : 4 s pour lire le résultat, puis le choix apparaît. Dans la nouvelle présentation (ordinateur), les cartes sont là tout de suite.
        const zone = $("#bvb-draft"), seul = !grandeDA() && p.statut === "choix" && new Date(p.fin_phase).getTime() - t > 30000 && !!$("#bvb-resultat")?.childElementCount;
        if (zone.classList.contains("resultat-seul") !== seul) zone.classList.toggle("resultat-seul", seul);
      } else vitrine = null;
      if (!labo(p)) BVB.horloge = null;
      if (p && (p.statut === "placement" || p.statut === "combat")) {
        let t = jeu.maintenant();
        tAffiche = t;
        if (labo(p)) {   // temps local : ralenti, pause, image par image
          const s = preparerSim(p), debut = new Date(p.debut).getTime();
          s.horloge ??= (t - debut) / 1000;
          if (s.niveaux) moi().niveaux = s.niveaux;
          if (enPause && !unPas && !redessiner && canvas.clientWidth === coteVu) { requestAnimationFrame(boucle); return; }   // figé : l'image reste telle quelle
          dt = enPause ? (unPas ? 1 / 60 : 0) : dt * vitesse;
          unPas = redessiner = false; coteVu = canvas.clientWidth;
          if (enAttente(p)) s.horloge = -1.5; else s.horloge += dt;
          t = tAffiche = debut + s.horloge * 1000;
          BVB.horloge = () => tAffiche;
          if (enPause) s.secousse = 0;
        }
        if (p.statut === "combat") {
          const s = preparerSim(p);
          avancerSim(p, t);
          emettre(s, dt);
          s.fx.maj(dt, posDe(s)); s.vfx?.update(dt);
          s.flash = s.flash.map((f) => Math.max(0, f - dt * 4));
          s.mort = s.bs.map((b, i) => (b.pv <= 0 ? Math.min(1, s.mort[i] + dt * 5) : 0));
          s.secousse = Math.max(0, s.secousse * Math.pow(0.004, dt) - dt * 4);
          // Compte à rebours : un bip par seconde, puis « GO ! »
          const avant = new Date(p.debut).getTime() - t, c = avant > 0 ? Math.ceil(avant / 1000) : 0;
          if (enAttente(p)) s.compte = null;
          else if (s.compte !== null && c !== s.compte) {
            if (c > 0) BVB.son("bip");
            else { BVB.son("go"); s.fx.anneau(MILIEU, MILIEU, 20, 420, 0.6, 10, "#ffffff"); s.flashEcran = 0.35; }
          }
          if (!enAttente(p)) { if (s.compte === null && avant < -800) s.compte = 0; else s.compte = c; }
          if (s.fini && !s.fete) {   // fin du combat : confettis pour le gagnant
            s.fete = true;
            const vivants = s.bs.filter(vivant), g = vivants.length === 1 ? vivants[0] : null, mp = moi().place;
            setTimeout(() => {
              if (g) for (let k = 0; k < 90; k++) s.fx.confetti(g.x, g.y);
              BVB.son(mp == null || (g && g.place === mp) ? "victoire" : "defaite");
            }, 450);
          }
          majBarres(p, s.bs.map((b) => Math.ceil(Math.max(0, b.pv))), s.bs.map((b) => b.pvmax));
        }
        jeu.poser("#bvb-consigne", consigne(p, t));
        dessiner(p, t);
      }
    } catch (err) { console.error(err); }
    requestAnimationFrame(boucle);
  }
  requestAnimationFrame(boucle);

  // Barre de son : bouton pour couper, curseur pour le volume (retenus d'une visite à l'autre)
  const boutonSon = $("#bvb-son"), curseur = $("#bvb-volume");
  const majBoutonSon = () => {
    const on = BVB.sonActif(), v = BVB.volume();
    boutonSon.textContent = !on ? "🔇" : v < 0.4 ? "🔈" : v < 0.75 ? "🔉" : "🔊";
    boutonSon.title = on ? "Couper le son" : "Remettre le son";
    curseur.value = on ? Math.round(v * 100) : 0;
    curseur.style.setProperty("--v", `${curseur.value}%`);
  };
  boutonSon?.addEventListener("click", () => {
    if (!BVB.sonActif() && BVB.volume() === 0) BVB.reglerVolume(0.6); else BVB.basculerSon();
    majBoutonSon(); BVB.son("choc", 0.8);
  });
  curseur?.addEventListener("input", () => { BVB.reglerVolume(curseur.value / 100); majBoutonSon(); });
  curseur?.addEventListener("change", () => BVB.son("choc", 0.8));   // petit son pour entendre le niveau
  if (boutonSon && curseur) majBoutonSon();

  function tic() { /* l'affichage se fait dans la boucle d'animation */ }

  // ------------------------------------------------------------ Fin
  function renduFin(p) {
    fermerAbandon();
    renduFinClasse(p);
    jeu.poser("#bvb-outils-fin", p.mode_test && p.hote === jeu.moi.id ? `<button type="button" class="bvb-outil" data-outil="salon">← Menu</button>${essai(p) ? `<button type="button" class="bvb-outil" data-outil="retour">🃏 Changer de cartes</button>` : ""}` : "");
    const etiquette = $("#fin-etiquette");
    if (etiquette) etiquette.lastChild.textContent = classique(p) ? "Partie terminée" : "Combat terminé";
    if (classique(p)) return renduFinClassique(p);
    $("#fin-manches").hidden = true;
    const m = moi(), g = p.joueurs.find((j) => j.id === p.gagnant), pv = p.resultat?.pv || [];
    $("#fin-titre").textContent = !g ? "Égalité !" : g.id === jeu.moi.id ? "Victoire ! 🏆" : `${g.pseudo} gagne !`;
    $("#fin-detail").textContent = !g ? "Les dernières boules tombent en même temps." : `Il lui reste ${pv[g.place] ?? "?"} PV.`;
    jeu.poser("#fin-duel", places(p).map((place) => {
      const j = joueurPlace(p, place);
      return `<div class="bvb-siege${j.id === p.gagnant ? " gagnant" : ""}" data-place="${place}">${pastille(j, place)}<b>${esc(j.pseudo || "?")}</b><small>${pv[place] ?? 0} PV</small>${petitesCartes(j.cartes, j.niveaux)}</div>`;
    }).join(`<span class="vs">VS</span>`));
    $("#rejouer").style.display = (p.hote === jeu.moi.id || p.classee) && m.place != null ? "" : "none";
  }

  // Fin d'une partie Classique : le vainqueur de la partie, le score, et les manches une par une.
  function renduFinClassique(p) {
    const m = moi(), partis = (p.partis || []).map((j) => ({ ...j, parti: true }));
    const tous = [...p.joueurs, ...partis].sort((x, y) => (x.parti - y.parti) || scoreDe(y) - scoreDe(x) || (+y.victoires || 0) - (+x.victoires || 0));
    const g = p.joueurs.find((j) => j.id === p.gagnant), d = duel(p);
    $("#fin-titre").textContent = !g ? "Égalité !" : g.id === jeu.moi.id ? "Victoire ! 🏆" : `${g.pseudo} remporte la partie !`;
    const autre = tous.find((j) => j.id !== g?.id);
    $("#fin-detail").textContent = p.raison === "abandon" ? `${partis.map((j) => j.pseudo).join(", ") || "Un joueur"} a quitté la partie.`
      : !g ? "Même nombre de points et de manches gagnées."
      : d ? `${scoreDe(g)} manche${scoreDe(g) > 1 ? "s" : ""} à ${scoreDe(autre)}.` : `${scoreDe(g)} points après 5 manches.`;
    const medaille = ["🥇", "🥈", "🥉"];
    jeu.poser("#fin-duel", tous.map((j, i) => {
      const place = j.place ?? i, v = +j.victoires || 0;
      const info = j.parti ? "a quitté la partie" : d ? `${scoreDe(j)} manche${scoreDe(j) > 1 ? "s" : ""} gagnée${scoreDe(j) > 1 ? "s" : ""}` : `${scoreDe(j)} points · ${v} manche${v > 1 ? "s" : ""} gagnée${v > 1 ? "s" : ""}`;
      return `<div class="bvb-siege${j.id === p.gagnant ? " gagnant" : ""}${j.parti ? " parti" : ""}" data-place="${place}">${!d && !j.parti && medaille[i] ? `<span class="bvb-medaille">${medaille[i]}</span>` : ""}${pastille(j, place)}<b>${esc(j.pseudo || "?")}</b><small>${info}</small>${j.parti ? "" : petitesCartes(j.cartes, j.niveaux)}</div>`;
    }).join(d ? `<span class="vs">VS</span>` : ""));
    // Les manches : qui a gagné chacune (les égalités rejouées sont marquées 🤝).
    const hist = p.historique || [];
    $("#fin-manches").hidden = !hist.length;
    jeu.poser("#fin-manches", `<b>Les manches</b><div class="bvb-fin-liste">${hist.map((h) => {
      if (h.rejouee) return `<span class="bvb-fin-manche rejouee" title="Égalité, manche ${h.manche} rejouée">🤝</span>`;
      const j = joueurPlace(p, h.gagnant);
      return `<span class="bvb-fin-manche" title="Manche ${h.manche} : ${esc(j.pseudo || "?")}"><small>M${h.manche}</small>${pastille(j, h.gagnant)}</span>`;
    }).join("")}</div>`);
    $("#rejouer").style.display = (p.hote === jeu.moi.id || p.classee) && m.place != null ? "" : "none";
  }

  // Tests hors ligne : BG.ballVsBall.apercu(joueur, partie) ; BG.ballVsBall.simuler(partie) = résultat du combat (voir aussi outils/bvb_simulation.mjs).
  BG.ballVsBall = {
    apercu(joueur, partie) { jeu.moi = joueur; jeu.recevoir(partie); },
    evenements(p, sec = 30) { const bs = SIM.creer(p), out = []; for (let n = 1; n <= sec * 240 && !termine(bs); n++) for (const e of SIM.pas(bs)) out.push({ t: n * PAS, ...e }); return out; },
    etat(p, sec) { const bs = SIM.creer(p); for (let n = 1; n <= sec * 240 && !termine(bs); n++) SIM.pas(bs); return bs.map((b) => ({ x: b.x, y: b.y, pv: b.pv, r: b.r })); },
    sim: () => sim,
    // Va directement à un instant du combat en cours (captures d'écran de test).
    avancer(sec) { const p = jeu.partie; if (!p || !sim) return; while (sim.n < sec * 240 && !sim.fini) { const ev = SIM.pas(sim.bs); sim.n++; if (sec * 240 - sim.n < 90) ev.forEach((e) => effet(sim, e)); } },
    simuler: (p) => SIM.simuler(p),
  };
})();
