// Ball vs Ball — le Joker : ses cartes en éventail derrière la bille, les combos dorés, les cartes lancées. Dessin simple, en attendant un vrai design.
(function () {
  "use strict";
  const L = 32, H = 45, E = 4, FACES = {}, NOMS = { 11: "V", 12: "D", 13: "R" }, SIGNES = ["♠", "♥", "♦", "♣"];
  // Une carte dessinée une seule fois : v (1 à 13, 15 = joker), s (couleur), dore (dans un combo), vaut (ce que joue le joker au niveau 3).
  function face(v, s, dore, vaut) {
    const cle = v * 1000 + (s + 1) * 100 + (dore ? 50 : 0) + (v === 15 && vaut !== 15 ? vaut : 0), deja = FACES[cle]; if (deja) return deja;
    const c = document.createElement("canvas"), g = c.getContext("2d"), m = 14; c.width = (L + m * 2) * E; c.height = (H + m * 2) * E; g.scale(E, E); g.translate(m, m);
    if (dore) { g.shadowColor = "#ffb700"; g.shadowBlur = 11 * E; g.fillStyle = "#ffc93a"; for (let k = 0; k < 2; k++) { g.beginPath(); g.roundRect(-1.5, -1.5, L + 3, H + 3, 6); g.fill(); } g.shadowBlur = 0; }
    const d = g.createLinearGradient(0, 0, L, H); if (dore) { d.addColorStop(0, "#fffbe0"); d.addColorStop(1, "#ffe48a"); } else { d.addColorStop(0, "#ffffff"); d.addColorStop(1, "#dfe5f2"); }
    g.fillStyle = d; g.strokeStyle = dore ? "#d98a00" : "#141a2c"; g.lineWidth = dore ? 2.6 : 2.2; g.beginPath(); g.roundRect(0, 0, L, H, 5); g.fill(); g.stroke();
    g.textAlign = "center"; g.textBaseline = "middle"; const joker = v === 15, rouge = s === 1 || s === 2; g.fillStyle = joker ? "#7a2bd6" : rouge ? "#d8213b" : "#161b2b";
    const txt = joker ? (vaut !== 15 ? NOMS[vaut] || String(vaut) : "★") : NOMS[v] || String(v);
    g.font = `900 ${txt.length > 1 ? 21 : 26}px "Bricolage Grotesque", system-ui, sans-serif`; g.fillText(txt, L / 2, H * 0.42); if (txt === "6" || txt === "9") g.fillRect(L / 2 - 7, H * 0.42 + 11, 14, 2.6);   // souligné : un 6 à l'envers n'est pas un 9
    if (joker) { g.font = '900 8px "Bricolage Grotesque", system-ui, sans-serif'; g.fillText("JOKER", L / 2, H * 0.83); } else { g.font = "13px system-ui, sans-serif"; g.fillText(SIGNES[s], L / 2, H * 0.82); }
    return (FACES[cle] = c);
  }
  function carte(ctx, x, y, an, k, q, dore, alpha) {   // an : la direction vers laquelle pointe le haut de la carte
    const f = face(q.v, q.s, dore, q.vaut ?? 15), w = (L + 28) * k, h = (H + 28) * k;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(an + Math.PI / 2); ctx.drawImage(f, -w / 2, -h / 2, w, h); ctx.restore();
  }
  const adouci = (x) => { x = Math.max(0, Math.min(1, x)); return 1 - (1 - x) * (1 - x) * (1 - x); };
  function main(ctx, b, T, temps) {
    const M = b.main; if (!M) return; const R = BVB.sim.REGLES.joker, montre = M.montre != null;
    M.cartes.forEach((q, i) => {
      if (q.partie) return; const age = M.t - q.ne; if (age < 0) return;
      const jete = M.jeter?.includes(i) ? adouci((M.t - M.jete) / R.rejette) : 0, dore = montre && q.m > 1, leve = dore ? adouci((M.t - M.montre) / 0.18) : 0, sort = adouci(age / 0.16);
      const an = M.a + (i - (M.cartes.length - 1) / 2) * R.ecart, k = T * (0.6 + 0.4 * sort) * (1 + 0.14 * leve), d = b.r + (H * T) * (-0.45 + 0.8 * sort + 0.42 * leve + 0.9 * jete) + (dore ? Math.sin(temps * 14 + i) * 1.2 : 0);
      const x = b.x + Math.cos(an) * d, y = b.y + Math.sin(an) * d; carte(ctx, x, y, an + jete * 1.2, k, q, dore, 1 - jete);
      if (dore && leve > 0.6) {   // ce que la carte va vraiment faire
        const dx = b.x + Math.cos(an) * (d + H * k * 0.5 + 13), dy = b.y + Math.sin(an) * (d + H * k * 0.5 + 13); ctx.save(); ctx.font = '900 21px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = "#3a1d00"; ctx.strokeText(q.vaut * q.m, dx, dy); ctx.fillStyle = "#ffd84a"; ctx.fillText(q.vaut * q.m, dx, dy); ctx.restore();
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
    ctx.restore(); carte(ctx, q.x, q.y, an, k * (dore ? 1.1 : 0.95), q, dore, 1);
  }
  BVB.joker = { main, nom, lancee, carte };
})();
