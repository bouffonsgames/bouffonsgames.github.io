// Ball vs Ball : l'Épée volante. Une épée (deux au niveau 3) lévite autour de la bille, pointe vers l'extérieur, et tourne à vitesse régulière. Affichage seulement ; règles dans simulation.js (REGLES.epee).
// L'épée, son ombre et sa traînée sont peintes une seule fois par couleur et par niveau, puis seulement tournées. Tout est dessiné sous les billes : jamais devant une photo ni des PV.
// BVB.epee.dessiner(ctx, b, niveau, couleur, temps, taille)   taille : agrandissement (Démesure)
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, U = 5, M = 22, ARC = 1.9, PLANCHES = {};   // U : pixels par unité ; M : marge autour de l'épée
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mel = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const alpha = (h, a) => h + Math.round(a * 255).toString(16).padStart(2, "0"), toile = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

  // L'épée couchée vers la droite : x = 0 au bout du pommeau, G = la garde, L = la lame, e = sa demi-largeur
  function lame(g, G, L, e) { g.moveTo(G, 0); g.lineTo(G, -e * .66); g.bezierCurveTo(G + L * .3, -e * .72, G + L * .6, -e * .62, G + L * .78, -e * .86); g.quadraticCurveTo(G + L * .93, -e * .5, G + L, 0); }
  function peindre(g, col, G, L, e, niv) {
    const lin = (y0, y1, ...s) => { const d = g.createLinearGradient(0, y0, 0, y1); for (const [p, c] of s) d.addColorStop(p, c); return d; }, forme = (f, p) => { g.fillStyle = f; g.beginPath(); p(); g.fill(); };
    const or = lin(-20, 20, [0, "#ffe0a0"], [.45, "#f2b04c"], [1, "#b8702a"]), haut = niv > 1;
    forme(lin(-e, 1, [0, "#ffffff"], [1, "#dfe7f5"]), () => { lame(g, G, L, e); g.lineTo(G, .3); });   // deux pans lisses : un clair, un plus sombre
    g.save(); g.scale(1, -1); forme(lin(-e, 0, [0, "#8f9dbd"], [1, "#c3cee4"]), () => lame(g, G, L, e)); g.restore();
    if (haut) { const d = g.createLinearGradient(G, 0, G + L * .72, 0); d.addColorStop(0, col); d.addColorStop(1, mel(col, "#ffffff", .55)); forme(d, () => { g.moveTo(G, -e * .2); g.lineTo(G + L * .6, -e * .13); g.lineTo(G + L * .72, 0); g.lineTo(G + L * .6, e * .13); g.lineTo(G, e * .2); }); }   // la couleur du joueur dans la lame
    forme(lin(-4, 4, [0, mel(col, "#ffffff", .12)], [1, mel(col, "#1a0a20", .45)]), () => g.rect(3, -2.9, G - 4, 5.8));   // poignée
    forme(or, () => g.arc(4.9, 0, 4.6 + niv * .3 - .3, 0, T));   // pommeau
    const q = e * (haut ? 1.75 : 1.45), a = G + (haut ? 8 : 4);
    forme(or, () => { g.moveTo(G - 3.5, -3); g.quadraticCurveTo(G - 2, -q * .7, a, -q); g.quadraticCurveTo(G + 7, -q * .45, G + 5.5, 0); g.quadraticCurveTo(G + 7, q * .45, a, q); g.quadraticCurveTo(G - 2, q * .7, G - 3.5, 3); });   // garde
    const r = 3 + niv * .5, d = g.createRadialGradient(G + .2, -1.2, .3, G + 1, 0, r); d.addColorStop(0, mel(col, "#ffffff", .65)); d.addColorStop(1, mel(col, "#200010", .12)); forme(d, () => g.arc(G + 1, 0, r, 0, T));   // pierre
  }
  function planche(col, niv) {
    const cle = col + niv; if (PLANCHES[cle]) return PLANCHES[cle];
    const R = BVB.sim.REGLES.epee, G = R.garde, L = R.lame[niv - 1], e = R.large[niv - 1], r0 = BVB.sim.RAYON + R.ecart, W = G + L + 2 * M, H = 2 * (e * 1.75 + M), P = { W, H, r0 };
    const seule = toile(W * U, H * U), s = seule.getContext("2d"); s.setTransform(U, 0, 0, U, M * U, H / 2 * U); peindre(s, col, G, L, e, niv);
    // une copie floue de la silhouette : on dessine l'épée hors du cadre, seule son ombre portée tombe dedans
    const floue = (coul, flou) => { const c = toile(W * U, H * U), g = c.getContext("2d"); g.shadowColor = coul; g.shadowBlur = flou * U; g.shadowOffsetX = c.width * 2; g.drawImage(seule, -c.width * 2, 0); return c; };
    P.ombre = floue("#050818", 5); P.epee = seule;
    if (niv === 3) { const c = toile(W * U, H * U), g = c.getContext("2d"); g.globalAlpha = 0.75; g.drawImage(floue(col, 15), 0, 0); g.globalAlpha = 1; g.drawImage(seule, 0, 0); P.epee = c; }   // niveau 3 : une lueur douce
    // la traînée : un croissant doux qui s'élargit jusqu'à la lame, sur le bord droit (angle 0)
    const ext = r0 + G + L - 2, c = toile(2 * ext * U * .5, 2 * ext * U * .5), g = c.getContext("2d"), N = 64;
    if (g.createConicGradient) {
      g.setTransform(U * .5, 0, 0, U * .5, c.width / 2, c.height / 2); const d = g.createConicGradient(-ARC, 0, 0), z = ARC / T; g.fillStyle = d;
      d.addColorStop(0, alpha(col, 0)); d.addColorStop(z * .55, alpha(col, .2)); d.addColorStop(z * .88, alpha(col, .52)); d.addColorStop(z, alpha(mel(col, "#ffffff", .6), .8)); d.addColorStop(Math.min(1, z + .001), alpha(col, 0)); d.addColorStop(1, alpha(col, 0));
      g.beginPath(); for (let i = 0; i <= 2 * N + 1; i++) { const k = (i <= N ? i : 2 * N + 1 - i) / N, a = -ARC + ARC * k, r = i <= N ? ext : ext - L * .92 * k ** 1.2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); P.trainee = c; P.ext = ext;
    }
    return (PLANCHES[cle] = P);
  }
  function dessiner(ctx, b, niv, col, temps, taille) {
    const P = planche(col, niv), n = BVB.sim.REGLES.epee.nombre[niv - 1], z = b.r / 48, base = ctx.globalAlpha;
    ctx.save(); ctx.imageSmoothingQuality = "high";
    for (let q = 0; q < n; q++) {
      const flotte = Math.sin(temps * 3.1 + q * Math.PI) * 1.4, haut = 6 + flotte, A = b.epeeA + q * Math.PI;   // elle monte et descend un peu : son ombre s'éloigne et se rapproche
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(z, z);
      ctx.save(); ctx.translate(haut * .6, haut * 1.35); ctx.rotate(A); ctx.translate(P.r0, 0); ctx.scale(taille, taille); ctx.globalAlpha = base * .5; ctx.drawImage(P.ombre, -M, -P.H / 2, P.W, P.H); ctx.restore();
      ctx.rotate(A);
      if (P.trainee) { const k = (P.r0 + (P.ext - P.r0) * taille) / P.ext, D = P.ext * k; ctx.globalAlpha = base; ctx.drawImage(P.trainee, -D, -D, 2 * D, 2 * D); }
      ctx.globalAlpha = base; ctx.translate(P.r0, 0); ctx.scale(taille, taille); ctx.drawImage(P.epee, -M, -P.H / 2, P.W, P.H); ctx.restore();
    }
    ctx.restore();
  }
  BVB.epee = { dessiner };
})();
