// Squelette commun des jeux « une fonction SQL par jeu » (Code Name, Loup-garou, Gartic Phone, Mèmes…).
// Il gère : créer / rejoindre / quitter / rejouer, le suivi en direct de la partie (temps réel + secours toutes les 4 s),
// l'horloge calée sur le serveur, le passage automatique à la phase suivante (action « temps ») et le salon de base.
//
// Utilisation : const jeu = BG.partieCommune({ rpc: "nom_de_code", table: "nc_parties", rendu: { salon, jeu, fin }, tic })
// Chaque fonction de rendu reçoit la partie ; jeu.moi, jeu.partie, jeu.appel(action, options)… sont disponibles.
(function () {
  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());
  const GRACE_MS = 1500;

  BG.partieCommune = function (cfg) {
    const jeu = {
      moi: null, partie: null, $, echapper, initiale,
      maintenant: () => Date.now() + decalage,
      pseudo: (id) => jeu.partie?.joueurs.find((j) => j.id === id)?.pseudo || "?",
      montrer, suivre, quitterVue,
      appel, recevoir,
      // Écrit un bloc HTML seulement s'il a changé (évite de relancer les animations et de perdre le focus).
      poser(sel, html) { const el = typeof sel === "string" ? $(sel) : sel; if (el && el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } return el; },
      puces: (joueurs, extra = () => "") => joueurs.map((j) => `<div class="puce-joueur" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
        (j.id === jeu.partie?.hote ? `<span class="hote">hôte</span>` : "") + extra(j) + `</div>`).join(""),
    };
    let canal = null, sondage = null, tempsReelOk = false, tempsEnvoye = null, prochainEssaiTemps = 0, essaisTemps = 0, cleEssais = "";
    const decalageClient = 1200 + Math.random() * 1000;   // les autres joueurs laissent l'hôte prévenir le serveur en premier
    let decalage = 0, meilleurAllerRetour = Infinity;

    async function appel(action, options = {}, code = jeu.partie?.code) {
      if (!jeu.moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
      const t0 = Date.now();
      const { data, error } = await BG.sb.rpc(cfg.rpc, { action, p_code: code ?? null, options });
      const t1 = Date.now();
      if (error) throw new Error(error.message || "Connexion au serveur impossible. Réessaie.");
      // maj_le = heure du serveur à la dernière modification : on cale notre horloge dessus, seulement si notre action vient de modifier la partie.
      // En revenant dans une partie (page rechargée), maj_le peut dater de plusieurs secondes : il ne sert alors que de minimum (auMoins).
      if (data?.maj_le && jeu.partie && data.version > jeu.partie.version && t1 - t0 < meilleurAllerRetour) {
        meilleurAllerRetour = t1 - t0; decalage = new Date(data.maj_le).getTime() - (t0 + t1) / 2;
      }
      auMoins(data);
      return data;
    }
    // L'heure du serveur ne peut pas être avant la dernière modification : si notre horloge est en retard sur elle, on la rattrape.
    function auMoins(p) {
      const mini = p?.maj_le ? new Date(p.maj_le).getTime() - Date.now() : -Infinity;
      if (mini > decalage) { if (mini > decalage + 1000) meilleurAllerRetour = Infinity; decalage = mini; }
    }

    function recevoir(nouvelle) {
      if (!nouvelle || !nouvelle.id) return;
      if (jeu.partie && nouvelle.id === jeu.partie.id && nouvelle.version < jeu.partie.version) return;
      // Partie reçue sans nos informations secrètes (la même pour tout le monde) : on demande la nôtre au serveur. En cas d'échec, la relecture suivante réessaie.
      if (cfg.partiel?.(nouvelle)) {
        if (jeu.partie?.id !== nouvelle.id || jeu.partie.version < nouvelle.version) cfg.completer(nouvelle).then((p) => { if (jeu.partie?.id === nouvelle.id && p && !cfg.partiel(p)) recevoir(p); }).catch(() => {});
        return;
      }
      auMoins(nouvelle);
      const avant = jeu.partie;
      jeu.partie = nouvelle;
      if (cfg.avantRendu) cfg.avantRendu(nouvelle, avant);
      rendu();
    }

    function suivre(p) {
      arreterSuivi();
      recevoir(p);
      const params = new URLSearchParams(location.search);
      params.set("code", p.code);
      history.replaceState(null, "", "?" + params.toString());
      canal = BG.direct((cfg.sujetPrive || "partie") + ":" + p.id, { ...(cfg.direct || {}), [cfg.table]: (e) => {
          if (e.eventType === "DELETE") return quitterVue();
          recevoir(e.new);
        } }, !!cfg.sujetPrive)
        .subscribe((etat) => {
          tempsReelOk = etat === "SUBSCRIBED";
          if (tempsReelOk && cfg.sujetPrive) relire();
        });
      // Secours si le temps réel décroche : relecture toutes les 4 s, ou toutes les 12 s quand le temps réel marche.
      let tic = 0;
      sondage = setInterval(async () => {
        if (!jeu.partie || document.hidden) return;
        if (tempsReelOk && ++tic % 3) return;
        await relire();
      }, 4000);
      async function relire() {
        if (jeu.partie?.id !== p.id) return;
        const { data, error } = await BG.sb.from(cfg.table).select("*").eq("id", p.id).maybeSingle();
        if (error || jeu.partie?.id !== p.id) return;
        if (data) recevoir(data); else quitterVue();
      }
    }

    function arreterSuivi() {
      if (canal) BG.sb.removeChannel(canal);
      if (sondage) clearInterval(sondage);
      canal = sondage = null;
    }

    function quitterVue() {
      arreterSuivi();
      jeu.partie = null;
      history.replaceState(null, "", location.pathname);
      montrer("accueil");
    }

    function montrer(nom) {
      document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
      document.body.dataset.vue = nom;
    }

    function rendu() {
      const p = jeu.partie;
      if (!p) return montrer("accueil");
      if (!p.joueurs.some((j) => j.id === jeu.moi.id)) return quitterVue();
      if (p.statut === "salon") { montrer("salon"); renduSalonBase(); return cfg.rendu.salon?.(p); }
      if (p.statut === "finie") { montrer("fin"); $("#rejouer") && ($("#rejouer").style.display = p.hote === jeu.moi.id ? "" : "none"); return cfg.rendu.fin(p); }
      montrer("jeu");
      const vue = $("#vue-jeu");
      if (vue) vue.dataset.statut = p.statut;
      cfg.rendu.jeu(p);
    }
    jeu.rendu = rendu;

    function renduSalonBase() {
      const p = jeu.partie, hote = p.hote === jeu.moi.id;
      $("#salon-code").textContent = p.code;
      if (!cfg.salonJoueursPerso) jeu.poser("#salon-joueurs", jeu.puces(p.joueurs));
      BG.amis?.blocInviter($("#inviter-amis"), p.code);
      const n = p.joueurs.length, min = cfg.minJoueurs || 2;
      $("#salon-info").textContent = n < min ? `${min} joueurs minimum` : !hote ? "En attente de l'hôte…" : `${n} joueurs`;
      $("#lancer").style.display = hote ? "" : "none";
      $("#lancer").disabled = n < min;
    }

    // Chrono : petit tic pour l'affichage, et fin de phase → on demande la suite au serveur (une fois par phase).
    setInterval(() => {
      const p = jeu.partie;
      if (!p || p.statut === "salon" || p.statut === "finie") return;
      const t = jeu.maintenant();
      cfg.tic?.(p, t);
      if (!p.fin_phase) return;
      const fin = new Date(p.fin_phase).getTime();
      const cle = `${p.id}:${p.statut}:${p.version}`;
      if (cle !== cleEssais) { cleEssais = cle; essaisTemps = 0; }
      const attente = p.hote === BG.joueur?.id ? 0 : decalageClient;
      if (t > fin + (cfg.graceMs ?? GRACE_MS) + attente && tempsEnvoye !== cle && Date.now() >= prochainEssaiTemps) {
        tempsEnvoye = cle;
        prochainEssaiTemps = Infinity;
        // Si le serveur rame, on relance de moins en moins souvent (1 s, 2 s, 4 s, 8 s) au lieu de l'inonder.
        const plusTard = () => { essaisTemps++; prochainEssaiTemps = Date.now() + Math.min(8000, 1000 * 2 ** (essaisTemps - 1)) + Math.random() * 400; };
        appel("temps").then((suivante) => {
          if (tempsEnvoye === cle && !(suivante?.version > p.version)) tempsEnvoye = null;
          recevoir(suivante);
        }).catch(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }).finally(plusTard);
      }
    }, 200);

    // Chrono standard : barre #barre + #secondes, à appeler depuis tic().
    jeu.chrono = (p, t, total) => {
      if (!p.fin_phase) { $("#secondes") && ($("#secondes").textContent = ""); return; }
      const reste = Math.max(0, new Date(p.fin_phase).getTime() - t);
      if ($("#barre")) { $("#barre").style.width = Math.min(100, (reste / (total || 60000)) * 100) + "%"; $("#barre").classList.toggle("urgent", reste < 10000); }
      if ($("#secondes")) $("#secondes").textContent = Math.ceil(reste / 1000) + " s";
      return reste;
    };

    // ------------------------------------------------------------ Boutons communs

    function bouton(sel, zoneErreur, action, texteAttente) {
      const b = $(sel);
      if (!b) return;
      b.addEventListener("click", async (e) => {
        e.preventDefault();
        const texte = b.textContent;
        b.disabled = true; $(zoneErreur).textContent = "";
        if (texteAttente) b.textContent = texteAttente;
        try { await action(); } catch (err) { $(zoneErreur).textContent = err.message; }
        finally { b.disabled = false; b.textContent = texte; if (jeu.partie?.statut === "salon") rendu(); }
      });
    }
    jeu.bouton = bouton;
    bouton("#creer", "#erreur-accueil", async () => suivre(await appel("creer", {}, null)));
    bouton("#lancer", "#erreur-salon", async () => recevoir(await appel("lancer", cfg.optionsLancer)));
    bouton("#quitter", "#erreur-salon", async () => { await appel("quitter"); quitterVue(); });
    bouton("#rejouer", "#erreur-fin", async () => recevoir(await appel("rejouer", cfg.optionsLancer)));

    $("#form-rejoindre")?.addEventListener("submit", async (e) => {
      e.preventDefault(); $("#erreur-accueil").textContent = "";
      try { suivre(await appel("rejoindre", {}, $("#champ-code").value)); }
      catch (err) { $("#erreur-accueil").textContent = err.message; }
    });
    $("#champ-code")?.addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });
    $("#copier-lien")?.addEventListener("click", async (e) => {
      const lien = location.origin + location.pathname + "?code=" + jeu.partie.code;
      try { await navigator.clipboard.writeText(lien); e.target.textContent = "Lien copié !"; } catch { e.target.textContent = lien; }
      setTimeout(() => { e.target.textContent = "Copier le lien d'invitation"; }, 2500);
    });

    // ------------------------------------------------------------ Démarrage

    async function demarrer(joueur) {
      if (!joueur || jeu.moi) return;
      jeu.moi = joueur;
      cfg.demarrage?.(joueur);
      const code = new URLSearchParams(location.search).get("code");
      if (!code) return montrer("accueil");
      try { suivre(await appel("rejoindre", {}, code)); }
      catch (err) { montrer("accueil"); $("#erreur-accueil").textContent = err.message; }
    }
    montrer("accueil");
    document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
    BG.pret.then(() => demarrer(BG.joueur));
    return jeu;
  };

  // Petits sons (WebAudio) : le navigateur ne les autorise qu'après un premier clic.
  let audio = null;
  BG.son = function (freq, duree = 0.12, type = "triangle", volume = 0.08) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime;
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(volume, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + duree);
      o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + duree + 0.02);
    } catch { /* pas de son */ }
  };
  document.addEventListener("pointerdown", () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {} }, { once: true });
})();
