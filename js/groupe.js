// Groupe (comme un groupe Fortnite) : on invite ses amis une fois, et quand le chef ouvre un jeu,
// tout le groupe le suit dans la partie. Chargé sur toutes les pages par amis.js.
// - Sur l'accueil : le panneau « Groupe » à côté des amis (#bandeau-groupe).
// - Partout : les invitations de groupe, et le départ automatique vers le jeu lancé par le chef.
(function () {
  if (window.BG?.groupe) return;
  const sb = BG.sb;
  const RACINE = BG.amis?.RACINE || new URL("..", document.currentScript.src).href;
  const NOMS_JEUX = { "en-rang": "En rang !", "morpion-foot": "Morpion Foot", "roland-gamos": "Roland Gamos", casting: "Casting", undercover: "Undercover", "blind-test": "Blind Test",
    "plus-ou-moins": "Plus ou moins", gribouille: "Gribouille", "chrono-mots": "Time's Up", "petit-bac": "Petit Bac Express", motus: "Motus", bestioles: "Bestioles", "chaud-bouillant": "Chaud Bouillant", "nom-de-code": "Code Name", "loup-garou": "Loup-garou", telephone: "Gartic Phone", memes: "Jeu des mèmes", "bombe-des-mots": "Jeu de la bombe", "puissance-4": "Puissance 4", session: "une session" };
  const COULEURS = ["#FF6A2B", "#E5484D", "#8E4EC6", "#2E6BFF", "#12A594", "#D9822B", "#0A0A0A"];

  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const couleur = (p) => { let h = 0; for (const c of String(p)) h = (h * 31 + c.codePointAt(0)) >>> 0; return COULEURS[h % COULEURS.length]; };
  const enLigne = (vu) => !!vu && Date.now() - new Date(vu).getTime() < 2 * 60 * 1000;
  const avatar = (p, enL, photo) => `<span class="avatar${BG.classePhoto(photo)}" style="--c:${couleur(p)};${BG.stylePhoto(photo)}">${echapper((p || "?")[0].toUpperCase())}${enL ? '<i class="statut"></i>' : ""}</span>`;
  const lien = (jeu, code) => jeu === "session" ? `${RACINE}session/?code=${encodeURIComponent(code)}` : `${RACINE}jeux/${jeu}/?code=${encodeURIComponent(code)}`;

  // Où suis-je ? (jeu de la page et code de la partie ouverte)
  const ici = () => {
    const jeu = location.pathname.includes("/session/") ? "session" : (location.pathname.match(/\/jeux\/([^/]+)/) || [])[1] || null;
    const code = new URLSearchParams(location.search).get("code")?.trim().toUpperCase() || null;
    return { jeu, code };
  };

  let moi = null, etat = { groupe: null, invitations: [] };
  let canalGroupe = null, groupeEcoute = null;
  let ouvertInviter = false;

  async function rpc(nom, args) {
    const { data, error } = await sb.rpc(nom, args);
    if (error) throw new Error(error.message || "Connexion impossible. Réessaie.");
    return data;
  }

  // ------------------------------------------------------------ État

  let chargement = null;
  async function rafraichir() {
    if (!moi) return;
    if (chargement) return chargement;
    chargement = rpc("groupe_etat").then(recevoir).catch(() => {}).finally(() => { chargement = null; });
    return chargement;
  }

  function recevoir(nouveau) {
    if (!nouveau) return;
    const avant = etat;
    etat = { groupe: nouveau.groupe || null, invitations: nouveau.invitations || [] };
    ecouterGroupe();
    notifierInvitations(avant);
    suivreLancement();
    rendre();
    document.dispatchEvent(new CustomEvent("bg:groupe", { detail: etat }));
  }

  // Temps réel : le groupe (membres, chef, jeu lancé), mes invitations, mon arrivée dans un groupe.
  function ecouterGroupe() {
    const id = etat.groupe?.id || null;
    if (id === groupeEcoute) return;
    if (canalGroupe) sb.removeChannel(canalGroupe);
    canalGroupe = null; groupeEcoute = id;
    if (!id) return;
    canalGroupe = BG.direct("groupe:" + id, { groupes: (e) => {
        // Le chef vient de lancer un jeu : on part tout de suite, sans attendre de recharger tout le groupe.
        const l = e.new?.lancement;
        if (l && etat.groupe && JSON.stringify(l) !== JSON.stringify(etat.groupe.lancement)) {
          etat.groupe = { ...etat.groupe, lancement: l };
          suivreLancement();
        }
        rafraichir();
      }, groupe_membres: rafraichir })
      .subscribe();
  }
  function ecouterMoi() {
    BG.direct("groupe-moi:" + moi.id, { groupe_invitations: rafraichir, groupe_membres: (e) => { if (e.eventType === "INSERT") rafraichir(); } })
      .subscribe();
  }

  // ------------------------------------------------------------ Invitations reçues (sur toutes les pages)

  function zoneNotifs() {
    let z = document.getElementById("notifs");
    if (!z) { z = document.createElement("div"); z.id = "notifs"; document.body.appendChild(z); }
    return z;
  }
  const dejaVues = new Set();
  function notifierInvitations() {
    // Sur l'accueil, les invitations sont déjà dans le panneau du groupe.
    if (document.getElementById("bandeau-groupe")) return;
    for (const inv of etat.invitations) {
      if (dejaVues.has(inv.id) || document.getElementById("ginv-" + inv.id)) continue;
      dejaVues.add(inv.id);
      const carte = document.createElement("div");
      carte.className = "notif";
      carte.id = "ginv-" + inv.id;
      carte.innerHTML = `<span class="initiale">${echapper((inv.pseudo || "?")[0].toUpperCase())}</span>` +
        `<div class="notif-texte"><strong>${echapper(inv.pseudo)}</strong> t'invite dans son groupe` +
        `<div class="notif-boutons"><button class="notif-oui" type="button">Rejoindre</button><button class="notif-non" type="button">Non merci</button></div></div>`;
      carte.querySelector(".notif-oui").addEventListener("click", () => repondre(inv.id, true).finally(() => carte.remove()));
      carte.querySelector(".notif-non").addEventListener("click", () => repondre(inv.id, false).finally(() => carte.remove()));
      zoneNotifs().appendChild(carte);
    }
  }

  // ------------------------------------------------------------ Le chef lance un jeu : tout le groupe suit

  // Chef : dès qu'une partie est ouverte sur la page (le code apparaît dans l'adresse), on l'annonce au groupe.
  let annonceEnCours = "";
  function annoncer() {
    const g = etat.groupe;
    if (!moi || !g || g.chef !== moi.id || (g.membres || []).length < 2) return;
    const { jeu, code } = ici();
    if (!jeu || !code || !/^[A-Z0-9]{3,8}$/.test(code)) return;
    if (g.lancement?.jeu === jeu && g.lancement?.code === code) return;
    const cle = jeu + ":" + code;
    if (annonceEnCours === cle) return;
    annonceEnCours = cle;
    rpc("groupe_lancer", { p_jeu: jeu, p_code: code }).then(recevoir).catch(() => {})
      .finally(() => setTimeout(() => { if (annonceEnCours === cle) annonceEnCours = ""; }, 3000));
  }
  setInterval(annoncer, 250);
  // Le code de la partie arrive dans l'adresse (history.replaceState) : on prévient le groupe sans attendre.
  const remplacer = history.replaceState.bind(history);
  history.replaceState = (...args) => { remplacer(...args); setTimeout(annoncer, 0); };

  // Membres : un nouveau jeu lancé par le chef → on y va. Si on est déjà en pleine partie ailleurs, on propose seulement.
  const CLE_VU = "bg_groupe_lancement_vu";
  let premierChargement = true;
  function suivreLancement() {
    const g = etat.groupe, l = g?.lancement;
    const premier = premierChargement;
    premierChargement = false;
    if (!g || !l || l.par === moi.id) return;
    const cle = `${l.jeu}:${l.code}:${l.le}`;
    let vu = null;
    try { vu = sessionStorage.getItem(CLE_VU); } catch {}
    if (vu === cle) return;
    const marquer = () => { try { sessionStorage.setItem(CLE_VU, cle); } catch {} };
    const age = Date.now() - new Date(l.le).getTime();
    // Lancement ancien découvert en arrivant sur une page : on ne part pas tout seul.
    if (premier && age > 90 * 1000) return marquer();
    if (age > 15 * 60 * 1000) return marquer();
    const { jeu, code } = ici();
    if (jeu === l.jeu && code === l.code) return marquer();
    marquer();
    const chef = g.membres.find((m) => m.id === l.par)?.pseudo || "Le chef";
    const nom = NOMS_JEUX[l.jeu] || l.jeu;
    // En pleine partie (pas juste dans un salon) : on propose seulement. Dans un salon ou ailleurs : on part.
    const enPartie = !!document.querySelector("#vue-jeu.active, #vue-partie.active");
    const carte = document.createElement("div");
    carte.className = "notif";
    carte.innerHTML = `<span class="initiale">${echapper(chef[0].toUpperCase())}</span>` +
      `<div class="notif-texte"><strong>${echapper(chef)}</strong> lance <strong>${echapper(nom)}</strong>` +
      (enPartie ? ` pour le groupe` : ` : tout le groupe y va !`) +
      `<div class="notif-boutons"><a class="notif-oui" href="${echapper(lien(l.jeu, l.code))}">${enPartie ? "Rejoindre" : "Y aller"}</a>` +
      (enPartie ? `<button class="notif-non" type="button">Plus tard</button>` : "") + `</div></div>`;
    carte.querySelector(".notif-non")?.addEventListener("click", () => carte.remove());
    zoneNotifs().appendChild(carte);
    if (!enPartie) location.href = lien(l.jeu, l.code);
  }

  // ------------------------------------------------------------ Dans un groupe, seul le chef crée les parties
  const membreSuiveur = () => { const g = etat.groupe; return !!(moi && g && (g.membres || []).length > 1 && g.chef !== moi.id); };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#creer");
    if (!b || !membreSuiveur()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const chef = etat.groupe.membres.find((m) => m.id === etat.groupe.chef)?.pseudo || "le chef";
    const carte = document.createElement("div");
    carte.className = "notif";
    carte.innerHTML = `<span class="initiale">👑</span><div class="notif-texte">Tu es dans un groupe : c'est <strong>${echapper(chef)}</strong> qui lance les parties.</div>`;
    zoneNotifs().appendChild(carte);
    setTimeout(() => carte.remove(), 3500);
  }, true);
  // Le bouton « Créer une partie » est grisé pour les membres (ils peuvent toujours rejoindre avec un code).
  function majCreer() {
    const b = document.getElementById("creer");
    if (!b) return;
    const bloque = membreSuiveur();
    b.classList.toggle("bloque-groupe", bloque);
    b.title = bloque ? "Dans un groupe, seul le chef lance les parties" : "";
  }
  document.addEventListener("bg:groupe", majCreer);

  // ------------------------------------------------------------ Actions

  async function creer() { recevoir(await rpc("groupe_creer")); ouvertInviter = true; rendre(); }
  async function inviter(id) { recevoir(await rpc("groupe_inviter", { p_ami: id })); }
  async function repondre(id, oui) {
    try { recevoir(await rpc("groupe_repondre", { p_invitation: id, p_oui: oui })); }
    catch (err) { erreur(err.message); rafraichir(); }
  }
  async function quitter() { recevoir(await rpc("groupe_quitter")); ouvertInviter = false; }
  async function exclure(id) { recevoir(await rpc("groupe_exclure", { p_joueur: id })); }
  async function nommerChef(id) { recevoir(await rpc("groupe_nommer_chef", { p_joueur: id })); }

  // ------------------------------------------------------------ Panneau de l'accueil

  const zone = document.getElementById("bandeau-groupe");
  let amisCache = null, messageErreur = "";
  function erreur(t) { messageErreur = t; rendre(); setTimeout(() => { if (messageErreur === t) { messageErreur = ""; rendre(); } }, 4000); }

  const iconeCouronne = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M2 12.5h12M2.5 11 1.5 4.5l3.6 2.6L8 2.5l2.9 4.6 3.6-2.6-1 6.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

  async function chargerAmis() {
    try { amisCache = (await BG.amis.lister()).amis; } catch { amisCache = amisCache || []; }
    rendre();
  }

  // N'écrit le panneau que s'il a changé (sinon un clic en cours tomberait sur un bouton remplacé).
  function poser(html) { if (zone.dataset.html !== html) { zone.innerHTML = html; zone.dataset.html = html; } }
  function rendre() {
    if (!zone) return;
    if (!moi) {
      poser(`<div class="ba-titre"><h2>Groupe</h2></div><p class="ba-vide">Choisis un pseudo pour jouer en groupe avec tes amis.</p>`);
      return;
    }
    const g = etat.groupe;
    const invitations = etat.invitations.map((inv) =>
      `<div class="bg-invitation">${avatar(inv.pseudo, false, inv.avatar)}<span class="qui"><strong>${echapper(inv.pseudo)}</strong><small>t'invite dans son groupe (${inv.nb})</small></span>` +
      `<span class="bg-choix"><button type="button" class="bg-oui" data-repondre="${inv.id}" data-oui="1">Rejoindre</button>` +
      `<button type="button" class="bg-non" data-repondre="${inv.id}" data-oui="0" aria-label="Refuser">×</button></span></div>`).join("");
    const err = messageErreur ? `<p class="bg-erreur">${echapper(messageErreur)}</p>` : "";

    if (!g) {
      poser(`<div class="ba-titre"><h2>Groupe</h2></div>${invitations}${err}
        <p class="ba-vide">Invite tes amis une seule fois : quand le chef lance un jeu, tout le groupe le suit direct.</p>
        <button type="button" class="ba-bouton" data-action="creer">Créer un groupe</button>`);
      return;
    }
    const chef = g.chef === moi.id;
    const membres = g.membres.map((m) => {
      const estChef = m.id === g.chef, estMoi = m.id === moi.id, enL = estMoi || enLigne(m.vu_le);
      return `<div class="ba-ami ${enL ? "en-ligne" : "absent"}" data-joueur="${m.id}">${avatar(m.pseudo, enL, m.avatar)}` +
        `<span class="qui"><strong>${echapper(m.pseudo)}${estMoi ? ' <em class="bg-toi">toi</em>' : ""}</strong><small>${estChef ? "Chef du groupe" : enL ? "En ligne" : "Hors ligne"}</small></span>` +
        (estChef ? `<span class="bg-couronne" title="Chef du groupe">${iconeCouronne}</span>` : "") +
        (chef && !estMoi ? `<span class="bg-actions"><button type="button" class="bg-mini" data-chef="${m.id}" title="Le nommer chef">${iconeCouronne}</button>` +
          `<button type="button" class="bg-mini" data-exclure="${m.id}" title="Retirer du groupe">×</button></span>` : "") + `</div>`;
    }).join("");
    const enAttente = (g.invites || []).map((m) =>
      `<div class="ba-ami absent bg-attente" data-joueur="${m.id}">${avatar(m.pseudo, false, m.avatar)}<span class="qui"><strong>${echapper(m.pseudo)}</strong><small>Invité…</small></span>` +
      (chef ? `<button type="button" class="bg-mini" data-exclure="${m.id}" title="Annuler l'invitation">×</button>` : "") + `</div>`).join("");

    const dedans = new Set([...g.membres.map((m) => m.id), ...(g.invites || []).map((m) => m.id)]);
    const aInviter = (amisCache || []).filter((a) => !dedans.has(a.id));
    const liste = !ouvertInviter ? "" : amisCache === null ? `<p class="ba-vide">Chargement…</p>`
      : aInviter.length ? `<div class="bg-liste">${aInviter.map((a) => `<div class="ba-ami ${a.enLigne ? "en-ligne" : "absent"}">${avatar(a.pseudo, a.enLigne, a.avatar)}` +
          `<span class="qui"><strong>${echapper(a.pseudo)}</strong><small>${a.enLigne ? "En ligne" : "Hors ligne"}</small></span>` +
          `<button type="button" class="bg-inviter" data-inviter="${a.id}">Inviter</button></div>`).join("")}</div>`
      : `<p class="ba-vide">${(amisCache || []).length ? "Tous tes amis sont déjà invités." : `Pas encore d'amis. <a href="${RACINE}amis/">Ajoute-les ici</a>.`}</p>`;

    const nomChef = g.membres.find((m) => m.id === g.chef)?.pseudo || "Le chef";

    poser(`<div class="ba-titre"><h2>Groupe</h2><span class="compteur">${g.membres.length}/12</span></div>
      ${invitations}${err}
      ${membres}${enAttente}
      <p class="bg-info">${chef ? "" : `Tu suis ${echapper(nomChef)}.`}</p>
      <button type="button" class="ba-bouton${ouvertInviter ? " clair" : ""}" data-action="inviter">${ouvertInviter ? "Fermer" : "+ Inviter des amis"}</button>
      ${liste}
      <button type="button" class="bg-quitter" data-action="quitter">Quitter le groupe</button>`);
  }

  if (zone) {
    zone.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      b.disabled = true;
      try {
        if (b.dataset.action === "creer") { await creer(); chargerAmis(); }
        else if (b.dataset.action === "inviter") { ouvertInviter = !ouvertInviter; rendre(); if (ouvertInviter) chargerAmis(); }
        else if (b.dataset.action === "quitter") await quitter();
        else if (b.dataset.inviter) await inviter(b.dataset.inviter);
        else if (b.dataset.exclure) await exclure(b.dataset.exclure);
        else if (b.dataset.chef) await nommerChef(b.dataset.chef);
        else if (b.dataset.repondre) await repondre(b.dataset.repondre, b.dataset.oui === "1");
      } catch (err) { erreur(err.message); }
      finally { b.disabled = false; }
    });
    rendre();
  }

  // ------------------------------------------------------------ Démarrage

  BG.groupe = { rafraichir, get etat() { return etat; } };

  function demarrer(joueur) {
    if (!joueur || moi) return;
    moi = joueur;
    ecouterMoi();
    rafraichir();
    // Filet de sécurité (exclusion, réseau coupé…) et statut en ligne des membres.
    // Les changements du groupe arrivent en direct (BG.direct) : la relecture n'est qu'un filet de sécurité.
    setInterval(() => { if (!document.hidden) rafraichir(); }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) rafraichir(); });
  }
  document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
  if (BG.joueur) demarrer(BG.joueur);
  BG.pret?.then(() => demarrer(BG.joueur));
})();
