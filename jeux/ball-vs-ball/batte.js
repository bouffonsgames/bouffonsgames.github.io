// Ball vs Ball : la Batte. Une batte de baseball (deux au niveau 3) tourne autour de la bille, le gros bout vers l'extérieur. Elle est solide : on ne passe pas à travers.
// Affichage seulement ; règles dans simulation.js (REGLES.batte, majBatte, renvoiBatte). Les battes sont des images (sprites/batte/, outils/bvb_batte_pieces.py) ; l'ombre et le filé sont peints une seule fois par couleur et par niveau, puis seulement tournés ; tout est dessiné sous les billes.
// BVB.batte.dessiner(ctx, b, niveau, couleur, temps, taille)   taille : agrandissement (Démesure)
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, U = 6, M = 22, ARC = 1.3, VERSION = 1, PLANCHES = {};   // U : pixels par unité ; M : marge
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mel = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const alpha = (h, a) => h + Math.round(a * 255).toString(16).padStart(2, "0"), toile = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  const IM = []; let reste = 12;   // 8 pixels par unité, du pommeau au bout
  for (let i = 0; i < 12; i++) { const m = new Image(); m.onload = () => { reste--; }; m.src = `sprites/batte/batte${1 + Math.floor(i / 4)}${i % 4}.webp?v=${VERSION}`; IM.push(m); }
  function planche(col, niv, place) {
    const cle = niv * 4 + place; if (PLANCHES[cle]) return PLANCHES[cle];
    const R = BVB.sim.REGLES.batte, L = R.long[niv - 1], im = IM[cle - 4], h = im.height * L / im.width, r0 = BVB.sim.RAYON + R.ecart, W = L + 2 * M, H = h + 2 * M, P = { W, H, r0 };
    const seule = toile(W * U, H * U), s = seule.getContext("2d"); s.imageSmoothingQuality = "high"; s.drawImage(im, M * U, M * U, L * U, h * U);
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
    if (reste) return; const P = planche(col, niv, b.place % 4), n = BVB.sim.REGLES.batte.nombre[niv - 1], z = b.r / 48, base = ctx.globalAlpha;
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
