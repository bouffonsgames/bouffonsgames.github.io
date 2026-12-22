// Ball vs Ball : le Samouraï en sprites (affichage seulement). Pièces découpées par outils/bvb_samourai_sprites.py.
// BVB.samourai.dos(ctx, b, temps)               katana rangé derrière la bille ; il brille quand le coup spécial est prêt
// BVB.samourai.coiffe(ctx, b, temps)            chapeau, posé au-dessus de la photo
// BVB.samourai.frappe(ctx, b, portee, grand)    lame qui balaie et traînée effilée, jamais par-dessus la photo ; portee : distance réelle du coup
// Rien n'est alloué pendant le rendu.
(() => {
  const BVB = (window.BVB = window.BVB || {}), DOSSIER = "sprites/samourai/", VERSION = 1, IM = {}, C = { chapeau: [], katana: [] };
  const FOND = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d"], VIF = ["#ff1f2c", "#1c8cff", "#12dc74", "#ffae00"], CLAIR = ["#ff8f86", "#a9dcff", "#a4f5cb", "#ffe08a"];   // couleurs des joueurs, plus vives et plus claires pour la lumière
  const TAU = Math.PI * 2, DUREE = 0.26, lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  let reste = 4, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of ["chapeau", "chapeau_couleur", "katana", "katana_couleur"]) { const i = new Image(); i.onload = () => { if (!--reste) composer(); }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  function composer() {   // une fois au chargement : une version par couleur de joueur
    for (const coul of FOND) for (const n in C) {
      const im = IM[n + "_couleur"], t = document.createElement("canvas"), c = document.createElement("canvas"); t.width = c.width = im.width; t.height = c.height = im.height;
      const g = t.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0);
      const h = c.getContext("2d"); h.drawImage(IM[n], 0, 0); h.drawImage(t, 0, 0); C[n].push(c);
    }
  }
  const pret = () => { charger(); return C.katana.length === 4; };
  const sabre = (ctx, p) => ctx.drawImage(C.katana[p], -272 / 6.7, -100 / 6.7, 932 / 6.7, 160 / 6.7);   // garde en (0, 0), pointe à +97
  const ecoule = (b) => (b.t - b.katana) * BVB.sim.PAS;
  function dos(ctx, b, temps) {
    const p = b.place % 4, e = ecoule(b), r = b.katana > 0 ? lisse((e - DUREE * 0.8) / 0.16) : 1; if (r <= 0) return;   // sorti pendant le coup, puis il revient
    const k = b.r / 48;
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); ctx.rotate(-0.66 + 0.02 * Math.sin(temps * 2.2)); ctx.translate(-38 - 16 * (1 - r), 0); ctx.scale(1.36, 1.36); ctx.globalAlpha = r;
    sabre(ctx, p);
    if (b.superPret) {   // coup spécial prêt : la lame s'illumine, un reflet la parcourt
      const o = 0.85 + 0.15 * Math.sin(temps * 7), x = 6 + ((temps * 0.9) % 1) * 90, y = -2 - x * x * 0.00085;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.9 * o * r; ctx.save(); ctx.rotate(-0.07); ctx.drawImage(BVB.halo(VIF[p]), 14, -18, 104, 32); ctx.restore();
      ctx.globalAlpha = 0.45 * o * r; sabre(ctx, p); ctx.globalAlpha = 0.9 * r; ctx.drawImage(BVB.halo("#ffffff"), x - 7, y - 7, 14, 14);
    }
    ctx.restore();
  }
  function coiffe(ctx, b, temps) {
    const k = b.r / 48, v = Math.hypot(b.vx, b.vy) || 1, e = ecoule(b), coup = b.katana > 0 && e < 0.3 ? Math.sin((e / 0.3) * Math.PI) : 0;
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); ctx.rotate((b.vx / v) * 0.045 + 0.012 * Math.sin(temps * 2.6) + 0.05 * coup * (Math.cos(b.katanaA) < 0 ? -1 : 1)); ctx.translate(0, -1.6 * coup);
    ctx.globalAlpha = 0.2; ctx.fillStyle = "#070a1c"; ctx.beginPath(); ctx.ellipse(0, -34.5, 38, 3.4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;   // ombre du chapeau sur la bille
    ctx.drawImage(C.chapeau[b.place % 4], -462 / 7.4, -544 / 7.4, 924 / 7.4, 284 / 7.4); ctx.restore();
  }
  // Traînée : croissant effilé, fin au départ, plein près de la lame. R : bord extérieur (vraie portée) ; ep : épaisseur
  function croissant(ctx, R, a0, a1, ep, coul, al) {
    const N = 26, prof = (t) => Math.pow(t, 1.35) * Math.sqrt(1 - t) * 2.1;
    ctx.globalAlpha = al; ctx.fillStyle = coul; ctx.beginPath();
    for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N; if (i) ctx.lineTo(R * Math.cos(a), R * Math.sin(a)); else ctx.moveTo(R * Math.cos(a), R * Math.sin(a)); }
    for (let i = N; i >= 0; i--) { const t = i / N, a = a0 + (a1 - a0) * t, r = R - ep * prof(t); ctx.lineTo(r * Math.cos(a), r * Math.sin(a)); }
    ctx.closePath(); ctx.fill();
  }
  function frappe(ctx, b, portee, grand) {
    const e = ecoule(b); if (!(b.katana > 0) || e < 0 || e > DUREE) return;
    const p = b.place % 4, u = e / DUREE, R = b.r + portee, am = grand ? 1.75 : 1.3, m = 1 - Math.pow(1 - Math.min(1, u / 0.55), 3), fin = 1 - lisse((u - 0.5) / 0.5);
    const a0 = b.katanaA - am, a1 = a0 + (am + 0.55) * m, q = a0 + (a1 - a0) * lisse((u - 0.3) / 0.7) * 0.85, ep = (grand ? 34 : 19) * (0.55 + 0.45 * fin);
    ctx.save(); ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); ctx.arc(b.x, b.y, b.r + 0.5, 0, TAU); ctx.clip("evenodd"); ctx.translate(b.x, b.y);
    ctx.globalCompositeOperation = "lighter";
    croissant(ctx, R + 3, q, a1, ep * 1.7, VIF[p], 0.24 * fin); croissant(ctx, R + 1, q, a1, ep, VIF[p], 0.62 * fin); croissant(ctx, R, q, a1, ep * 0.6, CLAIR[p], 0.5 * fin); croissant(ctx, R, q, a1, ep * 0.24, "#fff6ee", 0.95 * fin);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1 - lisse((u - 0.72) / 0.28); ctx.rotate(a1 + 0.1); const k = R / 96; ctx.scale(k, k * 1.35); sabre(ctx, p);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.85 * fin * (1 - u); ctx.drawImage(BVB.halo("#ffffff"), 84, -23, 24, 24);   // éclat à la pointe
    ctx.restore();
  }
  BVB.samourai = { pret, dos, coiffe, frappe };
  addEventListener("load", () => setTimeout(charger, 800));
})();
