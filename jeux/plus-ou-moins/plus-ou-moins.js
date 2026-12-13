// Plus ou moins : affichage et actions. Les questions, les réponses et les points sont gérés par la fonction serveur "plus-ou-moins".
(function () {
  const QUESTION_MS = 10000, REVELATION_MS = 4000;
  const THEMES = {
    rap: "🎤 Rap", foot: "⚽ Foot", films: "🎬 Films", celebrites: "⭐ Célébrités", geo: "🌍 Pays et villes",
    fortune: "💰 Fortune des stars", musique: "🎧 Musique", abonnes: "📱 Abonnés", certifs: "💿 Ventes d'albums",
    voitures: "🏎️ Voitures", palmares: "🏆 Palmarès", youtube: "▶️ Vues YouTube", quotidien: "🛒 Prix",
  };
  const NB_QUESTIONS = 10;

  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());

  let moi = null, partie = null, canal = null, sondage = null;
  let tempsReelOk = false, ticSondage = 0;
  let tempsEnvoye = null;
  let essaisTemps = 0, versionEssais = null;
  const pauseTemps = (v) => { if (v !== versionEssais) { versionEssais = v; essaisTemps = 0; } return Math.min(8000, 1000 * 2 ** essaisTemps++); };
  let monChoix = { q: 0, choix: null };   // ce que j'ai répondu à la question en cours
  let pointsAvant = null;

  // ------------------------------------------------------------ Serveur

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
      ? BG.sb.rpc("partie_rapide", { p_jeu: "plus-ou-moins", p_action: action, p_code: donnees.code ?? null })
      : BG.sb.functions.invoke("plus-ou-moins", { body: { action, ...donnees } }));
    if (data?.maintenant) calerHorloge(data.maintenant, t0, Date.now());
    if (error) throw new Error("Connexion au serveur impossible. Réessaie.");
    if (data?.erreur) throw new Error(data.erreur);
    // Dans le salon : on réveille la fonction du jeu en avance, pour que « Lancer la partie » réponde tout de suite.
    if (action === "creer" || action === "rejoindre") BG.sb.functions.invoke("plus-ou-moins", { body: { action: "reveil" } }).catch(() => {});
    return data;
  }

  function recevoir(nouvelle) {
    if (!nouvelle) return;
    if (partie && nouvelle.id === partie.id && nouvelle.version < partie.version) return;
    partie = nouvelle;
    if (partie.numero_q !== monChoix.q) monChoix = { q: partie.numero_q, choix: null };
    // Page rechargée pendant la révélation : mon choix est dans la révélation.
    const revele = partie.revelation?.choix?.[moi.id];
    if (revele) monChoix.choix = revele;
    rendu();
  }

  function suivre(p) {
    arreterSuivi();
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.direct("partie:" + p.id, { pm_parties: (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      } })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;   // onglet caché : on ne sollicite pas le serveur pour rien
      if (tempsReelOk && ++ticSondage % 3) return;   // le direct marche : relecture de secours toutes les 12 s seulement
      const { data } = await BG.sb.from("pm_parties").select("*").eq("id", partie.id).maybeSingle();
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
    partie = null;
    history.replaceState(null, "", location.pathname);
    montrer("accueil");
  }

  // ------------------------------------------------------------ Affichage

  const montrer = (nom) => document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));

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
    $("#salon-code").textContent = partie.code;
    $("#salon-joueurs").innerHTML = partie.joueurs.map((j) => `<div class="puce-joueur" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (j.id === partie.hote ? `<span class="hote">hôte</span>` : "") + `</div>`).join("");
    BG.amis?.blocInviter($("#inviter-amis"), partie.code);
    const n = partie.joueurs.length;
    $("#salon-info").textContent = !hote ? "En attente de l'hôte…"
      : n === 1 ? "Seul : bats ton record"
      : `${n} joueurs`;
    $("#lancer").style.display = hote ? "" : "none";
  }

  function remplirCarte(el, c) {
    const visuel = el.querySelector(".visuel");
    if (c?.image) { visuel.style.backgroundImage = `url("${c.image}")`; visuel.classList.add("photo"); visuel.textContent = ""; }
    else { visuel.style.backgroundImage = ""; visuel.classList.remove("photo"); visuel.textContent = c?.emoji || "❔"; }
    visuel.classList.toggle("pochette", c?.forme === "pochette");
    visuel.classList.toggle("cadre", c?.forme === "photo");
    visuel.classList.toggle("drapeau", c?.forme === "drapeau");
    visuel.classList.toggle("affiche", c?.forme === "affiche");
    visuel.classList.toggle("portrait", c?.forme === "portrait");
    el.querySelector(".nom").textContent = c?.nom || "";
    el.querySelector(".detail").textContent = c?.detail || "";
    // Fond de la carte : la même image floutée ; sans image, l'emoji en grand filigrane.
    el.classList.toggle("avec-image", !!c?.image);
    if (c?.image) el.style.setProperty("--img", `url("${String(c.image).replace(/"/g, "%22")}")`); else el.style.removeProperty("--img");
    el.querySelector(".filigrane").textContent = c?.image ? "" : (c?.emoji || "");
  }

  function renduJeu() {
    montrer("jeu");
    const p = partie;
    const revele = p.statut === "revelation";
    const avant = p.statut === "question" && maintenant() < new Date(p.debut).getTime();
    const mien = p.joueurs.find((j) => j.id === moi.id);
    const arene = $("#arene");
    arene.classList.toggle("revele", revele);
    arene.classList.toggle("avant", avant);
    $("#pastille-question").textContent = [`Question ${p.numero_q}/${NB_QUESTIONS}`, THEMES[p.question?.theme], p.question?.source].filter(Boolean).join(" · ");

    // Mes points (petit saut quand j'en gagne un)
    const points = mien?.score ?? 0;
    $("#mes-points").innerHTML = `<span class="${pointsAvant !== null && points > pointsAvant ? "gagne" : ""}">${points}</span> pt${points > 1 ? "s" : ""}`;
    pointsAvant = points;

    const q = p.question;
    $("#question").textContent = q?.texte || "";
    remplirCarte($("#choix-a"), q?.a);
    remplirCarte($("#choix-b"), q?.b);
    const r = p.revelation;
    $("#choix-a .valeur").textContent = revele && r ? r.a : "";
    $("#choix-b .valeur").textContent = revele && r ? r.b : "";

    const peutJouer = p.statut === "question" && !avant && !monChoix.choix;
    ["a", "b"].forEach((c) => {
      const el = $("#choix-" + c);
      el.disabled = !peutJouer;
      el.classList.toggle("mien", monChoix.choix === c);
      el.classList.toggle("bonne", revele && r?.bonne === c);
    });
    document.querySelector(".duel").classList.toggle("repondu", !!monChoix.choix && !revele);

    $("#evenement").textContent = p.dernier_evenement || "";
    renduSurvivants($("#survivants"), p);
    renduHistorique($("#historique"), [...p.historique].reverse());
  }

  function renduSurvivants(zone, p) {
    const tries = [...p.joueurs].sort((a, b) => b.score - a.score || a.pseudo.localeCompare(b.pseudo));
    zone.innerHTML = tries.map((j, i) => {
      let etat = "";
      if (p.statut === "question") etat = p.ont_repondu?.includes(j.id) ? `<span class="etat ok">a répondu</span>` : `<span class="etat">…</span>`;
      if (p.statut === "revelation" && p.revelation) {
        const c = p.revelation.choix?.[j.id];
        etat = c === p.revelation.bonne ? `<span class="etat bon">+1</span>` : `<span class="etat rate">${c ? "✗" : "trop tard"}</span>`;
      }
      const rang = i > 0 && tries[i - 1].score === j.score ? "" : `${i + 1}`;
      return `<div class="survivant${j.gagne ? " gagnant" : ""}" data-joueur="${j.id}"><span class="rang">${rang}</span><span class="initiale">${initiale(j.pseudo)}</span>` +
        `<span class="nom">${echapper(j.pseudo)}${j.id === moi.id ? '<span class="moi">toi</span>' : ""}</span>${etat}` +
        `<span class="points">${j.score}</span></div>`;
    }).join("");
  }

  function renduHistorique(zone, liste) {
    zone.innerHTML = liste.map((h) => `<div class="passee"><div class="texte">${h.numero}. ${echapper(h.texte)}</div><div class="ligne">` +
      ["a", "b"].map((c) => `<div class="cote${h.bonne === c ? " gagne" : ""}"><span>${echapper(h[c].nom)}</span><span>${echapper(h[c].affichage)}</span></div>`).join("") +
      `</div></div>`).join("") || `<div class="vide">Aucune question pour l'instant</div>`;
  }

  function renduFin() {
    montrer("fin");
    const p = partie;
    const solo = p.joueurs.length === 1;
    const mien = p.joueurs.find((j) => j.id === moi.id);
    const score = mien?.score ?? 0;
    let detail = p.dernier_evenement || "";
    if (solo) {
      // Record personnel, gardé sur cet appareil.
      const cle = "bg_record_pm";
      let record = 0;
      try { record = Number(localStorage.getItem(cle) || 0); } catch {}
      const nouveau = score > record;
      if (nouveau) try { localStorage.setItem(cle, String(score)); } catch {}
      $("#fin-titre").textContent = `${score}/${NB_QUESTIONS}`;
      $("#fin-detail").innerHTML = (nouveau ? `<span class="record">Nouveau record !</span>` : `Ton record : ${record}`);
    } else {
      const egalite = p.joueurs.filter((j) => j.gagne).length > 1;
      $("#fin-titre").textContent = mien?.gagne ? (egalite ? "Égalité !" : "Tu as gagné !") : "Perdu !";
      $("#fin-detail").textContent = detail;
    }
    BG.classementFin($("#fin-classement"), p.joueurs.map((j) => ({ id: j.id, nom: j.pseudo, score: j.score, moi: j.id === moi.id })),
      { unite: "/" + NB_QUESTIONS });
    renduHistorique($("#fin-historique"), [...p.historique].reverse().slice(0, NB_QUESTIONS));
    const hote = p.hote === moi.id;
    $("#rejouer").style.display = hote ? "" : "none";
    $("#erreur-fin").textContent = hote ? "" : "En attente de l'hôte…";
    $("#erreur-fin").style.color = hote ? "" : "var(--gris-texte)";
  }

  // ------------------------------------------------------------ Minuteur (10 fois par seconde)

  let etaitAvant = false;
  setInterval(() => {
    const p = partie;
    if (!p || !["question", "revelation"].includes(p.statut) || !p.fin_phase) return;
    const t = maintenant();
    const debut = new Date(p.debut).getTime(), fin = new Date(p.fin_phase).getTime();
    const avant = p.statut === "question" && t < debut;
    if (etaitAvant && !avant) renduJeu();   // top départ : on débloque les cartes
    etaitAvant = avant;

    const total = p.statut === "question" ? QUESTION_MS : REVELATION_MS;
    const restant = avant ? total : fin - t;
    $("#barre").style.transform = `scaleX(${Math.max(0, Math.min(1, restant / total))})`;
    $("#barre").classList.toggle("urgent", p.statut === "question" && restant < 3000);
    BG.texte("#secondes", Math.max(0, Math.ceil(restant / 1000)) + " s");
    const mien = p.joueurs.find((j) => j.id === moi.id);
    BG.texte("#phase", p.statut === "revelation" ? "Question suivante…" : avant ? "Prêt ?"
      : monChoix.choix ? "En attente des autres…" : "Choisis une carte !");

    // L'hôte demande la suite en premier ; les relances s'espacent si le serveur rame (1 s, 2 s, 4 s, 8 s).
    if (t > fin + 400 + (p.hote === moi?.id ? 0 : 1200 + ((moi?.id || "").charCodeAt(0) % 5) * 200) && tempsEnvoye !== p.version) {
      const version = p.version;
      tempsEnvoye = version;
      appel("temps", { id: p.id })
        .then((r) => { recevoir(r.partie); if (!r.partie || r.partie.version === version) setTimeout(() => { if (tempsEnvoye === version) tempsEnvoye = null; }, pauseTemps(version)); })
        .catch(() => setTimeout(() => { if (tempsEnvoye === version) tempsEnvoye = null; }, pauseTemps(version)));
    }
  }, 100);

  // ------------------------------------------------------------ Actions

  function erreurJeu(message) { $("#erreur-jeu").textContent = message || ""; }

  async function repondre(choix) {
    const p = partie;
    if (!p || p.statut !== "question" || monChoix.choix) return;
    if (maintenant() < new Date(p.debut).getTime()) return;
    if (!p.joueurs.some((j) => j.id === moi.id)) return;
    monChoix = { q: p.numero_q, choix };
    erreurJeu("");
    renduJeu();
    try { recevoir((await appel("repondre", { id: p.id, choix })).partie); }
    catch (err) {
      if (!/déjà répondu/.test(err.message)) { monChoix = { q: p.numero_q, choix: null }; erreurJeu(err.message); renduJeu(); }
    }
  }
  document.querySelectorAll(".choix").forEach((b) => b.addEventListener("click", () => repondre(b.dataset.choix)));
  document.addEventListener("keydown", (e) => {
    if (!partie || partie.statut !== "question" || e.target.matches("input, textarea")) return;
    if (e.key === "ArrowLeft" || e.key === "1") repondre("a");
    if (e.key === "ArrowRight" || e.key === "2") repondre("b");
  });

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
  bouton("#creer", "#erreur-accueil", async () => suivre((await appel("creer")).partie));
  bouton("#lancer", "#erreur-salon", async () => recevoir((await appel("lancer", { id: partie.id })).partie), "Préparation des questions…");
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter", { id: partie.id }); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => recevoir((await appel("rejouer", { id: partie.id })).partie));

  $("#themes-infos").innerHTML = Object.values(THEMES).map((t) => `<span>${t}</span>`).join("");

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

  // Pour vérifier l'affichage sans serveur (aperçus) : BG.plusOuMoins.apercu(joueur, partie, choix)
  BG.plusOuMoins = { apercu: (j, p, choix) => { moi = j; partie = null; monChoix = { q: p.numero_q, choix: choix || null }; recevoir(p); } };
})();
