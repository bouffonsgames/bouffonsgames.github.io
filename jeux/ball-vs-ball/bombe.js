// Ball vs Ball : la Bombe en sprites (affichage et sons seulement). Pièces préparées par outils/bvb_bombe_sprites.py.
// BVB.bombe.dessiner(ctx, x, y, place, e, pr, sec, h, rot)   e : taille ; pr : mèche brûlée (0 → 1) ; sec : durée de la mèche en secondes ;
//                                                          h : hauteur pendant le lancer (0 = au sol, 1 = en haut) ; rot : rotation
// BVB.bombe.clics(pr)                                nombre de clignotements déjà faits (un clic à chaque fois qu'il augmente)
// L'explosion est dans explosion-bombe.js.
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/bombe/", VERSION = 1, IM = {}, COUL = [], BOMBES = [];
  const FOND = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d"];   // couleurs des joueurs (COULEURS du jeu)
  const VIF = ["#ff1626", "#1488ff", "#0fdc72", "#ffb400"];      // les mêmes, plus vives, pour la lumière du voyant
  const COTE = 728 / 27, VOYANT = 76 / 27;                     // 27 px du dessin = 1 unité
  // Clignotements, en part de la mèche : lents au début, de plus en plus serrés, puis le voyant reste allumé
  const CLICS = [0.22, 0.38, 0.52, 0.66, 0.76, 0.835, 0.89, 0.93, 0.96];
  let reste = 2, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of ["bombe", "bombe_couleur"]) { const i = new Image(); i.onload = () => { if (!--reste) composer(); }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  function composer() {   // une fois au chargement : une version par couleur de joueur
    for (const coul of FOND) {
      const im = IM.bombe_couleur, t = document.createElement("canvas"), c = document.createElement("canvas"); t.width = c.width = im.width; t.height = c.height = im.height;
      const g = t.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0);
      const h = c.getContext("2d"); h.drawImage(IM.bombe, 0, 0); h.drawImage(t, 0, 0); COUL.push(t); BOMBES.push(c);
    }
  }
  const pret = () => { charger(); return BOMBES.length === 4; };
  const clics = (pr) => { let n = 0; while (n < CLICS.length && pr >= CLICS[n]) n++; return n; };
  function dessiner(ctx, x, y, place, e, pr, sec, h = 0, rot = 0) {
    const p = place % 4, n = clics(pr), dep = n ? (pr - CLICS[n - 1]) * sec : 9, l = n === CLICS.length ? 1 : Math.max(0, 1 - dep / 0.13);   // lumière du voyant
    const k = e * 1.65 * (1 + 0.05 * l + 0.1 * Math.max(0, (pr - 0.94) / 0.06)) * (1 + 0.4 * h);
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.globalAlpha = 0.28 - 0.1 * h; ctx.fillStyle = "#050818"; ctx.beginPath(); ctx.arc(1.1 + 9 * h, 1.9 + 14 * h, 13.4 * (1 - 0.25 * h), 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
    if (rot) ctx.rotate(rot);
    ctx.drawImage(BOMBES[p], -COTE / 2, -COTE / 2, COTE, COTE);
    ctx.globalAlpha = 0.55 * (1 - l); ctx.fillStyle = "#0a0d1c"; ctx.beginPath(); ctx.arc(0, 0, VOYANT, 0, 6.283); ctx.fill();   // éteint entre deux clignotements
    if (l > 0) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.3 * l; ctx.drawImage(COUL[p], -COTE / 2, -COTE / 2, COTE, COTE);
      ctx.globalAlpha = 0.85 * l; ctx.drawImage(BVB.halo(VIF[p]), -14, -14, 28, 28);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = l; ctx.fillStyle = VIF[p]; ctx.beginPath(); ctx.arc(0, 0, VOYANT, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 0.6 * l; ctx.fillStyle = "#fff1e0"; ctx.beginPath(); ctx.arc(-0.5, -0.7, VOYANT * 0.32, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }
  BVB.bombe = { pret, dessiner, clics };
  addEventListener("load", () => setTimeout(charger, 800));
})();
