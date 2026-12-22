// Ball vs Ball : la salve d'orbes chercheuses de l'Ange niveau 3, dessinée en comètes dorées (Canvas 2D, affichage seulement).
// Chaque orbe est une goutte effilée : tête nette tournée vers sa vitesse, queue courte qui suit le chemin vraiment parcouru.
// Toutes les comètes d'une couche forment un seul tracé : là où elles se croisent, la lumière ne s'additionne pas (jamais de pâté blanc).
// Rien n'est alloué pendant le rendu : le chemin de chaque orbe est gardé dans des tampons fixes.
(() => {
  const BVB = (window.BVB = window.BVB || {});
  const PLACES = 256, H = 16, PAS_H = 3.5;              // mémoire du chemin : 16 points espacés d'au moins 3,5 px, par orbe
  const HX = new Float32Array(PLACES * H), HY = new Float32Array(PLACES * H), QUI = new Int32Array(PLACES).fill(-1), NB = new Uint8Array(PLACES), TETE = new Uint8Array(PLACES);
  const N = 14, QX = new Float32Array(PLACES * (N + 1)), QY = new Float32Array(PLACES * (N + 1)), NX = new Float32Array(PLACES * (N + 1)), NY = new Float32Array(PLACES * (N + 1));
  const TAILLE = new Float32Array(PLACES), LISTE = new Int16Array(PLACES);
  const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  // Profil de la goutte, de la pointe (0) au bout de la queue (1) : tête ronde et nette, puis affinage régulier
  const PROFIL = new Float32Array(N + 1), POS = new Float32Array(N + 1), TETE_P = 0.2;
  for (let i = 0; i <= N; i++) {
    const t = Math.pow(i / N, 1.5); POS[i] = t;         // points serrés dans la tête, plus espacés dans la queue
    PROFIL[i] = t < TETE_P ? Math.sqrt(1 - (1 - t / TETE_P) * (1 - t / TETE_P)) : Math.pow(1 - (t - TETE_P) / (1 - TETE_P), 1.25);
  }

  function suivre(q, s) {   // ajoute la position de l'orbe à son chemin
    const b = s * H;
    if (QUI[s] === q.id && NB[s]) {
      const dx = q.x - HX[b + TETE[s]], dy = q.y - HY[b + TETE[s]], d = dx * dx + dy * dy;
      if (d < PAS_H * PAS_H) return;
      if (d < 3600) { TETE[s] = (TETE[s] + 1) % H; HX[b + TETE[s]] = q.x; HY[b + TETE[s]] = q.y; if (NB[s] < H) NB[s]++; return; }
    }
    QUI[s] = q.id; NB[s] = 1; TETE[s] = 0; HX[b] = q.x; HY[b] = q.y;   // orbe neuve, ou saut dans le temps : on repart de zéro
  }
  function courbe(q, s, long) {   // N + 1 points de la pointe à la queue, le long du chemin, puis leurs normales
    const v = Math.sqrt(q.vx * q.vx + q.vy * q.vy) || 1, ux = q.vx / v, uy = q.vy / v, av = long * TETE_P * 0.62, b = s * H, o = s * (N + 1);
    let x0 = q.x, y0 = q.y, vus = 0, fait = 0, x1 = HX[b + TETE[s]], y1 = HY[b + TETE[s]], seg = Math.hypot(x1 - x0, y1 - y0), i = 0;
    for (; i <= N; i++) {
      const d = POS[i] * long - av;
      if (d <= 0) { QX[o + i] = q.x - ux * d; QY[o + i] = q.y - uy * d; continue; }
      while (d > fait + seg && vus < NB[s] - 1) { fait += seg; x0 = x1; y0 = y1; vus++; const k = b + (TETE[s] - vus + H) % H; x1 = HX[k]; y1 = HY[k]; seg = Math.hypot(x1 - x0, y1 - y0); }
      const f = seg > 0 ? Math.min(1, (d - fait) / seg) : 1; QX[o + i] = x0 + (x1 - x0) * f; QY[o + i] = y0 + (y1 - y0) * f;
    }
    let nx = -uy, ny = ux;
    for (i = 0; i <= N; i++) {
      const p = o + (i > 1 ? i - 2 : 0), n = o + (i < N - 1 ? i + 2 : N), tx = QX[p] - QX[n], ty = QY[p] - QY[n], l = Math.sqrt(tx * tx + ty * ty);
      if (l > 0.5) { nx = -ty / l; ny = tx / l; }
      NX[o + i] = nx; NY[o + i] = ny;
    }
  }
  function parcouru(q, s) {   // longueur du chemin gardé en mémoire : au départ, la queue pousse avec l'orbe
    const b = s * H; let x = q.x, y = q.y, l = 0;
    for (let i = 0; i < NB[s]; i++) { const k = b + (TETE[s] - i + H) % H; l += Math.hypot(HX[k] - x, HY[k] - y); x = HX[k]; y = HY[k]; }
    return l;
  }
  // Une couche : toutes les comètes en un seul tracé. demi : demi-largeur ; fin : part de la queue gardée ; debord : dépasse de la pointe
  function couche(ctx, nb, demi, fin, debord, couleur, alpha) {
    ctx.globalAlpha = alpha; ctx.fillStyle = couleur; ctx.beginPath();
    for (let j = 0; j < nb; j++) {
      const s = LISTE[j], o = s * (N + 1), w = demi * TAILLE[s], px = NY[o] * debord * TAILLE[s], py = -NX[o] * debord * TAILLE[s];
      for (let c = 0; c < 2; c++) for (let i = c ? N : 0; c ? i >= 0 : i <= N; i += c ? -1 : 1) {   // un bord à l'aller, l'autre au retour
        const f = i * fin, k = Math.min(N - 1, Math.floor(f)), r = f - k, a = o + k, m = (c ? -1 : 1) * w * PROFIL[i], g = Math.max(0, 1 - i / 4);
        const x = QX[a] + (QX[a + 1] - QX[a]) * r + (NX[a] + (NX[a + 1] - NX[a]) * r) * m + px * g, y = QY[a] + (QY[a + 1] - QY[a]) * r + (NY[a] + (NY[a + 1] - NY[a]) * r) * m + py * g;
        if (i || c) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill();
  }

  function dessiner(ctx, bs, PAS) {
    const projs = bs.projs; if (!projs || !projs.length) return;
    let nb = 0;
    for (let j = 0; j < projs.length && nb < PLACES; j++) {
      const q = projs[j]; if (q.k !== "plume") continue;
      const s = q.id % PLACES, e = q.r / 5; suivre(q, s);
      TAILLE[s] = e * (0.25 + 0.75 * lisse((q.reste * PAS) / 0.22));   // en fin de vie, l'orbe s'affine au lieu de disparaître d'un coup
      courbe(q, s, Math.max(12 * e, Math.min(38 * e, parcouru(q, s) * 1.14))); LISTE[nb++] = s;
    }
    if (!nb) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    // 1. halo lumineux flou : une lueur ronde autour de la tête, et une autre étirée le long de la queue
    const rond = BVB.halo("#ffd05e"), long = BVB.halo("#ffa62e");
    for (let j = 0; j < nb; j++) {
      const s = LISTE[j], o = s * (N + 1), k = TAILLE[s], ux = NY[o], uy = -NX[o], x = QX[o] - ux * 6 * k, y = QY[o] - uy * 6 * k, R = 26 * k;
      let serre = 0;   // orbes voisines : plus elles sont serrées, plus chaque halo baisse (la lumière du groupe reste constante)
      for (let i = 0; i < nb; i++) if (i !== j) { const a = LISTE[i] * (N + 1), d = Math.hypot(QX[a] - QX[o], QY[a] - QY[o]); if (d < 40) serre += 1 - d / 40; }
      const force = 1 / (1 + 1.3 * serre);
      ctx.globalAlpha = 0.85 * force; ctx.drawImage(rond, x - R, y - R, R * 2, R * 2);
      const m = o + 8, L = Math.hypot(QX[o] - QX[o + N], QY[o] - QY[o + N]) * 0.5 + 14 * k, vx = (QX[o] - QX[o + N]), vy = (QY[o] - QY[o + N]), v = Math.hypot(vx, vy) || 1;
      ctx.save(); ctx.transform(vx / v, vy / v, -vy / v, vx / v, QX[m], QY[m]);
      ctx.globalAlpha = 0.45 * force; ctx.drawImage(long, -L, -14 * k, L * 2, 28 * k); ctx.restore();
    }
    // 2. corps ambré puis doré, net
    couche(ctx, nb, 4.3, 1, 0.8, "#ff8a10", 0.5); couche(ctx, nb, 3.1, 0.8, 0, "#f7a823", 0.6);
    // 3. petit cœur blanc-crème, dans la tête seulement
    couche(ctx, nb, 1.5, 0.5, -1.4, "#fff3d0", 0.95);
    ctx.restore();
  }

  // --- effets ponctuels, sobres (les particules passent par le système commun)
  function depart(fx, b) { fx.anneau(b.x, b.y, b.r * 1.1, b.r * 2.3, 0.3, 2, "#ffc95a"); fx.lueur(b.x, b.y, b.r * 2.2, 0.22, "#ffb83a"); }
  function impact(fx, e) { for (let k = 0; k < 3; k++) fx.trait(e.x, e.y, (Math.random() - 0.5) * 260, (Math.random() - 0.5) * 260, 0.14, 1.4, k ? "#ffc95a" : "#fff3d0"); }
  function mur(fx, e) { fx.anneau(e.x, e.y, 2, 11, 0.18, 1.2, "#ffc95a"); }
  BVB.orbesAnge = { dessiner, depart, impact, mur };
})();
