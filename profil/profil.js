// Page profil : photo, pseudo, statistiques. Les données viennent de la fonction mon_profil().
(function () {
  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const JEUX = {
    "en-rang": "En rang !",
    "point-barre": "Qui est le plus ?",
    "fausse-note": "Fausse Note",
    "roland-gamos": "Roland Gamos", casting: "Casting", undercover: "Undercover", "blind-test": "Blind Test",
    "plus-ou-moins": "Plus ou moins", gribouille: "Gribouille", "petit-bac": "Petit Bac", motus: "Motus", bestioles: "Bestioles", "chaud-bouillant": "Chaud Bouillant",
    "nom-de-code": "Code Name", "loup-garou": "Loup-garou", memes: "Jeu des mèmes", "bombe-des-mots": "Jeu de la bombe", "puissance-4": "Puissance 4", "ile-de-fortune": "Monopoly",
  };
  // Profil d'un ami : profil/?id=<son id>. Sinon, c'est mon profil.
  const cible = (new URLSearchParams(location.search).get("id") || "").toLowerCase();
  const ami = () => /^[0-9a-f-]{36}$/.test(cible) && !!BG.joueur && cible !== BG.joueur.id;
  const image = (jeu) => jeu === "point-barre" ? "../img/jeux/point-barre.webp?v=3" : jeu === "fausse-note" ? "../img/jeux/fausse-note.webp?v=3" : `../img/jeux/${jeu}.webp`;
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  // ------------------------------------------------------------ En-tête de la page

  function afficherIdentite() {
    const j = BG.joueur;
    if (!j || ami()) return;
    BG.poserAvatar($("#grand-avatar"), j.pseudo, j.avatar);
    $("#nom").textContent = j.pseudo;
    $("#depuis").textContent = j.cree_le
      ? "Bouffon depuis le " + new Date(j.cree_le).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
    $("#retirer-photo").style.display = j.avatar ? "" : "none";
    if (document.activeElement !== $("#nouveau-pseudo")) $("#nouveau-pseudo").value = j.pseudo;
    majAidePseudo();
  }

  // ------------------------------------------------------------ Statistiques

  function afficherAmi(d) {
    BG.poserAvatar($("#grand-avatar"), d.pseudo, d.avatar);
    $("#nom").textContent = d.pseudo;
    document.title = d.pseudo + " · Bouffons Games";
    const depuis = d.cree_le ? "Bouffon depuis le " + new Date(d.cree_le).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
    const statut = BG.amis?.enLigne?.(d.vu_le) ? "En ligne" : d.vu_le ? "Vu " + quand(d.vu_le) : "";
    $("#depuis").innerHTML = echapper(depuis) + (statut ? ` · <span class="statut-ami${statut === "En ligne" ? " en-ligne" : ""}">${echapper(statut)}</span>` : "");
    const c = { nom: "classique", cadre: "aucun", ...(d.cosmetiques || {}) };
    $("#nom").className = c.nom !== "classique" ? "nom-colore nom-" + c.nom : "";
    const av = $("#grand-avatar");
    av.className = "grand-avatar" + (av.classList.contains("a-photo") ? " a-photo" : "") + (c.cadre !== "aucun" ? " cadre cadre-" + c.cadre : "");
  }

  async function chargerStats() {
    const { data, error } = ami() ? await BG.sb.rpc("profil_joueur", { cible }) : await BG.sb.rpc("mon_profil");
    if (ami() && error) {
      const pasAmi = (error.message || "").includes("pas_ami");
      $("#nom").textContent = pasAmi ? "Profil privé" : "Profil introuvable";
      $("#depuis").textContent = pasAmi ? "Visible seulement par ses amis." : "";
      $("#grand-avatar").textContent = "?";
      $("#tuiles").innerHTML = ""; $("#recentes").innerHTML = "";
      return;
    }
    if (error || !data) { $("#tuiles").innerHTML = `<div class="vide">Statistiques indisponibles.</div>`; return; }
    if (ami()) afficherAmi(data);
    const parties = Number(data.parties), victoires = Number(data.victoires);
    const taux = parties ? Math.round((victoires / parties) * 100) : 0;
    $("#chiffres").innerHTML = [
      [parties, parties > 1 ? "parties" : "partie"],
      [victoires, victoires > 1 ? "victoires" : "victoire"],
      ...(parties ? [[taux + " %", "de victoires"]] : []),
      [Number(data.amis), Number(data.amis) > 1 ? "amis" : "ami"],
    ].map(([n, t]) => `<span class="chiffre"><b>${n}</b>${t}</span>`).join("");

    const parJeu = Object.fromEntries((data.jeux || []).map((x) => [x.jeu, x]));
    const ordre = Object.keys(JEUX).sort((a, b) => (parJeu[b]?.parties || 0) - (parJeu[a]?.parties || 0));
    $("#tuiles").innerHTML = ordre.map((id) => {
      const s = parJeu[id];
      const v = Number(s?.victoires || 0), n = Number(s?.parties || 0), r = s?.rang ? Number(s.rang) : null;
      return `<div class="tuile${n ? "" : " jamais"}"><img src="${image(id)}" alt="" loading="lazy">` +
        `<div class="nom-jeu">${JEUX[id]}</div>` +
        `<div class="v">${v} <small>${v > 1 ? "victoires" : "victoire"}</small></div>` +
        `<div class="detail">${n ? pluriel(n, "partie") : "Pas encore joué"}${r ? `<span class="rang${r <= 3 ? " r" + r : ""}">${r}${r === 1 ? "er" : "e"}</span>` : ""}</div></div>`;
    }).join("");

    const recentes = data.recentes || [];
    $("#recentes").innerHTML = recentes.length ? recentes.map((p) =>
      `<div class="partie"><img src="${image(p.jeu)}" alt="">` +
      `<span class="jeu">${echapper(JEUX[p.jeu] || p.jeu)}<br><span class="quand">${quand(p.le)}</span></span>` +
      `<span class="res${p.gagne ? " gagne" : ""}">${p.gagne ? "Victoire" : "Défaite"}</span></div>`).join("")
      : `<div class="vide">Aucune partie pour l'instant.</div>`;
  }

  function quand(date) {
    const d = new Date(date), min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 60) return `il y a ${Math.max(1, min)} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `il y a ${h} h`;
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  }

  // ------------------------------------------------------------ Photo

  // Recadre au centre en carré 256 x 256 et compresse (≈ 15 à 40 Ko).
  async function preparer(fichier) {
    const url = URL.createObjectURL(fichier);
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      const cote = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (img.naturalWidth - cote) / 2, (img.naturalHeight - cote) / 2, cote, cote, 0, 0, 256, 256);
      const blob = (await new Promise((ok) => c.toBlob(ok, "image/webp", 0.85)));
      if (blob && blob.type === "image/webp") return blob;
      return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    } finally { URL.revokeObjectURL(url); }
  }

  function aidePhoto(texte, genre = "") { const a = $("#aide-photo"); a.className = "aide" + (genre ? " " + genre : ""); a.textContent = texte; }

  async function envoyerPhoto(fichier) {
    if (!fichier) return;
    if (!fichier.type.startsWith("image/")) return aidePhoto("Ce fichier n'est pas une image.", "erreur");
    const zone = document.querySelector(".photo-zone");
    zone.classList.add("charge"); aidePhoto("Envoi…");
    try {
      const blob = await preparer(fichier);
      if (!blob) throw new Error("image");
      const chemin = BG.joueur.id + ".webp";
      const { error } = await BG.sb.storage.from("avatars").upload(chemin, blob, { upsert: true, contentType: blob.type, cacheControl: "60" });
      if (error) throw error;
      const adresse = `${BG_CONFIG.supabaseUrl}/storage/v1/object/public/avatars/${chemin}?v=${Date.now()}`;
      const { error: e2 } = await BG.sb.rpc("changer_avatar", { p: adresse });
      if (e2) throw e2;
      BG.majJoueur({ ...BG.joueur, avatar: adresse });
      afficherIdentite();
      aidePhoto("Photo mise à jour.", "ok");
    } catch (err) {
      aidePhoto(err?.message === "image" ? "Impossible de lire cette image." : "Envoi impossible. Réessaie.", "erreur");
    } finally { zone.classList.remove("charge"); }
  }
  ["#fichier-photo", "#fichier-photo-2"].forEach((s) => $(s).addEventListener("change", (e) => { envoyerPhoto(e.target.files[0]); e.target.value = ""; }));

  $("#retirer-photo").addEventListener("click", async (e) => {
    e.target.disabled = true;
    try {
      const { error } = await BG.sb.rpc("changer_avatar", { p: null });
      if (error) throw error;
      BG.sb.storage.from("avatars").remove([BG.joueur.id + ".webp"]).catch(() => {});
      BG.majJoueur({ ...BG.joueur, avatar: null });
      afficherIdentite();
      aidePhoto("Photo retirée.", "ok");
    } catch { aidePhoto("Impossible pour l'instant. Réessaie.", "erreur"); }
    finally { e.target.disabled = false; }
  });

  // ------------------------------------------------------------ Pseudo (une fois par 24 h)

  function prochainChangement() {
    const d = BG.joueur?.pseudo_change_le;
    const fin = d ? new Date(new Date(d).getTime() + 864e5) : null;
    if (!fin || fin <= new Date()) return null;
    const h = fin.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    return fin.toDateString() === new Date().toDateString() ? `aujourd'hui à ${h}` : `demain à ${h}`;
  }
  function aidePseudo(texte, genre = "") { const a = $("#aide-pseudo"); a.className = "aide" + (genre ? " " + genre : ""); a.textContent = texte; }
  function majAidePseudo() {
    const p = prochainChangement();
    aidePseudo(p ? `Prochain changement ${p}.` : "Modifiable une fois par 24 h.");
  }

  $("#form-pseudo-profil").addEventListener("submit", async (e) => {
    e.preventDefault();
    const p = $("#nouveau-pseudo").value.trim();
    if (p === BG.joueur?.pseudo) return;
    if (!BG.FORMAT_PSEUDO.test(p)) return aidePseudo("2 à 20 caractères : lettres, chiffres, point, tiret ou _.", "erreur");
    const b = $("#enregistrer-pseudo");
    b.disabled = true;
    const { data, error } = await BG.sb.rpc("changer_pseudo", { p });
    b.disabled = false;
    if (error) {
      const m = error.message || "";
      if (m.includes("pris")) return aidePseudo("Ce pseudo est déjà pris.", "erreur");
      if (m.includes("trop_tot")) return aidePseudo(`Prochain changement ${prochainChangement() || "bientôt"}.`, "erreur");
      if (m.includes("format")) return aidePseudo("2 à 20 caractères : lettres, chiffres, point, tiret ou _.", "erreur");
      return aidePseudo("Impossible pour l'instant. Réessaie.", "erreur");
    }
    const casse = data.toLowerCase() === BG.joueur.pseudo.toLowerCase();
    BG.majJoueur({ ...BG.joueur, pseudo: data, pseudo_change_le: casse ? BG.joueur.pseudo_change_le : new Date().toISOString() });
    $("#nouveau-pseudo").blur();
    afficherIdentite();
    aidePseudo("Pseudo changé.", "ok");
  });

  // ------------------------------------------------------------ Personnalisation

  const OU = { theme: "Le site", nom: "Ton pseudo, partout", cadre: "Ta photo, partout", bombe: "Jeu de la bombe", des: "Jeux de plateau" };
  let categorie = "theme";

  function apercu(cat, x) {
    const j = BG.joueur || { pseudo: "?" };
    if (cat === "theme") {
      const [fond, a, b] = x.apercu;
      return `<span class="ap-theme${x.sombre ? " sombre" : ""}" style="--f:${fond};--a:${a};--b:${b}"><i></i><i></i><b></b><b></b></span>`;
    }
    if (cat === "nom") return `<span class="ap-nom"><span class="${x.id === "classique" ? "" : "nom-colore nom-" + x.id}">${echapper(j.pseudo)}</span></span>`;
    if (cat === "cadre") return `<span class="ap-cadre"><span class="ap-avatar${BG.classePhoto(j.avatar)}${x.id === "aucun" ? "" : " cadre cadre-" + x.id}" style="${BG.stylePhoto(j.avatar)}">${echapper((j.pseudo || "?")[0].toUpperCase())}</span></span>`;
    if (cat === "bombe") return `<span class="ap-bombe" style="${BG.perso.styleBombe(x.id)}">${BG.perso.svgBombe(x.id, "ap-" + x.id)}<b>ABC</b></span>`;
    if (cat === "des") return `<span class="ap-des">${BG.perso.htmlDe(5, x.id)}${BG.perso.htmlDe(3, x.id)}</span>`;
    return "";
  }

  function rendrePerso() {
    if (!BG.perso || !BG.joueur) return;
    const choisi = BG.perso.mesChoix()[categorie];
    document.querySelectorAll(".perso-onglets button").forEach((b) => b.setAttribute("aria-selected", b.dataset.cat === categorie));
    $("#perso-choix").innerHTML = `<div class="perso-ou">${OU[categorie]}</div>` + BG.perso.CATALOGUE[categorie].map((x) =>
      `<button type="button" class="option${x.id === choisi ? " choisi" : ""}" data-id="${x.id}" aria-pressed="${x.id === choisi}">` +
      `<span class="option-apercu">${apercu(categorie, x)}</span><span class="option-nom">${echapper(x.nom)}</span>` +
      `<span class="coche" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3 3 7-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>`).join("");
  }

  function decorerEntete() {
    if (!BG.perso || !BG.joueur || ami()) return;
    const c = BG.perso.mesChoix();
    const h = $("#nom"), av = $("#grand-avatar");
    h.className = c.nom !== "classique" ? "nom-colore nom-" + c.nom : "";
    av.className = "grand-avatar" + (av.classList.contains("a-photo") ? " a-photo" : "") + (c.cadre !== "aucun" ? " cadre cadre-" + c.cadre : "");
  }

  document.querySelector(".perso-onglets").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cat]");
    if (!b) return;
    categorie = b.dataset.cat;
    $("#aide-perso").textContent = "";
    rendrePerso();
  });
  $("#perso-choix").addEventListener("click", async (e) => {
    const b = e.target.closest(".option");
    if (!b || b.classList.contains("choisi")) return;
    const a = $("#aide-perso");
    a.className = "aide"; a.textContent = "";
    try {
      const p = BG.perso.choisir(categorie, b.dataset.id);
      rendrePerso(); decorerEntete();
      await p;
    } catch {
      a.className = "aide erreur"; a.textContent = "Impossible pour l'instant. Réessaie.";
      rendrePerso(); decorerEntete();
    }
  });

  const deconnecter = $("#deconnecter");
  deconnecter.addEventListener("click", async () => {
    if (!BG.joueur || ami() || deconnecter.disabled) return;
    const message = $("#erreur-deconnexion");
    message.hidden = true;
    deconnecter.disabled = true;
    try {
      const { error } = await BG.sb.auth.signOut({ scope: "local" });
      if (error) throw error;
      for (const cle of ["bg_bandeau", "bg_page_amis"]) {
        try { localStorage.removeItem(cle); } catch {}
      }
      BG.majJoueur(null);
      location.replace("../");
    } catch {
      message.textContent = "Impossible de se déconnecter. Réessaie.";
      message.hidden = false;
      deconnecter.disabled = false;
    }
  });

  // ------------------------------------------------------------ Démarrage

  let statsPour = null;
  function demarrer() {
    const modeAmi = ami();
    document.body.classList.toggle("profil-ami", modeAmi);
    $("#bloc-deconnexion").hidden = !BG.joueur || modeAmi;
    if (modeAmi) {
      document.getElementById("badge-joueur")?.removeAttribute("aria-current");
      $("#titre-jeux").textContent = "Ses jeux";
    }
    afficherIdentite();
    decorerEntete();
    rendrePerso();
    const qui = modeAmi ? cible : BG.joueur?.id;
    if (qui && statsPour !== qui) { statsPour = qui; chargerStats(); }
  }
  document.addEventListener("bg:joueur", demarrer);
  if (ami()) demarrer();
  afficherIdentite();
  decorerEntete();
  rendrePerso();
  BG.pret.then(demarrer);
})();
