// Ball vs Ball : le Ballon. Un nœud de baudruche par niveau (fin, dodu, énorme) à l'arrière de la bille, et sa ficelle, une petite corde simulée. Affichage seulement.
// Le nœud n'a pas de couleur à lui : il est peint à chaque image avec la peinture de la bille (BVB.marbre.prolonger), sous la même lumière, et se fond sur son bord.
// Les calques (forme, ombres, lumières, corde) viennent de la planche de Gemini : outils/bvb_ballon_pieces.py.
// BVB.ballon.ficelle(ctx, b, etat, temps, niv, souffle)   sous la bille ; etat = BVB.ballon.etat() ; souffle : il se vide, le nœud tremble
// BVB.ballon.noeud(ctx, etat, niv, place, couleur, flash, rouge)   sur la bille, dans son repère (centre, rayon 48), avant les PV
(() => {
  const BVB = (window.BVB = window.BVB || {}), N = 11, SEG = 5.6, TOUR = Math.PI * 2, K = 3.5, X = -52, LU = 104, HU = 106, L = LU * K, H = HU * K, LI = LU * 5, HI = HU * 5, VERSION = 1, IMAGES = []; let reste = 3, lance = false;
  const CORDE = [0, 0.74, 1, 1.25], LONG = [0, 0.93, 1.1, 0.95], AX = [0, 5, 13, 21], AY = [0, 68, 62, 62];   // par niveau : épaisseur et longueur de la ficelle, et son point d'attache
  const PLIS = [], PEINTURES = [], FONDU = [];
  function pret() {
    if (!lance) { lance = true; for (let n = 1; n < 4; n++) { const i = IMAGES[n] = new Image(); i.onload = () => { reste--; }; i.src = `sprites/ballon/noeud${n}.webp?v=${VERSION}`; } }
    return !reste;
  }
  const toile = () => { const c = document.createElement("canvas"); c.width = L; c.height = H; return c; };
  function plis(niv, place, coul) {   // ombres et lumières des plis dans la teinte du joueur : préparées une seule fois
    const cle = niv * 4 + place, vu = PLIS[cle]; if (vu) return vu; const c = PLIS[cle] = toile(), g = c.getContext("2d"), k = BVB.marbre.tons(coul).k;
    for (const [rang, teinte] of [[2, k(1.22)], [1, k(0.36)]]) { const d = toile(), e = d.getContext("2d"); e.drawImage(IMAGES[niv], 0, rang * HI, LI, HI, 0, 0, L, H); e.globalCompositeOperation = "source-in"; e.fillStyle = teinte; e.fillRect(0, 0, L, H); g.drawImage(d, 0, 0); }
    return c;
  }
  const etat = () => ({ x: new Float32Array(N), y: new Float32Array(N), px: new Float32Array(N), py: new Float32Array(N), t: -1, a: 0, vue: 0, z: 1, toile: null, g: null, peint: 9, cle: -1 });
  function trait(ctx, E, w, coul, d) {
    ctx.strokeStyle = coul; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(E.x[0] - d, E.y[0] - d);
    for (let i = 1; i < N - 1; i++) ctx.quadraticCurveTo(E.x[i] - d, E.y[i] - d, (E.x[i] + E.x[i + 1]) / 2 - d, (E.y[i] + E.y[i + 1]) / 2 - d);
    ctx.lineTo(E.x[N - 1] - d, E.y[N - 1] - d); ctx.stroke();
  }
  function ficelle(ctx, b, E, temps, niv, souffle) {
    if (!pret()) return;
    const k = b.r / 48, zc = CORDE[niv] || 1, seg = SEG * (LONG[niv] || 1), X0 = AX[niv] || 0, Y0 = AY[niv] || 60, v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, cible = Math.atan2(-b.vy, -b.vx), neuf = E.t < 0 || temps < E.t, dt = neuf ? 0 : Math.min(0.05, temps - E.t);
    if (neuf) E.a = cible; let e = cible - E.a; e -= Math.round(e / TOUR) * TOUR; E.a += e * Math.min(1, dt * 12); E.t = temps;
    const a = E.a + Math.sin(temps * (souffle ? 38 : 3.2)) * (souffle ? 0.09 : 0.05), c = Math.cos(a - Math.PI / 2), s = Math.sin(a - Math.PI / 2), ax = b.x + (X0 * c - Y0 * s) * k, ay = b.y + (X0 * s + Y0 * c) * k;
    const dx = Math.cos(a), dy = Math.sin(a);
    if (neuf) for (let i = 0; i < N; i++) { E.x[i] = E.px[i] = ax + dx * seg * i; E.y[i] = E.py[i] = ay + dy * seg * i; }
    const pas = Math.max(1, Math.round(dt * 240)), h = dt / pas;
    for (let q = 0; q < pas && dt > 0; q++) {   // corde : inertie, frottement, une légère envie de traîner derrière, et des longueurs fixes
      for (let i = 1; i < N; i++) { const vx = (E.x[i] - E.px[i]) * 0.965, vy = (E.y[i] - E.py[i]) * 0.965, o = Math.sin(temps * 6 - i * 0.75) * 260; E.px[i] = E.x[i]; E.py[i] = E.y[i]; E.x[i] += vx + (dx * 380 - dy * o) * h * h; E.y[i] += vy + (dy * 380 + dx * o) * h * h; }
      E.x[0] = ax; E.y[0] = ay;
      for (let t = 0; t < 5; t++) for (let i = 1; i < N; i++) {
        const X = E.x[i] - E.x[i - 1], Y = E.y[i] - E.y[i - 1], d = Math.sqrt(X * X + Y * Y) || 1, m = (d - seg) / d; if (i === 1) { E.x[i] -= X * m; E.y[i] -= Y * m; } else { E.x[i - 1] += X * m * 0.5; E.y[i - 1] += Y * m * 0.5; E.x[i] -= X * m * 0.5; E.y[i] -= Y * m * 0.5; }
      }
    }
    ctx.save(); ctx.lineCap = ctx.lineJoin = "round"; ctx.imageSmoothingQuality = "high";
    trait(ctx, E, 4.6 * zc, "#c9ab78", 0); trait(ctx, E, 3.5 * zc, "#dcc398", 0.28 * zc); trait(ctx, E, 1.9 * zc, "#eddcb8", 0.65 * zc);   // cordon rond : trois tons, sans contour
    ctx.restore(); E.vue = a - Math.PI / 2; E.z = souffle ? 1 + 0.05 * Math.sin(temps * 55) : 1;
  }
  function noeud(ctx, E, niv, place, coul, flash, rouge) {
    if (!pret() || E.t < 0) return; place %= 4; if (!E.toile) { E.toile = toile(); E.g = E.toile.getContext("2d"); }
    const cle = ((Math.round(Math.min(1, flash) * 12) * 13 + Math.round(Math.min(1, rouge) * 12)) * 4 + niv) * 4 + place, d = E.vue - E.peint;
    if (cle !== E.cle || Math.abs(d - Math.round(d / TOUR) * TOUR) > 0.04) { E.cle = cle; E.peint = E.vue; peindre(E, niv, place, coul, flash, rouge); }   // repeint seulement s'il a tourné, ou changé d'éclat
    ctx.save(); ctx.rotate(E.vue); ctx.imageSmoothingQuality = "high"; ctx.drawImage(E.toile, X * E.z, 0, LU * E.z, HU); ctx.restore();
  }
  function peindre(E, niv, place, coul, flash, rouge) {
    const g = E.g, im = IMAGES[niv]; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "copy"; g.drawImage(im, 0, 0, LI, HI, 0, 0, L, H);
    g.globalCompositeOperation = "source-atop"; g.setTransform(K, 0, 0, K, -X * K, 0); g.rotate(-E.vue);   // la lumière ne tourne pas avec le nœud : même dégradé que la bille
    g.fillStyle = PEINTURES[place] ||= BVB.marbre.prolonger(g, coul); g.fillRect(-130, -130, 260, 260);
    if (!FONDU[place]) { const t = BVB.marbre.tons(coul), q = FONDU[place] = g.createRadialGradient(0, 0, 50, 0, 0, 80); q.addColorStop(0, t.k(0.92, 0)); q.addColorStop(0.5, t.k(0.92, 0.3)); q.addColorStop(1, t.k(0.92, 0.6)); }
    g.fillStyle = FONDU[place]; g.fillRect(-130, -130, 260, 260);   // loin de la bille, le nœud reprend un peu de lumière
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(plis(niv, place, coul), 0, 0);
    g.globalCompositeOperation = "source-over"; g.drawImage(im, 0, 3 * HI, LI, HI, 0, 0, L, H);
    if (flash > 0 || rouge > 0) {   // il s'éclaire avec la bille quand elle est touchée
      g.globalCompositeOperation = "source-atop"; g.setTransform(K, 0, 0, K, -X * K, 0); g.beginPath(); g.rect(X, 0, LU, HU); g.arc(0, 0, 47.7, 0, TOUR, true); g.fillStyle = flash > 0 ? "#ffffff" : "#ff2828"; g.globalAlpha = 0.45 * Math.min(1, flash > 0 ? flash : rouge); g.fill("evenodd"); g.globalAlpha = 1;
    }
  }
  BVB.ballon = { pret, etat, ficelle, noeud };
})();
