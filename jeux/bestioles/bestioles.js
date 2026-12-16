// Bestioles (en maintenance) : affichage. Les offres, les greffes, les duels (journal coup par coup) et les PV
// sont gérés par la fonction SQL public.bestioles ; chaque écran rejoue le même journal au même rythme.
(function () {
  const $ = (s) => document.querySelector(s);
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiale = (p) => echapper((p || "?")[0].toUpperCase());
  const PAS = 550;               // durée d'une action du combat (même valeur que le serveur)
  const PV_DEPART = 15;

  // ------------------------------------------------------------ Catalogue (mêmes chiffres que bs_prive.stats)
  const EMPLACEMENTS = { tete: "Tête", bras: "Bras", dos: "Dos", pattes: "Pattes", queue: "Queue" };
  const MORCEAUX = {
    cornes:    { e: "tete",   nom: "Cornes",         fusion: ["Cornes", "Grandes cornes", "Cornes de démon"],     effet: (n) => `+${2 * n} attaque` },
    oeil:      { e: "tete",   nom: "Troisième œil",  fusion: ["Troisième œil", "Œil perçant", "Œil omniscient"],  effet: (n) => `${12 * n} % de coups critiques` },
    crocs:     { e: "tete",   nom: "Crocs",          fusion: ["Crocs", "Crocs de vampire", "Mâchoire vorace"],    effet: (n) => `Vole ${15 * n} % des dégâts en PV` },
    pince:     { e: "bras",   nom: "Pinces",         fusion: ["Pinces", "Pinces géantes", "Pinces broyeuses"],    effet: (n) => `+${3 * n} attaque, un peu plus lent` },
    griffes:   { e: "bras",   nom: "Griffes",        fusion: ["Griffes", "Griffes acérées", "Griffes de lame"],   effet: (n) => `Frappe 2 fois, +${n} attaque` },
    tentacule: { e: "bras",   nom: "Tentacules",     fusion: ["Tentacules", "Tentacules collants", "Kraken"],     effet: (n) => `${12 * n} % de chances d'étourdir` },
    carapace:  { e: "dos",    nom: "Carapace",       fusion: ["Carapace", "Carapace épaisse", "Forteresse"],      effet: (n) => `+${2 * n} défense, un peu plus lent` },
    ailes:     { e: "dos",    nom: "Ailes",          fusion: ["Ailes", "Grandes ailes", "Ailes de tempête"],      effet: (n) => `${10 * n} % d'esquive, plus rapide` },
    epines:    { e: "dos",    nom: "Épines",         fusion: ["Épines", "Pointes", "Hérisson géant"],             effet: (n) => `Renvoie ${2 * n} dégâts à chaque coup reçu` },
    lievre:    { e: "pattes", nom: "Pattes de lièvre", fusion: ["Pattes de lièvre", "Pattes de guépard", "Pattes éclair"], effet: (n) => `+${3 * n} vitesse, ${4 * n} % d'esquive` },
    ventouses: { e: "pattes", nom: "Ventouses",      fusion: ["Ventouses", "Grosses ventouses", "Ventouses titan"], effet: (n) => `+${8 * n} PV de combat` },
    sabots:    { e: "pattes", nom: "Sabots",         fusion: ["Sabots", "Sabots ferrés", "Sabots de fer"],        effet: (n) => `+${n} attaque et +${n} défense` },
    dard:      { e: "queue",  nom: "Dard",           fusion: ["Dard", "Dard venimeux", "Dard mortel"],            effet: (n) => `Empoisonne : ${2 * n} dégâts par tour` },
    massue:    { e: "queue",  nom: "Queue massue",   fusion: ["Queue massue", "Massue cloutée", "Marteau"],        effet: (n) => `+${4 * n} attaque, plus lent` },
    lezard:    { e: "queue",  nom: "Queue de lézard", fusion: ["Queue de lézard", "Queue de salamandre", "Queue de phénix"], effet: (n) => `Régénère ${2 * n} PV par tour` },
  };
  const COMBOS = {
    guepe: ["Guêpe", "Ailes + Dard", "Premier coup doublé (piqué)", ["ailes", "dard"]],
    crabe: ["Crabe blindé", "Carapace + Pinces", "+4 épines et +2 défense", ["carapace", "pince"]],
    predateur: ["Prédateur", "Crocs + Griffes", "+30 % de dégâts sur une cible blessée", ["crocs", "griffes"]],
    taureau: ["Taureau", "Cornes + Sabots", "Charge : premier coup +8", ["cornes", "sabots"]],
    pieuvre: ["Pieuvre", "Tentacules + Ventouses", "+20 % de chances d'étourdir", ["tentacule", "ventouses"]],
    tortue: ["Tortue", "Carapace + Queue de lézard", "+10 PV et +3 de régénération", ["carapace", "lezard"]],
  };
  const POSTURES = { agressif: "Agressif", prudent: "Prudent", ruse: "Rusé" };
  const BAT = { agressif: "ruse", ruse: "prudent", prudent: "agressif" };
  const nomMorceau = (id, niv = 1) => MORCEAUX[id]?.fusion[Math.min(3, niv) - 1] || id;
  function combosDe(morceaux) {
    const ids = Object.values(morceaux || {}).map((m) => m.id);
    return Object.entries(COMBOS).filter(([, c]) => c[3].every((x) => ids.includes(x))).map(([k]) => k);
  }
  function stats(morceaux) {
    const s = { pv: 40, atq: 4, def: 0, vit: 5, esq: 0 };
    for (const { id, niv: n = 1 } of Object.values(morceaux || {})) {
      if (id === "cornes") s.atq += 2 * n; if (id === "pince") { s.atq += 3 * n; s.vit -= 1; } if (id === "griffes") s.atq += n;
      if (id === "carapace") { s.def += 2 * n; s.vit -= 1; } if (id === "ailes") { s.esq += 10 * n; s.vit += 2; }
      if (id === "lievre") { s.vit += 3 * n; s.esq += 4 * n; } if (id === "ventouses") s.pv += 8 * n;
      if (id === "sabots") { s.atq += n; s.def += n; } if (id === "massue") { s.atq += 4 * n; s.vit -= 2; }
    }
    const c = combosDe(morceaux);
    if (c.includes("crabe")) s.def += 2; if (c.includes("tortue")) s.pv += 10;
    return s;
  }

  // ------------------------------------------------------------ Dessin d'une bestiole (SVG)
  const TEINTES = ["#FF8A3D", "#4C9BFF", "#3CCB8B", "#B07CFF", "#FF5C8A", "#F2C94C", "#33C3D1", "#9AA0A6"];
  const teinte = (i) => TEINTES[((i % TEINTES.length) + TEINTES.length) % TEINTES.length];
  // Couleur d'un morceau selon son niveau (fusion) : normal, doré, brillant
  const NIV = ["#4A3B33", "#C98A12", "#E0263A"];
  function dessin(morceaux = {}, couleur = "#FF8A3D", taille = 160) {
    const m = (e) => morceaux[e] || null;
    const c = (e) => NIV[Math.min(3, m(e)?.niv || 1) - 1];
    const k = (e) => 1 + ((m(e)?.niv || 1) - 1) * 0.15;   // un morceau fusionné grossit
    const parts = { derriere: "", devant: "", pieds: "" };
    const t = m("tete"), b = m("bras"), d = m("dos"), p = m("pattes"), q = m("queue");
    // Dos (derrière le corps)
    if (d?.id === "ailes") parts.derriere += `<g fill="${c("dos")}" opacity=".85" transform="translate(100 96) scale(${k("dos")}) translate(-100 -96)"><path d="M70 92 C30 50 14 70 20 104 C34 100 50 104 66 112Z"/><path d="M130 92 C170 50 186 70 180 104 C166 100 150 104 134 112Z"/></g>`;
    if (d?.id === "carapace") parts.derriere += `<path d="M58 118 C52 70 148 70 142 118 C150 82 50 82 58 118Z" fill="${c("dos")}" transform="translate(100 100) scale(${k("dos") * 1.15}) translate(-100 -100)"/><path d="M60 100 C70 66 130 66 140 100" fill="none" stroke="${c("dos")}" stroke-width="14" stroke-linecap="round" transform="translate(100 100) scale(${k("dos")}) translate(-100 -100)"/>`;
    if (d?.id === "epines") parts.derriere += `<g fill="${c("dos")}" transform="translate(100 100) scale(${k("dos")}) translate(-100 -100)">${[[-46, 70], [-22, 58], [0, 54], [22, 58], [46, 70]].map(([x, y]) => `<path d="M${100 + x - 9} ${y + 22} L${100 + x * 1.15} ${y - 10} L${100 + x + 9} ${y + 22}Z"/>`).join("")}</g>`;
    // Queue (derrière)
    if (q?.id === "dard") parts.derriere += `<g transform="translate(140 140) scale(${k("queue")}) translate(-140 -140)"><path d="M138 140 C170 150 182 128 172 108" fill="none" stroke="${couleur}" stroke-width="10" stroke-linecap="round"/><path d="M164 112 L176 86 L184 114Z" fill="${c("queue")}"/></g>`;
    if (q?.id === "massue") parts.derriere += `<g transform="translate(140 140) scale(${k("queue")}) translate(-140 -140)"><path d="M136 142 C160 150 172 140 176 126" fill="none" stroke="${couleur}" stroke-width="10" stroke-linecap="round"/><circle cx="178" cy="120" r="13" fill="${c("queue")}"/><path d="M178 102v-6M192 112l5-4M194 128l6 2M164 110l-5-4" stroke="${c("queue")}" stroke-width="4" stroke-linecap="round"/></g>`;
    if (q?.id === "lezard") parts.derriere += `<path d="M136 144 C170 156 186 130 170 116 C160 108 150 120 160 126" fill="none" stroke="${c("queue") === NIV[0] ? couleur : c("queue")}" stroke-width="${9 * k("queue")}" stroke-linecap="round"/>`;
    // Pattes
    const pied = (x) => p?.id === "lievre" ? `<ellipse cx="${x}" cy="160" rx="${16 * k("pattes")}" ry="7" fill="${c("pattes") === NIV[0] ? couleur : c("pattes")}"/><rect x="${x - 5}" y="140" width="10" height="20" rx="5" fill="${couleur}"/>`
      : p?.id === "ventouses" ? `<rect x="${x - 5}" y="140" width="10" height="16" rx="5" fill="${couleur}"/><circle cx="${x}" cy="160" r="${8 * k("pattes")}" fill="${c("pattes") === NIV[0] ? "#E879A6" : c("pattes")}"/><circle cx="${x}" cy="160" r="3" fill="#fff" opacity=".6"/>`
      : p?.id === "sabots" ? `<rect x="${x - 6}" y="140" width="12" height="14" rx="5" fill="${couleur}"/><rect x="${x - 9 * k("pattes")}" y="152" width="${18 * k("pattes")}" height="10" rx="3" fill="${c("pattes")}"/>`
      : `<rect x="${x - 5}" y="140" width="10" height="18" rx="5" fill="${couleur}"/>`;
    parts.pieds = pied(82) + pied(118);
    // Bras (devant)
    const bras = (cote) => {
      const x = cote < 0 ? 52 : 148, s = -cote;
      if (b?.id === "pince") return `<g transform="translate(${x} 112) scale(${s * k("bras")} ${k("bras")})"><path d="M0 0 L-14 0" stroke="${couleur}" stroke-width="9" stroke-linecap="round"/><path d="M-12 -4 C-30 -20 -36 -2 -26 2 Z M-12 4 C-30 18 -34 2 -26 0Z" fill="${c("bras")}"/></g>`;
      if (b?.id === "griffes") return `<g transform="translate(${x} 112) scale(${s * k("bras")} ${k("bras")})"><path d="M0 0 L-14 2" stroke="${couleur}" stroke-width="9" stroke-linecap="round"/><path d="M-14 -4 l-12 -8 M-15 2 l-14 0 M-14 8 l-12 8" stroke="${c("bras")}" stroke-width="3.5" stroke-linecap="round"/></g>`;
      if (b?.id === "tentacule") return `<path d="M${x} 108 c${-14 * s} 6 ${-6 * s} 20 ${-22 * s} 26 c${-10 * s} 4 ${-14 * s} -6 ${-8 * s} -8" fill="none" stroke="${c("bras") === NIV[0] ? "#9B6BD8" : c("bras")}" stroke-width="${8 * k("bras")}" stroke-linecap="round"/>`;
      return `<path d="M${x} 112 l${-10 * s} 8" stroke="${couleur}" stroke-width="8" stroke-linecap="round"/>`;
    };
    parts.devant += bras(-1) + bras(1);
    // Tête
    let visage = `<circle cx="84" cy="102" r="9" fill="#fff"/><circle cx="116" cy="102" r="9" fill="#fff"/><circle cx="86" cy="104" r="4.5" fill="#1B1B1F"/><circle cx="114" cy="104" r="4.5" fill="#1B1B1F"/>`;
    visage += `<path d="M90 124 Q100 131 110 124" fill="none" stroke="#1B1B1F" stroke-width="3" stroke-linecap="round"/>`;
    if (t?.id === "crocs") visage += `<g fill="#fff" stroke="${c("tete")}" stroke-width="1.2"><path d="M91 124 l3 ${8 * k("tete")} l3 -7Z"/><path d="M103 126 l3 ${8 * k("tete")} l3 -8Z"/></g>`;
    if (t?.id === "oeil") visage += `<circle cx="100" cy="82" r="${8 * k("tete")}" fill="#fff" stroke="${c("tete")}" stroke-width="2.5"/><circle cx="100" cy="83" r="${3.5 * k("tete")}" fill="${c("tete") === NIV[0] ? "#7B3FE4" : c("tete")}"/>`;
    let cornes = "";
    if (t?.id === "cornes") cornes = `<g fill="${c("tete")}" transform="translate(100 70) scale(${k("tete")}) translate(-100 -70)"><path d="M72 76 C62 56 66 44 74 40 C74 54 80 64 86 72Z"/><path d="M128 76 C138 56 134 44 126 40 C126 54 120 64 114 72Z"/></g>`;
    const corps = `<ellipse cx="100" cy="112" rx="50" ry="44" fill="${couleur}"/><ellipse cx="88" cy="92" rx="18" ry="10" fill="#fff" opacity=".18"/>`;
    return `<svg viewBox="0 0 200 180" width="${taille}" height="${taille * 0.9}" aria-hidden="true">${parts.derriere}${parts.pieds}${cornes}${corps}${visage}${parts.devant}</svg>`;
  }

  // ------------------------------------------------------------ Serveur
  let moi = null, partie = null, canal = null, sondage = null, tempsEnvoye = null, tempsReelOk = false, ticSondage = 0, essaisTemps = 0;
  const DECALAGE_CLIENT = 1200 + Math.random() * 1000;
  let decalage = 0, meilleur = Infinity;
  const maintenant = () => Date.now() + decalage;

  async function appel(action, options = {}, code = partie?.code) {
    if (!moi) { BG.ouvrirPseudo(); throw new Error("Choisis d'abord ton pseudo."); }
    const t0 = Date.now();
    const { data, error } = await BG.sb.rpc("bestioles", { action, p_code: code ?? null, options });
    const t1 = Date.now();
    if (error) throw new Error(error.message || "Connexion au serveur impossible. Réessaie.");
    if (data?.maj_le && t1 - t0 < meilleur && (!partie || data.version > partie.version)) { meilleur = t1 - t0; decalage = new Date(data.maj_le).getTime() - (t0 + t1) / 2; }
    return data;
  }
  function recevoir(n) {
    if (!n || !n.id) return;
    if (partie && n.id === partie.id && n.version < partie.version) return;
    const avant = partie;
    partie = n;
    if (!avant || avant.manche !== n.manche || avant.statut !== n.statut) { choix = { morceau: null, posture: null }; }
    rendu();
  }
  function suivre(p) {
    arreter();
    recevoir(p);
    history.replaceState(null, "", "?code=" + p.code);
    canal = BG.direct("partie:" + p.id, { bs_parties: (e) => { if (e.eventType === "DELETE") return quitterVue(); recevoir(e.new); } })
      .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
    sondage = setInterval(async () => {
      if (!partie || document.hidden) return;
      if (tempsReelOk && ++ticSondage % 3) return;
      const { data } = await BG.sb.from("bs_parties").select("*").eq("id", partie.id).maybeSingle();
      if (data) recevoir(data); else quitterVue();
    }, 4000);
  }
  function arreter() { if (canal) BG.sb.removeChannel(canal); if (sondage) clearInterval(sondage); canal = sondage = null; }
  function quitterVue() { arreter(); partie = null; history.replaceState(null, "", location.pathname); montrer("accueil"); }

  // ------------------------------------------------------------ Outils
  const montrer = (nom) => document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
  const indexDe = (id) => partie.joueurs.findIndex((j) => j.id === id);
  const moiJ = () => partie.joueurs.find((j) => j.id === moi.id);
  function coeurs(pv) {
    return `<div class="bs-coeurs" title="${pv} PV de vie"><span class="bs-coeurs-barre"><i style="width:${Math.max(0, pv) / PV_DEPART * 100}%"></i></span><b>${Math.max(0, pv)}</b><small>/ ${PV_DEPART} PV</small></div>`;
  }

  // ------------------------------------------------------------ Affichage
  function rendu() {
    if (!partie) return montrer("accueil");
    if (!partie.joueurs.some((j) => j.id === moi.id)) return quitterVue();
    if (partie.statut === "salon") return renduSalon();
    if (partie.statut === "greffe") return renduGreffe();
    if (partie.statut === "combat") return renduCombat();
    renduFin();
  }

  // ---------- Salon
  function renduSalon() {
    montrer("salon");
    const hote = partie.hote === moi.id, n = partie.joueurs.length;
    $("#salon-code").textContent = partie.code;
    $("#salon-joueurs").innerHTML = partie.joueurs.map((j, i) => `<div class="puce-joueur" data-joueur="${j.id}"><span class="initiale" style="background:${teinte(i)}">${initiale(j.pseudo)}</span>${echapper(j.pseudo)}` +
      (j.id === partie.hote ? `<span class="hote">hôte</span>` : "") +
      (j.bot ? `<span class="hote">robot</span>` + (hote ? `<button type="button" class="bs-retirer" data-robot="${j.id}" aria-label="Retirer">×</button>` : "") : "") + `</div>`).join("");
    $("#ajouter-robot").style.display = hote && n < 8 ? "" : "none";
    BG.amis?.blocInviter($("#inviter-amis"), partie.code);
    $("#salon-info").textContent = !hote ? "En attente de l'hôte…" : n === 1 ? "Seul : tu affronteras des bestioles sauvages" : `${n} joueurs (8 max)`;
    $("#lancer").style.display = hote ? "" : "none";
  }

  // ---------- Greffe
  let choix = { morceau: null, posture: null };
  function renduGreffe() {
    montrer("greffe");
    const j = moiJ(), i = indexDe(moi.id);
    $("#greffe-manche").textContent = `Manche ${partie.manche} · greffe`;
    // Aperçu : ma bestiole avec le morceau choisi
    const apercu = choix.morceau ? greffer(j.morceaux, choix.morceau) : j.morceaux;
    $("#ma-bestiole").innerHTML = dessin(apercu, teinte(i), 220);
    $("#ma-vie").innerHTML = coeurs(j.pv);
    const s = stats(apercu);
    $("#mes-stats").innerHTML = [["PV", s.pv], ["Attaque", s.atq], ["Défense", s.def], ["Vitesse", s.vit], ["Esquive", s.esq + " %"]]
      .map(([n, v]) => `<span><small>${n}</small><b>${v}</b></span>`).join("");
    const combos = combosDe(apercu);
    $("#mes-combos").innerHTML = combos.map((k) => `<span class="bs-combo" title="${COMBOS[k][2]}"><b>${COMBOS[k][0]}</b> ${COMBOS[k][2]}</span>`).join("") +
      Object.values(apercu || {}).map((m) => `<span class="bs-morceau-pastille niv${m.niv}">${nomMorceau(m.id, m.niv)}${m.niv > 1 ? ` <i>niv. ${m.niv}</i>` : ""}</span>`).join("");

    const pret = !!j.pret || !j.vivant;
    $("#offres").innerHTML = (j.offres || []).map((id) => {
      const M = MORCEAUX[id], actuel = j.morceaux?.[M.e];
      const niv = actuel?.id === id ? Math.min(3, actuel.niv + 1) : 1;
      const tag = actuel?.id === id ? (actuel.niv >= 3 ? `<em class="max">Déjà au maximum</em>` : `<em class="fusion">Fusion ! niveau ${niv}</em>`)
        : actuel ? `<em class="remplace">Remplace ${nomMorceau(actuel.id, actuel.niv)}</em>` : `<em>${EMPLACEMENTS[M.e]}</em>`;
      const nouveaux = combosDe(greffer(j.morceaux, id)).filter((k) => !combosDe(j.morceaux).includes(k));
      return `<button type="button" class="bs-offre${choix.morceau === id ? " choisie" : ""}" data-morceau="${id}" ${pret ? "disabled" : ""}>` +
        `<span class="bs-offre-dessin">${dessin({ [M.e]: { id, niv } }, "#D9D4CC", 92)}</span>` +
        `<b>${nomMorceau(id, niv)}</b>${tag}<span class="bs-effet">${M.effet(niv)}</span>` +
        (nouveaux.length ? `<span class="bs-nouveau-combo">Combo ${nouveaux.map((k) => COMBOS[k][0]).join(", ")} !</span>` : "") + `</button>`;
    }).join("");
    document.querySelectorAll("#postures [data-posture]").forEach((b) => { b.classList.toggle("choisie", choix.posture === b.dataset.posture); b.disabled = pret; });
    $("#valider").style.display = pret ? "none" : "";
    $("#valider").disabled = !choix.morceau || !choix.posture;
    $("#valider").textContent = !choix.morceau ? "Choisis un morceau" : !choix.posture ? "Choisis une posture" : "Prêt !";
    const vivants = partie.joueurs.filter((x) => x.vivant), prets = vivants.filter((x) => x.pret).length;
    $("#attente").textContent = !j.vivant ? "Ta bestiole est éliminée : tu regardes la suite." : pret ? `En attente des autres (${prets}/${vivants.length})…` : "";

    // Les autres bestioles (morceaux visibles, choix de cette manche compris)
    $("#autres").innerHTML = partie.joueurs.map((x, k) => x.id === moi.id ? "" :
      `<div class="bs-autre${x.vivant ? "" : " elimine"}">${dessin(x.morceaux, teinte(k), 96)}<b data-joueur="${x.id}">${echapper(x.pseudo)}</b>${coeurs(x.pv)}<small>${!x.vivant ? "Éliminé" : x.pret ? "Prêt" : "Réfléchit…"}</small></div>`).join("") || `<p class="bs-aide">Tu joues seul : ton adversaire sera une bestiole sauvage.</p>`;
  }
  function greffer(morceaux, id) {
    const e = MORCEAUX[id].e, actuel = morceaux?.[e];
    return { ...(morceaux || {}), [e]: { id, niv: actuel?.id === id ? Math.min(3, actuel.niv + 1) : 1 } };
  }
  $("#offres").addEventListener("click", (e) => { const b = e.target.closest("[data-morceau]"); if (!b || b.disabled) return; choix.morceau = b.dataset.morceau; renduGreffe(); });
  $("#postures").addEventListener("click", (e) => { const b = e.target.closest("[data-posture]"); if (!b || b.disabled) return; choix.posture = b.dataset.posture; renduGreffe(); });
  $("#valider").addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true; $("#erreur-greffe").textContent = "";
    try { recevoir(await appel("valider", choix)); }
    catch (err) { $("#erreur-greffe").textContent = err.message; b.disabled = false; }
  });

  // ---------- Combat : le journal est rejoué à partir de partie.debut, au même rythme partout
  let combatCle = null, monDuel = null, etapeVue = -1;
  function nomCombattant(d, cote) {
    const k = cote === 0 ? d.a : d.b;
    return k < 0 ? "Bestiole sauvage" : partie.joueurs[k]?.pseudo || "?";
  }
  function morceauxCombattant(d, cote) { const k = cote === 0 ? d.a : d.b; return k < 0 ? d.sauvage : partie.joueurs[k]?.morceaux; }
  function renduCombat() {
    montrer("combat");
    const cle = `${partie.id}:${partie.numero}:${partie.manche}`;
    const iMoi = indexDe(moi.id);
    if (combatCle !== cle) {
      combatCle = cle; etapeVue = -1;
      monDuel = partie.duels.find((d) => d.a === iMoi || d.b === iMoi) || partie.duels[0];
      const d = monDuel;
      // Je suis toujours à gauche
      const moiADroite = d && d.b === iMoi;
      d._g = moiADroite ? 1 : 0;
      [0, 1].forEach((cote) => {
        const reel = cote === 0 ? d._g : 1 - d._g;
        const k = reel === 0 ? d.a : d.b;
        const el = $(`#c${cote}`);
        el.querySelector(".bs-nom").innerHTML = `${echapper(nomCombattant(d, reel))}${k === iMoi ? " <small>toi</small>" : ""}`;
        el.querySelector(".bs-bestiole").innerHTML = dessin(morceauxCombattant(d, reel), k < 0 ? "#8D7B6A" : teinte(k), 190);
        el.querySelector(".bs-bulles").innerHTML = "";
        el.className = "bs-combattant" + (cote === 1 ? " miroir" : "");
      });
      const [p0, p1] = [d.postures[d._g], d.postures[1 - d._g]];
      const avantage = BAT[p0] === p1 ? "Ta posture l'emporte : +35 % de dégâts" : BAT[p1] === p0 ? "Sa posture l'emporte : il frappe 35 % plus fort" : "Postures égales";
      $("#duel-postures").innerHTML = `<span>${POSTURES[p0] || "?"}</span><b>contre</b><span>${POSTURES[p1] || "?"}</span><small>${d.a === iMoi || d.b === iMoi ? avantage : ""}</small>`;
      $("#resultat").innerHTML = ""; $("#resultat").className = "bs-resultat";
      $("#combat-manche").textContent = `Manche ${partie.manche} · combat`;
      majBarres(d, [d.pvmax[0], d.pvmax[1]]);
    }
    renduAutresDuels();
  }
  function majBarres(d, pv) {
    [0, 1].forEach((cote) => {
      const reel = cote === 0 ? d._g : 1 - d._g;
      const el = $(`#c${cote} .bs-barre`), max = d.pvmax[reel], v = Math.max(0, pv[reel]);
      el.querySelector("i").style.width = (v / max * 100) + "%";
      el.querySelector("i").classList.toggle("bas", v / max < .3);
      el.querySelector("span").textContent = `${v} / ${max}`;
    });
  }
  function bulle(cote, texte, classe) {
    const zone = $(`#c${cote} .bs-bulles`);
    const b = document.createElement("span");
    b.className = "bs-bulle " + classe; b.textContent = texte;
    zone.appendChild(b);
    setTimeout(() => b.remove(), 1100);
  }
  function animer(cote, classe) { const el = $(`#c${cote}`); el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); }
  const TEXTES = { esquive: "Esquive !", etourdi: "Étourdi…" };
  function jouerEtape(d, e) {
    const acteur = e.q === d._g ? 0 : 1, cible = 1 - acteur;   // côté à l'écran
    if (e.t === "coup" || e.t === "crit") {
      animer(acteur, "attaque"); animer(cible, "touche");
      bulle(cible, `-${e.d}`, e.t === "crit" ? "crit" : "degat");
      if (e.t === "crit") bulle(cible, "Critique !", "info");
      if (e.v > 0) bulle(acteur, `+${e.v}`, "soin");
      if (e.s) bulle(cible, "Étourdi !", "info");
      BG.son?.(e.t === "crit" ? 180 : 240, 0.05, "square", 0.025);
    } else if (e.t === "esquive") { animer(acteur, "attaque"); animer(cible, "esquive"); bulle(cible, "Esquive !", "info"); }
    else if (e.t === "poison") { animer(acteur, "touche"); bulle(acteur, `-${e.d}`, "poison"); }
    else if (e.t === "soin") bulle(acteur, `+${e.d}`, "soin");
    else if (e.t === "renvoi") { bulle(cible, `-${e.d}`, "degat"); bulle(acteur, "Épines", "info"); }
    else if (e.t === "etourdi") bulle(acteur, TEXTES.etourdi, "info");
    majBarres(d, e.pv);
  }
  function finDuel(d) {
    const iMoi = indexDe(moi.id);
    const gagnantK = d.gagnant === 0 ? d.a : d.b;
    const perdantCote = (d.gagnant === d._g) ? 1 : 0;
    $(`#c${perdantCote}`).classList.add("ko");
    const concerne = d.a === iMoi || d.b === iMoi;
    const r = $("#resultat");
    if (concerne) {
      const gagne = gagnantK === iMoi;
      r.className = "bs-resultat visible " + (gagne ? "gagne" : "perdu");
      r.innerHTML = gagne ? `<b>Victoire !</b><span>Ta bestiole tient bon.</span>` : `<b>Défaite</b><span>Tu perds ${d.perte} PV de vie.</span>`;
    } else {
      r.className = "bs-resultat visible";
      r.innerHTML = `<b>${echapper(gagnantK < 0 ? "La bestiole sauvage" : partie.joueurs[gagnantK]?.pseudo)} gagne</b>`;
    }
  }
  function renduAutresDuels() {
    const autres = partie.duels.filter((d) => d !== monDuel);
    $("#autres-duels").innerHTML = autres.map((d) => {
      const nom = (c) => echapper(nomCombattant(d, c));
      return `<div class="bs-mini-duel" data-cle="${d.a}-${d.b}"><span>${nom(0)}</span><b>contre</b><span>${nom(1)}</span><em></em></div>`;
    }).join("") || `<p class="bs-aide">Pas d'autre duel cette manche.</p>`;
  }

  // ---------- Fin
  function renduFin() {
    montrer("fin");
    const iMoi = indexDe(moi.id);
    const ordre = partie.joueurs.map((j, k) => ({ j, k })).sort((a, b) => (b.j.vivant - a.j.vivant) || ((b.j.elimine || 99) - (a.j.elimine || 99)) || (b.j.victoires - a.j.victoires));
    const premier = ordre[0];
    const seul = partie.joueurs.length === 1;
    $("#fin-bestiole").innerHTML = dessin(premier.j.morceaux, teinte(premier.k), 200);
    $("#fin-titre").textContent = seul ? `Tu as tenu ${partie.manche} manche${partie.manche > 1 ? "s" : ""}` : premier.j.vivant ? `${premier.j.pseudo} gagne !` : "Fin de partie";
    $("#fin-detail").textContent = seul ? `${premier.j.victoires || 0} duel${(premier.j.victoires || 0) > 1 ? "s" : ""} gagné${(premier.j.victoires || 0) > 1 ? "s" : ""} contre les bestioles sauvages.` : `${partie.manche} manches de combat`;
    $("#fin-classement").innerHTML = ordre.map(({ j, k }, r) => `<div class="bs-classe${k === iMoi ? " moi" : ""}"><span class="rang">${r + 1}</span>${dessin(j.morceaux, teinte(k), 56)}` +
      `<span class="nom"><b data-joueur="${j.id}">${echapper(j.pseudo)}</b><small>${j.vivant ? "Survivant" : `Éliminé à la manche ${j.elimine}`} · ${j.victoires || 0} victoire${(j.victoires || 0) > 1 ? "s" : ""}</small></span></div>`).join("");
    $("#rejouer").style.display = partie.hote === moi.id ? "" : "none";
  }

  // ------------------------------------------------------------ Horloge : chrono de greffe, lecture du combat, phase suivante
  setInterval(() => {
    const p = partie;
    if (!p || !["greffe", "combat"].includes(p.statut) || !p.fin_phase) return;
    const t = maintenant(), fin = new Date(p.fin_phase).getTime();
    if (p.statut === "greffe") {
      const reste = Math.max(0, Math.ceil((fin - t) / 1000));
      $("#greffe-chrono").textContent = reste + " s";
      $("#greffe-chrono").classList.toggle("urgent", reste <= 8);
    } else if (monDuel) {
      const d = monDuel, debut = new Date(p.debut).getTime();
      const etape = Math.floor((t - debut) / PAS);
      $("#combat-etat").textContent = t < debut ? "Prêts…" : etape < d.journal.length ? "Combat !" : "Terminé";
      // Rattrape les étapes en retard (onglet en arrière-plan) sans les animer toutes
      if (etape >= 0 && etape > etapeVue) {
        const derniere = Math.min(etape, d.journal.length - 1);
        if (derniere - etapeVue > 3) { etapeVue = derniere - 1; majBarres(d, d.journal[etapeVue]?.pv || d.pvmax); }
        while (etapeVue < derniere) { etapeVue++; jouerEtape(d, d.journal[etapeVue]); }
        if (etape >= d.journal.length && !$("#resultat").classList.contains("visible")) finDuel(d);
      }
      // Autres duels : juste le résultat une fois fini
      p.duels.forEach((x) => {
        if (x === d) return;
        const el = document.querySelector(`.bs-mini-duel[data-cle="${x.a}-${x.b}"] em`);
        if (el && etape >= x.journal.length && !el.textContent) el.textContent = `${nomCombattant(x, x.gagnant)} gagne`;
      });
    }
    const cle = `${p.id}:${p.statut}:${p.manche}:${p.version}`;
    if (t > fin + 400 + (p.hote === moi?.id ? 0 : DECALAGE_CLIENT) && tempsEnvoye !== cle) {
      tempsEnvoye = cle;
      appel("temps").then((r) => {
        essaisTemps = 0;
        if (r?.version === p.version) setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, 700);
        recevoir(r);
      }).catch(() => setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, Math.min(8000, 2000 * 2 ** essaisTemps++)));
    }
  }, 120);

  // ------------------------------------------------------------ Boutons
  function bouton(sel, zone, action) {
    $(sel).addEventListener("click", async (e) => {
      e.preventDefault();
      const b = e.currentTarget; b.disabled = true; $(zone).textContent = "";
      try { await action(); } catch (err) { $(zone).textContent = err.message; } finally { b.disabled = false; }
    });
  }
  bouton("#creer", "#erreur-accueil", async () => suivre(await appel("creer", {}, null)));
  bouton("#lancer", "#erreur-salon", async () => recevoir(await appel("lancer")));
  bouton("#quitter", "#erreur-salon", async () => { await appel("quitter"); quitterVue(); });
  bouton("#rejouer", "#erreur-fin", async () => recevoir(await appel("rejouer")));
  bouton("#ajouter-robot", "#erreur-salon", async () => recevoir(await appel("robot")));
  $("#salon-joueurs").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-robot]"); if (!b) return;
    try { recevoir(await appel("retirer_robot", { id: b.dataset.robot })); } catch (err) { $("#erreur-salon").textContent = err.message; }
  });
  $("#form-rejoindre").addEventListener("submit", async (e) => {
    e.preventDefault(); $("#erreur-accueil").textContent = "";
    try { suivre(await appel("rejoindre", {}, $("#champ-code").value)); } catch (err) { $("#erreur-accueil").textContent = err.message; }
  });
  $("#champ-code").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });
  $("#copier-lien").addEventListener("click", async (e) => {
    const lien = location.origin + location.pathname + "?code=" + partie.code;
    try { await navigator.clipboard.writeText(lien); e.target.textContent = "Lien copié !"; } catch { e.target.textContent = lien; }
    setTimeout(() => { e.target.textContent = "Copier le lien d'invitation"; }, 2500);
  });

  // ------------------------------------------------------------ Démarrage
  $("#accueil-bestiole").innerHTML = dessin({ tete: { id: "cornes", niv: 1 }, bras: { id: "pince", niv: 2 }, dos: { id: "ailes", niv: 1 }, queue: { id: "dard", niv: 1 }, pattes: { id: "sabots", niv: 1 } }, "#FF8A3D", 190);
  async function demarrer(joueur) {
    if (!joueur || moi) return;
    moi = joueur;
    const code = new URLSearchParams(location.search).get("code");
    if (!code) return montrer("accueil");
    try { suivre(await appel("rejoindre", {}, code)); } catch (err) { montrer("accueil"); $("#erreur-accueil").textContent = err.message; }
  }
  montrer("accueil");
  document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
  BG.pret.then(() => demarrer(BG.joueur));
  BG.bestioles = { dessin };
})();
