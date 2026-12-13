// Comptes : juste un pseudo, sans mot de passe. Sur un autre appareil, « J'ai déjà un compte » + son pseudo suffit
// (la fonction « compte » ouvre une session pour ce pseudo).
(function () {
  // Service worker : le site se met à jour tout seul (plus besoin de Ctrl + F5 après une modification).
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register(new URL("../sw.js", document.currentScript.src).href).catch(() => {});
  }

  const { supabaseUrl, supabaseCle } = window.BG_CONFIG;
  // Fenêtre de joueur test : session à part (sinon elle prendrait ou modifierait la tienne).
  const sb = window.BG_TESTEUR
    ? window.supabase.createClient(supabaseUrl, supabaseCle, { auth: { storageKey: "sb-bg-testeur-" + window.BG_TESTEUR } })
    : window.supabase.createClient(supabaseUrl, supabaseCle);
  window.BG = { sb, joueur: null };

  // Temps réel « diffusé » : la base envoie chaque changement une seule fois sur un sujet (ex. « partie:<id> »),
  // avec le nom de la table comme événement (voir supabase/53_temps_reel_diffuse.sql). Beaucoup plus léger pour
  // le serveur que postgres_changes, qui revérifiait les droits de chaque abonné à chaque modification.
  // ecoutes = { nom_de_table: (e) => … } ; e a la même forme qu'avant : { eventType, new, old }.
  window.BG.direct = (sujet, ecoutes, prive = false) => {
    if (prive) { try { const r = sb.realtime.setAuth?.(); r?.catch?.(() => {}); } catch {} }
    let canal = sb.channel(sujet, { config: { private: prive } });
    for (const [table, gestion] of Object.entries(ecoutes)) {
      canal = canal.on("broadcast", { event: table }, ({ payload }) =>
        gestion({ eventType: payload?.type, new: payload?.new || {}, old: payload?.old || {} }));
    }
    return canal;
  };
  // Écrit un texte seulement s'il a changé (les chronos tournent 5 à 10 fois par seconde : inutile de tout redessiner).
  window.BG.texte = (sel, t) => { const el = typeof sel === "string" ? document.querySelector(sel) : sel; if (el && el.textContent !== String(t)) el.textContent = t; };

  const FORMAT_PSEUDO = /^[A-Za-z0-9À-ÿ_.\-]{2,20}$/;

  const $ = (s) => document.querySelector(s);
  const boutonConnexion = $("#bouton-connexion");
  const badge = $("#badge-joueur");
  const fenetre = $("#fenetre-pseudo");
  const formulaire = $("#form-pseudo");
  const champ = $("#champ-pseudo");
  const erreur = $("#erreur-pseudo");
  const valider = $("#valider-pseudo");
  const titreFenetre = formulaire.querySelector("h2");
  if (titreFenetre) titreFenetre.textContent = "Crée ton compte";
  const texteFenetre = formulaire.querySelector("p");
  if (texteFenetre) texteFenetre.textContent = "Choisis ton pseudo. Sur un autre ordi ou téléphone, il suffira de le retaper pour retrouver ton compte.";

  // Photo de profil : en fond de la pastille (l'initiale reste en dessous si l'image ne charge pas).
  const adresseSure = (url) => typeof url === "string" && url.startsWith(supabaseUrl + "/storage/v1/object/public/avatars/") ? url : "";
  function poserAvatar(el, pseudo, url) {
    if (!el) return;
    const u = adresseSure(url);
    el.textContent = (pseudo || "?")[0].toUpperCase();
    el.classList.toggle("a-photo", !!u);
    el.style.backgroundImage = u ? `url("${u}")` : "";
  }
  // Pour les listes en HTML : style à ajouter à une pastille d'initiale.
  window.BG.stylePhoto = (url) => { const u = adresseSure(url); return u ? `background-image:url('${u.replace(/'/g, "%27")}')` : ""; };
  window.BG.classePhoto = (url) => (adresseSure(url) ? " a-photo" : "");
  window.BG.poserAvatar = poserAvatar;

  function afficherJoueur(joueur) {
    window.BG.joueur = joueur;
    try { joueur ? localStorage.setItem("bg_joueur", JSON.stringify(joueur)) : localStorage.removeItem("bg_joueur"); } catch {}
    document.body.classList.toggle("connecte", !!joueur);
    if (joueur) {
      poserAvatar(badge.querySelector(".initiale"), joueur.pseudo, joueur.avatar);
      badge.querySelector(".pseudo").textContent = joueur.pseudo;
    }
    document.dispatchEvent(new CustomEvent("bg:joueur", { detail: joueur }));
  }

  function ouvrir() {
    erreur.textContent = "";
    fenetre.classList.add("ouverte");
    setTimeout(() => champ.focus(), 50);
  }
  function fermer() { fenetre.classList.remove("ouverte", "mode-connexion"); }

  async function chargerJoueur() {
    const { data: { session } } = await sb.auth.getSession();
    let data = null;
    if (session) {
      const rep = await sb.from("joueurs").select("id, pseudo, cree_le, pseudo_change_le, avatar, cosmetiques, favoris").eq("id", session.user.id).maybeSingle();
      data = rep.data;
      // Réseau lent ou coupé : on garde le pseudo connu sur cet ordinateur au lieu d'afficher « déconnecté ».
      if (rep.error && window.BG.joueur?.id === session.user.id) data = window.BG.joueur;
    }
    // Joueur test : compte créé tout seul, pseudo T1_… à T8_… suivi du pseudo de celui qui teste.
    if (!data && window.BG_TESTEUR) data = await creerTesteur().catch(() => null);
    afficherJoueur(data || null);
    // Page qui demande un compte (un jeu) : on propose tout de suite le pseudo.
    if (!data && document.body.dataset.compteRequis !== undefined) ouvrir();
  }

  async function creerCompte(pseudo) {
    if (!FORMAT_PSEUDO.test(pseudo)) {
      throw new Error("Pseudo : 2 à 20 caractères (lettres, chiffres, point, tiret ou _).");
    }
    const { data: libre, error: e1 } = await sb.rpc("pseudo_disponible", { p: pseudo });
    if (e1) throw new Error("Le serveur ne répond pas. Réessaie dans un instant.");
    if (!libre) throw new Error("Ce pseudo est déjà pris.");

    let { data: { session } } = await sb.auth.getSession();
    if (!session) {
      const { data, error } = await sb.auth.signInAnonymously();
      if (error) throw new Error("Connexion impossible : les comptes anonymes ne sont pas activés sur Supabase.");
      session = data.session;
    }

    const { data: joueur, error: e2 } = await sb.from("joueurs")
      .insert({ id: session.user.id, pseudo }).select("id, pseudo, cree_le, pseudo_change_le, avatar, cosmetiques, favoris").single();
    if (e2) {
      if (e2.code === "23505") throw new Error("Ce pseudo est déjà pris.");
      throw new Error("Impossible de créer le compte. Réessaie.");
    }
    return joueur;
  }

  async function creerTesteur() {
    let chef = "";
    try { chef = window.parent.BG?.joueur?.pseudo || ""; } catch {}
    const base = ("T" + window.BG_TESTEUR + "_" + chef.replace(/[^A-Za-z0-9À-ÿ_.\-]/g, "")).slice(0, 20);
    const essais = [base.length >= 4 ? base : base + "test", ("T" + window.BG_TESTEUR + "_" + Math.random().toString(36).slice(2, 8))];
    for (const pseudo of essais) {
      try { return await creerCompte(pseudo); } catch (err) { if (!/déjà pris/.test(err.message)) throw err; }
    }
    return null;
  }

  // Pseudo déjà connu sur cet ordinateur : on l'affiche tout de suite, la vérification suit.
  try {
    const enCache = JSON.parse(localStorage.getItem("bg_joueur") || "null");
    // Pseudo déjà connu sur cet ordinateur : les pages s'en servent tout de suite, le serveur confirme ensuite.
    if (enCache?.id && enCache?.pseudo) window.BG.joueur = enCache;
    if (enCache?.pseudo) {
      poserAvatar(badge.querySelector(".initiale"), enCache.pseudo, enCache.avatar);
      badge.querySelector(".pseudo").textContent = enCache.pseudo;
    }
  } catch {}

  // ---------- « J'ai déjà un compte » : se connecter sur un autre appareil avec pseudo + mot de passe ----------
  const boite = formulaire.closest(".boite") || formulaire;
  const lienCompte = document.createElement("button");
  lienCompte.type = "button";
  lienCompte.className = "lien-compte";
  lienCompte.textContent = "J'ai déjà un compte";
  formulaire.appendChild(lienCompte);
  const connexion = document.createElement("form");
  connexion.className = "boite connexion-compte";
  connexion.setAttribute("autocomplete", "on");
  connexion.innerHTML = `
    <button type="button" class="fermer" aria-label="Fermer">×</button>
    <h2>Se connecter</h2>
    <p>Entre ton pseudo pour retrouver ton compte sur cet appareil.</p>
    <input name="pseudo" maxlength="20" placeholder="Ton pseudo" autocomplete="username" required>
    <div class="erreur"></div>
    <button type="submit">Se connecter</button>
    <button type="button" class="lien-compte retour">Créer un nouveau compte</button>`;
  fenetre.appendChild(connexion);
  const basculer = (versConnexion) => {
    fenetre.classList.toggle("mode-connexion", versConnexion);
    setTimeout(() => (versConnexion ? connexion.pseudo : champ).focus(), 30);
  };
  lienCompte.addEventListener("click", () => basculer(true));
  connexion.querySelector(".retour").addEventListener("click", () => basculer(false));
  connexion.querySelector(".fermer").addEventListener("click", fermer);
  connexion.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = connexion.querySelector(".erreur"), bouton = connexion.querySelector("button[type=submit]");
    err.textContent = ""; bouton.disabled = true; bouton.textContent = "Connexion…";
    try {
      const { data: r } = await sb.functions.invoke("compte", { body: { action: "connexion", pseudo: connexion.pseudo.value } });
      if (!r || r.erreur) throw new Error(r?.erreur || "Le serveur ne répond pas. Réessaie.");
      const { error } = await sb.auth.verifyOtp({ token_hash: r.jeton, type: "magiclink" });
      if (error) throw new Error("Connexion impossible pour l'instant. Réessaie.");
      // On repart de zéro sur cet appareil avec le bon compte.
      ["bg_joueur", "bg_bandeau", "bg_page_amis"].forEach((c) => localStorage.removeItem(c));
      location.reload();
    } catch (x) {
      err.textContent = x.message;
      bouton.disabled = false; bouton.textContent = "Se connecter";
    }
  });

  boutonConnexion.addEventListener("click", (e) => { e.preventDefault(); ouvrir(); });
  fenetre.addEventListener("click", (e) => { if (e.target === fenetre) fermer(); });
  $("#fermer-pseudo").addEventListener("click", fermer);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fermer(); });

  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    erreur.textContent = "";
    valider.disabled = true;
    valider.textContent = "Un instant…";
    try {
      afficherJoueur(await creerCompte(champ.value.trim()));
      fermer();
    } catch (err) {
      erreur.textContent = err.message;
    } finally {
      valider.disabled = false;
      valider.textContent = "C'est parti";
    }
  });

  // Un jeu demande d'être connecté : on ouvre la fenêtre du pseudo.
  document.querySelectorAll("[data-jeu]").forEach((lien) => {
    lien.addEventListener("click", (e) => {
      if (!window.BG.joueur) { e.preventDefault(); ouvrir(); }
    });
  });


  // ---------- Page profil : clic sur son pseudo en haut à droite ----------
  const racine = () => document.querySelector(".logo")?.getAttribute("href") || "./";
  badge.setAttribute("role", "link");
  badge.setAttribute("tabindex", "0");
  badge.title = "Ton profil";
  if (/\/profil\/?$/.test(location.pathname)) badge.setAttribute("aria-current", "page");
  badge.addEventListener("click", () => { location.href = racine() + "profil/"; });
  badge.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); badge.click(); } });

  document.querySelectorAll(".bientot-lien").forEach((a) => a.addEventListener("click", (e) => e.preventDefault()));
  window.BG.pret = chargerJoueur();
  window.BG.ouvrirPseudo = ouvrir;
  window.BG.majJoueur = afficherJoueur;
  window.BG.FORMAT_PSEUDO = FORMAT_PSEUDO;

  // Pages suivantes préchargées au survol d'un lien (Chrome, Edge) : le changement de page est quasi instantané.
  // Simple téléchargement de la page, aucun script n'y est exécuté avant le clic.
  try {
    if (HTMLScriptElement.supports?.("speculationrules")) {
      const base = new URL("../", document.querySelector('script[src*="js/compte.js?v=direct-1"]').src).pathname;
      const regles = document.createElement("script");
      regles.type = "speculationrules";
      regles.textContent = JSON.stringify({ prefetch: [{ where: { and: [{ href_matches: base + "*" }, { not: { href_matches: "*\\?*" } }] }, eagerness: "moderate" }] });
      document.head.appendChild(regles);
    }
  } catch (e) {}
})();
