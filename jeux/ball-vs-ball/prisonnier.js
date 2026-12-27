// Ball vs Ball : le Prisonnier. Deux chaînes souples, attachées à la bille, tournent autour d'elle comme des fouets. L'attache et les bagues sont à la couleur du joueur ; le dernier maillon est cassé.
// Affichage seulement : la place de chaque maillon vient de la simulation (SIM.chaine, REGLES.prisonnier), donc on voit exactement ce qui touche.
// Les pièces sont des images (sprites/prisonnier/, outils/bvb_prisonnier_pieces.py) ; le filé est peint une seule fois par couleur. Tout est dessiné sous les billes : photo et PV restent visibles.
// Niveau 2, la cellule : un cercle de chaînes au sol, peint une seule fois par couleur, qui se referme sur l'ennemi puis éclate maillon par maillon.
// BVB.prisonnier.cellules(ctx, b, couleur) : sous toutes les billes. BVB.prisonnier.apercu(ctx, t, taille, place, couleur) : une petite cellule de démonstration sur la carte.
// BVB.prisonnier.dessiner(ctx, b, couleur, temps)   b.place choisit la couleur des images
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, VERSION = 2, FILES = {}, IM = {}; let reste = 13;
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
      for (const pair of [1, 0]) for (let j = 2 + pair; j < n; j += 2) poser(ctx, j === n - 1 ? IM.casse : pair ? P.face : P.cote, (c.p[2 * j] + c.p[2 * j + 2]) / 2, (c.p[2 * j + 1] + c.p[2 * j + 3]) / 2, c.a[j], m);   // les maillons de côté en dernier : ils passent par-dessus les bouts des autres, sinon la chaîne a l'air coupée
    }
    ctx.restore();
  }
  const N = 40, RC = 100, UC = 4, BORD = 14, SOLS = {};   // N maillons (pair) sur un cercle de rayon intérieur RC ; UC : pixels par unité
  const EC = RC + 6, ZC = EC * T / N / 8.7;   // la chaîne passe juste derrière le bord que touche la bille
  function poserCercle(ctx, P, j, r, z, dr) { const a = j * T / N; poser(ctx, j % 2 ? P.face : P.cote, Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2 + dr, z); }
  function sol(place, col) {
    if (SOLS[place]) return SOLS[place];
    const t = 2 * (EC + BORD) * UC, c = document.createElement("canvas"), f = document.createElement("canvas"); c.width = c.height = f.width = f.height = t;
    let g = f.getContext("2d"); g.setTransform(UC, 0, 0, UC, t / 2, t / 2);   // le sol de la cellule : sombre au centre, couleur du joueur vers le bord
    const d = g.createRadialGradient(0, 0, 0, 0, 0, EC); d.addColorStop(0, col + "14"); d.addColorStop(.6, col + "2c"); d.addColorStop(1, col + "78"); g.fillStyle = "rgba(6,9,28,.42)"; g.beginPath(); g.arc(0, 0, EC, 0, T); g.fill(); g.fillStyle = d; g.fill();
    g = c.getContext("2d"); g.setTransform(UC, 0, 0, UC, t / 2, t / 2); g.imageSmoothingQuality = "high";
    const P = PIECES[place]; for (const pair of [1, 0]) for (let j = pair; j < N; j += 2) poserCercle(g, P, j, EC, ZC, 0);
    return (SOLS[place] = { c, f, d: EC + BORD });
  }
  // une cellule : r = rayon intérieur du moment, r0 = rayon une fois fermée, alpha, tour = angle, casse = 0 → 1 quand elle éclate, lueur = 1 → 0 après un choc
  function cercle(ctx, place, col, x, y, r, r0, alpha, tour, casse, lueur) {
    const Q = sol(place, col), base = ctx.globalAlpha, z = r / RC, D = Q.d * z; ctx.save(); ctx.translate(x, y); ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = base * alpha * (1 - casse); ctx.drawImage(Q.f, -D, -D, 2 * D, 2 * D);
    if (lueur > 0) { ctx.globalAlpha = base * lueur * .55; ctx.strokeStyle = col; ctx.lineWidth = 16 * z; ctx.beginPath(); ctx.arc(0, 0, EC * z, 0, T); ctx.stroke(); }
    if (casse > 0) { ctx.rotate(tour); ctx.globalAlpha = base * (1 - casse) ** 1.4; for (let j = 0; j < N; j++) poserCercle(ctx, PIECES[place], j, EC * z + (22 + 26 * ((j * 7) % 5) / 4) * casse, ZC * z, (j % 2 ? 1 : -1) * casse * (1.2 + (j % 3))); }
    else {
      ctx.globalAlpha = base * alpha * .3; ctx.strokeStyle = "#050818"; ctx.lineWidth = 11 * z; ctx.beginPath(); ctx.arc(3 * z, 7 * z, EC * z, 0, T); ctx.stroke();
      ctx.globalAlpha = base * alpha; ctx.rotate(tour); ctx.drawImage(Q.c, -D, -D, 2 * D, 2 * D);
    }
    ctx.restore();
  }
  function cellules(ctx, b, col) {
    if (reste || !b.cellules?.length) return; const S = BVB.sim, R = S.REGLES.prisonnier.cellule, s1 = S.S(1);
    for (const c of b.cellules) {
      const age = (b.t - c.debut) / s1, casse = b.t >= c.fin ? Math.min(1, (b.t - c.fin) / (R.brise * s1)) : 0, ferme = Math.min(1, age / R.ferme), choc = (b.t - c.choc) / s1, sec = choc < .16 ? 3.5 * Math.sin(choc / .16 * Math.PI) : 0;
      if (casse < 1) cercle(ctx, b.place % 4, col, c.x + (sec ? c.nx * sec : 0), c.y + (sec ? c.ny * sec : 0), S.rayonCellule(b, c), c.r, Math.min(1, ferme * 1.6), c.sens * (age * .5 + (1 - ferme) ** 2 * 1.4), casse, Math.max(0, 1 - choc / .28, ferme < 1 || age > R.ferme + .3 ? 0 : 1 - (age - R.ferme) / .3));
    }
  }
  const tri = (v) => { const m = ((v % 2) + 2) % 2; return m > 1 ? 2 - m : m; };   // va-et-vient 0 → 1 → 0
  function apercu(ctx, t, taille, place, col) {
    if (reste) return; const r = 40, x = taille - r - 13, y = r + 13, u = t % 3.6; if (u > 3.3) return;
    const k = Math.min(1, u / .4), casse = u > 2.9 ? (u - 2.9) / .4 : 0, rb = 15, m = r - rb, bx = casse ? x : x + (tri(u * 1.9) * 2 - 1) * m * .85, by = casse ? y : y + (tri(u * 1.27 + .4) * 2 - 1) * m * .5;
    cercle(ctx, place % 4, col, x, y, r * (1 + .5 * (1 - k) ** 2), r, k, u * .5, casse, Math.max(0, Math.abs(tri(u * 1.9) * 2 - 1) - .8) * 5);
    const g = ctx.globalAlpha; ctx.globalAlpha = g * (1 - casse) * k; ctx.fillStyle = "#8b93ad"; ctx.beginPath(); ctx.arc(bx, by, rb, 0, T); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.beginPath(); ctx.arc(bx - 4, by - 5, 5, 0, T); ctx.fill(); ctx.globalAlpha = g;
  }
  BVB.prisonnier = { dessiner, cellules, apercu };
})();
