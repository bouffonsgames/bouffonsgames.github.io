// Code Name : affichage et actions. Règles, grille secrète et victoire : fonction SQL public.nom_de_code().
(function () {
  const NOMS = { rouge: "Rouges", bleu: "Bleus" };
  let cle = null, cleDe = null, nombreChoisi = 1;

  const jeu = BG.partieCommune({
    rpc: "nom_de_code", table: "nc_parties", minJoueurs: 4, salonJoueursPerso: true,
    rendu: { salon: renduSalon, jeu: renduJeu, fin: renduFin },
    tic(p, t) {
      const total = (p.reglages?.secondes || 0) * 1000;
      $("#bloc-minuteur").style.display = p.fin_phase ? "" : "none";
      if (p.fin_phase) jeu.chrono(p, t, total); else $("#secondes").textContent = "";
    },
  });
  const { $, echapper, initiale } = jeu;
  const monJoueur = () => jeu.partie?.joueurs.find((j) => j.id === jeu.moi.id) || {};

  // ------------------------------------------------------------ Salon : les deux équipes
  function renduSalon(p) {
    const hote = p.hote === jeu.moi.id;
    $("#salon-joueurs").style.display = "none";
    for (const eq of ["rouge", "bleu"]) {
      const membres = p.joueurs.filter((j) => j.equipe === eq);
      jeu.poser("#membres-" + eq, membres.length ? membres.map((j) =>
        `<div class="membre${j.id === jeu.moi.id ? " moi" : ""}" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span><span>${echapper(j.pseudo)}</span>` +
        (j.maitre ? `<span class="role-maitre" title="Maître-espion">🕵️</span>` : "") + `</div>`).join("") : `<div class="vide">Personne</div>`);
    }
    const m = monJoueur();
    document.querySelectorAll(".actions-equipe button").forEach((b) => {
      const pareil = b.dataset.equipe === m.equipe && String(!!m.maitre) === b.dataset.maitre;
      b.classList.toggle("plein", pareil); b.classList.toggle("leger", !pareil);
    });
    $("#melanger").style.display = hote ? "" : "none";
    jeu.poser("#reglage-secondes", [0, 60, 90, 120].map((v) =>
      `<button type="button" class="pastille${(p.reglages?.secondes || 0) === v ? " actif" : ""}" data-v="${v}" ${hote ? "" : "disabled"}>${v ? v + " s" : "Sans"}</button>`).join(""));
  }
  document.querySelector(".equipes-salon").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-equipe]"); if (!b) return;
    try { jeu.recevoir(await jeu.appel("equipe", { equipe: b.dataset.equipe, maitre: b.dataset.maitre === "true" })); }
    catch (err) { $("#erreur-salon").textContent = err.message; }
  });
  jeu.bouton("#melanger", "#erreur-salon", async () => jeu.recevoir(await jeu.appel("melanger")));
  $("#reglage-secondes").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-v]"); if (!b || b.disabled) return;
    try { jeu.recevoir(await jeu.appel("configurer", { secondes: Number(b.dataset.v) })); } catch (err) { $("#erreur-salon").textContent = err.message; }
  });

  // ------------------------------------------------------------ Grille secrète (maîtres-espions, et tout le monde à la fin)
  async function chargerCle(p) {
    const k = `${p.id}:${p.numero}:${p.statut === "finie"}`;
    if (cleDe === k) return;
    cleDe = k; cle = null;
    const { data } = await BG.sb.rpc("nom_de_code_cle", { p_id: p.id });
    if (cleDe === k) { cle = data || null; jeu.rendu(); }
  }

  // ------------------------------------------------------------ Partie
  function carte(p, i, cliquable) {
    const rev = p.revelees?.[i];
    const secret = !rev && cle ? cle[i] : null;
    const qui = (p.pointes?.[i] || []).map((id) => `<span class="pointe" title="${echapper(jeu.pseudo(id))}">${initiale(jeu.pseudo(id))}</span>`).join("");
    return `<button type="button" class="carte-mot${p.mots[i].length > 9 ? " long" : p.mots[i].length > 7 ? " moyen" : ""}${rev ? " revelee " + rev : ""}${secret ? " cle-" + secret : ""}${(p.pointes?.[i] || []).length ? " pointee" : ""}"` +
      ` data-i="${i}" ${cliquable && !rev ? "" : "disabled"}><span class="mot">${echapper(p.mots[i])}</span>` +
      (rev === "assassin" || secret === "assassin" ? `<span class="crane">☠️</span>` : "") +
      (qui ? `<span class="pointes">${qui}</span>` : "") + `</button>`;
  }

  function renduJeu(p) {
    const m = monJoueur();
    if (m.maitre) chargerCle(p); else { cle = null; cleDe = null; }
    const monTour = m.equipe === p.tour;
    const agentActif = monTour && !m.maitre && p.phase === "devine";
    const maitreActif = monTour && m.maitre && p.phase === "indice";
    const vue = $("#vue-jeu");
    vue.dataset.tour = p.tour; vue.dataset.maitre = m.maitre ? "oui" : "non";

    // Bandeau : à qui de jouer, et l'indice en cours.
    const eqNom = NOMS[p.tour];
    jeu.poser("#bandeau-tour", `<div class="tour-equipe ${p.tour}">${p.tour === m.equipe ? "Ton équipe" : eqNom}</div>` + (p.phase === "indice"
      ? `<div class="tour-texte">${maitreActif ? "À toi de donner un indice" : "Le maître-espion réfléchit…"}</div>`
      : `<div class="tour-texte indice"><b>${echapper(p.indice?.mot || "")}</b><span class="nb">${p.indice?.nombre === 0 ? "∞" : p.indice?.nombre}</span>` +
        `<small>${p.essais >= 25 ? "" : `encore ${p.essais} carte${p.essais > 1 ? "s" : ""} max`}</small></div>`));

    jeu.poser("#plateau", p.mots.map((_, i) => carte(p, i, agentActif)).join(""));
    $("#plateau").classList.toggle("actif", agentActif);

    $("#zone-indice").style.display = maitreActif ? "" : "none";
    if (maitreActif) {
      jeu.poser("#nombres", [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) =>
        `<button type="button" class="pastille${nombreChoisi === n ? " actif" : ""}" data-n="${n}">${n === 0 ? "∞" : n}</button>`).join(""));
    }
    $("#passer").style.display = agentActif ? "" : "none";
    $("#phase").textContent = p.phase === "indice" ? "Indice" : "Devinez !";

    for (const eq of ["rouge", "bleu"]) {
      const restants = cle ? cle.filter((c, i) => c === eq && !p.revelees[i]).length
        : (eq === p.premiere ? 9 : 8) - p.revelees.filter((c) => c === eq).length;
      $("#reste-" + eq).textContent = restants;
      jeu.poser("#liste-" + eq, p.joueurs.filter((j) => j.equipe === eq).map((j) =>
        `<div class="ligne-score${j.id === jeu.moi.id ? " moi" : ""}" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>` +
        `<span class="nom">${echapper(j.pseudo)}${j.id === jeu.moi.id ? " <small>toi</small>" : ""}</span>${j.maitre ? `<span class="etat">🕵️ maître</span>` : ""}</div>`).join(""));
    }
    jeu.poser("#historique", (p.historique || []).length ? [...p.historique].reverse().map((h) =>
      `<div class="h-ligne ${h.equipe}"><b>${echapper(h.mot)}</b><span class="nb">${h.nombre === 0 ? "∞" : h.nombre}</span>` +
      `<span class="h-cartes">${h.cartes.map((c) => `<i class="${c.c}">${echapper(p.mots[c.i])}</i>`).join("")}</span></div>`).join("") : `<div class="vide">Aucun indice</div>`);
    $("#evenement").textContent = p.dernier_evenement || "";
  }

  $("#plateau").addEventListener("click", async (e) => {
    const b = e.target.closest(".carte-mot"); if (!b || b.disabled) return;
    BG.son(520, 0.06);
    try { jeu.recevoir(await jeu.appel("pointer", { case: Number(b.dataset.i) })); } catch (err) { $("#erreur-jeu").textContent = err.message; }
  });
  $("#nombres").addEventListener("click", (e) => {
    const b = e.target.closest("[data-n]"); if (!b) return;
    nombreChoisi = Number(b.dataset.n);
    document.querySelectorAll("#nombres .pastille").forEach((x) => x.classList.toggle("actif", x === b));
  });
  $("#zone-indice").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#erreur-jeu").textContent = "";
    const mot = $("#champ-indice").value.trim();
    if (!mot) return;
    $("#donner-indice").disabled = true;
    try { jeu.recevoir(await jeu.appel("indice", { mot, nombre: nombreChoisi })); $("#champ-indice").value = ""; nombreChoisi = 1; }
    catch (err) { $("#erreur-jeu").textContent = err.message; }
    finally { $("#donner-indice").disabled = false; }
  });
  jeu.bouton("#passer", "#erreur-jeu", async () => jeu.recevoir(await jeu.appel("passer")));

  // ------------------------------------------------------------ Fin
  function renduFin(p) {
    chargerCle(p);
    const m = monJoueur();
    $("#fin-titre").textContent = `Les ${NOMS[p.gagnant] || "?"} gagnent !`;
    $("#fin-titre").className = "titre-" + p.gagnant;
    $("#fin-detail").textContent = p.raison === "assassin" ? "L'autre équipe a trouvé l'assassin ☠️" : "Tous leurs mots sont trouvés.";
    jeu.poser("#fin-plateau", p.mots.map((_, i) => carte(p, i, false)).join(""));
    BG.classementFin($("#fin-classement"), p.joueurs.map((j) => ({
      id: j.id, nom: j.pseudo, rang: j.gagne ? 1 : 2, statut: j.gagne ? "Gagné" : "Perdu",
      detail: (j.equipe === "rouge" ? "Rouge" : "Bleu") + (j.maitre ? " · maître" : ""), moi: j.id === m.id,
    })), { sansScore: true });
  }
})();
