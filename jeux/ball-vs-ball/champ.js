// Ball vs Ball : le Champ de force, une bulle de savon épaisse et élastique. Affichage seulement ; règles dans simulation.js (REGLES.champ).
// Un ennemi qui arrive l'enfonce puis la traverse ; un ennemi qui sort la tire vers l'extérieur puis s'en décroche ; elle revient en vibrant. Elle s'aplatit contre les murs.
// Rien n'est alloué pendant le rendu : tout est dans l'état d'une bille, créé une fois par BVB.champ.etat() ; les deux dégradés coniques sont créés une seule fois.
// BVB.champ.dessiner(ctx, etat, b, rayon, allumé, billes, temps, taille)   sous les billes ; taille : côté de l'arène, ou 0 sans murs (aperçu)
(() => {
  const BVB = (window.BVB = window.BVB || {}), N = 120, T = Math.PI * 2, COS = new Float32Array(N), SIN = new Float32Array(N), PAS = 1 / 240;
  for (let i = 0; i < N; i++) { COS[i] = Math.cos(i / N * T); SIN[i] = Math.sin(i / N * T); }
  const etat = () => ({ x: new Float32Array(N), v: new Float32Array(N), c: new Float32Array(N), l: new Float32Array(N), px: new Float32Array(N), py: new Float32Array(N), dedans: {}, t: -1, on: 0, allume: false, vx: 0, vy: 0 });
  const lis = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  // x : écart de la membrane par rapport au cercle ; v : sa vitesse ; c : à quel point elle est touchée (0 à 1)
  function avancer(E, b, r, ennemis, dt, taille) {
    const n = Math.min(24, Math.max(1, Math.round(dt / PAS))), h = dt / n;
    const ax = b.vx - E.vx, ay = b.vy - E.vy; E.vx = b.vx; E.vy = b.vy;
    if (Math.abs(ax) + Math.abs(ay) > 60 && E.t >= 0) for (let i = 0; i < N; i++) E.v[i] -= (COS[i] * ax + SIN[i] * ay) * 0.22;   // la bille rebondit : la membrane a de l'inertie
    for (let p = 0; p < n; p++) {
      let g = E.x[N - 1]; const x0 = E.x[0];
      for (let i = 0; i < N; i++) { const x = E.x[i], d = i === N - 1 ? x0 : E.x[i + 1]; E.v[i] += (-430 * x + 21000 * (g + d - 2 * x) - 8.5 * E.v[i]) * h; g = x; }
      for (let i = 0; i < N; i++) { E.x[i] += E.v[i] * h; E.c[i] *= 1 - 5 * h; }
      for (const w of ennemis) {
        if (w === b || w.elimine || w.pv <= 0 || w.proprio === b.proprio && w.proprio != null) continue;
        const dx = w.x - b.x, dy = w.y - b.y, d = Math.hypot(dx, dy), R = w.r + 7, k = w.place; let dedans = E.dedans[k];
        if (dedans === undefined) dedans = E.dedans[k] = d < r;
        if (!dedans && d < r + 2) dedans = E.dedans[k] = true; else if (dedans && d > r + w.r * 0.5) dedans = E.dedans[k] = false;
        if (d > r + R + 30) continue;
        const ux = dx / (d || 1), uy = dy / (d || 1);
        for (let i = 0; i < N; i++) {
          const co = COS[i] * ux + SIN[i] * uy, si = COS[i] * uy - SIN[i] * ux, q = R * R - d * d * si * si; if (q <= 0) continue;
          const s = Math.sqrt(q), loin = d * co + s, pres = d * co - s; if (loin <= 0) continue;
          const but = dedans ? loin - r : Math.max(b.r + 9, pres) - r, e = but - E.x[i];
          if (dedans ? e > 0 : e < 0 && co > 0) { const m = e * Math.min(1, h * 34); E.x[i] += m; E.v[i] = E.v[i] * 0.9 + m / h * 0.1; E.c[i] = Math.min(1, E.c[i] + 12 * h); }
        }
      }
      if (taille) for (let i = 0; i < N; i++) {   // les murs : elle s'aplatit dessus
        const mx = COS[i] > 0.02 ? (taille - 3 - b.x) / COS[i] : COS[i] < -0.02 ? (3 - b.x) / COS[i] : 9999, my = SIN[i] > 0.02 ? (taille - 3 - b.y) / SIN[i] : SIN[i] < -0.02 ? (3 - b.y) / SIN[i] : 9999, m = Math.min(mx, my) - r;
        if (E.x[i] > m) { E.x[i] = m; if (E.v[i] > 0) E.v[i] *= -0.2; }
      }
    }
  }
  function chemin(ctx, E) {   // courbe lisse par les milieux
    ctx.beginPath(); ctx.moveTo((E.px[N - 1] + E.px[0]) / 2, (E.py[N - 1] + E.py[0]) / 2);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; ctx.quadraticCurveTo(E.px[i], E.py[i], (E.px[i] + E.px[j]) / 2, (E.py[i] + E.py[j]) / 2); } ctx.closePath();
  }
  function bout(ctx, E, i0, n) { ctx.beginPath(); for (let k = 0; k <= n; k++) { const i = ((i0 + k) % N + N) % N; k ? ctx.lineTo(E.px[i], E.py[i]) : ctx.moveTo(E.px[i], E.py[i]); } ctx.stroke(); }
  function dessiner(ctx, E, b, r, on, ennemis, temps, taille) {
    const dt = E.t < 0 ? 0 : Math.min(0.1, Math.max(0, temps - E.t));
    if (on && !E.allume && E.t >= 0) for (let i = 0; i < N; i++) E.v[i] += 240;   // il s'allume : la bulle gonfle d'un coup
    E.allume = on; E.on += ((on ? 1 : 0) - E.on) * Math.min(1, dt * (on ? 9 : 5)); if (dt > 0) avancer(E, b, r, ennemis, dt, taille); E.t = temps;
    const o = E.on, u = b.r / 48, K = 0.9 + 0.1 * o;
    for (let i = 0; i < N; i++) E.l[i] = E.x[i];
    for (let p = 0; p < 4; p++) { let g = E.l[N - 1]; const l0 = E.l[0]; for (let i = 0; i < N; i++) { const x = E.l[i], d = i === N - 1 ? l0 : E.l[i + 1]; E.l[i] = x * 0.5 + (g + d) * 0.25; g = x; } }   // formes arrondies, sans coin
    for (let i = 0; i < N; i++) { const q = (r + E.l[i]) * K; E.px[i] = b.x + COS[i] * q; E.py[i] = b.y + SIN[i] * q; }
    ctx.save(); ctx.lineJoin = ctx.lineCap = "round"; bulle(ctx, E, b, r, u, o, K, temps, ctx.globalAlpha); ctx.restore();
  }
  let CONE = null, CONE2 = null;
  const cones = (ctx) => { if (CONE) return; if (!ctx.createConicGradient) { CONE = "#b99bff"; CONE2 = "rgba(250,242,255,.35)"; return; }   // vieux navigateurs
    CONE = ctx.createConicGradient(0, 0, 0); CONE2 = ctx.createConicGradient(0, 0, 0);
    [[0, "#b58cff"], [0.12, "#e58fd8"], [0.25, "#a98bff"], [0.4, "#7fc9d6"], [0.52, "#b79bff"], [0.64, "#f0a6e0"], [0.76, "#b9a8ff"], [0.88, "#86cfd2"], [1, "#b58cff"]].forEach(([p, c]) => CONE.addColorStop(p, c));
    [[0, "rgba(255,255,255,0)"], [0.06, "rgba(240,225,255,.35)"], [0.15, "rgba(255,255,255,0)"], [0.52, "rgba(255,255,255,0)"], [0.625, "rgba(250,242,255,1)"], [0.73, "rgba(255,255,255,0)"], [1, "rgba(255,255,255,0)"]].forEach(([p, c]) => CONE2.addColorStop(p, c)); };
  const contact = (ctx, E, u, g0, o) => { ctx.strokeStyle = "#f6efff"; for (let i = 0; i < N; i += 2) if (E.c[i] > 0.05) { ctx.globalAlpha = g0 * E.c[i] * (0.3 + 0.5 * o); ctx.lineWidth = (1.5 + 2.6 * E.c[i]) * u; bout(ctx, E, i, 2); } };
  function bulle(ctx, E, b, r, u, o, K, temps, g0) {   // o : 0 éteint, 1 allumé
    cones(ctx); const tour = temps * 0.25; chemin(ctx, E); ctx.save(); ctx.clip(); ctx.globalAlpha = g0 * (0.3 + 0.7 * o); ctx.fillStyle = "rgba(120,100,200,.13)"; ctx.fill();
    ctx.translate(b.x, b.y); ctx.rotate(tour); ctx.strokeStyle = CONE; const c = Math.cos(tour), s = Math.sin(tour);
    ctx.beginPath(); for (let i = 0; i < N; i++) { const x = E.px[i] - b.x, y = E.py[i] - b.y; ctx[i ? "lineTo" : "moveTo"](x * c + y * s, -x * s + y * c); } ctx.closePath(); for (let k = 0; k < 9; k++) { ctx.globalAlpha = g0 * 0.1 * (0.3 + 0.7 * o); ctx.lineWidth = (62 - k * 6.6) * u; ctx.stroke(); }
    ctx.restore(); ctx.save(); ctx.translate(b.x, b.y); ctx.strokeStyle = CONE2;   // grand reflet doux, dans l'épaisseur
    for (let k = 0; k < 6; k++) { ctx.globalAlpha = g0 * 0.13 * (0.3 + 0.7 * o); ctx.lineWidth = (17 - k * 2.6) * u; ctx.beginPath(); for (let i = 0; i <= N; i++) { const j = i % N, q = K * (r * 0.86 + E.l[j] * 0.92); ctx[i ? "lineTo" : "moveTo"](COS[j] * q, SIN[j] * q); } ctx.stroke(); }
    ctx.restore(); ctx.save(); ctx.translate(b.x, b.y); ctx.beginPath(); for (let i = 0; i < N; i++) ctx[i ? "lineTo" : "moveTo"](E.px[i] - b.x, E.py[i] - b.y); ctx.closePath(); ctx.globalAlpha = g0 * (0.35 + 0.65 * o); ctx.strokeStyle = CONE; ctx.lineWidth = 3 * u; ctx.stroke(); ctx.restore(); contact(ctx, E, u, g0, o);
  }
  BVB.champ = { etat, dessiner };
})();
