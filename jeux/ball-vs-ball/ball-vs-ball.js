// Ball vs Ball : 1 contre 1, chaque joueur est une boule avec sa photo de profil.
// 1. Placement : le rouge (gauche) et le bleu (droite) appuient dans leur zone, tirent vers l'arrière pour viser, puis lâchent.
// 2. Combat : le serveur donne une heure de départ ; chaque écran rejoue exactement la même simulation (pas fixe, mêmes nombres).
//    Chaque choc retire 5 PV aux deux boules. Le premier écran qui voit la fin l'envoie au serveur.
(() => {
  const PV_DEPART = 100, DEGATS = 5;
  const TAILLE = 640, MILIEU = TAILLE / 2;
  const RAYON = 48, VITESSE = 420, ANNEAU = 6;   // ANNEAU : épaisseur du contour de couleur
  const PAS = 1 / 240;
  const ATTENTE_CHOC = 72;   // pas de simulation (0,3 s) entre deux dégâts pour la même paire de boules
  const COULEURS = [
    { nom: "Rouge", fond: "#ff4d5e", bord: "#d6283f", zone: "rgba(255,77,94,.16)", lueur: "rgba(255,77,94,.6)" },
    { nom: "Bleu", fond: "#3fa9ff", bord: "#1677c9", zone: "rgba(63,169,255,.16)", lueur: "rgba(63,169,255,.6)" },
    { nom: "Vert", fond: "#3ee08f", bord: "#17a35e", zone: "rgba(62,224,143,.15)", lueur: "rgba(62,224,143,.6)" },
    { nom: "Jaune", fond: "#ffc83d", bord: "#d19a00", zone: "rgba(255,200,61,.15)", lueur: "rgba(255,200,61,.6)" },
  ];
  // Zones de départ (comme le serveur, bvb_zone) : 2 = moitiés, 3 = bandes verticales, 4 = carrés.
  function zone(place, n) {
    if (n === 4) { const c = place % 2, l = Math.floor(place / 2); return { x0: c * 320, x1: (c + 1) * 320, y0: l * 320, y1: (l + 1) * 320 }; }
    const w = TAILLE / (n === 3 ? 3 : 2);
    return { x0: place * w, x1: (place + 1) * w, y0: 0, y1: TAILLE };
  }
  const nbJoueurs = (p) => p.joueurs.length;
  const places = (p) => Array.from({ length: nbJoueurs(p) }, (_, i) => i);

  const jeu = BG.partieCommune({
    rpc: "ball_vs_ball", table: "bvb_parties", minJoueurs: 2, salonJoueursPerso: true,
    rendu: { salon: renduSalon, jeu: renduJeu, fin: renduFin },
    tic,
  });
  const { $, echapper: esc } = jeu;
  const moi = () => jeu.partie?.joueurs.find((j) => j.id === jeu.moi?.id) || {};
  const joueurPlace = (p, place) => p.joueurs.find((j) => j.place === place) || {};

  // ------------------------------------------------------------ Photos de profil
  const photos = {};
  function photo(j) {
    if (!j?.avatar) return null;
    if (!photos[j.avatar]) { const im = new Image(); im.decoding = "async"; im.src = j.avatar; photos[j.avatar] = im; }
    const im = photos[j.avatar];
    return im.complete && im.naturalWidth ? im : null;
  }
  const pastille = (j, place) => j?.avatar
    ? `<span class="bvb-pp" style="--c:${COULEURS[place]?.fond || "#888"}"><img src="${esc(j.avatar)}" alt=""></span>`
    : `<span class="bvb-pp" style="--c:${COULEURS[place]?.fond || "#888"}"><b>${j?.test ? "🎯" : esc((j?.pseudo || "?")[0].toUpperCase())}</b></span>`;

  // ------------------------------------------------------------ Salon
  function renduSalon(p) {
    const hote = p.hote === jeu.moi.id;
    const liste = [p.joueurs.find((j) => j.id === p.hote), ...p.joueurs.filter((j) => j.id !== p.hote)];
    const siege = (j, place) => j
      ? `<div class="bvb-siege" data-place="${place}">${pastille(j, place)}<b>${esc(j.pseudo)}</b><small>${[j.id === jeu.moi.id ? "Toi" : j.test ? "Entraînement" : "", COULEURS[place].nom].filter(Boolean).join(" · ")}</small></div>`
      : `<div class="bvb-siege vide" data-place="${place}"><span class="bvb-pp vide"><b>?</b></span><b>En attente…</b><small>Invite un ami</small></div>`;
    const sieges = liste.map((j, i) => siege(j, i));
    if (liste.length < 4) sieges.push(siege(null, liste.length));
    jeu.poser("#bvb-duel", sieges.join(`<span class="vs">VS</span>`));
    const test = p.joueurs.some((j) => j.test);
    jeu.poser("#bvb-test", !hote ? "" : (p.joueurs.length < 4 ? `<button type="button" class="bouton bvb-bouton-test" data-test="ajouter_test">🎯 Ajouter une bille test</button>` : "") +
      (test ? `<button type="button" class="bouton lien" data-test="retirer_test">Retirer les billes test</button>` : ""));
    $("#salon-info").textContent = p.joueurs.length < 2 ? "Invite des amis (jusqu'à 4 joueurs), ou entraîne-toi contre des billes test."
      : `${p.joueurs.length} joueurs${hote ? "" : " · en attente de l'hôte…"}`;
  }
  $("#bvb-test").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-test]"); if (!b) return;
    b.disabled = true; $("#erreur-salon").textContent = "";
    try { jeu.recevoir(await jeu.appel(b.dataset.test)); } catch (err) { $("#erreur-salon").textContent = err.message; }
    b.disabled = false;   // le bouton reste le même d'un ajout à l'autre : on le réactive toujours
  });

  // ------------------------------------------------------------ Simulation (identique sur tous les écrans)
  function departs(p) {
    return places(p).map((place) => {
      const j = joueurPlace(p, place), d = j.depart || {};
      return { place, x: +d.x, y: +d.y, vx: +d.dx * VITESSE, vy: +d.dy * VITESSE, pv: PV_DEPART };
    });
  }
  function normaliser(b) { const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1; b.vx = b.vx / v * VITESSE; b.vy = b.vy / v * VITESSE; }
  // Un pas de simulation ; renvoie le point du choc s'il y en a eu un.
  function pas(bs) {
    for (const b of bs) {
      if (b.pv <= 0) continue;
      b.x += b.vx * PAS; b.y += b.vy * PAS;
      if (b.x < RAYON) { b.x = RAYON; b.vx = Math.abs(b.vx); }
      if (b.x > TAILLE - RAYON) { b.x = TAILLE - RAYON; b.vx = -Math.abs(b.vx); }
      if (b.y < RAYON) { b.y = RAYON; b.vy = Math.abs(b.vy); }
      if (b.y > TAILLE - RAYON) { b.y = TAILLE - RAYON; b.vy = -Math.abs(b.vy); }
    }
    const chocs = [];
    bs.n = (bs.n || 0) + 1; bs.dernierChoc ||= {};
    for (let i = 0; i < bs.length; i++) for (let k = i + 1; k < bs.length; k++) {   // toujours le même ordre : même résultat partout
      const a = bs[i], b = bs[k];
      if (a.pv <= 0 || b.pv <= 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d >= RAYON * 2 || d === 0) continue;
      const nx = dx / d, ny = dy / d, recouvre = RAYON * 2 - d;
      a.x -= nx * recouvre / 2; a.y -= ny * recouvre / 2; b.x += nx * recouvre / 2; b.y += ny * recouvre / 2;
      const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny;
      if (va - vb <= 0) continue;
      a.vx += (vb - va) * nx; a.vy += (vb - va) * ny; b.vx += (va - vb) * nx; b.vy += (va - vb) * ny;
      normaliser(a); normaliser(b);
      // Deux boules coincées contre un mur rebondissent l'une sur l'autre très vite : pas de dégâts deux fois en moins de 0,3 s.
      const cle = i * 4 + k;
      if (bs.n - (bs.dernierChoc[cle] ?? -1e9) < ATTENTE_CHOC) continue;
      bs.dernierChoc[cle] = bs.n;
      a.pv = Math.max(0, a.pv - DEGATS); b.pv = Math.max(0, b.pv - DEGATS);
      chocs.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, i, k });
    }
    return chocs;
  }
  const termine = (bs) => bs.filter((b) => b.pv > 0).length <= 1;

  // État affiché du combat en cours (rejoué depuis le départ si on arrive en retard).
  let sim = null;
  function preparerSim(p) {
    const cle = `${p.id}:${p.numero}`;
    if (sim?.cle === cle) return sim;
    const bs = departs(p);
    sim = { cle, bs, n: 0, fini: false, envoye: false, textes: [], etincelles: [], secousse: 0, flash: bs.map(() => 0), mort: bs.map(() => 0) };
    return sim;
  }
  function avancerSim(p, maintenant) {
    const s = preparerSim(p);
    const cible = Math.floor(Math.max(0, maintenant - new Date(p.debut).getTime()) / 1000 / PAS);
    while (s.n < cible && !s.fini) {
      const chocs = pas(s.bs); s.n++;
      if (chocs.length) {
        if (cible - s.n < 60) chocs.forEach((c) => effetChoc(s, c));   // arrivé en retard : pas d'effets pour les chocs déjà passés
        if (termine(s.bs)) { s.fini = true; finir(s); }
      }
    }
  }
  function effetChoc(s, c) {
    [c.i, c.k].forEach((i) => { const b = s.bs[i]; s.flash[i] = 1; s.textes.push({ x: b.x, y: b.y - RAYON - 8, txt: `−${DEGATS}`, couleur: COULEURS[i].fond, vie: 0.9 }); });
    for (let k = 0; k < 14; k++) { const ang = (k / 14) * Math.PI * 2, v = 160 + (k % 3) * 80; s.etincelles.push({ x: c.x, y: c.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vie: 0.4 }); }
    s.secousse = 6;
    BG.son?.(230, 0.07, "square", 0.04);
  }
  function finir(s) {
    if (s.envoye || moi().place == null) return;
    s.envoye = true;
    const pv = s.bs.map((b) => b.pv), vivants = s.bs.filter((b) => b.pv > 0);
    const gagnant = vivants.length === 1 ? vivants[0].place : -1;   // 0 vivant = égalité
    // Laisse le temps de voir le dernier choc avant l'écran de fin.
    setTimeout(async () => {
      try { jeu.recevoir(await jeu.appel("fin", { gagnant, pv, duree: Math.round(s.n * PAS) })); } catch { /* l'autre écran l'a déjà envoyé */ }
    }, 1600);
  }

  // ------------------------------------------------------------ Placement (appuyer, tirer vers l'arrière, lâcher)
  const canvas = $("#bvb-canvas"), ctx = canvas.getContext("2d");
  let visee = null;      // { x, y, tx, ty } pendant l'appui
  let monDepart = null;  // départ envoyé (en attendant la réponse)
  const zoneDe = (place) => { const z = zone(place, nbJoueurs(jeu.partie)); return { x0: z.x0 + RAYON, x1: z.x1 - RAYON, y0: z.y0 + RAYON, y1: z.y1 - RAYON }; };
  function pointCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * TAILLE, y: (e.clientY - r.top) / r.height * TAILLE };
  }
  const borne = (v, a, b) => Math.max(a, Math.min(b, v));
  function peutViser() { const p = jeu.partie, m = moi(); return p?.statut === "placement" && m.place != null && !m.depart && !monDepart; }
  let alerte = "";
  canvas.addEventListener("pointerdown", (e) => {
    if (!peutViser()) return;
    const pt = pointCanvas(e), z = zoneDe(moi().place);
    if (pt.x < z.x0 - RAYON || pt.x > z.x1 + RAYON || pt.y < z.y0 - RAYON || pt.y > z.y1 + RAYON) { alerte = "Appuie dans ta zone !"; return; }
    alerte = "";
    canvas.setPointerCapture(e.pointerId);
    visee = { x: borne(pt.x, z.x0, z.x1), y: borne(pt.y, z.y0, z.y1), tx: pt.x, ty: pt.y };
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => { if (!visee) return; const pt = pointCanvas(e); visee.tx = pt.x; visee.ty = pt.y; });
  async function lacher() {
    if (!visee) return;
    const v = visee; visee = null;
    const dx = v.x - v.tx, dy = v.y - v.ty;
    if (Math.sqrt(dx * dx + dy * dy) < 24) { alerte = "Garde le doigt appuyé et tire vers l'arrière pour viser."; return; }
    monDepart = { x: v.x, y: v.y, a: Math.atan2(dy, dx) };
    try { jeu.recevoir(await jeu.appel("placer", monDepart)); }
    catch (err) { monDepart = null; $("#erreur-jeu").textContent = err.message; }
  }
  canvas.addEventListener("pointerup", lacher);
  canvas.addEventListener("pointercancel", () => { visee = null; });

  // ------------------------------------------------------------ Rendu
  function majBarres(p, pv) {
    const el = jeu.poser("#bvb-barres", places(p).map((place) => {
      const j = joueurPlace(p, place), v = pv ? pv[place] : PV_DEPART;
      return `<div class="bvb-barre${v <= 0 ? " ko" : ""}" data-b="${place}">${pastille(j, place)}<div class="bvb-barre-infos"><b>${esc(j.pseudo || "?")}${j.id === jeu.moi.id ? " (toi)" : ""}</b>` +
        `<div class="bvb-jauge"><i style="width:${v / PV_DEPART * 100}%"></i></div></div><span>${v}</span></div>`;
    }).join(""));
    if (el) el.dataset.n = nbJoueurs(p);
  }
  function renduJeu(p) {
    if (p.statut === "placement") { sim = null; if (moi().depart) monDepart = null; majBarres(p); }
    if (p.statut !== "placement") { visee = null; monDepart = null; }
    if (p.statut === "combat") preparerSim(p);
    $("#erreur-jeu").textContent = "";
  }
  function consigne(p, t) {
    const m = moi();
    if (p.statut === "placement") {
      const reste = Math.max(0, Math.ceil((new Date(p.fin_phase).getTime() - t) / 1000));
      const attente = p.joueurs.filter((j) => j.id !== m.id && !j.depart).map((j) => esc(j.pseudo));
      const n = nbJoueurs(p);
      const nomZone = n === 4 ? ["en haut à gauche", "en haut à droite", "en bas à gauche", "en bas à droite"][m.place] : n === 3 ? ["à gauche", "au milieu", "à droite"][m.place] : ["à gauche", "à droite"][m.place];
      const txt = m.place == null ? "Les joueurs choisissent leur départ…"
        : m.depart || monDepart ? `✅ Prêt ! ${attente.length ? `En attente de ${attente.join(", ")}…` : ""}`
        : alerte ? `<b>${esc(alerte)}</b>`
        : `Appuie dans <b style="color:${COULEURS[m.place].fond}">ta zone ${COULEURS[m.place].nom.toLowerCase()} (${nomZone})</b>, garde appuyé et tire vers l'arrière pour viser, puis lâche.`;
      return `${txt} <span class="bvb-secondes${reste <= 5 ? " urgent" : ""}">${reste} s</span>`;
    }
    if (p.statut === "combat") {
      const avant = new Date(p.debut).getTime() - t;
      return avant > 0 ? "Prêts…" : "Combat !";
    }
    return "";
  }

  function dessinerBoule(x, y, j, place, pv, flash, mort) {
    const c = COULEURS[place], ech = 1 - mort * 0.6, alpha = 1 - mort;
    if (alpha <= 0) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(ech, ech);
    ctx.shadowColor = c.lueur; ctx.shadowBlur = 24;
    ctx.fillStyle = c.bord; ctx.beginPath(); ctx.arc(0, 0, RAYON, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    const im = photo(j);
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, RAYON - ANNEAU, 0, Math.PI * 2); ctx.clip();
    if (im) {
      const r = Math.max((RAYON * 2) / im.naturalWidth, (RAYON * 2) / im.naturalHeight);
      ctx.drawImage(im, -im.naturalWidth * r / 2, -im.naturalHeight * r / 2, im.naturalWidth * r, im.naturalHeight * r);
    } else {
      const g = ctx.createRadialGradient(-RAYON * 0.35, -RAYON * 0.4, RAYON * 0.1, 0, 0, RAYON);
      g.addColorStop(0, "#fff"); g.addColorStop(0.2, c.fond); g.addColorStop(1, c.bord);
      ctx.fillStyle = g; ctx.fillRect(-RAYON, -RAYON, RAYON * 2, RAYON * 2);
      ctx.fillStyle = "#fff"; ctx.font = "900 34px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(j?.test ? "🎯" : (j?.pseudo || "?")[0].toUpperCase(), 0, 2);
    }
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.7})`; ctx.fillRect(-RAYON, -RAYON, RAYON * 2, RAYON * 2); }
    ctx.restore();
    if (pv != null) {   // PV dans un petit onglet qui remonte de l'anneau, en bas de la boule (rien ne dépasse du cercle)
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, RAYON, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = c.bord; ctx.beginPath(); ctx.roundRect(-22, RAYON - ANNEAU - 14, 44, 30, [9, 9, 0, 0]); ctx.fill();
      ctx.restore();
      // Chiffre centré pile entre le haut de l'onglet et le bas de la boule (centrage sur le dessin réel des chiffres).
      ctx.fillStyle = "#fff"; ctx.font = "900 17px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      const m = ctx.measureText(String(pv)), milieu = ((RAYON - ANNEAU - 14) + RAYON) / 2;
      ctx.fillText(String(pv), 0, milieu + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    }
    ctx.restore();
  }
  function fleche(x, y, ang, couleur) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = couleur; ctx.fillStyle = couleur; ctx.lineWidth = 6; ctx.setLineDash([10, 9]);
    ctx.beginPath(); ctx.moveTo(RAYON + 6, 0); ctx.lineTo(RAYON + 110, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(RAYON + 128, 0); ctx.lineTo(RAYON + 104, -14); ctx.lineTo(RAYON + 104, 14); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function dessiner(p, t) {
    const dpr = window.devicePixelRatio || 1, cote = canvas.clientWidth || TAILLE;
    if (canvas.width !== Math.round(cote * dpr)) canvas.width = canvas.height = Math.round(cote * dpr);
    const k = canvas.width / TAILLE;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const s = p.statut === "combat" ? sim : null;
    if (s?.secousse > 0) ctx.translate((Math.random() - 0.5) * s.secousse, (Math.random() - 0.5) * s.secousse);
    const g = ctx.createLinearGradient(0, 0, 0, TAILLE);
    g.addColorStop(0, "#1d2a5c"); g.addColorStop(1, "#141d42");
    ctx.fillStyle = g; ctx.fillRect(0, 0, TAILLE, TAILLE);
    ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1;
    for (let x = 40; x < TAILLE; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, TAILLE); ctx.moveTo(0, x); ctx.lineTo(TAILLE, x); ctx.stroke(); }
    ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 6; ctx.strokeRect(3, 3, TAILLE - 6, TAILLE - 6);

    const m = moi();
    if (p.statut === "placement") {
      // Les deux zones de départ, séparées au milieu.
      const n = nbJoueurs(p);
      places(p).forEach((place) => {
        const z = zone(place, n), cx = (z.x0 + z.x1) / 2, cy = (z.y0 + z.y1) / 2;
        ctx.fillStyle = COULEURS[place].zone; ctx.fillRect(z.x0 + 3, z.y0 + 3, z.x1 - z.x0 - 6, z.y1 - z.y0 - 6);
        if (m.place === place && !m.depart && !monDepart) {
          ctx.strokeStyle = COULEURS[place].fond; ctx.lineWidth = 4; ctx.setLineDash([14, 10]);
          ctx.strokeRect(z.x0 + 10, z.y0 + 10, z.x1 - z.x0 - 20, z.y1 - z.y0 - 20); ctx.setLineDash([]);
        }
        ctx.fillStyle = "rgba(255,255,255,.65)"; ctx.font = "800 17px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center";
        ctx.fillText(`${joueurPlace(p, place).pseudo || "?"}`, cx, z.y0 + 36);
        const j = joueurPlace(p, place);
        if (place !== m.place && j.depart) { ctx.fillStyle = "#fff"; ctx.font = "800 22px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.fillText("✅ Prêt", cx, cy); }
      });
      // Séparations entre les zones
      ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 4; ctx.setLineDash([16, 12]); ctx.beginPath();
      if (n === 4) { ctx.moveTo(MILIEU, 10); ctx.lineTo(MILIEU, TAILLE - 10); ctx.moveTo(10, MILIEU); ctx.lineTo(TAILLE - 10, MILIEU); }
      else for (let i = 1; i < n; i++) { const x = TAILLE * i / n; ctx.moveTo(x, 10); ctx.lineTo(x, TAILLE - 10); }
      ctx.stroke(); ctx.setLineDash([]);
      // Ma boule : pendant la visée, ou une fois choisie. Celle de l'adversaire reste secrète jusqu'au combat.
      const d = visee ? { x: visee.x, y: visee.y, a: Math.atan2(visee.y - visee.ty, visee.x - visee.tx), tire: Math.hypot(visee.x - visee.tx, visee.y - visee.ty) }
        : (m.depart || monDepart) ? { ...(m.depart || monDepart), tire: 99 } : null;
      if (d && m.place != null) {
        if (visee) { ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(visee.x, visee.y); ctx.lineTo(visee.tx, visee.ty); ctx.stroke(); }
        if (d.tire >= 24) fleche(+d.x, +d.y, +d.a, COULEURS[m.place].fond);
        dessinerBoule(+d.x, +d.y, m, m.place, null, 0, 0);
      }
    } else if (s) {
      for (const e of s.etincelles) { ctx.fillStyle = `rgba(255,230,140,${Math.min(1, e.vie * 3)})`; ctx.beginPath(); ctx.arc(e.x, e.y, 3.5, 0, Math.PI * 2); ctx.fill(); }
      const avant = new Date(p.debut).getTime() - t;
      s.bs.forEach((b, i) => {
        dessinerBoule(b.x, b.y, joueurPlace(p, i), i, b.pv, s.flash[i], s.mort[i]);
        if (avant > 0) fleche(b.x, b.y, Math.atan2(b.vy, b.vx), COULEURS[i].fond);
      });
      ctx.textAlign = "center"; ctx.font = "900 24px 'Bricolage Grotesque', system-ui, sans-serif";
      for (const x of s.textes) { ctx.globalAlpha = Math.min(1, x.vie * 2); ctx.fillStyle = "#fff"; ctx.strokeStyle = x.couleur; ctx.lineWidth = 4; ctx.strokeText(x.txt, x.x, x.y); ctx.fillText(x.txt, x.x, x.y); }
      ctx.globalAlpha = 1;
      if (avant > 0) {
        ctx.fillStyle = "rgba(10,14,34,.35)"; ctx.fillRect(0, 0, TAILLE, TAILLE);
        ctx.fillStyle = "#fff"; ctx.font = "900 120px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textBaseline = "middle";
        ctx.fillText(String(Math.ceil(avant / 1000)), MILIEU, MILIEU); ctx.textBaseline = "alphabetic";
      }
    }
  }

  let dernier = performance.now();
  function boucle(now) {
    const dt = Math.min(0.05, (now - dernier) / 1000); dernier = now;
    const p = jeu.partie;
    if (p && (p.statut === "placement" || p.statut === "combat")) {
      const t = jeu.maintenant();
      if (p.statut === "combat") {
        const s = preparerSim(p);
        avancerSim(p, t);
        for (const x of s.textes) { x.y -= 40 * dt; x.vie -= dt; }
        s.textes = s.textes.filter((x) => x.vie > 0);
        for (const e of s.etincelles) { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.92; e.vy *= 0.92; e.vie -= dt; }
        s.etincelles = s.etincelles.filter((e) => e.vie > 0);
        s.flash = s.flash.map((f) => Math.max(0, f - dt * 4));
        s.mort = s.bs.map((b, i) => b.pv <= 0 ? Math.min(1, s.mort[i] + dt * 2) : 0);
        s.secousse = Math.max(0, s.secousse - dt * 30);
        majBarres(p, s.bs.map((b) => b.pv));
      }
      jeu.poser("#bvb-consigne", consigne(p, t));
      dessiner(p, t);
    }
    requestAnimationFrame(boucle);
  }
  requestAnimationFrame(boucle);

  function tic() { /* l'affichage se fait dans la boucle d'animation */ }

  // ------------------------------------------------------------ Fin
  function renduFin(p) {
    const m = moi(), g = p.joueurs.find((j) => j.id === p.gagnant), pv = p.resultat?.pv || [];
    $("#fin-titre").textContent = !g ? "Égalité !" : g.id === jeu.moi.id ? "Victoire ! 🏆" : `${g.pseudo} gagne !`;
    $("#fin-detail").textContent = !g ? "Les dernières boules tombent en même temps." : `Il lui reste ${pv[g.place] ?? "?"} PV.`;
    jeu.poser("#fin-duel", places(p).map((place) => {
      const j = joueurPlace(p, place);
      return `<div class="bvb-siege${j.id === p.gagnant ? " gagnant" : ""}" data-place="${place}">${pastille(j, place)}<b>${esc(j.pseudo || "?")}</b><small>${pv[place] ?? 0} PV</small></div>`;
    }).join(`<span class="vs">VS</span>`));
    $("#rejouer").style.display = p.hote === jeu.moi.id && m.place != null ? "" : "none";
  }

  // Tests hors ligne : BG.ballVsBall.apercu(joueur, partie) ; BG.ballVsBall.simuler(partie) = résultat du combat.
  BG.ballVsBall = {
    apercu(joueur, partie) { jeu.moi = joueur; jeu.recevoir(partie); },
    simuler(p) { const bs = departs(p); let n = 0; while (n < 240 * 600 && !termine(bs)) { pas(bs); n++; } return { pv: bs.map((b) => b.pv), secondes: n * PAS }; },
  };
})();
