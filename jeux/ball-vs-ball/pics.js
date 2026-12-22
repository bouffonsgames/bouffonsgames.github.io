// Ball vs Ball : Pics de poison en sprites (affichage seulement ; la bille reste celle du jeu, dessinée par-dessus).
// BVB.pics.bille(ctx, b, niv, temps)  pointes (et ronces aux niveaux 2 et 3) autour de la bille, à dessiner derrière elle
// BVB.pics.mur(ctx, couleur)          pic planté dans un mur ; repère déjà placé au pied du mur, +x vers l'arène
// BVB.pics.angle(niv, temps, k)       angle d'une pointe (pour les gouttes de poison)
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/pics/", VERSION = 1, IM = {};
  let reste = 4, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of ["pointe", "mur", "ronces", "grande"]) { const i = new Image(); i.onload = () => reste--; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  const pret = () => { charger(); return reste === 0; };
  // Angles des pointes ajoutées. Les ronces portent déjà 4 petites pointes : au niveau 3, les grandes vont entre elles.
  const ANGLES = [[-2.6, -0.5, 1.6], [2.36, 1.33, -2.13, -0.75], [3.14, 0.08, -1.45, 0.68]], VITESSE = [0.42, 0.3, 0.3];
  const angle = (niv, temps, k) => ANGLES[niv - 1][k % ANGLES[niv - 1].length] + temps * VITESSE[niv - 1];
  function piece(ctx, im, an, dist, h) {   // sprite pointe en haut : sa base est à « dist » du centre
    const l = (h * im.width) / im.height;
    ctx.save(); ctx.rotate(an + Math.PI / 2); ctx.drawImage(im, -l / 2, -dist - h, l, h); ctx.restore();
  }
  function bille(ctx, b, niv, temps) {
    const r = b.r, h = BVB.halo("#3ee08f");
    ctx.save(); ctx.translate(b.x, b.y);
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < ANGLES[niv - 1].length; k++) {
      const an = angle(niv, temps, k), d = r * 1.3, t = r * (niv === 3 ? 0.6 : 0.42);
      ctx.globalAlpha = 0.4 + 0.12 * Math.sin(temps * 3 + k * 2); ctx.drawImage(h, Math.cos(an) * d - t, Math.sin(an) * d - t, t * 2, t * 2);
    }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    if (niv === 1) for (let k = 0; k < 3; k++) piece(ctx, IM.pointe, angle(1, temps, k), r * (0.86 + 0.02 * Math.sin(temps * 3 + k * 2)), r * 0.76);
    if (niv === 3) for (let k = 0; k < 4; k++) piece(ctx, IM.grande, angle(3, temps, k), r * (0.82 + 0.02 * Math.sin(temps * 3 + k * 2)), r * 1.02);
    if (niv > 1) { const t = r * 1.65; ctx.rotate(temps * VITESSE[niv - 1]); ctx.drawImage(IM.ronces, -t, -t, t * 2, t * 2); }
    ctx.restore();
  }
  function mur(ctx, couleur) {
    const im = IM.mur, l = 50, h = (l * im.height) / im.width;
    ctx.fillStyle = couleur; ctx.beginPath(); ctx.roundRect(-5, -27, 8, 54, 3); ctx.fill();   // socle à la couleur du joueur
    ctx.save(); ctx.rotate(Math.PI / 2); ctx.drawImage(im, -l / 2, -h + 1, l, h); ctx.restore();
  }
  BVB.pics = { pret, bille, mur, angle };
  addEventListener("load", () => setTimeout(charger, 800));
})();
