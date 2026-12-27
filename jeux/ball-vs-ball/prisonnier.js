// Ball vs Ball : le Prisonnier. Deux chaînes souples, attachées à la bille, tournent autour d'elle comme des fouets. L'attache et les bagues sont à la couleur du joueur ; le dernier maillon est cassé.
// Affichage seulement : la place de chaque maillon vient de la simulation (SIM.chaine, REGLES.prisonnier), donc on voit exactement ce qui touche.
// Les pièces sont des images (sprites/prisonnier/, outils/bvb_prisonnier_pieces.py) ; le filé est peint une seule fois par couleur. Tout est dessiné sous les billes : photo et PV restent visibles.
// Niveau 2, la cellule : un cercle de chaînes au sol, peint une seule fois par couleur, qui s'ouvre au hasard sur la carte, se referme sur l'ennemi qui entre, puis éclate maillon par maillon.
// BVB.prisonnier.cellules(ctx, b, couleur) : sous toutes les billes. BVB.prisonnier.apercu(ctx, t, taille, place, couleur) : une petite cellule de démonstration sur la carte.
// BVB.prisonnier.enchaine(ctx, x, y, r, place, âge) : les chaînes et le cadenas du niveau 3, sur la bille capturée (place du Prisonnier, pour la couleur).
// BVB.prisonnier.plaques(ctx, b) : la partie des accroches qui mord sur la bille, par-dessus son bord (outils/bvb_prisonnier_plaque.py) ; elles s'arrêtent avant les PV.
// BVB.prisonnier.dessiner(ctx, b, couleur, temps)   b.place choisit la couleur des images
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, VERSION = 9, FILES = {}, IM = {}; let reste = 26;
  const charger = (nom, l, h, ax = l / 2) => { const m = new Image(); m.onload = () => { reste--; }; m.src = `sprites/prisonnier/${nom}.webp?v=${VERSION}`; IM[nom] = { c: m, l, h, ax }; };   // l, h : taille dans le jeu ; ax : où se trouve le milieu du maillon
  for (let j = 0; j < 4; j++) { charger("face" + j, 14.75, 10.58); charger("cote" + j, 14.75, 7.29); charger("attache" + j, 44, 44); charger("plaque" + j, 44, 44); charger("cle" + j, 60, 30.5); } charger("casse", 14.75, 10.58); charger("cassecouche", 14.75, 7.29); for (let j = 0; j < 4; j++) charger("lien" + j, 112, 112);
  const LIENS = [0, 1, 2, 3].map((j) => IM["lien" + j].c);
  const PIECES = [0, 1, 2, 3].map((j) => ({ face: IM["face" + j], cote: IM["cote" + j], attache: IM["attache" + j], plaque: IM["plaque" + j] }));
  function file(col) {   // le filé derrière le bout : un croissant lisse, rayon 100 dans une image de 256
    const c = document.createElement("canvas"); c.width = c.height = 640; const g = c.getContext("2d"), ARC = 1.15, N = 48; if (!g.createConicGradient) return null; g.translate(320, 320); g.scale(2.5, 2.5);
    const d = g.createConicGradient(-ARC, 0, 0), z = ARC / T; d.addColorStop(0, col + "00"); d.addColorStop(z * .55, col + "2a"); d.addColorStop(z * .93, col + "70"); d.addColorStop(z, col + "20"); d.addColorStop(z + .002, col + "00"); d.addColorStop(1, col + "00"); g.fillStyle = d;
    g.beginPath(); for (let i = 0; i <= 2 * N + 1; i++) { const k = (i <= N ? i : 2 * N + 1 - i) / N, a = -ARC + ARC * k, r = 100 + (i <= N ? 1 : -1) * 5 * k * (1 - k ** 7); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); return c;
  }
  // haut : seulement la moitié haute de l'image (la barre de devant d'un maillon couché)
  const poser = (ctx, p, x, y, a, z, haut) => { const q = haut ? .497 : 1; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(z, z); ctx.drawImage(p.c, 0, 0, p.c.width, p.c.height * q, -p.ax, -p.h / 2, p.l, p.h * q); ctx.restore(); };
  // Les maillons se tiennent : le haut d'un maillon couché passe devant ses voisins, le bas derrière. Trois passes : 0 les couchés, 1 les debout, 2 le haut des couchés.
  function dessiner(ctx, b, col, temps) {
    if (reste) return; if (!(col in FILES)) FILES[col] = file(col);
    const S = BVB.sim, R = S.REGLES.prisonnier, P = PIECES[b.place % 4], F = FILES[col], z = b.r / S.RAYON, n = S.V(b, "prisonnier", "maillons"), nb = R.nombre[S.nv(b, "prisonnier") - 1], base = ctx.globalAlpha;
    ctx.save(); ctx.imageSmoothingQuality = "high";
    for (let i = 0; i < nb; i++) {
      const c = S.chaine(b, i), g = c.echelle, m = g * R.long / 8.7, mx = c.p[2 * n], my = c.p[2 * n + 1];   // c.p : x, y de chaque articulation ; c.a : direction de chaque maillon
      // ombre douce au sol : la chaîne flotte un peu
      ctx.globalAlpha = base * 0.26; ctx.strokeStyle = "#050818"; ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = 8 * m; ctx.beginPath(); ctx.moveTo(c.p[0] + 4 * z, c.p[1] + 8 * z); for (let j = 1; j <= n; j++) ctx.lineTo(c.p[2 * j] + 4 * z, c.p[2 * j + 1] + 8 * z); ctx.stroke();
      // filé de vitesse derrière le bout
      if (F) { const d = Math.hypot(mx - b.x, my - b.y) / 100 * 128; ctx.globalAlpha = base; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(my - b.y, mx - b.x)); ctx.drawImage(F, -d, -d, 2 * d, 2 * d); ctx.restore(); }
      ctx.globalAlpha = base;
      // l'accroche tient le premier maillon : aplati pour passer dans la chape, sa barre de devant passe sur l'axe ; le dernier est cassé
      const x2 = (c.p[4] + c.p[6]) / 2, y2 = (c.p[5] + c.p[7]) / 2, premier = (haut) => { const p = P.cote, q = haut ? .497 : 1; ctx.save(); ctx.translate(x2, y2); ctx.rotate(c.a[2]); ctx.scale(m, m * .72); ctx.drawImage(p.c, 0, 0, p.c.width, p.c.height * q, -p.ax + .3, -p.h / 2 + 1.5, p.l, p.h * q); ctx.restore(); };
      premier(false); ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(c.a[0]); ctx.drawImage(P.attache.c, 36 * z, -22 * z, 44 * z, 44 * z); ctx.restore();
      for (let q = 0; q < 3; q++) for (let j = q === 1 ? 3 : 4; j < n; j += 2) poser(ctx, j === n - 1 ? (q === 1 ? IM.casse : IM.cassecouche) : q === 1 ? P.face : P.cote, (c.p[2 * j] + c.p[2 * j + 2]) / 2, (c.p[2 * j + 1] + c.p[2 * j + 3]) / 2, c.a[j], m, q === 2);
      premier(true);
    }
    ctx.restore();
  }
  function plaques(ctx, b) {   // par-dessus la bille : une plaque courbée à la racine de chaque chaîne
    if (reste) return; const S = BVB.sim, k = b.r / S.RAYON, nb = S.REGLES.prisonnier.nombre[Math.max(1, S.nv(b, "prisonnier")) - 1];
    for (let i = 0; i < nb; i++) { const a = S.chaine(b, i).a[0]; ctx.save(); ctx.imageSmoothingQuality = "high"; ctx.translate(b.x, b.y); ctx.rotate(a); ctx.drawImage(PIECES[b.place % 4].plaque.c, 36 * k, -22 * k, 44 * k, 44 * k); ctx.restore(); }
  }
  const N = 32, RC = 100, UC = 4, BORD = 17, SOLS = {};   // N maillons (pair) sur un cercle de rayon intérieur RC ; UC : pixels par unité
  const EC = RC + 8.5, ZC = EC * T / N / 8.7;   // la chaîne passe juste derrière le bord que touche la bille
  function poserCercle(ctx, P, j, r, z, dr, haut) { const a = j * T / N; poser(ctx, j % 2 ? P.face : P.cote, Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2 + dr, z, haut); }
  function sol(place, col) {
    if (SOLS[place]) return SOLS[place];
    const t = 2 * (EC + BORD) * UC, c = document.createElement("canvas"), f = document.createElement("canvas"); c.width = c.height = f.width = f.height = t;
    let g = f.getContext("2d"); g.setTransform(UC, 0, 0, UC, t / 2, t / 2);   // le sol de la cellule : sombre au centre, couleur du joueur vers le bord
    const d = g.createRadialGradient(0, 0, 0, 0, 0, EC); d.addColorStop(0, col + "14"); d.addColorStop(.6, col + "2c"); d.addColorStop(1, col + "78"); g.fillStyle = "rgba(6,9,28,.42)"; g.beginPath(); g.arc(0, 0, EC, 0, T); g.fill(); g.fillStyle = d; g.fill();
    g = c.getContext("2d"); g.setTransform(UC, 0, 0, UC, t / 2, t / 2); g.imageSmoothingQuality = "high";
    const P = PIECES[place]; for (let q = 0; q < 3; q++) for (let j = q === 1 ? 1 : 0; j < N; j += 2) poserCercle(g, P, j, EC, ZC, 0, q === 2);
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
      const age = (b.t - c.debut) / s1, casse = b.t >= c.fin ? Math.min(1, (b.t - c.fin) / (R.brise * s1)) : 0, choc = (b.t - c.choc) / s1, sec = choc < .16 ? 3.5 * Math.sin(choc / .16 * Math.PI) : 0, pris = c.pris < 0 ? -1 : (b.t - c.pris) / s1, vide = c.pris < 0;
      // vide : chaînes à moitié transparentes, qui tournent et respirent doucement ; fermée : pleines, avec un éclat au moment où elle se referme
      const alpha = vide ? Math.min(1, age / R.ferme * 1.6) * (.62 + .1 * Math.sin(age * 5)) : .72 + .28 * Math.min(1, pris / R.serre), k = Math.max(0, 1 - age / R.ferme);
      if (casse < 1) cercle(ctx, b.place % 4, col, c.x + (sec ? c.nx * sec : 0), c.y + (sec ? c.ny * sec : 0), S.rayonCellule(b, c), c.r, alpha, c.sens * (age * .5 + k * k * 1.4), casse, Math.max(0, 1 - choc / .28, pris >= 0 ? 1 - pris / .4 : 0));
    }
  }
  // Niveau 3, la bille enchaînée : quatre chaînes en diagonale et un cadenas, posés sur la bille (lien0 à lien3.webp, outils/bvb_enchaine_pieces.py : 112 unités, bille de rayon 48).
  // Le bas entre les deux chaînes reste libre : les PV se lisent toujours.
  function enchaine(ctx, x, y, r, place, age) {   // age : secondes depuis la capture ; les chaînes claquent sur la bille
    if (reste) return; const k = Math.min(1, age / .16), z = r / 48 * (1 + .55 * (1 - k) ** 2), t = 56 * z, sec = age < .4 ? Math.sin(age * 70) * 1.6 * (1 - age / .4) : 0;
    ctx.save(); ctx.globalAlpha *= k; ctx.imageSmoothingQuality = "high"; ctx.translate(x + sec, y); ctx.drawImage(LIENS[place % 4], -t, -t, 2 * t, 2 * t); ctx.restore();
  }
  // La clé du cadenas (niveau 3), au sol : son anneau est à la couleur de la bille enchaînée, pour qu'on sache à qui elle est.
  function cle(ctx, b, col, temps) {   // elle flotte ; l'arc autour montre le temps qui reste avant que le cadenas casse tout seul
    const e = b.enchaine, k = e?.cle; if (!k || b.t >= k.fin) return; const age = (b.t - k.debut) / BVB.sim.S(1), a = Math.min(1, age / .2), reste1 = (k.fin - b.t) / (k.fin - k.debut), z = (1 + .5 * (1 - a) ** 2) * (1 + .05 * Math.sin(temps * 6)), y = k.y + Math.sin(temps * 3.2) * 2.5;
    ctx.save(); ctx.globalAlpha *= a; ctx.imageSmoothingQuality = "high";
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= .5 + .15 * Math.sin(temps * 6); ctx.drawImage(BVB.halo(col), k.x - 52, k.y - 52, 104, 104); ctx.restore();
    ctx.lineCap = "round"; ctx.lineWidth = 3.4; ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.beginPath(); ctx.arc(k.x, k.y, 37, 0, T); ctx.stroke(); ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(k.x, k.y, 37, -Math.PI / 2, -Math.PI / 2 + T * reste1); ctx.stroke();
    ctx.globalAlpha *= .28; ctx.fillStyle = "#050818"; ctx.beginPath(); ctx.ellipse(k.x + 2, k.y + 13, 22, 5, 0, 0, T); ctx.fill(); ctx.globalAlpha /= .28;
    ctx.translate(k.x, y); ctx.rotate(-.45); ctx.scale(z, z); const q = IM["cle" + b.place % 4]; ctx.drawImage(q.c, -q.l / 2, -q.h / 2, q.l, q.h); ctx.restore();
  }
  const tri = (v) => { const m = ((v % 2) + 2) % 2; return m > 1 ? 2 - m : m; };   // va-et-vient 0 → 1 → 0
  function apercu(ctx, t, taille, place, col, lie) {   // elle s'ouvre, une bille grise entre, elle se referme, la bille rebondit, elle éclate
    if (reste) return; const r = 38, x = taille - r - 20, y = r + 20, u = t % 4.4, rb = 15, m = r - rb; if (u > 4) return;
    const k = Math.min(1, u / .4), v = Math.max(0, (u - .7) / .5), dedans = v >= 1, w = u - 1.2, casse = u > 3.6 ? (u - 3.6) / .4 : 0, bx = casse ? x : dedans ? x + (tri(w * 1.9 + .5) * 2 - 1) * m * .85 : x - 78 * (1 - v), by = casse ? y : dedans ? y + (tri(w * 1.27 + .5) * 2 - 1) * m * .5 : y - 14 * (1 - v);
    cercle(ctx, place % 4, col, x, y, r * (dedans ? 1 + .15 * Math.max(0, 1 - w / .15) : 1.15 + .4 * (1 - k) ** 2), r, k * (dedans ? 1 : .62), u * .5, casse, dedans ? Math.max(0, 1 - w / .4, (Math.abs(tri(w * 1.9 + .5) * 2 - 1) - .8) * 5) : 0);
    const g = ctx.globalAlpha; ctx.globalAlpha = g * (1 - casse) * Math.min(1, v * 4); ctx.fillStyle = "#8b93ad"; ctx.beginPath(); ctx.arc(bx, by, rb, 0, T); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.beginPath(); ctx.arc(bx - 4, by - 5, 5, 0, T); ctx.fill(); if (lie && dedans) enchaine(ctx, bx, by, rb, place, w); ctx.globalAlpha = g;
  }
  BVB.prisonnier = { dessiner, plaques, cellules, apercu, enchaine, cle };
})();
