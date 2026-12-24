// Ball vs Ball : le Roi et son armée en sprites (affichage seulement). Pièces découpées par outils/bvb_roi_sprites.py.
// BVB.roi.couronne(ctx, b, temps, niv)   couronne de l'époque, posée sur la bille
// BVB.roi.armee(ctx, b, temps, niv)      les soldats, avec leur bouclier, leur arme de près ou leur arme à distance
// BVB.roi.projectile(ctx, q)             lance, flèche, tir d'énergie (true si dessiné)
// BVB.roi.evenement(e, b, fx, son)       coups, tirs, blocages (gestes, éclats et sons)
// BVB.roi.maj(dt, b)                     fait vivre les gestes ; l'état d'affichage de chaque soldat est dans g.v, la simulation ne le lit jamais
// BVB.roi.vitrine(dt, b, cx, cy, R, t)   aperçu de la carte : l'armée montre ses trois postures
// Rien n'est alloué pendant le rendu.
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/roi/", VERSION = 1, IM = {}, C = {}, TAU = Math.PI * 2;
  const FOND = ["#ff2430", "#1f8fff", "#14c96c", "#ffb000"], CLAIR = ["#ff9a93", "#a6d6ff", "#a6f2c8", "#ffe3a0"], BLANC = "#ffffff", OR = "#ffc53d", ACIER = "#c9d6ea", BOIS = "#c98d4f";
  // [x, y, largeur, hauteur] autour du point d'accroche (haut de la bille du chef, centre du soldat, main)
  const PIECES = { couronne1: [-38.57, -27.14, 77.14, 43.14], soldat1: [-20.12, -24.39, 40.24, 40.24], bouclier1: [-3.43, -22.14, 16, 43.86], arme1: [-9.76, -14, 48.47, 27.06], tir1: [-29.17, -6.5, 60.17, 13],
    couronne2: [-37.43, -37.14, 74.86, 47.14], soldat2: [-17.84, -31.62, 35.68, 47.84], bouclier2: [-4.86, -22.57, 19.71, 45.14], arme2: [-8.22, -10.11, 47.33, 20.33], tir2: [-6.33, -22, 21.33, 43.67], fleche2: [-15.54, -4.92, 31.38, 9.69],
    couronne3: [-37.17, -36.58, 74.34, 50.44], soldat3: [-18.05, -20.49, 36.1, 36.83], bouclier3: [-5.18, -27.5, 26.79, 54.64], arme3: [-9.33, -4.22, 46.89, 8.67], tir3: [-14.33, -6.33, 42.67, 19.78] };
  const COURONNE = ["couronne1", "couronne2", "couronne3"], SOLDAT = ["soldat1", "soldat2", "soldat3"], BOUCLIER = ["bouclier1", "bouclier2", "bouclier3"], ARME = ["arme1", "arme2", "arme3"], TIR = ["tir1", "tir2", "tir3"];
  let reste = 32, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of Object.keys(PIECES).flatMap((n) => [n, n + "_couleur"])) { const i = new Image(); i.onload = () => { if (!--reste) composer(); }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  function composer() {   // une fois au chargement : une version par couleur de joueur
    for (const n in PIECES) C[n] = FOND.map((coul) => {
      const im = IM[n + "_couleur"], t = document.createElement("canvas"), c = document.createElement("canvas"); t.width = c.width = im.width; t.height = c.height = im.height;
      const g = t.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0);
      const h = c.getContext("2d"); h.drawImage(IM[n], 0, 0); h.drawImage(t, 0, 0); return c;
    });
  }
  const pret = () => { charger(); return !!C.tir3; };
  const poser = (ctx, n, p) => { const z = PIECES[n]; BVB.marbre.piece(ctx, C[n][p], z[0], z[1], z[2], z[3]); };
  const vers = (v, but, k) => v + (but - v) * Math.min(1, k), lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), ressort = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2));
  const etat = (g) => (g.v ||= { m: 0, s: 0, d: 1, sw: 0, rec: 0, tir: 9, pop: 0, touche: 0, vis: g.vise || 0, ph: g.i * 1.7, chute: 0, x: g.x, y: g.y });

  function maj(dt, b) {
    for (const g of b.gardes || []) {
      const v = etat(g);
      if (g.pv <= 0) { v.pop = 0; v.chute = Math.max(0, v.chute - dt * 4.5); continue; }
      if (v.pop === 0) { v.vis = g.vise; v.m = v.s = 0; v.d = 1; v.tir = 9; } v.chute = 1; v.x = g.x; v.y = g.y;
      v.pop = Math.min(1, v.pop + dt * 3.6); v.touche = Math.max(0, v.touche - dt * 5); v.rec = Math.max(0, v.rec - dt * 5); v.tir += dt; v.sw = g.role === "arme" ? Math.max(0, v.sw - dt * 4.2) : 0;
      v.m = vers(v.m, g.role === "bouclier" ? 1 : 0, dt * 15); v.s = vers(v.s, g.role === "arme" ? 1 : 0, dt * 14); v.d = vers(v.d, g.role === "tir" ? 1 : 0, dt * 14);
      let q = (g.vise - v.vis) % TAU; if (q > Math.PI) q -= TAU; else if (q < -Math.PI) q += TAU; v.vis += q * Math.min(1, dt * 14);
    }
  }
  function evenement(e, b, fx, son) {
    const g = b?.gardes?.[e.i], v = g ? etat(g) : null, p = b.place % 4, niv = BVB.sim.nv(b, "roi"), R = Math.random;
    const gerbe = (x, y, an, ouvre, n, f, c1, c2) => { for (let k = 0; k < n; k++) { const q = an + (R() - 0.5) * 2 * ouvre, u = f * (0.45 + R() * 0.7); fx.trait(x, y, Math.cos(q) * u, Math.sin(q) * u, 0.14 + R() * 0.12, 2.4, k % 3 === 0 ? BLANC : k % 3 === 1 ? c1 : c2); } };
    switch (e.quoi) {
      case "gardeCoup": if (v) v.sw = 1; son(niv === 2 ? "katana" : "vwoosh", 0.35, 60); return true;
      case "gardeFrappe": gerbe(e.x, e.y, e.ang + Math.PI, 0.9, 8, 420, niv === 1 ? BOIS : niv === 2 ? OR : CLAIR[p], FOND[p]); son(niv === 1 ? "choc" : niv === 2 ? "katana" : "zap", niv === 1 ? 0.7 : 0.55, 60); return true;
      case "roiTir": if (v) { v.tir = 0; v.rec = 1; } son(niv === 1 ? "vwoosh" : "pew", niv === 1 ? 0.35 : niv === 2 ? 0.45 : 0.3, 50); return true;
      case "bloque": case "roiRenvoi": { if (v) { v.rec = 1; v.touche = 0.5; } const an = Math.atan2(e.y - b.y, e.x - b.x); gerbe(e.x, e.y, an, 1.1, e.choc ? 12 : 8, e.choc ? 480 : 360, niv === 1 ? BOIS : niv === 2 ? OR : CLAIR[p], niv === 1 ? "#8a5a2e" : niv === 2 ? ACIER : FOND[p]); son("garde", niv === 1 ? 0.5 : 0.8, 50); if (e.quoi === "roiRenvoi") son("zap", 0.5, 60); return true; }
      case "gardeTouche": if (v) v.touche = 1; return true;
      case "gardeMort": gerbe(e.x, e.y, 0, Math.PI, 14, 340, FOND[p], niv === 1 ? BOIS : ACIER); son("pschit", 0.5, 60); return true;
      case "gardeRevient": if (v) v.pop = 0; son("pose", 0.4, 60); return true;
    }
    return false;
  }

  function couronne(ctx, b, temps, niv) {
    const k = b.r / 48, v = Math.hypot(b.vx, b.vy) || 1; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.vx / v * 0.05 + 0.014 * Math.sin(temps * 2.4)); ctx.scale(k, k); ctx.translate(0, -45 + 0.6 * Math.sin(temps * 3.1)); poser(ctx, COURONNE[niv - 1], b.place % 4); ctx.restore();
  }
  function armee(ctx, b, temps, niv) {
    const p = b.place % 4, l = b.gardes || []; ctx.save();
    for (let i = 0; i < l.length; i++) { const g = l[i], v = etat(g); if (g.pv > 0) soldat(ctx, g, v, p, temps, niv); else if (v.chute > 0) { const e = g.r / 15 * v.chute; ctx.save(); ctx.globalAlpha = v.chute; ctx.translate(v.x, v.y); ctx.scale(e, e); poser(ctx, SOLDAT[niv - 1], p); ctx.restore(); } }
    ctx.restore();
  }
  function soldat(ctx, g, v, p, temps, niv) {
    const e = g.r / 15 * (0.3 + 0.7 * ressort(v.pop)), t = v.touche, sx = 1 + 0.16 * t, sy = 1 - 0.14 * t; ctx.save(); ctx.translate(g.x, g.y); ctx.scale(e, e);
    if (v.d > 0.02) distance(ctx, v, p, niv, true);
    ctx.save(); ctx.translate(Math.cos(v.vis) * (v.sw > 0 ? 4 * Math.sin(v.sw * Math.PI) : 0), Math.sin(v.vis) * (v.sw > 0 ? 4 * Math.sin(v.sw * Math.PI) : 0) + 0.7 * Math.sin(temps * 5 + v.ph)); ctx.rotate(0.05 * Math.sin(temps * 2.6 + v.ph)); ctx.scale(sx, sy); poser(ctx, SOLDAT[niv - 1], p); ctx.restore();
    if (v.s > 0.02) pres(ctx, v, p, niv);
    if (v.d > 0.02) distance(ctx, v, p, niv, false);
    if (v.m > 0.02) { ctx.save(); ctx.globalAlpha = Math.min(1, v.m * 1.6); ctx.rotate(g.ang); ctx.translate(9 + 8 * v.m - 6 * v.rec, 0); ctx.scale(v.m, v.m * (1 + 0.1 * v.rec)); poser(ctx, BOUCLIER[niv - 1], p); ctx.restore(); }
    ctx.restore();
  }
  function arc(ctx, r0, r1, a0, a1, coul, al) {   // croissant : large à la lame, effilé à la queue
    if (a1 - a0 < 0.08) return; const m = (a0 + a1) / 2 + (a1 - a0) * 0.08, k = (r0 + r1) / 2 / Math.cos((a1 - a0) * 0.42) * 0.985; ctx.globalAlpha = al; ctx.fillStyle = coul; ctx.beginPath(); ctx.arc(0, 0, r1, a0, a1); ctx.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0); ctx.quadraticCurveTo(Math.cos(m) * k, Math.sin(m) * k, Math.cos(a0) * r1, Math.sin(a0) * r1); ctx.fill();
  }
  function pres(ctx, v, p, niv) {   // arme de près : levée, puis abattue d'un coup
    const w = v.sw, u = 1 - w, a = w > 0 ? -1.3 + 2.6 * lisse(u * 1.9) : -1.05, gauche = Math.cos(v.vis) < 0 ? -1 : 1; ctx.save(); ctx.rotate(v.vis); ctx.scale(1, gauche);
    if (w > 0 && u > 0.12) { const f = Math.min(1, w * 1.7), q = Math.max(-1.3, a - 1.9 * f); arc(ctx, 26, 49, q, a, FOND[p], 0.4 * f); arc(ctx, 33, 49, q + 0.06, a, FOND[p], 0.85 * f); arc(ctx, 42, 49.5, q + 0.14, a, BLANC, 0.95 * f); }   // traînée nette, blanche au bord
    ctx.rotate(a); ctx.translate(12, 0); ctx.scale(v.s, v.s); ctx.globalAlpha = Math.min(1, v.s * 1.6); poser(ctx, ARME[niv - 1], p); ctx.restore();
  }
  function distance(ctx, v, p, niv, derriere) {
    if (derriere !== (niv === 1)) return;   // la lance passe derrière le soldat, l'arc et le fusil devant
    const d = v.d, gauche = Math.cos(v.vis) < 0 ? -1 : 1; ctx.save(); ctx.globalAlpha = Math.min(1, d * 1.6); ctx.rotate(v.vis); ctx.scale(1, gauche); ctx.translate(8 + 5 * d, 0); ctx.scale(0.5 + 0.5 * d, 0.5 + 0.5 * d);
    if (niv === 1) { const r = lisse((v.tir - 0.45) / 0.4); if (r > 0) { ctx.globalAlpha *= r; ctx.translate(-18 + 6 * r, 12); ctx.scale(0.86, 0.86); poser(ctx, "tir1", p); } }   // une nouvelle lance revient en main
    else if (niv === 2) {
      const t = 8 * lisse((v.tir - 0.35) / 0.7), z = v.tir < 0.25 ? 2.2 * Math.sin(v.tir * 90) * (1 - v.tir * 4) : 0; ctx.translate(-3, 0); poser(ctx, "tir2", p);
      ctx.strokeStyle = "#f3ead6"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-2.8, -17.6); ctx.lineTo(-2.8 - t + z, 0); ctx.lineTo(-2.8, 17.6); ctx.stroke();
      if (v.tir > 0.3) { ctx.globalAlpha *= lisse((v.tir - 0.3) / 0.2); ctx.translate(11 - t, 0); ctx.scale(0.9, 0.9); poser(ctx, "fleche2", p); }
    } else {
      ctx.translate(-5 * v.rec, 7); poser(ctx, "tir3", p);
      if (v.tir < 0.07) { ctx.translate(31, -1); ctx.fillStyle = CLAIR[p]; for (let c = 0; c < 2; c++) { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, r = (i % 2 ? 4 : i % 4 ? 9 : 16) * (c ? 0.6 : 1); ctx.lineTo(Math.cos(a) * r + (c ? 0 : 2), Math.sin(a) * r); } ctx.fill(); ctx.fillStyle = BLANC; } }
    }
    ctx.restore();
  }
  function projectile(ctx, q) {
    if (!C.tir3 || (q.k !== "lance" && q.k !== "fleche" && q.k !== "tirRoi")) return false;
    const p = q.place % 4; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(q.vy, q.vx));
    if (q.k === "lance") { const e = q.r / 6 * 0.86; ctx.scale(e, e); ctx.translate(-8, 0); poser(ctx, "tir1", p); }
    else if (q.k === "fleche") { const e = q.r / 5 * 0.95; ctx.scale(e, e); ctx.translate(-4, 0); poser(ctx, "fleche2", p); }
    else { const e = q.r / 4; ctx.scale(e, e); for (let c = 0; c < 3; c++) { const l = [20, 16, 11][c], h = [4.6, 3.4, 1.7][c]; ctx.globalAlpha = [0.4, 1, 1][c]; ctx.fillStyle = c === 2 ? BLANC : FOND[p]; ctx.beginPath(); ctx.moveTo(-l * 1.4, 0); ctx.quadraticCurveTo(0, -h * 1.5, l * 0.5, -h); ctx.quadraticCurveTo(l * 0.5 + h * 1.4, 0, l * 0.5, h); ctx.quadraticCurveTo(0, h * 1.5, -l * 1.4, 0); ctx.fill(); } }   // trait d'énergie net : couleur du joueur, cœur blanc
    ctx.restore(); return true;
  }
  function vitrine(dt, b, cx, cy, R, t) {   // 6 s : à distance, de près, bouclier
    const l = b.gardes || [], ph = t % 6, role = ph < 2.4 ? "tir" : ph < 4.4 ? "arme" : "bouclier", k = 1.32;
    for (const g of l) {
      g.pv = 1; g.role = role; const but = role === "tir" ? g.i * TAU / l.length + t * 0.35 : -0.35 + (g.i - (l.length - 1) / 2) * (role === "arme" ? 0.62 : 0.5); let q = (but - g.ang) % TAU; if (q > Math.PI) q -= TAU; else if (q < -Math.PI) q += TAU;
      g.ang += q * Math.min(1, dt * 7); g.r = 15 * k; const o = R + 30 * k; g.x = cx + Math.cos(g.ang) * o; g.y = cy + Math.sin(g.ang) * o; g.vise = g.ang;
      const v = etat(g), c = Math.floor((t + g.i * 0.23) / (role === "tir" ? 1.3 : 0.9)); if (v.c !== c) { v.c = c; if (role === "tir") { v.tir = 0; v.rec = 1; } else if (role === "arme") v.sw = 1; else v.rec = 0.7; }
    }
    maj(dt, b);
  }
  BVB.roi = { pret, couronne, armee, projectile, evenement, maj, vitrine };
  addEventListener("load", () => setTimeout(charger, 900));
})();
