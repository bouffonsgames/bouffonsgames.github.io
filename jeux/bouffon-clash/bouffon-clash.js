// Bouffon Clash : affichage et actions. Règles, tours et combat : fonction SQL public.bouffon_clash().
(function () {
  "use strict";
  const RARETES = BC.RARETES, CARTES = BC.CARTES;
  const PAR_ID = Object.fromEntries(CARTES.map((c) => [c.id, c]));
  const rang = Object.fromEntries(RARETES.map((r, i) => [r.id, i]));
  const rarete = (id) => RARETES.find((r) => r.id === id) || RARETES[0];
  // Ordre d'affichage : recharge la plus courte en haut, passifs à la fin (le serveur range pareil, voir outils/bc_sync.py).
  const ordreCap = (cap) => (cap.type === "passive" ? 1000 : cap.recharge || 1);
  const ranger = (caps) => caps.map((cap, i) => [cap, i]).sort((a, b) => ordreCap(a[0]) - ordreCap(b[0]) || a[1] - b[1]).map((x) => x[0]);
  const capsDe = (c) => ranger(c.capacites || BC.CAPACITES_PAR_DEFAUT);
  const pvDe = (c) => c.pv || 2 * c.defense + 40;
  const trier = (liste) => liste.slice().sort((a, b) => rang[b.rarete] - rang[a.rarete] || pvDe(b) - pvDe(a));
  const passive = (cap) => cap.type === "passive";
  const DECLENCHEURS = { toujours: "toujours actif", debut_tour: "au début de mon tour", degats_recus: "quand il reçoit des dégâts", ko: "quand il est K.O." };
  const typeCap = (cap) => passive(cap) ? `Passif · ${DECLENCHEURS[cap.declencheur] || cap.declencheur || ""}` : `Active · recharge ${cap.recharge || 1}`;

  const jeu = BG.partieCommune({
    rpc: "bouffon_clash", table: "bc_parties", minJoueurs: 2, salonJoueursPerso: true,
    rendu: { salon: renduSalon, jeu: renduJeu, fin: renduFin },
    tic,
  });
  const { $, echapper: esc } = jeu;
  const moi = () => jeu.partie?.joueurs.find((j) => j.id === jeu.moi?.id) || {};
  const joueurPlace = (p, place) => p.joueurs.find((j) => j.place === place) || {};

  // ------------------------------------------------------------ Description des capacités
  const CIBLES = { ennemi: "un ennemi", ennemis2: "deux ennemis au choix", ennemis: "tous les ennemis", aleatoire: "un ennemi au hasard", soi: "lui-même", allie: "un allié (au choix)", allies: "toute l'équipe", au_choix: "une carte au choix" };
  function valeur(v, atk) {
    if (typeof v === "number") return v;
    const m = String(v ?? "").match(/^\s*(-?\d+(?:\.\d+)?)\s*(%?)\s*$/);
    if (!m) return 0;
    return m[2] ? Math.round(atk * Number(m[1]) / 100) : Math.round(Number(m[1]));
  }
  // Mots-clés en jaune : survol (ou appui sur téléphone) = petite bulle qui explique.
  const GLOSSAIRE = {
    bouclier: "Bouclier : annule complètement la prochaine attaque reçue, puis se casse. Dure jusqu'au début du prochain tour de celui qui l'a posé.",
    poison: "Poison : retire des PV au début de chaque tour de la victime, pendant le nombre de tours indiqué. Deux poisons ne s'additionnent pas : le plus fort reste.",
    etourdir: "Étourdi : la carte ne peut rien lancer pendant le prochain tour de son joueur.",
    handicap: "Handicap : la carte ne peut plus rien faire (ni attaque, ni capacité, ni passif) et ses PV sont bloqués à 21. Celui qui la tue devient handicapé à son tour (avec le poison : celui qui l'a posé).",
    energie: "Bouff'Power : énergie de toute l'équipe, gardée toute la partie. Chaque Bouff'Power = +10 % de dégâts et de poison (5 max = +50 %).",
    pvmax: "PV max : la limite de PV de la carte. Un soin ne peut pas la dépasser.",
    renvoi: "Renvoi : la carte ne prend qu'une partie des dégâts, le reste est renvoyé à la carte qui l'attaque. Pas sur le poison ; un bouclier passe avant.",
    purge: "Purification : retire le handicap (la carte retrouve ses PV max d'avant), le poison et l'étourdissement.",
    soin: "Soin : rend des PV, sans dépasser les PV max.",
    hasard: "Au hasard : chaque coup tire une nouvelle cible parmi les cartes adverses debout. La même carte peut être touchée plusieurs fois.",
    au_choix: "Au choix : clique une carte adverse pour faire les dégâts, ou une de tes cartes pour la soigner du même montant.",
  };
  const mot = (cle, texte) => `<span class="bc-mot" tabindex="0" data-info="${esc(GLOSSAIRE[cle] || "")}">${texte}</span>`;
  function decrireEffet(e, atk) {
    const cib = e.cible || (["soin", "bouclier", "renfort", "energie"].includes(e.type) ? "soi" : "ennemi");
    const v = valeur(e.valeur, atk), sur = CIBLES[cib] || cib, t = e.tours;
    const pourQui = cib === "ennemi" ? "" : ` (${sur})`;
    switch (e.type) {
      case "degats":
        if (cib === "au_choix") return `${v} dégâts à un ennemi ou ${mot("soin", `${v} de soin`)} à un allié (${mot("au_choix", "au choix")})`;
        return e.coups > 1 ? `${e.coups} × ${v} dégâts${cib === "aleatoire" ? `, chaque coup ${mot("hasard", "au hasard")}` : ` à ${sur}`}` : `${v} dégâts à ${sur}`;
      case "soin": return cib === "soi" ? `se ${mot("soin", "soigne")} de ${v} PV` : `${mot("soin", "soigne")} ${sur} de ${v} PV`;
      case "bouclier": return `${mot("bouclier", "Bouclier")} sur ${cib === "allie" ? "une de tes cartes (au choix)" : sur}`;
      case "renvoi": return `${mot("renvoi", "Renvoi")} de ${v} % des dégâts à l'attaquant`;
      case "pvmax": return `gagne ${v} % des dégâts reçus en ${mot("pvmax", "PV max")}`;
      case "energie": return `+${v} ${mot("energie", "Bouff'Power")} pour l'équipe`;
      case "poison": return `${mot("poison", "Poison")} ${v}/tour pendant ${t || 2} tours${pourQui}`;
      case "etourdir": return `${mot("etourdir", "Étourdit")} ${sur}${(t || 1) > 1 ? ` ${t} tours` : ""}`;
      case "renfort": return `+${String(e.valeur ?? "").replace("%", "")} % de dégâts (${sur}, ${t || 1} tour${(t || 1) > 1 ? "s" : ""})`;
      case "handicap": return cib === "soi" ? `${mot("handicap", "Handicap")} permanent` : `${mot("handicap", "Handicape")} ${sur}`;
      case "purge": return `${mot("purge", "Purifie")} ${sur}`;
      default: return esc(e.type);
    }
  }
  // HTML (avec les mots en jaune) ; texteCap = la même chose sans balises, pour les infobulles du navigateur.
  const decrireCap = (cap, atk) => cap.description ? esc(cap.description) : (cap.effets || []).map((e) => decrireEffet(e, atk)).join(", ");
  const texteCap = (cap, atk) => decrireCap(cap, atk).replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const besoin = (cap) => {
    if (passive(cap)) return null;
    const cibles = (cap.effets || []).map((e) => e.cible || (["soin", "bouclier", "renfort", "energie"].includes(e.type) ? "soi" : "ennemi"));
    return cibles.includes("au_choix") ? "tout" : cibles.includes("ennemis2") ? "ennemi2" : cibles.includes("ennemi") ? "ennemi" : cibles.includes("allie") ? "allie" : null;
  };

  // ------------------------------------------------------------ Carte (design Bouffons Masters)
  function carteHTML(c, o = {}) {
    const r = rarete(c.rarete);
    return `<div class="card r-${r.id}${o.classe ? " " + o.classe : ""}" style="--rc:${r.couleur}" data-card="${esc(c.id)}"${o.attr || ""}>
      <div class="card-inner">
        <div class="card-head"><span class="card-name">${esc(c.nom)}</span></div>
        <div class="card-art"><img src="${esc(c.image)}" alt="" loading="lazy" decoding="async"></div>
        <div class="card-foot">
          <span class="card-rarity">${esc(r.nom)}</span>
          <span class="card-stats"><b title="PV">❤ ${pvDe(c)}</b></span>
        </div>
      </div>
    </div>`;
  }
  const infoCapacites = (c) => capsDe(c).map((cap) => `${cap.nom} (${typeCap(cap)}) : ${texteCap(cap, c.attaque)}`).join("\n");

  // ------------------------------------------------------------ Accueil : logo + collection
  $("#bc-logo").innerHTML = trier(CARTES).slice(0, 3).map((c, i) => `<div class="bc-logo-carte" style="--i:${i}">${carteHTML(c)}</div>`).join("");
  // Bibliothèque des cartes (accueil et salon) : clic sur une carte = sa fiche.
  function renduBiblio(sec) {
    const f = sec.dataset.filtre || "toutes";
    const liste = trier(CARTES.filter((c) => f === "toutes" || c.rarete === f));
    sec.querySelector(".bc-grille").innerHTML = liste.map((c) => `<button type="button" class="bc-carte-bouton" data-voir="${esc(c.id)}" aria-label="${esc(c.nom)} : voir la carte">${carteHTML(c)}</button>`).join("");
    sec.querySelector(".bc-compte").textContent = `${CARTES.length} cartes · clique sur une carte pour voir ce qu'elle fait`;
    sec.querySelector(".bc-filtres").innerHTML = filtresHTML(f);
  }
  const renduCollection = () => renduBiblio($("#bc-collection"));
  function filtresHTML(actif) {
    return [`<button type="button" data-f="toutes" class="${actif === "toutes" ? "actif" : ""}">Toutes · ${CARTES.length}</button>`]
      .concat(RARETES.map((r) => {
        const n = CARTES.filter((c) => c.rarete === r.id).length;
        return n ? `<button type="button" data-f="${r.id}" class="${actif === r.id ? "actif" : ""}" style="--c:${r.couleur}"><i></i>${esc(r.nom)} · ${n}</button>` : "";
      })).join("");
  }
  $("#voir-cartes").addEventListener("click", () => {
    const col = $("#bc-collection"); col.hidden = !col.hidden;
    $("#voir-cartes").textContent = col.hidden ? "Voir toutes les cartes" : "Cacher les cartes";
    if (!col.hidden) { renduCollection(); col.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });
  // Fiche d'une carte (comme dans Bouffons Masters) : clic sur une carte de la bibliothèque.
  const fiche = document.createElement("div");
  fiche.className = "bc-modal"; fiche.hidden = true;
  fiche.innerHTML = `<div class="bc-modal-fond" data-fermer></div><div class="bc-modal-boite" role="dialog" aria-modal="true">` +
    `<button type="button" class="bc-modal-fermer" data-fermer aria-label="Fermer">✕</button><div class="bc-modal-contenu"></div></div>`;
  document.body.appendChild(fiche);
  // s (facultatif) = la carte en combat : PV, états et recharges du moment.
  function ouvrirFiche(id, s = null) {
    const c = PAR_ID[id]; if (!c) return;
    const r = rarete(c.rarete), caps = s?.caps || capsDe(c);
    const etats = s ? [
      s.pv <= 0 ? "K.O." : "", s.handicap ? "⛓ Handicapé" : "", s.bouclier > 0 ? "🛡 Bouclier" : "",
      s.poison ? `☠ Poison ${s.poison.v}/tour (${s.poison.t} tour${s.poison.t > 1 ? "s" : ""})` : "", s.etourdi > 0 ? "💫 Étourdi" : "",
    ].filter(Boolean) : [];
    const recharge = (ci, cap) => {
      if (!s || passive(cap)) return "";
      const cd = s.cd?.[ci] || 0;
      return cd > 0 ? ` · ⏳ encore ${cd} tour${cd > 1 ? "s" : ""}` : " · prête";
    };
    fiche.querySelector(".bc-modal-contenu").innerHTML = `<div class="bc-fiche">
      <div class="bc-fiche-carte">${carteHTML(s ? { ...c, pv: s.pvmax } : c)}</div>
      <div class="bc-fiche-info">
        <h2>${esc(c.nom)}</h2>
        <div class="bc-badges"><span class="bc-badge" style="--rc:${r.couleur}">${esc(r.nom)}</span></div>
        <dl class="bc-faits">
          <div><dt>Points de vie</dt><dd>❤ ${s ? `${Math.max(0, s.pv)} / ${s.pvmax}` : pvDe(c)}</dd></div>
          <div><dt>Capacités</dt><dd>${caps.filter((x) => !passive(x)).length} active${caps.filter((x) => !passive(x)).length > 1 ? "s" : ""} · ${caps.filter(passive).length} passif${caps.filter(passive).length > 1 ? "s" : ""}</dd></div>
        </dl>
        ${etats.length ? `<div class="bc-badges">${etats.map((x) => `<span class="bc-badge" style="--rc:#FFD84D">${esc(x)}</span>`).join("")}</div>` : ""}
        <h3>Capacités</h3>
        <div class="bc-fiche-caps">${caps.map((cap) => `<div class="bc-fiche-cap${passive(cap) ? " passif" : ""}">
          <div class="bc-fiche-cap-tete"><b>${esc(cap.nom)}</b><span>${esc(typeCap(cap) + recharge(caps.indexOf(cap), cap))}</span></div>
          <p>${(decrireCap(cap, c.attaque))}</p></div>`).join("")}</div>
      </div></div>`;
    fiche.hidden = false; document.body.classList.add("bc-modal-ouvert");
  }
  const fermerFiche = () => { fiche.hidden = true; document.body.classList.remove("bc-modal-ouvert"); };
  fiche.addEventListener("click", (e) => { if (e.target.closest("[data-fermer]")) fermerFiche(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !fiche.hidden) fermerFiche(); });
  document.querySelectorAll("[data-biblio]").forEach((sec) => {
    sec.addEventListener("click", (e) => {
      const f = e.target.closest("[data-f]"); if (f) { sec.dataset.filtre = f.dataset.f; return renduBiblio(sec); }
      const b = e.target.closest("[data-voir]"); if (b) ouvrirFiche(b.dataset.voir);
    });
  });
  renduBiblio($("#bc-collection-salon"));

  // ------------------------------------------------------------ Salon
  function renduSalon(p) {
    const hote = p.hote === jeu.moi.id;
    const [a, b] = p.joueurs;
    const siege = (j) => j
      ? `<div class="bc-siege${j.id === jeu.moi.id ? " moi" : ""}${j.ia ? " ia" : ""}" data-joueur="${j.id}"><span class="initiale">${j.ia ? "🤖" : esc((j.pseudo || "?")[0].toUpperCase())}</span><b>${esc(j.pseudo)}</b><small>${j.id === jeu.moi.id ? "Toi" : j.ia ? "IA" : ""}</small></div>`
      : `<div class="bc-siege vide"><span class="initiale">?</span><b>En attente…</b><small>Invite un ami</small></div>`;
    jeu.poser("#bc-duel-salon", siege(a) + `<span class="vs">VS</span>` + siege(b) +
      (p.joueurs.length > 2 ? `<p class="bc-spect">👀 ${p.joueurs.slice(2).map((j) => esc(j.pseudo)).join(", ")} ${p.joueurs.length > 3 ? "regardent" : "regarde"}</p>` : ""));
    const mode = p.reglages?.mode || "libre";
    document.querySelectorAll("#bc-modes [data-mode]").forEach((bt) => { bt.classList.toggle("actif", bt.dataset.mode === mode); bt.disabled = !hote; });
    if (p.joueurs.length < 2) $("#salon-info").textContent = "Invite un ami, ou joue contre l'ordinateur.";
    const ia = p.joueurs.some((j) => j.ia);
    jeu.poser("#bc-ia-salon", !hote ? "" : ia
      ? `<button type="button" class="bouton lien" data-ia="retirer_ia">Retirer l'ordinateur</button>`
      : p.joueurs.length < 2 ? `<button type="button" class="bouton bc-bouton-ia" data-ia="ajouter_ia">🤖 Jouer contre l'ordinateur</button>` : "");
  }
  $("#bc-ia-salon").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-ia]"); if (!b) return;
    b.disabled = true;
    try { jeu.recevoir(await jeu.appel(b.dataset.ia)); } catch (err) { $("#erreur-salon").textContent = err.message; b.disabled = false; }
  });
  $("#bc-modes").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-mode]"); if (!b || b.disabled) return;
    try { jeu.recevoir(await jeu.appel("configurer", { mode: b.dataset.mode })); } catch (err) { $("#erreur-salon").textContent = err.message; }
  });

  // ------------------------------------------------------------ Choix des cartes
  let selection = [], filtreChoix = "toutes", envoiChoix = false;
  function renduChoix(p) {
    const m = moi(), draft = p.reglages?.mode === "draft", joue = m.place === 0 || m.place === 1;
    const adv = joueurPlace(p, joue ? 1 - m.place : 1);
    const pret = !!m.pret;
    const deck = joue ? (pret || draft ? (m.deck || []) : selection) : [];
    $("#choix-titre").textContent = !joue ? "Les joueurs choisissent leurs cartes…"
      : draft ? (pret ? "Ton deck est prêt !" : `Draft · choix ${(m.deck || []).length + 1} sur 4`) : "Choisis tes 4 cartes";
    $("#choix-aide").textContent = !joue ? "" : (draft ? (pret ? "" : "Prends une carte parmi les 3 proposées.") : (pret ? "" : "Touche une carte pour l'ajouter ou la retirer.")) + (pret ? "" : " Clic droit (ou appui long) sur une carte pour voir ce qu'elle fait.");
    jeu.poser("#bc-deck", Array.from({ length: 4 }, (_, i) => {
      const c = PAR_ID[deck[i]];
      return `<div class="bc-place${c ? " pleine" : ""}" data-i="${i}">${c ? carteHTML(c) : `<span>${i + 1}</span>`}</div>`;
    }).join(""));
    const attente = joue && pret ? (adv.pret ? "C'est parti !" : `En attente de ${esc(adv.pseudo || "l'adversaire")}…`) : "";
    $("#choix-attente").innerHTML = attente;
    $("#valider-deck").hidden = !joue || draft || pret;
    $("#valider-deck").disabled = selection.length !== 4 || envoiChoix;
    $("#valider-deck").textContent = selection.length === 4 ? "Valider mes 4 cartes" : `Encore ${4 - selection.length} carte${4 - selection.length > 1 ? "s" : ""}`;
    $("#choix-filtres").hidden = !joue || draft || pret;
    if (!draft && !pret) jeu.poser("#choix-filtres", filtresHTML(filtreChoix));
    let liste = [];
    if (joue && !pret) liste = draft ? (m.offre || []).map((id) => PAR_ID[id]).filter(Boolean) : trier(CARTES.filter((c) => filtreChoix === "toutes" || c.rarete === filtreChoix));
    $("#choix-grille").classList.toggle("draft", draft);
    jeu.poser("#choix-grille", liste.map((c) => `<button type="button" class="bc-choisir${selection.includes(c.id) && !draft ? " pris" : ""}" data-id="${esc(c.id)}" title="Clic droit : voir ce que fait la carte">` + carteHTML(c) + `</button>`).join(""));
  }
  $("#choix-grille").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-id]"); if (!b || envoiChoix) return;
    const p = jeu.partie, id = b.dataset.id;
    if (p.reglages?.mode === "draft") {
      envoiChoix = true;
      b.classList.add("pris");
      try { jeu.recevoir(await jeu.appel("choisir", { carte: id })); } catch (err) { $("#erreur-jeu").textContent = err.message; }
      envoiChoix = false;
      return;
    }
    if (selection.includes(id)) selection = selection.filter((x) => x !== id);
    else if (selection.length < 4) selection.push(id);
    renduChoix(p);
  });
  $("#bc-deck").addEventListener("click", (e) => {
    const b = e.target.closest(".bc-place.pleine"); const p = jeu.partie;
    if (!b || !p || p.reglages?.mode === "draft" || moi().pret) return;
    selection.splice(Number(b.dataset.i), 1); renduChoix(p);
  });
  $("#choix-filtres").addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (b) { filtreChoix = b.dataset.f; renduChoix(jeu.partie); } });
  $("#valider-deck").addEventListener("click", async () => {
    if (selection.length !== 4) return;
    envoiChoix = true; renduChoix(jeu.partie);
    try { jeu.recevoir(await jeu.appel("deck", { cartes: selection })); } catch (err) { $("#erreur-jeu").textContent = err.message; }
    envoiChoix = false; renduChoix(jeu.partie);
  });

  // ------------------------------------------------------------ Combat
  let visee = null;          // capacité choisie qui attend une cible : {k, c, besoin}
  let envoi = false;
  let dernierLog = 0, partieLog = null;

  function renduJeu(p) {
    $("#vue-jeu").dataset.statut = p.statut;
    $("#bc-choix").hidden = p.statut !== "choix";
    $("#bc-combat").hidden = p.statut !== "jeu";
    if (p.statut === "choix") return renduChoix(p);
    selection = [];
    const m = moi(), joue = m.place === 0 || m.place === 1;
    const bas = joue ? m.place : 0, haut = 1 - bas;
    const monTour = joue && p.tour === m.place;
    if (!monTour) visee = null;

    const entete = (place) => {
      const j = joueurPlace(p, place), vivants = (p.plateau[place] || []).filter((c) => c.pv > 0).length;
      return `<span class="initiale" data-joueur="${j.id || ""}">${esc((j.pseudo || "?")[0].toUpperCase())}</span><b>${esc(j.pseudo || "?")}</b>` +
        `<small>${j.id === jeu.moi.id ? "Toi · " : ""}${vivants} carte${vivants > 1 ? "s" : ""} debout</small>` +
        (j.energie > 0 ? `<span class="bc-energie" title="Bouff'Power : +${j.energie * 10} % de dégâts">⚡ ${j.energie} · +${j.energie * 10} %</span>` : "") + `${p.tour === place ? `<span class="bc-a-lui">à son tour</span>` : ""}`;
    };
    jeu.poser("#bc-joueur-haut", entete(haut));
    jeu.poser("#bc-joueur-bas", entete(bas));
    $("#bc-joueur-haut").classList.toggle("actif", p.tour === haut);
    $("#bc-joueur-bas").classList.toggle("actif", p.tour === bas);

    jeu.poser("#camp-haut", (p.plateau[haut] || []).map((c, k) => uniteHTML(p, c, haut, k, false)).join(""));
    jeu.poser("#camp-bas", (p.plateau[bas] || []).map((c, k) => uniteHTML(p, c, bas, k, joue && monTour)).join(""));
    $("#bc-combat").classList.toggle("vise-ennemi", visee?.besoin === "ennemi");
    $("#bc-combat").classList.toggle("vise-allie", visee?.besoin === "allie");

    const etat = $("#bc-etat");
    etat.classList.toggle("a-toi", monTour);
    jeu.poser(etat, visee ? `🎯 Choisis ${visee.nb > 1 ? `2 cartes adverses (${visee.choix.length}/2)` : visee.besoin === "tout" ? "une carte : adverse = dégâts, à toi = soin" : visee.besoin === "ennemi" ? "une carte adverse" : "une de tes cartes"} · <button type="button" class="bc-annuler" id="annuler-visee">annuler</button>`
      : `${monTour ? "<b>À toi de jouer</b>" : joueurPlace(p, p.tour).ia ? "🤖 <b>L'ordinateur</b> réfléchit…" : `Au tour de <b>${esc(joueurPlace(p, p.tour).pseudo || "?")}</b>`} · manche ${p.manche}${p.manche >= 20 ? " · ⚠️ usure" : ""} <span class="bc-secondes" id="secondes"></span>`);
    $("#fin-tour").hidden = !monTour;
    $("#abandonner").hidden = !joue;
    renduJournal(p);
    animer(p);
  }

  function uniteHTML(p, s, cote, k, jouable) {
    const c = PAR_ID[s.id] || { id: s.id, nom: s.nom, rarete: s.rarete, attaque: s.atk, defense: 0, image: "" };
    const ko = s.pv <= 0, etourdi = s.etourdi > 0, handi = !!s.handicap;
    const pct = Math.max(0, Math.round((s.pv / s.pvmax) * 100));
    const statuts = [
      s.bouclier > 0 ? `<span title="Bouclier : la prochaine attaque est annulée">🛡 Bouclier</span>` : "",
      s.poison ? `<span title="Poison : ${s.poison.v} par tour, ${s.poison.t} tour(s)">☠ ${s.poison.v}</span>` : "",
      etourdi ? `<span title="Étourdi">💫</span>` : "",
      handi ? `<span class="handi" title="Handicapé : ne peut rien faire, 21 PV max. Celui qui le tue devient handicapé.">⛓ Handicap</span>` : "",
      s.renfort ? `<span title="Renfort">🔥 +${s.renfort.v}%</span>` : "",
    ].join("");
    const ciblable = visee && !ko && (visee.besoin === "tout" || (visee.besoin === "ennemi" && cote !== moi().place) || (visee.besoin === "allie" && cote === moi().place));
    const adverse = moi().place != null && cote !== moi().place;   // capacités adverses : visibles, pas cliquables
    const caps = (s.caps || []).length ? (s.caps || []).map((cap, ci) => {
      const cd = s.cd?.[ci] || 0, pas = passive(cap), prete = !ko && !etourdi && !handi && !pas && cd === 0;
      const choisie = visee && visee.k === k && visee.c === ci;
      return `<button type="button" class="bc-cap${prete ? " prete" : ""}${adverse ? " adverse" : ""}${pas ? " passif" : ""}${choisie ? " choisie" : ""}" data-k="${k}" data-c="${ci}" ${jouable && prete ? "" : "disabled"} title="${esc(texteCap(cap, s.atk))}">` +
        `<b>${esc(cap.nom)}</b><small>${ko ? "K.O." : handi ? "⛓ handicapé" : pas ? "passif · " + (decrireCap(cap, s.atk)) : etourdi ? "💫 étourdi" : (cd > 0 ? `⏳ ${cd} tour${cd > 1 ? "s" : ""} · ` : adverse ? "✅ prête · " : "") + (decrireCap(cap, s.atk))}</small></button>`;
    }).join("") : "";
    const pique = visee && visee.nb > 1 && cote !== moi().place && visee.choix.includes(k);
    return `<div class="bc-unite${ko ? " ko" : ""}${handi ? " handi" : ""}${pique ? " piquee" : ""}${ciblable ? " ciblable" : ""}" data-cote="${cote}" data-k="${k}">` +
      `<div class="bc-carte-zone">${carteHTML({ ...c, pv: s.pvmax })}${pique ? `<div class="bc-pique">🎯 Choisie</div>` : ""}<div class="bc-statuts">${statuts}</div>` +
      `<div class="bc-pv"><i style="width:${pct}%" class="${pct < 30 ? "bas" : pct < 60 ? "moyen" : ""}"></i><span>${Math.max(0, s.pv)} / ${s.pvmax}</span></div>` +
      `${ko ? `<div class="bc-ko">K.O.</div>` : ""}<div class="bc-effets" data-effets></div></div>` +
      (caps ? `<div class="bc-caps">${caps}</div>` : "") + `</div>`;
  }

  // Capacité choisie : on l'envoie, ou on attend la cible.
  document.addEventListener("click", async (e) => {
    if (e.target.closest("#annuler-visee")) { visee = null; return renduJeu(jeu.partie); }
    const cap = e.target.closest(".bc-cap"); const p = jeu.partie;
    if (cap && !cap.disabled && p?.statut === "jeu") {
      const k = Number(cap.dataset.k), c = Number(cap.dataset.c);
      const def = p.plateau[moi().place][k].caps[c];
      const b = besoin(def);
      if (visee && visee.k === k && visee.c === c) { visee = null; return renduJeu(p); }
      if (!b) return lancer({ carte: k, capacite: c });
      visee = b === "ennemi2" ? { k, c, besoin: "ennemi", nb: 2, choix: [] } : { k, c, besoin: b, nb: 1, choix: [] };
      return renduJeu(p);
    }
    const u = e.target.closest(".bc-unite.ciblable");
    if (u && visee) {
      e.bcCible = true;   // ce clic choisit une cible : pas de fiche
      const cible = Number(u.dataset.k);
      if (visee.nb > 1) {   // deux ennemis au choix
        const i = visee.choix.indexOf(cible);
        if (i >= 0) visee.choix.splice(i, 1); else visee.choix.push(cible);
        const besoinNb = Math.min(visee.nb, (p.plateau[1 - moi().place] || []).filter((x) => x.pv > 0).length);
        if (visee.choix.length < besoinNb) return renduJeu(p);
        const opt = { carte: visee.k, capacite: visee.c, cibles: visee.choix.slice() };
        visee = null;
        return lancer(opt);
      }
      const adverse = Number(u.dataset.cote) !== moi().place;
      const opt = { carte: visee.k, capacite: visee.c, [(visee.besoin === "ennemi" || (visee.besoin === "tout" && adverse)) ? "cible" : "cible_allie"]: cible };
      visee = null;
      return lancer(opt);
    }
  });
  // Clic droit (ou appui long sur téléphone) sur n'importe quelle carte : sa fiche.
  function ficheDe(el) {
    const carte = el.closest?.("[data-card]"); if (!carte) return false;
    const u = carte.closest(".bc-unite"), p = jeu.partie;
    const s = u && p ? p.plateau?.[Number(u.dataset.cote)]?.[Number(u.dataset.k)] : null;
    ouvrirFiche(carte.dataset.card, s);
    return true;
  }
  document.addEventListener("contextmenu", (e) => { if (fiche.hidden && ficheDe(e.target)) e.preventDefault(); });
  let appuiLong = null, ignorerClic = false;
  document.addEventListener("touchstart", (e) => {
    const cible = e.target;
    if (!cible.closest?.("[data-card]") || e.touches.length > 1) return;
    clearTimeout(appuiLong);
    appuiLong = setTimeout(() => { appuiLong = null; if (ficheDe(cible)) { ignorerClic = true; setTimeout(() => { ignorerClic = false; }, 800); navigator.vibrate?.(15); } }, 480);
  }, { passive: true });
  const annulerAppui = () => { clearTimeout(appuiLong); appuiLong = null; };
  document.addEventListener("touchmove", annulerAppui, { passive: true });
  document.addEventListener("touchend", annulerAppui);
  document.addEventListener("click", (e) => { if (ignorerClic) { ignorerClic = false; e.preventDefault(); e.stopPropagation(); } }, true);
  // Bulle des mots-clés (survol à la souris, appui sur téléphone).
  const bulle = document.createElement("div");
  bulle.className = "bc-bulle"; bulle.hidden = true; document.body.appendChild(bulle);
  let motActif = null;
  function montrerBulle(m) {
    motActif = m; bulle.textContent = m.dataset.info; bulle.hidden = false;
    const r = m.getBoundingClientRect(), b = bulle.getBoundingClientRect();
    const x = Math.max(8, Math.min(window.innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2));
    const y = r.top - b.height - 8 > 8 ? r.top - b.height - 8 : r.bottom + 8;
    bulle.style.left = `${x}px`; bulle.style.top = `${y}px`;
  }
  const cacherBulle = () => { motActif = null; bulle.hidden = true; };
  document.addEventListener("mouseover", (e) => { const m = e.target.closest?.(".bc-mot"); if (m) montrerBulle(m); else if (motActif) cacherBulle(); });
  document.addEventListener("focusin", (e) => { const m = e.target.closest?.(".bc-mot"); if (m) montrerBulle(m); });
  document.addEventListener("focusout", (e) => { if (e.target.closest?.(".bc-mot")) cacherBulle(); });
  document.addEventListener("scroll", cacherBulle, true);
  document.addEventListener("click", (e) => {   // un appui sur un mot jaune explique, il ne lance pas la capacité
    const m = e.target.closest(".bc-mot");
    if (m) { e.preventDefault(); e.stopPropagation(); if (motActif === m && !bulle.hidden) cacherBulle(); else montrerBulle(m); }
    else if (motActif) cacherBulle();
  }, true);
  // Clic sur une carte en combat (hors visée) ou à la fin : sa fiche avec son état du moment.
  document.addEventListener("click", (e) => {
    if (e.bcCible) return;
    const z = e.target.closest(".bc-carte-zone, .bc-fin-carte"); const p = jeu.partie;
    if (!z || !p) return;
    const u = z.closest(".bc-unite");
    if (u && visee && u.classList.contains("ciblable")) return;   // c'est un choix de cible
    const id = z.querySelector("[data-card]")?.dataset.card;
    const s = u ? p.plateau?.[Number(u.dataset.cote)]?.[Number(u.dataset.k)] : null;
    if (id) ouvrirFiche(id, s);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && visee) { visee = null; renduJeu(jeu.partie); } });
  async function lancer(opt) {
    if (envoi) return;
    envoi = true; $("#erreur-jeu").textContent = "";
    try { jeu.recevoir(await jeu.appel("capacite", opt)); }
    catch (err) { $("#erreur-jeu").textContent = err.message; renduJeu(jeu.partie); }
    envoi = false;
  }
  $("#fin-tour").addEventListener("click", async () => {
    if (envoi) return;
    envoi = true; visee = null; $("#erreur-jeu").textContent = "";
    try { jeu.recevoir(await jeu.appel("fin_tour")); } catch (err) { $("#erreur-jeu").textContent = err.message; }
    envoi = false;
  });
  $("#abandonner").addEventListener("click", async () => {
    if (!confirm("Abandonner la partie ?")) return;
    try { jeu.recevoir(await jeu.appel("abandonner")); } catch (err) { $("#erreur-jeu").textContent = err.message; }
  });

  // ------------------------------------------------------------ Journal et animations
  const nomCarte = (p, [cote, k]) => esc(p.plateau[cote]?.[k]?.nom || "?");
  function ligneJournal(p, e) {
    switch (e.type) {
      case "capacite": return `<b>${nomCarte(p, e.src)}</b> lance « ${esc(e.nom)} »`;
      case "degats": return e.bloque && !e.montant ? `🛡 Le bouclier de ${nomCarte(p, e.cible)} annule l'attaque` : `${nomCarte(p, e.cible)} perd <b>${e.montant}</b> PV${e.ko ? " · <b>K.O.</b>" : ""}`;
      case "soin": return `${nomCarte(p, e.cible)} récupère <b>${e.montant}</b> PV`;
      case "bouclier": return `🛡 ${nomCarte(p, e.cible)} reçoit un bouclier`;
      case "purge": return `✨ ${nomCarte(p, e.cible)} est purifié`;
      case "renvoi": return `↩️ ${nomCarte(p, e.src)} renvoie <b>${e.montant}</b> dégâts à ${nomCarte(p, e.cible)}${e.ko ? " · <b>K.O.</b>" : ""}`;
      case "pvmax": return `💪 ${nomCarte(p, e.cible)} gagne <b>+${e.montant}</b> PV max`;
      case "energie": return `⚡ ${esc(joueurPlace(p, e.cote).pseudo || "?")} gagne <b>${e.montant}</b> Bouff'Power (total ${e.total})`;
      case "poison_pose": return `${nomCarte(p, e.cible)} est empoisonné (${e.montant}/tour)`;
      case "poison": return `☠ ${nomCarte(p, e.cible)} perd ${e.montant} PV${e.ko ? " · <b>K.O.</b>" : ""}`;
      case "etourdir": return `💫 ${nomCarte(p, e.cible)} est étourdi`;
      case "renfort": return `🔥 ${nomCarte(p, e.cible)} : +${e.montant} % de dégâts`;
      case "handicap": return `⛓ <b>${nomCarte(p, e.cible)}</b> devient handicapé (21 PV max)`;
      case "usure": return `⚠️ ${nomCarte(p, e.cible)} s'use : −${e.montant} PV${e.ko ? " · <b>K.O.</b>" : ""}`;
      case "fin_tour": return `<span class="bc-sep">${e.auto ? "⏱ Temps écoulé · " : ""}fin du tour de ${esc(joueurPlace(p, e.cote).pseudo || "?")}</span>`;
      default: return "";
    }
  }
  function renduJournal(p) {
    jeu.poser("#bc-journal", (p.journal || []).slice(-14).reverse().map((e) => `<li>${ligneJournal(p, e)}</li>`).join(""));
  }
  function animer(p) {
    if (partieLog !== p.id + ":" + p.numero) { partieLog = p.id + ":" + p.numero; dernierLog = (p.journal || []).reduce((n, e) => Math.max(n, e.n), 0); return; }
    const nouveaux = (p.journal || []).filter((e) => e.n > dernierLog);
    if (!nouveaux.length) return;
    dernierLog = Math.max(...nouveaux.map((e) => e.n));
    nouveaux.forEach((e, i) => {
      if (!e.cible) return;
      const u = document.querySelector(`.bc-unite[data-cote="${e.cible[0]}"][data-k="${e.cible[1]}"]`);
      const zone = u?.querySelector("[data-effets]"); if (!zone) return;
      const txt = { degats: e.bloque && !e.montant ? "🛡 bloqué" : `−${e.montant}`, poison: `☠ −${e.montant}`, usure: `−${e.montant}`, soin: `+${e.montant}`, bouclier: "🛡", energie: `⚡ +${e.montant}`, pvmax: `💪 +${e.montant} max`, renvoi: `↩ −${e.montant}`, purge: "✨", etourdir: "💫", renfort: "🔥", poison_pose: "☠", handicap: "⛓ 21" }[e.type];
      if (!txt) return;
      setTimeout(() => {
        const s = document.createElement("span");
        s.className = "bc-flottant " + e.type; s.textContent = txt;
        zone.appendChild(s); setTimeout(() => s.remove(), 1400);
        if (["degats", "poison", "usure", "renvoi"].includes(e.type) && e.montant > 0) { u.classList.remove("touche"); void u.offsetWidth; u.classList.add("touche"); BG.son?.(180, 0.08, "square", 0.03); }
        if (e.type === "soin") BG.son?.(660, 0.1, "sine", 0.04);
      }, i * 160);
    });
  }

  // Contre l'ordinateur : pendant son tour, on lui demande de jouer un coup à peu près chaque seconde.
  let iaEnvoi = false, iaDernier = 0;
  function faireJouerIa(p) {
    if (iaEnvoi || p.statut !== "jeu" || moi().place == null || !joueurPlace(p, p.tour).ia || Date.now() - iaDernier < 1100) return;
    iaEnvoi = true; iaDernier = Date.now();
    jeu.appel("ia").then((s) => jeu.recevoir(s)).catch(() => {}).finally(() => { iaEnvoi = false; iaDernier = Date.now(); });
  }
  function tic(p, t) {
    faireJouerIa(p);
    if (!p.fin_phase) return;
    const reste = Math.max(0, new Date(p.fin_phase).getTime() - t);
    const txt = Math.ceil(reste / 1000) + " s";
    const s = p.statut === "choix" ? $("#choix-secondes") : $("#secondes");
    if (s) { s.textContent = txt; s.classList.toggle("urgent", reste < 10000); }
  }

  // ------------------------------------------------------------ Fin
  function renduFin(p) {
    const m = moi(), g = p.joueurs.find((j) => j.id === p.gagnant);
    $("#fin-titre").textContent = !g ? "Match nul !" : g.id === jeu.moi.id ? "Victoire ! 🏆" : `${g.pseudo} gagne !`;
    $("#fin-detail").textContent = p.raison === "abandon" ? "Par abandon." : p.raison === "absent" ? "L'adversaire n'a plus joué." : `En ${p.manche} manche${p.manche > 1 ? "s" : ""}.`;
    jeu.poser("#fin-decks", [0, 1].map((place) => {
      const j = joueurPlace(p, place);
      return `<div class="bc-fin-deck${j.id === p.gagnant ? " gagnant" : ""}"><b>${esc(j.pseudo || "?")}</b><div class="bc-fin-cartes">` +
        (p.plateau[place] || []).map((s) => { const c = PAR_ID[s.id]; return c ? `<div class="bc-fin-carte${s.pv <= 0 ? " ko" : ""}">${carteHTML(c)}</div>` : ""; }).join("") + `</div></div>`;
    }).join(""));
    if (m.place == null) $("#rejouer").style.display = "none";
  }

  // Aperçu hors ligne (tests et captures) : BG.bouffonClash.apercu({ id, pseudo }, partie)
  BG.bouffonClash = { ouvrirFiche, apercu(joueur, partie) { jeu.moi = joueur; jeu.recevoir(partie); } };
})();
