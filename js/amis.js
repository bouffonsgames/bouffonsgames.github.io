// Amis, présence en ligne et invitations, partagés par toutes les pages.
// À charger après compte.js. Expose BG.amis.
(function () {
  const sb = BG.sb;
  // Racine du site (dossier parent de /js/), pour construire les liens d'invitation.
  const RACINE = new URL("..", document.currentScript.src).href;
  const NOMS_JEUX = { "en-rang": "En rang !", "point-barre": "Qui est le plus ?", "fausse-note": "Fausse Note", "morpion-foot": "Morpion Foot", "roland-gamos": "Roland Gamos", casting: "Casting", undercover: "Undercover", "blind-test": "Blind Test", "plus-ou-moins": "Plus ou moins", gribouille: "Gribouille", "chrono-mots": "Time's Up", "bombe-des-mots": "Jeu de la bombe", "puissance-4": "Puissance 4", "petit-bac": "Petit Bac Express", motus: "Motus", bestioles: "Bestioles", "chaud-bouillant": "Chaud Bouillant", "nom-de-code": "Code Name", "loup-garou": "Loup-garou", telephone: "Gartic Phone", memes: "Jeu des mèmes", "ile-de-fortune": "Monopoly", "bouffon-clash": "Bouffon Clash", "ball-vs-ball": "Ball vs Ball", session: "une session" };
  const EN_LIGNE_MS = 2 * 60 * 1000;

  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());
  const enLigne = (vu) => !!vu && Date.now() - new Date(vu).getTime() < EN_LIGNE_MS;
  const lienPartie = (jeu, code) => jeu === "session" ? `${RACINE}session/?code=${encodeURIComponent(code)}` : `${RACINE}jeux/${jeu}/?code=${encodeURIComponent(code)}`;
  const jeuDeLaPage = () => (location.pathname.match(/\/jeux\/([^/]+)/) || [])[1] || null;

  let moi = null;

  // ------------------------------------------------------------ Données

  async function lister() {
    const { data: liens } = await sb.from("amities").select("demandeur, destinataire, statut, cree_le");
    const autres = [...new Set((liens || []).map((l) => (l.demandeur === moi.id ? l.destinataire : l.demandeur)))];
    const { data: profils } = autres.length
      ? await sb.from("joueurs").select("id, pseudo, vu_le, avatar").in("id", autres) : { data: [] };
    const parId = Object.fromEntries((profils || []).map((p) => [p.id, p]));
    const amis = [], recues = [], envoyees = [];
    for (const l of liens || []) {
      const autreId = l.demandeur === moi.id ? l.destinataire : l.demandeur;
      const p = parId[autreId];
      if (!p) continue;
      const fiche = { id: p.id, pseudo: p.pseudo, enLigne: enLigne(p.vu_le), vu_le: p.vu_le, avatar: p.avatar };
      if (l.statut === "acceptee") amis.push(fiche);
      else if (l.destinataire === moi.id) recues.push(fiche);
      else envoyees.push(fiche);
    }
    amis.sort((a, b) => (b.enLigne - a.enLigne) || a.pseudo.localeCompare(b.pseudo));
    return { amis, recues, envoyees };
  }

  async function chercher(q) {
    const texte = q.trim().replace(/[%_]/g, "");
    if (texte.length < 2) return [];
    const { data } = await sb.from("joueurs").select("id, pseudo, vu_le, avatar").ilike("pseudo", `%${texte}%`).neq("id", moi.id).eq("testeur", false).limit(8);
    return (data || []).map((p) => ({ id: p.id, pseudo: p.pseudo, enLigne: enLigne(p.vu_le) }));
  }

  async function demander(id) {
    // Si l'autre m'a déjà envoyé une demande, on l'accepte directement.
    const { data: inverse } = await sb.from("amities").select("statut").eq("demandeur", id).eq("destinataire", moi.id).maybeSingle();
    if (inverse) return accepter(id);
    const { error } = await sb.from("amities").insert({ demandeur: moi.id, destinataire: id });
    if (error) throw new Error(error.code === "23505" ? "Demande déjà envoyée." : "Impossible d'envoyer la demande.");
  }
  async function accepter(id) {
    const { error } = await sb.from("amities").update({ statut: "acceptee" }).eq("demandeur", id).eq("destinataire", moi.id);
    if (error) throw new Error("Impossible d'accepter.");
  }
  async function retirer(id) {
    await sb.from("amities").delete().eq("demandeur", id).eq("destinataire", moi.id);
    await sb.from("amities").delete().eq("demandeur", moi.id).eq("destinataire", id);
  }
  async function inviter(id, jeu, code) {
    const { error } = await sb.from("invitations").insert({ de: moi.id, a: id, jeu, code });
    if (error) throw new Error("Invitation impossible.");
  }

  // ------------------------------------------------------------ Notifications d'invitation

  function zoneNotifs() {
    let z = document.getElementById("notifs");
    if (!z) { z = document.createElement("div"); z.id = "notifs"; document.body.appendChild(z); }
    return z;
  }

  async function afficherInvitation(inv) {
    if (document.getElementById("inv-" + inv.id)) return;
    // Déjà dans cette partie ? Pas la peine de notifier.
    const pageIci = location.pathname.includes("/session/") ? "session" : jeuDeLaPage();
    if (pageIci === inv.jeu && new URLSearchParams(location.search).get("code") === inv.code) {
      await sb.from("invitations").update({ vue: true }).eq("id", inv.id);
      return;
    }
    const { data: de } = await sb.from("joueurs").select("pseudo").eq("id", inv.de).maybeSingle();
    const carte = document.createElement("div");
    carte.className = "notif";
    carte.id = "inv-" + inv.id;
    carte.innerHTML =
      `<span class="initiale">${initiale(de?.pseudo)}</span>` +
      `<div class="notif-texte"><strong>${echapper(de?.pseudo || "Un ami")}</strong> t'invite à <strong>${echapper(NOMS_JEUX[inv.jeu] || inv.jeu)}</strong>` +
      `<div class="notif-boutons"><a class="notif-oui" href="${echapper(lienPartie(inv.jeu, inv.code))}">Rejoindre</a>` +
      `<button class="notif-non" type="button">Plus tard</button></div></div>`;
    const vue = () => sb.from("invitations").update({ vue: true }).eq("id", inv.id).then(() => {}, () => {});
    carte.querySelector(".notif-oui").addEventListener("click", vue);
    carte.querySelector(".notif-non").addEventListener("click", () => { vue(); carte.remove(); });
    zoneNotifs().appendChild(carte);
  }

  async function ecouterInvitations() {
    const depuis = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { data } = await sb.from("invitations").select("*").eq("a", moi.id).eq("vue", false).gte("cree_le", depuis)
      .order("cree_le", { ascending: false }).limit(3);
    (data || []).reverse().forEach(afficherInvitation);
    // Sujet « amis:<moi> » : mes invitations reçues et les changements de MES amitiés (avant : toutes les amitiés du site).
    BG.direct("amis:" + moi.id, {
      invitations: (e) => afficherInvitation(e.new),
      amities: () => {
        majBadge();
        document.dispatchEvent(new CustomEvent("bg:amis"));
      },
    })
      .subscribe();
  }

  // Pastille sur le lien « Amis » : demandes reçues en attente.
  async function majBadge() {
    const { count } = await sb.from("amities").select("*", { count: "exact", head: true })
      .eq("destinataire", moi.id).eq("statut", "attente");
    document.querySelectorAll('[data-nav="amis"]').forEach((a) => {
      let p = a.querySelector(".pastille-nb");
      if (!count) { p?.remove(); return; }
      if (!p) { p = document.createElement("span"); p.className = "pastille-nb"; a.appendChild(p); }
      p.textContent = count;
    });
  }

  // ------------------------------------------------------------ Bloc « Inviter tes amis » des salons

  const invites = new Set();   // "code:amiId" déjà invités depuis cette page
  const TABLE_JEU = { "en-rang": "er_parties", session: "sessions", "bouffon-clash": "bc_parties", "ball-vs-ball": "bvb_parties", "roland-gamos": "rg_parties", casting: "rg_parties", undercover: "uc_parties", "blind-test": "bt_parties",
    "morpion-foot": "mf_parties", "plus-ou-moins": "pm_parties", gribouille: "gb_parties", "petit-bac": "pb_parties", motus: "mo_parties", bestioles: "bs_parties", "chaud-bouillant": "cb_parties",
    "nom-de-code": "nc_parties", "loup-garou": "lg_parties", telephone: "tl_parties", memes: "me_parties",
    "bombe-des-mots": "bb_parties", "puissance-4": "p4_parties" };

  // Joueurs présents dans le salon (pour proposer de les ajouter en ami, et ne pas inviter ceux qui y sont déjà).
  async function joueursDuSalon(jeu, code) {
    const table = TABLE_JEU[jeu];
    if (!table) return [];
    const { data } = await sb.from(table).select("joueurs").eq("code", code).maybeSingle();
    return (data?.joueurs || []).filter((j) => j?.id && j.id !== moi.id);
  }

  async function blocInviter(conteneur, code, jeu = jeuDeLaPage(), joueurs = null) {
    if (!conteneur || !moi) return;
    if (conteneur.dataset.code === code && Date.now() - Number(conteneur.dataset.maj || 0) < 3000) return;
    conteneur.dataset.code = code;
    conteneur.dataset.maj = Date.now();
    const [{ amis, recues, envoyees }, presents] = await Promise.all([lister(), joueurs ? joueurs.filter((j) => j.id !== moi.id) : joueursDuSalon(jeu, code).catch(() => [])]);
    const dansSalon = new Set(presents.map((j) => j.id));
    const idsAmis = new Set(amis.map((a) => a.id));
    const recuesIds = new Set(recues.map((a) => a.id)), envoyeesIds = new Set(envoyees.map((a) => a.id));

    // Joueurs du salon qui ne sont pas encore mes amis : bouton pour les ajouter.
    const inconnus = presents.filter((j) => !idsAmis.has(j.id));
    const blocSalon = inconnus.length ? `<div class="inviter-titre">Ajouter en ami</div>` + inconnus.map((j) => {
      const bouton = envoyeesIds.has(j.id)
        ? `<button type="button" class="ami-bouton fait" disabled>Demande envoyée ✓</button>`
        : recuesIds.has(j.id)
          ? `<button type="button" class="ami-bouton" data-accepter="${j.id}">Accepter</button>`
          : `<button type="button" class="ami-bouton" data-ajouter="${j.id}">+ Ajouter</button>`;
      return `<div class="ami-ligne" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>` +
        `<span class="ami-nom">${echapper(j.pseudo)}<small class="ami-detail">dans le salon</small></span>${bouton}</div>`;
    }).join("") : "";

    const blocAmis = !amis.length
      ? `<div class="inviter-titre">Inviter tes amis</div>` +
        `<p class="inviter-vide">Pas encore d'amis. <a href="${RACINE}amis/">En ajouter</a></p>`
      : `<div class="inviter-titre">Inviter tes amis</div>` + amis.map((a) => {
        const present = dansSalon.has(a.id);
        const deja = invites.has(code + ":" + a.id);
        const bouton = present
          ? `<button type="button" class="ami-bouton fait" disabled>Dans le salon ✓</button>`
          : `<button type="button" class="ami-bouton${deja ? " fait" : ""}" data-inviter="${a.id}" ${deja ? "disabled" : ""}>${deja ? "Invité ✓" : "Inviter"}</button>`;
        return `<div class="ami-ligne" data-joueur="${a.id}"><span class="initiale">${initiale(a.pseudo)}</span>` +
          `<span class="ami-nom">${echapper(a.pseudo)}${a.enLigne ? '<i class="point-en-ligne" title="En ligne"></i>' : ""}</span>${bouton}</div>`;
      }).join("");

    conteneur.innerHTML = blocSalon + (blocSalon ? '<div class="inviter-espace"></div>' : "") + blocAmis;

    conteneur.querySelectorAll("[data-inviter]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true; b.textContent = "…";
      try { await inviter(b.dataset.inviter, jeu, code); invites.add(code + ":" + b.dataset.inviter); b.textContent = "Invité ✓"; b.classList.add("fait"); }
      catch (err) { b.disabled = false; b.textContent = "Réessayer"; }
    }));
    conteneur.querySelectorAll("[data-ajouter]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true; b.textContent = "…";
      try { await demander(b.dataset.ajouter); b.textContent = "Demande envoyée ✓"; b.classList.add("fait"); }
      catch (err) { b.textContent = err.message === "Demande déjà envoyée." ? "Demande envoyée ✓" : "Réessayer"; b.disabled = err.message === "Demande déjà envoyée."; }
    }));
    conteneur.querySelectorAll("[data-accepter]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true; b.textContent = "…";
      try { await accepter(b.dataset.accepter); b.textContent = "Amis ✓"; b.classList.add("fait"); majBadge(); }
      catch (err) { b.disabled = false; b.textContent = "Réessayer"; }
    }));
  }

  // ------------------------------------------------------------ Présence dans les salons
  // La page d'une partie « bat » toutes les 5 s. Un joueur qui a quitté la page apparaît « absent » dans le salon,
  // et il est retiré au bout de 20 s s'il ne revient pas (l'hôte passe au suivant). Ailleurs sur le site,
  // un bandeau propose de revenir dans le salon pendant ces 20 s.
  const DELAI_RETRAIT = 20;
  let presences = new Map();   // id joueur → présent ?
  let jeton = null;
  let battementEnCours = false;

  const codeDeLaPage = () => new URLSearchParams(location.search).get("code");

  let dernierBattement = 0;
  async function battre(force) {
    const jeu = jeuDeLaPage(), code = codeDeLaPage();
    if (!moi || !jeu || !code || document.hidden || battementEnCours) return;
    // Dans le salon (liste des joueurs visible) : toutes les 5 s, pour repérer vite qui est parti.
    // Pendant la partie : toutes les 10 s suffisent (le départ est signalé tout de suite quand on quitte la page).
    const dansLeSalon = !!document.getElementById("salon-joueurs")?.offsetParent;
    if (force !== true && !dansLeSalon && Date.now() - dernierBattement < 9000) return;
    dernierBattement = Date.now();
    battementEnCours = true;
    try {
      const [{ data }, session] = await Promise.all([
        sb.rpc("salon_battement", { p_page: jeu, p_code: code }),
        sb.auth.getSession(),
      ]);
      jeton = session?.data?.session?.access_token || jeton;
      presences = new Map((data || []).map((p) => [p.id, p.present]));
      marquerAbsents();
    } catch (err) { /* réseau : on réessaie au prochain battement */ }
    finally { battementEnCours = false; }
  }

  // Signale tout de suite qu'on a quitté la page (la requête part même si la page se ferme).
  function signalerDepart() {
    const jeu = jeuDeLaPage(), code = codeDeLaPage();
    if (!moi || !jeu || !code || !jeton) return;
    try {
      fetch(`${BG_CONFIG.supabaseUrl}/rest/v1/rpc/salon_quitte`, {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json", apikey: BG_CONFIG.supabaseCle, Authorization: "Bearer " + jeton },
        body: JSON.stringify({ p_page: jeu, p_code: code }),
      }).catch(() => {});
    } catch (err) { /* rien */ }
  }

  function marquerAbsents() {
    const liste = document.getElementById("salon-joueurs");
    if (!liste) return;
    liste.querySelectorAll("[data-joueur]").forEach((el) => {
      const absent = presences.get(el.dataset.joueur) === false && el.dataset.joueur !== moi?.id;
      if (el.classList.contains("absent") === absent) return;
      el.classList.toggle("absent", absent);
      const tag = el.querySelector(".tag-absent");
      if (absent && !tag) el.insertAdjacentHTML("beforeend", '<span class="tag-absent" title="A quitté la page du salon">absent</span>');
      if (!absent && tag) tag.remove();
    });
  }

  function suivrePresence() {
    if (!jeuDeLaPage() || ["chrono-mots", "ile-de-fortune"].includes(jeuDeLaPage())) return;
    const liste = document.getElementById("salon-joueurs");
    if (liste) new MutationObserver(marquerAbsents).observe(liste, { childList: true });
    battre(true);
    setInterval(battre, 5000);   // présence dans le salon (le serveur considère absent après 12 s sans nouvelle)
    document.addEventListener("visibilitychange", () => { if (document.hidden) signalerDepart(); else battre(true); });
    window.addEventListener("pagehide", signalerDepart);
  }

  // Bandeau « Tu es dans un salon » (20 s pour revenir) et fenêtre « Ta partie continue » (partie en cours
  // que j'ai quittée, où d'autres joueurs jouent encore) : sur toutes les pages sauf celle de la partie elle-même.
  const IMAGES_JEUX = { "point-barre": "point-barre.webp", casting: "casting.webp" };
  let bandeau = null, minuteurBandeau = null, fenetre = null;
  const fermees = new Set(JSON.parse(sessionStorage.getItem("bg_reprendre_ferme") || "[]"));

  async function bandeauSalon() {
    let salons;
    try { salons = (await sb.rpc("mes_salons")).data || []; } catch (err) { return; }
    const ici = jeuDeLaPage() + ":" + codeDeLaPage();
    const autres = salons.filter((x) => x.page + ":" + x.code !== ici);

    // Salon : bandeau avec compte à rebours (comme avant).
    const s = autres.find((x) => x.type !== "partie" && x.reste > 0);
    if (s && !bandeau) {
      const fin = Date.now() + s.reste * 1000;
      bandeau = document.createElement("a");
      bandeau.className = "bandeau-salon";
      bandeau.href = lienPartie(s.page, s.code);
      document.body.prepend(bandeau);
      const maj = () => {
        const reste = Math.ceil((fin - Date.now()) / 1000);
        if (reste <= 0) { bandeau.remove(); bandeau = null; clearInterval(minuteurBandeau); return; }
        bandeau.innerHTML = `<span>Tu es dans un salon ${echapper(NOMS_JEUX[s.page] || "")} · <small>retiré dans ${reste} s</small></span><strong>Revenir →</strong>`;
      };
      minuteurBandeau = setInterval(maj, 1000);
      maj();
    }

    // Partie en cours : fenêtre avec l'image du jeu et le bouton « Rejoindre ».
    const p = autres.find((x) => x.type === "partie" && !fermees.has(x.page + ":" + x.code));
    const cle = p ? p.page + ":" + p.code : null;
    if (fenetre && fenetre.dataset.cle !== cle) { fenetre.remove(); fenetre = null; }
    if (!p || fenetre) { if (fenetre && p) fenetre.querySelector(".rp-detail").textContent = detailPartie(p); return; }
    fenetre = document.createElement("div");
    fenetre.className = "reprendre-partie";
    fenetre.dataset.cle = cle;
    fenetre.setAttribute("role", "dialog");
    fenetre.setAttribute("aria-label", "Reprendre ta partie");
    const image = `${RACINE}img/jeux/${IMAGES_JEUX[p.page] || p.page + ".webp"}`;
    fenetre.innerHTML =
      `<img class="rp-image" src="${image}" alt="" loading="lazy">` +
      `<div class="rp-texte"><span class="rp-titre">Ta partie continue</span>` +
      `<strong class="rp-jeu">${echapper(NOMS_JEUX[p.page] || "Partie")}</strong>` +
      `<span class="rp-detail">${detailPartie(p)}</span></div>` +
      `<a class="rp-rejoindre" href="${lienPartie(p.page, p.code)}">Rejoindre</a>` +
      `<button type="button" class="rp-fermer" aria-label="Masquer">×</button>`;
    fenetre.querySelector(".rp-fermer").addEventListener("click", () => {
      fermees.add(cle);
      sessionStorage.setItem("bg_reprendre_ferme", JSON.stringify([...fermees]));
      fenetre.remove(); fenetre = null;
    });
    document.body.appendChild(fenetre);
  }
  const detailPartie = (p) => p.presents > 1 ? `${p.presents} joueurs jouent encore` : "1 joueur joue encore";

  // ------------------------------------------------------------ Démarrage

  BG.amis = { lister, chercher, demander, accepter, retirer, inviter, blocInviter, majBadge, enLigne, RACINE };

  // Groupe d'amis (panneau de l'accueil, invitations de groupe, départ en groupe vers les jeux) : sur toutes les pages.
  // Bouton « + Joueur test » dans les salons des jeux (pas dans les fenêtres de test elles-mêmes).
  if (!window.BG_TESTEUR && jeuDeLaPage() && !document.querySelector('script[src*="js/testeurs.js"]')) {
    const s = document.createElement("script");
    s.src = RACINE + "js/testeurs.js?v=1";
    document.head.appendChild(s);
  }
  // Salon aux couleurs du jeu (bannière, nom et code, bouton Lancer coloré).
  if (jeuDeLaPage() && !document.querySelector('script[src*="js/salon-da.js"]')) {
    const s = document.createElement("script");
    s.src = RACINE + "js/salon-da.js?v=bs-1";
    document.head.appendChild(s);
  }
  if (!document.querySelector('script[src*="js/groupe.js?v=er-1"]')) {
    const s = document.createElement("script");
    s.src = RACINE + "js/groupe.js?v=er-1";
    document.head.appendChild(s);
  }

  async function demarrer(joueur) {
    if (!joueur || moi) return;
    moi = joueur;
    const signaler = () => sb.rpc("je_suis_la").then(() => {}, () => {});
    signaler();
    setInterval(signaler, 60 * 1000);
    majBadge();
    ecouterInvitations();
    suivrePresence();
    bandeauSalon();
    setInterval(() => { if (!document.hidden) bandeauSalon(); }, 25000);
    document.dispatchEvent(new CustomEvent("bg:amis-pret"));
  }
  document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
  if (BG.joueur) demarrer(BG.joueur);   // pseudo déjà connu : on démarre sans attendre le serveur
  BG.pret.then(() => demarrer(BG.joueur));
})();
