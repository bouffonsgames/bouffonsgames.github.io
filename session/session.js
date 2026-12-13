// Session : plusieurs jeux enchaînés, un classement commun.
// La session vit dans la table « sessions » (fonctions session_* côté base). L'hôte crée la partie de chaque jeu
// avec la fonction serveur du jeu, puis la relie à la session ; tout le monde est envoyé dans la partie.
// À la fin de chaque partie, la base ajoute les points de session (déclencheur session_noter).
(function () {
  const JEUX = {
    "point-barre": { nom: "Qui est le plus ?", detail: "Bluff en vocal · Un perso secret, un ami arbitre", page: "point-barre", rpc: "point_barre", illu: "point-barre.webp?v=3" },
    "fausse-note": { nom: "Fausse Note", detail: "Une note secrète et un imposteur", page: "fausse-note", rpc: "fausse_note", illu: "fausse-note.webp?v=3" },
    "roland-gamos":    { nom: "Roland Gamos", detail: "Feats de rap", page: "roland-gamos", fn: "chaine", jeu: "rap", jeux: ["rap"], illu: "roland-gamos.webp?v=1" },
    "casting-acteurs": { nom: "Casting · Acteurs", detail: "Acteurs qui ont joué ensemble", page: "casting", fn: "chaine", jeu: "cinema", jeux: ["cinema", "films"], illu: "casting.webp?v=2" },
    "casting-films":   { nom: "Casting · Films", detail: "Films reliés par un acteur", page: "casting", fn: "chaine", jeu: "films", jeux: ["cinema", "films"], illu: "casting.webp?v=2" },
    undercover:        { nom: "Undercover", detail: "Trouve l'imposteur", page: "undercover", fn: "undercover", illu: "undercover.webp?v=1" },
    "blind-test":      { nom: "Blind Test", detail: "Artiste et titre", page: "blind-test", fn: "blind-test", illu: "blind-test.webp?v=2" },
    "plus-ou-moins":   { nom: "Plus ou moins", detail: "10 questions de culture G", page: "plus-ou-moins", fn: "plus-ou-moins", illu: "plus-ou-moins.webp?v=1" },
    gribouille:        { nom: "Gribouille", detail: "Dessine, les autres devinent", page: "gribouille", fn: "gribouille", illu: "gribouille.webp?v=3" },
    "petit-bac":       { nom: "Petit Bac Express", detail: "Une lettre, tes catégories, STOP !", page: "petit-bac", rpc: "petit_bac", illu: "petit-bac.webp?v=1" },
    "nom-de-code":     { nom: "Code Name", detail: "Deux équipes, des indices, un assassin", page: "nom-de-code", rpc: "nom_de_code", illu: "nom-de-code.webp?v=1" },
    "loup-garou":      { nom: "Loup-garou", detail: "Les loups contre le village", page: "loup-garou", rpc: "loup_garou", illu: "loup-garou.webp?v=1" },
    "bombe-des-mots":  { nom: "Jeu de la bombe", detail: "Un mot avec la syllabe, vite !", page: "bombe-des-mots", rpc: "bombe", illu: "bombe-des-mots.webp?v=2" },
    memes:             { nom: "Jeu des mèmes", detail: "La meilleure légende gagne", page: "memes", rpc: "memes", illu: "memes.webp?v=1" },
  };

  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());
  const pts = (n) => `${n} pt${n > 1 ? "s" : ""}`;

  let moi = null, session = null, canal = null, sondage = null;

  // ------------------------------------------------------------ Données

  async function rpc(nom, params = {}) {
    if (!moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
    const { data, error } = await BG.sb.rpc(nom, params);
    if (error) throw new Error(error.message || "Le serveur ne répond pas. Réessaie.");
    return data;
  }

  function recevoir(s) {
    if (!s) return;
    if (session && s.id === session.id && s.version < session.version) return;
    session = s;
    rendu();
    envoyerDansLaPartie();
  }

  function suivre(s) {
    arreter();
    session = null;
    recevoir(s);
    history.replaceState(null, "", "?code=" + s.code);
    canal = BG.sb.channel("session-" + s.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions", filter: "id=eq." + s.id }, (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      })
      .subscribe();
    sondage = setInterval(async () => {
      if (!session) return;
      const { data } = await BG.sb.from("sessions").select("*").eq("id", session.id).maybeSingle();
      if (data) recevoir(data); else quitterVue();
    }, 5000);
  }
  function arreter() {
    if (canal) BG.sb.removeChannel(canal);
    if (sondage) clearInterval(sondage);
    canal = sondage = null;
  }
  function quitterVue() {
    arreter();
    session = null;
    history.replaceState(null, "", location.pathname);
    montrer("accueil");
  }

  // ------------------------------------------------------------ Lien avec les jeux

  const lienJeu = (etape) => `../jeux/${JEUX[etape.jeu].page}/?code=${encodeURIComponent(etape.code)}&session=${encodeURIComponent(session.code)}`;
  function memoriser(etape) {
    try { sessionStorage.setItem("bg_session", JSON.stringify({ id: session.id, code: session.code, partie: etape.code })); } catch {}
  }

  // Un jeu vient d'être lancé : tout le monde y va (une seule fois par jeu, pour pouvoir revenir ici ensuite).
  let compteARebours = null;
  function envoyerDansLaPartie() {
    const etape = session?.programme?.[session.etape];
    if (!etape || etape.statut !== "en_cours" || !etape.code || !estMembre()) return;
    const cle = `bg_session_envoye_${session.id}_${session.etape}`;
    try { if (sessionStorage.getItem(cle)) return; sessionStorage.setItem(cle, "1"); } catch { return; }
    memoriser(etape);
    let reste = 3;
    const annonce = $("#ss-annonce");
    const maj = () => {
      annonce.innerHTML = `<div class="ss-depart"><span>C'est parti : <strong>${echapper(JEUX[etape.jeu].nom)}</strong> !</span>` +
        `<a class="bouton plein" href="${lienJeu(etape)}">Y aller ${reste > 0 ? `(${reste})` : ""}</a></div>`;
    };
    maj();
    clearInterval(compteARebours);
    compteARebours = setInterval(() => {
      reste--;
      if (reste <= 0) { clearInterval(compteARebours); location.href = lienJeu(etape); return; }
      maj();
    }, 1000);
  }

  // L'hôte lance le jeu suivant : il crée la partie avec la fonction du jeu, puis la relie à la session.
  async function lancerSuivant() {
    const i = session.etape + 1;
    const etape = session.programme[i];
    if (!etape) throw new Error("Ajoute un jeu au programme.");
    const info = JEUX[etape.jeu];
    const corps = { action: "creer" };
    if (info.jeu) Object.assign(corps, { jeu: info.jeu, jeux: info.jeux });
    let creee;
    if (info.rpc) {
      // Jeux entièrement dans la base (Petit Bac) : la fonction SQL renvoie directement la partie.
      const { data, error } = await BG.sb.rpc(info.rpc, { action: "creer", p_code: null, options: {} });
      if (error || !data?.id) throw new Error(error?.message || "Impossible de créer la partie. Réessaie.");
      creee = data;
    } else {
      const { data, error } = await BG.sb.functions.invoke(info.fn, { body: corps });
      if (error || !data?.partie) throw new Error(data?.erreur || "Impossible de créer la partie. Réessaie.");
      creee = data.partie;
    }
    recevoir(await rpc("session_lancer_etape", { p_id: session.id, p_partie: creee.id, p_code: creee.code }));
  }

  // ------------------------------------------------------------ Affichage

  const montrer = (nom) => document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
  const estMembre = () => session?.joueurs?.some((j) => j.id === moi?.id);
  const estHote = () => session?.hote === moi?.id;

  function rendu() {
    if (!session) return montrer("accueil");
    if (!estMembre()) return quitterVue();
    montrer("session");
    document.body.classList.toggle("ss-hote", estHote());
    document.body.dataset.etat = session.statut;
    $("#ss-code").textContent = session.code;
    $("#ss-joueurs").innerHTML = session.joueurs.map((j) => `<div class="puce-joueur"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (j.id === session.hote ? `<span class="hote">hôte</span>` : "") + `</div>`).join("");
    BG.amis?.blocInviter($("#inviter-amis"), session.code, "session");
    renduProgramme();
    renduClassement();
    renduAction();
  }

  function etiquetteEtape(e) {
    if (e.statut === "en_cours") return `<span class="ss-etat en-cours">En cours</span>`;
    if (e.statut === "passee") return `<span class="ss-etat passee">Passé</span>`;
    if (e.statut === "finie") {
      const gagnants = (e.resultats || []).filter((r) => Number(r.rang) === 1).map((r) => r.pseudo);
      return `<span class="ss-etat finie">${gagnants.length ? "🏆 " + echapper(gagnants.join(", ")) : "Fini"}</span>`;
    }
    return "";
  }

  function renduProgramme() {
    const prog = session.programme || [];
    const modifiable = (i) => estHote() && session.statut !== "finie" && i > session.etape;
    $("#ss-compte").textContent = prog.length ? `${prog.length} jeu${prog.length > 1 ? "x" : ""}` : "";
    $("#ss-programme").innerHTML = prog.length ? prog.map((e, i) => {
      const info = JEUX[e.jeu] || { nom: e.jeu, illu: "" };
      const fini = e.statut === "finie" || e.statut === "passee";
      return `<li class="ss-etape ${e.statut}${i === session.etape ? " actuelle" : ""}" data-i="${i}">
        <span class="ss-num">${fini ? "✓" : i + 1}</span>
        <span class="ss-vignette" style="--illu:url(../img/jeux/${info.illu})"></span>
        <span class="ss-nom"><b>${echapper(info.nom)}</b><small>${echapper(info.detail || "")}</small></span>
        ${etiquetteEtape(e)}
        ${e.statut === "en_cours" && e.code ? `<a class="ss-rejoindre" href="${lienJeu(e)}">Rejoindre →</a>` : ""}
        ${modifiable(i) ? `<span class="ss-outils">
          <button type="button" data-monter="${i}" title="Monter" ${i <= session.etape + 1 ? "disabled" : ""}>↑</button>
          <button type="button" data-descendre="${i}" title="Descendre" ${i === prog.length - 1 ? "disabled" : ""}>↓</button>
          <button type="button" data-retirer="${i}" title="Retirer">✕</button></span>` : ""}
      </li>`;
    }).join("") : `<li class="ss-vide">${estHote() ? "Ajoute des jeux ci-dessous" : "L'hôte prépare le programme…"}</li>`;
    $("#ss-ajout").style.display = estHote() && session.statut !== "finie" ? "" : "none";
  }

  function renduClassement() {
    const points = session.points || {};
    const lignes = session.joueurs.map((j) => ({ ...j, points: Number(points[j.id] || 0) }))
      .sort((a, b) => b.points - a.points || a.pseudo.localeCompare(b.pseudo));
    const joues = (session.programme || []).filter((e) => e.statut === "finie").length;
    $("#ss-avancee").textContent = `${joues}/${(session.programme || []).length} jeux joués`;
    $("#ss-classement").innerHTML = lignes.map((j) => {
      const rang = 1 + lignes.filter((x) => x.points > j.points).length;
      const podium = j.points > 0 && rang <= 3 ? ` p${rang}` : "";
      return `<div class="ss-ligne${podium}"><span class="rang">${rang}</span><span class="nom">${rang === 1 && j.points > 0 ? "👑 " : ""}${echapper(j.pseudo)}` +
        `${j.id === moi.id ? '<span class="toi">toi</span>' : ""}</span><span class="score">${j.points}<small>${j.points > 1 ? "pts" : "pt"}</small></span></div>`;
    }).join("");
  }

  function renduAction() {
    const prog = session.programme || [];
    const courant = prog[session.etape];
    const suivant = prog[session.etape + 1];
    const principal = $("#ss-principal"), secondaire = $("#ss-secondaire"), info = $("#ss-info");
    principal.style.display = secondaire.style.display = "none";
    principal.onclick = secondaire.onclick = null;
    let texte = "";
    if (session.statut === "finie") {
      const lignes = session.joueurs.map((j) => ({ ...j, points: Number(session.points?.[j.id] || 0) })).sort((a, b) => b.points - a.points);
      texte = lignes[0]?.points ? `Session terminée : ${lignes[0].pseudo} gagne avec ${pts(lignes[0].points)} !` : "Session terminée.";
      principal.style.display = "";
      principal.textContent = "Nouvelle session";
      principal.onclick = () => { history.replaceState(null, "", location.pathname); quitterVue(); };
    } else if (courant?.statut === "en_cours") {
      principal.style.display = "";
      principal.textContent = `Rejoindre la partie : ${JEUX[courant.jeu].nom}`;
      principal.onclick = () => { memoriser(courant); location.href = lienJeu(courant); };
      texte = "";
      if (estHote()) {
        secondaire.style.display = "";
        secondaire.textContent = suivant ? `Passer à : ${JEUX[suivant.jeu].nom}` : "";
        if (!suivant) secondaire.style.display = "none";
        secondaire.onclick = () => action(secondaire, lancerSuivant, "Lancement…");
      }
    } else if (estHote()) {
      principal.style.display = "";
      if (suivant) {
        principal.textContent = session.statut === "salon" ? `Lancer la session : ${JEUX[suivant.jeu].nom}` : `Lancer le jeu suivant : ${JEUX[suivant.jeu].nom}`;
        principal.onclick = () => action(principal, lancerSuivant, "Lancement…");
        if (session.statut === "en_cours") {
          secondaire.style.display = "";
          secondaire.textContent = "Terminer la session";
          secondaire.onclick = () => action(secondaire, async () => recevoir(await rpc("session_terminer", { p_id: session.id })));
        }
      } else if (session.statut === "en_cours") {
        principal.textContent = "Terminer la session";
        principal.onclick = () => action(principal, async () => recevoir(await rpc("session_terminer", { p_id: session.id })));
        texte = "Tous les jeux sont joués.";
      } else {
        principal.style.display = "none";
        texte = "";
      }
    } else {
      texte = "En attente de l'hôte…";
    }
    info.textContent = texte;
  }

  async function action(bouton, faire, attente) {
    const texte = bouton.textContent;
    bouton.disabled = true; $("#erreur-session").textContent = "";
    if (attente) bouton.textContent = attente;
    try { await faire(); } catch (err) { $("#erreur-session").textContent = err.message; }
    finally { bouton.disabled = false; if (bouton.textContent === attente) bouton.textContent = texte; }
  }

  // ------------------------------------------------------------ Programme (hôte)

  const suiteActuelle = () => (session.programme || []).slice(session.etape + 1).map((e) => e.jeu);
  async function changerSuite(suite) {
    try { recevoir(await rpc("session_programme", { p_id: session.id, p_suite: suite })); }
    catch (err) { $("#erreur-session").textContent = err.message; }
  }
  $("#ss-catalogue").innerHTML = Object.entries(JEUX).map(([id, j]) =>
    `<button type="button" class="ss-jeu" data-ajouter="${id}" style="--illu:url(../img/jeux/${j.illu})"><b>${echapper(j.nom)}</b><span>+</span></button>`).join("");
  $("#ss-catalogue").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ajouter]");
    if (b) changerSuite([...suiteActuelle(), b.dataset.ajouter]);
  });
  $("#ss-tous").addEventListener("click", () => {
    const tous = ["roland-gamos", "casting-acteurs", "undercover", "blind-test", "plus-ou-moins", "gribouille", "petit-bac"];
    changerSuite([...suiteActuelle(), ...tous]);
  });
  $("#ss-programme").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !session) return;
    const debut = session.etape + 1, suite = suiteActuelle();
    if (b.dataset.retirer !== undefined) suite.splice(Number(b.dataset.retirer) - debut, 1);
    else if (b.dataset.monter !== undefined) { const k = Number(b.dataset.monter) - debut; if (k > 0) [suite[k - 1], suite[k]] = [suite[k], suite[k - 1]]; }
    else if (b.dataset.descendre !== undefined) { const k = Number(b.dataset.descendre) - debut; if (k < suite.length - 1) [suite[k + 1], suite[k]] = [suite[k], suite[k + 1]]; }
    else return;
    changerSuite(suite);
  });

  // ------------------------------------------------------------ Boutons

  $("#creer").addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true; $("#erreur-accueil").textContent = "";
    try { suivre(await rpc("session_creer")); } catch (err) { $("#erreur-accueil").textContent = err.message; }
    finally { b.disabled = false; }
  });
  $("#form-rejoindre").addEventListener("submit", async (e) => {
    e.preventDefault(); $("#erreur-accueil").textContent = "";
    try { suivre(await rpc("session_rejoindre", { p_code: $("#champ-code").value })); }
    catch (err) { $("#erreur-accueil").textContent = err.message; }
  });
  $("#champ-code").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });
  $("#quitter").addEventListener("click", async () => {
    if (!session) return;
    if (session.statut === "en_cours" && !confirm("Quitter la session ? Tes points de session seront perdus.")) return;
    try { await rpc("session_quitter", { p_id: session.id }); } catch { /* rien */ }
    try { sessionStorage.removeItem("bg_session"); } catch {}
    quitterVue();
  });
  $("#copier-lien").addEventListener("click", async (e) => {
    const lien = location.origin + location.pathname + "?code=" + session.code;
    try { await navigator.clipboard.writeText(lien); e.target.textContent = "Lien copié !"; } catch { e.target.textContent = lien; }
    setTimeout(() => { e.target.textContent = "Copier le lien"; }, 2500);
  });

  // ------------------------------------------------------------ Démarrage

  async function demarrer(joueur) {
    if (!joueur || moi) return;
    moi = joueur;
    const code = new URLSearchParams(location.search).get("code");
    if (!code) return montrer("accueil");
    try { suivre(await rpc("session_rejoindre", { p_code: code })); }
    catch (err) { montrer("accueil"); $("#erreur-accueil").textContent = err.message; }
  }
  montrer("accueil");
  document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
  BG.pret.then(() => demarrer(BG.joueur));
})();
