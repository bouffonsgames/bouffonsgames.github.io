// Ball vs Ball : la Bombe en sprites (affichage et sons seulement). Pièces préparées par outils/bvb_bombe_sprites.py.
// BVB.bombe.dessiner(ctx, x, y, place, e, pr, sec)   e : taille ; pr : mèche brûlée (0 → 1) ; sec : durée de la mèche en secondes
// BVB.bombe.clics(pr)                                nombre de clignotements déjà faits (un clic à chaque fois qu'il augmente)
// BVB.bombe.boom(fx, e, coul)                        explosion
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/bombe/", VERSION = 1, IM = {}, COUL = [], BOMBES = [];
  const FOND = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d"];   // couleurs des joueurs (COULEURS du jeu)
  const VIF = ["#ff1626", "#1488ff", "#0fdc72", "#ffb400"];      // les mêmes, plus vives, pour la lumière du voyant
  const COTE = 728 / 27, VOYANT = 76 / 27;                     // 27 px du dessin = 1 unité
  // Clignotements, en part de la mèche : lents au début, de plus en plus serrés, puis le voyant reste allumé
  const CLICS = [0.12, 0.34, 0.52, 0.66, 0.76, 0.835, 0.89, 0.93, 0.96];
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
  function dessiner(ctx, x, y, place, e, pr, sec) {
    const p = place % 4, n = clics(pr), dep = n ? (pr - CLICS[n - 1]) * sec : 9, l = n === CLICS.length ? 1 : Math.max(0, 1 - dep / 0.13);   // lumière du voyant
    const k = e * 1.65 * (1 + 0.05 * l + 0.1 * Math.max(0, (pr - 0.94) / 0.06));
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.globalAlpha = 0.28; ctx.fillStyle = "#050818"; ctx.beginPath(); ctx.arc(1.1, 1.9, 13.4, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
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
  function boom(fx, e, coul) {   // flash, souffle jusqu'au vrai rayon, flammes et éclats ; pas de ronds de fumée
    const r = e.rayon, H = Math.random;
    fx.lueur(e.x, e.y, r * 1.5, 0.22, "#fff3d0"); fx.lueur(e.x, e.y, r * 1.1, 0.4, "#ffa62e");
    fx.anneau(e.x, e.y, 14, r, 0.38, 5, "#ffcf6a"); fx.anneau(e.x, e.y, 8, r * 0.72, 0.45, 2.5, coul);
    for (let k = 0; k < 22; k++) { const an = H() * 6.283, v = r * (0.4 + 1.5 * H()); fx.feu(e.x, e.y, Math.cos(an) * v, Math.sin(an) * v, 0.28 + 0.3 * H(), 12 + 14 * H()); }
    for (let k = 0; k < 16; k++) { const an = (k + H()) * 0.3927, v = 380 + 420 * H(); fx.trait(e.x, e.y, Math.cos(an) * v, Math.sin(an) * v, 0.2 + 0.2 * H(), 2.2, k % 3 ? "#ffcf6a" : coul); }
  }
  BVB.bombe = { pret, dessiner, clics, boom };
  addEventListener("load", () => setTimeout(charger, 800));
})();
