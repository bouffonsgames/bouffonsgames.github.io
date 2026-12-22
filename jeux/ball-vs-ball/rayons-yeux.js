// Ball vs Ball : rayons courbés des yeux de l'Ange (niveaux 2 et 3), Canvas 2D, affichage seulement.
// Une seule courbe de Bézier quadratique par cible, échantillonnée dans des tampons fixes : toutes les couches la suivent.
// Rien n'est alloué pendant le rendu. La simulation décide seule qui est touché (b.liensActifs).
(() => {
  const BVB = (window.BVB = window.BVB || {});
  const N = 24, PX = new Float32Array(N + 1), PY = new Float32Array(N + 1), NX = new Float32Array(N + 1), NY = new Float32Array(N + 1), EP = new Float32Array(N + 1);
  const TAU = Math.PI * 2, OEIL = [0, 0];
  const fract = (x) => x - Math.floor(x), lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  let ax = 0, ay = 0, cx = 0, cy = 0, bx = 0, by = 0;   // œil, point de contrôle, point d'impact

  // Ruban plein le long de la courbe : demi-largeur variable (affiné vers la cible)
  function ruban(ctx, demi, couleur, alpha) {
    ctx.globalAlpha = alpha; ctx.fillStyle = couleur; ctx.beginPath();
    for (let i = 0; i <= N; i++) { const w = demi * EP[i], x = PX[i] + NX[i] * w, y = PY[i] + NY[i] * w; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    for (let i = N; i >= 0; i--) { const w = demi * EP[i]; ctx.lineTo(PX[i] - NX[i] * w, PY[i] - NY[i] * w); }
    ctx.closePath(); ctx.fill();
  }
  const bez = (a, c, b, t) => { const u = 1 - t; return u * u * a + 2 * u * t * c + t * t * b; };
  function halo(ctx, couleur, x, y, l, h) { ctx.drawImage(BVB.halo(couleur), x - l / 2, y - h / 2, l, h); }

  function rayon(ctx, w, graine, e, k, temps) {
    let dx = w.x - ax, dy = w.y - ay, L = Math.sqrt(dx * dx + dy * dy) || 1;
    // toujours courbé du même côté pour une cible donnée, d'une amplitude qui respire (jamais droit, jamais en zigzag)
    const sens = Math.sin(graine * 12.9898) < 0 ? -1 : 1;
    const amp = sens * Math.min(95, L * 0.34) * (0.95 + 0.42 * Math.sin(temps * 1.7 + graine) + 0.16 * Math.sin(temps * 2.9 + graine * 2.3));
    const pli = 0.5 + 0.08 * Math.sin(temps * 1.1 + graine * 1.7);
    cx = ax + dx * pli - (dy / L) * amp; cy = ay + dy * pli + (dx / L) * amp;
    // arrivée : sur le bord de la bille, dans l'axe de la courbe
    dx = w.x - cx; dy = w.y - cy; L = Math.sqrt(dx * dx + dy * dy) || 1;
    bx = w.x - (dx / L) * w.r * 0.94; by = w.y - (dy / L) * w.r * 0.94;
    const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t;
      PX[i] = bez(ax, cx, bx, t); PY[i] = bez(ay, cy, by, t);
      const tx = u * (cx - ax) + t * (bx - cx), ty = u * (cy - ay) + t * (by - cy), l = Math.sqrt(tx * tx + ty * ty) || 1;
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
        const t = i / N, o = Math.sin(t * tours - temps * 6 + graine * 2 + 1.6) * 8.5 * e * Math.sin(t * Math.PI);
        const x = PX[i] + NX[i] * o, y = PY[i] + NY[i] * o; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
      // impulsions de l'œil vers la cible
      ctx.strokeStyle = "#fffaea";
      for (let j = 0; j < 3; j++) {
        const t = fract(temps * 0.95 + j / 3 + graine * 0.37), f = Math.min(1, t / 0.1, (1 - t) / 0.1) * k, t0 = Math.max(0, t - 22 / Math.max(60, long)), tm = (t + t0) / 2;
        const x = bez(ax, cx, bx, t), y = bez(ay, cy, by, t);
        ctx.globalAlpha = 0.95 * f; ctx.lineWidth = 2.8 * e; ctx.beginPath();
        ctx.moveTo(bez(ax, cx, bx, t0), bez(ay, cy, by, t0)); ctx.lineTo(bez(ax, cx, bx, tm), bez(ay, cy, by, tm)); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = 0.75 * f; halo(ctx, "#ffd76a", x, y, 24 * e, 24 * e);
      }
    }
    // départ : petit éclat sur l'œil
    const p = 1 + 0.15 * Math.sin(temps * 11 + graine);
    ctx.globalAlpha = 0.55 * k; halo(ctx, "#ffd76a", ax, ay, 24 * e * p, 24 * e * p);
    ctx.globalAlpha = 0.6 * k; halo(ctx, "#fff2b0", ax, ay, 40 * e * p, 5 * e); halo(ctx, "#fff2b0", ax, ay, 5 * e, 26 * e * p);
    // arrivée : point chaud et micro-étincelles qui rebondissent (dessinées, sans particules)
    const q = 1 + 0.2 * Math.sin(temps * 17 + graine * 2);
    ctx.globalAlpha = 0.7 * k; halo(ctx, "#ffae3a", bx, by, 26 * e * q, 26 * e * q);
    ctx.globalAlpha = 0.9 * k; halo(ctx, "#fff3d0", bx, by, 10 * e * q, 10 * e * q);
    const retour = Math.atan2(cy - by, cx - bx);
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
    for (let i = 0; i < liens.length; i++) {
      const pl = liens[i], w = bs[pl]; if (!w) continue;
      let k = 1;
      if (st) {
        const vu = temps - st.oeilVu[pl]; st.oeilVu[pl] = temps;
        const neuf = !(vu >= 0 && vu < 0.15), avant = neuf ? -1 : st.oeilDe[pl];
        let choix = 0;
        if (niv === 3) {   // l'œil le plus proche de la cible, sans hésiter entre deux
          let mieux = Infinity;
          for (let o = 0; o < 4; o++) { BVB.ange.oeil(b, st, o, temps, w, OEIL); const d = Math.hypot(w.x - OEIL[0], w.y - OEIL[1]) - (o === avant ? b.r * 0.35 : 0); if (d < mieux) { mieux = d; choix = o; } }
        }
        if (choix !== avant) { st.oeilDe[pl] = choix; st.oeilT[pl] = temps; }
        k = lisse((temps - st.oeilT[pl]) / 0.14 + 0.15);
        BVB.ange.oeil(b, st, choix, temps, bs[liens[0]], OEIL); ax = OEIL[0]; ay = OEIL[1];
      } else { ax = b.x; ay = b.y - b.r * 1.27; }
      rayon(ctx, w, pl * 2.399 + b.place * 0.7 + 0.5, e, k, temps);
    }
    ctx.restore();
  }
  BVB.rayonsYeux = { dessiner };
})();
