// Ball vs Ball : rayons courbés des yeux de l'Ange (niveaux 2 et 3), Canvas 2D, affichage seulement.
// Le rayon sort tout droit dans l'axe de l'œil, puis se courbe vers la cible en ondulant doucement. Un seul tracé par cible,
// échantillonné dans des tampons fixes : toutes les couches le suivent.
// Rien n'est alloué pendant le rendu. La simulation décide seule qui est touché (b.liensActifs).
(() => {
  const BVB = (window.BVB = window.BVB || {});
  const N = 40, PX = new Float32Array(N + 1), PY = new Float32Array(N + 1), NX = new Float32Array(N + 1), NY = new Float32Array(N + 1), EP = new Float32Array(N + 1);
  const TAU = Math.PI * 2, OEIL = [0, 0];
  const fract = (x) => x - Math.floor(x), lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  let ax = 0, ay = 0, dirX = 0, dirY = 0, bx = 0, by = 0;   // œil, axe de sortie, point d'impact

  // Ruban plein le long de la courbe : demi-largeur variable (affiné vers la cible)
  function ruban(ctx, demi, couleur, alpha) {
    ctx.globalAlpha = alpha; ctx.fillStyle = couleur; ctx.beginPath();
    for (let i = 0; i <= N; i++) { const w = demi * EP[i], x = PX[i] + NX[i] * w, y = PY[i] + NY[i] * w; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    for (let i = N; i >= 0; i--) { const w = demi * EP[i]; ctx.lineTo(PX[i] - NX[i] * w, PY[i] - NY[i] * w); }
    ctx.closePath(); ctx.fill();
  }
  const cub = (a, c, d, b, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * c + 3 * u * t * t * d + t * t * t * b; };
  const lire = (P, t) => { const f = Math.max(0, Math.min(1, t)) * N, i = Math.min(N - 1, Math.floor(f)); return P[i] + (P[i + 1] - P[i]) * (f - i); };
  function halo(ctx, couleur, x, y, l, h) { ctx.drawImage(BVB.halo(couleur), x - l / 2, y - h / 2, l, h); }

  function rayon(ctx, w, graine, e, k, temps, rb, cote) {   // rb : rayon de l'Ange ; cote : côté par lequel on le contourne
    let dx = w.x - ax, dy = w.y - ay, D = Math.sqrt(dx * dx + dy * dy) || 1;
    const libre = Math.max(0, D - w.r), face = (dx * dirX + dy * dirY) / D, av = Math.max(0, face), droit = Math.min(22 + 53 * av * av, libre * 0.38);
    const sx = ax + dirX * droit, sy = ay + dirY * droit;   // fin de la partie droite
    dx = w.x - sx; dy = w.y - sy; const reste = Math.sqrt(dx * dx + dy * dy) || 1;
    // la courbe quitte la partie droite sans cassure ; cible derrière l'œil : virage court, et la courbe contourne la bille de l'Ange
    const h = Math.min(45 + 60 * av, Math.max(6, reste - w.r) * 0.4), detour = cote * rb * 1.75 * lisse((0.15 - face) / 1.05), c1x = sx + dirX * h, c1y = sy + dirY * h;
    dx = w.x - c1x; dy = w.y - c1y; D = Math.sqrt(dx * dx + dy * dy) || 1;
    if (D < w.r * 0.5) { dx = w.x - ax; dy = w.y - ay; D = Math.sqrt(dx * dx + dy * dy) || 1; }
    dx /= D; dy /= D; bx = w.x - dx * w.r * 0.94; by = w.y - dy * w.r * 0.94;   // arrivée : sur le bord de la bille
    const h2 = Math.max(4, reste - w.r) * 0.3, c2x = bx - dx * h2, c2y = by - dy * h2;
    const long = droit + Math.sqrt((bx - sx) * (bx - sx) + (by - sy) * (by - sy));
    const ns = Math.max(3, Math.min(N >> 1, Math.round((N * droit) / Math.max(1, long)))), onde = Math.min(17, Math.max(0, long - droit) * 0.105), sens = Math.sin(graine * 12.9898) < 0 ? -1 : 1;
    for (let i = 0; i <= N; i++) {
      if (i <= ns) { PX[i] = ax + (sx - ax) * (i / ns); PY[i] = ay + (sy - ay) * (i / ns); }
      else {   // courbe + ondulation lente, nulle au départ et à l'arrivée
        const t = (i - ns) / (N - ns), u = 1 - t, x = cub(sx, c1x, c2x, bx, t), y = cub(sy, c1y, c2y, by, t);
        let tx = u * u * (c1x - sx) + 2 * u * t * (c2x - c1x) + t * t * (bx - c2x), ty = u * u * (c1y - sy) + 2 * u * t * (c2y - c1y) + t * t * (by - c2y);
        const l = Math.sqrt(tx * tx + ty * ty) || 1;
        const o = onde * sens * lisse(t / 0.3) * lisse((1 - t) / 0.25) * Math.sin(t * TAU * 1.15 - 0.5 + 0.75 * Math.sin(temps * 2.1 + graine)) * (1 + 0.2 * Math.sin(temps * 3.3 + graine * 2.3));
        const d = detour * lisse(t / 0.55) * lisse((1 - t) / 0.6);
        PX[i] = x - (ty / l) * o - dirY * d; PY[i] = y + (tx / l) * o + dirX * d;
      }
    }
    for (let i = 0; i <= N; i++) {
      const p = i > 0 ? i - 1 : 0, q = i < N ? i + 1 : N, tx = PX[q] - PX[p], ty = PY[q] - PY[p], l = Math.sqrt(tx * tx + ty * ty) || 1, t = i / N;
      NX[i] = -ty / l; NY[i] = tx / l;
      EP[i] = (0.5 + 0.5 * lisse(t / 0.14)) * (1 - 0.55 * lisse((t - 0.6) / 0.4));
    }
    if (long > 6) {
      const pouls = 1 + 0.13 * Math.sin(temps * 9 + graine) + 0.05 * Math.sin(temps * 23 + graine * 3);
      // 1. halo doré très doux (trois rubans emboîtés : environ 0,15 au centre)
      ruban(ctx, 17 * e, "#ffa41e", 0.04 * k); ruban(ctx, 12 * e, "#ffae2c", 0.05 * k); ruban(ctx, 8 * e, "#ffb83a", 0.07 * k);
      // 2. gaine ambrée puis dorée
      ruban(ctx, 5.2 * e * pouls, "#ff8a10", 0.45 * k); ruban(ctx, 3.3 * e * pouls, "#f5a01e", 0.5 * k);
      // 3. cœur blanc-crème, fin et net
      ruban(ctx, 1.2 * e, "#fff3d0", 0.95 * k);
      // 4. filament doré qui s'enroule autour de la courbe
      ctx.globalAlpha = 0.7 * k; ctx.strokeStyle = "#ffd76a"; ctx.lineWidth = 1.1 * e; ctx.beginPath();
      const tours = Math.max(1.5, long / 90) * TAU;
      for (let i = 0; i <= N; i++) {
        const t = i / N, o = Math.sin(t * tours - temps * 6 + graine * 2 + 1.6) * 6 * e * Math.sin(t * Math.PI);
        const x = PX[i] + NX[i] * o, y = PY[i] + NY[i] * o; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
      // impulsions de l'œil vers la cible
      ctx.strokeStyle = "#fffaea";
      for (let j = 0; j < 3; j++) {
        const t = fract(temps * 0.95 + j / 3 + graine * 0.37), f = Math.min(1, t / 0.1, (1 - t) / 0.1) * k, t0 = Math.max(0, t - 22 / Math.max(60, long)), tm = (t + t0) / 2;
        const x = lire(PX, t), y = lire(PY, t);
        ctx.globalAlpha = 0.95 * f; ctx.lineWidth = 2.8 * e; ctx.beginPath();
        ctx.moveTo(lire(PX, t0), lire(PY, t0)); ctx.lineTo(lire(PX, tm), lire(PY, tm)); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = 0.75 * f; halo(ctx, "#ffd76a", x, y, 24 * e, 24 * e);
      }
    }
    // départ : petit éclat sur l'œil
    const p = 1 + 0.15 * Math.sin(temps * 11 + graine);
    ctx.globalAlpha = 0.4 * k; halo(ctx, "#ffd76a", ax, ay, 15 * e * p, 15 * e * p);
    ctx.globalAlpha = 0.6 * k; halo(ctx, "#fff2b0", ax, ay, 30 * e * p, 4 * e);
    // arrivée : point chaud et micro-étincelles qui rebondissent (dessinées, sans particules)
    const q = 1 + 0.2 * Math.sin(temps * 17 + graine * 2);
    ctx.globalAlpha = 0.7 * k; halo(ctx, "#ffae3a", bx, by, 26 * e * q, 26 * e * q);
    ctx.globalAlpha = 0.9 * k; halo(ctx, "#fff3d0", bx, by, 10 * e * q, 10 * e * q);
    const retour = Math.atan2(PY[N - 3] - by, PX[N - 3] - bx);
    ctx.lineWidth = 1.3 * e;
    for (let j = 0; j < 6; j++) {
      const ph = temps * (2.1 + j * 0.23) + j * 0.41 + graine, tir = Math.floor(ph), v = ph - tir, h = fract(Math.sin((tir + j * 7.3) * 78.233 + graine) * 43758.5453);
      const an = retour + (h - 0.5) * 2.5, c = Math.cos(an), s = Math.sin(an), d = (4 + (12 + 12 * h) * Math.sqrt(v)) * e, l = 5 * (1 - v) * e;
      ctx.globalAlpha = (1 - v) * 0.9 * k; ctx.strokeStyle = j % 2 ? "#ffd76a" : "#fff6dc";
      ctx.beginPath(); ctx.moveTo(bx + c * d, by + s * d); ctx.lineTo(bx + c * (d + l), by + s * (d + l)); ctx.stroke();
    }
  }

  // Tous les rayons d'un Ange, par-dessus les billes mais jamais sur sa propre photo. st : état d'affichage (ange.js), ou null.
  function dessiner(ctx, b, st, niv, bs, e, temps) {
    const liens = b.liensActifs; if (!liens || !liens.length || !BVB.halo) return;
    ctx.save(); ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4);
    ctx.arc(b.x + (st ? st.ox * b.r : 0), b.y + (st ? st.oy * b.r : 0), b.r + 1, 0, TAU); ctx.clip("evenodd");
    ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; ctx.lineJoin = "round";
    const premier = bs[liens[0]];
    if (st && premier) {   // les yeux au repos regardent eux aussi la première cible
      const vx = premier.x - b.x, vy = premier.y - b.y, vd = Math.sqrt(vx * vx + vy * vy) || 1;
      st.lienVu = temps; for (let o = 0; o < 4; o++) { st.viseX[o] = vx / vd; st.viseY[o] = vy / vd; }
    }
    for (let i = 0; i < liens.length; i++) {
      const pl = liens[i], w = bs[pl]; if (!w) continue;
      let k = 1;
      if (st) {
        const vu = temps - st.oeilVu[pl]; st.oeilVu[pl] = temps;
        const neuf = !(vu >= 0 && vu < 0.15), avant = neuf ? -1 : st.oeilDe[pl];
        let choix = 0;
        if (niv === 3) {   // l'œil le plus proche de la cible, sans hésiter entre deux
          let mieux = Infinity;
          for (let o = 0; o < 4; o++) { BVB.ange.oeil(b, st, o, temps, OEIL); const d = Math.hypot(w.x - OEIL[0], w.y - OEIL[1]) - (o === avant ? b.r * 0.35 : 0); if (d < mieux) { mieux = d; choix = o; } }
        }
        if (choix !== avant) { st.oeilDe[pl] = choix; st.oeilT[pl] = temps; }
        k = lisse((temps - st.oeilT[pl]) / 0.14 + 0.15);
        BVB.ange.oeil(b, st, choix, temps, OEIL); ax = OEIL[0]; ay = OEIL[1];
        const vx = w.x - ax, vy = w.y - ay, vd = Math.sqrt(vx * vx + vy * vy) || 1;   // cet œil est actif : il dore, grossit et regarde sa cible
        st.oeilTir[choix] = temps; st.viseX[choix] = vx / vd; st.viseY[choix] = vy / vd;
      } else { ax = b.x; ay = b.y - b.r * 1.27; }
      dirX = ax - b.x; dirY = ay - b.y; const ld = Math.sqrt(dirX * dirX + dirY * dirY) || 1; dirX /= ld; dirY /= ld;   // l'œil regarde vers l'extérieur
      // côté du détour (seulement si la cible est derrière l'œil) : il ne change que si elle passe franchement de l'autre côté
      const cr = (dirX * (w.y - b.y) - dirY * (w.x - b.x)) / (Math.hypot(w.x - b.x, w.y - b.y) || 1);
      let cote = cr < 0 ? -1 : 1;
      if (st) { if (!st.oeilCote[pl] || Math.abs(cr) > 0.3) st.oeilCote[pl] = cote; cote = st.oeilCote[pl]; }
      rayon(ctx, w, pl * 2.399 + b.place * 0.7 + 0.5, e, k, temps, b.r, cote);
    }
    ctx.restore();
  }
  BVB.rayonsYeux = { dessiner };
})();
