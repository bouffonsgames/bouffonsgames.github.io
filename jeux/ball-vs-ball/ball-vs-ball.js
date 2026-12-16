// Ball vs Ball : deux boules rebondissent dans une arène carrée. Chaque choc entre elles retire 5 PV aux deux.
// Version 1 : pas encore de pouvoirs, simulation seule (tout se passe dans le navigateur).
(() => {
  const PV_DEPART = 100, DEGATS = 5;
  const TAILLE = 640;            // côté de l'arène, en unités de simulation
  const RAYON = 48, VITESSE = 340; // unités par seconde
  const PAS = 1 / 240;           // pas de simulation fixe

  const canvas = document.getElementById("bvb-canvas");
  const ctx = canvas.getContext("2d");
  const message = document.getElementById("bvb-message");
  const boutonLancer = document.getElementById("bvb-lancer");
  const boutonVitesse = document.getElementById("bvb-vitesse");
  const barres = [...document.querySelectorAll(".bvb-barre")];

  const COULEURS = [
    { nom: "Boule rouge", fond: "#ff4d5e", bord: "#b3122a", lueur: "rgba(255,77,94,.55)" },
    { nom: "Boule bleue", fond: "#3fa9ff", bord: "#0b5ea8", lueur: "rgba(63,169,255,.55)" },
  ];

  let boules = [], textes = [], etincelles = [], secousse = 0, enCours = false, fini = false, vitesse = 1, dernier = 0, reste = 0;

  function nouvelleBoule(i) {
    const a = Math.random() * Math.PI * 2;
    return {
      i, x: i === 0 ? TAILLE * 0.27 : TAILLE * 0.73, y: TAILLE * (0.3 + Math.random() * 0.4),
      vx: Math.cos(a) * VITESSE, vy: Math.sin(a) * VITESSE, pv: PV_DEPART, flash: 0, mort: 0,
    };
  }

  function preparer() {
    boules = [nouvelleBoule(0), nouvelleBoule(1)];
    textes = []; etincelles = []; secousse = 0; fini = false;
    message.hidden = true;
    majBarres();
    dessiner();
  }

  // Garde une vitesse constante : les boules filent en ligne droite d'un mur à l'autre.
  function normaliser(b) {
    const v = Math.hypot(b.vx, b.vy) || 1;
    b.vx = b.vx / v * VITESSE; b.vy = b.vy / v * VITESSE;
  }

  function avancer(dt) {
    for (const b of boules) {
      if (b.pv <= 0) continue;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < RAYON) { b.x = RAYON; b.vx = Math.abs(b.vx); }
      if (b.x > TAILLE - RAYON) { b.x = TAILLE - RAYON; b.vx = -Math.abs(b.vx); }
      if (b.y < RAYON) { b.y = RAYON; b.vy = Math.abs(b.vy); }
      if (b.y > TAILLE - RAYON) { b.y = TAILLE - RAYON; b.vy = -Math.abs(b.vy); }
      b.flash = Math.max(0, b.flash - dt * 4);
    }
    const [a, b] = boules;
    if (a.pv > 0 && b.pv > 0) {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < RAYON * 2 && d > 0) {
        const nx = dx / d, ny = dy / d;
        // Sépare les boules, puis échange leurs vitesses le long du choc (même masse = choc élastique).
        const recouvre = RAYON * 2 - d;
        a.x -= nx * recouvre / 2; a.y -= ny * recouvre / 2; b.x += nx * recouvre / 2; b.y += ny * recouvre / 2;
        const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny;
        if (va - vb > 0) {
          a.vx += (vb - va) * nx; a.vy += (vb - va) * ny; b.vx += (va - vb) * nx; b.vy += (va - vb) * ny;
          normaliser(a); normaliser(b);
          choc(a, b, (a.x + b.x) / 2, (a.y + b.y) / 2);
        }
      }
    }
    for (const t of textes) { t.y -= 40 * dt; t.vie -= dt; }
    textes = textes.filter((t) => t.vie > 0);
    for (const e of etincelles) { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.92; e.vy *= 0.92; e.vie -= dt; }
    etincelles = etincelles.filter((e) => e.vie > 0);
    for (const bb of boules) if (bb.pv <= 0) bb.mort = Math.min(1, bb.mort + dt * 2);
    secousse = Math.max(0, secousse - dt * 30);
  }

  function choc(a, b, x, y) {
    for (const bb of [a, b]) {
      bb.pv = Math.max(0, bb.pv - DEGATS);
      bb.flash = 1;
      textes.push({ x: bb.x, y: bb.y - RAYON - 6, txt: `−${DEGATS}`, couleur: COULEURS[bb.i].fond, vie: 0.9 });
    }
    for (let k = 0; k < 14; k++) {
      const ang = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260;
      etincelles.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vie: 0.35 + Math.random() * 0.25 });
    }
    secousse = 6;
    window.BG?.son?.(220 + Math.random() * 60, 0.07, "square", 0.04);
    majBarres();
    if (a.pv <= 0 || b.pv <= 0) terminer();
  }

  function terminer() {
    fini = true;
    const vivants = boules.filter((b) => b.pv > 0);
    message.innerHTML = vivants.length === 0
      ? `<b>Égalité !</b><span>Les deux boules tombent en même temps.</span>`
      : `<b style="color:${COULEURS[vivants[0].i].fond}">${COULEURS[vivants[0].i].nom} gagne !</b><span>Il lui reste ${vivants[0].pv} PV.</span>`;
    setTimeout(() => { message.hidden = false; }, 700);
    boutonLancer.textContent = "Rejouer";
    window.BG?.son?.(520, 0.25, "triangle", 0.05);
  }

  function majBarres() {
    barres.forEach((el, i) => {
      const b = boules[i]; if (!b) return;
      el.querySelector("i").style.width = `${b.pv / PV_DEPART * 100}%`;
      el.querySelector("span").textContent = b.pv;
      el.classList.toggle("ko", b.pv <= 0);
    });
  }

  function dessiner() {
    const dpr = window.devicePixelRatio || 1, cote = canvas.clientWidth || TAILLE;
    if (canvas.width !== Math.round(cote * dpr)) { canvas.width = canvas.height = Math.round(cote * dpr); }
    const k = canvas.width / TAILLE;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, TAILLE, TAILLE);
    if (secousse > 0) ctx.translate((Math.random() - 0.5) * secousse, (Math.random() - 0.5) * secousse);
    // Arène
    const g = ctx.createLinearGradient(0, 0, 0, TAILLE);
    g.addColorStop(0, "#1d2a5c"); g.addColorStop(1, "#141d42");
    ctx.fillStyle = g; ctx.fillRect(0, 0, TAILLE, TAILLE);
    ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1;
    for (let x = 40; x < TAILLE; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, TAILLE); ctx.moveTo(0, x); ctx.lineTo(TAILLE, x); ctx.stroke(); }
    ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 6; ctx.strokeRect(3, 3, TAILLE - 6, TAILLE - 6);
    // Étincelles
    for (const e of etincelles) { ctx.fillStyle = `rgba(255,230,140,${Math.min(1, e.vie * 3)})`; ctx.beginPath(); ctx.arc(e.x, e.y, 3, 0, Math.PI * 2); ctx.fill(); }
    // Boules
    for (const b of boules) {
      const c = COULEURS[b.i], echelle = b.pv > 0 ? 1 : 1 - b.mort * 0.6, alpha = b.pv > 0 ? 1 : 1 - b.mort;
      if (alpha <= 0) continue;
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(b.x, b.y); ctx.scale(echelle, echelle);
      ctx.shadowColor = c.lueur; ctx.shadowBlur = 26;
      const rg = ctx.createRadialGradient(-RAYON * 0.35, -RAYON * 0.4, RAYON * 0.15, 0, 0, RAYON);
      rg.addColorStop(0, "#ffffff"); rg.addColorStop(0.18, c.fond); rg.addColorStop(1, c.bord);
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, RAYON, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      if (b.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${b.flash * 0.7})`; ctx.beginPath(); ctx.arc(0, 0, RAYON, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = "#fff"; ctx.font = "900 26px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.strokeText(String(b.pv), 0, 1); ctx.fillText(String(b.pv), 0, 1);
      ctx.restore();
    }
    // Dégâts qui flottent
    ctx.textAlign = "center"; ctx.font = "900 22px 'Bricolage Grotesque', system-ui, sans-serif";
    for (const t of textes) { ctx.globalAlpha = Math.min(1, t.vie * 2); ctx.fillStyle = "#fff"; ctx.strokeStyle = t.couleur; ctx.lineWidth = 4; ctx.strokeText(t.txt, t.x, t.y); ctx.fillText(t.txt, t.x, t.y); }
    ctx.globalAlpha = 1;
  }

  function boucle(t) {
    const dt = Math.min(0.05, (t - dernier) / 1000); dernier = t;
    if (enCours) {
      reste += dt * vitesse;
      while (reste >= PAS) { avancer(PAS); reste -= PAS; }
      if (fini && etincelles.length === 0 && textes.length === 0 && boules.every((b) => b.pv > 0 || b.mort >= 1)) enCours = false;
    }
    dessiner();
    requestAnimationFrame(boucle);
  }

  boutonLancer.addEventListener("click", () => {
    if (enCours && !fini) return;
    preparer();
    enCours = true; reste = 0;
    boutonLancer.textContent = "Combat en cours…";
  });
  boutonVitesse.addEventListener("click", () => {
    vitesse = vitesse === 1 ? 2 : vitesse === 2 ? 4 : 1;
    boutonVitesse.textContent = `Vitesse ×${vitesse}`;
  });
  window.addEventListener("resize", dessiner);

  preparer();
  requestAnimationFrame((t) => { dernier = t; boucle(t); });
  // Pour les tests : BG.ballVsBall.etat()
  window.BG = window.BG || {};
  window.BG.ballVsBall = { etat: () => ({ pv: boules.map((b) => b.pv), fini, enCours }) };
})();
