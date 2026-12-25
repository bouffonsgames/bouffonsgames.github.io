// Ball vs Ball : le Parasite. Des petites larves qui rampent sur le bord des ennemis, toujours dehors : jamais devant la photo ni les PV. Affichage seulement.
// Larve dessinée par Gemini, découpée et animée par outils/bvb_parasite_pieces.py (8 images).
// BVB.parasite.larves(ctx, b, temps)   les larves accrochées à la bille b
(() => {
  const BVB = (window.BVB = window.BVB || {}), VERSION = 1, TAILLE = 0.68, IM = new Image(); let pretes = false, lance = false;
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
  BVB.parasite = { pret, larves };
})();
