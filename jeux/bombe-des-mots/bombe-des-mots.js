// Jeu de la bombe (à la Bomb Party) : affichage, saisie en direct et sons.
// Règles, dictionnaire, mèche secrète et vies : fonction SQL public.bombe().
(function () {
  const ALPHABET = "abcdefghijlmnopqrstuv";   // lettres bonus (sans K, W, X, Y, Z)
  const RAISONS = { syllabe: "ne contient pas la syllabe", dico: "pas dans le dictionnaire", deja: "déjà joué" };
  let canalSaisie = null, canalDe = null, saisies = {}, dernierEvt = null, envoiEnCours = false, tempsEnCours = false;

  const jeu = BG.partieCommune({
    rpc: "bombe", table: "bb_parties", minJoueurs: 2,
    rendu: { salon: renduSalon, jeu: renduJeu, fin: renduFin },
    avantRendu(p, avant) {
      ecouterSaisies(p);
      if (avant && avant.coup !== p.coup) saisies = {};
      reagir(p, avant);
    },
  });
  const { $, echapper, initiale } = jeu;
  const norm = (s) => String(s || "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");

  // ------------------------------------------------------------ Saisie en direct (comme Bomb Party, on voit taper le joueur)
  function ecouterSaisies(p) {
    if (canalDe === p.id) return;
    if (canalSaisie) BG.sb.removeChannel(canalSaisie);
    canalDe = p.id;
    canalSaisie = BG.sb.channel("bb-saisie-" + p.id, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "saisie" }, ({ payload }) => {
        if (!jeu.partie || payload.coup !== jeu.partie.coup) return;
        saisies[payload.id] = payload.texte;
        majSaisie(payload.id);
      })
      .subscribe();
  }
  const envoyerSaisie = (texte) => canalSaisie?.send({ type: "broadcast", event: "saisie", payload: { id: jeu.moi.id, coup: jeu.partie.coup, texte } });

  // Le mot tapé, avec la syllabe surlignée.
  function surligner(mot, syllabe) {
    const n = norm(mot), s = norm(syllabe);
    const i = s ? n.indexOf(s) : -1;
    if (i < 0) return echapper(mot);
    // On retrouve la position dans le mot d'origine (accents et tirets compris).
    let k = 0, debut = -1, fin = -1;
    for (let c = 0; c < mot.length; c++) {
      if (!norm(mot[c])) continue;
      if (k === i) debut = c;
      k += norm(mot[c]).length;
      if (k === i + s.length) { fin = c + 1; break; }
    }
    if (debut < 0 || fin < 0) return echapper(mot);
    return echapper(mot.slice(0, debut)) + `<mark>${echapper(mot.slice(debut, fin))}</mark>` + echapper(mot.slice(fin));
  }

  function majSaisie(id) {
    const el = document.querySelector(`.siege[data-id="${id}"] .saisie`);
    if (el) el.innerHTML = surligner(saisies[id] || "", jeu.partie?.syllabe);
  }

  // ------------------------------------------------------------ Salon
  function renduSalon(p) {
    const r = p.reglages || {}, hote = p.hote === jeu.moi.id;
    const pastilles = (sel, valeurs, actuelle, cle, texte) => jeu.poser(sel, valeurs.map((v) =>
      `<button type="button" class="pastille${actuelle === v ? " actif" : ""}" data-cle="${cle}" data-v="${v}" ${hote ? "" : "disabled"}>${texte(v)}</button>`).join(""));
    pastilles("#reglage-vies", [1, 2, 3], r.vies || 2, "vies", (v) => "❤️".repeat(v));
    pastilles("#reglage-difficulte", ["facile", "normal", "difficile"], r.difficulte || "normal", "difficulte", (v) => v[0].toUpperCase() + v.slice(1));
  }
  document.querySelector("#vue-salon").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cle]"); if (!b || b.disabled) return;
    const v = b.dataset.cle === "vies" ? Number(b.dataset.v) : b.dataset.v;
    try { jeu.recevoir(await jeu.appel("configurer", { ...jeu.partie.reglages, [b.dataset.cle]: v })); } catch (err) { $("#erreur-salon").textContent = err.message; }
  });

  // ------------------------------------------------------------ Partie : les joueurs en cercle autour de la bombe
  const coeurs = (n) => Array.from({ length: Math.max(0, n) }, () => `<i class="coeur"></i>`).join("");

  // La bombe prend le skin de celui qui la tient (choisi dans son profil).
  function majBombe(tour) {
    const b = $("#bombe");
    const sk = BG.perso ? BG.perso.skin(tour, "bombe") : "classique";
    if (b.dataset.skin === sk) return;
    b.dataset.skin = sk;
    if (BG.perso) BG.perso.styleBombe(sk).split(";").forEach((d) => { const [k, v] = d.split(":"); b.style.setProperty(k, v); });
    $("#bombe-svg").innerHTML = BG.perso ? BG.perso.svgBombe(sk, "jeu") : "";
  }
  document.addEventListener("bg:perso", () => { if (jeu.partie?.statut === "jeu") majBombe(jeu.partie.tour); });

  function renduJeu(p) {
    const n = p.joueurs.length;
    const moi = p.joueurs.find((j) => j.id === jeu.moi.id) || {};
    const monTour = p.tour === jeu.moi.id;
    // Sièges : placés en cercle, le joueur courant (moi) en bas.
    const iMoi = Math.max(0, p.joueurs.findIndex((j) => j.id === jeu.moi.id));
    jeu.poser("#sieges", p.joueurs.map((j, i) => {
      const angle = ((i - iMoi) / n) * Math.PI * 2 + Math.PI / 2;
      const x = 50 + Math.cos(angle) * 40, y = 50 + Math.sin(angle) * 38;
      return `<div class="siege${j.id === p.tour ? " actif" : ""}${j.vivant ? "" : " mort"}${j.id === jeu.moi.id ? " moi" : ""}" data-id="${j.id}" data-joueur="${j.id}" style="left:${x}%;top:${y}%">` +
        `<div class="avatar-siege">${j.vivant ? initiale(j.pseudo) : "💀"}</div>` +
        `<div class="nom-siege">${echapper(j.pseudo)}</div><div class="vies">${coeurs(j.vies)}</div>` +
        `<div class="saisie"></div>` +
        (j.dernier ? `<div class="dernier ${j.dernier.ok ? "ok" : "ko"}">${echapper(j.dernier.mot)}</div>` : "") + `</div>`;
    }).join(""));
    p.joueurs.forEach((j) => majSaisie(j.id));

    // La flèche de la bombe pointe vers celui qui la tient.
    const iTour = p.joueurs.findIndex((j) => j.id === p.tour);
    const angle = ((iTour - iMoi) / n) * 360 + 90;
    $("#fleche").style.transform = `rotate(${angle}deg)`;
    $("#syllabe").textContent = (p.syllabe || "").toUpperCase();
    majBombe(p.tour);

    // Ma zone de saisie
    const champ = $("#champ-mot");
    champ.disabled = !monTour || !moi.vivant;
    champ.placeholder = !moi.vivant ? "Tu es éliminé" : monTour ? `Un mot avec « ${(p.syllabe || "").toUpperCase()} »` : `C'est à ${jeu.pseudo(p.tour)}…`;
    $("#form-mot").classList.toggle("a-moi", monTour);
    if (monTour && document.activeElement !== champ && champ.dataset.coup !== String(p.coup)) {
      champ.dataset.coup = String(p.coup); champ.value = ""; champ.focus();
    }
    // Mes lettres bonus
    const lettres = new Set(moi.lettres || "");
    jeu.poser("#lettres", [...ALPHABET].map((l) => `<span class="${lettres.has(l) ? "eue" : ""}">${l.toUpperCase()}</span>`).join(""));
  }

  // ------------------------------------------------------------ Réactions aux évènements (sons, animations)
  function reagir(p, avant) {
    const e = p.evenement;
    if (!avant || !e || p.version === dernierEvt) return;
    dernierEvt = p.version;
    if (avant.version === p.version) return;
    const siege = () => document.querySelector(`.siege[data-id="${e.joueur}"]`);
    if (e.type === "mot") {
      BG.son(880, 0.08); setTimeout(() => BG.son(1320, 0.1), 70);
      setTimeout(() => siege()?.classList.add("valide"), 30);
      if (e.bonus) { setTimeout(() => BG.son(660, 0.3, "sine"), 160); flash(`+1 ❤️ pour ${jeu.pseudo(e.joueur)} !`, "bonus"); }
    } else if (e.type === "rate") {
      BG.son(180, 0.15, "square", 0.05);
      if (e.joueur === jeu.moi.id) {
        $("#form-mot").classList.remove("secoue"); void $("#form-mot").offsetWidth; $("#form-mot").classList.add("secoue");
        $("#raison").textContent = `« ${e.mot} » : ${RAISONS[e.raison] || "refusé"}`;
        setTimeout(() => { $("#raison").textContent = ""; }, 2000);
      }
    } else if (e.type === "boum") {
      BG.son(90, 0.7, "sawtooth", 0.18); BG.son(60, 0.9, "triangle", 0.2);
      const b = $("#bombe"); b.classList.remove("boum"); void b.offsetWidth; b.classList.add("boum");
      flash(`💥 ${jeu.pseudo(e.joueur)} perd une vie`, "boum");
    } else if (e.type === "debut") {
      BG.son(523, 0.1); setTimeout(() => BG.son(784, 0.15), 120);
    }
  }
  function flash(texte, classe) {
    const f = document.createElement("div");
    f.className = "flash " + classe; f.textContent = texte;
    $("#arene").appendChild(f);
    setTimeout(() => f.remove(), 1800);
  }

  // ------------------------------------------------------------ Saisie et envoi
  $("#champ-mot").addEventListener("input", (e) => {
    const p = jeu.partie; if (!p || p.tour !== jeu.moi.id) return;
    saisies[jeu.moi.id] = e.target.value; majSaisie(jeu.moi.id);
    envoyerSaisie(e.target.value);
  });
  $("#form-mot").addEventListener("submit", async (e) => {
    e.preventDefault();
    const p = jeu.partie, champ = $("#champ-mot"), mot = champ.value.trim();
    if (!p || p.tour !== jeu.moi.id || !mot || envoiEnCours) return;
    envoiEnCours = true;
    try {
      const r = await jeu.appel("mot", { mot, coup: p.coup });
      if (r?.evenement?.type === "rate") { champ.select(); }
      else { champ.value = ""; envoyerSaisie(""); }
      jeu.recevoir(r);
    } catch (err) { $("#raison").textContent = err.message; }
    finally { envoiEnCours = false; }
  });

  let ticBombe = 0;
  // La mèche est secrète : les pages demandent régulièrement au serveur si la bombe a sauté.
  setInterval(async () => {
    const p = jeu.partie;
    if (!p || p.statut !== "jeu" || tempsEnCours || document.hidden) return;
    if (p.hote !== BG.joueur?.id && ++ticBombe % 3) return;   // l'hôte vérifie chaque seconde, les autres toutes les 3 s
    tempsEnCours = true;
    try { jeu.recevoir(await jeu.appel("temps")); } catch { /* réseau : on réessaie à la seconde suivante */ }
    finally { tempsEnCours = false; }
  }, 900);
  // Tic-tac de la bombe, de plus en plus pressant au fil de la mèche (sans dévoiler l'heure exacte).
  let prochainTic = 0;
  setInterval(() => {
    const p = jeu.partie;
    if (!p || p.statut !== "jeu" || !p.allumee_le) return;
    const ecoule = (jeu.maintenant() - new Date(p.allumee_le).getTime()) / 1000;
    const rythme = Math.max(0.35, 1 - ecoule / 40);
    $("#bombe").style.setProperty("--rythme", rythme + "s");
    if (Date.now() >= prochainTic) { BG.son(1400, 0.025, "square", 0.02); prochainTic = Date.now() + rythme * 1000; }
  }, 100);

  // ------------------------------------------------------------ Fin
  async function renduFin(p) {
    const g = p.joueurs.find((j) => j.id === p.gagnant);
    $("#fin-titre").textContent = g ? (g.id === jeu.moi.id ? "Tu as gagné ! 🏆" : `${g.pseudo} gagne !`) : "Partie terminée";
    const total = p.joueurs.reduce((s, j) => s + (j.mots || 0), 0);
    $("#fin-detail").textContent = `${total} mots trouvés au total`;
    const tries = [...p.joueurs].sort((a, b) => (b.score || 0) - (a.score || 0));
    BG.classementFin($("#fin-classement"), tries.map((j, i) => ({
      id: j.id, nom: j.pseudo, rang: i + 1, statut: j.gagne ? "Vainqueur" : `Éliminé`,
      detail: `${j.mots || 0} mot${(j.mots || 0) > 1 ? "s" : ""}`, moi: j.id === jeu.moi.id,
    })), { sansScore: true });
    // La syllabe qui a fait exploser la dernière bombe, avec un mot qui marchait.
    const s = p.evenement?.syllabe;
    if (s && $("#fin-exemple").dataset.s !== s + p.numero) {
      $("#fin-exemple").dataset.s = s + p.numero;
      const { data } = await BG.sb.rpc("bombe_exemple", { p_syllabe: s });
      if (data) $("#fin-exemple").innerHTML = `Dernière syllabe : <b>${echapper(s.toUpperCase())}</b> — il y avait par exemple « ${surligner(data, s)} »`;
    }
  }
})();
