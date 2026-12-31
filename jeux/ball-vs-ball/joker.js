// Ball vs Ball — le Joker : ses cartes en éventail derrière la bille, les combos dorés, les cartes lancées. avec les cartes de Gemini (chiffres, signes et carte vide montés ensemble).
(function () {
  "use strict";
  const VERSION = 2, L = 32, H = 45, IM = {}; let reste = 2, lance = false;
  function charger() { if (lance) return; lance = true; for (const n of ["cartes", "dore"]) { const i = IM[n] = new Image(); i.onload = () => { reste--; }; i.src = `sprites/joker/${n}.webp?v=${VERSION}`; } }
  // Une carte de la planche (outils/bvb_joker_cartes.py). q.v : 1 à 10, 15 = joker ; q.s : le signe (0 à 3), juste pour le style ; q.vaut : la valeur prise par un joker au niveau 3. an : vers où pointe le haut de la carte.
  function carte(ctx, x, y, an, k, q, dore, alpha, temps = 0) {
    charger(); if (reste) return;
    const joker = q.v === 15, vaut = q.vaut ?? 15, col = joker ? (vaut === 15 ? 0 : vaut) : q.v, lig = joker ? (vaut === 15 ? 0 : 4) : q.s || 0, I = IM.cartes, w = I.width / 11, h = I.height / 5;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(an + Math.PI / 2); ctx.scale(k, k);
    if (dore) { const a = ctx.globalAlpha; ctx.globalAlpha = a * (0.88 + 0.12 * Math.sin(temps * 9)); ctx.drawImage(IM.dore, -IM.dore.width / 8, -IM.dore.height / 8, IM.dore.width / 4, IM.dore.height / 4); ctx.globalAlpha = a; }
    ctx.drawImage(I, col * w, lig * h, w, h, -w / 8, -h / 8, w / 4, h / 4);
    if (dore) {   // un reflet qui passe sur la carte
      const p = (temps * 1.1) % 1 * 3 - 1; if (p < 1.6) { ctx.beginPath(); ctx.roundRect(-L / 2, -H / 2, L, H, 4.5); ctx.clip(); ctx.globalAlpha *= 0.5; ctx.fillStyle = "#fffbe0"; const z = -L + p * L * 1.5; ctx.beginPath(); ctx.moveTo(z, H / 2); ctx.lineTo(z + 9, H / 2); ctx.lineTo(z + 23, -H / 2); ctx.lineTo(z + 14, -H / 2); ctx.fill(); }
    }
    ctx.restore();
  }
  const adouci = (x) => { x = Math.max(0, Math.min(1, x)); return 1 - (1 - x) * (1 - x) * (1 - x); };
  function main(ctx, b, T, temps) {
    const M = b.main; if (!M) return; const R = BVB.sim.REGLES.joker, montre = M.montre != null;
    M.cartes.forEach((q, i) => {
      if (q.partie) return; const age = M.t - q.ne; if (age < 0) return;
      const dore = montre && q.m > 1, leve = dore ? adouci((M.t - M.montre) / 0.18) : 0, sort = adouci(age / 0.16);
      const an = M.a + (i - (M.cartes.length - 1) / 2) * R.ecart, k = T * (0.6 + 0.4 * sort) * (1 + 0.14 * leve), d = b.r + (H * T) * (-0.45 + 0.8 * sort + 0.42 * leve) + (dore ? Math.sin(temps * 14 + i) * 1.2 : 0);
      const x = b.x + Math.cos(an) * d, y = b.y + Math.sin(an) * d; carte(ctx, x, y, an, k, q, dore, 1, temps + i * 0.13);
      if (dore && leve > 0.6) {   // ce que la carte va vraiment faire
        const dx = b.x + Math.cos(an) * (d + H * k * 0.5 + 13), dy = b.y + Math.sin(an) * (d + H * k * 0.5 + 13); ctx.save(); ctx.font = '900 21px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = "#3a1d00"; ctx.strokeText(BVB.sim.degatsCarte(q), dx, dy); ctx.fillStyle = "#ffd84a"; ctx.fillText(BVB.sim.degatsCarte(q), dx, dy); ctx.restore();
      }
    });
  }
  // Le nom du combo, au-dessus de la bille : il la suit, et grossit avec la rareté.
  function nom(ctx, b, T, temps) {
    const M = b.main; if (!M || M.montre == null || !M.combo?.force) return;
    const g = Math.min(9, M.combo.force), age = M.t - M.montre, TA = BVB.sim.TAILLE, k = age < 0.12 ? 0.5 + age / 0.12 * 0.75 : age < 0.22 ? 1.25 - (age - 0.12) * 2.5 : 1, taille = 36 + g * 4, txt = M.combo.nom + " !";
    ctx.save(); ctx.font = `900 ${taille}px "Bricolage Grotesque", system-ui, sans-serif`; const l = ctx.measureText(txt).width / 2 + 14, haut = b.y - b.r - H * T - 48;
    ctx.translate(Math.max(l, Math.min(TA - l, b.x)), haut < 34 ? b.y + b.r + H * T + 48 : haut); ctx.scale(k, k); ctx.rotate(Math.sin(temps * 9) * 0.02 * (1 + g / 4));
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = 10; ctx.strokeStyle = "#2a1400"; ctx.strokeText(txt, 0, 0); ctx.fillStyle = "#ffd23d"; ctx.fillText(txt, 0, 0); ctx.restore();
  }
  function lancee(ctx, q, temps, coul) {
    const an = Math.atan2(q.vy, q.vx), k = q.r / 15, ux = Math.cos(an), uy = Math.sin(an), dore = q.m > 1;
    ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = dore ? "#ffc93a" : coul;
    for (let i = 1; i < 4; i++) { ctx.globalAlpha = 0.16; ctx.lineWidth = (26 - i * 6) * k; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - ux * (16 + i * 16) * k, q.y - uy * (16 + i * 16) * k); ctx.stroke(); }
    ctx.restore(); carte(ctx, q.x, q.y, an, k * (dore ? 1.1 : 0.95), q, dore, 1, temps);
  }
  BVB.joker = { charger, main, nom, lancee, carte };
})();
