// Ball vs Ball : le Samouraï en sprites (affichage seulement). Pièces découpées par outils/bvb_samourai_sprites.py.
// BVB.samourai.dos(ctx, b, temps)               katana rangé derrière la bille ; il brille quand le coup spécial est prêt
// BVB.samourai.coiffe(ctx, b, temps)            chapeau, posé au-dessus de la photo
// BVB.samourai.frappe(ctx, b, portee, grand)    lame qui balaie et traînée effilée, jamais par-dessus la photo ; portee : distance réelle du coup
// BVB.samourai.coupGeant(ctx, c)                coup géant du niveau 3, à travers l'arène ; annonce(ctx, g, L, k, place) : la ligne qui le précède
// Niveau 3 (samouraï démon) : casque, mâchoire qui claque, deux sabres, volutes de lumière qui sortent des yeux, aura.
// b.rageSam (0 à 1, posé par ball-vs-ball.js) : colère du démon, forte pendant les coups géants.
// Rien n'est alloué pendant le rendu.
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/samourai/", VERSION = 8, IM = {}, C = { masque: [], corde: [], bout1: [], bout2: [], chapeau: [], dessous: [], katana: [], casque: [], nuque: [], machoire: [], katana3: [] };
  const FOND = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d"], VIF = ["#ff1f2c", "#1c8cff", "#12dc74", "#ffae00"], CLAIR = ["#ff8f86", "#a9dcff", "#a4f5cb", "#ffe08a"];   // couleurs des joueurs, plus vives et plus claires pour la lumière
  const TAU = Math.PI * 2, DUREE = 0.26, lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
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
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.28 + 0.42 * rage; ctx.drawImage(BVB.halo(VIF[p]), -r, -r - 8, r * 2, r * 2);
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
    const p = b.place % 4, e = ecoule(b), r = b.katana > 0 ? lisse((e - DUREE * 0.8) / 0.16) : 1;    // sorti pendant le coup, puis il revient
    const k = b.r / 48;
    if (niv === 3) {   // deux sabres croisés : un seul sort à chaque coup, l'un après l'autre
      const rage = b.rageSam || 0, g = Math.floor(b.katana) & 1; trainee(b, temps);
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); aura(ctx, b, temps, rage);
      for (let i = 0; i < 2; i++) {
        const q = i === g ? r : 1; if (q <= 0) continue;
        ctx.save(); if (i) ctx.scale(-1, 1); ctx.translate(-42.5, 30.6); ctx.globalAlpha = q; ctx.save(); ctx.rotate(-0.728 + 0.01 * Math.sin(temps * 2.2)); ctx.translate(-16 * (1 - q), 0);
        ctx.drawImage(C.katana3[p], 228, 0, 423, 105, 6.9, -12.4, 144.5, 24.8);   // lame ; son raccord avec la poignée est caché par la bille, comme sur le modèle
        if (rage > 0.02) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.75 * rage * q; ctx.drawImage(BVB.halo(VIF[p]), 40, -21, 124, 42); }   // l'acier rougeoie avec la colère
        ctx.restore(); ctx.rotate(-0.625); ctx.translate(-16 * (1 - q), 0); ctx.drawImage(C.katana3[p], 0, 0, 228, 105, -41, -11, 47.9, 22); ctx.restore();
      }
      balance(ctx, b, temps, elan(b, e)); ctx.drawImage(C.nuque[p], -335 / 5.1, -468 / 5.1, 670 / 5.1, 542 / 5.1);   // arrière du casque, caché par la bille
      ctx.restore(); return;
    }
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); if (niv === 2) trainee(b, temps); else { ctx.save(); balance(ctx, b, temps, elan(b, e)); ctx.drawImage(C.dessous[p], -462 / 7.4, -544 / 7.4 + POSE, 924 / 7.4, 284 / 7.4); ctx.restore(); }   // intérieur du chapeau, caché par la bille
    if (r <= 0) { ctx.restore(); return; }
    fourreau(ctx, temps, r, p);
    if (b.superPret) {   // coup spécial prêt : la lame s'illumine, un reflet la parcourt
      const o = 0.85 + 0.15 * Math.sin(temps * 7), x = 6 + ((temps * 0.9) % 1) * 90, y = -2 - x * x * 0.00085;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.9 * o * r; ctx.save(); ctx.rotate(-0.07); ctx.drawImage(BVB.halo(VIF[p]), 14, -18, 104, 32); ctx.restore();
      ctx.globalAlpha = 0.45 * o * r; sabre(ctx, p); ctx.globalAlpha = 0.9 * r; ctx.drawImage(BVB.halo("#ffffff"), x - 7, y - 7, 14, 14);
    }
    ctx.restore();
  }
  const POSE = 1.8;   // le chapeau est enfoncé sur la bille
  function balance(ctx, b, temps, coup) {   // le casque penche avec le mouvement et accompagne le coup
    const v = Math.hypot(b.vx, b.vy) || 1; ctx.rotate((b.vx / v) * 0.045 + 0.012 * Math.sin(temps * 2.6) + 0.05 * coup * (Math.cos(b.katanaA) < 0 ? -1 : 1)); ctx.translate(0, -1.6 * coup);
  }
  function bout(ctx, im, x, y, a, px, py, w, h) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(im, -px / 5.92, -py / 5.92, w / 5.92, h / 5.92); ctx.restore(); }
  function ceinture(ctx, p, temps, dx, dy, rage) {   // corde nouée ; ses deux bouts traînent derrière le mouvement
    const v = 0.07 + 0.12 * rage, f = 1 + 2.5 * rage; ctx.save(); ctx.translate(0, 2.4);
    bout(ctx, C.bout1[p], 313 / 5.92, 99 / 5.92, 0.12 + 0.3 * dy + v * Math.sin(temps * 3.1 * f), 14, 36, 160, 100);
    bout(ctx, C.bout2[p], 311 / 5.92, 145 / 5.92, -0.3 * dx + v * Math.sin(temps * 2.7 * f + 1.4), 32, 32, 100, 190);
    ctx.drawImage(C.corde[p], -287 / 5.92, 23 / 5.92, 620 / 5.92, 180 / 5.92); ctx.restore();
  }
  const elan = (b, e) => b.katana > 0 && e < 0.3 ? Math.sin((e / 0.3) * Math.PI) : 0;
  function coiffe(ctx, b, temps, niv = 1) {
    const k = b.r / 48, coup = elan(b, ecoule(b));
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); balance(ctx, b, temps, coup);
    if (niv === 3) {
      const rage = b.rageSam || 0, m = Math.max(0.55 * coup, rage), claque = m > 0 ? Math.abs(Math.sin(temps * (rage > 0.05 ? 13 : 9))) * m : 0, resp = 0.7 * Math.sin(temps * 2.1);
      ctx.drawImage(C.machoire[b.place % 4], -170 / 5.1, 168 / 5.1 + resp + 7 * claque, 344 / 5.1, 176 / 5.1);   // la mâchoire s'ouvre et claque
      ctx.drawImage(C.casque[b.place % 4], -335 / 5.1, -468 / 5.1 - 1.5 * claque, 670 / 5.1, 542 / 5.1); ctx.translate(0, -1.5 * claque); yeux(ctx, b, temps, rage, 12.3, -36.8); ctx.restore(); return;
    }
    if (niv === 2) {   // masque Oni porté sur le côté ; il s'éveille pendant la tornade
      const rage = b.rageSam || 0, e = 1 + 0.08 * rage;
      const p = b.place % 4, q = b.place % 8, dx = DIR[q * 2], dy = DIR[q * 2 + 1];
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 48, 0, TAU); ctx.clip(); ctx.globalAlpha = 0.6; ctx.drawImage(BVB.halo("#1c0512"), -62, -52, 60, 56); ctx.restore();   // ombre du masque sur la bille
      ceinture(ctx, p, temps, dx, dy, rage);
      ctx.translate(-31.9, -31.1); ctx.rotate(0.03 * Math.sin(temps * 2.4) - 0.1 * coup + 0.05 * rage * Math.sin(temps * 24)); ctx.scale(e, e);
      ctx.drawImage(C.masque[p], -274 / 5.4, -308 / 5.4, 400 / 5.4, 440 / 5.4); ctx.translate(-2.9, -0.9); ctx.rotate(-0.527); yeux(ctx, b, temps, rage, 10.6, 0, rage > 0.03);
      ctx.restore(); return;
    }
    ctx.globalAlpha = 0.2; ctx.fillStyle = "#070a1c"; ctx.beginPath(); ctx.ellipse(0, -41 + POSE, 31, 5.5, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(0, -41 + POSE, 30, 3.4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;   // ombre du chapeau sur la bille
    ctx.drawImage(C.chapeau[b.place % 4], -462 / 7.4, -544 / 7.4 + POSE, 924 / 7.4, 284 / 7.4); ctx.restore();
  }
  // Traînée : croissant effilé, fin au départ, plein près de la lame. R : bord extérieur (vraie portée) ; ep : épaisseur
  function croissant(ctx, R, a0, a1, ep, coul, al) {
    const N = 26, prof = (t) => Math.pow(t, 1.35) * Math.sqrt(1 - t) * 2.1;
    ctx.globalAlpha = al; ctx.fillStyle = coul; ctx.beginPath();
    for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N; if (i) ctx.lineTo(R * Math.cos(a), R * Math.sin(a)); else ctx.moveTo(R * Math.cos(a), R * Math.sin(a)); }
    for (let i = N; i >= 0; i--) { const t = i / N, a = a0 + (a1 - a0) * t, r = R - ep * prof(t); ctx.lineTo(r * Math.cos(a), r * Math.sin(a)); }
    ctx.closePath(); ctx.fill();
  }
  function frappe(ctx, b, portee, grand, niv = 1) {
    const e = ecoule(b); if (!(b.katana > 0) || e < 0 || e > DUREE) return;
    const p = b.place % 4, u = e / DUREE, R = b.r + portee, am = grand ? 1.75 : 1.3, m = 1 - Math.pow(1 - Math.min(1, u / 0.55), 3), fin = 1 - lisse((u - 0.5) / 0.5);
    const a0 = b.katanaA - am, a1 = a0 + (am + 0.55) * m, q = a0 + (a1 - a0) * lisse((u - 0.3) / 0.7) * 0.85, ep = (grand ? 34 : 19) * (0.55 + 0.45 * fin);
    ctx.save(); ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); ctx.arc(b.x, b.y, b.r + 0.5, 0, TAU); ctx.clip("evenodd"); ctx.translate(b.x, b.y);
    ctx.globalCompositeOperation = "lighter";
    croissant(ctx, R + 3, q, a1, ep * 1.7, VIF[p], 0.24 * fin); croissant(ctx, R + 1, q, a1, ep, VIF[p], 0.62 * fin); croissant(ctx, R, q, a1, ep * 0.6, CLAIR[p], 0.5 * fin); croissant(ctx, R, q, a1, ep * 0.24, "#fff6ee", 0.95 * fin);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1 - lisse((u - 0.72) / 0.28); ctx.rotate(a1 + (niv === 3 ? 0.05 : 0.1)); const k = R / 96; ctx.scale(k, k * (niv === 3 ? 1.15 : 1.35)); sabre(ctx, p, niv);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.85 * fin * (1 - u); ctx.drawImage(BVB.halo("#ffffff"), 84, -23, 24, 24);   // éclat à la pointe
    ctx.restore();
  }
  // Tornade du niveau 2 : trois entailles qui tournent autour de la bille, la lame en tête de la première ; force : 0 à 1
  function tornade(ctx, b, portee, temps, force) {
    const p = b.place % 4, R = b.r + portee, k = R / 96;
    ctx.save(); ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); ctx.arc(b.x, b.y, b.r + 0.5, 0, TAU); ctx.clip("evenodd"); ctx.translate(b.x, b.y);
    for (let i = 0; i < 3; i++) {
      const a1 = temps * 13 + i * TAU / 3, a0 = a1 - 1.75; ctx.globalCompositeOperation = "lighter";
      croissant(ctx, R + 2, a0, a1, 30, VIF[p], 0.26 * force); croissant(ctx, R, a0, a1, 18, VIF[p], 0.55 * force); croissant(ctx, R, a0, a1, 10, CLAIR[p], 0.45 * force); croissant(ctx, R, a0, a1, 4, "#fff6ee", 0.9 * force);
      if (i) continue;
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = force; ctx.save(); ctx.rotate(a1 + 0.1); ctx.scale(k, k * 1.35); sabre(ctx, p); ctx.restore();
    }
    ctx.restore();
  }
  // Coup géant : entaille effilée aux deux bouts, à la couleur du joueur ; c = { x, y, dx, dy, vie, max, place, l } (l : demi-largeur touchée)
  function fuseau(ctx, L, w, coul, al, d) { ctx.globalAlpha = al; ctx.fillStyle = coul; ctx.beginPath(); ctx.moveTo(-L, d); ctx.quadraticCurveTo(0, d - w * 2, L, d); ctx.quadraticCurveTo(0, d + w * 2, -L, d); ctx.fill(); }
  function coupGeant(ctx, c, TAILLE) {
    const u = 1 - c.vie / c.max, k = u < 0.12 ? 0.5 + 0.5 * u / 0.12 : 1 - lisse((u - 0.12) / 0.88), p = c.place % 4, L = TAILLE * 1.25, w = c.l || 28;
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(Math.atan2(c.dy, c.dx)); ctx.globalCompositeOperation = "lighter";
    fuseau(ctx, L, w * 1.15 * k, VIF[p], 0.28 * k, 0); fuseau(ctx, L * 0.98, w * 0.72 * k, VIF[p], 0.6 * k, 0); fuseau(ctx, L * 0.96, w * 0.36 * k, CLAIR[p], 0.75 * k, 0); fuseau(ctx, L * 0.94, w * 0.15 * k, "#fff6ee", k, 0);
    ctx.restore();
  }
  function annonce(ctx, g, L, k, place) {   // le sol s'entrouvre en ligne de lumière avant le coup
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.an); ctx.globalCompositeOperation = "lighter";
    fuseau(ctx, L * (0.35 + 0.65 * k), 3 + 5 * k, VIF[place % 4], 0.35 + 0.3 * k, 0); fuseau(ctx, L * (0.35 + 0.65 * k), 1 + 1.2 * k, CLAIR[place % 4], 0.5 + 0.4 * k, 0); ctx.restore();
  }
  BVB.samourai = { pret, dos, coiffe, frappe, tornade, coupGeant, annonce };
  addEventListener("load", () => setTimeout(charger, 800));
})();
