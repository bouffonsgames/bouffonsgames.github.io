// Ball vs Ball : le Samouraï en sprites (affichage seulement). Pièces découpées par outils/bvb_samourai_sprites.py.
// BVB.samourai.dos(ctx, b, temps)               katana rangé derrière la bille ; il brille quand le coup spécial est prêt
// BVB.samourai.coiffe(ctx, b, temps)            chapeau, posé au-dessus de la photo
// Les coups, traînées et impacts sont dans samourai-vfx.js ; b.sortiSam (0 à 1) : sabres sortis du dos ; b.claqueSam : la corde claque
// Niveau 3 (samouraï démon) : casque, mâchoire, deux sabres, volutes de lumière qui sortent des yeux, aura.
// b.rageSam (0 à 1, posé par ball-vs-ball.js) : colère du démon, forte pendant l'enchaînement.
// Rien n'est alloué pendant le rendu.
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/samourai/", VERSION = 9, IM = {}, C = { masque: [], corde: [], bout1: [], bout2: [], chapeau: [], dessous: [], katana: [], casque: [], nuque: [], machoire: [], katana3: [] };
  const FOND = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d"], VIF = ["#ff1f2c", "#1c8cff", "#12dc74", "#ffae00"], CLAIR = ["#ff8f86", "#a9dcff", "#a4f5cb", "#ffe08a"];   // couleurs des joueurs, plus vives et plus claires pour la lumière
  const TAU = Math.PI * 2, lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  let reste = 22, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of Object.keys(C).flatMap((n) => [n, n + "_couleur"])) { const i = new Image(); i.onload = () => { if (!--reste) composer(); }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  function composer() {   // une fois au chargement : une version par couleur de joueur
    for (const coul of FOND) for (const n in C) {
      const im = IM[n + "_couleur"], t = document.createElement("canvas"), c = document.createElement("canvas"); t.width = c.width = im.width; t.height = c.height = im.height;
      const g = t.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0);
      const h = c.getContext("2d"); h.drawImage(IM[n], 0, 0); h.drawImage(t, 0, 0); C[n].push(c);
    }
  }
  const pret = () => { charger(); return C.katana3.length === 4; };
  const sabre = (ctx, p, niv) => niv === 3 ? ctx.drawImage(C.katana3[p], -279 / 6.67, -75 / 6.67, 930 / 6.67, 150 / 6.67) : ctx.drawImage(C.katana[p], -272 / 6.7, -100 / 6.7, 932 / 6.7, 160 / 6.7);   // garde en (0, 0), pointe à +97
  const DIR = new Float32Array(16), QUAND = new Float64Array(8), VX = new Float32Array(26), VY = new Float32Array(26), BR = 13;
  // Volute : ruban souple et effilé qui ondule, tracé en une fois (pas de ronds visibles). (dx, dy) : direction ; L : longueur ; w : largeur au départ
  function volute(ctx, x, y, dx, dy, L, w, ph, coul, al) {
    for (let i = 0; i < BR; i++) {
      const t = i / (BR - 1), o = Math.sin(t * 5.2 - ph) * L * 0.13 * t, l = w * 0.5 * Math.pow(1 - t, 0.8) * (0.75 + 0.25 * Math.sin(t * 9 - ph * 1.6)) * (0.55 + 0.45 * Math.min(1, t * 5));
      const px = x + dx * L * t - dy * o, py = y + dy * L * t + dx * o; VX[i] = px - dy * l; VY[i] = py + dx * l; VX[25 - i] = px + dy * l; VY[25 - i] = py - dx * l;
    }
    ctx.globalAlpha = al; ctx.fillStyle = coul; ctx.beginPath(); ctx.moveTo(VX[0], VY[0]);
    for (let i = 1; i < 26; i++) { const n = (i + 1) % 26; ctx.quadraticCurveTo(VX[i], VY[i], (VX[i] + VX[n]) / 2, (VY[i] + VY[n]) / 2); }
    ctx.closePath(); ctx.fill();
  }
  function trainee(b, temps) {   // la lumière traîne derrière le mouvement, sans à-coup aux rebonds
    const p = b.place % 8, v = Math.hypot(b.vx, b.vy) || 1, d = Math.min(0.1, Math.max(0, temps - QUAND[p])), f = 1 - Math.exp(-d * 7); QUAND[p] = temps;
    DIR[p * 2] += (-b.vx / v - DIR[p * 2]) * f; DIR[p * 2 + 1] += (-b.vy / v - DIR[p * 2 + 1]) * f;
  }
  function aura(ctx, b, temps, rage) {   // derrière la bille, repère de la bille
    const p = b.place % 4, q = b.place % 8, r = 74 + 3 * Math.sin(temps * 3) + 16 * rage;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.18 + 0.2 * rage; ctx.drawImage(BVB.halo(VIF[p]), -r, -r - 8, r * 2, r * 2);
    if (rage > 0.02) for (let i = 0; i < 9; i++) {   // flammes : seulement pendant la colère, pour rester lisible
      const a = -Math.PI / 2 + (i - 4) * 0.42, ux = Math.cos(a), uy = Math.sin(a), ph = temps * (3.6 + (i % 3) * 0.5) + i * 2.1, s = 0.75 + 0.25 * Math.sin(temps * 2.3 + i * 1.7), L = (30 + 22 * rage) * s;
      let dx = ux * 0.55 + DIR[q * 2] * 0.7, dy = uy * 0.45 - 0.75 + DIR[q * 2 + 1] * 0.5; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
      volute(ctx, ux * 43, uy * 43, dx, dy, L, 21, ph, VIF[p], 0.22 * rage); volute(ctx, ux * 43, uy * 43, dx, dy, L * 0.72, 11, ph, VIF[p], 0.32 * rage);
    }
    ctx.restore();
  }
  function yeux(ctx, b, temps, rage, ex, ey, flamme = true) {   // repère du casque (ou du masque) ; yeux en (±ex, ey)
    const p = b.place % 4, q = b.place % 8; ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (let s = -1; s <= 1; s += 2) {
      const x = ex * s, y = ey, bat = 0.85 + 0.15 * Math.sin(temps * 5 + s), g = 8 + 8 * rage;
      ctx.globalAlpha = (0.6 + 0.4 * rage) * bat; ctx.drawImage(BVB.halo(VIF[p]), x - g * 1.5, y - g, g * 3, g * 2);
      ctx.globalAlpha = (flamme ? 0.3 : 0) + 0.6 * rage; ctx.drawImage(BVB.halo("#ffffff"), x - 4, y - 2.8, 8, 5.6);
      for (let i = 0; i < (!flamme ? 0 : rage > 0.3 ? 2 : 1); i++) {
        let dx = s * (0.75 - i * 0.35) + DIR[q * 2] * 0.75, dy = -0.6 - i * 0.3 + DIR[q * 2 + 1] * 0.6; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
        const ph = temps * (5 + i) + s + i * 2, L = (27 - i * 9 + 24 * rage) * bat, ox = x + s * (2.5 - i * 3), oy = y - 0.5;
        volute(ctx, ox, oy, dx, dy, L, 9.5, ph, VIF[p], 0.3); volute(ctx, ox, oy, dx, dy, L * 0.86, 6, ph, CLAIR[p], 0.4); volute(ctx, ox, oy, dx, dy, L * 0.6, 2.8, ph, "#ffffff", 0.75);
      }
    }
    ctx.restore();
  }
  function fourreau(ctx, temps, r, p) {   // un sabre rangé en diagonale derrière la bille ; r : 0 sorti, 1 rangé
    ctx.rotate(-0.66 + 0.02 * Math.sin(temps * 2.2)); ctx.translate(-38 - 16 * (1 - r), 0); ctx.scale(1.36, 1.36); ctx.globalAlpha = r; sabre(ctx, p);
  }
  const ecoule = (b) => (b.t - b.katana) * BVB.sim.PAS;
  function dos(ctx, b, temps, niv = 1) {
    const p = b.place % 4, e = ecoule(b), r = 1 - (b.sortiSam || 0);    // sorti pendant le coup, puis il revient
    const k = b.r / 48;
    if (niv === 3) {   // deux sabres croisés, qui sortent ensemble
      const rage = b.rageSam || 0; trainee(b, temps);
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); aura(ctx, b, temps, rage);
      for (let i = 0; i < 2; i++) {
        const q = r; if (q <= 0) continue;
        ctx.save(); if (i) ctx.scale(-1, 1); ctx.translate(-42.5, 30.6); ctx.globalAlpha = q; ctx.save(); ctx.rotate(-0.728 + 0.01 * Math.sin(temps * 2.2)); ctx.translate(-16 * (1 - q), 0);
        ctx.drawImage(C.katana3[p], 228, 0, 423, 105, 6.9, -12.4, 144.5, 24.8);   // lame ; son raccord avec la poignée est caché par la bille, comme sur le modèle
        if (rage > 0.02) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = (0.3 + 0.15 * Math.sin(temps * 9)) * rage * q; ctx.drawImage(C.katana3[p], 228, 0, 423, 105, 6.9, -12.4, 144.5, 24.8); reflet(ctx, 60 + ((temps * 1.1) % 1) * 84, -1, 11, rage * q); }   // l'acier brille avec la colère, sans halo
        ctx.restore(); ctx.rotate(-0.625); ctx.translate(-16 * (1 - q), 0); ctx.drawImage(C.katana3[p], 0, 0, 228, 105, -41, -11, 47.9, 22); ctx.restore();
      }
      balance(ctx, b, temps, elan(b, e)); ctx.drawImage(C.nuque[p], -335 / 5.1, -468 / 5.1, 670 / 5.1, 542 / 5.1);   // arrière du casque, caché par la bille
      ctx.restore(); return;
    }
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); if (niv === 2) trainee(b, temps); else { ctx.save(); balance(ctx, b, temps, elan(b, e)); ctx.drawImage(C.dessous[p], -462 / 7.4, -544 / 7.4 + POSE, 924 / 7.4, 284 / 7.4); ctx.restore(); }   // intérieur du chapeau, caché par la bille
    if (r <= 0) { ctx.restore(); return; }
    fourreau(ctx, temps, r, p);
    if (b.superPret) {   // coup spécial prêt : la lame s'illumine, un reflet la parcourt
      const x = 6 + ((temps * 1.1) % 1) * 88, y = -2 - x * x * 0.00085;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = (0.4 + 0.2 * Math.sin(temps * 9)) * r; sabre(ctx, p); reflet(ctx, x, y, 13, r);
    }
    ctx.restore();
  }
  function reflet(ctx, x, y, r, al) {   // éclat net à quatre branches qui parcourt la lame
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = al; ctx.fillStyle = "#ffffff"; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.35, d = i % 2 ? r * 0.17 : i % 4 ? r * 0.6 : r; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    ctx.fill();
  }
  const POSE = 1.8;   // le chapeau est enfoncé sur la bille
  function balance(ctx, b, temps, coup) {   // le casque penche avec le mouvement et accompagne le coup
    const v = Math.hypot(b.vx, b.vy) || 1; ctx.rotate((b.vx / v) * 0.045 + 0.012 * Math.sin(temps * 2.6) + 0.05 * coup * (Math.cos(b.katanaA) < 0 ? -1 : 1)); ctx.translate(0, -1.6 * coup);
  }
  function bout(ctx, im, x, y, a, px, py, w, h) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(im, -px / 5.92, -py / 5.92, w / 5.92, h / 5.92); ctx.restore(); }
  function ceinture(ctx, p, temps, dx, dy, rage, claque) {   // corde nouée ; ses deux bouts traînent derrière le mouvement
    const v = 0.07 + 0.12 * rage + 0.42 * claque, f = 1 + 2.5 * rage + 3 * claque; ctx.save(); ctx.translate(0, 2.4);
    bout(ctx, C.bout1[p], 313 / 5.92, 99 / 5.92, 0.12 + 0.3 * dy + v * Math.sin(temps * 3.1 * f), 14, 36, 160, 100);
    bout(ctx, C.bout2[p], 311 / 5.92, 145 / 5.92, -0.3 * dx + v * Math.sin(temps * 2.7 * f + 1.4), 32, 32, 100, 190);
    ctx.drawImage(C.corde[p], -287 / 5.92, 23 / 5.92, 620 / 5.92, 180 / 5.92); ctx.restore();
  }
  const elan = (b, e) => b.katana > 0 && e < 0.3 ? Math.sin((e / 0.3) * Math.PI) : 0;
  function coiffe(ctx, b, temps, niv = 1) {
    const k = b.r / 48, coup = elan(b, ecoule(b));
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); balance(ctx, b, temps, coup);
    if (niv === 3) {
      const rage = b.rageSam || 0;
      ctx.drawImage(C.machoire[b.place % 4], -170 / 5.1, 168 / 5.1, 344 / 5.1, 176 / 5.1);   // mâchoire fixe (demandé)
      ctx.drawImage(C.casque[b.place % 4], -335 / 5.1, -468 / 5.1, 670 / 5.1, 542 / 5.1); yeux(ctx, b, temps, rage, 12.3, -36.8); ctx.restore(); return;
    }
    if (niv === 2) {   // masque Oni porté sur le côté ; il s'éveille pendant la tornade
      const rage = b.rageSam || 0, e = 1 + 0.08 * rage;
      const p = b.place % 4, q = b.place % 8, dx = DIR[q * 2], dy = DIR[q * 2 + 1];
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 48, 0, TAU); ctx.clip(); ctx.globalAlpha = 0.6; ctx.drawImage(BVB.halo("#1c0512"), -62, -52, 60, 56); ctx.restore();   // ombre du masque sur la bille
      ceinture(ctx, p, temps, dx, dy, rage, b.claqueSam || 0);
      ctx.translate(-31.9, -31.1); ctx.rotate(0.03 * Math.sin(temps * 2.4) - 0.1 * coup + 0.05 * rage * Math.sin(temps * 24)); ctx.scale(e, e);
      ctx.drawImage(C.masque[p], -274 / 5.4, -308 / 5.4, 400 / 5.4, 440 / 5.4); ctx.translate(-2.9, -0.9); ctx.rotate(-0.527); yeux(ctx, b, temps, rage, 10.6, 0, rage > 0.03);
      ctx.restore(); return;
    }
    ctx.globalAlpha = 0.2; ctx.fillStyle = "#070a1c"; ctx.beginPath(); ctx.ellipse(0, -41 + POSE, 31, 5.5, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(0, -41 + POSE, 30, 3.4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;   // ombre du chapeau sur la bille
    ctx.drawImage(C.chapeau[b.place % 4], -462 / 7.4, -544 / 7.4 + POSE, 924 / 7.4, 284 / 7.4); ctx.restore();
  }
  // Lame seule, garde en (0, 0), pointe à +97 : la poignée dépasserait de l'autre côté de la bille
  const lame = (ctx, p, niv) => niv === 3 ? ctx.drawImage(C.katana3[p], 228, 0, 423, 105, 7, -11.2, 90.6, 22.5) : ctx.drawImage(C.katana[p], 150, 0, 316, 80, 300 / 6.7 - 272 / 6.7 + 0.5, -100 / 6.7, 632 / 6.7, 160 / 6.7);
  BVB.samourai = { pret, dos, coiffe, lame };
  addEventListener("load", () => setTimeout(charger, 800));
})();
