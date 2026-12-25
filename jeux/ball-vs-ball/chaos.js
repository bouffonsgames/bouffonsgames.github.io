// Ball vs Ball : le Pendule du chaos. Des bras articulés vissés à une plaque qui tourne autour de la bille, et une masse à pointes au bout. Affichage seulement ; règles dans simulation.js (REGLES.chaos, majPendule).
// Pièces peintes par outils/bvb_chaos_pieces.py, dans sprites/chaos/ (6 pixels par unité). Tout est dessiné sous les billes. Rien n'est alloué pendant le rendu.
// BVB.chaos.dessiner(ctx, b, etat, temps, taille)   etat = BVB.chaos.etat(b) ; taille : agrandissement de Démesure
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/chaos/", VERSION = 1, NT = 26, U = 6, I = { socle: [], coude: [], masse: [], bras1: null, bras2: null, pointes: null };
  const TRAINEES = ["#ff7a84", "#7cc0ff", "#6ee3a4", "#ffd878"]; let reste = 15, lance = false;
  const image = (nom, f) => { const i = new Image(); i.onload = () => { f(i); reste--; }; i.src = `${DOSSIER}${nom}.webp?v=${VERSION}`; };
  function pret() {
    if (!lance) { lance = true; for (let p = 0; p < 4; p++) for (const n of ["socle", "coude", "masse"]) image(n + p, (i) => { I[n][p] = i; }); for (const n of ["bras1", "bras2", "pointes"]) image(n, (i) => { I[n] = i; }); }
    return !reste;
  }
  const etat = (b) => { if (b.pendules) pret(); return (b.pendules || []).map(() => ({ x: new Float32Array(NT), y: new Float32Array(NT), n: 0, t: -1 })); };   // le chemin récent de chaque masse
  function trainee(ctx, E, k) {   // quatre rubans pointus l'un sur l'autre
    for (let q = 0; q < 4; q++) {
      const m = Math.floor(E.n * (1 - q * 0.23)); if (m < 4) break; ctx.globalAlpha = 0.13; ctx.beginPath();
      for (let s = 0; s < 2; s++) for (let u = 0; u < m; u++) {
        const i = s ? m - 1 - u : u, A = Math.max(0, i - 1), B = Math.min(m - 1, i + 1), dx = E.x[B] - E.x[A], dy = E.y[B] - E.y[A], d = Math.sqrt(dx * dx + dy * dy) || 1, w = 17 * k * (1 - i / (m - 1)) * (s ? -1 : 1);
        if (!s && !u) ctx.moveTo(E.x[i] - dy / d * w, E.y[i] + dx / d * w); else ctx.lineTo(E.x[i] - dy / d * w, E.y[i] + dx / d * w);
      }
      ctx.closePath(); ctx.fill();
    }
  }
  function poutre(ctx, img, long, x, y, a, debut, fin, k) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.translate(debut, 0); ctx.scale((fin - debut) / long, k * (Math.cos(a) < 0 ? -1 : 1)); ctx.drawImage(img, -8, -14, img.width / U, 28); ctx.restore(); }
  function dessiner(ctx, b, Es, temps, taille) {
    if (!pret()) return;
    const p = b.place % 4, r = b.r / 48, k = 1 + (taille - 1) * 0.4; ctx.save(); ctx.imageSmoothingQuality = "high";
    for (let q = b.pendules.length - 1; q >= 0; q--) {
      const c = b.pendules[q], E = Es[q], n = c.L.length, mx = b.x + c.x[n - 1], my = b.y + c.y[n - 1];
      if (temps < E.t) E.n = 0;
      if (temps - E.t > 1 / 75 || temps < E.t) { E.t = temps; for (let i = NT - 1; i > 0; i--) { E.x[i] = E.x[i - 1]; E.y[i] = E.y[i - 1]; } E.x[0] = mx; E.y[0] = my; E.n = Math.min(NT, E.n + 1); }
      ctx.save(); ctx.fillStyle = TRAINEES[p]; trainee(ctx, E, taille); ctx.restore();
      const a0 = Math.atan2(c.y[0], c.x[0]);
      poutre(ctx, I.bras1, 40, b.x, b.y, a0, b.r + 14 * r, Math.sqrt(c.x[0] * c.x[0] + c.y[0] * c.y[0]), k);
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a0); ctx.scale(r, r * (Math.cos(a0) < 0 ? -1 : 1)); ctx.drawImage(I.socle[p], 34, -30, 40, 60); ctx.restore();
      let a = a0;
      for (let i = 1; i < n; i++) { const dx = c.x[i] - c.x[i - 1], dy = c.y[i] - c.y[i - 1]; a = Math.atan2(dy, dx); poutre(ctx, I.bras2, 58, b.x + c.x[i - 1], b.y + c.y[i - 1], a, 6 * k, Math.sqrt(dx * dx + dy * dy), k); }
      ctx.save(); ctx.translate(mx, my); ctx.scale(taille, taille); ctx.save(); ctx.rotate(a); ctx.drawImage(I.pointes, -34, -34, 68, 68); ctx.restore(); ctx.drawImage(I.masse[p], -24, -24, 48, 48); ctx.restore();
      for (let i = 0; i < n - 1; i++) ctx.drawImage(I.coude[p], b.x + c.x[i] - 18 * k, b.y + c.y[i] - 18 * k, 36 * k, 36 * k);
    }
    ctx.restore();
  }
  BVB.chaos = { pret, etat, dessiner };
})();
