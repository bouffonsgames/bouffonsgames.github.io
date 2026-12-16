// Chaud Bouillant : affichage et saisie. Le mot secret, les températures, les manches et les points sont gérés
// par la fonction SQL public.chaud_bouillant. Les mots proposés se lisent dans cb_essais : la base ne renvoie à chacun
// que ceux de sa propre équipe. Des adversaires, on ne voit que leur meilleure température et leur nombre d'essais.
//
// Organisation :
//   - Thermique : échelle unique température -> position sur la jauge, couleur, niveau (Glacial, Tiède, Chaud, Brûlant)
//   - Serveur et temps réel (inchangés)
//   - Écrans : entrée, salon, partie (lecture + jauge, saisie, historique, score, course), révélation, résultats
// Les listes (historique, course) sont mises à jour élément par élément pour que les animations restent fluides.
(function () {
  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());
  const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EN_JEU = ["jeu", "fin_manche"];
  const MAX_SOLO = 8, MAX_EQUIPES = 5;
  const COULEURS_EQUIPES = ["#3B6CFF", "#FF8B1F", "#1FA971", "#9B5DE5", "#E0263A"];
  const ICONES = {
    couronne: '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M1.5 13.5h17l1-9-5 3.8L10 1 5.5 8.3l-5-3.8z"/></svg>',
    flamme: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8.6 1c.4 2.2-.6 3.4-1.7 4.6C5.7 6.9 4.5 8.2 4.5 10.3A3.6 3.6 0 0 0 8 14a3.6 3.6 0 0 0 3.5-3.7c0-1.4-.6-2.4-1.2-3.1.1 1.1-.3 1.9-1 2.3.3-2.9-.3-6.2-.7-8.5z"/></svg>',
    plus: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg>',
    melanger: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h3.5c3 0 4 8 7 8H17M3 14h3.5c1.3 0 2.2-1.4 3-3M17 6h-3.5c-1.3 0-2.2 1.4-3 3M15 4l2 2-2 2M15 12l2 2-2 2"/></svg>',
    thermo: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.5 3.5a1.5 1.5 0 0 1 3 0v7.3a3.5 3.5 0 1 1-3 0z"/><path d="M10 9v4"/></svg>',
    couronneVainqueur: '<svg class="cb-couronne" viewBox="0 0 24 18" aria-hidden="true"><defs><linearGradient id="cb-or" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1B8"/><stop offset=".55" stop-color="#F5C542"/><stop offset="1" stop-color="#C98A12"/></linearGradient></defs><path d="M2 16h20l1-11-6 4.5L12 1 7 9.5 1 5z" fill="url(#cb-or)" stroke="#9A6A08" stroke-width=".6" stroke-linejoin="round"/><circle cx="12" cy="11.5" r="1.6" fill="#E0263A"/></svg>',
  };

  // ------------------------------------------------------------ Thermique
  // Une seule échelle pour tout le jeu. La jauge est découpée en 4 zones égales :
  // Glacial (moins de 10 °C), Tiède (10 à 25), Chaud (25 à 40), Brûlant (40 et plus). 100 °C = le mot secret.
  const PALIERS = [[-10, 0], [10, 25], [25, 50], [40, 75], [70, 100]];
  function position(t) {
    if (t == null) return 0;
    if (t >= 100) return 100;
    const v = Math.max(-10, Math.min(70, t));
    for (let i = 1; i < PALIERS.length; i++) {
      const [t1, p1] = PALIERS[i];
      if (v <= t1) { const [t0, p0] = PALIERS[i - 1]; return p0 + (v - t0) / (t1 - t0) * (p1 - p0); }
    }
    return 100;
  }
  // Couleur d'un niveau : une teinte nette par niveau (variables CSS, ajustées pour le thème clair et sombre).
  const couleur = (t) => t == null ? "var(--cb-n-vide)" : `var(--cb-n-${niveau(t).cle})`;
  function niveau(t) {
    if (t == null) return { cle: "", nom: "" };
    if (t >= 100) return { cle: "trouve", nom: "Trouvé" };
    if (t >= 40) return { cle: "brulant", nom: "Brûlant" };
    if (t >= 25) return { cle: "chaud", nom: "Chaud" };
    if (t >= 10) return { cle: "tiede", nom: "Tiède" };
    return { cle: "glacial", nom: "Glacial" };
  }
  const degres = (t) => t == null ? "—" : t >= 100 ? "100" : Number(t).toFixed(1).replace(".", ",").replace("-", "−");
  const pourMille = (rang) => rang == null ? null : rang === 0 ? 1000 : 1001 - rang;

  // Compteur animé (température qui monte ou descend)
  function compter(el, de, vers, duree = 650) {
    if (el._raf) cancelAnimationFrame(el._raf);
    if (reduit() || de == null || vers == null || de === vers) { el.textContent = degres(vers); return; }
    const t0 = performance.now();
    const pas = (t) => {
      const k = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - k, 3);
      el.textContent = degres(k < 1 ? de + (vers - de) * e : vers);
      if (k < 1) el._raf = requestAnimationFrame(pas);
    };
    el._raf = requestAnimationFrame(pas);
  }
  // Rejoue une animation CSS sur un élément
  function rejouer(el, classe) { if (!el) return; el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); }
  // Glissement des éléments d'une liste quand l'ordre change (FLIP)
  function memoriser(conteneur) { const m = new Map(); for (const el of conteneur.children) if (el.dataset.cle) m.set(el.dataset.cle, el.getBoundingClientRect().top); return m; }
  function glisser(conteneur, avant) {
    if (reduit()) return;
    for (const el of conteneur.children) {
      const a = avant.get(el.dataset.cle); if (a == null) continue;
      const d = a - el.getBoundingClientRect().top;
      if (Math.abs(d) > 1) el.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }

  // ------------------------------------------------------------ Joueurs et équipes
  const COULEURS_AV = ["#FF6A2B", "#E5484D", "#8E4EC6", "#2E6BFF", "#12A594", "#D9822B"];
  const couleurJoueur = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.codePointAt(0)) >>> 0; return COULEURS_AV[h % COULEURS_AV.length]; };
  const pseudo = (id) => partie?.joueurs.find((j) => j.id === id)?.pseudo || "?";
  const avatar = (id) => `<span class="cb-av" data-joueur="${id}" style="--a:${couleurJoueur(id)}"><span class="avatar">${initiale(pseudo(id))}</span></span>`;
  const pile = (ids) => `<span class="cb-pile">${ids.map(avatar).join("")}</span>`;
  const monEquipe = () => (partie?.equipes || []).findIndex((e) => e.joueurs.includes(moi.id));
  const nomEquipe = (i) => (partie?.equipes[i]?.joueurs || []).map(pseudo).join(" & ");

  // ------------------------------------------------------------ Serveur
  let moi = null, partie = null, canal = null, sondage = null, tempsEnvoye = null;
  let tempsReelOk = false, ticSondage = 0, essaisTemps = 0;
  const DECALAGE_CLIENT = 1200 + Math.random() * 1000;   // l'hôte prévient le serveur en premier
  let essais = [], essaisCle = null, dernier = null, envoiEnCours = false;
  let decalage = 0, meilleur = Infinity;
  const maintenant = () => Date.now() + decalage;

  async function appel(action, options = {}, code = partie?.code) {
    if (!moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
    const t0 = Date.now();
    const { data, error } = await BG.sb.rpc("chaud_bouillant", { action, p_code: code ?? null, options });
    const t1 = Date.now();
    if (error) throw new Error(error.message || "Connexion au serveur impossible. Réessaie.");
    const p = data?.partie || data;
    if (p?.maj_le && t1 - t0 < meilleur && (!partie || p.version > partie.version)) {
      meilleur = t1 - t0; decalage = new Date(p.maj_le).getTime() - (t0 + t1) / 2;
    }
    return data;
  }

  function recevoir(nouvelle) {
    if (!nouvelle || !nouvelle.id) return;
    if (partie && nouvelle.id === partie.id && nouvelle.version < partie.version) return;
    const avant = partie;
    partie = nouvelle;
    if (!avant || avant.manche !== partie.manche || avant.numero !== partie.numero) { essais = []; essaisCle = null; dernier = null; recordPrecedent = null; }
    rendu(avant);
    suivreEquipe();
    chargerEssais();
  }

  function suivre(p) {
    arreterSuivi();
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.direct("partie:" + p.id, { cb_parties: (e) => {
        if (e.eventType === "DELETE") return quitterVue();
        recevoir(e.new);
      } })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;
      if (tempsReelOk && ++ticSondage % 3) return;   // le direct marche : relecture de secours toutes les 12 s
      const { data } = await BG.sb.from("cb_parties").select("*").eq("id", partie.id).maybeSingle();
      if (data) recevoir(data); else quitterVue();
      if (!equipeOk) chargerEssais(true);
    }, 4000);
  }
  function arreterSuivi() {
    arreterEquipe();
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

  // ------------------------------------------------------------ Mon équipe : ses mots et son chat (sujet privé)
  let canalEquipe = null, equipeSuivie = null, equipeOk = false;
  const chatIds = new Set();
  function suivreEquipe() {
    const p = partie, eq = monEquipe();
    const cle = p && EN_JEU.includes(p.statut) && eq >= 0 ? `${p.id}:${p.numero}:${eq}` : null;
    if (cle === equipeSuivie) return;
    arreterEquipe();
    equipeSuivie = cle;
    if (!cle) return;
    canalEquipe = BG.direct(`cb-equipe:${p.id}:${eq}`, {
      cb_essais: (e) => ajouterEssais([e.new]),
      cb_chat: (e) => chatAjouter([e.new], true),
    }, true).subscribe((etat) => { equipeOk = etat === "SUBSCRIBED"; });
    chatCharger();
  }
  function arreterEquipe() {
    if (canalEquipe) BG.sb.removeChannel(canalEquipe);
    canalEquipe = null; equipeSuivie = null; equipeOk = false;
    chatIds.clear();
    const l = $("#chat-liste"); if (l) l.innerHTML = "";
  }
  // Secours : si le direct privé ne répond pas, on relit les mots et le chat toutes les 4 s.
  setInterval(() => { if (equipeSuivie && !equipeOk && !document.hidden) { chargerEssais(true); chatCharger(); } }, 4000);

  async function chargerEssais(forcer = false) {
    const p = partie, eq = monEquipe();
    if (!p || eq < 0 || !EN_JEU.includes(p.statut)) return;
    const cle = `${p.id}:${p.numero}:${p.manche}:${p.equipes[eq]?.essais}`;
    if (!forcer && essaisCle === cle) return;
    essaisCle = cle;
    const { data } = await BG.sb.from("cb_essais").select("*").eq("partie_id", p.id).eq("numero", p.numero).eq("manche", p.manche).eq("equipe", eq).order("id");
    if (!data || partie?.id !== p.id || partie.manche !== p.manche) return;
    ajouterEssais(data, essais.length > 0);
  }
  // Nouveaux mots de l'équipe (les miens, ceux du coéquipier, ou un rechargement)
  function ajouterEssais(liste, animer = true) {
    const p = partie;
    let neuf = null;
    for (const e of liste) {
      if (!p || e.partie_id !== p.id || e.numero !== p.numero || e.manche !== p.manche) continue;
      if (essais.some((x) => x.id === e.id)) continue;
      essais.push(e);
      if (!neuf || e.id > neuf.id) neuf = e;
    }
    if (!neuf) return;
    essais.sort((a, b) => a.id - b.id);
    if (!dernier || neuf.id > dernier.id) {
      dernier = neuf;
      if (animer && neuf.joueur !== moi.id) BG.son?.(neuf.rang != null ? 660 : 440, 0.06, "sine", 0.03);
    }
    renduJeu({ animer });
  }

  // ------------------------------------------------------------ Navigation
  function montrer(nom) {
    document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
    if (nom === "accueil") lancerHero();
  }
  function rendu(avant) {
    if (!partie) return montrer("accueil");
    if (!partie.joueurs.some((j) => j.id === moi.id)) return quitterVue();
    renduChat();
    if (partie.statut === "salon") return renduSalon(avant);
    if (partie.statut === "finie") return renduFin();
    renduJeu({ animer: true });
  }

  // =====================================================================================
  // 1. Entrée
  // =====================================================================================
  let heroJoue = false;
  function lancerHero() {
    if (heroJoue) return;
    heroJoue = true;
    // Les températures montent pendant que les mots apparaissent (du plus froid au plus chaud).
    document.querySelectorAll(".cb-hero-mots li span[data-t]").forEach((s) => {
      const li = s.closest("li"), i = Number(li.style.getPropertyValue("--i")) || 0;
      const cible = Number(s.dataset.t);
      if (reduit()) { s.textContent = cible; return; }
      s.textContent = "0";
      setTimeout(() => {
        const t0 = performance.now();
        const pas = (t) => { const k = Math.min(1, (t - t0) / 700); s.textContent = Math.round(cible * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(pas); };
        requestAnimationFrame(pas);
      }, 350 + (3 - i) * 500);
    });
  }

  function majCases() {
    const v = $("#champ-code").value;
    document.querySelectorAll(".cb-cases i").forEach((c, k) => {
      const l = v[k] || "";
      if (c.textContent !== l) { c.textContent = l; c.classList.toggle("rempli", !!l); if (l) rejouer(c, "rempli"); }
      c.classList.toggle("actif", k === Math.min(v.length, 3));
    });
    $("#code-saisie").classList.toggle("complet", v.length === 4);
    $("#bouton-rejoindre").classList.toggle("pret", v.length === 4);
  }
  $("#champ-code").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); majCases(); });
  $("#champ-code").addEventListener("focus", majCases);
  $("#form-rejoindre").addEventListener("submit", async (e) => {
    e.preventDefault(); $("#erreur-accueil").textContent = "";
    const code = $("#champ-code").value;
    if (code.length !== 4) { rejouer($("#code-saisie"), "secoue"); $("#champ-code").focus(); return; }
    const b = $("#bouton-rejoindre"); b.disabled = true;
    try { suivre(await appel("rejoindre", {}, code)); }
    catch (err) { $("#erreur-accueil").textContent = err.message; rejouer($("#code-saisie"), "secoue"); }
    finally { b.disabled = false; }
  });

  // =====================================================================================
  // 2. Salon
  // =====================================================================================
  let presentsVus = new Set(), modeVu = null;
  function segment(el, valeur, actif) {
    const boutons = [...el.querySelectorAll("button")];
    const i = Math.max(0, boutons.findIndex((b) => (b.dataset.mode || b.dataset.objectif) === String(valeur)));
    el.style.setProperty("--i", i);
    boutons.forEach((b, k) => { b.setAttribute("aria-checked", String(k === i)); b.disabled = !actif; });
  }
  function ligneJoueur(j, nouveaux) {
    const tags = (j.id === partie.hote ? `<span class="cb-tag cb-tag-hote">${ICONES.couronne}Hôte</span>` : "") + (j.id === moi.id ? `<span class="cb-tag cb-tag-moi">Toi</span>` : "");
    return `<div class="cb-joueur${nouveaux.has(j.id) ? " arrive" : ""}" data-joueur="${j.id}">${avatar(j.id)}<span class="nom-joueur">${echapper(j.pseudo)}</span>${tags}</div>`;
  }
  const placeLibre = (texte, bouton = "") => `<div class="cb-place"><span class="cb-av-vide">${ICONES.plus}</span><span>${texte}</span>${bouton}</div>`;

  function renduSalon(avant) {
    montrer("salon");
    fermerRevelation();
    const hote = partie.hote === moi.id;
    const r = partie.reglages || {};
    const duo = r.mode === "duo";
    const n = partie.joueurs.length;

    if ($("#salon-code").dataset.code !== partie.code) {
      $("#salon-code").innerHTML = [...partie.code].map((l) => `<span>${l}</span>`).join("");
      $("#salon-code").dataset.code = partie.code;
    }
    segment($("#choix-mode"), duo ? "duo" : "solo", hote);
    segment($("#reglage-objectif"), r.objectif ?? 2, hote);

    // Arrivées : seulement les joueurs qui n'étaient pas là au dernier affichage
    const nouveaux = new Set(avant?.statut === "salon" ? partie.joueurs.map((j) => j.id).filter((id) => !presentsVus.has(id)) : []);
    presentsVus = new Set(partie.joueurs.map((j) => j.id));
    const changeMode = modeVu !== null && modeVu !== r.mode;
    modeVu = r.mode;

    $("#titre-joueurs").textContent = duo ? "Équipes" : "Joueurs";
    $("#compte-joueurs").textContent = duo ? `${n} / ${MAX_EQUIPES * 2}` : `${n} / ${MAX_SOLO}`;
    if (duo) {
      $("#salon-joueurs").innerHTML = "";
      const maEquipe = partie.joueurs.find((j) => j.id === moi.id)?.equipe ?? 0;
      const occupees = partie.joueurs.map((j) => j.equipe ?? 0);
      const nb = Math.min(MAX_EQUIPES, Math.max(2, Math.max(...occupees) + 1, Math.ceil((n + 1) / 2)));
      $("#equipes-salon").innerHTML = Array.from({ length: nb }, (_, i) => {
        const membres = partie.joueurs.filter((j) => (j.equipe ?? 0) === i);
        const peutRejoindre = i !== maEquipe && membres.length < 2;
        const places = membres.map((j) => ligneJoueur(j, nouveaux)).join("") +
          Array.from({ length: 2 - membres.length }, (_, k) => placeLibre("Libre", k === 0 && peutRejoindre ? `<button type="button" class="cb-rejoindre-equipe" data-equipe="${i}">Rejoindre</button>` : "")).join("");
        return `<div class="cb-equipe${i === maEquipe ? " mienne" : ""}" style="--e:${COULEURS_EQUIPES[i]}"><div class="cb-equipe-tete"><span>Équipe ${i + 1}</span><small>${membres.length}/2</small></div>${places}</div>`;
      }).join("") + (hote ? `<div class="cb-equipes-actions"><button type="button" class="cb-melanger" id="melanger">${ICONES.melanger}Mélanger les équipes</button></div>` : "");
    } else {
      $("#equipes-salon").innerHTML = "";
      $("#salon-joueurs").innerHTML = partie.joueurs.map((j) => ligneJoueur(j, nouveaux)).join("") +
        (n < MAX_SOLO ? placeLibre(n === 1 ? "Invite des amis ou partage le code pour jouer à plusieurs" : "Place libre : partage le code") : "");
    }
    if (changeMode) rejouer($(duo ? "#equipes-salon" : "#salon-joueurs"), "cb-change-mode");
    BG.amis?.blocInviter($("#inviter-amis"), partie.code);

    // Prêt ?
    const tailles = {};
    partie.joueurs.forEach((j) => { tailles[j.equipe ?? 0] = (tailles[j.equipe ?? 0] || 0) + 1; });
    const equipesOk = n >= 4 && Object.values(tailles).every((t) => t === 2);
    const info = $("#salon-info");
    const pret = duo ? equipesOk : n > 1;
    info.textContent = duo
      ? (equipesOk ? `${n / 2} équipes de 2 : prêt à lancer` : n < 4 ? `Il faut au moins 4 joueurs (${n} pour l'instant)` : "Chaque équipe doit avoir exactement 2 joueurs")
      : n === 1 ? "Seul : mode entraînement" : `${n} joueurs : prêt à lancer`;
    info.classList.toggle("ok", pret);
    if (!hote && (pret || !duo)) info.textContent = "";
    $(".cb-salon-pied").classList.toggle("invite", !hote);
  }

  async function configurer(changements) {
    $("#erreur-salon").textContent = "";
    try { recevoir(await appel("configurer", { ...partie.reglages, ...changements })); }
    catch (err) { $("#erreur-salon").textContent = err.message; renduSalon(partie); }
  }
  $("#choix-mode").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]"); if (!b || b.disabled || b.getAttribute("aria-checked") === "true") return;
    segment($("#choix-mode"), b.dataset.mode, true);   // le curseur glisse tout de suite
    configurer({ mode: b.dataset.mode });
  });
  $("#reglage-objectif").addEventListener("click", (e) => {
    const b = e.target.closest("[data-objectif]"); if (!b || b.disabled || b.getAttribute("aria-checked") === "true") return;
    segment($("#reglage-objectif"), b.dataset.objectif, true);
    configurer({ objectif: Number(b.dataset.objectif) });
  });
  $("#equipes-salon").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $("#erreur-salon").textContent = "";
    b.disabled = true;
    try { recevoir(await appel(b.id === "melanger" ? "melanger" : "changer_equipe", b.dataset.equipe != null ? { equipe: Number(b.dataset.equipe) } : {})); }
    catch (err) { $("#erreur-salon").textContent = err.message; b.disabled = false; }
  });
  $("#copier-lien").addEventListener("click", async (e) => {
    const b = e.currentTarget, texte = b.querySelector("span");
    const lien = location.origin + location.pathname + "?code=" + partie.code;
    try { await navigator.clipboard.writeText(lien); texte.textContent = "Lien copié"; b.classList.add("copie"); }
    catch { texte.textContent = partie.code; }
    clearTimeout(b._t);
    b._t = setTimeout(() => { texte.textContent = "Copier le lien"; b.classList.remove("copie"); }, 2200);
  });

  // =====================================================================================
  // 3. Partie
  // =====================================================================================
  function peuxJouer() {
    const p = partie, i = monEquipe();
    if (!p || p.statut !== "jeu" || i < 0 || p.equipes[i].trouve) return false;
    return maintenant() >= new Date(p.debut).getTime() - 300 && maintenant() < new Date(p.fin_phase).getTime() + 800;
  }

  function renduJeu({ animer = false } = {}) {
    if (!partie || !EN_JEU.includes(partie.statut)) return;
    montrer("jeu");
    const p = partie, eqI = monEquipe(), e = p.equipes[eqI];
    const objectif = p.reglages?.objectif || 2;
    $("#titre-manche").innerHTML = `<span>Manche <b>${p.manche}</b></span><i></i><span>premier à ${objectif}</span>`;
    const etat = $("#tour");
    etat.textContent = !e ? "" : e.trouve ? "Mot trouvé !" : e.essais ? `${e.essais} essai${e.essais > 1 ? "s" : ""}` : "";
    etat.classList.toggle("trouve", !!e?.trouve);

    renduLecture(animer);
    renduSaisie();
    renduHistorique(animer);
    renduScores();
    renduCourse();
    renduBandeau();
    renduRevelation(p, eqI);
  }

  // ---------- Lecture : dernier mot, sa température et la jauge
  let lectureVue = null, recordPrecedent = null;
  function renduLecture(animer) {
    const lecture = $("#lecture"), jauge = $("#jauge");
    const d = dernier;
    const record = essais.reduce((m, x) => (!m || x.temp > m.temp ? x : m), null);
    lecture.classList.toggle("a-mot", !!d);
    jauge.classList.toggle("vide", !d);
    if (!d) {
      lectureVue = null;
      jauge.style.setProperty("--p", "0%");
      jauge.classList.remove("a-record");
      jauge.dataset.niveau = "";
      lecture.style.setProperty("--c", "var(--cb-n-vide)");
      lecture.classList.remove("pile");
      return;
    }
    if (lectureVue === d.id) return;
    const precedent = lectureVue != null ? essais.find((x) => x.id === lectureVue) : null;
    lectureVue = d.id;
    const c = couleur(d.temp), n = niveau(d.temp), pm = pourMille(d.rang);
    lecture.style.setProperty("--c", c);
    jauge.style.setProperty("--c", c);
    lecture.classList.toggle("pile", d.rang === 0);
    $("#d-titre").textContent = d.rang === 0 ? "Mot secret trouvé" : d.joueur !== moi.id ? `Proposé par ${d.pseudo}` : "Dernier mot";
    const mot = $("#d-mot");
    mot.textContent = d.mot;
    if (animer) rejouer(mot, "entre");
    const niv = $("#d-niveau");
    niv.textContent = n.nom;
    if (animer) rejouer(niv, "pop");
    $("#d-prox").innerHTML = d.rang === 0 ? "" : pm ? `Proximité <b>${pm}</b> ‰` : "Hors des 1 000 plus proches";
    compter($("#d-temp"), animer ? (precedent ? precedent.temp : 0) : null, d.temp);
    // Jauge : le curseur glisse (transition CSS), le repère « Record » suit le meilleur mot
    jauge.dataset.niveau = n.cle;
    jauge.style.setProperty("--p", position(d.temp) + "%");
    jauge.classList.toggle("a-record", !!(record && record.id !== d.id));
    if (record) jauge.style.setProperty("--r", position(record.temp) + "%");
    $("#d-record").innerHTML = record && record.id !== d.id ? `Record : <b>${echapper(record.mot)}</b> ${degres(record.temp)} °C` : "";
    // Nouveau record : petit éclat (pas au premier mot, ni au rechargement)
    const nouveauRecord = animer && record && record.id === d.id && recordPrecedent != null && recordPrecedent !== d.id && d.rang !== 0;
    recordPrecedent = record?.id ?? null;
    if (nouveauRecord) {
      setTimeout(() => rejouer(jauge, "record"), 550);
      const r = $("#record");
      r.textContent = "Nouveau record";
      rejouer(r, "visible");
    }
  }

  // ---------- Saisie
  function renduSaisie() {
    const actif = peuxJouer();
    const champ = $("#champ-mot");
    if (champ.disabled === actif) champ.disabled = !actif;
    $("#envoyer").disabled = !actif || envoiEnCours;
    $("#form-mot").classList.toggle("inactif", !actif);
    const e = partie.equipes[monEquipe()];
    champ.placeholder = e?.trouve ? "Mot trouvé ! Attends la fin de la manche" : partie.statut !== "jeu" ? "Manche terminée" : "Propose un mot…";
  }
  function message(t, erreur = false) {
    const m = $("#message");
    m.textContent = t; m.classList.toggle("erreur", erreur);
    if (erreur) rejouer($("#form-mot"), "secoue");
    clearTimeout(message.minuteur);
    message.minuteur = setTimeout(() => { m.textContent = ""; }, 2800);
  }
  $("#form-mot").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const champ = $("#champ-mot"), form = $("#form-mot");
    const mot = champ.value.trim().toLowerCase().replace(/^(l|d)['’]/, "");
    if (!mot) return champ.focus();
    if (envoiEnCours || !peuxJouer()) return;
    if (/\s/.test(mot)) return message("Un seul mot à la fois.", true);
    envoiEnCours = true;
    form.classList.add("envoi");
    $("#envoyer").disabled = true;
    try {
      const r = await appel("proposer", { mot });
      champ.value = "";
      if (r.deja) {
        const x = essais.find((y) => y.id === r.essai.id) || r.essai;
        message(`« ${x.mot} » est déjà dans ta liste (${degres(x.temp)} °C).`);
        const li = $(`#liste-essais [data-cle="${x.id}"]`);
        if (li) { li.scrollIntoView({ block: "nearest", behavior: reduit() ? "auto" : "smooth" }); rejouer(li, "eclat"); }
      } else {
        form.style.setProperty("--flash", couleur(r.essai.temp));
        rejouer(form, "valide");
        if (r.essai.rang === 0) BG.son?.(988, 0.18, "sine", 0.05);
        else if (r.essai.rang != null && r.essai.rang <= 50) BG.son?.(740, 0.07, "sine", 0.03);
        ajouterEssais([r.essai], true);
      }
      recevoir(r.partie);
    } catch (err) { message(err.message.replace(/^.*?: /, ""), true); }
    finally {
      envoiEnCours = false;
      form.classList.remove("envoi");
      if (partie && EN_JEU.includes(partie.statut)) renduSaisie();
      if (!$("#champ-mot").disabled) $("#champ-mot").focus();
    }
  });

  // ---------- Historique : une seule liste, triée du plus chaud au plus froid.
  // Le dernier mot est mis en évidence à sa place (pas de doublon), le meilleur porte la puce « Record ».
  let histoCle = null;
  function creerLigne() {
    const li = document.createElement("li");
    li.className = "cb-ligne";
    li.innerHTML = `<span class="cb-n"></span><span class="cb-thermo"><i></i></span>` +
      `<span class="cb-ligne-mot"><b></b><small></small></span>` +
      `<span class="cb-ligne-prox"></span><span class="cb-ligne-temp"></span>`;
    return li;
  }
  function majLigne(li, x, numero, estRecord, estDernier, duo) {
    const c = couleur(x.temp), n = niveau(x.temp), pm = pourMille(x.rang);
    li.dataset.cle = x.id;
    li.style.setProperty("--c", c);
    li.style.setProperty("--p", position(x.temp) + "%");
    li.style.setProperty("--pm", (pm ? pm / 10 : 0) + "%");
    li.classList.toggle("record", estRecord);
    li.classList.toggle("dernier", estDernier);
    li.classList.toggle("pile", x.rang === 0);
    li.querySelector(".cb-n").textContent = numero;
    const plusieurs = essais.length > 1;
    const puces = (estRecord && x.rang !== 0 && plusieurs ? `<span class="cb-puce cb-puce-record">${ICONES.flamme}Record</span>` : "") +
      (estDernier && plusieurs && !estRecord ? `<span class="cb-puce cb-puce-dernier">Dernier</span>` : "");
    const html = `<em>${echapper(x.mot)}</em>${puces}`;
    const b = li.querySelector("b");
    if (b.dataset.html !== html) { b.innerHTML = html; b.dataset.html = html; }
    const auteur = duo ? ` · ${x.joueur === moi.id ? "toi" : echapper(x.pseudo)}` : "";
    li.querySelector("small").innerHTML = `<span class="niv">${n.nom}</span>${pm && x.rang !== 0 ? `<span class="prox-mobile"> · ${pm} ‰</span>` : ""}${auteur}`;
    const prox = pm ? `<span class="cb-barre"><i></i></span><em>${pm} ‰</em>` : `<span class="loin">Loin</span>`;
    const zp = li.querySelector(".cb-ligne-prox");
    if (zp.dataset.html !== prox) { zp.innerHTML = prox; zp.dataset.html = prox; }
    li.querySelector(".cb-ligne-temp").innerHTML = `${degres(x.temp)}<small>°C</small>`;
  }
  function renduHistorique(animer) {
    const p = partie, liste = $("#liste-essais"), histo = $("#histo");
    const cle = `${p.id}:${p.numero}:${p.manche}`;
    if (histoCle !== cle) { liste.innerHTML = ""; histoCle = cle; }
    histo.classList.toggle("rempli", essais.length > 0);
    $("#histo-compte").textContent = essais.length ? `${essais.length} mot${essais.length > 1 ? "s" : ""}` : "";
    if (!essais.length) return;
    const tries = [...essais].sort((a, b) => b.temp - a.temp || a.id - b.id);
    const duo = (p.equipes[monEquipe()]?.joueurs || []).length > 1;
    const avant = memoriser(liste);
    const existants = new Map([...liste.children].map((li) => [li.dataset.cle, li]));
    tries.forEach((x, i) => {
      let li = existants.get(String(x.id));
      const neuf = !li;
      if (neuf) li = creerLigne();
      majLigne(li, x, essais.indexOf(x) + 1, i === 0, x.id === dernier?.id, duo);
      if (liste.children[i] !== li) liste.insertBefore(li, liste.children[i] || null);
      if (neuf && animer && x.id === dernier?.id) rejouer(li, "entre");
    });
    while (liste.children.length > tries.length) liste.lastChild.remove();
    if (animer) glisser(liste, avant);
  }

  // ---------- Score
  const flammes = (n, max, anim) => `<span class="cb-flammes" aria-label="${n} sur ${max}">${Array.from({ length: max }, (_, k) => `<i class="${k < n ? "plein" : ""}${k === n - 1 && anim ? " gagne" : ""}"></i>`).join("")}</span>`;
  let scoresVus = null;
  function renduScores() {
    const p = partie, eqI = monEquipe(), objectif = p.reglages?.objectif || 2;
    $("#score-objectif").textContent = `premier à ${objectif}`;
    const max = Math.max(...p.scores);
    const seulEnTete = max > 0 && p.scores.filter((s) => s === max).length === 1;
    const cle = p.id + ":" + p.scores.join(",");
    const anim = scoresVus != null && scoresVus !== cle && scoresVus.split(":")[0] === p.id;
    scoresVus = cle;
    const ordre = p.equipes.map((_, i) => i).sort((a, b) => (p.scores[b] || 0) - (p.scores[a] || 0) || a - b);
    const html = ordre.map((i) => {
      const tete = seulEnTete && p.scores[i] === max;
      return `<div class="cb-score${i === eqI ? " moi" : ""}${tete ? " tete" : ""}">${pile(p.equipes[i].joueurs)}` +
        `<span class="cb-score-nom"><b>${echapper(nomEquipe(i))}</b><small>${tete ? "En tête" : i === eqI ? "Toi" : ""}</small></span>` +
        flammes(p.scores[i] || 0, objectif, anim) + `<span class="cb-score-nb">${p.scores[i] || 0}</span></div>`;
    }).join("");
    const el = $("#scores");
    if (el.dataset.html !== html.replace(/ gagne/g, "")) { el.innerHTML = html; el.dataset.html = html.replace(/ gagne/g, ""); }
  }

  // ---------- La course : la meilleure température de chacun, mise à jour en place
  function ordreCourse(p) {
    return p.equipes.map((_, i) => i).sort((a, b) => (p.equipes[b].trouve - p.equipes[a].trouve) || ((p.equipes[b].meilleur ?? -99) - (p.equipes[a].meilleur ?? -99)) || a - b);
  }
  function renduCourse() {
    const p = partie, eqI = monEquipe(), zone = $("#course");
    const cle = `${p.id}:${p.numero}:${p.manche}:${p.equipes.length}`;
    if (zone.dataset.cle !== cle) { zone.innerHTML = ""; zone.dataset.cle = cle; }
    const avant = memoriser(zone);
    const existants = new Map([...zone.children].map((el) => [el.dataset.cle, el]));
    ordreCourse(p).forEach((i, rang) => {
      const x = p.equipes[i];
      let el = existants.get(String(i));
      if (!el) {
        el = document.createElement("div");
        el.className = "cb-coureur";
        el.dataset.cle = i;
        el.innerHTML = `<div class="cb-coureur-haut"><span class="cb-coureur-rang"></span>${pile(x.joueurs)}<span class="cb-coureur-nom">${echapper(nomEquipe(i))}${i === eqI ? "" : ""}</span>` +
          `<span class="cb-coureur-temp"><span>—</span><small>°C</small></span></div><div class="cb-mini"><i></i><b></b></div><div class="cb-coureur-bas"><span></span><span></span></div>`;
        el._t = undefined;
      }
      el.classList.toggle("moi", i === eqI);
      el.classList.toggle("trouve", !!x.trouve);
      el.classList.toggle("vide", x.meilleur == null);
      el.style.setProperty("--c", couleur(x.meilleur));
      el.style.setProperty("--p", position(x.meilleur) + "%");
      el.querySelector(".cb-coureur-rang").textContent = rang + 1;
      if (el._t !== x.meilleur) {
        compter(el.querySelector(".cb-coureur-temp span"), el._t ?? null, x.meilleur, 600);
        if (el._t != null) rejouer(el, "bouge");
        el._t = x.meilleur;
      }
      const pm = pourMille(x.meilleur_rang);
      const [g, d] = el.querySelectorAll(".cb-coureur-bas span");
      g.innerHTML = `<b>${x.essais || 0}</b> essai${(x.essais || 0) > 1 ? "s" : ""}`;
      d.innerHTML = x.trouve ? "<b>Trouvé</b>" : pm ? `<b>${pm}</b> ‰` : x.meilleur == null ? "Pas encore de mot" : "Loin";
      if (zone.children[rang] !== el) zone.insertBefore(el, zone.children[rang] || null);
    });
    glisser(zone, avant);
  }

  // ---------- Bandeau compact (téléphone) : chacun en une puce
  function renduBandeau() {
    const p = partie, eqI = monEquipe(), objectif = p.reglages?.objectif || 2;
    const html = ordreCourse(p).map((i) => {
      const x = p.equipes[i];
      return `<div class="cb-puce-equipe${i === eqI ? " moi" : ""}${x.trouve ? " trouve" : ""}" style="--c:${couleur(x.meilleur)}">${pile(x.joueurs)}` +
        `<span class="cb-puce-txt"><b>${i === eqI ? (x.joueurs.length > 1 ? "Ton équipe" : "Toi") : echapper(nomEquipe(i))}</b><em>${x.trouve ? "Trouvé" : x.meilleur == null ? "--" : degres(x.meilleur) + " °C"}</em></span>` +
        flammes(p.scores[i] || 0, objectif, false) + `</div>`;
    }).join("");
    const el = $("#bandeau");
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  }

  // =====================================================================================
  // 4. Révélation du mot secret (fin de manche)
  // =====================================================================================
  let revelationFermee = null, revelationVue = null;
  function fermerRevelation() { $("#annonce").classList.remove("visible"); }
  function renduRevelation(p, eqI) {
    const annonce = $("#annonce");
    const cle = `${p.id}:${p.numero}:${p.manche}`;
    if (p.statut !== "fin_manche" || !p.revelation || revelationFermee === cle) { fermerRevelation(); return; }
    if (revelationVue === cle) { annonce.classList.add("visible"); marquerProposes(); return; }
    revelationVue = cle;
    const g = p.gagnant, rv = p.revelation, eqs = rv.equipes || [];
    const seul = p.equipes.length === 1;
    const trouveParG = g != null && !!eqs[g]?.trouve;
    const gagne = g != null && g === eqI && (trouveParG || !seul);
    $("#annonce-titre").textContent = seul ? (trouveParG ? "Bien joué !" : "Pas trouvé cette fois")
      : gagne ? (trouveParG ? "Bien joué !" : "Le plus chaud, c'est toi !") : g == null ? "Personne n'a trouvé" : trouveParG ? `${nomEquipe(g)} a trouvé` : `${nomEquipe(g)} était le plus chaud`;
    const nbG = g != null ? eqs[g]?.essais || 0 : 0;
    $("#annonce-sous").textContent = trouveParG ? `${gagne ? "Trouvé" : "Trouvé"} en ${nbG} essai${nbG > 1 ? "s" : ""}.` : "";
    annonce.classList.toggle("gagne", gagne);
    $("#annonce-mot").innerHTML = [...rv.mot].map((l, k) => `<span style="--k:${k}">${echapper(l)}</span>`).join("");
    const objectif = p.reglages?.objectif || 2;
    const chiffres = [`Manche <b>${p.manche}</b>`];
    if (seul) chiffres.push(`<b>${p.scores[0] || 0}</b> mot${(p.scores[0] || 0) > 1 ? "s" : ""} trouvé${(p.scores[0] || 0) > 1 ? "s" : ""}`);
    else chiffres.push(`Score <b>${p.scores.join(" – ")}</b>`, `Premier à <b>${objectif}</b>`);
    if (eqI >= 0 && eqs[eqI]?.meilleur && !eqs[eqI].trouve) chiffres.push(`Ton meilleur : <b>${echapper(eqs[eqI].meilleur.mot)}</b> · ${degres(eqs[eqI].meilleur.temp)} °C`);
    $("#annonce-chiffres").innerHTML = chiffres.map((c, k) => `<span style="--k:${k}">${c}</span>`).join("");

    // Les 10 plus proches ; ceux que mon équipe a proposés sont marqués (voir marquerProposes)
    $("#voisins").innerHTML = (rv.voisins || []).map((v, k) =>
      `<li class="cb-voisin" data-mot="${echapper(v.mot)}" style="--c:${couleur(v.temp)}; --pm:${position(v.temp)}%; --k:${k}"><span class="rg">${k + 1}</span>` +
      `<span class="mt"><em>${echapper(v.mot)}</em></span><span class="cb-barre"><i></i></span><span class="tp">${degres(v.temp)} °C</span></li>`).join("");
    marquerProposes();

    // Récap de chaque équipe : gagnant d'abord, puis du plus chaud au plus froid
    const ordre = eqs.map((_, i) => i).sort((a, b) => (b === g) - (a === g) || (eqs[b].meilleur?.temp ?? -99) - (eqs[a].meilleur?.temp ?? -99));
    $("#bilan").innerHTML = ordre.map((i, k) => {
      const x = eqs[i];
      const resultat = x.trouve ? `<span class="cb-resultat or">Trouvé</span>` : i === g ? `<span class="cb-resultat or">Le plus chaud</span>` : seul ? "" : `<span class="cb-resultat">${k + 1}e</span>`;
      const mot = (m) => m ? `<b>${echapper(m.mot)}<i>${degres(m.temp)} °C</i></b>` : `<b>—</b>`;
      const froid = x.froid && x.froid.mot !== x.meilleur?.mot ? x.froid : null;
      return `<div class="cb-bilan-carte${i === eqI && !seul ? " moi" : ""}${i === g && !seul ? " gagne" : ""}" style="--k:${k}">` +
        `<div class="cb-bilan-tete">${pile(p.equipes[i]?.joueurs || [])}<b>${echapper(nomEquipe(i))}</b>${resultat}</div>` +
        `<div class="cb-bilan-stats"><div class="cb-stat gros"><small>Essais</small><b>${x.essais || 0}</b></div>` +
        `<div class="cb-stat" style="--c:${couleur(x.meilleur?.temp)}"><small>Meilleur</small>${mot(x.meilleur)}</div>` +
        `<div class="cb-stat" style="--c:${couleur(froid?.temp)}"><small>Le plus froid</small>${mot(froid)}</div></div></div>`;
    }).join("");
    $("#annonce-suite").textContent = "La manche suivante arrive…";
    annonce.classList.add("visible");
    if (gagne || (seul && trouveParG)) BG.son?.(880, 0.12, "sine", 0.04);
  }
  // Les mots de l'équipe peuvent arriver après l'ouverture de la fenêtre : on marque au fur et à mesure.
  function marquerProposes() {
    const proposes = new Set(essais.map((x) => x.mot));
    document.querySelectorAll("#voisins .cb-voisin").forEach((li) => {
      const pro = proposes.has(li.dataset.mot);
      if (li.classList.contains("propose") === pro) return;
      li.classList.toggle("propose", pro);
      const mt = li.querySelector(".mt");
      mt.querySelector(".cb-puce")?.remove();
      if (pro) mt.insertAdjacentHTML("beforeend", `<span class="cb-puce cb-puce-propose">Proposé</span>`);
    });
  }
  $("#annonce-fermer").addEventListener("click", () => {
    if (!partie) return;
    revelationFermee = `${partie.id}:${partie.numero}:${partie.manche}`;
    fermerRevelation();
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#annonce").classList.contains("visible")) $("#annonce-fermer").click(); });

  // =====================================================================================
  // 5. Résultats
  // =====================================================================================
  function renduFin() {
    montrer("fin");
    fermerRevelation();
    const p = partie;
    const nbEq = (p.equipes || []).length;
    const scores = p.scores || [];
    const max = Math.max(0, ...scores);
    const gagnants = (p.equipes || []).map((_, i) => i).filter((i) => scores[i] === max && max > 0);
    const hist = p.historique || [];
    const essaisDe = (i) => hist.reduce((s, h) => s + (h.essais?.[i] || 0), 0);
    const totalEssais = hist.reduce((s, h) => s + (h.essais || []).reduce((a, b) => a + b, 0), 0);
    const trouves = hist.filter((h) => h.gagnant != null && (nbEq > 1 || true)).length;
    const seul = nbEq === 1;
    const manches = hist.length || p.manche;

    // Vainqueur
    const ids = seul ? (p.equipes[0]?.joueurs || []) : gagnants.flatMap((i) => p.equipes[i].joueurs);
    const titre = seul ? "Partie terminée" : gagnants.length === 1 ? "Vainqueur" : gagnants.length ? "Égalité" : "Partie terminée";
    const nom = seul ? echapper(nomEquipe(0)) : gagnants.length ? gagnants.map((i) => echapper(nomEquipe(i))).join(" et ") : "Personne n'a marqué";
    const couronne = (!seul && gagnants.length) || (seul && max > 0);
    $("#fin-vainqueur").innerHTML = `<div class="cb-v-halo"></div><span class="cb-v-sur">${titre}</span>` +
      (ids.length ? `<div class="cb-v-avatars${ids.length > 1 ? " plusieurs" : ""}">${couronne ? ICONES.couronneVainqueur : ""}${ids.map(avatar).join("")}</div>` : "") +
      `<h1 class="cb-v-nom">${nom}</h1>` +
      `<div class="cb-v-score"><b>${max}</b><span>${seul ? `mot${max > 1 ? "s" : ""} trouvé${max > 1 ? "s" : ""}` : `manche${max > 1 ? "s" : ""} remportée${max > 1 ? "s" : ""}`}</span></div>`;

    // Chiffres clés : seulement ce que la partie a vraiment enregistré
    const tuiles = [
      [manches, `manche${manches > 1 ? "s" : ""} jouée${manches > 1 ? "s" : ""}`],
      [`${trouves}/${manches}`, `mot${manches > 1 ? "s" : ""} secret${manches > 1 ? "s" : ""} trouvé${trouves > 1 ? "s" : ""}`],
      [totalEssais, `mot${totalEssais > 1 ? "s" : ""} proposé${totalEssais > 1 ? "s" : ""}`],
      seul ? [manches ? Math.round(totalEssais / manches) : 0, "essais par manche"] : [[...scores].sort((a, b) => b - a).join(" – "), "résultat final"],
    ];
    $("#fin-stats").innerHTML = tuiles.map(([v, t], k) => `<div class="cb-tuile" style="--k:${k}"><b>${v}</b><span>${t}</span></div>`).join("");

    // Classement (pas en solo)
    $("#fin-bloc-classement").hidden = seul;
    if (!seul) {
      const ordre = p.equipes.map((_, i) => i).sort((a, b) => (scores[b] || 0) - (scores[a] || 0) || essaisDe(a) - essaisDe(b));
      let rangPrec = 0, scorePrec = null;
      $("#fin-classement").innerHTML = ordre.map((i, k) => {
        const s = scores[i] || 0;
        const rang = s === scorePrec ? rangPrec : k + 1;
        rangPrec = rang; scorePrec = s;
        const moiIci = p.equipes[i].joueurs.includes(moi.id);
        const e = essaisDe(i);
        return `<li class="cb-classe${rang === 1 && s > 0 ? " premier" : ""}" style="--k:${k}"><span class="cb-medaille${rang <= 3 && s > 0 ? " r" + rang : ""}">${rang}</span>${pile(p.equipes[i].joueurs)}` +
          `<span class="cb-classe-nom"><b><em>${echapper(nomEquipe(i))}</em>${moiIci ? `<span class="cb-tag cb-tag-moi">Toi</span>` : ""}</b><small>${e} mot${e > 1 ? "s" : ""} proposé${e > 1 ? "s" : ""}</small></span>` +
          `<span class="cb-classe-score"><b>${s}</b><small>manche${s > 1 ? "s" : ""}</small></span></li>`;
      }).join("");
    }

    // Mots secrets
    $("#fin-mots").innerHTML = hist.map((h, k) => {
      const n = h.gagnant != null ? h.essais?.[h.gagnant] : null;
      const detail = h.gagnant == null ? "Personne n'a trouvé" : seul ? `Trouvé en ${n} essai${n > 1 ? "s" : ""}` : `Trouvé par ${echapper(nomEquipe(h.gagnant))}`;
      return `<span class="cb-secret${h.gagnant == null ? " personne" : ""}" style="--k:${k}"><span class="cb-secret-ico">${ICONES.thermo}</span>` +
        `<span><b>${echapper(h.mot)}</b><small>${detail}</small></span></span>`;
    }).join("") || `<span class="cb-info">Aucun mot cette partie.</span>`;
    $("#rejouer").style.display = p.hote === moi.id ? "" : "none";
  }

  // ------------------------------------------------------------ Chat d'équipe (mode équipes)
  async function chatCharger() {
    const cle = equipeSuivie, p = partie;
    if (!cle || p?.reglages?.mode !== "duo") return;
    const { data } = await BG.sb.from("cb_chat").select("*").eq("partie_id", p.id).order("id", { ascending: false }).limit(60);
    if (cle === equipeSuivie && data) chatAjouter(data.reverse(), false);
  }
  function chatAjouter(messages, nouveaux) {
    const liste = $("#chat-liste");
    let ajoutes = 0;
    for (const m of messages) {
      if (chatIds.has(m.id)) continue;
      chatIds.add(m.id); ajoutes++;
      const moiAuteur = m.joueur === moi?.id;
      liste.insertAdjacentHTML("beforeend", `<div class="cb-chat-msg${moiAuteur ? " moi" : ""}">${moiAuteur ? "" : `<b>${echapper(m.pseudo)}</b>`}${echapper(m.texte)}</div>`);
      if (nouveaux && !moiAuteur) BG.son?.(880, 0.06, "sine", 0.03);
    }
    if (ajoutes) liste.scrollTop = liste.scrollHeight;
  }
  function renduChat() {
    const p = partie;
    const actif = p && p.reglages?.mode === "duo" && EN_JEU.includes(p.statut) && monEquipe() >= 0;
    $("#chat-equipe").hidden = !actif;
    if (!actif) return;
    const co = (p.equipes[monEquipe()]?.joueurs || []).filter((id) => id !== moi.id).map(pseudo);
    $("#chat-avec").textContent = co.length ? "avec " + co.join(", ") : "";
  }
  $("#chat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#chat-champ"), texte = champ.value.trim();
    if (!texte || !partie) return;
    champ.value = "";
    const { error } = await BG.sb.rpc("chaud_bouillant_chat", { p_code: partie.code, p_texte: texte });
    if (error) { champ.value = texte; $("#chat-erreur").textContent = (error.message || "").replace(/^.*?: /, "") || "Message non envoyé."; setTimeout(() => { $("#chat-erreur").textContent = ""; }, 2500); }
    else if (!equipeOk) chatCharger();
  });

  // ------------------------------------------------------------ Horloge : fin de manche, manche suivante
  setInterval(() => {
    const p = partie;
    if (!p || !EN_JEU.includes(p.statut) || !p.fin_phase) return;
    const t = maintenant(), fin = new Date(p.fin_phase).getTime();
    if (p.statut === "jeu") {
      if ($("#champ-mot").disabled === peuxJouer()) renduSaisie();
    } else {
      const reste = Math.max(0, fin - t);
      $("#annonce-barre").style.transform = `scaleX(${Math.min(1, reste / 3000)})`;
      const txt = reste > 0 ? `Manche suivante dans ${Math.ceil(reste / 1000)} s` : "Manche suivante…";
      if ($("#annonce-suite").textContent !== txt) $("#annonce-suite").textContent = txt;
    }
    const cle = `${p.id}:${p.statut}:${p.manche}:${p.version}`;
    if (t > fin + 400 + (p.hote === moi?.id ? 0 : DECALAGE_CLIENT) && tempsEnvoye !== cle) {
      tempsEnvoye = cle;
      appel("temps").then((r) => {
        essaisTemps = 0;
        // Trop tôt pour le serveur (horloges un peu décalées) : on redemande un peu plus tard.
        if (r?.version === p.version) setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, 600);
        recevoir(r);
      })
        .catch(() => setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, Math.min(8000, 2000 * 2 ** essaisTemps++)));
    }
  }, 250);

  // ------------------------------------------------------------ Boutons
  function bouton(sel, zone, action) {
    $(sel).addEventListener("click", async (e) => {
      e.preventDefault();
      const b = e.currentTarget; b.disabled = true; $(zone).textContent = "";
      try { await action(); } catch (err) { $(zone).textContent = err.message; }
      finally { b.disabled = false; }
    });
  }
  bouton("#creer", "#erreur-accueil", async () => suivre(await appel("creer", {}, null)));
  bouton("#lancer", "#erreur-salon", async () => recevoir(await appel("lancer")));
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter"); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => recevoir(await appel("rejouer")));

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
  BG.chaudBouillant = { ajouter: (x) => ajouterEssais([x], true) };
})();
