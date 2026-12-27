// Ball vs Ball : Poséidon. Niveau 1 : le Harponneur ; niveau 2 : deux tentacules (harpon et canon à eau) ; niveau 3 : la pieuvre, quatre tentacules (harpon court, canon, une nue qui attrape, une nue qui crache le poison).
// Depuis le 27 décembre, il reste au niveau 1 à tous les niveaux (REGLES.poseidon.niveauMax) ; le dessin des niveaux 2 et 3 est gardé.
// Affichage seulement ; règles dans simulation.js, REGLES.harpon, jetEau, court, prise et encre. Images dans sprites/poseidon/ (outils/bvb_poseidon_pieces.py et bvb_poseidon_flaque.py), une par couleur de joueur, mates.
// Les maillons de la chaîne, les gouttes d'eau et les ventouses sont peints une fois au chargement, puis seulement posés : rien n'est alloué pendant le rendu.
// const po = BVB.harponneur.etat()   un état par combat
// po.evenement(e, bs, son)           lancer, planter, jeter, impact au mur
// po.maj(dt, bs)                     fait vivre l'eau
// po.dessous(ctx, bs)                sous les billes : la glisse (nappe et sillage), traînées d'eau, chaîne et harpon en vol, gerbes au mur
// BVB.harponneur.couronne(ctx, b, temps)   couronne et petites ventouses, sur la bille
// po.main(ctx, b, po, cible)   harpon tenu à côté de la bille
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2;
  const EAU = ["#e6f8ff", "#7fd2ff", "#2f9bf0", "#1668c4"], TRAINE = ["#1668c4", "#1f7ddb", "#2f9bf0", "#56b8ff", "#8fd8ff", "#d8f4ff", "#ffffff"], TAL = [0.2, 0.35, 0.55, 0.8, 0.9, 1, 1];
  const NS = 26, LS = [1, 0.8, 0.58, 0.32], CS = ["#174f98", "#2a7fd2", "#5cb4f2", "#b9e6fd"];   // le sillage de la glisse : nombre de points gardés, largeurs et couleurs des couches
  let NAPPE = null;
  function nappe() {   // la nappe d'eau sous la bille (rayon 48), peinte une seule fois : bord d'écume irrégulier, cœur clair
    if (NAPPE) return NAPPE; const V = 5, c = document.createElement("canvas"); c.width = c.height = 168 * V; const g = c.getContext("2d"); g.setTransform(V, 0, 0, V, 84 * V, 84 * V);
    const tour = (r, h, ph) => { g.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * T, q = r + h * (Math.sin(a * 7 + ph) * 0.6 + Math.sin(a * 11 - ph * 1.7) * 0.4); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); };
    const d = g.createRadialGradient(-12, -16, 20, 0, 0, 74); d.addColorStop(0, "rgba(127,210,255,.95)"); d.addColorStop(0.72, "rgba(47,143,230,.9)"); d.addColorStop(1, "rgba(26,99,184,.75)");
    tour(72, 3.4, 0.4); g.fillStyle = "rgba(20,84,164,.45)"; g.fill(); tour(67, 3, 1.2); g.fillStyle = d; g.fill(); g.lineJoin = "round"; g.strokeStyle = "rgba(226,247,255,.85)"; g.lineWidth = 3; g.stroke();
    tour(57, 2.2, 2.6); g.strokeStyle = "rgba(190,234,255,.5)"; g.lineWidth = 2; g.stroke(); return (NAPPE = c);
  }
  const lis = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), sec = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 4)), mix = (a, b, t) => a + (b - a) * t;
  const h01 = (i) => { const v = Math.sin(i * 127.1 + 7) * 43758.5453; return v - Math.floor(v); };
  // ---- pièces : [x, y, largeur, hauteur] autour du point d'accroche (centre de la bille ; main qui tient le harpon)
  const PIECES = { couronne: [-39.92, -89.5, 79.84, 53.7], harpon: [-85.34, -36.5, 227.65, 73] }, DOSSIER = "sprites/poseidon/", VERSION = 2, C = { couronne: [], harpon: [] };
  let reste = 8, lance = false;
  const image = (n, p, f) => { const i = new Image(); i.onload = () => f(i); i.src = `${DOSSIER}${n}${p}.webp?v=${VERSION}`; };
  function charger() { if (lance) return; lance = true; for (const n in PIECES) for (let p = 0; p < 4; p++) image(n, p, (i) => { C[n][p] = i; reste--; }); }
  const pret = () => { charger(); return !reste; };
  const poser = (ctx, n, p) => { const z = PIECES[n]; ctx.imageSmoothingQuality = "high"; BVB.marbre.piece(ctx, C[n][p % 4], z[0], z[1], z[2], z[3]); };
  // ---- images peintes une fois
  const toile = (w, h, k, f) => { const c = document.createElement("canvas"); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const g = c.getContext("2d"); g.scale(k, k); f(g); return c; };
  const degrade = (g, a, b, l) => { const q = g.createLinearGradient(0, a, 0, b); l.forEach((v, i) => q.addColorStop(i / (l.length - 1), v)); return q; };
  const VENTOUSES = [["#a80f22", "#ff7d88"], ["#0d569c", "#7cc4ff"], ["#0a7a42", "#79eeb0"], ["#b07400", "#ffe08a"]].map(([f, c]) => toile(100, 100, 3, (g) => {   // l'indice de la pieuvre : trois petites ventouses au bord, en bas à gauche
    g.translate(50, 50);
    for (const [a, r] of [[2.66, 2.3], [2.44, 2.9], [2.18, 3.4]]) { const x = Math.cos(a) * 42.5, y = Math.sin(a) * 42.5; for (const [z, dy, q] of [[f, 0.8, 1.15], [c, 0, 1], [f, 0.3, 0.46]]) { g.fillStyle = z; g.beginPath(); g.arc(x, y + dy, r * q, 0, T); g.fill(); } }
  }));
  const MAILLON = [
    toile(24, 16, 2, (g) => { g.translate(12, 8); g.fillStyle = degrade(g, -6, 6, EAU); g.beginPath(); g.ellipse(0, 0, 10, 6.4, 0, 0, T); g.ellipse(0, 0, 5.6, 2.6, 0, 0, T, true); g.fill(); g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath(); g.ellipse(-3, -4.5, 3.6, 0.95, -0.18, 0, T); g.fill(); }),
    toile(24, 16, 2, (g) => { g.translate(12, 8); g.fillStyle = degrade(g, -2.6, 2.6, ["#ffffff", EAU[1], EAU[2]]); g.beginPath(); g.roundRect(-8, -2.4, 16, 4.8, 2.4); g.fill(); })];
  const GOUTTE = [EAU, ["#ffffff", "#ffffff"]].map((l) => toile(44, 24, 1.6, (g) => { g.translate(26, 12); g.fillStyle = degrade(g, -8, 8, l); g.beginPath(); g.moveTo(-24, 0); g.quadraticCurveTo(0, -12, 8, -8); g.quadraticCurveTo(19, 0, 8, 8); g.quadraticCurveTo(0, 12, -24, 0); g.fill(); }));
  function harpon(ctx, x, y, an, e, p) { ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.scale(e, e); if (pret()) poser(ctx, "harpon", p); ctx.restore(); }
  function couronne(ctx, b, temps) {
    if (!pret()) return; const k = b.r / 48, v = Math.hypot(b.vx, b.vy) || 1; ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); if (!BVB.marbre.passe && !b.jetEau) ctx.drawImage(VENTOUSES[b.place % 4], -50, -50, 100, 100);
    ctx.rotate(b.vx / v * 0.05 + 0.014 * Math.sin(temps * 2.4)); ctx.translate(0, 0.5 * Math.sin(temps * 3.1)); poser(ctx, "couronne", b.place); ctx.restore();
  }
  function goutte(ctx, x, y, an, l, al, blanc) { ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.rotate(an); ctx.scale(l / 24, l / 24); ctx.imageSmoothingQuality = "high"; ctx.drawImage(GOUTTE[blanc ? 1 : 0], -26, -12, 44, 24); ctx.restore(); }
  function chaine(ctx, x0, y0, x1, y1, mou, ph, e) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy); if (d < 4) return; const n = Math.max(1, Math.round(d / (11.5 * e))), nx = -dy / d, ny = dx / d, an = Math.atan2(dy, dx);
    for (let q = 0; q < 2; q++) for (let i = q; i <= n; i += 2) { const u = i / n, w = mou * (Math.sin(u * Math.PI) + 0.25 * Math.sin(u * 9 + ph) * Math.sin(u * Math.PI)); ctx.save(); ctx.translate(x0 + dx * u + nx * w, y0 + dy * u + ny * w); ctx.rotate(an + mou * Math.PI * Math.cos(u * Math.PI) / d); ctx.scale(e, e); ctx.imageSmoothingQuality = "high"; ctx.drawImage(MAILLON[q], -12, -8, 24, 16); ctx.restore(); }
  }
  // ---- niveaux 2 et 3 : la longue tentacule droite (elle est pliée ici), le canon, la flaque et sa goutte ; chargés au premier Poséidon de niveau 2 ou 3
  const N2 = { longue: [], ombre: [], canon: [], flaque: [], goutte: [], prise: [] }, ROUGES = ["#d02a35", "#1b78d8", "#12a75b", "#dc9a0b"]; let reste2 = 16, lance2 = false;
  function pret2() {
    if (!lance2) { lance2 = true; for (const n of ["longue", "canon", "flaque", "goutte"]) for (let p = 0; p < 4; p++) image(n, p, (i) => { N2[n][p] = i; if (!--reste2) composer2(); }); }
    return pret() && !!N2.prise[3];
  }
  function composer2() {
    for (let p = 0; p < 4; p++) {
      const t = BVB.marbre.tons(ROUGES[p]);
      N2.ombre[p] = toile(124, 124, 2, (g) => { const q = g.createRadialGradient(63, 64, 46, 63, 64, 60); q.addColorStop(0, t.k(0.34, 0.6)); q.addColorStop(1, t.k(0.34, 0)); g.fillStyle = q; g.fillRect(0, 0, 124, 124); });   // ombre de la bille, posée sur la racine des tentacules
      N2.prise[p] = tours(t, 5.2, [[4.4, 4, 1], [3.7, 3.2, 0.2], [2.9, 1.8, -0.6]], 6.6);
    }
  }
  // le bout du tentacule enroulé autour du manche : quelques tours lisses, peints une fois ; repère : la main en 0,0, l'objet vers la droite
  const tours = (t, l, W, pas) => toile(56, 48, 5, (g) => {
    g.translate(18, 24); const n = 14, K = 36;
    W.forEach(([w0, w1, lg], i) => {
      const P = []; for (let k = 0; k <= n; k++) { const u = k / 7 - 1; P.push([i * pas + u * 1.7, -u * (l + lg)]); }
      const d = Math.hypot(3.4, 2 * (l + lg)), nx = 2 * (l + lg) / d, ny = 3.4 / d, w = (k) => mix(w0, w1, Math.pow(k / n, 0.8));
      for (let j = 0; j < K; j++) {
        const f = j / (K - 1), e = 1 - 0.86 * f, dx = -0.17 * f, dy = -0.36 * f; g.fillStyle = t.k(f < 0.5 ? mix(0.56, 1, lis(f / 0.5)) : mix(1, 1.1, lis((f - 0.5) / 0.5))); g.beginPath();
        for (let k = 0; k <= n; k++) g.lineTo(P[k][0] + (nx * e + dx) * w(k), P[k][1] + (ny * e + dy) * w(k));
        const a = Math.atan2(ny, nx); g.arc(P[n][0] + dx * w1, P[n][1] + dy * w1, w1 * e, a, a - Math.PI, true);
        for (let k = n; k >= 0; k--) g.lineTo(P[k][0] - (nx * e - dx) * w(k), P[k][1] - (ny * e - dy) * w(k));
        g.arc(P[0][0] + dx * w0, P[0][1] + dy * w0, w0 * e, a + Math.PI, a, true); g.fill();
      }
    });
  });
  // courbe lisse par KN points de passage (KX, KY) → points régulièrement espacés (PX, PY) ; tampons fixes
  const NM = 111, KX = new Float32Array(24), KY = new Float32Array(24), OX = new Float32Array(NM), OY = new Float32Array(NM), OL = new Float32Array(NM), PX = new Float32Array(NM), PY = new Float32Array(NM), AX = new Float32Array(NM), AY = new Float32Array(NM), NB = 34;
  let KN = 0, LONG = 0, BOSSE = -1;
  const point = (a, d) => { KX[KN] = Math.cos(a) * d; KY[KN++] = Math.sin(a) * d; };
  const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  function courbe(n, l0 = 0, part = 1) {   // part < 1 : seulement le début de la courbe, à partir de la longueur l0
    const m = KN - 1;
    for (let j = 0; j <= n; j++) { const u = j / n * m, i = Math.min(m - 1, Math.floor(u)), t = u - i, a = Math.max(0, i - 1), d = Math.min(m, i + 2); OX[j] = cat(KX[a], KX[i], KX[i + 1], KX[d], t); OY[j] = cat(KY[a], KY[i], KY[i + 1], KY[d], t); OL[j] = j ? OL[j - 1] + Math.hypot(OX[j] - OX[j - 1], OY[j] - OY[j - 1]) : 0; }
    LONG = mix(l0, OL[n], part); for (let j = 0, i = 1; j <= n; j++) { const d = LONG * j / n; while (i < n && OL[i] < d) i++; const t = (d - OL[i - 1]) / (OL[i] - OL[i - 1] || 1); PX[j] = mix(OX[i - 1], OX[i], t); PY[j] = mix(OY[i - 1], OY[i], t); }
  }
  const garder = (n) => { for (let i = 0; i <= n; i++) { AX[i] = PX[i]; AY[i] = PY[i]; } };
  function fondre(n, u) { LONG = 0; for (let i = 0; i <= n; i++) { PX[i] = mix(AX[i], PX[i], u); PY[i] = mix(AY[i], PY[i], u); if (i) LONG += Math.hypot(PX[i] - PX[i - 1], PY[i] - PY[i - 1]); } }   // de la courbe gardée à la courbe actuelle
  // la tentacule posée le long de la courbe, par tranches qui se recouvrent. On prend toujours le bout de l'image, à taille constante : les ventouses ne s'étirent jamais
  const LG = 620, EP = 44;
  const DX = new Float32Array(NM), DY = new Float32Array(NM), DH = new Float32Array(NM);   // direction et demi-largeur en chaque point
  function ruban(ctx, p, n, sens, gros, pied, pointe = 0) {
    const im = N2.longue[p], q = im.width / LG, dl = LONG / n, x0 = Math.max(0, LG - LONG) * q; ctx.save(); ctx.imageSmoothingQuality = "medium";
    for (let i = 0; i <= n; i++) {
      const a = Math.max(0, i - 1), c = Math.min(n, i + 1), dx = PX[c] - PX[a], dy = PY[c] - PY[a], d = Math.hypot(dx, dy) || 1, s = i * dl, r = LONG - s, b = BOSSE < 0 ? 0 : (i / n - BOSSE) / 0.085; DX[i] = dx / d; DY[i] = dy / d;
      DH[i] = gros * (1 + pied * Math.pow(1 - Math.min(1, s / 34), 2)) * (BOSSE < 0 ? 1 : 1 + 0.42 * Math.exp(-b * b)) * (1 - pointe * (i / n) * (i / n)); OL[i] = DH[i] * 0.955 * (r > 210 ? 11.6 : 1.9 + 9.7 * Math.pow(r / 210, 0.72));
    }
    // contour lisse : tout ce qui suit est peint dedans, donc aucun crénelage entre les tranches
    ctx.beginPath(); for (let i = 0; i <= n; i++) ctx.lineTo(PX[i] - DY[i] * OL[i], PY[i] + DX[i] * OL[i]); const f = Math.atan2(DX[n], -DY[n]); ctx.arc(PX[n], PY[n], OL[n], f, f - Math.PI, true); for (let i = n; i >= 0; i--) ctx.lineTo(PX[i] + DY[i] * OL[i], PY[i] - DX[i] * OL[i]); ctx.closePath(); ctx.clip();
    for (let i = 0; i < n; i++) {
      const sx = x0 + i * dl * q, sw = Math.min(im.width - sx, dl * q * 1.3 + 1.5 * q); if (sw <= 0) continue; const h = EP * DH[i];
      ctx.save(); ctx.translate(PX[i], PY[i]); ctx.rotate(Math.atan2(DY[i], DX[i])); ctx.scale(1, sens); ctx.drawImage(im, sx, 0, sw, im.height, -0.5, -h / 2, sw / q + 0.5, h); ctx.restore();
    }
    ctx.drawImage(N2.ombre[p], -62, -62, 124, 124); ctx.restore();   // la bille fait une ombre douce sur la racine
  }
  const tourne = (d) => { d %= T; return d > Math.PI ? d - T : d < -Math.PI ? d + T : d; };
  const POSE = { canonMain: -2.42, canon: -2.62, harponMain: -0.72, harpon: -1.95 }, BOUCHE = 44;   // au repos, comme sur le modèle : le canon en haut à gauche, le harpon en haut à droite
  function bras(ra, ha, hd, t, ph, n = NB) {   // de la racine (angle ra, sous la bille) à la main (angle ha, distance hd) ; il ondule
    const d = ha - ra; KN = 0; point(ra, 30); point(ra, 50);
    for (let i = 0; i < 4; i++) { const u = i === 0 ? 0.12 : i === 1 ? 0.42 : i === 2 ? 0.8 : 1, r = i === 0 ? 70 : i === 1 ? 88 : i === 2 ? hd * 0.94 : hd, o = i === 0 ? 1 : i === 1 ? 1.6 : i === 2 ? 1.2 : 0; point(ra + d * u + Math.sin(t * 2.4 - u * 3 + ph) * 0.045 * o, mix(r, hd, u * u * u * 0.6)); }
    courbe(n);
  }
  const EAUX = ["#1668c4", "#2f9bf0", "#6fc6ff", "#c9efff", "#ffffff"], EAUXL = [1, 0.86, 0.64, 0.4, 0.2], ECUME = ["#2f9bf0", "#a6e0ff", "#ffffff"], ECUMEL = [1, 0.76, 0.5];
  function bordEau(x, sg, j, k, D, x0, x1, u, v, t, choc) {
    const f = x / D, w = 50 * k * (0.36 + 0.2 * f) * (1 + 0.13 * Math.sin(x * 0.085 - t * 46 + j * 1.3 + sg * 2) + 0.07 * Math.sin(x * 0.19 - t * 71 + sg * 4)) * Math.min(1, 0.62 + (x - x0) / 60);
    return w * (u < 1 || !choc ? Math.sqrt(Math.min(1, (x1 - x) / 26 + 0.05)) : 1) * (v > 0 ? Math.sqrt(Math.min(1, (x - x0) / 60 + 0.02)) : 1);
  }
  // ---- les deux tentacules nues du niveau 3 (repère : la bille en 0,0, rayon 48)
  const REPOS = [21, 21, 35, 35, 55, 55, 80, 70, 106, 66, 118, 46, 110, 29, 96, 32, 96, 42], ARME = [-21, 21, -37, 32, -60, 37, -84, 28, -97, 6, -94, -20, -76, -31, -62, -21];
  function repos(sg, t, n) { KN = 9; for (let i = 0; i < 9; i++) { KX[i] = sg * (REPOS[i * 2] + Math.sin(t * 2 - i * 0.5) * 0.3 * i); KY[i] = REPOS[i * 2 + 1] + Math.cos(t * 1.8 - i * 0.5) * 0.27 * i; } courbe(n); }   // enroulée en crochet
  function chemin(cx, cy, r, tour, t, mou) {   // vers la bille attrapée, puis enroulé de « tour » radians autour d'elle
    const ph = Math.atan2(-cy, -cx) - 1.05, dx = cx + Math.cos(ph) * r - 36, dy = cy + Math.sin(ph) * r - 37, d = Math.hypot(dx, dy) || 1; KN = 4; KX[0] = KY[0] = 21; KX[1] = 36; KY[1] = 37;
    for (let i = 0; i < 2; i++) { const u = i ? 0.7 : 0.35, s = Math.sin(Math.PI * u) * mou + Math.sin(t * 9 + u * 5) * 2; KX[2 + i] = 36 + dx * u - dy / d * s; KY[2 + i] = 37 + dy * u + dx / d * s; }
    const n = Math.max(2, Math.ceil(tour / 0.45)); for (let i = 0; i <= n; i++) { const a = ph - tour * i / n; KX[KN] = cx + Math.cos(a) * r; KY[KN++] = cy + Math.sin(a) * r; }
  }
  // ---- poison : la flaque et ses gouttes sont peintes ; ici elles respirent, s'étirent et éclaboussent
  function perle(ctx, x, y, r, a, l, p) { if (r < 0.4) return; const w = r * 2.6; ctx.save(); ctx.translate(x, y); if (l) { ctx.rotate(a); ctx.scale(1.28, 0.88); ctx.rotate(-a); } ctx.drawImage(N2.goutte[p], -w / 2, -w / 2, w, w); ctx.restore(); }
  function flaque(ctx, q, t) {
    const p = q.place % 4, age = (q.vie - q.reste) / 240, f = (0.55 + 0.45 * sec(age / 0.3) + 0.1 * Math.exp(-age * 7) * Math.sin(age * 20)) * sec(age / 0.14 + 0.02) * lis(q.reste / 240 / 0.6), w = q.r * 2.72 * f, g = q.id * 1.7; if (w < 2) return;
    const a = 0.022 * Math.sin(t * 1.7 + g), c = 0.018 * Math.sin(t * 2.3 + g); ctx.imageSmoothingQuality = "high"; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate((h01(q.id) - 0.5) * 0.8); ctx.transform(1 + a, c * 0.8, c, 1 - a, 0, 0); ctx.drawImage(N2.flaque[p], -w / 2, -w / 2, w, w); ctx.restore();
    if (age < 0.32) for (let i = 0; i < 18; i++) { const u = age / 0.32, k = h01(i * 7 + 1) * T, d = 24 + 100 * h01(i * 3 + 2) * sec(u); ctx.globalAlpha = 1 - lis((u - 0.4) / 0.6); perle(ctx, q.x + (h01(i + 31) - 0.5) * 70 + Math.cos(k) * d, q.y + (h01(i + 47) - 0.5) * 50 + Math.sin(k) * d * 0.8 - 26 * Math.sin(Math.PI * u), 4.6 * (1 - 0.5 * u), 0, false, p); }
    ctx.globalAlpha = 1;
  }
  // jet d'eau, de la bouche du canon (0,0, vers la droite) à D ; u : avancée de la tête, v : de la queue ; choc : il s'écrase sur quelqu'un
  function jet(ctx, x, y, an, D, u, v, t, choc) {
    if (D < 6 || u <= v) return; ctx.save(); ctx.translate(x, y); ctx.rotate(an); const x0 = D * v, x1 = D * u;
    if (choc > 0) for (let j = 0; j < 3; j++) {   // l'écume déborde autour de la bille touchée, sans jamais passer sur sa photo ni ses PV (elle est dessous)
      ctx.globalAlpha = choc; ctx.fillStyle = ECUME[j]; ctx.beginPath(); for (let i = 0; i <= 60; i++) { const w = i / 60 * T, r = 56 * ECUMEL[j] * (1 + 0.07 * Math.sin(w * 5 + t * 31) + 0.05 * Math.sin(w * 8 - t * 47)); ctx.lineTo(D + 6 + Math.cos(w) * r * 0.62, Math.sin(w) * r * 1.02); } ctx.fill();
    }
    for (let j = 0; j < 5; j++) {
      ctx.globalAlpha = j ? 1 : 0.95; ctx.fillStyle = EAUX[j]; ctx.beginPath();
      for (let i = 0; i <= 30; i++) { const q = mix(x0, x1, i / 30); ctx.lineTo(q, -bordEau(q, 0, j, EAUXL[j], D, x0, x1, u, v, t, choc)); }
      for (let i = 30; i >= 0; i--) { const q = mix(x0, x1, i / 30); ctx.lineTo(q, bordEau(q, 1, j, EAUXL[j], D, x0, x1, u, v, t, choc)); } ctx.fill();
    }
    for (let i = 0; i < 9; i++) { const q = mix(x0, x1, (h01(i) + t * 3.1) % 1); if (q + 26 > x1) continue; ctx.globalAlpha = i % 2 ? 0.9 : 0.55; ctx.fillStyle = i % 2 ? "#ffffff" : EAUX[1]; ctx.beginPath(); ctx.roundRect(q, (h01(i + 20) - 0.5) * 25, 26, 2.6, 1.3); ctx.fill(); }
    for (let i = 0; i < 12; i++) { const f = (h01(i + 50) + t * 2.2) % 1, sg = i % 2 ? 1 : -1, q = mix(x0, x1, f); if (q < x1 - 6) goutte(ctx, q, sg * (25 + 26 * f * h01(i + 70)), sg * 0.35, 12 + 7 * h01(i), 1 - f * 0.7, i % 3 === 0); }
    if (choc > 0) for (let i = 0; i < 24; i++) { const f = (h01(i + 90) + t * 3.4) % 1, sg = i % 2 ? 1 : -1, a = sg * (1.25 + 1.25 * h01(i + 11)), r = 46 + 74 * f * (0.5 + 0.5 * h01(i + 33)); goutte(ctx, D + 8 + Math.cos(a) * r, Math.sin(a) * r, a, (26 - 10 * f) * (0.7 + 0.5 * h01(i)), (1 - f) * choc, i % 3 === 0); }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  const TAILLE_H = 0.509, BOUT = 128 * TAILLE_H, ANNEAU = 78 * TAILLE_H;   // TAILLE_H : taille du harpon dans l'arène (réduite de moitié, puis remontée de 25 % et de 10 %, demandé le 23 décembre)
  //   // de la main à la pointe, et de la main à l'anneau

  class Etat {
    constructor() {
      this.temps = 0; this.gerbes = Array.from({ length: 4 }, () => ({ q: 9, x: 0, y: 0, an: 0, g: 0 }));
      this.b = Array.from({ length: 4 }, () => ({ sx: new Float32Array(NS), sy: new Float32Array(NS), si: 0, sn: 0, st: 0, sa: null, an: null, rec: 0, retour: 9, rx: 0, ry: 0, ra: 0, plante: 9, px: 0, py: 0, pa: 0, vol: 9, vx: 0, vy: 0, jet: false,
        cu: 0, ca: POSE.canon, cq: POSE.canon, cd: 122, hu: 0, hq: 0, ha: 0, jt: 9, jq: 9, jl: 0, jc: 0, bx: 0, by: 0, pres: false, ox: 0, oy: 0,
        e0: -1e9, lancee: false, gx: new Float32Array(6), gy: new Float32Array(6), hd: 104, pu: 0, pt: 0.05, pl: 9, pm: 20, pcx: 0, pcy: 0, pr: 58 }));   // niveau 2 : bras du canon (cu : tendu, cq : angle), bras du harpon (hu, hq), jet (jt : depuis le départ, jq : depuis la fin) ; niveau 3 : poison (e0 : début du geste, gx/gy : départ des gouttes), harpon court (hd : main), prise (pu : allongée, pt : tour, pl : depuis le lâcher, pcx/pcy/pr : la bille tenue)
    }
    evenement(e, bs, son) {
      const v = this.b[(e.quoi === "harponMur" ? e.de : e.place) % 4];
      switch (e.quoi) {
        case "harponArme": son("pose", 0.35, 60); return true;
        case "harponLance": son("vwoosh", 0.9); son("katana", 0.4); return true;
        case "harponTouche": v.plante = 0; v.px = e.x; v.py = e.y; v.pa = e.ang; son("choc", 0.8, 40); son("garde", 0.6, 40); return true;
        case "harponJet": { const w = this.b[e.cible % 4]; w.jet = true; w.vol = 0; w.vx = e.x; w.vy = e.y; son("vwoosh", 1.2); return true; }
        case "jetTire": v.jt = 0; v.jq = 9; son("vague", 0.75); son("vwoosh", 0.6); return true;
        case "jetFin": v.jq = 0; return true;
        case "encreElan": v.e0 = bs[e.place].t; v.lancee = false; return true;
        case "encreLance": v.lancee = true; son("vwoosh", 0.9); son("bulle", 0.5); return true;
        case "encreFlaque": son("bulle", 0.8); son("vague", 0.35); return true;
        case "prise": son("vwoosh", 0.8); return true;
        case "priseTient": son("choc", 0.5, 40); son("pose", 0.6); return true;
        case "priseRate": return true;
        case "harponMur": { let g = this.gerbes[0]; for (const o of this.gerbes) if (o.q > g.q) g = o; g.q = 0; g.x = e.x; g.y = e.y; g.an = e.ang; g.g = (g.g + 17) % 900; this.b[e.place % 4].jet = false; son("boom", 0.8); son("choc", 1); return true; }
      }
      return false;
    }
    maj(dt, bs) {
      this.temps += dt; for (const g of this.gerbes) if (g.q < 9) g.q += dt;
      for (const b of bs) {
        const v = this.b[b.place % 4], h = b.harpon; v.plante += dt; v.vol += dt; if (!b.jete) v.jet = false; if (!h) continue;
        if (b.glisse != null) this.majSurf(dt, b, v);
        if (b.jetEau) this.majBras(dt, b, v, h, bs);
        if (h.etat === "retour") { if (v.retour > 8) v.retour = 0; v.retour += dt; } else { v.retour = 9; if (h.etat !== "pret" && h.etat !== "arme") { const c = Math.cos(h.ang), s = Math.sin(h.ang); v.rx = h.x - c * (BOUT - 15); v.ry = h.y - s * (BOUT - 15); v.ra = h.ang; v.pres = h.etat === "tient"; v.ox = v.rx - b.x; v.oy = v.ry - b.y; } }
        v.rec += ((h.etat === "arme" ? 1 : 0) - v.rec) * Math.min(1, dt * 22);
        let but = h.etat === "arme" ? h.ang : null;   // au repos, le harpon suit l'ennemi le plus proche
        if (but === null) { let m = Infinity; for (const w of bs) if (w !== b && w.pv > 0) { const d = (w.x - b.x) ** 2 + (w.y - b.y) ** 2; if (d < m) { m = d; but = Math.atan2(w.y - b.y, w.x - b.x); } } }
        if (but === null) but = v.an ?? -0.6; if (v.an === null) v.an = but;
        let q = (but - v.an) % T; if (q > Math.PI) q -= T; else if (q < -Math.PI) q += T; v.an += q * Math.min(1, dt * (h.etat === "arme" ? 20 : 6));
      }
    }
    majSurf(dt, b, v) {   // son chemin, un point toutes les 16 ms, dans un tampon qui tourne
      v.st += dt; while (v.st > 0.016) { v.st -= 0.016; v.si = (v.si + 1) % NS; v.sx[v.si] = b.x; v.sy[v.si] = b.y; if (v.sn < NS) v.sn++; }
      const an = Math.atan2(b.vy, b.vx); if (v.sa === null) v.sa = an; v.sa += tourne(an - v.sa) * Math.min(1, dt * 14);
    }
    surf(ctx, b, v) {   // la glisse : un sillage qui s'allonge quand il accélère, et une nappe d'eau sous lui
      const g = b.glisse, k = b.r / 48, n = Math.max(3, Math.min(v.sn - 1, Math.round((NS - 1) * (0.28 + 0.72 * (g - 0.5)))));
      ctx.lineCap = "round"; ctx.globalAlpha = 0.9;
      if (v.sn > 3) for (let c = 0; c < 4; c++) {   // des traits ronds qui rétrécissent : le sillage reste souple même après un rebond
        ctx.strokeStyle = CS[c];
        for (let i = n - 1; i >= 0; i--) { const a = (v.si - i + NS) % NS, p = (v.si - i - 1 + NS) % NS, f = 1 - i / n; ctx.lineWidth = Math.max(0.5, 92 * k * LS[c] * Math.pow(f, 0.8) * (1 + 0.07 * Math.sin(i * 1.3 - this.temps * 16))); ctx.beginPath(); ctx.moveTo(v.sx[p], v.sy[p]); ctx.lineTo(v.sx[a], v.sy[a]); ctx.stroke(); }
      }
      ctx.globalAlpha = 0.92; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(v.sa); const e = g - 1; ctx.translate(-7 * k * Math.max(0, e) * 2, 0); ctx.scale(k * (1 + 0.16 * e), k * (1 - 0.1 * e)); ctx.rotate(this.temps * 0.9 - v.sa); const z = 84 * (0.97 + 0.02 * Math.sin(this.temps * 5)); ctx.imageSmoothingQuality = "high"; ctx.drawImage(nappe(), -z, -z, 2 * z, 2 * z); ctx.restore();
      if (g > 1.12) for (let i = 0; i < 10; i++) { const f = (h01(i + 7) + this.temps * 2.6) % 1, sg = i % 2 ? 1 : -1, a = v.sa + sg * (0.5 + 0.9 * f), r = b.r * (1.18 + 0.5 * f); goutte(ctx, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, a + sg * 0.5, 15 * k, (1 - f) * Math.min(1, (g - 1.12) * 4), false); }   // l'eau gicle devant quand il fonce
      if (g < 0.88) for (let i = 0; i < 2; i++) { const f = (this.temps * 0.8 + i / 2) % 1; ctx.globalAlpha = (1 - f) * Math.min(1, (0.88 - g) * 4) * 0.8; ctx.strokeStyle = "#bfe9ff"; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1.35 + 0.5 * f), 0, T); ctx.stroke(); }   // des ronds dans l'eau quand il freine
      ctx.globalAlpha = 1;
    }
    majBras(dt, b, v, h, bs) {
      const j = b.jetEau, tire = j.etat === "tire", arme = tire || j.etat === "vise", k = b.r / 48;
      if (arme) { if (v.cu <= 0) v.cq = POSE.canonMain + tourne(j.ang - POSE.canonMain); else v.cq += tourne(j.ang - v.ca); v.ca = j.ang; }
      v.cu = arme ? Math.min(1, v.cu + dt / 0.28) : Math.max(0, v.cu - dt / 0.4); v.jt += dt; v.jq += dt;
      let loin = 122; if (arme && bs[j.cible]) { const w = bs[j.cible]; loin = Math.max(68, Math.min(112, (Math.hypot(w.x - b.x, w.y - b.y) - w.r) / k - BOUCHE - 8)); }   // tout près : le bras se replie
      v.cd += (loin - v.cd) * Math.min(1, dt * 14); if (tire) { v.jl = j.long; v.jc += ((j.touche ? 1 : 0) - v.jc) * Math.min(1, dt * 20); } else if (v.jq > 0.12) v.jc = 0;
      if (b.prise) {   // la tentacule qui attrape, et la main du harpon court
        const q = b.prise, w = q.cible != null ? bs[q.cible] : null, age = (b.t - q.debut) / 240;
        if (w && q.etat !== "attend") {
          v.pl = 0; v.pcx = (w.x - b.x) / k; v.pcy = (w.y - b.y) / k; v.pr = w.r / k + 10; const u = q.etat === "lance" ? sec(age / 0.26 * 0.62) : q.etat === "enroule" ? mix(0.979, 1, lis(age / 0.2)) : 1; v.pu = Math.max(v.pu, u); if (q.etat === "lance") v.pu = u;
          v.pt = q.etat === "lance" ? 0.05 : q.etat === "enroule" ? mix(0.05, 4.5, lis(age / 0.3)) : 4.5; v.pm += ((q.etat === "ramene" ? 32 : 8) - v.pm) * Math.min(1, dt * 7);
        } else { v.pl += dt; v.pt = Math.max(0.05, v.pt - dt * 19); if (v.pl > 0.1) v.pu = Math.max(0, v.pu - dt / 0.4); }
        const c = h.cible != null ? bs[h.cible] : null, but = h.etat === "arme" || h.etat === "sert" ? 74 : h.etat === "tient" && c ? Math.max(60, Math.min(120, (Math.hypot(c.x - b.x, c.y - b.y) - c.r) / k - 36)) : 104; v.hd += (but - v.hd) * Math.min(1, dt * (h.etat === "tient" ? 45 : 16));
      }
      const pris = h.etat === "arme" || h.etat === "sert" || h.etat === "lance" || h.etat === "tient";
      if (pris) { if (v.hu <= 0) v.hq = POSE.harponMain + tourne(h.ang - POSE.harponMain); else v.hq += tourne(h.ang - v.ha); v.ha = h.ang; }
      v.hu = pris ? Math.min(1, v.hu + dt / 0.13) : Math.max(0, v.hu - dt / 0.42);
    }
    lesBras(ctx, b, v, h) {   // niveaux 2 et 3, tout est sous les billes : petites pattes (ou tentacules nues), bras au canon, jet, bras au harpon
      const k = b.r / 48, t = this.temps + b.place * 1.7, p = b.place % 4, cu = lis(v.cu), hu = lis(v.hu), tire = b.jetEau.etat === "tire", rec = tire ? 5 + 2 * Math.sin(t * 60) : 0;
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k);
      if (b.prise) this.brasDuBas(ctx, b, v, t, p, k);
      else for (let s = -1; s < 2; s += 2) { KN = 4; KX[0] = s * 25; KY[0] = 25; KX[1] = s * 37; KY[1] = 39; KX[2] = s * 47; KY[2] = 48; KX[3] = s * 56 + s * Math.sin(t * 3) * 1.2; KY[3] = 57; courbe(18); ruban(ctx, p, 18, -s, 2.1, 0.1, 0.62); }
      // --- bras gauche : le canon à eau
      const mc = mix(POSE.canonMain, v.cq, 0.86 * cu), ca = mix(POSE.canon + 0.05 * Math.sin(t * 2), v.cq, cu); bras(-2.36 + 0.3 * cu * (v.cq - POSE.canonMain), mc, v.cd - rec, t, 0);
      const cx = PX[NB], cy = PY[NB], cc = Math.cos(ca), cs = Math.sin(ca); ruban(ctx, p, NB, 1, 1.3, 0.5);
      if (tire || v.jq < 0.12) {
        const ox = cx + cc * BOUCHE, oy = cy + cs * BOUCHE, bx = Math.cos(b.jetEau.ang) * (v.jl / k), by = Math.sin(b.jetEau.ang) * (v.jl / k); if (tire) { v.bx = bx; v.by = by; }
        const dx = v.bx - ox, dy = v.by - oy, D = Math.hypot(dx, dy); if (dx * cc + dy * cs > 0) jet(ctx, ox, oy, Math.atan2(dy, dx), D, Math.min(1, v.jt / 0.09), tire ? 0 : v.jq / 0.12, t, v.jt > 0.08 ? v.jc * (tire ? 1 : 1 - v.jq / 0.12) : 0);
      }
      const im = N2.canon[p], fl = cc < 0 ? -1 : 1; ctx.save(); ctx.translate(cx, cy); ctx.rotate(ca); ctx.scale(1, fl); const hc = 66 * im.height / im.width; ctx.imageSmoothingQuality = "high"; ctx.drawImage(im, -18.5, -hc / 2, 66, hc); ctx.restore();
      // --- bras droit : le harpon
      const court = !!b.prise, libre = !court && (h.etat === "lance" || h.etat === "tient"), hm = mix(POSE.harponMain, v.hq, 0.97 * hu); bras(-0.78 + 0.3 * hu * (v.hq - POSE.harponMain), hm, mix(121, court ? v.hd : libre ? 82 : 96, hu), t, 2);
      const hx = PX[NB], hy = PY[NB], repos = POSE.harpon + 0.05 * Math.sin(t * 2 + 1), ha = repos + tourne(v.hq - repos) * hu; let tenu = true;
      if (libre || (!court && h.etat === "retour")) {   // en vol, planté, ou de retour en main : position prise dans l'arène, ramenée dans ce repère
        const u = libre ? 0 : lis(v.retour / (v.pres ? 0.14 : 0.32)), re = h.etat === "tient" ? 23 : 0, an = libre ? h.ang : v.ra + tourne(ha - v.ra) * u, wx = libre ? h.x - Math.cos(an) * (BOUT - re) : v.pres ? b.x + v.ox : v.rx, wy = libre ? h.y - Math.sin(an) * (BOUT - re) : v.pres ? b.y + v.oy : v.ry;
        const x = mix((wx - b.x) / k, hx, u), y = mix((wy - b.y) / k, hy, u), e = TAILLE_H * mix(1 / k, 1, u), c = Math.cos(an), s = Math.sin(an), ax = x - c * 78 * e, ay = y - s * 78 * e; tenu = Math.hypot(x - hx, y - hy) < 42 * e / TAILLE_H;
        if ((ax - hx) * c + (ay - hy) * s > 4) chaine(ctx, hx, hy, ax, ay, h.etat === "lance" ? 8 * Math.sin(this.temps * 60) : 0, this.temps * 30, 0.72);
        harpon(ctx, x, y, an, e, p); ruban(ctx, p, NB, 1, 1.3, 0.5); if (tenu) this.prise(ctx, hx, hy, an, p);
      } else { harpon(ctx, hx, hy, ha, TAILLE_H, p); ruban(ctx, p, NB, 1, 1.3, 0.5); this.prise(ctx, hx, hy, ha, p); }
      ctx.restore();
    }
    brasDuBas(ctx, b, v, t, p, k) {
      // --- à droite : elle attrape ; sinon enroulée en crochet
      const n = v.pu > 0 ? 100 : 48; repos(1, t, n);
      if (v.pu > 0) { const l = LONG; garder(n); chemin(v.pcx, v.pcy, v.pr, v.pt, t, v.pm); courbe(n, l, v.pu); fondre(n, lis(v.pu * 2.2)); }
      ruban(ctx, p, n, -1, 1, 0.35);
      // --- à gauche : elle se replie, des gouttes gonflent sur ses ventouses, elle fouette et les crache
      const e = b.encre, et = (b.t - v.e0) / 240, m = 48, actif = et < 1.5 && (v.lancee || e.etat === "elan"); repos(-1, t + 1.3, m);
      if (actif) {
        const an = Math.atan2(e.y - b.y, e.x - b.x), f = lis((et - 0.5) / 0.13), r = lis((et - 0.86) / 0.55);
        garder(m); KN = 8; for (let i = 0; i < 8; i++) { KX[i] = ARME[i * 2]; KY[i] = ARME[i * 2 + 1]; } courbe(m); fondre(m, lis(et / 0.36));
        if (f > 0) { garder(m); bras(2.36, 2.36 + Math.max(-2, Math.min(2, tourne(an - 2.36))), 168, t, 1, m); fondre(m, f); }
        if (r > 0) { garder(m); repos(-1, t + 1.3, m); fondre(m, r); }
        const q = (et - 0.08) / 0.5; if (q > 0 && q < 1) BOSSE = mix(0.02, 0.95, q);
      }
      ruban(ctx, p, m, 1, 1, 0.35); BOSSE = -1;
      if (actif) for (let i = 0; i < 6; i++) {
        const t0 = 0.59 + i * 0.026; if (et < 0.12 || et >= t0) continue; const x = (0.36 + i * 0.112) * m, j = Math.min(m - 1, Math.floor(x)), a = Math.atan2(PY[j + 1] - PY[j], PX[j + 1] - PX[j]), X = PX[j] - Math.sin(a) * 6.5, Y = PY[j] + Math.cos(a) * 6.5;
        v.gx[i] = b.x + X * k; v.gy[i] = b.y + Y * k; perle(ctx, X, Y, (8.4 - i * 0.45) * 0.7 * sec((et - 0.12 - i * 0.035) / 0.34) * (1 + 0.06 * Math.sin(t * 30 + i)), 0, false, p);
      }
    }
    crachat(ctx, b, v) {   // les gouttes en l'air, de la ventouse à la flaque
      const e = b.encre, et = (b.t - v.e0) / 240; if (!v.lancee || et > 1.2) return;
      for (let i = 0; i < 6; i++) {
        const u = (et - 0.59 - i * 0.026) / (0.36 + 0.05 * h01(i + 3)); if (u < 0 || u > 1) continue; const X = e.x + (h01(i + 31) - 0.5) * 80, Y = e.y + (h01(i + 47) - 0.5) * 56, ht = 70 + 40 * h01(i + 17), y = (q) => mix(v.gy[i], Y, q) - ht * Math.sin(Math.PI * q);
        perle(ctx, mix(v.gx[i], X, u), y(u), (11.5 - i * 0.45) * (1 + 0.3 * Math.sin(Math.PI * u)), Math.atan2(y(u + 0.02) - y(u), (X - v.gx[i]) * 0.02), true, b.place % 4);
      }
    }
    prise(ctx, x, y, an, p) { ctx.save(); ctx.translate(x, y); ctx.rotate(an); if (Math.cos(an) < 0) ctx.scale(1, -1); ctx.translate(-3, 0); ctx.drawImage(N2.prise[p], -18, -24, 56, 48); ctx.restore(); }
    dessous(ctx, bs) {
      ctx.save();
      if (bs.flaques && bs.flaques.length && pret2()) for (const q of bs.flaques) flaque(ctx, q, this.temps);
      for (const b of bs) if (b.harpon && b.glisse != null && b.pv > 0) this.surf(ctx, b, this.b[b.place % 4]);
      for (const g of this.gerbes) if (g.q < 1.7) this.gerbe(ctx, g);
      for (const b of bs) {
        if (b.jete && b.pv > 0) this.volee(ctx, b, this.b[b.place % 4]);
        const h = b.harpon; if (!h || b.pv <= 0) continue; const v = this.b[b.place % 4], k = b.r / 48;
        if (h.etat === "tient" && !(b.jetEau && h.fait < 0.03)) this.tour(ctx, b, h, bs[h.cible], b.jetEau ? 1.35 * h.fait : mix(0.12, 1.25, h.fait * h.fait));
        if (b.jetEau && pret2()) {
          this.lesBras(ctx, b, v, h); if (b.prise) this.crachat(ctx, b, v);
        }
        else if (h.etat === "lance" || h.etat === "tient") {   // la chaîne tendue, puis le harpon ; planté, sa pointe disparaît sous la bille
          const c = Math.cos(h.ang), s = Math.sin(h.ang), re = h.etat === "tient" ? 23 : 0, mx = h.x - c * (BOUT - re), my = h.y - s * (BOUT - re), ax = mx - c * ANNEAU, ay = my - s * ANNEAU;
          if ((ax - b.x) * c + (ay - b.y) * s > b.r - 6) chaine(ctx, b.x + c * (b.r - 4), b.y + s * (b.r - 4), ax, ay, h.etat === "lance" ? 12 * Math.sin(this.temps * 60) : 0, this.temps * 30, 0.72);
          harpon(ctx, mx, my, h.ang, TAILLE_H, b.place);
        } else if (h.etat === "retour") this.main(ctx, b, v, k);
        if (v.plante < 0.16 && h.etat === "tient") for (let i = 0; i < 9; i++) { const a = v.pa + Math.PI + (i / 8 - 0.5) * 2.4, d = 14 + 190 * v.plante; goutte(ctx, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, a, 20, 1 - v.plante / 0.16, i % 3 === 0); }
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    main(ctx, b, v, k = b.r / 48) {   // à côté de la bille ; au retour, il revient se ranger
      const c = Math.cos(v.an), s = Math.sin(v.an), av = (8 - 24 * v.rec) * k, x = b.x + c * av - s * 57 * k, y = b.y + s * av + c * 57 * k, h = b.harpon;
      if (h?.etat === "retour") { const u = lis(v.retour / 0.4), a = ((v.an - v.ra + Math.PI) % T + T) % T - Math.PI; harpon(ctx, mix(v.rx, x, u), mix(v.ry, y, u), v.ra + a * u, mix(TAILLE_H, TAILLE_H * k, u), b.place); return; }
      harpon(ctx, x, y, v.an, TAILLE_H * k, b.place);
    }
    tour(ctx, b, h, w, L) {   // traînée d'eau de l'ennemi qui tourne : elle s'allonge avec la vitesse
      if (!w) return; const n = 26, r0 = Math.hypot(w.x - b.x, w.y - b.y), sg = h.sens;
      for (let c = 0; c < 7; c++) {
        ctx.globalAlpha = TAL[c]; ctx.fillStyle = TRAINE[c]; const l = 40 * (1 - c * 0.135); ctx.beginPath();
        for (let i = 0; i <= n; i++) { const f = i / n, a = h.ang - sg * (L * (1 - f) + 0.12), r = r0 + 20 + 22 * Math.pow(f, 0.8); ctx.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); }
        for (let i = n; i >= 0; i--) { const f = i / n, a = h.ang - sg * (L * (1 - f) + 0.12), r = r0 + 20 + 22 * Math.pow(f, 0.8) - l * Math.pow(f, 0.7) * 1.25; ctx.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); }
        ctx.fill();
      }
      for (let i = 0; i < 12; i++) { const f = (h01(i) + this.temps * 1.7) % 1, a = h.ang - sg * (0.2 + f * L * 0.9), r = r0 + 34 + f * 46 * h01(i + 40); goutte(ctx, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, a + sg * (Math.PI / 2 - 0.5), 12 + 8 * h01(i + 9), (1 - f) * lis(h.fait * 4), false); }
    }
    volee(ctx, w, v) {   // lâché : une grande goutte derrière lui
      const an = Math.atan2(w.jete.dy, w.jete.dx), l = Math.min(200, (v.jet ? Math.hypot(w.x - v.vx, w.y - v.vy) : 0) * 1.4 + 40), k = w.r / 48; ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(an);
      for (let c = 0; c < 5; c++) { const L = l * (1 - c * 0.13), h = (50 - c * 9) * k; ctx.globalAlpha = c ? 1 : 0.9; ctx.fillStyle = TRAINE[c + 2]; ctx.beginPath(); ctx.moveTo(-L - 30, 0); ctx.quadraticCurveTo(-L * 0.4, -h * 1.05, 0, -h); ctx.quadraticCurveTo(h * 1.32, 0, 0, h); ctx.quadraticCurveTo(-L * 0.4, h * 1.05, -L - 30, 0); ctx.fill(); }
      ctx.restore();
    }
    gerbe(ctx, o) {   // impact au mur : fissures, gerbe d'eau, éclair blanc
      const q = o.q, g = o.g; ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.an);
      const f = 1 - lis((q - 1.1) / 0.6); ctx.globalAlpha = f;
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.9, l = (34 + 44 * h01(i + 3 + g)) * sec(q / 0.07), x1 = Math.cos(a) * l * 0.5, y1 = Math.sin(a) * l * 0.9, x2 = Math.cos(a + 0.25 * (h01(i + g) - 0.5)) * l * 0.62, y2 = Math.sin(a + 0.3 * (h01(i + g) - 0.5)) * l * 1.5; ctx.fillStyle = i % 2 ? "#dff4ff" : "#6fc6ff"; ctx.beginPath(); ctx.moveTo(0, y1 * 0.12 - 2.6); ctx.lineTo(x1, y1 - 1.8); ctx.lineTo(x2, y2); ctx.lineTo(x1 + 1.5, y1 + 1.8); ctx.lineTo(0, y1 * 0.12 + 2.6); ctx.fill(); }
      if (q < 0.75) {
        const u = sec(q / 0.4), z = 1 - lis((q - 0.28) / 0.42);
        for (let c = 0; c < 3; c++) { ctx.fillStyle = c === 0 ? "#2f9bf0" : c === 1 ? "#8fd8ff" : "#ffffff"; ctx.globalAlpha = c ? 1 : 0.85; for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.75, l = (70 + 85 * h01(i + 21 + g)) * u * (1 - c * 0.2), w = (15 + 8 * h01(i + 5 + g)) * (1 - c * 0.3) * z; ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(8, -w * 0.5); ctx.quadraticCurveTo(l * 0.55, -w * 0.55, l, 0); ctx.quadraticCurveTo(l * 0.55, w * 0.55, 8, w * 0.5); ctx.fill(); ctx.restore(); } }
        for (let i = 0; i < 20; i++) { const a = (h01(i + 60 + g) - 0.5) * 2.7, d = (150 + 330 * h01(i + 70 + g)) * q * (1 - q * 0.5); goutte(ctx, Math.cos(a) * d, Math.sin(a) * d, a, 13 + 9 * h01(i + g), z, i % 4 === 0); }
        if (q < 0.13) { ctx.globalAlpha = 1 - q / 0.13; ctx.fillStyle = "#ffffff"; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i * T / 16, r = i % 2 ? 26 : i % 4 ? 70 : 112; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); }
      }
      ctx.restore();
    }
  }
  BVB.harponneur = { etat: () => new Etat(), pret, pret2, couronne };
  addEventListener("load", () => setTimeout(charger, 900));
})();
