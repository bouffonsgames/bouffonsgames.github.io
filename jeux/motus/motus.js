// Motus : affichage et saisie. Le mot, les couleurs, les tours et les points sont gérés par la fonction SQL public.motus.
// Les lettres de ta grille se lisent dans mo_grilles (seule ton équipe y a accès) ; des adversaires, on ne voit que les couleurs.
(function () {
  const ESSAIS = 6;
  const RANGEES = ["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"];
  const REGLES = {
    classique: ["Classique", "Le premier qui trouve gagne la manche."],
    points: ["Points", "1er 10 pts, 2e 8, 3e 6, 4e 5… + 1 pt par ligne pas utilisée. Après le premier, les autres ont 45 s."],
    royale: ["Battle royale", "À chaque manche, le moins bon est éliminé. Le dernier en vie gagne."],
    impose: ["Mot imposé", "Le premier qui trouve choisit le mot suivant et regarde la manche : il marque si les autres galèrent, perd 5 pts si personne ne trouve."],
  };
  const THEMES = [["tous", "Tous"], ["bouffe", "Bouffe"], ["animaux", "Animaux"], ["foot", "Foot"], ["sport", "Sport"], ["pays", "Pays et villes"], ["metiers", "Métiers"], ["maison", "Maison"]];
  const SABOTAGES = { gel: ["🧊"], essai: ["✂️"], jaune: ["🙈"] };
  const regle = () => partie?.reglages?.regle || "classique";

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
  const dicoPret = fetch("mots.txt?v=3").then((r) => r.text()).then((t) => { dico = new Set(t.split("\n")); }).catch(() => { dico = null; });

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
    if (!avant || avant.manche !== partie.manche) { saisie = ""; mesEssais = []; grilleDe = null; toutesGrilles = null; grillesCle = null; voirMaGrille = false; }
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
    if (!p || eq < 0 || !["jeu", "fin_manche", "choix_mot"].includes(p.statut)) return;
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
  const gele = (e) => !!e?.gel && new Date(e.gel).getTime() > maintenant();
  function peuxJouer() {
    const p = partie, i = monEquipe();
    if (!p || p.statut !== "jeu" || i < 0) return false;
    const e = p.equipes[i];
    return !e.spectateur && !e.trouve && !e.fini && !gele(e) && aQuiLeTour(e) === moi.id && maintenant() >= new Date(p.debut).getTime() && maintenant() < new Date(p.fin_phase).getTime();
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

    const pastille = (attr, v, t, actif) => `<button type="button" class="pastille${actif ? " actif" : ""}" data-${attr}="${v}" ${hote ? "" : "disabled"}>${t}</button>`;
    const rg = r.regle || "classique";
    $("#reglage-regle").innerHTML = Object.entries(REGLES).map(([v, [t]]) => pastille("regle", v, t, rg === v)).join("");
    $("#aide-regle").textContent = REGLES[rg][1];
    $("#reglage-theme").innerHTML = THEMES.map(([v, t]) => pastille("theme", v, t, (r.theme || "tous") === v)).join("");
    $("#reglage-longueur").innerHTML = [[5, "5 lettres"], [6, "6 lettres"], [0, (r.theme || "tous") === "tous" ? "Aléatoire" : "Toutes"]].map(([v, t]) =>
      pastille("longueur", v, t, (r.longueur ?? 0) === v)).join("");
    $("#ligne-objectif").hidden = rg === "royale";
    if (rg === "classique") {
      $("#titre-objectif").textContent = "Manches à gagner";
      $("#reglage-objectif").innerHTML = [1, 2, 3].map((v) => pastille("objectif", v, v, (r.objectif ?? 3) === v)).join("");
    } else {
      $("#titre-objectif").textContent = "Nombre de manches";
      $("#reglage-objectif").innerHTML = [3, 5, 7].map((v) => pastille("manches", v, v, (r.manches ?? 5) === v)).join("");
    }
    $("#ligne-sabotage").hidden = rg === "impose";
    $("#reglage-sabotage").innerHTML = [[1, "Oui"], [0, "Non"]].map(([v, t]) => pastille("sabotage", v, t, (r.sabotage !== false) === !!v)).join("");
    // Battle royale et mot imposé : chacun sa grille.
    document.querySelectorAll("#choix-mode button").forEach((b) => { if (b.dataset.mode === "duo" && (rg === "royale" || rg === "impose")) b.disabled = true; });

    const n = partie.joueurs.length;
    const tailles = {};
    partie.joueurs.forEach((j) => { tailles[j.equipe ?? 0] = (tailles[j.equipe ?? 0] || 0) + 1; });
    const equipesOk = n >= 4 && Object.values(tailles).every((t) => t === 2);
    $("#salon-info").textContent = duo
      ? (equipesOk ? (hote ? `${n / 2} équipes de 2` : "En attente de l'hôte…") : n < 4 ? `4 joueurs minimum (${n}/${MAX_EQUIPES * 2})` : "Chaque équipe doit avoir 2 joueurs")
      : (!hote ? "En attente de l'hôte…" : n === 1 ? (["royale", "impose"].includes(r.regle) ? "Il faut au moins 2 joueurs pour ce mode" : "Seul : mode entraînement") : `${n} joueurs (${MAX_SOLO} max)`);
    $("#lancer").style.display = hote ? "" : "none";
  }

  async function configurer(changements) {
    $("#erreur-salon").textContent = "";
    try { recevoir(await appel("configurer", { ...partie.reglages, ...changements })); }
    catch (err) { $("#erreur-salon").textContent = err.message; }
  }
  $("#choix-mode").addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b && !b.disabled) configurer({ mode: b.dataset.mode }); });
  $("#reglage-longueur").addEventListener("click", (e) => { const b = e.target.closest("[data-longueur]"); if (b && !b.disabled) configurer({ longueur: Number(b.dataset.longueur) }); });
  $("#reglage-objectif").addEventListener("click", (e) => {
    const b = e.target.closest("[data-objectif], [data-manches]"); if (!b || b.disabled) return;
    configurer(b.dataset.manches ? { manches: Number(b.dataset.manches) } : { objectif: Number(b.dataset.objectif) });
  });
  $("#reglage-regle").addEventListener("click", (e) => { const b = e.target.closest("[data-regle]"); if (b && !b.disabled) configurer({ regle: b.dataset.regle }); });
  $("#reglage-theme").addEventListener("click", (e) => { const b = e.target.closest("[data-theme]"); if (b && !b.disabled) configurer({ theme: b.dataset.theme }); });
  $("#reglage-sabotage").addEventListener("click", (e) => { const b = e.target.closest("[data-sabotage]"); if (b && !b.disabled) configurer({ sabotage: b.dataset.sabotage === "1" }); });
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
    if (!partie || !["jeu", "fin_manche", "choix_mot"].includes(partie.statut)) return;
    montrer("jeu");
    const p = partie, eqI = monEquipe(), e = p.equipes[eqI];
    const rg = regle();
    const objectif = p.reglages?.objectif || 3;
    const vivants = p.joueurs.filter((j) => !j.elimine).length;
    $("#titre-manche").textContent = rg === "classique" ? `Manche ${p.manche} · ${p.longueur} lettres · premier à ${objectif}`
      : rg === "royale" ? `Battle royale · manche ${p.manche} · ${vivants} en vie`
      : `Manche ${p.manche}/${p.reglages?.manches || 5} · ${p.longueur} lettres`;

    // On regarde les grilles des autres (lettres comprises) quand on est éliminé, auteur du mot, ou qu'on a fini sa grille.
    const fini = p.statut === "jeu" && e && !e.spectateur && (e.trouve || e.fini) && p.equipes.length > 1;
    const spectateur = p.statut === "jeu" && e && (e.spectateur || (fini && !voirMaGrille));
    const bascule = $("#bascule-vue");
    bascule.hidden = !fini;
    if (fini) bascule.textContent = voirMaGrille ? "👀 Voir les autres" : "Voir ma grille";
    renduFini(p, e, eqI, fini);
    $("#vue-jeu").classList.toggle("spectateur", !!spectateur);
    if (spectateur) {
      // Éliminé ou auteur du mot : on regarde toutes les grilles, lettres comprises.
      chargerToutesGrilles();
      poser("#grille", `<div class="vue-spectateur">${toutesGrilles?.manche === p.manche ? htmlGrilles(toutesGrilles.liste, false) : ""}</div>`);
    } else {
      renduMaGrille(p, e);
    }

    // À qui de jouer
    const tour = $("#tour");
    if (e?.spectateur && p.statut === "jeu") tour.textContent = e.spectateur === "elimine" ? "💀 Éliminé : tu regardes" : "👀 Ton mot : tu regardes";
    else if (p.statut !== "jeu" || !e) tour.textContent = "";
    else if (e.trouve) tour.textContent = rg === "classique" ? "Trouvé !" : `Trouvé ! (${e.rang}${e.rang === 1 ? "er" : "e"})`;
    else if (e.fini) tour.textContent = "Plus d'essais…";
    else if (e.joueurs.length > 1) {
      const quiJoue = aQuiLeTour(e);
      tour.textContent = quiJoue === moi.id ? "À toi !" : `Au tour de ${pseudo(quiJoue)}`;
    } else tour.textContent = "";
    tour.classList.toggle("a-moi", p.statut === "jeu" && e && !e.spectateur && !e.trouve && !e.fini && aQuiLeTour(e) === moi.id);

    renduClavier();

    // Scores
    const ordre = p.equipes.map((_, i) => i);
    if (rg !== "classique") ordre.sort((a, b) => (p.scores[b] || 0) - (p.scores[a] || 0));
    $("#scores").innerHTML = ordre.map((i) => {
      const elimine = rg === "royale" && p.equipes[i].spectateur === "elimine" || rg === "royale" && p.joueurs.find((j) => j.id === p.equipes[i].joueurs[0])?.elimine;
      const valeur = rg === "classique"
        ? `<span class="points">${Array.from({ length: objectif }, (_, k) => `<i class="${k < (p.scores[i] || 0) ? "plein" : ""}"></i>`).join("")}</span>`
        : rg === "royale" ? `<b class="etat-royale">${elimine ? "💀" : "❤️"}</b>` : `<b>${p.scores[i] || 0}<small> pts</small></b>`;
      return `<div class="ligne-score${i === eqI ? " moi" : ""}${elimine ? " elimine" : ""}"><span class="nom">${echapper(nomEquipe(i))}${i === eqI ? " <small>toi</small>" : ""}</span>${valeur}</div>`;
    }).join("");

    // Grilles des adversaires : juste les couleurs (+ les sabotages en cours)
    $("#adversaires").classList.toggle("nombreux", p.equipes.length > 3);
    $("#adversaires").innerHTML = p.equipes.map((x, i) => {
      if (i === eqI) return "";
      const etat = x.spectateur === "elimine" ? " · 💀" : x.spectateur === "impose" ? " · 👀 son mot" : x.trouve ? (rg === "classique" ? " · trouvé !" : ` · ${x.rang}${x.rang === 1 ? "er" : "e"}`) : x.fini ? " · perdu" : "";
      const effets = (gele(x) ? "🧊" : "") + ((x.max || ESSAIS) < ESSAIS ? "✂️" : "") + (x.brouille > 0 ? "🙈" : "");
      return `<div class="mini${x.spectateur ? " regarde" : ""}"><div class="mini-nom">${echapper(nomEquipe(i))}${etat}${effets ? ` <span class="effets">${effets}</span>` : ""}</div><div class="mini-grille">` +
        Array.from({ length: ESSAIS }, (_, l) => `<div class="mini-ligne${l >= (x.max || ESSAIS) ? " barree" : ""}">` + Array.from({ length: p.longueur }, (_, k) => {
          const c = x.couleurs[l]?.[k];
          return `<span class="${c === "R" ? "bien" : c === "J" ? "mal" : c ? "rate" : ""}"></span>`;
        }).join("") + `</div>`).join("") + `</div></div>`;
    }).join("") || `<div class="vide">Tu joues seul.</div>`;

    renduSabotage(p, eqI);
    toastSabotage(p, eqI);
    renduAnnonce(p, eqI);
  }

  // ---------- « Bien joué, t'as fini ! » : petite fenêtre une fois par manche, avec le sabotage si on l'a.
  let voirMaGrille = false, finiVu = null;
  function renduFini(p, e, eqI, fini) {
    const pop = $("#fini-pop"), cle = p.id + ":" + p.manche;
    const encore = p.equipes.some((x) => !x.spectateur && !x.trouve && !x.fini);
    const montrer = fini && encore && finiVu !== cle;
    pop.hidden = !montrer;
    if (!montrer) return;
    $("#fini-titre").textContent = e.trouve ? (e.rang === 1 ? "🥇 Bien joué, t'as fini premier !" : `🎉 Bien joué, t'as fini ! (${e.rang}e)`) : "😬 Plus d'essais…";
    $("#fini-sab").hidden = !sabotageDispo(p, eqI);
  }
  function fermerFini() { if (partie) finiVu = partie.id + ":" + partie.manche; $("#fini-pop").hidden = true; }
  $("#fini-ok").addEventListener("click", () => { voirMaGrille = false; fermerFini(); renduJeu(); });
  $("#fini-pop").addEventListener("click", (e) => { if (e.target.id === "fini-pop") fermerFini(); });
  $("#bascule-vue").addEventListener("click", () => { voirMaGrille = !voirMaGrille; fermerFini(); renduJeu(); });

  function renduMaGrille(p, e) {
    const connues = lettresConnues();
    const max = e?.max || ESSAIS, brouillees = e?.brouillees || [];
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
        } else if (l === e?.couleurs.length && l < max && p.statut === "jeu" && !e.trouve && !e.fini) {
          const tape = saisie[k];
          cases += `<span class="case active${tape ? " tapee" : ""}"><b>${tape || ""}</b>${!tape && connues[k] ? `<i>${connues[k]}</i>` : ""}</span>`;
        } else {
          cases += `<span class="case"></span>`;
        }
      }
      const qui = e?.essayeurs[l] && e.joueurs.length > 1 ? `<span class="auteur">${echapper(pseudo(e.essayeurs[l]))}</span>` : "";
      const effet = brouillees.includes(l) ? `<span class="effet" title="Jaunes cachés par un sabotage">🙈</span>` : l >= max ? `<span class="effet" title="Essai retiré par un sabotage">✂️</span>` : "";
      lignes.push(`<div class="ligne${l >= max ? " barree" : ""}" style="--n:${p.longueur}">${cases}${qui}${effet}</div>`);
    }
    const html = lignes.join("");
    const grille = $("#grille");
    if (grille.dataset.html !== html.replace(/ revele/g, "")) { grille.innerHTML = html; grille.dataset.html = html.replace(/ revele/g, ""); }
  }

  // ---------- Toutes les grilles (fin de manche, ou quand on regarde)
  let toutesGrilles = null, grillesCle = null;
  async function chargerToutesGrilles() {
    const p = partie;
    if (!p) return;
    const cle = `${p.id}:${p.manche}:${p.statut === "jeu" ? p.equipes.reduce((n, x) => n + x.couleurs.length, 0) : "fin"}`;
    if (grillesCle === cle) return;
    grillesCle = cle;
    const { data, error } = await BG.sb.rpc("motus_grilles", { p_code: p.code, p_manche: p.manche });
    if (error || partie !== p && partie?.manche !== p.manche) { if (error) grillesCle = null; return; }
    const liste = [];
    (data || []).forEach((g) => { liste[g.equipe] = g.essais || []; });
    toutesGrilles = { manche: p.manche, liste };
    renduJeu();
  }

  function htmlGrilles(liste, animer) {
    const p = partie, eqI = monEquipe(), rg = regle();
    const h = (p.historique || []).at(-1);
    const gains = p.statut !== "jeu" && h?.manche === p.manche ? h.gains || [] : [];
    const ordre = p.equipes.map((_, i) => i).filter((i) => p.equipes[i].spectateur !== "elimine" || (p.equipes[i].couleurs || []).length);
    ordre.sort((a, b) => {
      const A = p.equipes[a], B = p.equipes[b];
      const ra = A.trouve ? A.rang : A.spectateur ? 99 : 50, rb = B.trouve ? B.rang : B.spectateur ? 99 : 50;
      return ra - rb;
    });
    return ordre.map((i, n) => {
      const x = p.equipes[i], mots = liste[i] || [];
      const max = x.max || ESSAIS;
      const lignes = Array.from({ length: ESSAIS }, (_, l) => {
        const c = x.couleurs[l];
        const cases = Array.from({ length: p.longueur }, (_, k) => {
          const v = c?.[k];
          return `<span class="${v === "R" ? "bien" : v === "J" ? "mal" : v ? "rate" : ""}"><b>${c ? echapper(mots[l]?.[k] || "") : ""}</b></span>`;
        }).join("");
        return `<div class="gr-ligne${c && animer ? " anime" : ""}${l >= max ? " barree" : ""}" style="--l:${l}">${cases}</div>`;
      }).join("");
      const badge = x.spectateur === "impose" ? "🎯" : x.spectateur ? "👀" : x.trouve ? (x.rang === 1 ? "🥇" : x.rang === 2 ? "🥈" : x.rang === 3 ? "🥉" : `${x.rang}e`) : x.fini || p.statut !== "jeu" ? "✗" : "⏳";
      const g = gains[i];
      const gain = rg === "classique" || rg === "royale" || g == null || (g === 0 && !x.trouve) ? "" : `<span class="gr-gain${g < 0 ? " negatif" : ""}">${g > 0 ? "+" : ""}${g}</span>`;
      const elimine = rg === "royale" && (h?.elimines || []).includes(i) && p.statut !== "jeu";
      return `<div class="grille-rev${i === eqI ? " moi" : ""}${elimine ? " elimine" : ""}" style="--n:${p.longueur}; --r:${n}">` +
        `<div class="gr-nom"><span class="gr-badge">${badge}</span><span class="gr-pseudo">${echapper(nomEquipe(i))}</span>${gain}${elimine ? `<span class="gr-elim">💀 éliminé</span>` : ""}</div>` +
        `<div class="gr-lignes">${lignes}</div></div>`;
    }).join("");
  }

  // ---------- Sabotage
  let sabChoisi = "gel";
  function sabotageDispo(p, eqI) {
    const s = p.sabotage;
    return p.statut === "jeu" && s && s.manche === p.manche && !s.utilise && s.equipe === eqI;
  }
  function renduSabotage(p, eqI) {
    const dispo = sabotageDispo(p, eqI);
    $("#bloc-sabotage").hidden = !dispo;
    if (!dispo) return;
    document.querySelectorAll(".choix-sabotage [data-sab]").forEach((b) => b.classList.toggle("actif", b.dataset.sab === sabChoisi));
    const cibles = p.equipes.map((x, i) => ({ x, i })).filter(({ x, i }) => i !== eqI && !x.trouve && !x.fini && !x.spectateur);
    const html = cibles.length
      ? cibles.map(({ i }) => `<button type="button" class="cible-sab" data-cible="${i}">${SABOTAGES[sabChoisi][0]} ${echapper(nomEquipe(i))}</button>`).join("")
      : `<span class="vide">Plus personne à saboter.</span>`;
    document.querySelectorAll(".cibles-sabotage").forEach((z) => { if (z.innerHTML !== html) z.innerHTML = html; });
  }
  document.addEventListener("click", async (e) => {
    const choix = e.target.closest(".choix-sabotage [data-sab]");
    if (choix) { sabChoisi = choix.dataset.sab; return renduSabotage(partie, monEquipe()); }
    const b = e.target.closest(".cibles-sabotage [data-cible]"); if (!b) return;
    b.disabled = true;
    try { const r = await appel("saboter", { cible: Number(b.dataset.cible), type: sabChoisi }); fermerFini(); recevoir(r); }
    catch (err) { toast(err.message.replace(/^.*?: /, "")); b.disabled = false; }
  });

  let toastVu = null, toastSabDispo = null, minuteurToast = null;
  function toast(texte, fort = false) {
    const t = $("#toast-mo");
    t.textContent = texte; t.classList.toggle("fort", fort);
    t.classList.remove("visible"); void t.offsetWidth; t.classList.add("visible");
    clearTimeout(minuteurToast); minuteurToast = setTimeout(() => t.classList.remove("visible"), 4200);
  }
  function toastSabotage(p, eqI) {
    const s = p.sabotage;
    if (!s || s.manche !== p.manche || p.statut !== "jeu") return;
    if (!s.utilise && s.equipe === eqI && regle() === "classique" && toastSabDispo !== p.id + ":" + p.manche) {
      toastSabDispo = p.id + ":" + p.manche;
      toast("💣 Tu as un sabotage pour cette manche !", true);
    }
    if (s.utilise && toastVu !== p.id + ":" + s.quand) {
      toastVu = p.id + ":" + s.quand;
      const moiCible = s.cible === eqI, cible = nomEquipe(s.cible);
      const par = s.par === moi.id ? null : pseudo(s.par);
      const textes = {
        gel: [`🧊 ${par} t'a gelé pendant 10 s !`, `🧊 ${par ? par + " a" : "Tu as"} gelé ${cible} pendant 10 s`],
        essai: [`✂️ ${par} t'a retiré un essai !`, `✂️ ${par ? par + " a" : "Tu as"} retiré un essai à ${cible}`],
        jaune: [`🙈 ${par} cache tes lettres jaunes pour 2 essais !`, `🙈 ${par || "Tu"} ${par ? "cache" : "caches"} les jaunes de ${cible} pour 2 essais`],
      }[s.type] || ["💣 Tu es saboté !", `💣 ${cible} est saboté`];
      toast(moiCible ? textes[0] : textes[1], moiCible);
      if (moiCible) BG.son?.(220, 0.12, "square", 0.04);
    }
  }

  // ---------- Annonce de fin de manche : le mot, le classement et toutes les grilles en même temps
  let annonceFermee = null;
  function renduAnnonce(p, eqI) {
    const annonce = $("#annonce");
    const cle = `${p.id}:${p.manche}:${p.statut}`;
    if (!["fin_manche", "choix_mot"].includes(p.statut) || annonceFermee === cle) { annonce.classList.remove("visible"); return; }
    const rg = regle(), gagnant = p.gagnant;
    const h = (p.historique || []).at(-1) || {};
    const elimines = (h.elimines || []).map((i) => nomEquipe(i));
    $("#annonce-titre").textContent =
      rg === "royale" ? (elimines.length ? `💀 ${elimines.join(" et ")} ${elimines.length > 1 ? "sont éliminés" : "est éliminé"}` : "Personne n'est éliminé")
      : gagnant === null || gagnant === undefined ? "Personne n'a trouvé"
      : gagnant === eqI ? (rg === "classique" ? "Bien joué !" : "Premier ! 🥇")
      : rg === "classique" ? `${nomEquipe(gagnant)} gagne la manche` : `${nomEquipe(gagnant)} trouve en premier`;
    poser("#annonce-mot", [...(p.mot_revele || "")].map((l, k) => `<span style="--i:${k}">${l}</span>`).join(""));
    const imposeur = p.statut === "choix_mot" ? p.imposeur : null;
    $("#annonce-detail").textContent = imposeur
      ? (imposeur === moi.id ? "Tu choisis le mot de la prochaine manche !" : `${pseudo(imposeur)} choisit le mot de la prochaine manche…`)
      : rg === "classique" ? p.scores.map((s, i) => `${nomEquipe(i)} ${s}`).join(" · ") : "";
    const form = $("#form-imposer");
    const montrerForm = imposeur === moi.id;
    if (form.hidden === montrerForm) {
      form.hidden = !montrerForm;
      if (montrerForm) { $("#champ-imposer").value = ""; $("#erreur-imposer").textContent = ""; setTimeout(() => $("#champ-imposer").focus(), 300); }
    }
    const fixe = p.reglages?.longueur || 0;
    $("#champ-imposer").maxLength = fixe || 8;
    $("#champ-imposer").placeholder = fixe ? `Un mot de ${fixe} lettres` : "Un mot de 5 à 8 lettres";
    // Grilles de tout le monde, animées ligne par ligne en même temps.
    if (p.equipes.length > 1) {
      chargerToutesGrilles();
      const html = toutesGrilles?.manche === p.manche ? htmlGrilles(toutesGrilles.liste, true) : "";
      poser("#annonce-grilles", html);
    } else poser("#annonce-grilles", "");
    annonce.classList.toggle("victoire", gagnant !== null && gagnant === eqI);
    annonce.classList.toggle("avec-grilles", p.equipes.length > 1);
    annonce.classList.add("visible");
  }
  $("#annonce-fermer").addEventListener("click", () => {
    if (!partie) return;
    annonceFermee = `${partie.id}:${partie.manche}:${partie.statut}`;
    $("#annonce").classList.remove("visible");
  });
  $("#form-imposer").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#champ-imposer"), err = $("#erreur-imposer");
    const mot = champ.value.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
    const fixe = partie?.reglages?.longueur || 0;
    err.textContent = "";
    if (!/^[A-Z]+$/.test(mot)) return (err.textContent = "Que des lettres, sans espace.");
    if (fixe ? mot.length !== fixe : mot.length < 5 || mot.length > 8) return (err.textContent = fixe ? `Il faut ${fixe} lettres.` : "Entre 5 et 8 lettres.");
    await dicoPret;
    if (dico && !dico.has(mot)) return (err.textContent = "Ce mot n'est pas dans le dictionnaire.");
    try { recevoir(await appel("imposer", { mot })); }
    catch (er) { err.textContent = er.message; }
  });
  $("#champ-imposer").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-ZÀ-Ÿ]/g, ""); });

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
    const rg = regle();
    $("#fin-titre").textContent = nb === 1 ? (rg === "classique" ? `${meilleurScore} mot${meilleurScore > 1 ? "s" : ""} trouvé${meilleurScore > 1 ? "s" : ""}` : `${meilleurScore} points`)
      : gagnantes.length === 1 ? (rg === "royale" ? `${nomEquipe(gagnantes[0])} survit ! 👑` : `${nomEquipe(gagnantes[0])} gagne${p.equipes[gagnantes[0]].joueurs.length > 1 ? "nt" : ""} !`) : "Égalité !";
    $("#fin-detail").textContent = `${p.manche} manche${p.manche > 1 ? "s" : ""} jouée${p.manche > 1 ? "s" : ""}`;
    BG.classementFin($("#fin-scores"), (p.equipes || []).map((x, i) => ({
      id: i, nom: nomEquipe(i), score: p.scores[i] || 0, moi: x.joueurs.includes(moi.id),
      detail: x.joueurs.length > 1 ? x.joueurs.map((id) => pseudo(id)).join(" & ") : "",
    })), { unite: rg === "classique" ? "mot" + ((p.scores || []).some((s) => s > 1) ? "s" : "") : rg === "royale" ? "manches" : "pt" });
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
    const actif = p && p.reglages?.mode === "duo" && ["jeu", "fin_manche", "choix_mot"].includes(p.statut) && monEquipe() >= 0;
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
    if (!p || !["jeu", "fin_manche", "choix_mot"].includes(p.statut) || !p.fin_phase) return;
    const t = maintenant(), fin = new Date(p.fin_phase).getTime();
    const reste = Math.max(0, fin - t);
    const illimite = p.statut === "jeu" && fin - t > 86400000;   // plus de limite de temps pour trouver le mot
    document.querySelector("#vue-jeu .minuteur").classList.toggle("cache", illimite);
    if (p.statut === "jeu") {
      const debut = new Date(p.debut).getTime();
      const total = regle() === "classique" ? 180000 : 45000;
      $("#barre").style.width = (t < debut ? 100 : Math.min(100, (reste / total) * 100)) + "%";
      $("#barre").classList.toggle("urgent", reste < 20000);
      const e = p.equipes[monEquipe()];
      $("#phase").textContent = t < debut ? "Prêts ?" : e?.spectateur ? "Ils cherchent…" : illimite ? "À vous !" : "Vite, le temps file !";
      const gel = $("#gel"), resteGel = e?.gel ? new Date(e.gel).getTime() - t : 0;
      if (gel.hidden !== !(resteGel > 0)) gel.hidden = !(resteGel > 0);
      if (resteGel > 0) BG.texte("#gel-secondes", Math.ceil(resteGel / 1000) + " s");
      const sec = Math.ceil(reste / 1000);
      $("#secondes").textContent = t < debut || illimite ? "" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
      const actif = peuxJouer();
      if ($("#clavier").classList.contains("inactif") === actif) renduJeu();
    } else {
      const choix = p.statut === "choix_mot";
      $("#phase").textContent = choix ? (p.imposeur === moi.id ? "Choisis ton mot !" : `${pseudo(p.imposeur)} choisit le mot…`) : "Manche suivante…";
      $("#secondes").textContent = Math.ceil(reste / 1000) + " s";
      $("#barre").style.width = Math.min(100, (reste / (choix ? 40000 : p.equipes.length > 1 ? 11000 : 6000)) * 100) + "%";
      if (!$("#gel").hidden) $("#gel").hidden = true;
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
