// Ball vs Ball : le Prisonnier. Deux chaînes souples, attachées à la bille, tournent autour d'elle comme des fouets. L'anneau qui les attache à la bille est à la couleur du joueur.
// Affichage seulement : la place de chaque maillon vient de la simulation (SIM.chaine, REGLES.prisonnier), donc on voit exactement ce qui touche.
// Les maillons et l'attache sont peints une seule fois par couleur. Tout est dessiné sous les billes : photo et PV restent visibles.
// BVB.prisonnier.dessiner(ctx, b, couleur, temps)
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, U = 6, PIECES = {};   // U : pixels par unité
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mel = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  function piece(l, h, peindre) { const c = document.createElement("canvas"); c.width = l * U; c.height = h * U; const g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.scale(U, U); peindre(g); return { c, l, h }; }
  const lin = (g, y0, y1, ...s) => { const d = g.createLinearGradient(0, y0, 0, y1); for (const [p, c] of s) d.addColorStop(p, c); return d; };
  const acier = (g, h) => lin(g, -h, h, [0, "#f7faff"], [0.4, "#c3cde2"], [1, "#7886a8"]);
  function file(col) {   // le filé derrière le bout : un croissant lisse, rayon 100 dans une image de 256
    const c = document.createElement("canvas"); c.width = c.height = 640; const g = c.getContext("2d"), ARC = 1.15, N = 48; if (!g.createConicGradient) return null; g.translate(320, 320); g.scale(2.5, 2.5);
    const d = g.createConicGradient(-ARC, 0, 0), z = ARC / T; d.addColorStop(0, col + "00"); d.addColorStop(z * .55, col + "2a"); d.addColorStop(z * .93, col + "70"); d.addColorStop(z, col + "20"); d.addColorStop(z + .002, col + "00"); d.addColorStop(1, col + "00"); g.fillStyle = d;
    g.beginPath(); for (let i = 0; i <= 2 * N + 1; i++) { const k = (i <= N ? i : 2 * N + 1 - i) / N, a = -ARC + ARC * k, r = 100 + (i <= N ? 1 : -1) * 5 * k * (1 - k ** 7); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); return c;
  }
  function preparer(col) {
    if (PIECES[col]) return PIECES[col];
    return (PIECES[col] = {
      file: file(col),
      // maillon vu de face : un anneau allongé, épais et lisse
      face: piece(24, 18, (g) => { g.fillStyle = acier(g, 7.2); g.beginPath(); g.roundRect(-10.2, -6.8, 20.4, 13.6, 6.8); g.roundRect(-5.8, -2.6, 11.6, 5.2, 2.6); g.fill("evenodd"); g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.roundRect(-5.5, -5.6, 9, 1.7, .85); g.fill(); }),
      // maillon vu de côté : une barre ronde, un peu plus sombre
      cote: piece(24, 12, (g) => { g.fillStyle = lin(g, -3.2, 3.2, [0, "#d9e1f1"], [0.45, "#a3b0cb"], [1, "#65738f"]); g.beginPath(); g.roundRect(-10, -3.1, 20, 6.2, 3.1); g.fill(); }),
      // attache : un anneau épais à la couleur du joueur, posé sur un socle d'acier à moitié caché sous la bille
      attache: piece(40, 34, (g) => {
        g.fillStyle = acier(g, 11); g.beginPath(); g.arc(-9, 0, 11, 0, T); g.fill();
        g.lineWidth = 6.4; g.strokeStyle = lin(g, -13, 13, [0, mel(col, "#ffffff", .46)], [0.45, col], [1, mel(col, "#1a0a20", .34)]); g.beginPath(); g.arc(4, 0, 8.6, 0, T); g.stroke();
        g.lineCap = "round"; g.lineWidth = 1.4; g.strokeStyle = "rgba(255,255,255,.45)"; g.beginPath(); g.arc(4, 0, 9.8, Math.PI * 1.12, Math.PI * 1.66); g.stroke();
      }),
    });
  }
  const poser = (ctx, p, x, y, a, z) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(z, z); ctx.drawImage(p.c, -p.l / 2, -p.h / 2, p.l, p.h); ctx.restore(); };
  function dessiner(ctx, b, col, temps) {
    const S = BVB.sim, R = S.REGLES.prisonnier, P = preparer(col), z = b.r / S.RAYON, n = R.maillons, nb = R.nombre[S.nv(b, "prisonnier") - 1], base = ctx.globalAlpha;
    ctx.save(); ctx.imageSmoothingQuality = "high";
    for (let i = 0; i < nb; i++) {
      const c = S.chaine(b, i), g = c.echelle, m = g * R.long / 13.5 * 1.16, mx = c.p[2 * n], my = c.p[2 * n + 1];   // c.p : x, y de chaque articulation ; c.a : direction de chaque maillon
      // ombre douce au sol : la chaîne flotte un peu
      ctx.globalAlpha = base * 0.26; ctx.strokeStyle = "#050818"; ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = 8 * g; ctx.beginPath(); ctx.moveTo(c.p[0] + 4 * z, c.p[1] + 8 * z); for (let j = 1; j <= n; j++) ctx.lineTo(c.p[2 * j] + 4 * z, c.p[2 * j + 1] + 8 * z); ctx.stroke();
      // filé de vitesse derrière le bout
      if (P.file) { const d = Math.hypot(mx - b.x, my - b.y) / 100 * 128; ctx.globalAlpha = base; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(my - b.y, mx - b.x)); ctx.drawImage(P.file, -d, -d, 2 * d, 2 * d); ctx.restore(); }
      ctx.globalAlpha = base;
      for (const pair of [0, 1]) for (let j = pair; j < n; j += 2) poser(ctx, pair ? P.face : P.cote, (c.p[2 * j] + c.p[2 * j + 2]) / 2, (c.p[2 * j + 1] + c.p[2 * j + 3]) / 2, c.a[j], m);   // les maillons de côté d'abord : ils passent dans les autres
      poser(ctx, P.attache, c.p[0] + Math.cos(c.a[0]) * 5 * g, c.p[1] + Math.sin(c.a[0]) * 5 * g, c.a[0], g);
    }
    ctx.restore();
  }
  BVB.prisonnier = { dessiner };
})();
