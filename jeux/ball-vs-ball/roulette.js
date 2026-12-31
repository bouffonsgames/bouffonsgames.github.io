// Ball vs Ball — la Roulette : une vraie roulette tourne autour de la bille, la petite bille blanche court dessus et tombe dans une case. Images de Gemini (sprites/roulette/, découpées par outils/bvb_roulette_pieces.py) ; les chiffres sont écrits ici.
// Le numéro est déjà tiré par la simulation (b.roul) : le dessin y mène la petite bille, au rythme de la recharge (b.charge).
(function () {
  "use strict";
  const TOUR = Math.PI * 2, N = 25, INT = 51, MID = 69, EXT = 95.5, R = 105, VERSION = 2, FOND = 0.5, NETS = 0.8, ROUGE = "#e0182d", NOIR = "#1b1d26", VERT = "#0f9a45";
  const IM = {}; let lance = false, reste = 4, dessus = null;
  function charger() { if (lance) return; lance = true; for (const n of ["cases", "metal", "bille", "bord"]) { const i = IM[n] = new Image(); i.onload = () => { reste--; }; i.src = `sprites/roulette/${n}.webp?v=${VERSION}`; } }
  const teinte = (v) => (v === 0 ? VERT : BVB.sim.ROUGES.has(v) ? ROUGE : NOIR);
  // Une seule fois : le métal doré et les chiffres sur le même calque. La case 0 est en haut, la bille du jeu cache le milieu.
  function ecrireChiffres() {
    const c = document.createElement("canvas"), h = c.getContext("2d"), P = TOUR / N, S = 640; c.width = c.height = S; h.drawImage(IM.metal, 0, 0, S, S); h.scale(S / R / 2, S / R / 2); h.translate(R, R);
    h.font = '900 16.5px "Barlow Condensed", "Bricolage Grotesque", system-ui, sans-serif'; h.textAlign = "center"; h.textBaseline = "middle"; h.fillStyle = "#fff";
    BVB.sim.CASES.forEach((v) => { h.fillText(v, 0, -83); h.rotate(P); });
    dessus = c;
  }
  // La roue s'ouvre et se referme comme une pupille : son bord doré garde son épaisseur et vient se coller à la bille, tout le reste rentre dessous.
  const FERME = 57, EP = 9.5, RESTE = 0.3, PART = 0.38, REVIENT = 0.55, RENTRE = 0.15, borne = (x) => Math.max(0, Math.min(1, x)), depuis = (b) => Math.max(0, (b.t - b.roul.n) / 240);   // en secondes ; FERME : rayon du bord doré quand il est collé à la bille ; EP : son épaisseur ; RENTRE : au choc, le numéro rentre d'abord, puis la roue s'ouvre
  const sorti = (b) => (b.roul.n - b.roul.avant.n) / 240 > RESTE + PART;   // le numéro a eu le temps de sortir avant le choc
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
    const age = depuis(b), av = b.roul.avant, ouv = pret ? fermeture(age) : av ? ouverture((age - (sorti(b) ? RENTRE : 0)) / REVIENT, borne(fermeture((b.roul.n - av.n) / 240))) : 1, va = borne(ouv), or = 1 - va;   // ouv : 1 = grande ouverte, 0 = refermée sur la bille
    const pose = (age - RESTE - PART) / 0.2, rho = FERME + (R - FERME) * ouv + (pret && pose > 0 && pose < 1 ? 4 * Math.sin(pose * Math.PI) : 0), z = (rho - EP) / (R - EP), tourne = temps * 0.55 + or * 2.6, entier = ouv === 1;   // rho : rayon du bord doré ; z : taille de ce qu'il y a dedans
    ctx.rotate(tourne);
    if (!entier) { const i = Math.round(borne(ouv) * 7), u = 110 * rho / (FERME + (R - FERME) * i / 7), C = IM.bord.width / 4; ctx.globalAlpha = NETS; ctx.drawImage(IM.bord, i % 4 * C, (i >> 2) * C, C, C, -u, -u, u * 2, u * 2); }   // le bord seul (8 tailles dans l'image)
    if (va < 0.002) { ctx.restore(); return; }
    ctx.scale(z, z); ctx.save(); if (!entier) { ctx.beginPath(); ctx.arc(0, 0, R - EP, 0, TOUR); ctx.clip(); }
    ctx.globalAlpha = FOND; ctx.drawImage(IM.cases, -R, -R, R * 2, R * 2); ctx.globalAlpha = NETS; ctx.drawImage(dessus, -R, -R, R * 2, R * 2); ctx.restore(); ctx.globalAlpha = va;
    if (pret) { const a = -Math.PI / 2 + gagne * TOUR / N, p = TOUR / N / 2; ctx.strokeStyle = "#fff3b0"; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, 0, EXT + 1, a - p, a + p); ctx.arc(0, 0, INT - 1, a + p, a - p, true); ctx.closePath(); ctx.stroke(); }   // la case gagnante s'allume
    ctx.rotate(-tourne);
    b.roul.cases.forEach((i, n) => {
      const [a, r0] = place(b, i, n, tourne), r = r0 > R - EP ? (rho - R + r0) / z : r0, x = Math.cos(a) * r, y = Math.sin(a) * r, perdue = pret && i !== gagne; ctx.globalAlpha = (perdue ? 0.45 : 1) * va;
      ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath(); ctx.arc(x + 1.2, y + 1.6, 6.3, 0, TOUR); ctx.fill(); ctx.drawImage(IM.bille, x - 6.2, y - 6.2, 12.4, 12.4);
    });
    ctx.restore();
  }
  // Le numéro tombé, tout seul : il monte de la bille une fois la roue refermée, reste au-dessus d'elle jusqu'au choc, puis redescend dedans et disparaît.
  function numero(ctx, b) {
    const q = b.roul && (b.pret ? b.roul : b.roul.avant); if (!q || (!b.pret && !sorti(b))) return; const age = (b.t - q.n) / 240 - RESTE - PART, fin = b.pret ? 0 : borne(depuis(b) / RENTRE); if (age <= 0) return; if (fin >= 1) return;
    const m = 1 - (1 - borne(age / 0.28)) ** 3, e = b.r / 48, k = (0.35 + 0.65 * m) * (1 - 0.55 * fin * fin) * (1 + 0.16 * Math.sin(borne(age / 0.28) * Math.PI)) * e, d = (30 + 50 * m * (1 - fin * fin)) * e;
    ctx.save(); ctx.translate(b.x, b.y - d); ctx.scale(k, k); ctx.font = '900 40px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const al = borne(age / 0.08) * (1 - fin * fin); ctx.globalAlpha = al * 0.4; ctx.fillStyle = "#000"; ctx.fillText(q.vaut, 0, 3.5); ctx.globalAlpha = al; ctx.fillStyle = "#fff"; ctx.fillText(q.vaut, 0, 1.5); ctx.restore();   // une ombre légère dessous, pour rester lisible sur toutes les maps
  }
  BVB.roulette = { dessiner, numero, teinte };
})();
