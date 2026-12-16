// Chaud Bouillant : affichage et saisie. Le mot secret, les températures, les manches et les points sont gérés
// par la fonction SQL public.chaud_bouillant. Les mots proposés se lisent dans cb_essais : la base ne renvoie à chacun
// que ceux de sa propre équipe. Des adversaires, on ne voit que leur meilleure température et leur nombre d'essais.
(function () {
  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());
  const EN_JEU = ["jeu", "fin_manche"];
  const MAX_SOLO = 8, MAX_EQUIPES = 5;

  let moi = null, partie = null, canal = null, sondage = null, tempsEnvoye = null;
  let tempsReelOk = false, ticSondage = 0, essaisTemps = 0;
  const DECALAGE_CLIENT = 1200 + Math.random() * 1000;   // l'hôte prévient le serveur en premier
  let essais = [], essaisCle = null, dernier = null, envoiEnCours = false;

  // ------------------------------------------------------------ Températures
  // °C -> couleur : bleu glacial, puis cyan, jaune, orange et rouge. Le mot trouvé est à 100 °C.
  const PALIER = [[-10, [76, 125, 255]], [10, [76, 170, 230]], [22, [242, 201, 76]], [35, [255, 150, 40]], [50, [242, 80, 40]], [70, [214, 30, 50]]];
  function couleur(t) {
    if (t == null) return "rgb(200,200,208)";
    if (t <= PALIER[0][0]) return `rgb(${PALIER[0][1]})`;
    for (let i = 1; i < PALIER.length; i++) {
      const [t1, c1] = PALIER[i];
      if (t <= t1) {
        const [t0, c0] = PALIER[i - 1], k = (t - t0) / (t1 - t0);
        return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * k)).join(",")})`;
      }
    }
    return `rgb(${PALIER.at(-1)[1]})`;
  }
  // Position sur la jauge (0 à 100 %) : -10 °C à gauche, 70 °C et plus à droite.
  const position = (t) => t == null ? 0 : t >= 100 ? 100 : Math.max(2, Math.min(97, ((t + 10) / 80) * 100));
  function etat(e) {
    if (!e) return "";
    if (e.rang === 0) return "Trouvé";
    if (e.rang != null && e.rang <= 10) return "Brûlant";
    if (e.rang != null && e.rang <= 100) return "Très chaud";
    if (e.rang != null) return "Chaud";
    if (e.temp >= 15) return "Tiède";
    if (e.temp >= 0) return "Froid";
    return "Glacial";
  }
  const degres = (t) => t == null ? "--" : (t >= 100 ? "100" : Number(t).toFixed(2).replace(".", ",")) + " °C";

  // ------------------------------------------------------------ Serveur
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
    if (!avant || avant.manche !== partie.manche || avant.numero !== partie.numero) { essais = []; essaisCle = null; dernier = null; }
    rendu();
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
    ajouterEssais(data, false);
  }
  function ajouterEssais(liste, animer = true) {
    const p = partie;
    let neuf = false;
    for (const e of liste) {
      if (!p || e.partie_id !== p.id || e.numero !== p.numero || e.manche !== p.manche) continue;
      if (essais.some((x) => x.id === e.id)) continue;
      essais.push(e); neuf = true;
      if (animer && (!dernier || e.id > dernier.id)) {
        dernier = e;
        if (e.joueur !== moi.id) BG.son?.(e.rang != null ? 660 : 440, 0.06, "sine", 0.03);
      }
    }
    if (!neuf) return;
    essais.sort((a, b) => a.id - b.id);
    if (!dernier) dernier = essais.at(-1);
    renduJeu();
  }

  // ------------------------------------------------------------ Outils
  const montrer = (nom) => document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
  const pseudo = (id) => partie?.joueurs.find((j) => j.id === id)?.pseudo || "?";
  const monEquipe = () => (partie?.equipes || []).findIndex((e) => e.joueurs.includes(moi.id));
  const nomEquipe = (i) => (partie?.equipes[i]?.joueurs || []).map(pseudo).join(" & ");
  function peuxJouer() {
    const p = partie, i = monEquipe();
    if (!p || p.statut !== "jeu" || i < 0 || p.equipes[i].trouve) return false;
    return maintenant() >= new Date(p.debut).getTime() - 300 && maintenant() < new Date(p.fin_phase).getTime() + 800;
  }
  function poser(sel, html) { const el = $(sel); if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } }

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
  function renduSalon() {
    montrer("salon");
    $("#annonce").classList.remove("visible");
    const hote = partie.hote === moi.id;
    const r = partie.reglages || {};
    const duo = r.mode === "duo";
    $("#salon-code").textContent = partie.code;
    document.querySelectorAll("#choix-mode button").forEach((b) => { b.classList.toggle("actif", b.dataset.mode === (r.mode || "solo")); b.disabled = !hote; });

    const puce = (j) => `<div class="puce-joueur" data-joueur="${j.id}"><span class="initiale">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (j.id === partie.hote ? `<span class="hote">hôte</span>` : "") + `</div>`;
    if (duo) {
      $("#salon-joueurs").innerHTML = "";
      const maEquipe = partie.joueurs.find((j) => j.id === moi.id)?.equipe ?? 0;
      const occupees = partie.joueurs.map((j) => j.equipe ?? 0);
      const nb = Math.min(MAX_EQUIPES, Math.max(2, Math.max(...occupees) + 1, Math.ceil((partie.joueurs.length + 1) / 2)));
      $("#equipes-salon").innerHTML = Array.from({ length: nb }, (_, i) => {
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
    $("#reglage-objectif").innerHTML = [1, 2, 3].map((v) => pastille("objectif", v, v, (r.objectif ?? 2) === v)).join("");
    $("#reglage-duree").innerHTML = [[120, "2 min"], [180, "3 min"], [300, "5 min"], [600, "10 min"], [0, "Illimité"]]
      .map(([v, t]) => pastille("duree", v, t, (r.duree ?? 300) === v)).join("");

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
  $("#reglage-objectif").addEventListener("click", (e) => { const b = e.target.closest("[data-objectif]"); if (b && !b.disabled) configurer({ objectif: Number(b.dataset.objectif) }); });
  $("#reglage-duree").addEventListener("click", (e) => { const b = e.target.closest("[data-duree]"); if (b && !b.disabled) configurer({ duree: Number(b.dataset.duree) }); });
  $("#equipes-salon").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $("#erreur-salon").textContent = "";
    try { recevoir(await appel(b.id === "melanger" ? "melanger" : "changer_equipe", b.dataset.equipe != null ? { equipe: Number(b.dataset.equipe) } : {})); }
    catch (err) { $("#erreur-salon").textContent = err.message; }
  });

  // ---------- Partie
  function renduJeu() {
    if (!partie || !EN_JEU.includes(partie.statut)) return;
    montrer("jeu");
    const p = partie, eqI = monEquipe(), e = p.equipes[eqI];
    const objectif = p.reglages?.objectif || 2;
    $("#titre-manche").textContent = `Manche ${p.manche} · premier à ${objectif}`;
    const tour = $("#tour");
    tour.textContent = p.statut !== "jeu" || !e ? "" : e.trouve ? "Trouvé !" : e.essais ? `${e.essais} essai${e.essais > 1 ? "s" : ""}` : "";

    // Jauge : le dernier mot et le record de l'équipe
    const record = essais.reduce((m, x) => (!m || x.temp > m.temp ? x : m), null);
    const d = dernier || null;
    const jauge = $("#jauge");
    jauge.style.setProperty("--c", couleur(d?.temp));
    $("#jauge-mot").innerHTML = d ? `${echapper(d.mot)} <small>${etat(d)}${d.rang ? ` · ${1001 - d.rang} ‰` : ""}</small>` : "Propose un premier mot";
    $("#jauge-temp").textContent = degres(d?.temp);
    const tube = document.querySelector(".jauge-tube");
    tube.style.setProperty("--p", position(d?.temp) + "%");
    tube.classList.toggle("vide", !d);
    $("#jauge-record").style.left = position(record?.temp) + "%";
    $("#jauge-record").hidden = !record;
    $("#jauge-record").title = record ? `Record : ${record.mot} (${degres(record.temp)})` : "";

    // Saisie
    const actif = peuxJouer();
    $("#champ-mot").disabled = !actif;
    $("#envoyer").disabled = !actif;
    $("#form-mot").classList.toggle("inactif", !actif);
    const pouce = $("#indice");
    pouce.hidden = !(p.statut === "jeu" && e && !e.trouve && !(e.indices >= 1));

    renduListe(p, e);

    // Score : des pastilles comme Motus
    $("#scores").innerHTML = p.equipes.map((x, i) => `<div class="ligne-score${i === eqI ? " moi" : ""}"><span class="nom">${echapper(nomEquipe(i))}${i === eqI ? " <small>toi</small>" : ""}</span>` +
      `<span class="points">${Array.from({ length: objectif }, (_, k) => `<i class="${k < (p.scores[i] || 0) ? "plein" : ""}"></i>`).join("")}</span></div>`).join("");

    // La course : meilleure température de chacun
    const ordre = p.equipes.map((_, i) => i).sort((a, b) => (p.equipes[b].meilleur ?? -99) - (p.equipes[a].meilleur ?? -99));
    poser("#course", ordre.map((i) => {
      const x = p.equipes[i], t = x.meilleur;
      return `<div class="coureur${i === eqI ? " moi" : ""}${x.trouve ? " trouve" : ""}" style="--c:${couleur(t)}; --p:${position(t)}%">` +
        `<div class="coureur-haut"><span class="nom">${echapper(nomEquipe(i))}</span><b>${t == null ? "--" : degres(t)}</b></div>` +
        `<div class="coureur-tube"><i></i></div>` +
        `<div class="coureur-bas">${x.essais || 0} essai${(x.essais || 0) > 1 ? "s" : ""}${x.meilleur_rang ? ` · ${1001 - x.meilleur_rang} ‰` : ""}</div></div>`;
    }).join(""));

    renduAnnonce(p, eqI);
  }

  // Les mots de mon équipe, du plus chaud au plus froid ; le dernier proposé reste en haut.
  function renduListe(p, e) {
    if (!essais.length) {
      poser("#liste-essais", `<div class="vide-essais">${p.statut === "jeu" ? "Aucun mot pour l'instant. Lance-toi : n'importe quel mot donne une première piste." : ""}</div>`);
      return;
    }
    const duo = (e?.joueurs || []).length > 1;
    const ligne = (x, haut) => {
      const n = essais.indexOf(x) + 1;
      const pm = x.rang != null ? (x.rang === 0 ? 1000 : 1001 - x.rang) : null;
      return `<div class="essai${haut ? " dernier" : ""}${x.rang === 0 ? " pile" : ""}" style="--c:${couleur(x.temp)}; --pm:${pm ? pm / 10 : 0}%">` +
        `<span class="n">${n}</span>` +
        `<span class="mot">${echapper(x.mot)}${x.indice ? `<em>coup de pouce</em>` : duo && x.joueur !== moi.id ? `<em>${echapper(x.pseudo)}</em>` : ""}</span>` +
        `<span class="t">${degres(x.temp)}</span>` +
        `<span class="pm">${pm ? `<span class="pm-barre"><i></i></span><b>${pm} ‰</b>` : `<span class="froid">${etat(x)}</span>`}</span></div>`;
    };
    const tries = [...essais].sort((a, b) => b.temp - a.temp || a.id - b.id);
    const d = dernier && essais.includes(dernier) ? dernier : null;
    const html = (d ? ligne(d, true) + `<div class="separateur"></div>` : "") + tries.map((x) => ligne(x, false)).join("");
    const cleAnim = d ? d.id : 0;
    const liste = $("#liste-essais");
    if (liste.dataset.html !== html) {
      liste.innerHTML = `<div class="entete-essais"><span>#</span><span>Mot</span><span>°C</span><span>Proche</span></div>` + html;
      liste.dataset.html = html;
      if (liste.dataset.anim !== String(cleAnim)) { liste.dataset.anim = cleAnim; liste.querySelector(".essai.dernier")?.classList.add("arrive"); }
    }
  }

  // ---------- Proposer un mot
  function message(t, erreur = false) {
    const m = $("#message");
    m.textContent = t; m.classList.toggle("erreur-msg", erreur);
    if (erreur) { const f = $("#form-mot"); f.classList.remove("secoue"); void f.offsetWidth; f.classList.add("secoue"); }
    clearTimeout(message.minuteur);
    message.minuteur = setTimeout(() => { m.textContent = ""; }, 2600);
  }
  $("#form-mot").addEventListener("submit", async (e) => {
    e.preventDefault();
    const champ = $("#champ-mot");
    const mot = champ.value.trim().toLowerCase().replace(/^(l|d)['’]/, "");
    if (!mot || envoiEnCours || !peuxJouer()) return;
    if (/\s/.test(mot)) return message("Un seul mot à la fois.", true);
    envoiEnCours = true;
    try {
      const r = await appel("proposer", { mot });
      champ.value = "";
      if (r.deja) { dernier = essais.find((x) => x.id === r.essai.id) || r.essai; message(`« ${r.essai.mot} » est déjà dans ta liste.`); renduJeu(); }
      else { dernier = r.essai; ajouterEssais([r.essai], false); if (r.essai.rang === 0) BG.son?.(988, 0.18, "sine", 0.05); }
      recevoir(r.partie);
    } catch (err) { message(err.message.replace(/^.*?: /, ""), true); }
    finally { envoiEnCours = false; champ.focus(); }
  });
  $("#indice").addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { const r = await appel("indice"); dernier = r.essai; ajouterEssais([r.essai], false); recevoir(r.partie); message(`Coup de pouce : « ${r.essai.mot} »`); }
    catch (err) { message(err.message.replace(/^.*?: /, ""), true); }
    finally { b.disabled = false; }
  });

  // ---------- Fin de manche
  let annonceFermee = null;
  function renduAnnonce(p, eqI) {
    const annonce = $("#annonce");
    const cle = `${p.id}:${p.numero}:${p.manche}`;
    if (p.statut !== "fin_manche" || !p.revelation || annonceFermee === cle) { annonce.classList.remove("visible"); return; }
    const g = p.gagnant, rv = p.revelation;
    $("#annonce-titre").textContent = g == null ? "Personne n'a trouvé" : g === eqI ? (rv.equipes?.[g]?.trouve ? "Bien joué !" : "Le plus chaud, c'est toi !")
      : rv.equipes?.[g]?.trouve ? `${nomEquipe(g)} a trouvé` : `${nomEquipe(g)} était le plus chaud`;
    poser("#annonce-mot", echapper(rv.mot));
    poser("#voisins", (rv.voisins || []).map((v, k) => `<div class="voisin" style="--c:${couleur(v.temp)}; --k:${k}"><span>${echapper(v.mot)}</span><b>${degres(v.temp)}</b></div>`).join(""));
    const ordre = (rv.equipes || []).map((_, i) => i).sort((a, b) => (b === g) - (a === g) || (rv.equipes[b].meilleur?.temp ?? -99) - (rv.equipes[a].meilleur?.temp ?? -99));
    poser("#bilan", ordre.map((i, k) => {
      const x = rv.equipes[i];
      return `<div class="bilan-ligne${i === eqI ? " moi" : ""}${i === g ? " gagne" : ""}" style="--k:${k}">` +
        `<div class="bilan-nom">${echapper(nomEquipe(i))}<small>${x.essais} essai${x.essais > 1 ? "s" : ""}${x.indices ? " · coup de pouce" : ""}</small></div>` +
        `<div class="bilan-mots">${x.meilleur ? `<span style="--c:${couleur(x.meilleur.temp)}">Meilleur : <b>${echapper(x.meilleur.mot)}</b> ${degres(x.meilleur.temp)}</span>` : "<span>Aucun mot</span>"}` +
        `${x.froid && x.froid.mot !== x.meilleur?.mot ? `<span style="--c:${couleur(x.froid.temp)}">Le plus froid : <b>${echapper(x.froid.mot)}</b> ${degres(x.froid.temp)}</span>` : ""}</div></div>`;
    }).join(""));
    $("#annonce-suite").textContent = p.equipes.length > 1 ? p.scores.map((s, i) => `${nomEquipe(i)} ${s}`).join(" · ") : "";
    annonce.classList.toggle("victoire", g != null && g === eqI);
    annonce.classList.add("visible");
  }
  $("#annonce-fermer").addEventListener("click", () => {
    if (!partie) return;
    annonceFermee = `${partie.id}:${partie.numero}:${partie.manche}`;
    $("#annonce").classList.remove("visible");
  });

  // ---------- Fin
  function renduFin() {
    montrer("fin");
    $("#annonce").classList.remove("visible");
    const p = partie;
    const meilleurScore = Math.max(...(p.scores?.length ? p.scores : [0]));
    const gagnantes = (p.equipes || []).map((_, i) => i).filter((i) => p.scores[i] === meilleurScore);
    const nb = p.joueurs.length;
    $("#fin-titre").textContent = nb === 1 ? `${meilleurScore} mot${meilleurScore > 1 ? "s" : ""} trouvé${meilleurScore > 1 ? "s" : ""}`
      : gagnantes.length === 1 ? `${nomEquipe(gagnantes[0])} gagne${p.equipes[gagnantes[0]].joueurs.length > 1 ? "nt" : ""} !` : "Égalité !";
    $("#fin-detail").textContent = `${p.manche} manche${p.manche > 1 ? "s" : ""} jouée${p.manche > 1 ? "s" : ""}`;
    BG.classementFin($("#fin-scores"), (p.equipes || []).map((x, i) => ({
      id: i, nom: nomEquipe(i), score: p.scores[i] || 0, moi: x.joueurs.includes(moi.id),
      detail: x.joueurs.length > 1 ? x.joueurs.map(pseudo).join(" & ") : "",
    })), { unite: "manche" + ((p.scores || []).some((s) => s > 1) ? "s" : "") });
    $("#fin-mots").innerHTML = (p.historique || []).length
      ? `<div class="petit-titre">Les mots secrets</div><div class="liste-mots">` + p.historique.map((h) =>
        `<span class="${h.gagnant == null ? "personne" : ""}" title="${h.gagnant == null ? "Personne n'a trouvé" : "Gagné par " + echapper(nomEquipe(h.gagnant))}">${echapper(h.mot)}</span>`).join("") + `</div>` : "";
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
      liste.insertAdjacentHTML("beforeend", `<div class="chat-msg${moiAuteur ? " moi" : ""}"><b>${echapper(moiAuteur ? "Toi" : m.pseudo)}</b> ${echapper(m.texte)}</div>`);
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
    $("#chat-avec").textContent = co.length ? "· avec " + co.join(", ") : "";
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

  // ------------------------------------------------------------ Chrono
  setInterval(() => {
    const p = partie;
    if (!p || !EN_JEU.includes(p.statut) || !p.fin_phase) return;
    const t = maintenant(), fin = new Date(p.fin_phase).getTime();
    const reste = Math.max(0, fin - t);
    const illimite = p.statut === "jeu" && fin - t > 86400000;
    document.querySelector("#vue-jeu .minuteur").classList.toggle("cache", illimite);
    if (p.statut === "jeu") {
      const debut = new Date(p.debut).getTime();
      const total = (p.reglages?.duree || 300) * 1000;
      $("#barre").style.width = (t < debut ? 100 : Math.min(100, (reste / total) * 100)) + "%";
      $("#barre").classList.toggle("urgent", reste < 30000);
      const e = p.equipes[monEquipe()];
      $("#phase").textContent = t < debut ? "Prêts ?" : e?.trouve ? "Trouvé !" : illimite ? "Trouve le mot secret" : "Le temps file…";
      const sec = Math.ceil(reste / 1000);
      $("#secondes").textContent = t < debut || illimite ? "" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
      if ($("#champ-mot").disabled === peuxJouer()) renduJeu();
      // Le coup de pouce se débloque après 1 minute
      const b = $("#indice"), attente = debut + 60000 - t;
      const txt = attente > 0 ? `Coup de pouce dans ${Math.ceil(attente / 1000)} s` : "Coup de pouce";
      if (b.textContent !== txt) b.textContent = txt;
      b.classList.toggle("attente", attente > 0);
    } else {
      $("#phase").textContent = "Manche suivante…";
      $("#secondes").textContent = Math.ceil(reste / 1000) + " s";
      $("#barre").style.width = Math.min(100, (reste / 13000) * 100) + "%";
      $("#barre").classList.remove("urgent");
    }
    const cle = `${p.id}:${p.statut}:${p.manche}:${p.version}`;
    if (t > fin + 1100 + (p.hote === moi?.id ? 0 : DECALAGE_CLIENT) && tempsEnvoye !== cle) {
      tempsEnvoye = cle;
      appel("temps").then((r) => { essaisTemps = 0; recevoir(r); })
        .catch(() => setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, Math.min(8000, 2000 * 2 ** essaisTemps++)));
    }
  }, 250);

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
  BG.chaudBouillant = { apercu: (j, p, liste = [], d = null) => { moi = j; partie = null; recevoir(p); essais = liste; dernier = d || liste.at(-1) || null; essaisCle = "test"; renduJeu(); } };
})();
