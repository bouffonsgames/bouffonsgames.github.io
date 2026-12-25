// Ball vs Ball : Poséidon niveaux 1 (le Harponneur), 2 (deux tentacules : harpon et canon à eau) et 3 (quatre : l'amphore d'encre et le bouclier-coquillage en plus). Affichage seulement ; règles dans simulation.js, REGLES.harpon, jetEau, encre et coquille.
// La couronne et le harpon viennent de sprites/poseidon/ ; les maillons de la chaîne, les gouttes et les ventouses sont peints une fois au chargement, puis seulement posés : rien n'est alloué pendant le rendu.
// const po = BVB.harponneur.etat()   un état par combat
// po.evenement(e, bs, son)           lancer, planter, jeter, impact au mur
// po.maj(dt, bs)                     fait vivre l'eau
// po.dessous(ctx, bs)                sous les billes : traînées d'eau, chaîne et harpon en vol, gerbes au mur
// BVB.harponneur.couronne(ctx, b, temps)   couronne et petites ventouses, sur la bille
// po.main(ctx, b, po, cible)   harpon tenu à côté de la bille
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2;
  const EAU = ["#e6f8ff", "#7fd2ff", "#2f9bf0", "#1668c4"], TRAINE = ["#1668c4", "#1f7ddb", "#2f9bf0", "#56b8ff", "#8fd8ff", "#d8f4ff", "#ffffff"], TAL = [0.2, 0.35, 0.55, 0.8, 0.9, 1, 1];
  const lis = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), sec = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 4)), mix = (a, b, t) => a + (b - a) * t;
  const h01 = (i) => { const v = Math.sin(i * 127.1 + 7) * 43758.5453; return v - Math.floor(v); };
  // ---- pièces découpées par outils/bvb_poseidon_sprites.py : [x, y, largeur, hauteur] autour du point d'accroche (centre de la bille ; main qui tient le harpon)
  const PIECES = { couronne1: [-39.92, -90.49, 79.84, 55.18], harpon: [-85.34, -37.68, 227.65, 75.36] }, FOND = ["#ff2430", "#1f8fff", "#14c96c", "#ffb000"], DOSSIER = "sprites/poseidon/", VERSION = 1, IM = {}, C = {};
  let reste = 4, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of Object.keys(PIECES).flatMap((n) => [n, n + "_couleur"])) { const i = new Image(); i.onload = () => { if (!--reste) composer(); }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  function composer() {   // une fois au chargement : une version par couleur de joueur
    for (const n in PIECES) C[n] = FOND.map((coul) => {
      const im = IM[n + "_couleur"], t = document.createElement("canvas"), c = document.createElement("canvas"); t.width = c.width = im.width; t.height = c.height = im.height;
      const g = t.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0);
      const h = c.getContext("2d"); h.drawImage(IM[n], 0, 0); h.drawImage(t, 0, 0); return c;
    });
  }
  const pret = () => { charger(); return !!C.harpon; };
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
    ctx.rotate(b.vx / v * 0.05 + 0.014 * Math.sin(temps * 2.4)); ctx.translate(0, 0.5 * Math.sin(temps * 3.1)); poser(ctx, "couronne1", b.place); ctx.restore();
  }
  function goutte(ctx, x, y, an, l, al, blanc) { ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.rotate(an); ctx.scale(l / 24, l / 24); ctx.imageSmoothingQuality = "high"; ctx.drawImage(GOUTTE[blanc ? 1 : 0], -26, -12, 44, 24); ctx.restore(); }
  function chaine(ctx, x0, y0, x1, y1, mou, ph, e) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy); if (d < 4) return; const n = Math.max(1, Math.round(d / (11.5 * e))), nx = -dy / d, ny = dx / d, an = Math.atan2(dy, dx);
    for (let q = 0; q < 2; q++) for (let i = q; i <= n; i += 2) { const u = i / n, w = mou * (Math.sin(u * Math.PI) + 0.25 * Math.sin(u * 9 + ph) * Math.sin(u * Math.PI)); ctx.save(); ctx.translate(x0 + dx * u + nx * w, y0 + dy * u + ny * w); ctx.rotate(an + mou * Math.PI * Math.cos(u * Math.PI) / d); ctx.scale(e, e); ctx.imageSmoothingQuality = "high"; ctx.drawImage(MAILLON[q], -12, -8, 24, 16); ctx.restore(); }
  }
  // ---- niveau 2 : bras, petites pattes et canon (outils/bvb_poseidon_bras.py), une image par couleur ; chargés au premier Poséidon niveau 2
  const N2 = { bras: [], patte: [], canon: [], prise: [], anse: [] }; let reste2 = 12, lance2 = false;
  function pret2() {
    if (!lance2) { lance2 = true; for (const n of ["bras", "patte", "canon"]) for (let p = 0; p < 4; p++) { const i = new Image(); i.onload = () => { N2[n][p] = i; if (!--reste2) composer2(); }; i.src = `${DOSSIER}${n}${p}.webp?v=1`; } }
    return pret() && !!N2.anse[3];
  }
  function composer2() {
    for (let p = 0; p < 4; p++) {
      const t = BVB.marbre.tons(["#ee2638", "#1f86f2", "#14bd68", "#f7ae0c"][p]);
      for (const [n, a, b] of [["bras", 0.14, 0.225], ["patte", 0.26, 0.55]]) N2[n][p] = toile(N2[n][p].width, N2[n][p].height, 1, (g) => {   // la bille fait une ombre douce sur la racine
        g.drawImage(N2[n][p], 0, 0); g.globalCompositeOperation = "source-atop"; const w = g.canvas.width, q = g.createLinearGradient(w * a, 0, w * b, 0); q.addColorStop(0, t.k(0.34, 0.6)); q.addColorStop(1, t.k(0.34, 0)); g.fillStyle = q; g.fillRect(0, 0, w, g.canvas.height); });
      N2.prise[p] = tours(t, 5.2, [[4.4, 4, 1], [3.7, 3.2, 0.2], [2.9, 1.8, -0.6]], 6.6); N2.anse[p] = tours(t, 12, [[4.4, 4, 1.6], [3.6, 2.4, -0.6]], 6.4);
    }
  }
  // ---- niveau 3 : amphore, vague d'encre et coquillage (outils/bvb_poseidon_niv3.py) ; chargés au premier Poséidon niveau 3
  const N3 = { amphore: [], coquille: [], prise: [], vague: null }; let reste3 = 9, lance3 = false;
  function pret3() {
    if (!lance3) { lance3 = true; for (const n of ["amphore0", "amphore1", "amphore2", "amphore3", "coquille0", "coquille1", "coquille2", "coquille3", "vague"]) { const i = new Image(); i.onload = () => { if (n === "vague") N3.vague = i; else N3[n.slice(0, -1)][+n.slice(-1)] = i; reste3--; }; i.src = `${DOSSIER}${n}.webp?v=1`; } }
    if (!pret2() || reste3) return false;
    if (!N3.prise.length) for (let p = 0; p < 4; p++) N3.prise[p] = tours(BVB.marbre.tons(["#ee2638", "#1f86f2", "#14bd68", "#f7ae0c"][p]), 3.6, [[4.4, 4, 2.4], [3.6, 2.4, 1]], 6);
    return true;
  }
  // le bout du tentacule enroulé (autour du manche, autour du canon) : quelques tours lisses, peints une fois ; repère : la main en 0,0, l'objet vers la droite
  const tours = (t, l, W, pas) => toile(56, 48, 5, (g) => {
    g.translate(18, 24); const n = 14, K = 36;
    W.forEach(([w0, w1, lg], i) => {
      const P = []; for (let k = 0; k <= n; k++) { const u = k / 7 - 1; P.push([i * pas + u * 1.7, -u * (l + lg)]); }
      const d = Math.hypot(3.4, 2 * (l + lg)), nx = 2 * (l + lg) / d, ny = 3.4 / d, w = (k) => mix(w0, w1, Math.pow(k / n, 0.8));
      for (let j = 0; j < K; j++) {
        const f = j / (K - 1), e = 1 - 0.86 * f, dx = -0.17 * f, dy = -0.36 * f; g.fillStyle = t.k(f < 0.5 ? mix(0.56, 1, lis(f / 0.5)) : mix(1, 1.17, lis((f - 0.5) / 0.5))); g.beginPath();
        for (let k = 0; k <= n; k++) g.lineTo(P[k][0] + (nx * e + dx) * w(k), P[k][1] + (ny * e + dy) * w(k));
        const a = Math.atan2(ny, nx); g.arc(P[n][0] + dx * w1, P[n][1] + dy * w1, w1 * e, a, a - Math.PI, true);
        for (let k = n; k >= 0; k--) g.lineTo(P[k][0] - (nx * e - dx) * w(k), P[k][1] - (ny * e - dy) * w(k));
        g.arc(P[0][0] + dx * w0, P[0][1] + dy * w0, w0 * e, a + Math.PI, a, true); g.fill();
      }
    });
  });
  // courbe lisse par KN points de passage (KX, KY) → points régulièrement espacés (PX, PY) ; tampons fixes
  const KX = new Float32Array(10), KY = new Float32Array(10), OX = new Float32Array(41), OY = new Float32Array(41), OL = new Float32Array(41), PX = new Float32Array(41), PY = new Float32Array(41), NB = 30; let KN = 0, LONG = 0;
  const point = (a, d) => { KX[KN] = Math.cos(a) * d; KY[KN++] = Math.sin(a) * d; };
  const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  function courbe(n) {
    const m = KN - 1;
    for (let j = 0; j <= n; j++) { const u = j / n * m, i = Math.min(m - 1, Math.floor(u)), t = u - i, a = Math.max(0, i - 1), d = Math.min(m, i + 2); OX[j] = cat(KX[a], KX[i], KX[i + 1], KX[d], t); OY[j] = cat(KY[a], KY[i], KY[i + 1], KY[d], t); OL[j] = j ? OL[j - 1] + Math.hypot(OX[j] - OX[j - 1], OY[j] - OY[j - 1]) : 0; }
    LONG = OL[n]; for (let j = 0, i = 1; j <= n; j++) { const d = LONG * j / n; while (i < n && OL[i] < d) i++; const t = (d - OL[i - 1]) / (OL[i] - OL[i - 1] || 1); PX[j] = mix(OX[i - 1], OX[i], t); PY[j] = mix(OY[i - 1], OY[i], t); }
  }
  // l'image du tentacule posée le long de la courbe, par tranches qui se recouvrent
  function ruban(ctx, im, n, haut, sens, pied) {
    const dl = LONG / n, pas = im.width / n; ctx.imageSmoothingQuality = "medium";
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n, k = haut * (1 + pied * Math.pow(1 - Math.min(1, s / 0.22), 2)), sw = Math.min(im.width - i * pas, pas * 1.55);
      ctx.save(); ctx.translate(PX[i], PY[i]); ctx.rotate(Math.atan2(PY[i + 1] - PY[i], PX[i + 1] - PX[i])); ctx.scale(1, sens); ctx.drawImage(im, i * pas, 0, sw, im.height, -dl * 0.2, -k / 2, dl * sw / pas + dl * 0.2, k); ctx.restore();
    }
  }
  const tourne = (d) => { d %= T; return d > Math.PI ? d - T : d < -Math.PI ? d + T : d; };
  const POSE = { canonMain: -2.42, canon: -2.62, harponMain: -0.72, harpon: -1.95 }, BOUCHE = 36;   // au repos, comme sur le modèle : le canon en haut à gauche, le harpon en haut à droite
  function bras(ra, ha, hd, t, ph, creux = 0) {   // de la racine (angle ra, sous la bille) à la main (angle ha, distance hd) ; il ondule
    const d = ha - ra; KN = 0; point(ra, 30); point(ra, 50);
    for (let i = 0; i < 4; i++) { const u = i === 0 ? 0.12 : i === 1 ? 0.42 : i === 2 ? 0.8 : 1, r = i === 0 ? 70 : i === 1 ? 88 : i === 2 ? hd * 0.94 : hd, o = i === 0 ? 1 : i === 1 ? 1.6 : i === 2 ? 1.2 : 0; point(ra + d * u + Math.sin(Math.PI * u) * creux + Math.sin(t * 2.4 - u * 3 + ph) * 0.045 * o, mix(r, hd, u * u * u * 0.6)); }
    courbe(NB);
  }
  const EAUX = ["#1668c4", "#2f9bf0", "#6fc6ff", "#c9efff", "#ffffff"], EAUXL = [1, 0.86, 0.64, 0.4, 0.2], ECUME = ["#2f9bf0", "#a6e0ff", "#ffffff"], ECUMEL = [1, 0.76, 0.5];
  function bordEau(x, sg, j, k, D, x0, x1, u, v, t, choc) {
    const f = x / D, w = 50 * k * (0.36 + 0.2 * f) * (1 + 0.13 * Math.sin(x * 0.085 - t * 46 + j * 1.3 + sg * 2) + 0.07 * Math.sin(x * 0.19 - t * 71 + sg * 4)) * Math.min(1, 0.62 + (x - x0) / 60);
    return w * (u < 1 || !choc ? Math.sqrt(Math.min(1, (x1 - x) / 26 + 0.05)) : 1) * (v > 0 ? Math.sqrt(Math.min(1, (x - x0) / 60 + 0.02)) : 1);
  }
  // ---- encre
  const ENCRE = ["#341685", "#4a22a8", "#5630bb", "#6a3bd0", "#8f63ee", "#d3bcff"], JOUEUR = ["#ee2638", "#1f86f2", "#14bd68", "#f7ae0c"], UA = 0.129;   // UA : pixel du dessin → unité ; la tige que serre le tentacule est en 529, 836, le col en 535, 379
  function amphore(ctx, x, y, a, p, plein, t) {   // plein : 0 vide, 1 prête à lancer
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); const S = UA / 0.62, mx = 6 * UA, my = -457 * UA, im = N3.amphore[p], v = N3.vague; ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#c98420"; ctx.beginPath(); ctx.ellipse(mx, my - 0.4, 90 * UA, 12 * UA, 0, 0, T); ctx.fill(); ctx.fillStyle = "#f2b632"; ctx.beginPath(); ctx.ellipse(mx, my - 1, 90 * UA, 11 * UA, 0, Math.PI, T); ctx.fill(); ctx.fillStyle = "#2c1270"; ctx.beginPath(); ctx.ellipse(mx, my, 79 * UA, 9 * UA, 0, 0, T); ctx.fill();
    ctx.drawImage(im, -189 * UA, -486 * UA, im.width * S, im.height * S);
    if (plein > 0.02) { ctx.translate(mx, my + 1.3); ctx.transform(mix(0.72, 1, plein) * (1 + 0.015 * Math.sin(t * 3)), 0, 0.05 * Math.sin(t * 2.6), plein * (1 + 0.03 * Math.sin(t * 3.4)), 0, 0); ctx.drawImage(v, -235 * UA, -282 * UA, v.width * S, v.height * S); }
    ctx.restore();
  }
  function tache(ctx, x, y, r, t, g) { ctx.beginPath(); for (let i = 0; i < 72; i++) { const w = i / 72 * T, q = r * (1 + 0.075 * Math.sin(w * 3 + 1 + g) + 0.06 * Math.sin(w * 5 + 2.4 + g * 2 + t * 0.7) + 0.03 * Math.sin(w * 8 - t * 1.1)); ctx.lineTo(x + Math.cos(w) * q * 1.08, y + Math.sin(w) * q * 0.96); } ctx.fill(); }
  function flaque(ctx, q, t) {   // au sol : bord à la couleur du joueur, reflets doux, bulles lentes
    const age = (q.vie - q.reste) / 240, fin = lis(q.reste / 240 / 0.6), f = (1 + 0.16 * Math.exp(-age * 7) * Math.cos(age * 20)) * sec(age / 0.22 + 0.02) * fin, r = q.r * f, x = q.x, y = q.y, g = q.id * 1.7 % 6, col = JOUEUR[q.place % 4]; if (r < 1) return;
    ctx.globalAlpha = 1; ctx.fillStyle = col; tache(ctx, x, y, r * 1.055, t, g); ctx.fillStyle = ENCRE[0]; tache(ctx, x, y, r, t, g); ctx.fillStyle = ENCRE[1]; tache(ctx, x - 2, y - 3, r * 0.9, t, g); ctx.fillStyle = ENCRE[2]; tache(ctx, x - 6, y - 8, r * 0.66, t, g);
    ctx.lineCap = "round"; ctx.strokeStyle = ENCRE[4]; ctx.lineWidth = 5 * f; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.ellipse(x, y, r * 0.84, r * 0.72, 0, 3.5, 4.35); ctx.stroke(); ctx.strokeStyle = ENCRE[5]; ctx.lineWidth = 2.6 * f; ctx.beginPath(); ctx.ellipse(x - 2, y - 2, r * 0.78, r * 0.66, 0, 3.65, 4.05); ctx.stroke();
    for (let i = 0; i < 6; i++) { const u = (t * 0.55 + h01(i + 3)) % 1, w = h01(i) * T, d = r * 0.68 * Math.sqrt(h01(i + 9)), bx = x + Math.cos(w) * d, by = y + Math.sin(w) * d * 0.85, k = 7.5 * Math.sin(Math.PI * u) * (0.6 + 0.5 * h01(i + 5)); if (k < 0.6) continue; ctx.globalAlpha = 0.9; ctx.fillStyle = ENCRE[3]; ctx.beginPath(); ctx.arc(bx, by, k, 0, T); ctx.fill(); ctx.fillStyle = ENCRE[5]; ctx.beginPath(); ctx.arc(bx - k * 0.3, by - k * 0.35, k * 0.24, 0, T); ctx.fill(); }
    for (let i = 0; i < 4; i++) { const w = 0.5 + i * 1.6 + g, d = r * 1.25, k = (7 - i * 0.8) * f; ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + Math.cos(w) * d, y + Math.sin(w) * d * 0.9, k + 1.6, 0, T); ctx.fill(); ctx.fillStyle = ENCRE[1]; ctx.beginPath(); ctx.arc(x + Math.cos(w) * d, y + Math.sin(w) * d * 0.9, k, 0, T); ctx.fill(); }
    if (age < 0.4) for (let i = 0; i < 16; i++) { const w = i / 16 * T + h01(i), d = (50 + 150 * h01(i + 4)) * sec(age / 0.4); ctx.globalAlpha = 1 - lis((age - 0.2) / 0.2); ctx.fillStyle = i % 3 ? ENCRE[1] : ENCRE[4]; ctx.beginPath(); ctx.arc(x + Math.cos(w) * d, y + Math.sin(w) * d * 0.85 - 30 * Math.sin(Math.PI * age / 0.4), 6.5 * (1 - age) * (0.6 + h01(i + 8)), 0, T); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  function encreVol(ctx, x, y, a, e, t) {   // l'encre en l'air : une grosse goutte lisse qui s'étire
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(e, e);
    for (let c = 0; c < 3; c++) { const k = c === 0 ? 19 : c === 1 ? 16.3 : 10.5, o = c === 0 ? 0 : c === 1 ? -1.5 : -4; ctx.fillStyle = ENCRE[c === 0 ? 0 : c === 1 ? 1 : 3]; ctx.beginPath(); for (let i = 0; i <= 40; i++) { const w = i / 40 * T, q = Math.cos(w), l = q < 0 ? 1 + 1.1 * q * q * (1 + 0.15 * Math.sin(t * 30)) : 1, r = k * (1 + 0.05 * Math.sin(w * 4 + t * 22)); ctx.lineTo(q * r * l, Math.sin(w) * r * (q < 0 ? 1 + q * 0.35 : 1) + o); } ctx.fill(); }
    ctx.fillStyle = ENCRE[5]; ctx.beginPath(); ctx.ellipse(2, -9, 6, 2.6, -0.2, 0, T); ctx.fill(); ctx.fillStyle = ENCRE[1]; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-36 - i * 11, Math.sin(t * 20 + i * 2) * 7, 4.6 - i * 0.8, 0, T); ctx.fill(); } ctx.restore();
  }
  function eclatOr(ctx, x, y, a, q) {   // un tir s'écrase sur le coquillage
    const u = sec(q / 0.3); ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.globalAlpha = 1 - lis((q - 0.12) / 0.28);
    for (let i = 0; i < 11; i++) { const l = 16 + 44 * u * (0.6 + 0.6 * h01(i + 7)), b = 5 * (1 - u * 0.7), d = 12 + 22 * u; ctx.save(); ctx.rotate((i / 10 - 0.5) * 2.6); ctx.fillStyle = i % 3 ? "#ffd966" : "#ffffff"; ctx.beginPath(); ctx.moveTo(d, -b / 2); ctx.lineTo(l + 14, 0); ctx.lineTo(d, b / 2); ctx.fill(); ctx.restore(); }
    if (q < 0.08) { ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.ellipse(2, 0, 6, 17, 0, 0, T); ctx.fill(); } ctx.restore();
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
      this.b = Array.from({ length: 4 }, () => ({ an: null, rec: 0, retour: 9, rx: 0, ry: 0, ra: 0, plante: 9, px: 0, py: 0, pa: 0, vol: 9, vx: 0, vy: 0, jet: false,
        cu: 0, ca: POSE.canon, cq: POSE.canon, cd: 122, hu: 0, hq: 0, ha: 0, jt: 9, jq: 9, jl: 0, jc: 0, bx: 0, by: 0, pres: false, ox: 0, oy: 0,
        et: 9, es: 1, ex: 0, ey: 0, ax: 0, ay: 0, bu: 0, ba: 0.6, bs: 0, bt: 9, ix: 0, iy: 0, ia: 0, br: 0, cx: 0, cy: 0, cr: 0 }));   // niveau 2 : bras du canon (cu : tendu, cq : angle), bras du harpon (hu, hq), jet (jt : depuis le départ, jq : depuis la fin) ; niveau 3 : amphore (et : depuis l'élan, es : côté, ex/ey : bouche au lancer), coquillage (bu : levé, ba : angle, bt : depuis le dernier tir arrêté)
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
        case "encreElan": v.et = 0; { const w = bs[e.place], c = bs[w.encre.cible]; v.es = c && c.x > w.x ? -1 : 1; } return true;
        case "encreLance": v.ex = v.ax; v.ey = v.ay; son("vwoosh", 0.9); return true;
        case "encreFlaque": son("bulle", 0.8); son("vague", 0.35); return true;
        case "coquille": v.bt = 0; v.ix = e.x; v.iy = e.y; v.ia = e.ang; son("garde", 1.1); if (!e.reste) son("pose", 0.6); return true;
        case "jetMur": son("choc", 0.5, 60); son("vague", 0.4); return true;
        case "harponMur": { let g = this.gerbes[0]; for (const o of this.gerbes) if (o.q > g.q) g = o; g.q = 0; g.x = e.x; g.y = e.y; g.an = e.ang; g.g = (g.g + 17) % 900; this.b[e.place % 4].jet = false; son("boom", 0.8); son("choc", 1); return true; }
      }
      return false;
    }
    maj(dt, bs) {
      this.temps += dt; for (const g of this.gerbes) if (g.q < 9) g.q += dt;
      for (const b of bs) {
        const v = this.b[b.place % 4], h = b.harpon; v.plante += dt; v.vol += dt; if (!b.jete) v.jet = false; if (!h) continue;
        if (b.jetEau) this.majBras(dt, b, v, h, bs);
        if (h.etat === "retour") { if (v.retour > 8) v.retour = 0; v.retour += dt; } else { v.retour = 9; if (h.etat !== "pret" && h.etat !== "arme") { const c = Math.cos(h.ang), s = Math.sin(h.ang); v.rx = h.x - c * (BOUT - 15); v.ry = h.y - s * (BOUT - 15); v.ra = h.ang; v.pres = h.etat === "tient"; v.ox = v.rx - b.x; v.oy = v.ry - b.y; } }
        v.rec += ((h.etat === "arme" ? 1 : 0) - v.rec) * Math.min(1, dt * 22);
        let but = h.etat === "arme" ? h.ang : null;   // au repos, le harpon suit l'ennemi le plus proche
        if (but === null) { let m = Infinity; for (const w of bs) if (w !== b && w.pv > 0) { const d = (w.x - b.x) ** 2 + (w.y - b.y) ** 2; if (d < m) { m = d; but = Math.atan2(w.y - b.y, w.x - b.x); } } }
        if (but === null) but = v.an ?? -0.6; if (v.an === null) v.an = but;
        let q = (but - v.an) % T; if (q > Math.PI) q -= T; else if (q < -Math.PI) q += T; v.an += q * Math.min(1, dt * (h.etat === "arme" ? 20 : 6));
      }
    }
    majBras(dt, b, v, h, bs) {
      const j = b.jetEau, tire = j.etat === "tire", arme = tire || j.etat === "vise", k = b.r / 48;
      if (arme) { if (v.cu <= 0) v.cq = POSE.canonMain + tourne(j.ang - POSE.canonMain); else v.cq += tourne(j.ang - v.ca); v.ca = j.ang; }
      v.cu = arme ? Math.min(1, v.cu + dt / 0.28) : Math.max(0, v.cu - dt / 0.4); v.jt += dt; v.jq += dt;
      let loin = 122; if (arme && bs[j.cible]) { const w = bs[j.cible]; loin = Math.max(68, Math.min(112, (Math.hypot(w.x - b.x, w.y - b.y) - w.r) / k - BOUCHE - 8)); }   // tout près : le bras se replie
      v.cd += (loin - v.cd) * Math.min(1, dt * 14); if (tire) { v.jl = j.long; v.jc += ((j.touche ? 1 : 0) - v.jc) * Math.min(1, dt * 20); } else if (v.jq > 0.12) v.jc = 0;
      if (b.encre) {
        v.et += dt; v.bt += dt; const c = b.coquille;
        if (c.leve) { if (v.bu <= 0) v.ba = 0.6 + tourne(c.ang - 0.6); else v.ba += tourne(c.ang - v.bs); v.bs = c.ang; }
        v.bu = c.leve ? Math.min(1, v.bu + dt / 0.12) : Math.max(0, v.bu - dt / 0.35);
      }
      const pris = h.etat === "arme" || h.etat === "lance" || h.etat === "tient";
      if (pris) { if (v.hu <= 0) v.hq = POSE.harponMain + tourne(h.ang - POSE.harponMain); else v.hq += tourne(h.ang - v.ha); v.ha = h.ang; }
      v.hu = pris ? Math.min(1, v.hu + dt / 0.13) : Math.max(0, v.hu - dt / 0.42);
    }
    deuxBras(ctx, b, v, h) {   // niveau 2, tout est sous les billes : petites pattes, bras au canon, jet, bras au harpon
      const k = b.r / 48, t = this.temps + b.place * 1.7, p = b.place % 4, cu = lis(v.cu), hu = lis(v.hu), tire = b.jetEau.etat === "tire", rec = tire ? 5 + 2 * Math.sin(t * 60) : 0;
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k);
      const trois = b.encre && pret3();
      if (trois) this.brasDuBas(ctx, b, v, t, p, cu, k);
      else for (let s = -1; s < 2; s += 2) { KN = 4; KX[0] = s * 25; KY[0] = 25; KX[1] = s * 37; KY[1] = 39; KX[2] = s * 47; KY[2] = 48; KX[3] = s * 56 + s * Math.sin(t * 3) * 1.2; KY[3] = 57; courbe(12); ruban(ctx, N2.patte[p], 12, 23, s, 0.15); }
      // --- bras gauche : le canon à eau
      const mc = mix(POSE.canonMain, v.cq, 0.86 * cu), ca = mix(POSE.canon + 0.05 * Math.sin(t * 2), v.cq, cu); bras(-2.36 + 0.3 * cu * (v.cq - POSE.canonMain), mc, v.cd - rec, t, 0);
      const cx = PX[NB], cy = PY[NB], cc = Math.cos(ca), cs = Math.sin(ca); ruban(ctx, N2.bras[p], NB, 25, 1, 0.5);
      if (tire || v.jq < 0.12) {
        const ox = cx + cc * BOUCHE, oy = cy + cs * BOUCHE, bx = Math.cos(b.jetEau.ang) * (v.jl / k), by = Math.sin(b.jetEau.ang) * (v.jl / k); if (tire) { v.bx = bx; v.by = by; }
        const dx = v.bx - ox, dy = v.by - oy, D = Math.hypot(dx, dy); if (dx * cc + dy * cs > 0) jet(ctx, ox, oy, Math.atan2(dy, dx), D, Math.min(1, v.jt / 0.09), tire ? 0 : v.jq / 0.12, t, v.jt > 0.08 ? v.jc * (tire ? 1 : 1 - v.jq / 0.12) : 0);
      }
      const im = N2.canon[p], fl = cc < 0 ? -1 : 1; ctx.save(); ctx.translate(cx, cy); ctx.rotate(ca); ctx.scale(1, fl); const hc = 60 * im.height / im.width; ctx.drawImage(im, -21.6, -hc / 2, 60, hc); ctx.translate(-7, 0); ctx.drawImage(N2.anse[p], -18, -24, 56, 48); ctx.restore();
      // --- bras droit : le harpon
      const libre = h.etat === "lance" || h.etat === "tient", hm = mix(POSE.harponMain, v.hq, 0.97 * hu); bras(-0.78 + 0.3 * hu * (v.hq - POSE.harponMain), hm, mix(121, libre ? 82 : 96, hu), t, 2);
      const hx = PX[NB], hy = PY[NB], repos = POSE.harpon + 0.05 * Math.sin(t * 2 + 1), ha = repos + tourne(v.hq - repos) * hu; let tenu = true;
      if (libre || h.etat === "retour") {   // en vol, planté, ou de retour en main : position prise dans l'arène, ramenée dans ce repère
        const u = libre ? 0 : lis(v.retour / (v.pres ? 0.14 : 0.32)), re = h.etat === "tient" ? 23 : 0, an = libre ? h.ang : v.ra + tourne(ha - v.ra) * u, wx = libre ? h.x - Math.cos(an) * (BOUT - re) : v.pres ? b.x + v.ox : v.rx, wy = libre ? h.y - Math.sin(an) * (BOUT - re) : v.pres ? b.y + v.oy : v.ry;
        const x = mix((wx - b.x) / k, hx, u), y = mix((wy - b.y) / k, hy, u), e = TAILLE_H * mix(1 / k, 1, u), c = Math.cos(an), s = Math.sin(an), ax = x - c * 78 * e, ay = y - s * 78 * e; tenu = Math.hypot(x - hx, y - hy) < 42 * e / TAILLE_H;
        if ((ax - hx) * c + (ay - hy) * s > 4) chaine(ctx, hx, hy, ax, ay, h.etat === "lance" ? 8 * Math.sin(this.temps * 60) : 0, this.temps * 30, 0.72);
        harpon(ctx, x, y, an, e, p); ruban(ctx, N2.bras[p], NB, 25, 1, 0.5); if (tenu) this.prise(ctx, hx, hy, an, p);
      } else { harpon(ctx, hx, hy, ha, TAILLE_H, p); ruban(ctx, N2.bras[p], NB, 25, 1, 0.5); this.prise(ctx, hx, hy, ha, p); }
      if (trois) { const im = N3.coquille[p], e = mix(1, 1.22, lis(v.bu)) * (1 + 0.08 * v.br), w = 66 * e, hh = w * im.height / im.width; ctx.save(); ctx.translate(v.cx, v.cy); ctx.rotate(v.cr); ctx.imageSmoothingQuality = "high"; ctx.drawImage(im, -w / 2, -hh / 2, w, hh); ctx.restore(); }
      ctx.restore();
    }
    brasDuBas(ctx, b, v, t, p, cu, k) {   // niveau 3 : le bras du coquillage (posé plus tard, devant les autres) et celui de l'amphore
      const bu = lis(v.bu), im = N2.bras[p]; v.br = v.bt < 0.22 ? Math.sin(v.bt / 0.22 * Math.PI) : 0;
      const sa = mix(0.6, v.ba, bu) + 0.02 * Math.sin(t * 1.7) * (1 - bu), sd = mix(108, 104, bu) - v.br * 9; bras(0.785 + 0.35 * (sa - 0.6), sa + 0.12 * (1 - bu), sd - 10, t, 4, 0.16 * (1 - bu)); ruban(ctx, im, NB, 27, 1, 0.35);
      v.cx = Math.cos(sa) * sd; v.cy = Math.sin(sa) * sd; v.cr = mix(0.02, sa + Math.PI / 2 - 0.2, bu);
      const el = lis(v.et / 0.3), ret = 1 - lis((v.et - 0.8) / 0.6), eu = el * ret, j = lis((v.et - 0.31) / 0.16) * ret, e = b.encre, ecarte = 0.72 * cu * Math.max(0, Math.cos(v.cq - 2.6));   // il s'écarte quand le canon tire de son côté
      const ea = 2.6 + 0.42 * eu - 0.62 * j - ecarte, ar = -0.1 + 0.03 * Math.sin(t * 2) + v.es * (0.5 * eu - 1.75 * j) + 0.12 * cu; bras(2.36, ea, mix(118, 112, eu), t, 1, -0.16 * (1 - eu)); const x = PX[NB], y = PY[NB]; ruban(ctx, im, NB, 27, -1, 0.35);
      amphore(ctx, x, y, ar, p, e.etat === "elan" ? 1 : e.etat === "vol" ? Math.max(0, 1 - (b.t - e.debut) / 19) : lis(1 - (e.fin - b.t) / 900), t);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ar - Math.PI / 2); ctx.translate(-1.5, 0); ctx.drawImage(N3.prise[p], -18, -24, 56, 48); ctx.restore();
      v.ax = b.x + (x + Math.sin(ar) * 63) * k; v.ay = b.y + (y - Math.cos(ar) * 63) * k;
    }
    prise(ctx, x, y, an, p) { ctx.save(); ctx.translate(x, y); ctx.rotate(an); if (Math.cos(an) < 0) ctx.scale(1, -1); ctx.translate(-3, 0); ctx.drawImage(N2.prise[p], -18, -24, 56, 48); ctx.restore(); }
    dessous(ctx, bs) {
      ctx.save();
      if (bs.flaques) for (const q of bs.flaques) flaque(ctx, q, this.temps);
      for (const g of this.gerbes) if (g.q < 1.7) this.gerbe(ctx, g);
      for (const b of bs) {
        if (b.jete && b.pv > 0) this.volee(ctx, b, this.b[b.place % 4]);
        const h = b.harpon; if (!h || b.pv <= 0) continue; const v = this.b[b.place % 4], k = b.r / 48;
        if (h.etat === "tient" && !(b.jetEau && h.fait < 0.03)) this.tour(ctx, b, h, bs[h.cible], b.jetEau ? 1.35 * h.fait : mix(0.12, 1.25, h.fait * h.fait));
        if (b.jetEau && pret2()) {
          this.deuxBras(ctx, b, v, h); const e = b.encre;
          if (e && e.etat === "vol") { const u = Math.min(1, (b.t - e.debut) / Math.max(1, e.fin - e.debut)), d = 0.02, ht = 96, X = mix(v.ex, e.x, u), Y = mix(v.ey, e.y, u) - ht * Math.sin(Math.PI * u); encreVol(ctx, X, Y, Math.atan2(mix(v.ey, e.y, u + d) - ht * Math.sin(Math.PI * (u + d)) - Y, mix(v.ex, e.x, u + d) - X), 1 + 0.35 * Math.sin(Math.PI * u), this.temps); }
          if (e && v.bt < 0.4) eclatOr(ctx, v.ix, v.iy, v.ia, v.bt);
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
  BVB.harponneur = { etat: () => new Etat(), pret, pret2, pret3, couronne };
  addEventListener("load", () => setTimeout(charger, 900));
})();
