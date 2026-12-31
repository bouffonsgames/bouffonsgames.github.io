// Ball vs Ball — la Roulette : une vraie roulette tourne autour de la bille, la petite bille blanche court dessus et tombe dans une case. Images de Gemini (sprites/roulette/, découpées par outils/bvb_roulette_pieces.py) ; les chiffres sont écrits ici.
// Le numéro est déjà tiré par la simulation (b.roul) : le dessin y mène la petite bille, au rythme de la recharge (b.charge).
(function () {
  "use strict";
  const TOUR = Math.PI * 2, N = 25, INT = 51, MID = 69, EXT = 95.5, R = 105, VERSION = 1, FOND = 0.5, NETS = 0.8, ROUGE = "#e0182d", NOIR = "#1b1d26", VERT = "#0f9a45", OR = "#f1c24b";
  const IM = {}; let lance = false, reste = 3, dessus = null, aura = null, reflet = null;
  function charger() { if (lance) return; lance = true; for (const n of ["cases", "metal", "bille"]) { const i = IM[n] = new Image(); i.onload = () => { reste--; }; i.src = `sprites/roulette/${n}.webp?v=${VERSION}`; } }
  const teinte = (v) => (v === 0 ? VERT : BVB.sim.ROUGES.has(v) ? ROUGE : NOIR);
  // Une seule fois : le métal doré et les chiffres sur le même calque. La case 0 est en haut, la bille du jeu cache le milieu.
  function ecrireChiffres() {
    const c = document.createElement("canvas"), h = c.getContext("2d"), P = TOUR / N, S = 640; c.width = c.height = S; h.drawImage(IM.metal, 0, 0, S, S); h.scale(S / R / 2, S / R / 2); h.translate(R, R);
    h.font = '900 16.5px "Barlow Condensed", "Bricolage Grotesque", system-ui, sans-serif'; h.textAlign = "center"; h.textBaseline = "middle"; h.fillStyle = "#fff";
    BVB.sim.CASES.forEach((v) => { h.fillText(v, 0, -83); h.rotate(P); });
    dessus = c;
  }
  // Une seule fois : la lueur dorée derrière la bille chargée, et les reflets qui courent sur le contour (comme les cartes dorées du Joker).
  function dorer() {
    const S = 400, E = S / 2 / 84, calque = () => { const c = document.createElement("canvas"), h = c.getContext("2d"); c.width = c.height = S; h.scale(E, E); h.translate(84, 84); return [c, h]; }, [a, g] = calque(), [c, h] = calque();
    const l = g.createRadialGradient(0, 0, 48, 0, 0, 83); l.addColorStop(0, "rgba(255,196,50,.95)"); l.addColorStop(0.35, "rgba(255,190,45,.48)"); l.addColorStop(1, "rgba(255,180,30,0)"); g.fillStyle = l; g.beginPath(); g.arc(0, 0, 83, 0, TOUR); g.fill();
    h.lineCap = "round"; h.strokeStyle = "#fff6c8"; for (const [e, al] of [[0.5, 0.22], [0.36, 0.3], [0.2, 0.5]]) for (const x of [0, 2.3, 4.2]) { h.globalAlpha = al; h.lineWidth = 2.6; h.beginPath(); h.arc(0, 0, (EXT + R) / 2 * FERME, x - e, x + e); h.stroke(); }
    aura = a; reflet = c;
  }
  // La roue s'ouvre et se referme comme une pupille : fermée, elle passe derrière la bille et son bord doré devient le contour de la bille.
  const FERME = 0.52, RESTE = 0.3, PART = 0.38, REVIENT = 0.55, MONTRE = 1, borne = (x) => Math.max(0, Math.min(1, x)), depuis = (b) => Math.max(0, (b.t - b.roul.n) / 240);   // en secondes ; FERME : taille de la roue fermée
  const fermeture = (age) => { const p = borne((age - RESTE) / PART); return 1 - p * p * (2.3 * p - 1.3); };   // elle gonfle un peu, puis se resserre d'un coup
  const ouverture = (p, d0) => { const q = borne(p) - 1; return d0 + (1 - d0) * (1 + q * q * (2.4 * q + 1.4)); };   // elle jaillit, dépasse un peu, puis se pose
  // Où est la petite bille k : elle court à l'envers de la roue en ralentissant, puis tombe et rebondit de case en case.
  function place(b, i, k, tourne) {
    const p = b.pret ? 1 : Math.max(0, Math.min(1, b.charge)), chute = 0.72, cible = tourne - Math.PI / 2 + i * TOUR / N, f = 1 - p, loin = (9 + k * 2) * TOUR * f * f * (0.35 + 0.65 * f) * (k ? -1 : 1);
    let r = R - 5; if (p > chute) { const z = (p - chute) / (1 - chute); r = (INT + MID) / 2 + (R - 5 - (INT + MID) / 2) * Math.pow(1 - z, 2) * Math.abs(Math.cos(z * 11)) ; }
    return [cible + loin, r];
  }
  function dessiner(ctx, b, temps, ech = 1) {
    if (!b.roul) return; charger(); if (reste) return; if (!dessus) ecrireChiffres();
    const k = b.r / 48 * ech, pret = b.pret, gagne = b.roul.gagne;
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k);
    const age = depuis(b), av = b.roul.avant, ouv = pret ? fermeture(age) : av ? ouverture(age / REVIENT, borne(fermeture((b.roul.n - av.n) / 240))) : 1, va = borne(ouv), or = 1 - va;   // ouv : 1 = grande ouverte, 0 = refermée sur la bille
    const pose = (age - RESTE - PART) / 0.2, z = (FERME + (1 - FERME) * ouv) * (pret && pose > 0 && pose < 1 ? 1 + 0.1 * Math.sin(pose * Math.PI) : 1), tourne = temps * 0.55 + or * 2.6; if (!aura) dorer();
    if (or > 0) { const u = 84 * (1 + 0.025 * Math.sin(temps * 9)) * (z / FERME < 1.35 ? z / FERME : 1.35); ctx.globalAlpha = or * (0.9 + 0.1 * Math.sin(temps * 9)); ctx.drawImage(aura, -u, -u, u * 2, u * 2); }
    ctx.scale(z, z);
    ctx.rotate(tourne); if (va > 0) { ctx.globalAlpha = FOND; ctx.drawImage(IM.cases, -R, -R, R * 2, R * 2); } ctx.globalAlpha = NETS + (1 - NETS) * or; ctx.drawImage(dessus, -R, -R, R * 2, R * 2); ctx.globalAlpha = va;
    if (or > 0.5) { const u = 84 / FERME, s = temps * 2.4; ctx.globalAlpha = or * 2 - 1; ctx.rotate(s); ctx.drawImage(reflet, -u, -u, u * 2, u * 2); ctx.rotate(-s); ctx.globalAlpha = va; }
    if (va <= 0) { ctx.restore(); return; }
    if (pret) { const a = -Math.PI / 2 + gagne * TOUR / N, p = TOUR / N / 2; ctx.strokeStyle = "#fff3b0"; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, 0, EXT + 1, a - p, a + p); ctx.arc(0, 0, INT - 1, a + p, a - p, true); ctx.closePath(); ctx.stroke(); }   // la case gagnante s'allume
    ctx.rotate(-tourne);
    b.roul.cases.forEach((i, n) => {
      const [a, r] = place(b, i, n, tourne), x = Math.cos(a) * r, y = Math.sin(a) * r, perdue = pret && i !== gagne; ctx.globalAlpha = (perdue ? 0.45 : 1) * va;
      ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath(); ctx.arc(x + 1.2, y + 1.6, 6.3, 0, TOUR); ctx.fill(); ctx.drawImage(IM.bille, x - 6.2, y - 6.2, 12.4, 12.4);
    });
    ctx.restore();
  }
  // Le numéro tombé : il sort de la bille, reste une seconde au-dessus d'elle, puis s'envole.
  function numero(ctx, b, temps, haut = true) {
    const q = b.roul && (b.pret ? b.roul : b.roul.avant); if (!q) return; const v = q.vaut, age = Math.max(0, (b.t - q.n) / 240), fin = borne((age - MONTRE) / 0.25); if (fin >= 1) return;
    const k = (age < 0.12 ? 0.3 + age * 8 : age < 0.24 ? 1.26 - (age - 0.12) * 2.2 : 1) * (1 - 0.4 * fin) * 1.25 * b.r / 48, d = (48 + 40 * (1 - (1 - borne(age / 0.15)) ** 2) + 26 * fin) * b.r / 48, y = haut && b.y - 88 * b.r / 48 < 30 ? b.y + d : b.y - d;
    ctx.save(); ctx.translate(b.x, y); ctx.scale(k, k); ctx.globalAlpha = 1 - fin; ctx.fillStyle = teinte(v); ctx.strokeStyle = OR; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, 0, 21, 0, TOUR); ctx.fill(); ctx.stroke(); ctx.strokeStyle = "#1a0f00"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, 23.3, 0, TOUR); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = '900 25px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(v, 0, 1.5); ctx.restore();
  }
  BVB.roulette = { dessiner, numero, teinte };
})();
