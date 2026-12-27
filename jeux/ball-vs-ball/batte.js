// Ball vs Ball : la Batte. Une batte de baseball (deux au niveau 3) tourne autour de la bille, le gros bout vers l'extérieur. Elle est solide : on ne passe pas à travers.
// Affichage seulement ; règles dans simulation.js (REGLES.batte, majBatte, renvoiBatte). Dessin provisoire, peint en code une seule fois par couleur et par niveau, puis seulement tourné ; tout est dessiné sous les billes.
// BVB.batte.dessiner(ctx, b, niveau, couleur, temps, taille)   taille : agrandissement (Démesure)
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, U = 6, M = 22, ARC = 1.3, PLANCHES = {};   // U : pixels par unité ; M : marge
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mel = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const alpha = (h, a) => h + Math.round(a * 255).toString(16).padStart(2, "0"), toile = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  function planche(col, niv) {
    const cle = niv + col; if (PLANCHES[cle]) return PLANCHES[cle];
    const R = BVB.sim.REGLES.batte, L = R.long[niv - 1], G = R.gros[niv - 1], F = R.fin, r0 = BVB.sim.RAYON + R.ecart, W = L + 2 * M, H = 2 * G + 2 * M, P = { W, H, r0 };
    const seule = toile(W * U, H * U), g = seule.getContext("2d"); g.setTransform(U, 0, 0, U, M * U, H / 2 * U);
    const demi = (f) => F * 0.82 + (G - F * 0.82) * (() => { const x = Math.max(0, Math.min(1, f * 1.5 - 0.35)); return x * x * (3 - 2 * x); })();
    const forme = () => { g.beginPath(); g.moveTo(4, -demi(0)); for (let i = 0; i <= 40; i++) { const f = i / 40 * (1 - G * 0.75 / L); g.lineTo(f * L, -demi(f)); } g.quadraticCurveTo(L, -G, L, 0); g.quadraticCurveTo(L, G, L - G * 0.75, G); for (let i = 40; i >= 0; i--) { const f = i / 40 * (1 - G * 0.75 / L); g.lineTo(f * L, demi(f)); } g.closePath(); };
    const vert = (y, ...l) => { const d = g.createLinearGradient(0, -y, 0, y); l.forEach((x, i) => d.addColorStop(i / (l.length - 1), x)); return d; };
    forme(); g.fillStyle = vert(G, "#f6cf94", "#e3a560", "#c27b3a", "#8f5024"); g.fill();
    g.save(); forme(); g.clip();
    g.strokeStyle = "rgba(140,78,32,.28)"; g.lineWidth = 1.1; for (const [y, a] of [[-0.45, 0.6], [0.08, 0.35], [0.5, 0.5]]) { g.beginPath(); g.moveTo(L * 0.3, y * G * 0.4); g.bezierCurveTo(L * 0.5, y * G * 0.6, L * a, y * G * 1.1, L, y * G); g.stroke(); }   // les veines du bois
    const e = g.createLinearGradient(0, -G, 0, 0); e.addColorStop(0, "rgba(255,255,255,.5)"); e.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = e; g.beginPath(); g.ellipse(L * 0.72, -G * 0.5, L * 0.24, G * 0.3, 0, 0, T); g.fill();
    g.fillStyle = vert(F * 1.1, mel(col, "#ffffff", 0.35), col, mel(col, "#1a0a20", 0.35)); g.fillRect(0, -G, L * 0.3, 2 * G);   // le grip, à la couleur du joueur
    g.strokeStyle = alpha(mel(col, "#1a0a20", 0.45), 0.55); g.lineWidth = 1.3; for (let x = -2; x < L * 0.3; x += 5) { g.beginPath(); g.moveTo(x, -F * 1.3); g.lineTo(x + 5, F * 1.3); g.stroke(); }
    if (niv >= 2) { g.fillStyle = vert(G, "#f2f6fc", "#b8c5d6", "#67778c"); g.fillRect(L * 0.58, -G, 5, 2 * G); g.fillRect(L * 0.88, -G, 4.5, 2 * G); g.fillStyle = vert(G, mel(col, "#ffffff", 0.35), col, mel(col, "#1a0a20", 0.35)); g.fillRect(L * 0.58 + 5, -G, L * 0.3 - 5, 2 * G); g.fillStyle = e; g.fillRect(L * 0.58, -G, L * 0.35, G); }   // niveau 2 : cerclée d'acier, le gros bout peint
    g.restore();
    g.fillStyle = vert(F * 1.7, "#f6cf94", "#d18f4c", "#8f5024"); g.beginPath(); g.roundRect(-1, -F * 1.55, 6, F * 3.1, 3); g.fill();   // le pommeau
    const floue = (coul, flou) => { const c = toile(W * U, H * U), q = c.getContext("2d"); q.shadowColor = coul; q.shadowBlur = flou * U; q.shadowOffsetX = c.width * 2; q.drawImage(seule, -c.width * 2, 0); return c; };
    P.ombre = floue("#050818", 5); P.batte = seule;
    const ext = r0 + L - 2, c = toile(2 * ext * U * .5, 2 * ext * U * .5), q = c.getContext("2d"), N = 48;   // le filé : un croissant court et large, comme un grand coup
    if (q.createConicGradient) {
      q.setTransform(U * .5, 0, 0, U * .5, c.width / 2, c.height / 2); const d = q.createConicGradient(-ARC, 0, 0), z = ARC / T; q.fillStyle = d; d.addColorStop(0, alpha(col, 0)); d.addColorStop(z * .6, alpha(col, .16)); d.addColorStop(z, alpha(mel(col, "#ffffff", .5), .5)); d.addColorStop(Math.min(1, z + .001), alpha(col, 0)); d.addColorStop(1, alpha(col, 0));
      q.beginPath(); for (let i = 0; i <= 2 * N + 1; i++) { const k = (i <= N ? i : 2 * N + 1 - i) / N, a = -ARC + ARC * k, r = i <= N ? ext : ext - L * .6 * k ** 1.2; q.lineTo(Math.cos(a) * r, Math.sin(a) * r); } q.fill(); P.trainee = c; P.ext = ext;
    }
    return (PLANCHES[cle] = P);
  }
  function dessiner(ctx, b, niv, col, temps, taille) {
    const P = planche(col, niv), n = BVB.sim.REGLES.batte.nombre[niv - 1], z = b.r / 48, base = ctx.globalAlpha;
    ctx.save(); ctx.imageSmoothingQuality = "high";
    for (let q = 0; q < n; q++) {
      const A = b.batteA + q * Math.PI; ctx.save(); ctx.translate(b.x, b.y); ctx.scale(z, z);
      ctx.save(); ctx.translate(4, 9); ctx.rotate(A); ctx.translate(P.r0, 0); ctx.scale(taille, taille); ctx.globalAlpha = base * .5; ctx.drawImage(P.ombre, -M, -P.H / 2, P.W, P.H); ctx.restore();
      ctx.rotate(A); if (P.trainee) { const D = P.r0 + (P.ext - P.r0) * taille; ctx.globalAlpha = base; ctx.drawImage(P.trainee, -D, -D, 2 * D, 2 * D); }
      ctx.globalAlpha = base; ctx.translate(P.r0, 0); ctx.scale(taille, taille); ctx.drawImage(P.batte, -M, -P.H / 2, P.W, P.H); ctx.restore();
    }
    ctx.restore();
  }
  BVB.batte = { dessiner };
})();
