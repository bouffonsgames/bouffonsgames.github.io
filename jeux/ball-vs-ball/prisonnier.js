// Ball vs Ball : le Prisonnier. Deux chaînes souples, attachées à la bille, tournent autour d'elle comme des fouets. L'attache et les bagues sont à la couleur du joueur ; le dernier maillon est cassé.
// Affichage seulement : la place de chaque maillon vient de la simulation (SIM.chaine, REGLES.prisonnier), donc on voit exactement ce qui touche.
// Les pièces sont des images (sprites/prisonnier/, outils/bvb_prisonnier_pieces.py) ; le filé est peint une seule fois par couleur. Tout est dessiné sous les billes : photo et PV restent visibles.
// BVB.prisonnier.dessiner(ctx, b, couleur, temps)   b.place choisit la couleur des images
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, VERSION = 1, FILES = {}, IM = {}; let reste = 13;
  const charger = (nom, l, h) => { const m = new Image(); m.onload = () => { reste--; }; m.src = `sprites/prisonnier/${nom}.webp?v=${VERSION}`; IM[nom] = { c: m, l, h }; };   // l, h : taille dans le jeu
  for (let j = 0; j < 4; j++) { charger("face" + j, 15, 11.1); charger("cote" + j, 15.2, 5.1); charger("attache" + j, 28.1, 23.9); } charger("casse", 15, 11.1);
  const PIECES = [0, 1, 2, 3].map((j) => ({ face: IM["face" + j], cote: IM["cote" + j], attache: IM["attache" + j] }));
  function file(col) {   // le filé derrière le bout : un croissant lisse, rayon 100 dans une image de 256
    const c = document.createElement("canvas"); c.width = c.height = 640; const g = c.getContext("2d"), ARC = 1.15, N = 48; if (!g.createConicGradient) return null; g.translate(320, 320); g.scale(2.5, 2.5);
    const d = g.createConicGradient(-ARC, 0, 0), z = ARC / T; d.addColorStop(0, col + "00"); d.addColorStop(z * .55, col + "2a"); d.addColorStop(z * .93, col + "70"); d.addColorStop(z, col + "20"); d.addColorStop(z + .002, col + "00"); d.addColorStop(1, col + "00"); g.fillStyle = d;
    g.beginPath(); for (let i = 0; i <= 2 * N + 1; i++) { const k = (i <= N ? i : 2 * N + 1 - i) / N, a = -ARC + ARC * k, r = 100 + (i <= N ? 1 : -1) * 5 * k * (1 - k ** 7); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); return c;
  }
  const poser = (ctx, p, x, y, a, z) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(z, z); ctx.drawImage(p.c, -p.l / 2, -p.h / 2, p.l, p.h); ctx.restore(); };
  function dessiner(ctx, b, col, temps) {
    if (reste) return; if (!(col in FILES)) FILES[col] = file(col);
    const S = BVB.sim, R = S.REGLES.prisonnier, P = PIECES[b.place % 4], F = FILES[col], z = b.r / S.RAYON, n = R.maillons, nb = R.nombre[S.nv(b, "prisonnier") - 1], base = ctx.globalAlpha;
    ctx.save(); ctx.imageSmoothingQuality = "high";
    for (let i = 0; i < nb; i++) {
      const c = S.chaine(b, i), g = c.echelle, m = g * R.long / 8.7, mx = c.p[2 * n], my = c.p[2 * n + 1];   // c.p : x, y de chaque articulation ; c.a : direction de chaque maillon
      // ombre douce au sol : la chaîne flotte un peu
      ctx.globalAlpha = base * 0.26; ctx.strokeStyle = "#050818"; ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = 8 * m; ctx.beginPath(); ctx.moveTo(c.p[0] + 4 * z, c.p[1] + 8 * z); for (let j = 1; j <= n; j++) ctx.lineTo(c.p[2 * j] + 4 * z, c.p[2 * j + 1] + 8 * z); ctx.stroke();
      // filé de vitesse derrière le bout
      if (F) { const d = Math.hypot(mx - b.x, my - b.y) / 100 * 128; ctx.globalAlpha = base; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(my - b.y, mx - b.x)); ctx.drawImage(F, -d, -d, 2 * d, 2 * d); ctx.restore(); }
      ctx.globalAlpha = base;
      poser(ctx, P.attache, c.p[4] - Math.cos(c.a[1]) * 10.4 * m, c.p[5] - Math.sin(c.a[1]) * 10.4 * m, c.a[1], m);   // la pince sort à moitié de sous la bille et remplace les deux premiers maillons
      for (const pair of [0, 1]) for (let j = 2 + pair; j < n; j += 2) poser(ctx, j === n - 1 ? IM.casse : pair ? P.face : P.cote, (c.p[2 * j] + c.p[2 * j + 2]) / 2, (c.p[2 * j + 1] + c.p[2 * j + 3]) / 2, c.a[j], m);   // les maillons de côté d'abord : ils passent dans les autres
    }
    ctx.restore();
  }
  BVB.prisonnier = { dessiner };
})();
