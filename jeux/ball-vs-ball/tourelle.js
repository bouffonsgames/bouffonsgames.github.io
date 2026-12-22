// Ball vs Ball : la Tourelle en sprites (affichage seulement). Pièces découpées par outils/bvb_tourelle_sprites.py.
// BVB.tourelle.dessiner(ctx, x, y, ang, recul, place, e)   e : taille (1 = normale) ; recul du tube (1 → 0)
// BVB.tourelle.balle(ctx, x, y, ang, place, e)              balle avec sa petite traînée
// Rien n'est alloué pendant le rendu.
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/tourelle/", VERSION = 1, IM = {}, C = { socle: [], tete: [], balle: [] };
  const FOND = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d"];   // couleurs des joueurs (COULEURS du jeu)
  const U = 1 / 13, UB = 1 / 26;       // pixels du dessin → unités (socle et tête : 13 px, balle : 26 px)
  let reste = 7, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of ["socle", "socle_couleur", "tete", "tete_couleur", "balle", "balle_couleur", "tube"]) { const i = new Image(); i.onload = () => { if (!--reste) composer(); }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  function composer() {   // une fois au chargement : une version par couleur de joueur
    for (const coul of FOND) for (const n in C) {
      const im = IM[n + "_couleur"], t = document.createElement("canvas"), c = document.createElement("canvas"); t.width = c.width = im.width; t.height = c.height = im.height;
      const g = t.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0);
      const h = c.getContext("2d"); h.drawImage(IM[n], 0, 0); h.drawImage(t, 0, 0); C[n].push(c);
    }
  }
  const pret = () => { charger(); return C.balle.length === 4; };
  const bosse = (r) => (r > 0 ? Math.sin(r * Math.PI) : 0);
  function eclair(ctx, r) {   // flamme brève au bout du tube, juste après le tir
    const f = (r - 0.55) / 0.45; if (f <= 0) return;
    ctx.save(); ctx.translate(25, 0); ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.8 * f; ctx.drawImage(BVB.halo("#ffb52e"), -8, -8, 20, 16);
    for (let i = 0; i < 2; i++) { const l = (i ? 5 : 9) * (0.6 + 0.4 * f), w = i ? 1.2 : 2.2; ctx.globalAlpha = (i ? 0.95 : 0.7) * f; ctx.fillStyle = i ? "#fff3d0" : "#ff9a2e"; ctx.beginPath(); ctx.moveTo(-0.5, -w * 0.6); ctx.quadraticCurveTo(l * 0.4, -w, l, 0); ctx.quadraticCurveTo(l * 0.4, w, -0.5, w * 0.6); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function dessiner(ctx, x, y, ang, recul, place, e) {
    const p = place % 4, k = 2 * e;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.globalAlpha = 0.28; ctx.fillStyle = "#050818"; ctx.beginPath(); ctx.ellipse(1.2, 2, 15.5, 15, 0, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;   // ombre au sol, et fond du socle
    ctx.drawImage(C.socle[p], -195 * U, -195 * U, 390 * U, 390 * U);   // socle : centre du dessin (265, 290)
    ctx.rotate(ang);                                                   // tête : elle tourne autour de (655, 290)
    ctx.drawImage(IM.tube, 100 * U - bosse(recul) * 4.5, -60 * U, 235 * U, 120 * U);
    ctx.drawImage(C.tete[p], -140 * U, -132 * U, 260 * U, 264 * U);
    eclair(ctx, recul);
    ctx.restore();
  }
  function balle(ctx, x, y, ang, place, e) {
    const p = place % 4;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(e * 1.95, e * 1.95); ctx.translate(-1.5, 0);   // un peu en retrait : la pointe reste près de la vraie zone de contact
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.6; ctx.drawImage(BVB.halo(FOND[p]), -11, -8, 22, 16);
    ctx.fillStyle = FOND[p];
    for (let i = 0; i < 2; i++) { const l = i ? 13 : 21, w = i ? 1.3 : 2.1; ctx.globalAlpha = i ? 0.4 : 0.25; ctx.beginPath(); ctx.moveTo(-5, -w); ctx.lineTo(-5 - l, 0); ctx.lineTo(-5, w); ctx.closePath(); ctx.fill(); }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.drawImage(C.balle[p], -166 * UB, -70 * UB, 332 * UB, 140 * UB);
    ctx.restore();
  }
  BVB.tourelle = { pret, dessiner, balle };
  addEventListener("load", () => setTimeout(charger, 800));
})();
