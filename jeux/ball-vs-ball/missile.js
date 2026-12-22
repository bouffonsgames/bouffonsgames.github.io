// Ball vs Ball : la Tête chercheuse en sprites (affichage seulement). Pièces découpées par outils/bvb_missile_sprites.py.
// BVB.missile.lanceur(ctx, b, ang, recul, place, niv, charge)   lance-missiles collé à la bille ; charge (0 à 1) : le missile suivant arrive sur le rail
// BVB.missile.voler(ctx, x, y, ang, place, temps, e)            missile en vol, avec sa flamme
// BVB.missile.trainee(ctx, q)                                   traînée lissée, qui suit le chemin vraiment parcouru
// Rien n'est alloué pendant le rendu.
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/missile/", VERSION = 1, IM = {}, LANCEURS = [], MISSILES = [];
  const FOND = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d"];   // couleurs des joueurs (COULEURS du jeu)
  // Repères en pixels du dessin. Lanceur : 16 px = 1 unité (bille de 48). Missile : 20 px = 1 unité, centré sur (CX, CY) de son cadre.
  const LL = 700, LH = 464, CREUX = 45, AXE = 232, CULASSE = 300, ML = 650, MH = 336, CX = 332, CY = 168;
  const TAILLE = [0.92, 0.82, 0.72], POSE = 31.5, ME = 0.92;   // taille du lanceur selon le niveau ; place du missile sur le rail
  const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  let reste = 4, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of ["lanceur", "lanceur_couleur", "missile", "missile_couleur"]) { const i = new Image(); i.onload = () => { if (!--reste) composer(); }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  function composer() {   // une fois au chargement : une version par couleur de joueur
    for (const coul of FOND) for (const [n, liste] of [["lanceur", LANCEURS], ["missile", MISSILES]]) {
      const im = IM[n + "_couleur"], t = document.createElement("canvas"), c = document.createElement("canvas"); t.width = c.width = im.width; t.height = c.height = im.height;
      const g = t.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0);
      const h = c.getContext("2d"); h.drawImage(IM[n], 0, 0); h.drawImage(t, 0, 0); liste.push(c);
    }
  }
  const pret = () => { charger(); return MISSILES.length === 4; };
  function lanceur(ctx, b, ang, recul, place, niv, charge) {
    const k = (TAILLE[niv - 1] * b.r) / 48, r = recul > 0 ? Math.sin(recul * Math.PI) * 3 : 0;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.translate(b.r - 1 - r * k, 0); ctx.scale(k, k);
    ctx.drawImage(LANCEURS[place % 4], -CREUX / 16, -AXE / 16, LL / 16, LH / 16);
    const p = lisse((charge - 0.4) / 0.35);   // le missile suivant sort de la culasse et avance sur le rail
    if (p > 0) {
      if (p < 1) { ctx.beginPath(); ctx.rect((CULASSE - CREUX) / 16, -20, 80, 40); ctx.clip(); }
      ctx.translate(POSE - (1 - p) * 30, 0); ctx.scale(ME, ME); ctx.drawImage(MISSILES[place % 4], -CX / 20, -CY / 20, ML / 20, MH / 20);
    }
    ctx.restore();
  }
  // Flamme du réacteur : trois gouttes emboîtées et un halo doux. Le tremblement vient du temps, pas du hasard.
  function flamme(ctx, coul, a, l, w) { ctx.globalAlpha = a; ctx.fillStyle = coul; ctx.beginPath(); ctx.moveTo(-15, -w); ctx.quadraticCurveTo(-15 - l * 0.35, -w * 1.05, -15 - l, 0); ctx.quadraticCurveTo(-15 - l * 0.35, w * 1.05, -15, w); ctx.closePath(); ctx.fill(); }
  function voler(ctx, x, y, ang, place, temps, e = 1) {
    const f = 1 + 0.16 * Math.sin(temps * 47 + x * 0.05) + 0.1 * Math.sin(temps * 83 + y * 0.07), h = BVB.halo("#ffa62e");
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(e * ME, e * ME);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.7; ctx.drawImage(h, -36, -15, 34, 30);
    flamme(ctx, "#ff7a18", 0.55, 21 * f, 3.6); flamme(ctx, "#ffb52e", 0.7, 14 * f, 2.6); flamme(ctx, "#fff3d0", 0.95, 7.5 * f, 1.5);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.drawImage(MISSILES[place % 4], -CX / 20, -CY / 20, ML / 20, MH / 20);
    ctx.restore();
  }
  // Traînée : chemin de chaque missile gardé dans des tampons fixes, dessiné en rubans qui s'affinent
  const PLACES = 64, H = 16, PAS_H = 6, HX = new Float32Array(PLACES * H), HY = new Float32Array(PLACES * H), QUI = new Int32Array(PLACES).fill(-1), NB = new Uint8Array(PLACES), TETE = new Uint8Array(PLACES);
  const X = new Float32Array(H + 1), Y = new Float32Array(H + 1), NX = new Float32Array(H + 1), NY = new Float32Array(H + 1);
  function ruban(ctx, n, w, coul, a) {
    ctx.globalAlpha = a; ctx.fillStyle = coul; ctx.beginPath();
    for (let i = 0; i < n; i++) { const d = w * (1 - i / (n - 1)); if (i) ctx.lineTo(X[i] + NX[i] * d, Y[i] + NY[i] * d); else ctx.moveTo(X[i] + NX[i] * d, Y[i] + NY[i] * d); }
    for (let i = n - 1; i >= 0; i--) { const d = w * (1 - i / (n - 1)); ctx.lineTo(X[i] - NX[i] * d, Y[i] - NY[i] * d); }
    ctx.closePath(); ctx.fill();
  }
  function trainee(ctx, q) {
    const s = q.id % PLACES, b = s * H, v = Math.hypot(q.vx, q.vy) || 1, e = (q.r / 7) * ME, qx = q.x - (q.vx / v) * 15 * e, qy = q.y - (q.vy / v) * 15 * e;
    const d = QUI[s] === q.id ? Math.hypot(qx - HX[b + TETE[s]], qy - HY[b + TETE[s]]) : 1e9;
    if (d > 80) { QUI[s] = q.id; NB[s] = 1; TETE[s] = 0; HX[b] = qx; HY[b] = qy; }
    else if (d >= PAS_H) { TETE[s] = (TETE[s] + 1) % H; HX[b + TETE[s]] = qx; HY[b + TETE[s]] = qy; if (NB[s] < H) NB[s]++; }
    const n = NB[s] + 1; if (n < 4) return;
    X[0] = qx; Y[0] = qy; for (let i = 1; i < n; i++) { const k = b + (TETE[s] - i + 1 + H) % H; X[i] = HX[k]; Y[i] = HY[k]; }
    for (let i = 0; i < n; i++) { const p = i > 1 ? i - 2 : 0, z = i < n - 2 ? i + 2 : n - 1, tx = X[p] - X[z], ty = Y[p] - Y[z], l = Math.hypot(tx, ty) || 1; NX[i] = -ty / l; NY[i] = tx / l; }
    ctx.save(); ruban(ctx, n, 5.4 * e, "#c9d3ec", 0.12); ruban(ctx, n, 3 * e, "#e6ecfb", 0.2);
    ctx.globalCompositeOperation = "lighter"; ruban(ctx, Math.max(4, n >> 1), 2.4 * e, "#ff9a2e", 0.35); ctx.restore();
  }
  BVB.missile = { pret, lanceur, voler, trainee };
  addEventListener("load", () => setTimeout(charger, 800));
})();
