// Accueil : bandeau des amis à droite (en ligne, dans quel jeu, ou vu il y a combien de temps).
// À charger après compte.js et amis.js.
(function () {
  const zone = document.getElementById("bandeau-amis");
  if (!zone) return;

  const NOM_JEU = { "en-rang": "En rang !", "point-barre": "Qui est le plus ?", "fausse-note": "Fausse Note", "morpion-foot": "Morpion Foot", rap: "Roland Gamos", cinema: "Casting", films: "Casting", undercover: "Undercover", "blind-test": "Blind Test", "plus-ou-moins": "Plus ou moins", gribouille: "Gribouille", "petit-bac": "Petit Bac Express", motus: "Motus", bestioles: "Bestioles", "chaud-bouillant": "Chaud Bouillant", "nom-de-code": "Code Name", "loup-garou": "Loup-garou", telephone: "Gartic Phone", memes: "Jeu des mèmes", "bombe-des-mots": "Jeu de la bombe", "puissance-4": "Puissance 4" };
  const PAGE_JEU = { "en-rang": "en-rang", "point-barre": "point-barre", "fausse-note": "fausse-note", "morpion-foot": "morpion-foot", rap: "roland-gamos", cinema: "casting", films: "casting", undercover: "undercover", "blind-test": "blind-test", "plus-ou-moins": "plus-ou-moins", gribouille: "gribouille", "petit-bac": "petit-bac", motus: "motus", bestioles: "bestioles", "chaud-bouillant": "chaud-bouillant", "nom-de-code": "nom-de-code", "loup-garou": "loup-garou", telephone: "telephone", memes: "memes", "bombe-des-mots": "bombe-des-mots", "puissance-4": "puissance-4" };
  const COULEURS = ["#FF6A2B", "#E5484D", "#8E4EC6", "#2E6BFF", "#12A594", "#D9822B", "#0A0A0A"];

  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const couleur = (p) => { let h = 0; for (const c of String(p)) h = (h * 31 + c.codePointAt(0)) >>> 0; return COULEURS[h % COULEURS.length]; };
  const avatar = (p, statut, photo) =>
    `<span class="avatar${BG.classePhoto(photo)}" style="--c:${couleur(p)};${BG.stylePhoto(photo)}">${echapper((p || "?")[0].toUpperCase())}${statut ? '<i class="statut"></i>' : ""}</span>`;

  function vuIlYa(date) {
    if (!date) return "Hors ligne";
    const min = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
    if (min < 60) return `Vu il y a ${Math.max(min, 1)} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `Vu il y a ${h} h`;
    const j = Math.floor(h / 24);
    return j < 7 ? `Vu il y a ${j} j` : "Hors ligne";
  }

  const iconeAjouter = '<svg width="17" height="17" viewBox="0 0 16 16" fill="none"><circle cx="6.5" cy="5" r="2.8" stroke="currentColor" stroke-width="1.5"/><path d="M1.5 14c.5-2.8 2.5-4.3 5-4.3 1 0 1.9.2 2.6.7M12.5 9v5M10 11.5h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

  // ---------------------------------------------------------------- Affichage

  function rendreInvite() {
    zone.innerHTML =
      `<div class="ba-titre"><h2>Amis</h2></div>
       <p class="ba-vide">Choisis un pseudo pour voir tes amis en ligne et les inviter en un clic.</p>
       <button type="button" class="ba-bouton" id="ba-pseudo">Choisir mon pseudo</button>`;
    document.getElementById("ba-pseudo").addEventListener("click", () => BG.ouvrirPseudo());
  }

  const iconeRejoindre = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // Ami présent dans mon groupe (js/groupe.js) : on l'affiche « Dans ton groupe » plutôt que « En ligne ».
  function dansMonGroupe(id) {
    return !!(window.BG?.groupe?.etat?.groupe?.membres || []).some((m) => m.id === id);
  }
  document.addEventListener("bg:groupe", () => { if (dernier) rendre(dernier); });

  function ligne(a) {
    const p = a.partie;
    const groupe = dansMonGroupe(a.id);
    const classe = p ? "en-jeu" : groupe ? "en-groupe" : a.enLigne ? "en-ligne" : "absent";
    const nom = p ? NOM_JEU[p.jeu] || p.jeu : "";
    const statut = p ? (p.salon ? `Salon ${nom}` : `Joue à ${nom}`) : groupe ? "Dans ton groupe" : a.enLigne ? "En ligne" : vuIlYa(a.vu_le);
    // Salon ouvert, pas plein, et je n'y suis pas déjà : bouton pour rejoindre directement.
    const rejoindre = p && p.salon && !p.moiDedans && p.nb < p.max
      ? `<a class="ba-rejoindre" href="./jeux/${PAGE_JEU[p.jeu]}/?code=${encodeURIComponent(p.code)}"
           title="Rejoindre ${echapper(a.pseudo)} sur ${echapper(nom)} (${p.nb}/${p.max} joueurs)" aria-label="Rejoindre ${echapper(a.pseudo)}">${iconeRejoindre}</a>`
      : "";
    return `<div class="ba-ami ${classe}" data-joueur="${a.id}">${avatar(a.pseudo, a.enLigne, a.avatar)}
      <span class="qui"><strong>${echapper(a.pseudo)}</strong><small>${echapper(statut)}</small></span>${rejoindre}</div>`;
  }

  function rendre({ amis, recues }) {
    // Salons ouverts en premier, puis parties en cours, puis simplement en ligne.
    const rang = (a) => (a.partie?.salon ? 2 : a.partie ? 1 : 0);
    const presents = amis.filter((a) => a.enLigne).sort((a, b) => (rang(b) - rang(a)) || a.pseudo.localeCompare(b.pseudo));
    const absents = amis.filter((a) => !a.enLigne)
      .sort((a, b) => new Date(b.vu_le || 0) - new Date(a.vu_le || 0));

    const demandes = recues.length
      ? `<a class="ba-demandes" href="./amis/"><span class="pastille-nb">${recues.length}</span>
          ${recues.length > 1 ? "demandes d'ami" : `${echapper(recues[0].pseudo)} t'ajoute`} →</a>`
      : "";

    const liste = amis.length
      ? (presents.length ? `<div class="ba-section">En ligne — ${presents.length}</div>${presents.map(ligne).join("")}` : "") +
        (absents.length ? `<div class="ba-section">Hors ligne — ${absents.length}</div>${absents.map(ligne).join("")}` : "")
      : `<p class="ba-vide">Pas encore d'amis ici. <a href="./amis/">Ajoute-les par pseudo</a>.</p>`;

    zone.innerHTML =
      `<div class="ba-titre"><h2>Amis</h2>
         <span class="ba-titre-droite">${amis.length ? `<span class="compteur"><i></i>${presents.length}</span>` : ""}
         <a class="ba-ajouter" href="./amis/" title="Ajouter un ami" aria-label="Ajouter un ami">${iconeAjouter}</a></span></div>
       ${demandes}${liste}
       ${amis.length ? '<a class="ba-pied" href="./amis/">Gérer mes amis →</a>' : ""}`;
  }

  // ---------------------------------------------------------------- Données

  // Pour chaque ami : le salon ou la partie où il se trouve VRAIMENT en ce moment (page du jeu ouverte il y a
  // moins de 12 s, d'après les battements des pages de salon). Dès qu'il revient au menu, il redevient « En ligne ».
  async function partiesDesAmis() {
    const { data, error } = await BG.sb.rpc("amis_activite");
    if (error) throw error;
    const ou = {};
    for (const a of data || []) ou[a.id] = { jeu: a.jeu, code: a.code, salon: a.salon, nb: a.nb, max: a.max, moiDedans: a.moiDedans };
    return ou;
  }

  // Dernier bandeau affiché, gardé sur cet ordinateur : il s'affiche instantanément à la visite suivante.
  const CLE_CACHE = "bg_bandeau";
  function garder(donnees) {
    try {
      const amis = donnees.amis.map((a) => ({ id: a.id, pseudo: a.pseudo, enLigne: a.enLigne, vu_le: a.vu_le, avatar: a.avatar, partie: null }));
      localStorage.setItem(CLE_CACHE, JSON.stringify({ moi: BG.joueur?.id, amis, recues: donnees.recues }));
    } catch {}
  }
  function depuisCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CLE_CACHE) || "null");
      if (c && c.moi && c.moi === BG.joueur?.id) { rendre(c); return true; }
    } catch {}
    return false;
  }

  let enCours = false, aRefaire = false, dernier = null, debut = 0;
  // force : un vrai changement (demande d'ami acceptée…). Sinon, au démarrage plusieurs signaux arrivent en même temps
  // (compte prêt, amis prêts, pseudo confirmé) : un seul chargement suffit.
  async function charger(force) {
    if (!BG.joueur) { rendreInvite(); return; }
    if (!BG.amis?.lister) return;
    if (force !== true && Date.now() - debut < 1500) return;
    if (enCours) { aRefaire = true; return; }   // une mise à jour arrive pendant le chargement : on recharge juste après
    enCours = true;
    debut = Date.now();
    try {
      const [{ amis, recues }, ou] = await Promise.all([BG.amis.lister(), partiesDesAmis().catch(() => ({}))]);
      amis.forEach((a) => { a.partie = a.enLigne ? ou[a.id] || null : null; });
      dernier = { amis, recues };
      rendre(dernier);
      garder(dernier);
    } catch (e) {
      // Serveur injoignable : on garde l'affichage précédent.
    } finally {
      enCours = false;
      if (aRefaire) { aRefaire = false; charger(true); }
    }
  }

  // Un salon vient d'être créé, rejoint ou lancé : on ne recharge que les parties (la liste d'amis ne change pas).
  let enCoursParties = false, partiesARefaire = false;
  async function rafraichirParties() {
    if (!dernier) return charger();
    if (enCoursParties) { partiesARefaire = true; return; }
    enCoursParties = true;
    try {
      const ou = await partiesDesAmis();
      const maintenantEnLigne = (a) => a.enLigne || !!ou[a.id];   // dans une partie toute fraîche = forcément en ligne
      dernier.amis.forEach((a) => { a.enLigne = maintenantEnLigne(a); a.partie = a.enLigne ? ou[a.id] || null : null; });
      rendre(dernier);
    } catch (e) {} finally {
      enCoursParties = false;
      if (partiesARefaire) { partiesARefaire = false; rafraichirParties(); }
    }
  }

  // Les salons des amis sont relus toutes les 4 s (plus bas). On n'écoute plus en direct les 9 tables de parties :
  // chaque onglet d'accueil ajoutait 27 abonnements au serveur, qui le ralentissaient pendant les parties.
  function ecouterParties() {}

  // Clic sur un ami (ou un membre du groupe) : son profil.
  function versProfil(e) {
    const l = e.target.closest(".ba-ami[data-joueur]");
    if (!l || e.target.closest("a, button")) return;
    location.href = "./profil/?id=" + encodeURIComponent(l.dataset.joueur);
  }
  zone.addEventListener("click", versProfil);
  document.getElementById("bandeau-groupe")?.addEventListener("click", versProfil);

  BG.accueil = { rendre, rendreInvite, charger };
  const demarrerDirect = () => { if (BG.joueur) ecouterParties(); };
  if (!document.body.classList.contains("connecte")) rendreInvite();
  else if (BG.joueur) { depuisCache(); charger(); }
  let pourQui = BG.joueur?.id;
  document.addEventListener("bg:joueur", () => { charger(BG.joueur?.id !== pourQui); pourQui = BG.joueur?.id; demarrerDirect(); });
  document.addEventListener("bg:amis-pret", charger);
  document.addEventListener("bg:amis", () => charger(true));
  BG.pret.then(() => { charger(); demarrerDirect(); });
  // Les changements d'amitiés arrivent en direct (événement bg:amis) : la relecture complète n'est qu'un filet de sécurité.
  setInterval(() => { if (!document.hidden) charger(true); }, 30 * 1000);
  // Où sont les amis : vérifié toutes les 4 s (une seule petite requête).
  setInterval(() => { if (!document.hidden && dernier) rafraichirParties(); }, 4 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) charger(); });
})();
