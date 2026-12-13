// Motus : affichage et saisie. Le mot, les couleurs, les tours et les points sont gérés par la fonction SQL public.motus.
// Les lettres de ta grille se lisent dans mo_grilles (seule ton équipe y a accès) ; des adversaires, on ne voit que les couleurs.
(function () {
  const ESSAIS = 6;
  const RANGEES = ["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"];

  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());

  let moi = null, partie = null, canal = null, sondage = null, tempsEnvoye = null;
  let tempsReelOk = false, ticSondage = 0;
  let essaisTemps = 0;
  const DECALAGE_CLIENT = 1200 + Math.random() * 1000;   // l'hôte prévient le serveur en premier
  let mesEssais = [], grilleDe = null, saisie = "", envoiEnCours = false;
  let dico = null;

  // Dictionnaire des mots acceptés (5 à 8 lettres, sans accents), chargé une fois.
  const dicoPret = fetch("mots.txt?v=2").then((r) => r.text()).then((t) => { dico = new Set(t.split("\n")); }).catch(() => { dico = null; });

  // ------------------------------------------------------------ Serveur

  let decalage = 0, meilleur = Infinity;
  const maintenant = () => Date.now() + decalage;

  async function appel(action, options = {}, code = partie?.code) {
    if (!moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
    const t0 = Date.now();
    const { data, error } = await BG.sb.rpc("motus", { action, p_code: code ?? null, options });
    const t1 = Date.now();
    if (error) throw new Error(error.message || "Connexion au serveur impossible. Réessaie.");
    if (data?.maj_le && t1 - t0 < meilleur && (!partie || data.version > partie.version)) {
      meilleur = t1 - t0; decalage = new Date(data.maj_le).getTime() - (t0 + t1) / 2;
    }
    return data;
  }

  function recevoir(nouvelle) {
    if (!nouvelle || !nouvelle.id) return;
    if (partie && nouvelle.id === partie.id && nouvelle.version < partie.version) return;
    const avant = partie;
    partie = nouvelle;
    if (!avant || avant.manche !== partie.manche) { saisie = ""; mesEssais = []; grilleDe = null; }
    rendu();
    chargerMaGrille();
  }

  function suivre(p) {
    arreterSuivi();
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.direct("partie:" + p.id, { mo_parties: (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      } })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    chatSuivre(p);
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;   // onglet caché : on ne sollicite pas le serveur pour rien
      if (tempsReelOk && ++ticSondage % 3) return;   // le direct marche : relecture de secours toutes les 12 s seulement
      const { data } = await BG.sb.from("mo_parties").select("*").eq("id", partie.id).maybeSingle();
      if (data) recevoir(data); else quitterVue();
    }, 4000);
  }
  function arreterSuivi() {
    chatArreter();
    if (canal) BG.sb.removeChannel(canal);
    if (sondage) clearInterval(sondage);
    canal = sondage = null;
  }
  function quitterVue() {
    arreterSuivi();
    partie = null;
    $("#chat-equipe").hidden = true;
    history.replaceState(null, "", location.pathname);
    montrer("accueil");
  }

  // Lettres de ma grille : relues quand mon équipe a un essai de plus.
  async function chargerMaGrille() {
    const p = partie, eq = monEquipe();
    if (!p || eq < 0 || !["jeu", "fin_manche"].includes(p.statut)) return;
    const cle = `${p.id}:${p.manche}:${p.equipes[eq].couleurs.length}`;
    if (grilleDe === cle) return;
    const { data } = await BG.sb.from("mo_grilles").select("essais").eq("partie_id", p.id).eq("manche", p.manche).eq("equipe", eq).maybeSingle();
    if (!data || partie !== p) return;
    grilleDe = cle;
    mesEssais = data.essais || [];
    renduJeu();
  }

  // ------------------------------------------------------------ Outils

  const montrer = (nom) => document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
  const pseudo = (id) => partie?.joueurs.find((j) => j.id === id)?.pseudo || "?";
  const monEquipe = () => (partie?.equipes || []).findIndex((e) => e.joueurs.includes(moi.id));
  const nomEquipe = (i) => {
    const e = partie.equipes[i];
    return e ? e.joueurs.map(pseudo).join(" & ") : "";
  };
  function aQuiLeTour(e) { return e.joueurs[e.tour % e.joueurs.length]; }
  function peuxJouer() {
    const p = partie, i = monEquipe();
    if (!p || p.statut !== "jeu" || i < 0) return false;
    const e = p.equipes[i];
    return !e.trouve && !e.fini && aQuiLeTour(e) === moi.id && maintenant() >= new Date(p.debut).getTime() && maintenant() < new Date(p.fin_phase).getTime();
  }

  // Lettres bien placées connues : on les montre en fond sur la ligne en cours, comme au vrai Motus.
  function lettresConnues() {
    const p = partie, e = p.equipes[monEquipe()];
    const connues = Array(p.longueur).fill(null);
    connues[0] = p.lettre;
    (e?.couleurs || []).forEach((c, l) => { const mot = mesEssais[l]; if (mot) [...c].forEach((x, k) => { if (x === "R") connues[k] = mot[k]; }); });
    return connues;
  }

  // ------------------------------------------------------------ Affichage

  function rendu() {
    if (!partie) return montrer("accueil");
    if (!partie.joueurs.some((j) => j.id === moi.id)) return quitterVue();
    renduChat();
    if (partie.statut === "salon") return renduSalon();
    if (partie.statut === "finie") return renduFin();
    renduJeu();
  }

  // ---------- Salon
  const MAX_SOLO = 8, MAX_EQUIPES = 5;   // chacun sa grille : 8 joueurs ; équipes de 2 : 5 équipes (10 joueurs)
  function renduSalon() {
    montrer("salon");
    const hote = partie.hote === moi.id;
    const r = partie.reglages || {};
    const duo = r.mode === "duo";
    $("#salon-code").textContent = partie.code;
    document.querySelectorAll("#choix-mode button").forEach((b) => { b.classList.toggle("actif", b.dataset.mode === r.mode); b.disabled = !hote; });

    const puce = (j) => `<div class="puce-joueur" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (j.id === partie.hote ? `<span class="hote">hôte</span>` : "") + `</div>`;
    if (duo) {
      // Équipes de 2 : on montre les équipes occupées + une équipe vide de plus (5 au maximum).
      $("#salon-joueurs").innerHTML = "";
      const maEquipe = partie.joueurs.find((j) => j.id === moi.id)?.equipe ?? 0;
      const occupees = partie.joueurs.map((j) => j.equipe ?? 0);
      const nbEquipes = Math.min(MAX_EQUIPES, Math.max(2, Math.max(...occupees) + 1, Math.ceil((partie.joueurs.length + 1) / 2)));
      $("#equipes-salon").innerHTML = Array.from({ length: nbEquipes }, (_, i) => {
        const membres = partie.joueurs.filter((j) => (j.equipe ?? 0) === i);
        const peutRejoindre = i !== maEquipe && membres.length < 2;
        return `<div class="equipe-salon e${i}"><div class="nom-equipe">Équipe ${i + 1}<small>${membres.length}/2</small></div>` +
          `<div class="liste-joueurs verticale">${membres.map(puce).join("") || `<span class="vide">Personne</span>`}</div>` +
          (peutRejoindre ? `<button type="button" class="rejoindre-equipe" data-equipe="${i}">Rejoindre</button>` : "") + `</div>`;
      }).join("") + (hote ? `<div class="actions-equipes"><button type="button" class="bouton leger petit" id="melanger">Mélanger les équipes</button></div>` : "");
    } else {
      $("#salon-joueurs").innerHTML = partie.joueurs.map(puce).join("");
      $("#equipes-salon").innerHTML = "";
    }
    BG.amis?.blocInviter($("#inviter-amis"), partie.code);

    $("#reglage-longueur").innerHTML = [[5, "5 lettres"], [6, "6 lettres"], [0, "Aléatoire"]].map(([v, t]) =>
      `<button type="button" class="pastille${(r.longueur ?? 0) === v ? " actif" : ""}" data-longueur="${v}" ${hote ? "" : "disabled"}>${t}</button>`).join("");
    $("#reglage-objectif").innerHTML = [1, 2, 3].map((v) =>
      `<button type="button" class="pastille${(r.objectif ?? 3) === v ? " actif" : ""}" data-objectif="${v}" ${hote ? "" : "disabled"}>${v}</button>`).join("");

    const n = partie.joueurs.length;
    const tailles = {};
    partie.joueurs.forEach((j) => { tailles[j.equipe ?? 0] = (tailles[j.equipe ?? 0] || 0) + 1; });
    const equipesOk = n >= 4 && Object.values(tailles).every((t) => t === 2);
    $("#salon-info").textContent = duo
      ? (equipesOk ? (hote ? `${n / 2} équipes de 2` : "En attente de l'hôte…") : n < 4 ? `4 joueurs minimum (${n}/${MAX_EQUIPES * 2})` : "Chaque équipe doit avoir 2 joueurs")
      : (!hote ? "En attente de l'hôte…" : n === 1 ? "Seul : mode entraînement" : `${n} joueurs (${MAX_SOLO} max)`);
    $("#lancer").style.display = hote ? "" : "none";
  }

  async function configurer(changements) {
    $("#erreur-salon").textContent = "";
    try { recevoir(await appel("configurer", { ...partie.reglages, ...changements })); }
    catch (err) { $("#erreur-salon").textContent = err.message; }
  }
  $("#choix-mode").addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b && !b.disabled) configurer({ mode: b.dataset.mode }); });
  $("#reglage-longueur").addEventListener("click", (e) => { const b = e.target.closest("[data-longueur]"); if (b && !b.disabled) configurer({ longueur: Number(b.dataset.longueur) }); });
  $("#reglage-objectif").addEventListener("click", (e) => { const b = e.target.closest("[data-objectif]"); if (b && !b.disabled) configurer({ objectif: Number(b.dataset.objectif) }); });
  $("#equipes-salon").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $("#erreur-salon").textContent = "";
    try { recevoir(await appel(b.id === "melanger" ? "melanger" : "changer_equipe", b.dataset.equipe != null ? { equipe: Number(b.dataset.equipe) } : {})); }
    catch (err) { $("#erreur-salon").textContent = err.message; }
  });

  // ---------- Partie
  // Les lettres ne se retournent qu'une fois, quand le mot vient d'être joué (pas à chaque mise à jour de la partie).
  const lignesRetournees = new Set();
  function poser(sel, html) { const el = $(sel); if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } }

  function renduJeu() {
    if (!partie || !["jeu", "fin_manche"].includes(partie.statut)) return;
    montrer("jeu");
    const p = partie, eqI = monEquipe(), e = p.equipes[eqI];
    const objectif = p.reglages?.objectif || 3;
    $("#titre-manche").textContent = `Manche ${p.manche} · ${p.longueur} lettres · premier à ${objectif}`;

    // Ma grille
    const connues = lettresConnues();
    const lignes = [];
    for (let l = 0; l < ESSAIS; l++) {
      const couleurs = e?.couleurs[l];
      let cases = "";
      const cleLigne = `${p.id}:${p.manche}:${l}:${mesEssais[l] || ""}`;
      const retourner = couleurs && !lignesRetournees.has(cleLigne);
      if (retourner) { lignesRetournees.add(cleLigne); revelation = { ligne: l, fin: Date.now() + (p.longueur - 1) * 90 + 520 }; }
      for (let k = 0; k < p.longueur; k++) {
        if (couleurs) {
          const lettre = mesEssais[l]?.[k] ?? "";
          const c = couleurs[k] === "R" ? "bien" : couleurs[k] === "J" ? "mal" : "rate";
          cases += `<span class="case ${c}${retourner ? " revele" : ""}" style="--i:${k}"><b>${lettre}</b></span>`;
        } else if (l === e?.couleurs.length && p.statut === "jeu" && !e.trouve && !e.fini) {
          const tape = saisie[k];
          cases += `<span class="case active${tape ? " tapee" : ""}"><b>${tape || ""}</b>${!tape && connues[k] ? `<i>${connues[k]}</i>` : ""}</span>`;
        } else {
          cases += `<span class="case"></span>`;
        }
      }
      const qui = e?.essayeurs[l] && e.joueurs.length > 1 ? `<span class="auteur">${echapper(pseudo(e.essayeurs[l]))}</span>` : "";
      lignes.push(`<div class="ligne" style="--n:${p.longueur}">${cases}${qui}</div>`);
    }
    // Une ligne qui vient d'être retournée garde son animation jusqu'au bout : on ne réécrit la grille que si elle a changé.
    const html = lignes.join("");
    const grille = $("#grille");
    if (grille.dataset.html !== html.replace(/ revele/g, "")) { grille.innerHTML = html; grille.dataset.html = html.replace(/ revele/g, ""); }

    // À qui de jouer
    const tour = $("#tour");
    if (p.statut !== "jeu" || !e) tour.textContent = "";
    else if (e.trouve) tour.textContent = "Trouvé !";
    else if (e.fini) tour.textContent = "Plus d'essais…";
    else if (e.joueurs.length > 1) {
      const quiJoue = aQuiLeTour(e);
      tour.textContent = quiJoue === moi.id ? "À toi !" : `Au tour de ${pseudo(quiJoue)}`;
    } else tour.textContent = "";
    tour.classList.toggle("a-moi", p.statut === "jeu" && e && !e.trouve && !e.fini && aQuiLeTour(e) === moi.id);

    renduClavier();

    // Scores
    const meilleurScore = Math.max(...(p.scores || [0]));
    $("#scores").innerHTML = p.equipes.map((x, i) =>
      `<div class="ligne-score${i === eqI ? " moi" : ""}"><span class="nom">${echapper(nomEquipe(i))}${i === eqI ? " <small>toi</small>" : ""}</span>` +
      `<span class="points">${Array.from({ length: objectif }, (_, k) => `<i class="${k < (p.scores[i] || 0) ? "plein" : ""}"></i>`).join("")}</span></div>`).join("");

    // Grilles des adversaires : juste les couleurs
    $("#adversaires").classList.toggle("nombreux", p.equipes.length > 3);   // 4 adversaires et plus : petites grilles côte à côte
    $("#adversaires").innerHTML = p.equipes.map((x, i) => i === eqI ? "" :
      `<div class="mini"><div class="mini-nom">${echapper(nomEquipe(i))}${x.trouve ? " · trouvé !" : x.fini ? " · perdu" : ""}</div><div class="mini-grille">` +
      Array.from({ length: ESSAIS }, (_, l) => `<div class="mini-ligne">` + Array.from({ length: p.longueur }, (_, k) => {
        const c = x.couleurs[l]?.[k];
        return `<span class="${c === "R" ? "bien" : c === "J" ? "mal" : c ? "rate" : ""}"></span>`;
      }).join("") + `</div>`).join("") + `</div></div>`).join("") || `<div class="vide">Tu joues seul.</div>`;

    // Fin de manche : on annonce le mot
    const annonce = $("#annonce");
    if (p.statut === "fin_manche") {
      const gagnant = p.gagnant;
      $("#annonce-titre").textContent = gagnant === null ? "Personne n'a trouvé" : gagnant === eqI ? "Bien joué !" : `${nomEquipe(gagnant)} gagne la manche`;
      poser("#annonce-mot", [...(p.mot_revele || "")].map((l, k) => `<span style="--i:${k}">${l}</span>`).join(""));
      $("#annonce-detail").textContent = p.scores.map((s, i) => `${nomEquipe(i)} ${s}`).join(" · ");
      annonce.classList.toggle("victoire", gagnant !== null && gagnant === eqI);
      annonce.classList.add("visible");
    } else annonce.classList.remove("visible");
  }

  // Les touches prennent leur couleur une fois la ligne retournée, pas avant.
  let revelation = { ligne: -1, fin: 0 }, minuteurClavier = null;
  function renduClavier() {
    const p = partie, e = p.equipes[monEquipe()];
    const etat = {};
    const enCours = Date.now() < revelation.fin ? revelation.ligne : -1;
    if (enCours >= 0) { clearTimeout(minuteurClavier); minuteurClavier = setTimeout(() => partie && renduClavier(), revelation.fin - Date.now() + 20); }
    (e?.couleurs || []).forEach((c, l) => {
      const mot = mesEssais[l]; if (!mot || l === enCours) return;
      [...c].forEach((x, k) => {
        const lettre = mot[k], v = x === "R" ? 3 : x === "J" ? 2 : 1;
        if (!etat[lettre] || etat[lettre] < v) etat[lettre] = v;
      });
    });
    const nom = { 3: "bien", 2: "mal", 1: "rate" };
    const actif = peuxJouer();
    const clavier = $("#clavier");
    clavier.classList.toggle("inactif", !actif);
    if (clavier.querySelector("[data-touche]")) {
      clavier.querySelectorAll("[data-touche]").forEach((b) => {
        if (b.dataset.touche.length !== 1) return;
        const c = nom[etat[b.dataset.touche]] || "";
        if ((b.dataset.etat || "") !== c) { if (b.dataset.etat) b.classList.remove(b.dataset.etat); if (c) b.classList.add(c); b.dataset.etat = c; }
      });
      return;
    }
    clavier.innerHTML = RANGEES.map((r, i) => `<div class="rangee">` +
      (i === 2 ? `<button type="button" class="touche large" data-touche="Enter">Entrée</button>` : "") +
      [...r].map((l) => `<button type="button" class="touche ${nom[etat[l]] || ""}" data-touche="${l}" data-etat="${nom[etat[l]] || ""}">${l}</button>`).join("") +
      (i === 2 ? `<button type="button" class="touche large" data-touche="Backspace" aria-label="Effacer">⌫</button>` : "") + `</div>`).join("");
  }

  function message(t, erreur = false) {
    const m = $("#message");
    m.textContent = t; m.classList.toggle("erreur-msg", erreur);
    if (erreur) { const l = document.querySelector(".case.active")?.parentElement; l?.classList.remove("secoue"); void l?.offsetWidth; l?.classList.add("secoue"); }
    clearTimeout(message.minuteur);
    message.minuteur = setTimeout(() => { m.textContent = ""; }, 2200);
  }

  async function touche(k) {
    if (!peuxJouer() || envoiEnCours) return;
    const p = partie;
    if (k === "Backspace") { saisie = saisie.slice(0, -1); return renduJeu(); }
    if (k === "Enter") return valider();
    if (!/^[A-Z]$/.test(k)) return;
    if (!saisie && k !== p.lettre) saisie = p.lettre;   // la 1re lettre est déjà donnée
    if (saisie.length < p.longueur) saisie += k;
    renduJeu();
  }

  async function valider() {
    const p = partie;
    if (saisie.length < p.longueur) return message(`Il faut ${p.longueur} lettres.`, true);
    if (saisie[0] !== p.lettre) return message(`Le mot commence par ${p.lettre}.`, true);
    await dicoPret;
    if (dico && !dico.has(saisie)) return message("Mot inconnu.", true);
    if (mesEssais.includes(saisie)) return message("Déjà essayé.", true);
    envoiEnCours = true;
    const mot = saisie;
    try {
      const r = await appel("proposer", { mot });
      saisie = "";
      mesEssais = [...mesEssais, mot];
      grilleDe = null;
      recevoir(r);
    } catch (err) { message(err.message, true); }
    finally { envoiEnCours = false; }
  }

  document.addEventListener("keydown", (e) => {
    if (!partie || partie.statut !== "jeu" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest("input, textarea")) return;
    const k = e.key === "Enter" || e.key === "Backspace" ? e.key : e.key.length === 1 ? e.key.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase() : "";
    if (!k) return;
    e.preventDefault();
    const b = $(`#clavier [data-touche="${k}"]`);
    if (b) { b.classList.remove("appuie"); void b.offsetWidth; b.classList.add("appuie"); setTimeout(() => b.classList.remove("appuie"), 140); }
    touche(k);
  });
  $("#clavier").addEventListener("click", (e) => { const b = e.target.closest("[data-touche]"); if (b) touche(b.dataset.touche); });

  // ---------- Fin
  function renduFin() {
    montrer("fin");
    const p = partie;
    const meilleurScore = Math.max(...(p.scores || [0]));
    const gagnantes = (p.equipes || []).map((_, i) => i).filter((i) => p.scores[i] === meilleurScore);
    const nb = p.joueurs.length;
    $("#fin-titre").textContent = nb === 1 ? `${meilleurScore} mot${meilleurScore > 1 ? "s" : ""} trouvé${meilleurScore > 1 ? "s" : ""}`
      : gagnantes.length === 1 ? `${nomEquipe(gagnantes[0])} gagne${p.equipes[gagnantes[0]].joueurs.length > 1 ? "nt" : ""} !` : "Égalité !";
    $("#fin-detail").textContent = `${p.manche} manche${p.manche > 1 ? "s" : ""} jouée${p.manche > 1 ? "s" : ""}`;
    BG.classementFin($("#fin-scores"), (p.equipes || []).map((x, i) => ({
      id: i, nom: nomEquipe(i), score: p.scores[i] || 0, moi: x.joueurs.includes(moi.id),
      detail: x.joueurs.length > 1 ? x.joueurs.map((id) => pseudo(id)).join(" & ") : "",
    })), { unite: "mot" + ((p.scores || []).some((s) => s > 1) ? "s" : "") });
    $("#fin-mots").innerHTML = (p.historique || []).length
      ? `<div class="petit-titre">Les mots</div><div class="liste-mots">` + p.historique.map((h) =>
        `<span class="${h.gagnant === null ? "personne" : ""}" title="${h.gagnant === null ? "Personne n'a trouvé" : "Trouvé par " + echapper(nomEquipe(h.gagnant))}">${echapper(h.mot)}</span>`).join("") + `</div>` : "";
    $("#rejouer").style.display = p.hote === moi.id ? "" : "none";
  }

  // ------------------------------------------------------------ Chat d'équipe (mode équipes)
  // Les messages sont dans mo_chat : la base ne renvoie à chacun que ceux de sa propre équipe.

  let chatCanal = null, chatPartie = null, chatDirectOk = false;
  // Secours : si le direct privé ne répond pas, on relit le chat toutes les 4 s (les doublons sont ignorés).
  setInterval(() => { if (chatCanal && !chatDirectOk && !document.hidden) chatCharger(); }, 4000);
  const chatIds = new Set();
  function chatSuivre(p) {
    // Sujet privé « mo-equipe:<partie>:<équipe> » : seuls les membres de l'équipe peuvent le rejoindre.
    const eq = (p.joueurs || []).find((j) => j.id === moi?.id)?.equipe ?? 0;
    const cle = p.id + ":" + eq;
    if (chatPartie === cle) return;
    chatArreter();
    chatPartie = cle;
    if (p.reglages?.mode === "duo") {
      chatDirectOk = false;
      chatCanal = BG.direct("mo-equipe:" + cle, { mo_chat: (e) => chatAjouter([e.new], true) }, true)
        .subscribe((etat) => { chatDirectOk = etat === "SUBSCRIBED"; });
    }
    chatCharger();
  }
  function chatArreter() {
    if (chatCanal) BG.sb.removeChannel(chatCanal);
    chatCanal = null; chatPartie = null; chatIds.clear();
    const l = $("#chat-liste"); if (l) l.innerHTML = "";
  }
  async function chatCharger() {
    const cle = chatPartie, id = cle?.split(":")[0];
    if (!id) return;
    const { data } = await BG.sb.from("mo_chat").select("*").eq("partie_id", id).order("id", { ascending: false }).limit(60);
    if (cle === chatPartie && data) chatAjouter(data.reverse(), false);
  }
  function chatAjouter(messages, nouveaux) {
    const liste = $("#chat-liste");
    let ajoutes = 0;
    for (const m of messages) {
      if (chatIds.has(m.id)) continue;
      chatIds.add(m.id); ajoutes++;
      const moiAuteur = m.joueur === moi?.id;
      liste.insertAdjacentHTML("beforeend", `<div class="chat-msg${moiAuteur ? " moi" : ""}"><b>${echapper(moiAuteur ? "Toi" : m.pseudo)}</b> ${echapper(m.texte)}</div>`);
      if (nouveaux && !moiAuteur) BG.son?.(880, 0.06, "sine", 0.03);
    }
    if (ajoutes) liste.scrollTop = liste.scrollHeight;
  }
  function renduChat() {
    const p = partie;
    const actif = p && p.reglages?.mode === "duo" && ["jeu", "fin_manche"].includes(p.statut) && monEquipe() >= 0;
    $("#chat-equipe").hidden = !actif;
    if (!actif) return;
    const eq = p.equipes[monEquipe()];
    const co = (eq?.joueurs || []).filter((id) => id !== moi.id).map((id) => p.joueurs.find((j) => j.id === id)?.pseudo).filter(Boolean);
    $("#chat-avec").textContent = co.length ? "· avec " + co.join(", ") : "";
  }
  $("#chat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#chat-champ"), texte = champ.value.trim();
    if (!texte || !partie) return;
    champ.value = "";
    const { error } = await BG.sb.rpc("motus_chat", { p_code: partie.code, p_texte: texte });
    if (error) { champ.value = texte; $("#chat-erreur").textContent = (error.message || "").replace(/^.*?: /, "") || "Message non envoyé."; setTimeout(() => { $("#chat-erreur").textContent = ""; }, 2500); }
    else chatCharger();   // au cas où le direct serait en retard
  });
  $("#chat-champ").addEventListener("keydown", (e) => { if (e.key === "Escape") e.target.blur(); });

  // ------------------------------------------------------------ Chrono

  setInterval(() => {
    const p = partie;
    if (!p || !["jeu", "fin_manche"].includes(p.statut) || !p.fin_phase) return;
    const t = maintenant(), fin = new Date(p.fin_phase).getTime();
    const reste = Math.max(0, fin - t);
    const illimite = p.statut === "jeu" && fin - t > 86400000;   // plus de limite de temps pour trouver le mot
    document.querySelector("#vue-jeu .minuteur").classList.toggle("cache", illimite);
    if (p.statut === "jeu") {
      const debut = new Date(p.debut).getTime();
      const total = 180000;
      $("#barre").style.width = (t < debut ? 100 : Math.min(100, (reste / total) * 100)) + "%";
      $("#barre").classList.toggle("urgent", reste < 20000);
      $("#phase").textContent = t < debut ? "Prêts ?" : "À vous !";
      const sec = Math.ceil(reste / 1000);
      $("#secondes").textContent = t < debut || illimite ? "" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
      const actif = peuxJouer();
      if ($("#clavier").classList.contains("inactif") === actif) renduJeu();
    } else {
      $("#phase").textContent = "Manche suivante…";
      $("#secondes").textContent = Math.ceil(reste / 1000) + " s";
      $("#barre").style.width = Math.min(100, (reste / 6000) * 100) + "%";
    }
    const cle = `${p.id}:${p.statut}:${p.manche}:${p.version}`;
    // L'hôte prévient le serveur en premier ; en cas d'échec, on réessaie de moins en moins souvent (2 s, 4 s, 8 s).
    if (t > fin + 1100 + (p.hote === moi?.id ? 0 : DECALAGE_CLIENT) && tempsEnvoye !== cle) {
      tempsEnvoye = cle;
      appel("temps").then((r) => { essaisTemps = 0; recevoir(r); })
        .catch(() => setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, Math.min(8000, 2000 * 2 ** essaisTemps++)));
    }
  }, 200);

  // ------------------------------------------------------------ Boutons

  function bouton(sel, zone, action) {
    $(sel).addEventListener("click", async (e) => {
      e.preventDefault();
      const b = e.currentTarget; b.disabled = true; $(zone).textContent = "";
      try { await action(); } catch (err) { $(zone).textContent = err.message; }
      finally { b.disabled = false; if (partie?.statut === "salon") renduSalon(); }
    });
  }
  bouton("#creer", "#erreur-accueil", async () => suivre(await appel("creer", {}, null)));
  bouton("#lancer", "#erreur-salon", async () => recevoir(await appel("lancer")));
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter"); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => recevoir(await appel("rejouer")));

  $("#form-rejoindre").addEventListener("submit", async (e) => {
    e.preventDefault(); $("#erreur-accueil").textContent = "";
    try { suivre(await appel("rejoindre", {}, $("#champ-code").value)); }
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
    try { suivre(await appel("rejoindre", {}, code)); }
    catch (err) { montrer("accueil"); $("#erreur-accueil").textContent = err.message; }
  }
  montrer("accueil");
  document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
  BG.pret.then(() => demarrer(BG.joueur));

  // Pour vérifier l'affichage sans serveur.
  BG.motus = { apercu: (j, p, essais = [], tape = "") => { moi = j; partie = null; recevoir(p); mesEssais = essais; saisie = tape; grilleDe = "test"; renduJeu(); } };
})();
