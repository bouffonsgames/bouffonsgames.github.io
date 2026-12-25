// Ball vs Ball : le Ballon. Un gros nœud de baudruche à l'arrière de la bille, et sa ficelle, une petite corde simulée qui traîne et se balance. Affichage seulement.
// Nœud découpé dans l'image de Gemini par outils/bvb_ballon_pieces.py (contours enlevés, tout en mat), une image par couleur de joueur.
// BVB.ballon.dessiner(ctx, b, etat, temps, souffle)   derrière la bille ; etat = BVB.ballon.etat() ; souffle : il se vide, le nœud tremble
(() => {
  const BVB = (window.BVB = window.BVB || {}), N = 11, SEG = 5.6, TOUR = Math.PI * 2, DOSSIER = "sprites/ballon/", VERSION = 1, NOEUDS = []; let reste = 4, lance = false;
  const AX = 12.6, AY = 55.6;   // départ de la ficelle, repère : centre de la bille, rayon 48, nœud vers le bas
  function pret() {
    if (!lance) { lance = true; for (let p = 0; p < 4; p++) { const i = NOEUDS[p] = new Image(); i.onload = () => { reste--; }; i.src = `${DOSSIER}noeud${p}.webp?v=${VERSION}`; } }
    return !reste;
  }
  const etat = () => ({ x: new Float32Array(N), y: new Float32Array(N), px: new Float32Array(N), py: new Float32Array(N), t: -1, a: 0 });
  function trait(ctx, E, w, coul, d) {
    ctx.strokeStyle = coul; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(E.x[0] - d, E.y[0] - d);
    for (let i = 1; i < N - 1; i++) ctx.quadraticCurveTo(E.x[i] - d, E.y[i] - d, (E.x[i] + E.x[i + 1]) / 2 - d, (E.y[i] + E.y[i + 1]) / 2 - d);
    ctx.lineTo(E.x[N - 1] - d, E.y[N - 1] - d); ctx.stroke();
  }
  function dessiner(ctx, b, E, temps, souffle) {
    if (!pret()) return;
    const k = b.r / 48, v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, cible = Math.atan2(-b.vy, -b.vx), neuf = E.t < 0 || temps < E.t, dt = neuf ? 0 : Math.min(0.05, temps - E.t);
    if (neuf) E.a = cible; let e = cible - E.a; e -= Math.round(e / TOUR) * TOUR; E.a += e * Math.min(1, dt * 12); E.t = temps;
    const a = E.a + Math.sin(temps * (souffle ? 38 : 3.2)) * (souffle ? 0.09 : 0.05), c = Math.cos(a - Math.PI / 2), s = Math.sin(a - Math.PI / 2), ax = b.x + (AX * c - AY * s) * k, ay = b.y + (AX * s + AY * c) * k;
    const dx = Math.cos(a), dy = Math.sin(a);
    if (neuf) for (let i = 0; i < N; i++) { E.x[i] = E.px[i] = ax + dx * SEG * i; E.y[i] = E.py[i] = ay + dy * SEG * i; }
    const pas = Math.max(1, Math.round(dt * 240)), h = dt / pas;
    for (let q = 0; q < pas && dt > 0; q++) {   // corde : inertie, frottement, une légère envie de traîner derrière, et des longueurs fixes
      for (let i = 1; i < N; i++) { const vx = (E.x[i] - E.px[i]) * 0.965, vy = (E.y[i] - E.py[i]) * 0.965, o = Math.sin(temps * 6 - i * 0.75) * 260; E.px[i] = E.x[i]; E.py[i] = E.y[i]; E.x[i] += vx + (dx * 380 - dy * o) * h * h; E.y[i] += vy + (dy * 380 + dx * o) * h * h; }
      E.x[0] = ax; E.y[0] = ay;
      for (let t = 0; t < 5; t++) for (let i = 1; i < N; i++) {
        const X = E.x[i] - E.x[i - 1], Y = E.y[i] - E.y[i - 1], d = Math.sqrt(X * X + Y * Y) || 1, m = (d - SEG) / d; if (i === 1) { E.x[i] -= X * m; E.y[i] -= Y * m; } else { E.x[i - 1] += X * m * 0.5; E.y[i - 1] += Y * m * 0.5; E.x[i] -= X * m * 0.5; E.y[i] -= Y * m * 0.5; }
      }
    }
    ctx.save(); ctx.lineCap = ctx.lineJoin = "round"; ctx.imageSmoothingQuality = "high";
    trait(ctx, E, 4.6, "#c9ab78", 0); trait(ctx, E, 3.5, "#dcc398", 0.28); trait(ctx, E, 1.9, "#eddcb8", 0.65);   // cordon rond : trois tons, sans contour
    ctx.translate(b.x, b.y); ctx.rotate(a - Math.PI / 2); const z = souffle ? 1 + 0.05 * Math.sin(temps * 55) : 1; ctx.scale(k * z, k); ctx.drawImage(NOEUDS[b.place % 4], -34, 18, 76, 74); ctx.restore();
  }
  BVB.ballon = { pret, etat, dessiner };
})();
