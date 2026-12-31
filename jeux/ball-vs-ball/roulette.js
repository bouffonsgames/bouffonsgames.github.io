// Ball vs Ball — la Roulette : une vraie roulette tourne autour de la bille, la petite bille blanche court dessus et tombe dans une case. Images de Gemini (sprites/roulette/, découpées par outils/bvb_roulette_pieces.py) ; les chiffres sont écrits ici.
// Le numéro est déjà tiré par la simulation (b.roul) : le dessin y mène la petite bille, au rythme de la recharge (b.charge).
(function () {
  "use strict";
  const TOUR = Math.PI * 2, N = 25, INT = 51, MID = 69, EXT = 95.5, R = 105, VERSION = 1, FOND = 0.5, NETS = 0.8, ROUGE = "#e0182d", NOIR = "#1b1d26", VERT = "#0f9a45", OR = "#f1c24b";
  const IM = {}; let lance = false, reste = 3, dessus = null;
  function charger() { if (lance) return; lance = true; for (const n of ["cases", "metal", "bille"]) { const i = IM[n] = new Image(); i.onload = () => { reste--; }; i.src = `sprites/roulette/${n}.webp?v=${VERSION}`; } }
  const teinte = (v) => (v === 0 ? VERT : BVB.sim.ROUGES.has(v) ? ROUGE : NOIR);
  // Une seule fois : le métal doré et les chiffres sur le même calque. La case 0 est en haut, la bille du jeu cache le milieu.
  function ecrireChiffres() {
    const c = document.createElement("canvas"), h = c.getContext("2d"), P = TOUR / N, S = 640; c.width = c.height = S; h.drawImage(IM.metal, 0, 0, S, S); h.scale(S / R / 2, S / R / 2); h.translate(R, R);
    h.font = '900 16.5px "Barlow Condensed", "Bricolage Grotesque", system-ui, sans-serif'; h.textAlign = "center"; h.textBaseline = "middle"; h.lineJoin = "round"; h.lineWidth = 1.8; h.strokeStyle = "rgba(0,0,0,.5)"; h.fillStyle = "#fff";
    BVB.sim.CASES.forEach((v) => { h.strokeText(v, 0, -83); h.fillText(v, 0, -83); h.rotate(P); });
    dessus = c;
  }
  // Où est la petite bille k : elle court à l'envers de la roue en ralentissant, puis tombe et rebondit de case en case.
  function place(b, i, k, tourne) {
    const p = b.pret ? 1 : Math.max(0, Math.min(1, b.charge)), chute = 0.72, cible = tourne - Math.PI / 2 + i * TOUR / N, f = 1 - p, loin = (9 + k * 2) * TOUR * f * f * (0.35 + 0.65 * f) * (k ? -1 : 1);
    let r = R - 5; if (p > chute) { const z = (p - chute) / (1 - chute); r = (INT + MID) / 2 + (R - 5 - (INT + MID) / 2) * Math.pow(1 - z, 2) * Math.abs(Math.cos(z * 11)) ; }
    return [cible + loin, r];
  }
  function dessiner(ctx, b, temps, ech = 1) {
    if (!b.roul) return; charger(); if (reste) return; if (!dessus) ecrireChiffres();
    const k = b.r / 48 * ech, tourne = temps * 0.55, pret = b.pret, gagne = b.roul.gagne;
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k);
    if (pret) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(temps * 8); const t = 150; ctx.drawImage(BVB.halo("#ffc93a"), -t, -t, t * 2, t * 2); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; }
    ctx.rotate(tourne); ctx.globalAlpha = FOND; ctx.drawImage(IM.cases, -R, -R, R * 2, R * 2); ctx.globalAlpha = NETS; ctx.drawImage(dessus, -R, -R, R * 2, R * 2); ctx.globalAlpha = 1;
    if (pret) { const a = -Math.PI / 2 + gagne * TOUR / N, p = TOUR / N / 2; ctx.strokeStyle = "#fff3b0"; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, 0, EXT + 1, a - p, a + p); ctx.arc(0, 0, INT - 1, a + p, a - p, true); ctx.closePath(); ctx.stroke(); }   // la case gagnante s'allume
    ctx.rotate(-tourne);
    b.roul.cases.forEach((i, n) => {
      const [a, r] = place(b, i, n, tourne), x = Math.cos(a) * r, y = Math.sin(a) * r, perdue = pret && i !== gagne; ctx.globalAlpha = perdue ? 0.45 : 1;
      ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath(); ctx.arc(x + 1.2, y + 1.6, 6.3, 0, TOUR); ctx.fill(); ctx.drawImage(IM.bille, x - 6.2, y - 6.2, 12.4, 12.4);
    });
    ctx.restore();
  }
  // Le numéro tombé, en grand au-dessus de la bille, jusqu'au choc.
  function numero(ctx, b, temps, haut = true) {
    if (!b.roul || !b.pret) return; const v = b.roul.vaut, age = Math.max(0, (b.t - b.roul.n) / 240), k = (age < 0.12 ? 0.4 + age * 8 : age < 0.24 ? 1.36 - (age - 0.12) * 3 : 1 + 0.04 * Math.sin(temps * 8)) * b.r / 48, d = (haut ? R + 22 : R - 5) * b.r / 48, y = !haut || b.y - d < 24 ? b.y + d : b.y - d;
    ctx.save(); ctx.translate(b.x, y); ctx.scale(k, k); ctx.fillStyle = teinte(v); ctx.strokeStyle = OR; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, 0, 21, 0, TOUR); ctx.fill(); ctx.stroke(); ctx.strokeStyle = "#1a0f00"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, 23.3, 0, TOUR); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = '900 25px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(v, 0, 1.5); ctx.restore();
  }
  BVB.roulette = { dessiner, numero, teinte };
})();
