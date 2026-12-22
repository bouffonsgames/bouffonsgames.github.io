// Ball vs Ball : le Canon en sprites (affichage seulement). Pièces découpées par outils/bvb_canon_sprites.py.
// BVB.canon.dessiner(ctx, b, ang, recul, place, niv)   canon collé au bord de la bille ; le tube recule quand il tire
// BVB.canon.boulet(ctx, q)                              boulet, cerclé et éclairé à la couleur de son propriétaire
// BVB.canon.bout(b, niv)                                distance du centre de la bille à la bouche du canon (pour la flamme du tir)
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/canon/", VERSION = 1, IM = {}, ANNEAUX = [];
  const FOND = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d"];   // couleurs des joueurs (COULEURS du jeu)
  const L = 700, H = 448, CREUX = 49, AXE = 224, BOUCHE = 694;    // repères du dessin, en pixels : creux du socle, axe du tube, bouche
  const PX = 1 / 11.9, TAILLE = [0.87, 0.76, 0.64];               // pixels → unités pour une bille de 48 ; taille selon le niveau
  let reste = 4, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of ["socle", "tube", "anneau", "boulet"]) {
      const i = new Image(); i.onload = () => { if (n === "anneau") teinter(i); reste--; }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i;
    }
  }
  function teinter(im) {   // une fois au chargement : l'anneau gris prend la couleur de chaque joueur
    for (const coul of FOND) {
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d");
      g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0); ANNEAUX.push(c);
    }
  }
  const pret = () => { charger(); return reste === 0; };
  const echelle = (b, niv) => (TAILLE[niv - 1] * PX * b.r) / 48;
  const bout = (b, niv) => b.r - 1 + (BOUCHE - CREUX) * echelle(b, niv);
  function dessiner(ctx, b, ang, recul, place, niv) {
    const k = echelle(b, niv), r = recul > 0 ? Math.sin(recul * Math.PI) * 62 : 0;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.translate(b.r - 1, 0); ctx.scale(k, k);
    ctx.drawImage(IM.tube, -CREUX - r, -AXE, L, H);
    ctx.drawImage(IM.socle, -CREUX, -AXE, L, H); ctx.drawImage(ANNEAUX[place % 4], -CREUX, -AXE, L, H);
    ctx.restore();
  }
  function boulet(ctx, q) {
    const R = q.r + 3, h = BVB.halo(FOND[q.place % 4]);
    ctx.save(); ctx.translate(q.x, q.y);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.7; ctx.drawImage(h, -R * 2.7, -R * 2.7, R * 5.4, R * 5.4);
    // traînée courte et effilée, à l'opposé du mouvement (trois gouttes emboîtées)
    ctx.save(); ctx.rotate(Math.atan2(q.vy, q.vx)); ctx.fillStyle = FOND[q.place % 4];
    for (let i = 0; i < 3; i++) {
      const l = R * (5.2 - i * 1.3), w = R * (1 - i * 0.24); ctx.globalAlpha = 0.16 + i * 0.05;
      ctx.beginPath(); ctx.moveTo(0, -w); ctx.quadraticCurveTo(-l * 0.45, -w * 0.7, -l, 0); ctx.quadraticCurveTo(-l * 0.45, w * 0.7, 0, w); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.fillStyle = FOND[q.place % 4]; ctx.beginPath(); ctx.arc(0, 0, R + 1.6, 0, 6.283); ctx.fill();
    ctx.drawImage(IM.boulet, -R * 1.13, -R * 1.13, R * 2.26, R * 2.26);
    ctx.restore();
  }
  BVB.canon = { pret, dessiner, boulet, bout };
  addEventListener("load", () => setTimeout(charger, 800));
})();
