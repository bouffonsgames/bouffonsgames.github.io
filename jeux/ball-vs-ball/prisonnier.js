// Ball vs Ball : le Prisonnier. Deux chaînes souples, attachées à la bille, tournent autour d'elle comme des fouets ; au bout, une menotte ouverte à la couleur du joueur.
// Affichage seulement : la place de chaque maillon vient de la simulation (SIM.chaine, REGLES.prisonnier), donc on voit exactement ce qui touche.
// Les maillons, la menotte et l'attache sont peints une seule fois par couleur. Tout est dessiné sous les billes : photo et PV restent visibles.
// BVB.prisonnier.dessiner(ctx, b, couleur, temps)
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, U = 6, PIECES = {};   // U : pixels par unité
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mel = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  function piece(l, h, peindre) { const c = document.createElement("canvas"); c.width = l * U; c.height = h * U; const g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.scale(U, U); peindre(g); return { c, l, h }; }
  const lin = (g, y0, y1, ...s) => { const d = g.createLinearGradient(0, y0, 0, y1); for (const [p, c] of s) d.addColorStop(p, c); return d; };
  const acier = (g, h) => lin(g, -h, h, [0, "#f7faff"], [0.4, "#c3cde2"], [1, "#7886a8"]);
  function file(col) {   // le filé derrière la menotte : un croissant lisse, rayon 100 dans une image de 256
    const c = document.createElement("canvas"); c.width = c.height = 640; const g = c.getContext("2d"), ARC = 1.15, N = 48; if (!g.createConicGradient) return null; g.translate(320, 320); g.scale(2.5, 2.5);
    const d = g.createConicGradient(-ARC, 0, 0), z = ARC / T; d.addColorStop(0, col + "00"); d.addColorStop(z * .6, col + "2e"); d.addColorStop(z, col + "80"); d.addColorStop(z + .002, col + "00"); d.addColorStop(1, col + "00"); g.fillStyle = d;
    g.beginPath(); for (let i = 0; i <= 2 * N + 1; i++) { const k = (i <= N ? i : 2 * N + 1 - i) / N, a = -ARC + ARC * k, r = 100 + (i <= N ? 1 : -1) * 9.5 * k; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); return c;
  }
  function preparer(col) {
    if (PIECES[col]) return PIECES[col];
    return (PIECES[col] = {
      file: file(col),
      // maillon vu de face : un anneau allongé, épais et lisse
      face: piece(24, 18, (g) => { g.fillStyle = acier(g, 7.2); g.beginPath(); g.roundRect(-10.2, -6.8, 20.4, 13.6, 6.8); g.roundRect(-5.8, -2.6, 11.6, 5.2, 2.6); g.fill("evenodd"); g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.roundRect(-5.5, -5.6, 9, 1.7, .85); g.fill(); }),
      // maillon vu de côté : une barre ronde, un peu plus sombre
      cote: piece(24, 12, (g) => { g.fillStyle = lin(g, -3.2, 3.2, [0, "#d9e1f1"], [0.45, "#a3b0cb"], [1, "#65738f"]); g.beginPath(); g.roundRect(-10, -3.1, 20, 6.2, 3.1); g.fill(); }),
      // attache : un gros rond d'acier à moitié caché sous la bille
      attache: piece(26, 26, (g) => { g.fillStyle = acier(g, 11); g.beginPath(); g.arc(0, 0, 11, 0, T); g.fill(); }),
      // menotte ouverte, l'ouverture vers l'extérieur
      menotte: piece(46, 46, (g) => {
        g.lineCap = "butt"; g.lineWidth = 8.4; g.strokeStyle = lin(g, -18, 18, [0, mel(col, "#ffffff", .42)], [0.45, col], [1, mel(col, "#1a0a20", .36)]); g.beginPath(); g.arc(0, 0, 13.2, .62, T - .62); g.stroke();
        g.lineCap = "round"; g.lineWidth = 1.8; g.strokeStyle = "rgba(255,255,255,.42)"; g.beginPath(); g.arc(0, 0, 14.8, Math.PI * 1.08, Math.PI * 1.62); g.stroke();
        for (const s of [-1, 1]) { g.save(); g.translate(Math.cos(.55) * 13.2, s * Math.sin(.55) * 13.2); g.fillStyle = acier(g, 5.6); g.beginPath(); g.arc(0, 0, 5.4, 0, T); g.fill(); g.restore(); }
        g.save(); g.translate(-13.2, 0); g.fillStyle = acier(g, 6.4); g.beginPath(); g.roundRect(-5.2, -6.2, 10.4, 12.4, 3.2); g.fill(); g.restore();
      }),
    });
  }
  const poser = (ctx, p, x, y, a, z) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(z, z); ctx.drawImage(p.c, -p.l / 2, -p.h / 2, p.l, p.h); ctx.restore(); };
  function dessiner(ctx, b, col, temps) {
    const S = BVB.sim, R = S.REGLES.prisonnier, P = preparer(col), z = b.r / S.RAYON, n = R.maillons, nb = R.nombre[S.nv(b, "prisonnier") - 1], base = ctx.globalAlpha;
    ctx.save(); ctx.imageSmoothingQuality = "high";
    for (let i = 0; i < nb; i++) {
      const c = S.chaine(b, i), g = c.echelle, e = 2 * n;   // c.p : x, y de chaque articulation ; c.a : direction de chaque maillon
      const mx = c.p[e] + Math.cos(c.a[n - 1]) * 14 * g, my = c.p[e + 1] + Math.sin(c.a[n - 1]) * 14 * g;
      // ombre douce au sol : la chaîne flotte un peu
      ctx.globalAlpha = base * 0.26; ctx.strokeStyle = "#050818"; ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = 10 * g; ctx.beginPath(); ctx.moveTo(c.p[0] + 4 * z, c.p[1] + 8 * z); for (let j = 1; j <= n; j++) ctx.lineTo(c.p[2 * j] + 4 * z, c.p[2 * j + 1] + 8 * z); ctx.stroke();
      ctx.lineWidth = 8 * g; ctx.beginPath(); ctx.arc(mx + 4 * z, my + 8 * z, 13 * g, 0, T); ctx.stroke();
      // filé de vitesse derrière la menotte
      if (P.file) { const d = Math.hypot(mx - b.x, my - b.y) / 100 * 128; ctx.globalAlpha = base; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(my - b.y, mx - b.x)); ctx.drawImage(P.file, -d, -d, 2 * d, 2 * d); ctx.restore(); }
      ctx.globalAlpha = base;
      poser(ctx, P.attache, c.p[0], c.p[1], c.a[0], g);
      for (const pair of [1, 0]) for (let j = pair; j < n; j += 2) poser(ctx, pair ? P.cote : P.face, (c.p[2 * j] + c.p[2 * j + 2]) / 2, (c.p[2 * j + 1] + c.p[2 * j + 3]) / 2, c.a[j], g * 1.13);   // les maillons de côté d'abord : ils passent dans les autres
      poser(ctx, P.menotte, mx, my, c.a[n - 1], g);
    }
    ctx.restore();
  }
  BVB.prisonnier = { dessiner };
})();
