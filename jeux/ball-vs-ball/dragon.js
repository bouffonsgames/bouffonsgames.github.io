// Ball vs Ball : les deux dragons. La bille est le dragon : ailes et queue derrière, cornes sur le bord. Feu : ailes de cuir, cornes en os. Glace : ailes et cornes de cristal.
// Affichage seulement ; règles dans simulation.js (REGLES.feu, REGLES.glace, majSouffle, touchePieges, picsGlace). Dessin provisoire : chaque pièce est peinte une seule fois par joueur, puis seulement tournée.
// BVB.dragon.derriere(ctx, b, id, niveau, temps) et devant(...) : autour de la bille. souffle(ctx, b, temps) : le cône de feu ou de glace. mursFeu / mursGlace(ctx, liste, couleurs, n, temps) : les bords piégés. Tout ce qui est grand passe sous les billes.
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, U = 6, PIECES = {};   // U : pixels par unité
  const TEINTES = [["#7a1020", "#e22a3a", "#ff9298"], ["#0f4a9c", "#1f8cec", "#8ed0ff"], ["#07603a", "#17ad60", "#86ecb4"], ["#9c6400", "#f0ac16", "#ffe28c"]];
  const toile = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w * U); c.height = Math.ceil(h * U); return c; };
  const deg = (g, x1, y1, x2, y2, cols) => { const d = g.createLinearGradient(x1, y1, x2, y2); cols.forEach((c, i) => d.addColorStop(i / (cols.length - 1), c)); return d; };
  function piece(w, h, ax, ay, peindre) { const c = toile(w, h), g = c.getContext("2d"); g.setTransform(U, 0, 0, U, ax * U, ay * U); g.lineCap = g.lineJoin = "round"; peindre(g); return { c, w, h, ax, ay }; }
  const poser = (ctx, p) => ctx.drawImage(p.c, -p.ax, -p.ay, p.w, p.h);
  // Aile droite, racine en 0,0, étendue vers la droite et le haut
  function aileCuir(t) {
    return piece(84, 84, 6, 58, (g) => {
      const B = [[74, -34], [70, -4], [52, 12], [30, 20]], C = [34, -46];   // pointes des doigts ; C : le coude
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(10, -34, C[0], C[1]); g.quadraticCurveTo(58, -52, B[0][0], B[0][1]); g.quadraticCurveTo(58, -22, B[1][0], B[1][1]); g.quadraticCurveTo(54, -8, B[2][0], B[2][1]); g.quadraticCurveTo(40, 0, B[3][0], B[3][1]); g.quadraticCurveTo(20, 6, 0, 10); g.closePath();
      g.fillStyle = deg(g, 20, -48, 44, 18, [t[2], t[1], t[0]]); g.fill(); g.save(); g.clip();
      for (const [x, y] of B) { g.strokeStyle = t[0]; g.globalAlpha = .28; g.lineWidth = 9; g.beginPath(); g.moveTo(C[0] + 2, C[1] + 3); g.quadraticCurveTo((C[0] + x) / 2 + 8, (C[1] + y) / 2 + 2, x + 3, y + 4); g.stroke(); }
      g.restore(); g.globalAlpha = 1;
      const os = (l, col) => { g.strokeStyle = col; for (const [x, y] of B) { g.lineWidth = l * .62; g.beginPath(); g.moveTo(C[0], C[1]); g.quadraticCurveTo((C[0] + x) / 2 + 6, (C[1] + y) / 2 - 2, x, y); g.stroke(); } g.lineWidth = l; g.beginPath(); g.moveTo(0, 3); g.quadraticCurveTo(10, -32, C[0], C[1]); g.stroke(); };
      os(5.4, t[0]); g.translate(-.7, -.9); os(3, t[1]); g.translate(.7, .9);
      g.fillStyle = deg(g, 30, -58, 38, -44, ["#fff6dc", "#d8b176"]); g.beginPath(); g.moveTo(30, -45); g.quadraticCurveTo(31, -54, 27, -57); g.quadraticCurveTo(38, -55, 38.5, -46); g.closePath(); g.fill();
    });
  }
  function cristal(g, x, y, a, L, l, t, clair = 1) {   // une lame de glace à facettes, base en x, y, pointe à la distance L
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.moveTo(0, -l * .55); g.lineTo(L * .62, -l); g.lineTo(L, 0); g.lineTo(L * .62, l); g.lineTo(0, l * .55); g.closePath(); g.fillStyle = deg(g, 0, 0, L, 0, [t[1], "#8fd2f5", "#e9fbff"]); g.fill();
    g.beginPath(); g.moveTo(0, -l * .55); g.lineTo(L * .62, -l); g.lineTo(L, 0); g.lineTo(L * .5, -l * .1); g.closePath(); g.fillStyle = `rgba(255,255,255,${.55 * clair})`; g.fill();
    g.beginPath(); g.moveTo(0, l * .55); g.lineTo(L * .62, l); g.lineTo(L, 0); g.lineTo(L * .5, l * .3); g.closePath(); g.fillStyle = "rgba(38,110,180,.32)"; g.fill(); g.restore();
  }
  function aileGlace(t) { return piece(84, 84, 6, 58, (g) => { cristal(g, 4, 6, .42, 34, 6, t); cristal(g, 4, 2, .02, 48, 7.5, t); cristal(g, 3, -2, -.36, 62, 8.5, t); cristal(g, 2, -4, -.76, 70, 8.5, t); g.fillStyle = deg(g, -4, -10, 8, 10, [t[2], t[1], t[0]]); g.beginPath(); g.ellipse(3, 0, 6, 11, 0, 0, T); g.fill(); }); }
  function corneOs(t) { return piece(34, 44, 12, 40, (g) => { g.beginPath(); g.moveTo(-8, 2); g.bezierCurveTo(-8, -16, 2, -26, 15, -35); g.bezierCurveTo(14, -20, 13, -8, 8, 2); g.closePath(); g.fillStyle = deg(g, -8, -6, 14, -12, ["#fff8e4", "#ecd2a0", "#b98a55"]); g.fill(); g.save(); g.clip(); g.strokeStyle = "rgba(150,100,58,.35)"; g.lineWidth = 1.8; for (const y of [-4, -11, -18]) { g.beginPath(); g.moveTo(-10, y); g.quadraticCurveTo(2, y + 5, 14, y - 3); g.stroke(); } g.restore(); g.fillStyle = deg(g, -10, 0, 10, 4, [t[2], t[1], t[0]]); g.beginPath(); g.ellipse(0, 2, 10.5, 4.6, 0, 0, T); g.fill(); }); }
  function corneGlace(t) { return piece(34, 44, 12, 40, (g) => { cristal(g, -4, 1, -1.95, 16, 4, t); cristal(g, 5, 1, -1.05, 18, 4.2, t); cristal(g, 0, 2, -1.38, 34, 6.4, t); g.fillStyle = deg(g, -10, 0, 10, 4, [t[2], t[1], t[0]]); g.beginPath(); g.ellipse(0, 2, 10.5, 4.6, 0, 0, T); g.fill(); }); }
  function queue(t, feu) {   // part de 0,0 vers la droite et remonte en crochet
    return piece(74, 62, 6, 40, (g) => {
      const N = 26, X = (k) => 52 * k + 4 * Math.sin(k * 3), Y = (k) => 14 * Math.sin(k * 2.6) - 24 * k * k, L = (k) => 9 * (1 - k) + 2.2;
      g.beginPath(); for (let q = 0; q <= 2 * N + 1; q++) { const s = q <= N ? 1 : -1, k = (q <= N ? q : 2 * N + 1 - q) / N, e = .01, dx = X(k + e) - X(k), dy = Y(k + e) - Y(k), d = Math.hypot(dx, dy); g.lineTo(X(k) - dy / d * L(k) * s, Y(k) + dx / d * L(k) * s); } g.closePath(); g.fillStyle = deg(g, 20, -14, 26, 26, [t[2], t[1], t[0]]); g.fill();
      for (let q = 1; q < 6; q++) { const k = q / 6.4, e = .01, a = Math.atan2(Y(k + e) - Y(k), X(k + e) - X(k)), l = L(k); g.save(); g.translate(X(k), Y(k)); g.rotate(a); g.translate(0, -l * .8); if (feu) { g.fillStyle = "#ecd2a0"; g.beginPath(); g.moveTo(-4, 1); g.quadraticCurveTo(-1, -6, 3, -7); g.quadraticCurveTo(2, -2, 4, 1); g.fill(); } else cristal(g, 0, 1, -1.35, 9, 2.2, t); g.restore(); }
      g.save(); g.translate(X(1), Y(1)); g.rotate(-.9);
      if (feu) { g.fillStyle = deg(g, 0, -8, 12, 8, [t[2], t[1], t[0]]); g.beginPath(); g.moveTo(-2, 0); g.quadraticCurveTo(-3, -9, -7, -11); g.quadraticCurveTo(10, -10, 17, 0); g.quadraticCurveTo(10, 10, -7, 11); g.quadraticCurveTo(-3, 9, -2, 0); g.fill(); }
      else { cristal(g, 0, 0, -.6, 13, 3.2, t); cristal(g, 0, 0, .6, 13, 3.2, t); cristal(g, -1, 0, 0, 19, 4.6, t); }
      g.restore();
    });
  }
  function pieces(feu, place) { const cle = (feu ? 0 : 4) + place; if (PIECES[cle]) return PIECES[cle]; const t = TEINTES[place]; return (PIECES[cle] = { aile: feu ? aileCuir(t) : aileGlace(t), corne: feu ? corneOs(t) : corneGlace(t), queue: queue(t, feu) }); }
  const GRAND = [.78, .92, 1.06];
  function derriere(ctx, b, id, niv, temps) {
    const feu = id === "feu", P = pieces(feu, b.place % 4), k = b.r / 48, s = b.souffle, crache = s ? 1 : 0, bat = Math.sin(temps * (crache ? 9 : 4.2)), z = GRAND[niv - 1] * k; ctx.save(); ctx.translate(b.x, b.y); ctx.imageSmoothingQuality = "high";
    ctx.save(); ctx.translate(22 * k, 36 * k); ctx.rotate(.35 + .16 * Math.sin(temps * 2.6)); ctx.scale(z, z); poser(ctx, P.queue); ctx.restore();
    for (const c of COTES) { ctx.save(); ctx.scale(c, 1); ctx.translate(37 * k, -12 * k); ctx.rotate(.1 - .16 * bat - .12 * crache); ctx.scale(z * (.93 + .07 * bat), z); poser(ctx, P.aile); ctx.restore(); }
    ctx.restore();
  }
  const COTES = [1, -1];
  function devant(ctx, b, id, niv) {   // les cornes, sur le haut du bord : la photo reste libre
    const P = pieces(id === "feu", b.place % 4), k = b.r / 48; ctx.save(); ctx.translate(b.x, b.y); ctx.imageSmoothingQuality = "high";
    for (const c of COTES) for (let q = 0; q < niv; q++) { const z = k * (q ? .62 - .1 * q : .84); ctx.save(); ctx.scale(c, 1); ctx.rotate(.5 + (q ? .12 + q * .36 : 0)); ctx.translate(0, -46.5 * k); ctx.scale(z, z); poser(ctx, P.corne); ctx.restore(); }
    ctx.restore();
  }
  // --- Le feu : des bouffées peintes d'avance, du blanc chaud au rouge
  let BOUFFEES = null, LANGUE = null, CRISTAUX = null;
  const FEU = [["#fffbe0", "#ffe45c"], ["#ffe45c", "#ffb52e"], ["#ffbe3a", "#ff7d1f"], ["#ff8d2a", "#f0451a"], ["#ee5524", "#b3261c"]], FROID = [["#ffffff", "#e6f8ff"], ["#f4fcff", "#bfe9ff"], ["#d8f3ff", "#93d3fb"], ["#b4e3ff", "#62b2ee"], ["#8ccbf6", "#3f86cf"]];
  const bouffees = (froid) => ((BOUFFEES ||= [])[froid ? 1 : 0] ||= (froid ? FROID : FEU).map(([a, d]) => { const c = document.createElement("canvas"); c.width = c.height = 96; const g = c.getContext("2d"), r = g.createRadialGradient(42, 40, 4, 48, 48, 47); r.addColorStop(0, a); r.addColorStop(.55, d); r.addColorStop(.8, d + "99"); r.addColorStop(1, d + "00"); g.fillStyle = r; g.fillRect(0, 0, 96, 96); return c; }));
  const hasard = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  // Le souffle est une salve : le feu part d'un coup, puis il quitte la gueule et file jusqu'au bout.
  // La zone qui va brûler, avant le souffle : un cône en pointillés qui filent vers le bout, et qui se remplit pendant qu'il inspire (la même zone que dans simulation.js)
  const TIRETS = [11, 9], PLEIN = [];
  function zone(ctx, b, s, f, temps, fort) {
    const S = BVB.sim, id = b.pouvoir, froid = id === "glace", O = S.REGLES[id].ouvre, r0 = b.r + 7, r1 = b.r + (s.vue ?? S.V(b, id, "portee") * S.T(b)), base = ctx.globalAlpha, plein = r0 + (r1 - r0) * f;
    ctx.save(); dansArene(ctx); ctx.translate(b.x, b.y); ctx.rotate(s.a); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.fillStyle = froid ? "#7fd0ff" : "#ff7a24"; ctx.globalAlpha = base * .1 * fort; ctx.beginPath(); ctx.arc(0, 0, r1, -O, O); ctx.arc(0, 0, r0, O, -O, true); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = base * .2 * fort; ctx.beginPath(); ctx.arc(0, 0, plein, -O, O); ctx.arc(0, 0, r0, O, -O, true); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = base * (.55 + .45 * f) * fort; ctx.strokeStyle = froid ? "#c4ecff" : "#ffb25a"; ctx.lineWidth = 3; ctx.setLineDash(TIRETS); ctx.lineDashOffset = -temps * 70;
    for (let c = -1; c < 2; c += 2) { ctx.beginPath(); ctx.moveTo(Math.cos(O) * r0, Math.sin(O) * r0 * c); ctx.lineTo(Math.cos(O) * r1, Math.sin(O) * r1 * c); ctx.arc(0, 0, r1, O * c, 0, c > 0); ctx.stroke(); }
    ctx.setLineDash(PLEIN); ctx.restore();
  }
  function souffle(ctx, b, temps) {
    const s = b.souffle; if (!s) return; const froid = b.pouvoir === "glace", F = bouffees(froid), C = froid ? cristaux() : null, k = b.r / 48, base = ctx.globalAlpha, dx = Math.cos(s.a), dy = Math.sin(s.a);
    if (b.t < s.debut) {   // il inspire : une braise grossit au bord de la bille
      const f = 1 - (s.debut - b.t) / Math.max(1, s.debut - s.n); zone(ctx, b, s, f, temps, Math.min(1, f * 6)); const r = (6 + 14 * f) * k * (1 + .08 * Math.sin(temps * 40)); ctx.globalAlpha = base * f; ctx.drawImage(F[2], b.x + dx * (b.r + 4) - r * 1.5, b.y + dy * (b.r + 4) - r * 1.5, r * 3, r * 3); ctx.drawImage(F[0], b.x + dx * (b.r + 4) - r * .8, b.y + dy * (b.r + 4) - r * .8, r * 1.6, r * 1.6); ctx.globalAlpha = base; return;
    }
    zone(ctx, b, s, 1, temps, Math.max(0, 1 - (b.t - s.debut) / 60)); ctx.save(); dansArene(ctx); const N = 96, L = s.long - b.r - 8, vite = temps * 11 * N / 8, queue = Math.max(0, 1 - (s.fin - b.t) * BVB.sim.PAS / .22), fin = Math.min(1, (s.fin - b.t) / 14), O = BVB.sim.REGLES[b.pouvoir].ouvre;
    for (let q = N - 1; q >= 0; q--) {   // les plus loin d'abord : le cœur clair reste devant
      const p = (q + vite % 1) / N, i = (q - Math.floor(vite)) % 997; if (p < queue * .9) break; const h = hasard(i), e = (h * 2 - 1) * O * (.3 + .62 * p), d = b.r - 6 + L * p, r = (10 + (22 + L * .06) * p) * (.75 + .5 * hasard(i + 400)) * k, a = s.a + e + .05 * Math.sin(temps * 14 + p * 7);
      const f = F[Math.min(4, Math.floor(p * 4.2 + h * 1.3))]; ctx.globalAlpha = base * fin * (p > .72 ? (1 - p) / .28 : 1) * .92; ctx.drawImage(f, b.x + Math.cos(a) * d - r, b.y + Math.sin(a) * d - r, 2 * r, 2 * r);
      if (froid && i % 4 === 0) { const z = (.55 + .8 * p) * k * (.8 + .5 * h); ctx.save(); ctx.translate(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d); ctx.rotate(a + Math.PI / 2 + (h - .5) * .7); ctx.scale(z, z); poser(ctx, C[Math.floor(h * 2.99)]); ctx.restore(); }   // des éclats de glace, la pointe en avant
    }
    ctx.restore();
  }
  const langue = () => (LANGUE ||= piece(30, 46, 15, 43, (g) => { const f = (l, h, cols) => { g.beginPath(); g.moveTo(-l, 0); g.bezierCurveTo(-l * 1.3, -h * .42, -l * .1, -h * .55, l * .15, -h); g.bezierCurveTo(l * .5, -h * .6, l * 1.5, -h * .4, l, 0); g.quadraticCurveTo(0, h * .1, -l, 0); g.fillStyle = deg(g, 0, 0, 0, -h, cols); g.fill(); }; f(10, 41, ["#ff8a24", "#f2501c", "#c42a1c"]); f(6.6, 29, ["#ffd24a", "#ffa02c", "#ff7a20"]); f(3.6, 17, ["#fffbe6", "#fff0a0", "#ffd24a"]); }));
  const ANGLES = [Math.PI / 2, -Math.PI / 2, Math.PI, 0];   // le mur devient le bas du dessin
  const dansArene = (ctx) => { ctx.beginPath(); ctx.rect(0, 0, BVB.sim.TAILLE, BVB.sim.TAILLE); ctx.clip(); };   // rien ne dépasse dans les coins ni derrière les murs
  function repere(ctx, f) { ctx.translate(f.x, f.y); ctx.rotate(ANGLES[f.cote]); }
  function mursFeu(ctx, liste, couls, n, temps) {
    const P = langue(), S = BVB.sim, F = bouffees(false);
    for (const f of liste) { if (!(f.reste > 0)) continue; const m = Math.min(1, f.reste / S.S(.4)), L = f.longueur, nb = Math.max(2, Math.round(L / 5)); ctx.save(); dansArene(ctx); repere(ctx, f); ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = .5 * m; ctx.drawImage(F[3], -L * 1.1, -34, L * 2.2, 62); ctx.globalAlpha = m; ctx.fillStyle = couls[f.place].fond; ctx.fillRect(-L, -4, 2 * L, 5);
      for (let r = 0; r < 2; r++) for (let q = 0; q <= nb; q++) { const u = (q + (r ? .5 : 0)) / nb * 2 - 1; if (Math.abs(u) > 1) continue; const h = hasard(q + 31 * r + f.n % 89), z = (.55 + .4 * h) * (r ? .72 : 1) * (1 - .55 * u * u * u * u) * m * (1 + .2 * Math.sin(temps * (9 + 5 * h) + q * 2.1)); ctx.save(); ctx.translate(u * L, 1); ctx.transform(1, 0, .16 * Math.sin(temps * 6 + q * 1.3), 1, 0, 0); ctx.scale(z * (q % 2 ? 1 : -1), z); poser(ctx, P); ctx.restore(); }
      ctx.restore(); }
  }
  const cristaux = () => (CRISTAUX ||= [0, 1, 2].map((v) => piece(34, 44, 17, 40, (g) => { const t = ["#3f8fd0", "#62b4e8", "#c8efff"]; cristal(g, -5, 2, -1.95 + v * .12, 18 + 3 * v, 4.4, t); cristal(g, 6, 2, -1.2 - v * .1, 22 - 3 * v, 4.6, t); cristal(g, 0, 2, -1.62 + (v - 1) * .14, 36 - 3 * v, 6.6, t); })));
  function mursGlace(ctx, liste, couls, n, temps) {
    const C = cristaux(), S = BVB.sim;
    for (const f of liste) { if (!(f.reste > 0)) continue; const m = Math.min(1, (f.duree - f.reste) / S.S(.25), f.reste / S.S(.3)), L = f.longueur, H = f.haut > 0 ? f.haut * 1.16 / 36 : .4, nb = Math.max(2, Math.round(L / (f.haut > 0 ? 9.5 : 6))); ctx.save(); dansArene(ctx); repere(ctx, f); ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = .5 * m; ctx.drawImage(BVB.halo("#8fdcff"), -L * 1.15, -36, L * 2.3, 70); ctx.globalAlpha = m; ctx.fillStyle = couls[f.place].fond; ctx.fillRect(-L, -4, 2 * L, 5); ctx.fillStyle = "rgba(214,244,255,.92)"; ctx.beginPath(); ctx.moveTo(-L, 1); for (let q = 0; q <= 12; q++) { const u = q / 6 - 1; ctx.lineTo(u * L, -(4 + 4 * hasard(q + f.n % 53)) * (1 - u ** 6) * m); } ctx.lineTo(L, 1); ctx.fill();
      for (let q = 0; q <= nb; q++) { const u = q / nb * 2 - 1, h = hasard(q * 3 + f.n % 71), z = H * (.72 + .36 * h) * (1 - .4 * u ** 4) * m; ctx.save(); ctx.translate(u * L * .97, 1); ctx.scale((q % 2 ? z : -z) * (f.haut > 0 ? 1.4 : 1.15), z); poser(ctx, C[Math.floor(h * 2.99)]); ctx.restore(); }
      ctx.restore(); }
  }
  BVB.dragon = { derriere, devant, souffle, mursFeu, mursGlace };
})();
