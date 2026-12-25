// Ball vs Ball : le Parasite. Des petites larves qui rampent sur le bord des ennemis, toujours dehors : jamais devant la photo ni les PV. Affichage seulement.
// Larve dessinée par Gemini, découpée et animée par outils/bvb_parasite_pieces.py (8 images).
// La balle Parasite : une ruche qui pousse dans son bord (3 alvéoles de chaque côté, puis 5, puis tout le tour), images de Gemini découpées par outils/bvb_parasite_ruche.py.
// BVB.parasite.larves(ctx, b, temps)   les larves accrochées à la bille b
// BVB.parasite.ruche(ctx, etat, niv, place, couleur, charge, temps)   sur la bille, dans son repère (centre, rayon 48), avant les PV ; etat = BVB.parasite.etat()
(() => {
  const BVB = (window.BVB = window.BVB || {}), VERSION = 2, TAILLE = 0.68, IM = new Image(); let pretes = false, lance = false;
  function pret() { if (!lance) { lance = true; IM.onload = () => { pretes = true; }; IM.src = `sprites/parasite/larve.webp?v=${VERSION}`; } return pretes; }
  function larves(ctx, b, temps) {
    if (!pret()) return; const l = b.parasites; let n = 0; ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.r / 48, b.r / 48); ctx.imageSmoothingQuality = "high";
    for (let k = l.length - 1; k >= 0 && n < 14; k--) {
      const q = l[k]; if (q.fin <= b.t) continue; n++;
      const age = (b.t - (q.n0 ?? b.t)) / 240, z = Math.min(1, 0.4 + age * 5) * Math.min(1, (q.fin - b.t) / 60), sens = Math.sin(q.ang * 7) < 0 ? -1 : 1, bond = age < 0.25 ? Math.sin(age / 0.25 * Math.PI) * 9 : 0;   // elle saute dessus, rampe, puis rapetisse
      let f = Math.floor(temps * 11 + q.ang * 3) % 8; if (f < 0) f += 8;
      ctx.save(); ctx.rotate(q.ang + Math.sin(temps * 1.1 + q.ang * 2) * 0.14 + Math.PI / 2); ctx.translate(0, -46.8 - bond); ctx.scale(z * sens * TAILLE, z * TAILLE); ctx.drawImage(IM, f * 360, 0, 360, 240, -18, -21, 36, 24); ctx.restore();
    }
    ctx.restore();
  }
  // Parois et creux peints avec la peinture de la bille, préparées une seule fois par couleur (l'accessoire ne tourne pas : jamais sur les PV ni la photo).
  const IMR = [], TETE = new Image(), LU = 156, HU = 136, KI = 7, K = 5, RUCHES = [], TETES = [null, [[0, 47, 1]], [[-25.5, 47, 1], [25.5, 47, 1]], [[0, 47, 1], [-51.4, 47, 0.97], [51.4, 47.8, 0.94]]];   // têtes : angle, distance, taille ; un trou sur deux reste vide, pour qu'on voie l'intérieur
  let reste = -1;
  function pretRuche() { if (reste < 0) { reste = 4; TETE.onload = () => { reste--; }; for (let n = 1; n < 4; n++) { const i = IMR[n] = new Image(); i.onload = () => { reste--; }; i.src = `sprites/parasite/ruche${n}.webp?v=${VERSION}`; } TETE.src = `sprites/parasite/tete.webp?v=${VERSION}`; } return !reste; }
  function preparer(niv, place, coul) {
    const neuf = () => { const c = document.createElement("canvas"); c.width = LU * K; c.height = HU * K; return c; }, W = LU * KI, H = HU * KI, c = RUCHES[niv * 4 + place] = neuf(), g = c.getContext("2d"), t = BVB.marbre.tons(coul).k; g.imageSmoothingQuality = "high";
    const calque = (g, i) => g.drawImage(IMR[niv], 0, i * H, W, H, 0, 0, LU * K, HU * K);
    calque(g, 0); g.globalCompositeOperation = "source-atop"; g.setTransform(K, 0, 0, K, LU * K / 2, HU * K / 2); g.fillStyle = BVB.marbre.prolonger(g, coul); g.fillRect(-LU, -HU, 2 * LU, 2 * HU); g.setTransform(1, 0, 0, 1, 0, 0);
    for (const [i, teinte] of [[2, t(1.25)], [1, t(0.34)], [3, t(0.2)], [4, t(0.62)]]) { g.globalCompositeOperation = i > 2 ? "source-over" : "source-atop"; const d = neuf(), e = d.getContext("2d"); calque(e, i); e.globalCompositeOperation = "source-in"; e.fillStyle = teinte; e.fillRect(0, 0, LU * K, HU * K); g.drawImage(d, 0, 0); }
    return c;
  }
  const etat = () => ({ sortie: 0 });
  function ruche(ctx, E, niv, place, coul, charge, temps) {   // dans le repère de la bille (centre, rayon 48)
    if (!pretRuche()) return; ctx.save(); ctx.imageSmoothingQuality = "high"; ctx.drawImage(RUCHES[niv * 4 + place % 4] || preparer(niv, place % 4, coul), -LU / 2, -HU / 2, LU, HU);
    E.sortie += (Math.max(0, Math.min(1, (charge - 0.3) / 0.7)) - E.sortie) * 0.15; const s = E.sortie;   // la larve pointe la tête quand elle est prête
    for (let c = -1; c < 2; c += 2) for (const [d, rho, t] of TETES[niv]) {   // cachée au fond de l'alvéole, elle avance jusqu'au bord ; le corps suit l'hexagone, le visage reste droit
      const a = d * Math.PI / 180, av = s * s * (3 - 2 * s), z = 17.6 * t * (0.6 + 0.4 * av) * (1 + (0.012 + 0.02 * av) * Math.sin(temps * 5 + c + d)), r = rho + 0.2 - 2.2 * (1 - av), clair = Math.max(0, Math.min(1, (av - 0.1) / 0.7));
      ctx.save(); ctx.translate(c * Math.cos(a) * r, Math.sin(a) * r); const tour = c * (a - Math.round(a / (Math.PI / 3)) * Math.PI / 3), base = ctx.globalAlpha;
      for (let k = clair < 1 ? 1 : 0; k >= 0; k--) { if (!k && clair <= 0) break; ctx.globalAlpha = k ? base : base * clair; ctx.save(); ctx.rotate(tour); ctx.drawImage(TETE, k * 352, 0, 176, 176, -z / 2, -z / 2, z, z); ctx.restore(); ctx.drawImage(TETE, k * 352 + 176, 0, 176, 176, -z / 2, -z / 2, z, z); }
      ctx.restore();
    }
    ctx.restore();
  }
  BVB.parasite = { pret, larves, etat, ruche, pretRuche };
})();
