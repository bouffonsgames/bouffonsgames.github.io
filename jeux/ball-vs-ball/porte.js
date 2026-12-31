// Ball vs Ball — la porte du pouvoir Portail (outils/bvb_porte_pieces.py) : une porte d'hôtel en bois, encastrée dans le mur, d'où sort une lumière blanche.
// BVB.porte.dessiner(ctx, coul, ouv, temps) : repère déjà posé, mur en y = 0, arène en y > 0. ouv : 0 (absente) à 1 (grande ouverte).
(function () {
  "use strict";
  const VERSION = 1, IM = {}, NOMS = ["cadre", "battant", "lampe", "lumiere", "rayons"], X0 = -140, Y0 = -36, LX = 240, LY = 148, ETAPES = 12, lampes = {};
  let reste = NOMS.length, lance = false;
  function charger() { if (lance) return; lance = true; for (const n of NOMS) { const i = IM[n] = new Image(); i.onload = () => { reste--; }; i.src = `sprites/porte/${n}.webp?v=${VERSION}`; } }
  function lampe(coul) {   // la petite lampe du cadre, à la couleur du joueur : faite une seule fois par couleur
    if (lampes[coul]) return lampes[coul];
    const i = IM.lampe, c = document.createElement("canvas"), g = c.getContext("2d"); c.width = i.width; c.height = i.height;
    g.drawImage(i, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "screen"; g.globalAlpha = 0.12; g.drawImage(i, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "destination-in"; g.drawImage(i, 0, 0);
    return (lampes[coul] = c);
  }
  // Elle apparaît fermée (jusqu'à 0,2), puis le battant s'ouvre et la lumière sort.
  function dessiner(ctx, coul, ouv, temps) {
    charger(); if (reste || ouv <= 0) return;
    const la = Math.min(1, ouv / 0.2), o = Math.max(0, (ouv - 0.2) / 0.8), a = ctx.globalAlpha, w = IM.battant.width / 4, h = IM.battant.height / 3, k = Math.min(ETAPES - 1, Math.round(o * (ETAPES - 1)));
    ctx.save();
    if (o > 0) {
      ctx.globalAlpha = a * Math.min(1, o * 1.4); ctx.drawImage(IM.lumiere, X0, Y0, LX, LY);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = a * o * (0.75 + 0.25 * Math.sin(temps * 5)); ctx.drawImage(IM.rayons, X0, Y0, LX, LY);
      ctx.globalAlpha = a * o * (0.4 + 0.25 * Math.sin(temps * 3.7 + 2)); ctx.scale(-1, 1); ctx.drawImage(IM.rayons, X0 + 20, Y0, LX, LY); ctx.scale(-1, 1);   // des rayons croisés, qui bougent doucement
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = a * la; ctx.drawImage(IM.cadre, X0, Y0, LX, LY); ctx.drawImage(lampe(coul), X0, Y0, LX, LY);
    ctx.drawImage(IM.battant, (k % 4) * w, (k >> 2) * h, w, h, X0, Y0, LX, LY);
    ctx.restore();
  }
  // Par-dessus la bille : elle disparaît dans la lumière au lieu d'être coupée net.
  let voile = null;
  function eblouir(ctx, ouv) {
    if (reste || ouv <= 0.2) return;
    if (!voile) { voile = document.createElement("canvas"); voile.width = 120; voile.height = 40; const g = voile.getContext("2d"), d = g.createLinearGradient(0, 0, 0, 40); d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(0.3, "rgba(255,253,246,.62)"); d.addColorStop(1, "rgba(255,250,235,0)"); g.fillStyle = d; g.fillRect(0, 0, 120, 40); g.globalCompositeOperation = "destination-in"; const e = g.createLinearGradient(0, 0, 120, 0); e.addColorStop(0, "rgba(0,0,0,0)"); e.addColorStop(0.12, "#000"); e.addColorStop(0.88, "#000"); e.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = e; g.fillRect(0, 0, 120, 40); }
    const a = ctx.globalAlpha; ctx.globalAlpha = a * (ouv - 0.2) / 0.8; ctx.drawImage(voile, -62, 0, 124, 26); ctx.globalAlpha = a;
  }
  BVB.porte = { charger, dessiner, eblouir };
})();
