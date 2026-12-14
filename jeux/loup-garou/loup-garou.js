// Loup-garou : affichage et actions. Rôles secrets, nuits et votes : fonctions SQL public.loup_garou() et public.loup_garou_moi().
(function () {
  const ROLES = {
    loup: { nom: "Loup-garou", ico: "🐺", camp: "loups", texte: "Chaque nuit, mets-toi d'accord avec les autres loups pour dévorer un villageois. Le jour, fais-toi passer pour un innocent." },
    voyante: { nom: "Voyante", ico: "🔮", camp: "village", texte: "Chaque nuit, découvre le vrai rôle d'un joueur. Aide le village… sans te faire repérer par les loups." },
    sorciere: { nom: "Sorcière", ico: "🧪", camp: "village", texte: "Une potion pour sauver la victime des loups, une potion pour empoisonner quelqu'un. Une seule fois chacune." },
    chasseur: { nom: "Chasseur", ico: "🏹", camp: "village", texte: "Si tu meurs, de nuit comme de jour, tu tires une dernière balle : tu emportes le joueur de ton choix avec toi." },
    salvateur: { nom: "Salvateur", ico: "🛡️", camp: "village", texte: "Chaque nuit, protège un joueur des loups (toi compris). Jamais deux nuits de suite le même." },
    petite_fille: { nom: "Petite fille", ico: "👧", camp: "village", texte: "Tu espionnes les loups : tu lis leur chat en cachette, sans savoir qui écrit. Ne te fais pas repérer !" },
    villageois: { nom: "Villageois", ico: "🧑‍🌾", camp: "village", texte: "Pas de pouvoir, mais ta voix compte : débats, observe, et vote pour éliminer les loups." },
  };
  const PHASES = {
    salvateur: { ciel: "nuit", titre: "Le salvateur protège un joueur", total: 25000 },
    election: { ciel: "jour", titre: "Élection du maire", total: 60000 },
    chasseur: { ciel: "jour", titre: "Le chasseur tire sa dernière balle", total: 25000 },
    loups: { ciel: "nuit", titre: "Les loups-garous choisissent leur victime", total: 45000 },
    voyante: { ciel: "nuit", titre: "La voyante sonde un joueur", total: 25000 },
    sorciere: { ciel: "nuit", titre: "La sorcière prépare ses potions", total: 25000 },
    jour: { ciel: "jour", titre: "Débat et vote du village", total: 120000 },
    verdict: { ciel: "jour", titre: "Le village a voté", total: 7000 },
  };
  let secret = null, secretDe = null, chargement = false, cibleSorciere = null;

  const jeu = BG.partieCommune({
    rpc: "loup_garou", table: "lg_parties", minJoueurs: 4,
    direct: { lg_chat: () => lireChat() },
    rendu: { salon: renduSalon, jeu: renduJeu, fin: renduFin },
    avantRendu(p, avant) {
      if (avant && avant.statut !== p.statut) {
        if (p.statut === "loups") BG.son(196, 0.6, "sine", 0.12);
        if (p.statut === "jour" || p.statut === "election") { BG.son(660, 0.15); setTimeout(() => BG.son(880, 0.25), 140); }
        if (p.statut === "chasseur") BG.son(140, 0.35, "square", 0.08);
        cibleSorciere = null;
      }
      chargerSecret(p);
    },
    tic(p, t) {
      const total = p.statut === "jour" ? (p.reglages?.secondes || 120) * 1000 : PHASES[p.statut]?.total || 30000;
      if (jeu.partie?.id === p.id) chatTic(p);
      jeu.chrono(p, t, total);
    },
  });
  const { $, echapper, initiale } = jeu;
  const moiJ = () => jeu.partie?.joueurs.find((j) => j.id === jeu.moi.id) || {};

  // Ce que je sais en secret : on le redemande à chaque changement de la partie.
  async function chargerSecret(p) {
    if (p.statut === "salon") { secret = null; return; }
    const cle = `${p.id}:${p.version}`;
    if (secretDe === cle || chargement) return;
    chargement = true;
    try {
      const { data } = await BG.sb.rpc("loup_garou_moi", { p_id: p.id });
      secret = data; secretDe = cle;
    } finally { chargement = false; }
    if (jeu.partie?.id === p.id) jeu.rendu();
    if (jeu.partie && jeu.partie.version !== p.version) chargerSecret(jeu.partie);
  }

  // ------------------------------------------------------------ Salon
  function renduSalon(p) {
    const r = p.reglages || {}, hote = p.hote === jeu.moi.id, n = p.joueurs.length;
    const pastilles = (sel, valeurs, actuelle, cle, texte) => jeu.poser(sel, valeurs.map((v) =>
      `<button type="button" class="pastille${actuelle === v ? " actif" : ""}" data-cle="${cle}" data-v="${v}" ${hote ? "" : "disabled"}>${texte(v)}</button>`).join(""));
    pastilles("#reglage-voyante", [true, false], r.voyante !== false, "voyante", (v) => (v ? "Oui" : "Non"));
    pastilles("#reglage-sorciere", [true, false], r.sorciere !== false, "sorciere", (v) => (v ? "Oui" : "Non"));
    pastilles("#reglage-chasseur", [true, false], r.chasseur !== false, "chasseur", (v) => (v ? "Oui" : "Non"));
    pastilles("#reglage-salvateur", [true, false], r.salvateur === true, "salvateur", (v) => (v ? "Oui" : "Non"));
    pastilles("#reglage-petite_fille", [true, false], r.petite_fille === true, "petite_fille", (v) => (v ? "Oui" : "Non"));
    pastilles("#reglage-maire", [true, false], r.maire !== false, "maire", (v) => (v ? "Oui" : "Non"));
    pastilles("#reglage-vote", ["public", "anonyme"], r.vote || "public", "vote", (v) => (v === "public" ? "Public" : "Anonyme"));
    pastilles("#reglage-secondes", [60, 120, 180, 240], r.secondes || 120, "secondes", (v) => (v >= 120 ? v / 60 + " min" : v + " s"));
    // Même calcul que le serveur : on garde toujours au moins un simple villageois.
    const loups = n <= 6 ? 1 : n <= 10 ? 2 : 3;
    const liste = [];
    if (r.voyante !== false) liste.push("voyante");
    if (r.sorciere !== false && n >= 5) liste.push("sorciere");
    for (const [cle, min, defaut] of [["chasseur", 5, true], ["salvateur", 6, false], ["petite_fille", 6, false]]) {
      const actif = defaut ? r[cle] !== false : r[cle] === true;
      if (actif && n >= min && loups + liste.length < n - 1) liste.push(cle);
    }
    jeu.poser("#compo", `<div><strong>🐺 ${loups}</strong> loup${loups > 1 ? "s" : ""}</div>` +
      liste.map((x) => `<div><strong>${ROLES[x].ico} 1</strong> ${ROLES[x].nom.toLowerCase()}</div>`).join("") +
      `<div><strong>🧑‍🌾 ${Math.max(0, n - loups - liste.length)}</strong> villageois</div>` +
      (r.maire !== false ? `<div><strong>🎖️</strong> maire élu</div>` : ""));
  }
  document.querySelector("#vue-salon").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cle]"); if (!b || b.disabled) return;
    const r = jeu.partie.reglages || {};
    const v = b.dataset.cle === "secondes" ? Number(b.dataset.v) : b.dataset.cle === "vote" ? b.dataset.v : b.dataset.v === "true";
    try { jeu.recevoir(await jeu.appel("configurer", { ...r, [b.dataset.cle]: v })); } catch (err) { $("#erreur-salon").textContent = err.message; }
  });

  // ------------------------------------------------------------ Partie
  function renduJeu(p) {
    const ph = PHASES[p.statut] || {};
    const moi = moiJ(), vivant = moi.vivant, role = secret?.role;
    document.body.dataset.ciel = ph.ciel || "nuit";
    const nuit = ph.ciel === "nuit";
    jeu.poser("#ciel", `<div class="astre">${nuit ? "🌙" : "☀️"}</div><div><div class="petit-titre">${nuit ? "Nuit" : "Jour"} ${p.nuit}</div>` +
      `<h2>${ph.titre || ""}</h2></div>`);
    $("#phase").textContent = p.dernier_evenement || "";

    // Ma carte de rôle
    const R = ROLES[role];
    jeu.poser("#carte-role", R ? `<div class="petit-titre">Ton rôle</div><div class="role-ico">${R.ico}</div><div class="role-nom ${R.camp}">${R.nom}</div>` +
      `<p>${R.texte}</p>` + (role === "loup" && secret.loups?.length > 1 ? `<div class="complices">Avec toi : ${secret.loups.filter((id) => id !== jeu.moi.id).map((id) => `<b>${echapper(jeu.pseudo(id))}</b>`).join(", ")}</div>` : "") +
      (role === "sorciere" ? `<div class="potions"><span class="${secret.vie ? "" : "vide"}">💚 Vie</span><span class="${secret.mort ? "" : "vide"}">💀 Mort</span></div>` : "") +
      (role === "voyante" && secret.vus?.length ? `<div class="vus">${secret.vus.map((v) => `<div>${echapper(jeu.pseudo(v.id))} : <b>${ROLES[v.role]?.ico} ${ROLES[v.role]?.nom}</b></div>`).join("")}</div>` : "") +
      (role === "salvateur" && secret.dernier ? `<div class="vus"><div>Nuit dernière : <b>${echapper(jeu.pseudo(secret.dernier))}</b> (pas deux fois de suite)</div></div>` : "") +
      (p.maire === jeu.moi.id ? `<div class="complices">🎖️ Tu es le <b>maire</b> : ta voix compte double.</div>` : "") +
      (!vivant ? `<div class="mort-texte">💀 Tu es mort. Tu regardes la partie en silence.</div>` : "")
      : `<div class="petit-titre">Ton rôle</div><div class="vide">…</div>`);

    // Ce que je peux faire maintenant
    const jeJoue = (p.statut === "chasseur" && p.chasseur === jeu.moi.id) || (vivant && ((p.statut === "loups" && role === "loup") ||
      (p.statut === "voyante" && role === "voyante" && !secret?.a_vu) || (p.statut === "salvateur" && role === "salvateur" && !secret?.protege) ||
      (p.statut === "sorciere" && role === "sorciere") || p.statut === "jour" || p.statut === "election"));
    let action = "";
    if (p.statut === "chasseur") {
      const tireur = p.chasseur ? jeu.pseudo(p.chasseur) : "Le chasseur";
      action = (p.morts_nuit || []).filter((m) => !m.chasseur).map((m) => `<div class="annonce-mort">💀 <b>${echapper(jeu.pseudo(m.id))}</b> est mort. C'était ${roleTexte(m.role)}.</div>`).join("") +
        ((p.morts_nuit || []).find((m) => m.chasseur) ? `<div class="annonce-mort">🏹 Le chasseur a emporté <b>${echapper(jeu.pseudo(p.morts_nuit.find((m) => m.chasseur).id))}</b>.</div>`
          : p.chasseur === jeu.moi.id ? `<b>Tu es le chasseur.</b> Choisis qui tu emportes avec toi.` : `<div class="dors">🏹 ${echapper(tireur)} était le chasseur : il choisit qui emporter…</div>`);
    } else if (!vivant) action = `<div class="dors">Les morts ne parlent pas… 🤫</div>`;
    else if (p.statut === "salvateur") action = role === "salvateur" ? (secret?.protege ? `<b>Protection posée</b> sur ${echapper(jeu.pseudo(secret.protege))}.` : `<b>Choisis qui protéger</b> cette nuit.`) : `<div class="dors">Ferme les yeux… 😴</div>`;
    else if (p.statut === "election") {
      const morts = p.morts_nuit || [];
      action = morts.map((m) => `<div class="annonce-mort">💀 <b>${echapper(jeu.pseudo(m.id))}</b> est mort${m.chasseur ? " (tir du chasseur)" : " cette nuit"}. C'était ${roleTexte(m.role)}.</div>`).join("") +
        `<b>Élisez votre maire</b> : sa voix comptera double. Tu peux voter pour toi.`;
    }
    else if (p.statut === "loups") action = role === "loup" ? `<b>Choisis ta victime.</b> Les autres loups voient ton choix ; mettez-vous d'accord.` : `<div class="dors">Ferme les yeux… 😴</div>`;
    else if (p.statut === "voyante") action = role === "voyante" ? (secret?.a_vu ? `<b>Vision reçue.</b> Regarde ta carte à droite.` : `<b>Choisis un joueur</b> pour découvrir son rôle.`) : `<div class="dors">Ferme les yeux… 😴</div>`;
    else if (p.statut === "sorciere") {
      if (role === "sorciere") {
        const victime = secret?.victime;
        action = (victime ? `Les loups ont attaqué <b>${echapper(jeu.pseudo(victime))}</b>.` : `Les loups n'ont attaqué personne.`) +
          `<div class="boutons-sorciere">` +
          (victime && secret.vie && !secret.sauvee ? `<button class="bouton plein petit" data-potion="vie">💚 Le sauver</button>` : "") +
          (secret.sauvee ? `<span class="etat vert">Sauvé ✓</span>` : "") +
          (secret.mort && !secret.tuee ? `<button class="bouton leger petit" data-potion="mort" ${cibleSorciere ? "" : "disabled"}>💀 Empoisonner ${cibleSorciere ? echapper(jeu.pseudo(cibleSorciere)) : "(choisis un joueur)"}</button>` : "") +
          (secret.tuee ? `<span class="etat rouge">${echapper(jeu.pseudo(secret.tuee))} empoisonné</span>` : "") +
          `<button class="bouton lien" data-potion="fini">Terminer</button></div>`;
      } else action = `<div class="dors">Ferme les yeux… 😴</div>`;
    } else if (p.statut === "jour") {
      const morts = p.morts_nuit || [];
      action = (morts.length ? morts.map((m) => `<div class="annonce-mort">💀 <b>${echapper(jeu.pseudo(m.id))}</b> est mort${m.chasseur ? " (tir du chasseur)" : " cette nuit"}. C'était ${roleTexte(m.role)}.</div>`).join("")
        : `<div class="annonce-mort calme">🌅 Personne n'est mort cette nuit.</div>`) + `<b>Votez</b> pour éliminer un suspect.` +
        (p.reglages?.vote === "anonyme" ? ` <small class="info-vote">Vote anonyme : on ne voit que le nombre de voix.</small>` : "") +
        (p.maire ? ` <small class="info-vote">🎖️ La voix de ${echapper(jeu.pseudo(p.maire))} compte double.</small>` : "");
    } else if (p.statut === "verdict") {
      action = p.elimine ? `<div class="annonce-mort">⚖️ <b>${echapper(jeu.pseudo(p.elimine.id))}</b> est éliminé (${p.elimine.voix} voix). C'était ${roleTexte(p.elimine.role)}.</div>`
        : `<div class="annonce-mort calme">⚖️ Égalité : personne n'est éliminé.</div>`;
    }
    jeu.poser("#action", action);

    // Le village : une tuile par joueur
    const votes = ["jour", "verdict", "election"].includes(p.statut) ? p.votes || {} : role === "loup" && p.statut === "loups" ? secret?.votes_loups || {} : {};
    const anonyme = p.reglages?.vote === "anonyme" && p.statut !== "election" && p.statut !== "loups";
    const compte = {}; for (const c of Object.values(votes)) compte[c] = (compte[c] || 0) + 1;
    const monChoix = p.statut === "sorciere" ? cibleSorciere : p.statut === "salvateur" ? secret?.protege : anonyme ? secret?.mon_vote : votes[jeu.moi.id];
    const loups = new Set(role === "loup" ? secret?.loups || [] : []);
    jeu.poser("#village", p.joueurs.map((j) => {
      const visable = jeJoue && j.vivant && (j.id !== jeu.moi.id || p.statut === "election" || p.statut === "salvateur") && !(p.statut === "loups" && loups.has(j.id))
        && !(p.statut === "salvateur" && secret?.dernier === j.id);
      // Les votants avec leur photo de profil (en vote anonyme : personne).
      const qui = anonyme ? "" : Object.entries(votes).filter(([, c]) => c === j.id).map(([v]) =>
        `<i class="votant" data-joueur="${v}" title="${echapper(jeu.pseudo(v))}"><span class="initiale">${initiale(jeu.pseudo(v))}</span></i>`).join("");
      return `<button type="button" class="habitant${j.vivant ? "" : " mort"}${j.id === jeu.moi.id ? " moi" : ""}${monChoix === j.id ? " choisi" : ""}${loups.has(j.id) ? " complice" : ""}"` +
        ` data-id="${j.id}" data-joueur="${j.id}" ${visable ? "" : "disabled"}>` +
        `<span class="tete-hab">${j.vivant ? initiale(j.pseudo) : "💀"}</span><span class="nom-hab">${echapper(j.pseudo)}</span>` +
        (p.maire === j.id ? `<span class="maire-hab" title="Maire">🎖️</span>` : "") +
        (j.role ? `<span class="role-hab">${ROLES[j.role]?.ico} ${ROLES[j.role]?.nom}</span>` : loups.has(j.id) ? `<span class="role-hab">🐺 Loup</span>` : "") +
        (compte[j.id] ? `<span class="voix">${compte[j.id]}</span>` : "") + (qui ? `<span class="votants">${qui}</span>` : "") + `</button>`;
    }).join(""));
    $("#village").classList.toggle("actif", jeJoue);

    // Composition et journal
    const rp = p.roles_partie || {};
    const morts = {}; for (const j of p.joueurs) if (!j.vivant && j.role) morts[j.role] = (morts[j.role] || 0) + 1;
    jeu.poser("#compo-jeu", Object.keys(ROLES).filter((r) => rp[r]).map((r) =>
      `<div class="ligne-compo"><span>${ROLES[r].ico} ${ROLES[r].nom}</span><b>${rp[r] - (morts[r] || 0)}<small>/${rp[r]}</small></b></div>`).join(""));
    renduChat();
    jeu.poser("#journal", (p.journal || []).length ? [...p.journal].reverse().map((l) => `<div>${echapper(l.texte)}</div>`).join("") : `<div class="vide">La première nuit commence…</div>`);
  }
  const roleTexte = (r) => r === "loup" ? "un <b>loup-garou</b> 🐺" : r === "voyante" ? "la <b>voyante</b> 🔮" : r === "sorciere" ? "la <b>sorcière</b> 🧪"
    : r === "chasseur" ? "le <b>chasseur</b> 🏹" : r === "salvateur" ? "le <b>salvateur</b> 🛡️" : r === "petite_fille" ? "la <b>petite fille</b> 👧" : "un <b>villageois</b> 🧑‍🌾";

  async function agir(options) {
    $("#erreur-jeu").textContent = "";
    try { jeu.recevoir(await jeu.appel("agir", options)); secretDe = null; chargerSecret(jeu.partie); }
    catch (err) { $("#erreur-jeu").textContent = err.message; }
  }
  $("#village").addEventListener("click", (e) => {
    const b = e.target.closest(".habitant"); if (!b || b.disabled) return;
    const p = jeu.partie, id = b.dataset.id;
    BG.son(440, 0.06);
    if (p.statut === "sorciere") { cibleSorciere = cibleSorciere === id ? null : id; return jeu.rendu(); }
    const actuel = p.statut === "jour" ? (p.reglages?.vote === "anonyme" ? secret?.mon_vote : p.votes?.[jeu.moi.id])
      : p.statut === "election" ? p.votes?.[jeu.moi.id] : secret?.votes_loups?.[jeu.moi.id];
    const unique = ["voyante", "salvateur", "chasseur"].includes(p.statut);
    agir({ cible: actuel === id && !unique ? "" : id });
  });
  $("#action").addEventListener("click", (e) => {
    const b = e.target.closest("[data-potion]"); if (!b || b.disabled) return;
    agir({ potion: b.dataset.potion, cible: b.dataset.potion === "mort" ? cibleSorciere : "" });
  });


  // ------------------------------------------------------------ Chats : village (le jour) et loups (la petite fille lit sans les noms)
  const chat = { de: null, dernier: 0, messages: [], onglet: "village", vu: { village: 0, loups: 0 }, lecture: false, prochain: 0, ongletAuto: null };
  const JOUR_CHAT = ["jour", "election", "verdict", "chasseur"];
  async function lireChat() {
    const p = jeu.partie;
    if (!p || p.statut === "salon" || chat.lecture) return;
    const cle = `${p.id}:${p.numero}`;
    if (chat.de !== cle) Object.assign(chat, { de: cle, dernier: 0, messages: [], vu: { village: 0, loups: 0 } });
    chat.lecture = true;
    try {
      const { data } = await BG.sb.rpc("lg_chat_lire", { p_id: p.id, p_depuis: chat.dernier });
      for (const m of data || []) { chat.messages.push(m); chat.dernier = Math.max(chat.dernier, m.id); }
    } catch {} finally { chat.lecture = false; chat.prochain = Date.now() + 6000; }
    renduChat();
  }
  function chatTic(p) {
    if (p.statut === "salon") return;
    if (chat.de !== `${p.id}:${p.numero}` || Date.now() > chat.prochain) lireChat();
  }
  function renduChat() {
    const p = jeu.partie, zone = $("#chat-lg");
    if (!p || !zone) return;
    const role = secret?.role, vivant = moiJ().vivant;
    const voitLoups = role === "loup" || role === "petite_fille" || p.statut === "finie";
    // La nuit, les loups (et la petite fille) arrivent directement sur le chat des loups ; le jour, sur celui du village.
    const auto = voitLoups && !JOUR_CHAT.includes(p.statut) ? "loups" : "village";
    if (chat.ongletAuto !== auto) { chat.onglet = auto; chat.ongletAuto = auto; }
    if (!voitLoups) chat.onglet = "village";
    const liste = chat.messages.filter((m) => m.canal === chat.onglet);
    chat.vu[chat.onglet] = chat.messages.filter((m) => m.canal === chat.onglet).length;
    const nonLus = (c) => chat.messages.filter((m) => m.canal === c).length - chat.vu[c];
    jeu.poser("#chat-onglets", `<button type="button" data-canal="village" class="${chat.onglet === "village" ? "actif" : ""}">🏘️ Village${nonLus("village") > 0 ? ` <i>${nonLus("village")}</i>` : ""}</button>` +
      (voitLoups ? `<button type="button" data-canal="loups" class="${chat.onglet === "loups" ? "actif" : ""}">🐺 Loups${role === "petite_fille" ? " 👀" : ""}${nonLus("loups") > 0 ? ` <i>${nonLus("loups")}</i>` : ""}</button>` : ""));
    const liste_el = $("#chat-liste");
    const enBas = liste_el.scrollHeight - liste_el.scrollTop - liste_el.clientHeight < 40;
    jeu.poser("#chat-liste", liste.length ? liste.map((m) => `<div class="msg-lg${m.joueur === jeu.moi.id ? " moi" : ""}${m.joueur ? "" : " anonyme"}">` +
      (m.joueur ? `<span class="initiale" data-joueur="${m.joueur}">${initiale(m.pseudo)}</span>` : `<span class="initiale">🐺</span>`) +
      `<div><b>${echapper(m.pseudo)}</b><p>${echapper(m.texte)}</p></div></div>`).join("")
      : `<div class="vide">${chat.onglet === "loups" ? (role === "petite_fille" ? "Tu écoutes en cachette… les loups n'ont encore rien dit." : "Mettez-vous d'accord sur votre victime ici. Personne d'autre ne vous lit… enfin presque.") : "Le chat du village s'ouvre quand le jour se lève."}</div>`);
    if (enBas) liste_el.scrollTop = liste_el.scrollHeight;
    const peutEcrire = vivant && (chat.onglet === "loups" ? role === "loup" : JOUR_CHAT.includes(p.statut));
    const champ = $("#chat-champ");
    champ.disabled = !peutEcrire; $("#chat-envoyer").disabled = !peutEcrire;
    champ.placeholder = !vivant ? "Les morts ne parlent pas…" : chat.onglet === "loups" ? (role === "loup" ? "Message aux loups…" : "Tu ne fais qu'écouter…")
      : JOUR_CHAT.includes(p.statut) ? "Parle au village…" : "Le village dort…";
  }
  $("#chat-onglets").addEventListener("click", (e) => {
    const b = e.target.closest("[data-canal]"); if (!b) return;
    chat.onglet = b.dataset.canal; renduChat();
  });
  $("#chat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#chat-champ"), texte = champ.value.trim();
    if (!texte || !jeu.partie) return;
    champ.value = "";
    try {
      const { error } = await BG.sb.rpc("lg_parler", { p_id: jeu.partie.id, p_canal: chat.onglet, p_texte: texte });
      if (error) throw new Error(error.message);
      lireChat();
    } catch (err) { champ.value = texte; $("#erreur-jeu").textContent = err.message; }
  });

  // ------------------------------------------------------------ Fin
  function renduFin(p) {
    document.body.dataset.ciel = "jour";
    const village = p.vainqueur === "village";
    $("#fin-titre").textContent = village ? "Le village gagne ! 🧑‍🌾" : "Les loups gagnent ! 🐺";
    $("#fin-detail").textContent = `${p.nuit} nuit${p.nuit > 1 ? "s" : ""}`;
    jeu.poser("#roles-fin", p.joueurs.map((j) => `<div class="role-fin ${ROLES[j.role]?.camp || ""}${j.vivant ? "" : " mort"}"><span>${ROLES[j.role]?.ico || "?"}</span>` +
      `<b>${echapper(j.pseudo)}</b><small>${ROLES[j.role]?.nom || ""}${j.vivant ? "" : " · mort"}</small></div>`).join(""));
    BG.classementFin($("#fin-classement"), p.joueurs.map((j) => ({
      id: j.id, nom: j.pseudo, rang: j.gagne ? 1 : 2, statut: j.gagne ? "Gagné" : "Perdu", detail: ROLES[j.role]?.nom || "", moi: j.id === jeu.moi.id,
    })), { sansScore: true });
  }
})();
