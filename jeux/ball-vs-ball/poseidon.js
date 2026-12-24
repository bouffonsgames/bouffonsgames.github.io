// Ball vs Ball : Poséidon niveau 1, le Harponneur (affichage seulement ; règles dans simulation.js, REGLES.harpon).
// La couronne et le harpon viennent de sprites/poseidon/ ; les maillons de la chaîne, les gouttes et les ventouses sont peints une fois au chargement, puis seulement posés : rien n'est alloué pendant le rendu.
// const po = BVB.harponneur.etat()   un état par combat
// po.evenement(e, bs, son)           lancer, planter, jeter, impact au mur
// po.maj(dt, bs)                     fait vivre l'eau
// po.dessous(ctx, bs)                sous les billes : traînées d'eau, chaîne et harpon en vol, gerbes au mur
// BVB.harponneur.couronne(ctx, b, temps)   couronne et petites ventouses, sur la bille
// po.main(ctx, b, po, cible)   harpon tenu à côté de la bille
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2;
  const EAU = ["#e6f8ff", "#7fd2ff", "#2f9bf0", "#1668c4"], TRAINE = ["#1668c4", "#1f7ddb", "#2f9bf0", "#56b8ff", "#8fd8ff", "#d8f4ff", "#ffffff"], TAL = [0.2, 0.35, 0.55, 0.8, 0.9, 1, 1];
  const lis = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), sec = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 4)), mix = (a, b, t) => a + (b - a) * t;
  const h01 = (i) => { const v = Math.sin(i * 127.1 + 7) * 43758.5453; return v - Math.floor(v); };
  // ---- pièces découpées par outils/bvb_poseidon_sprites.py : [x, y, largeur, hauteur] autour du point d'accroche (centre de la bille ; main qui tient le harpon)
  const PIECES = { couronne1: [-39.92, -90.49, 79.84, 55.18], harpon: [-85.34, -37.68, 227.65, 75.36] }, FOND = ["#ff2430", "#1f8fff", "#14c96c", "#ffb000"], DOSSIER = "sprites/poseidon/", VERSION = 1, IM = {}, C = {};
  let reste = 4, lance = false;
  function charger() {
    if (lance) return; lance = true;
    for (const n of Object.keys(PIECES).flatMap((n) => [n, n + "_couleur"])) { const i = new Image(); i.onload = () => { if (!--reste) composer(); }; i.src = `${DOSSIER}${n}.png?v=${VERSION}`; IM[n] = i; }
  }
  function composer() {   // une fois au chargement : une version par couleur de joueur
    for (const n in PIECES) C[n] = FOND.map((coul) => {
      const im = IM[n + "_couleur"], t = document.createElement("canvas"), c = document.createElement("canvas"); t.width = c.width = im.width; t.height = c.height = im.height;
      const g = t.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = coul; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0);
      const h = c.getContext("2d"); h.drawImage(IM[n], 0, 0); h.drawImage(t, 0, 0); return c;
    });
  }
  const pret = () => { charger(); return !!C.harpon; };
  const poser = (ctx, n, p) => { const z = PIECES[n]; ctx.imageSmoothingQuality = "high"; BVB.marbre.piece(ctx, C[n][p % 4], z[0], z[1], z[2], z[3]); };
  // ---- images peintes une fois
  const toile = (w, h, k, f) => { const c = document.createElement("canvas"); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const g = c.getContext("2d"); g.scale(k, k); f(g); return c; };
  const degrade = (g, a, b, l) => { const q = g.createLinearGradient(0, a, 0, b); l.forEach((v, i) => q.addColorStop(i / (l.length - 1), v)); return q; };
  const VENTOUSES = [["#a80f22", "#ff7d88"], ["#0d569c", "#7cc4ff"], ["#0a7a42", "#79eeb0"], ["#b07400", "#ffe08a"]].map(([f, c]) => toile(100, 100, 3, (g) => {   // l'indice de la pieuvre : trois petites ventouses au bord, en bas à gauche
    g.translate(50, 50);
    for (const [a, r] of [[2.66, 2.3], [2.44, 2.9], [2.18, 3.4]]) { const x = Math.cos(a) * 42.5, y = Math.sin(a) * 42.5; for (const [z, dy, q] of [[f, 0.8, 1.15], [c, 0, 1], [f, 0.3, 0.46]]) { g.fillStyle = z; g.beginPath(); g.arc(x, y + dy, r * q, 0, T); g.fill(); } }
  }));
  const MAILLON = [
    toile(24, 16, 2, (g) => { g.translate(12, 8); g.fillStyle = degrade(g, -6, 6, EAU); g.beginPath(); g.ellipse(0, 0, 10, 6.4, 0, 0, T); g.ellipse(0, 0, 5.6, 2.6, 0, 0, T, true); g.fill(); g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath(); g.ellipse(-3, -4.5, 3.6, 0.95, -0.18, 0, T); g.fill(); }),
    toile(24, 16, 2, (g) => { g.translate(12, 8); g.fillStyle = degrade(g, -2.6, 2.6, ["#ffffff", EAU[1], EAU[2]]); g.beginPath(); g.roundRect(-8, -2.4, 16, 4.8, 2.4); g.fill(); })];
  const GOUTTE = [EAU, ["#ffffff", "#ffffff"]].map((l) => toile(44, 24, 1.6, (g) => { g.translate(26, 12); g.fillStyle = degrade(g, -8, 8, l); g.beginPath(); g.moveTo(-24, 0); g.quadraticCurveTo(0, -12, 8, -8); g.quadraticCurveTo(19, 0, 8, 8); g.quadraticCurveTo(0, 12, -24, 0); g.fill(); }));
  function harpon(ctx, x, y, an, e, p) { ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.scale(e, e); if (pret()) poser(ctx, "harpon", p); ctx.restore(); }
  function couronne(ctx, b, temps) {
    if (!pret()) return; const k = b.r / 48, v = Math.hypot(b.vx, b.vy) || 1; ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); if (!BVB.marbre.passe) ctx.drawImage(VENTOUSES[b.place % 4], -50, -50, 100, 100);
    ctx.rotate(b.vx / v * 0.05 + 0.014 * Math.sin(temps * 2.4)); ctx.translate(0, 0.5 * Math.sin(temps * 3.1)); poser(ctx, "couronne1", b.place); ctx.restore();
  }
  function goutte(ctx, x, y, an, l, al, blanc) { ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.rotate(an); ctx.scale(l / 24, l / 24); ctx.imageSmoothingQuality = "high"; ctx.drawImage(GOUTTE[blanc ? 1 : 0], -26, -12, 44, 24); ctx.restore(); }
  function chaine(ctx, x0, y0, x1, y1, mou, ph, e) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy); if (d < 4) return; const n = Math.max(1, Math.round(d / (11.5 * e))), nx = -dy / d, ny = dx / d, an = Math.atan2(dy, dx);
    for (let q = 0; q < 2; q++) for (let i = q; i <= n; i += 2) { const u = i / n, w = mou * (Math.sin(u * Math.PI) + 0.25 * Math.sin(u * 9 + ph) * Math.sin(u * Math.PI)); ctx.save(); ctx.translate(x0 + dx * u + nx * w, y0 + dy * u + ny * w); ctx.rotate(an + mou * Math.PI * Math.cos(u * Math.PI) / d); ctx.scale(e, e); ctx.imageSmoothingQuality = "high"; ctx.drawImage(MAILLON[q], -12, -8, 24, 16); ctx.restore(); }
  }
  const TAILLE_H = 0.509, BOUT = 128 * TAILLE_H, ANNEAU = 78 * TAILLE_H;   // TAILLE_H : taille du harpon dans l'arène (réduite de moitié, puis remontée de 25 % et de 10 %, demandé le 23 décembre)
  //   // de la main à la pointe, et de la main à l'anneau

  class Etat {
    constructor() {
      this.temps = 0; this.gerbes = Array.from({ length: 4 }, () => ({ q: 9, x: 0, y: 0, an: 0, g: 0 }));
      this.b = Array.from({ length: 4 }, () => ({ an: null, rec: 0, retour: 9, rx: 0, ry: 0, ra: 0, plante: 9, px: 0, py: 0, pa: 0, vol: 9, vx: 0, vy: 0, jet: false }));
    }
    evenement(e, bs, son) {
      const v = this.b[(e.quoi === "harponMur" ? e.de : e.place) % 4];
      switch (e.quoi) {
        case "harponArme": son("pose", 0.35, 60); return true;
        case "harponLance": son("vwoosh", 0.9); son("katana", 0.4); return true;
        case "harponTouche": v.plante = 0; v.px = e.x; v.py = e.y; v.pa = e.ang; son("choc", 0.8, 40); son("garde", 0.6, 40); return true;
        case "harponJet": { const w = this.b[e.cible % 4]; w.jet = true; w.vol = 0; w.vx = e.x; w.vy = e.y; son("vwoosh", 1.2); return true; }
        case "harponMur": { let g = this.gerbes[0]; for (const o of this.gerbes) if (o.q > g.q) g = o; g.q = 0; g.x = e.x; g.y = e.y; g.an = e.ang; g.g = (g.g + 17) % 900; this.b[e.place % 4].jet = false; son("boom", 0.8); son("choc", 1); return true; }
      }
      return false;
    }
    maj(dt, bs) {
      this.temps += dt; for (const g of this.gerbes) if (g.q < 9) g.q += dt;
      for (const b of bs) {
        const v = this.b[b.place % 4], h = b.harpon; v.plante += dt; v.vol += dt; if (!b.jete) v.jet = false; if (!h) continue;
        if (h.etat === "retour") { if (v.retour > 8) v.retour = 0; v.retour += dt; } else { v.retour = 9; if (h.etat !== "pret" && h.etat !== "arme") { const c = Math.cos(h.ang), s = Math.sin(h.ang); v.rx = h.x - c * (BOUT - 15); v.ry = h.y - s * (BOUT - 15); v.ra = h.ang; } }
        v.rec += ((h.etat === "arme" ? 1 : 0) - v.rec) * Math.min(1, dt * 22);
        let but = h.etat === "arme" ? h.ang : null;   // au repos, le harpon suit l'ennemi le plus proche
        if (but === null) { let m = Infinity; for (const w of bs) if (w !== b && w.pv > 0) { const d = (w.x - b.x) ** 2 + (w.y - b.y) ** 2; if (d < m) { m = d; but = Math.atan2(w.y - b.y, w.x - b.x); } } }
        if (but === null) but = v.an ?? -0.6; if (v.an === null) v.an = but;
        let q = (but - v.an) % T; if (q > Math.PI) q -= T; else if (q < -Math.PI) q += T; v.an += q * Math.min(1, dt * (h.etat === "arme" ? 20 : 6));
      }
    }
    dessous(ctx, bs) {
      ctx.save();
      for (const g of this.gerbes) if (g.q < 1.7) this.gerbe(ctx, g);
      for (const b of bs) {
        if (b.jete && b.pv > 0) this.volee(ctx, b, this.b[b.place % 4]);
        const h = b.harpon; if (!h || b.pv <= 0) continue; const v = this.b[b.place % 4], k = b.r / 48;
        if (h.etat === "tient") this.tour(ctx, b, h, bs[h.cible]);
        if (h.etat === "lance" || h.etat === "tient") {   // la chaîne tendue, puis le harpon ; planté, sa pointe disparaît sous la bille
          const c = Math.cos(h.ang), s = Math.sin(h.ang), re = h.etat === "tient" ? 23 : 0, mx = h.x - c * (BOUT - re), my = h.y - s * (BOUT - re), ax = mx - c * ANNEAU, ay = my - s * ANNEAU;
          if ((ax - b.x) * c + (ay - b.y) * s > b.r - 6) chaine(ctx, b.x + c * (b.r - 4), b.y + s * (b.r - 4), ax, ay, h.etat === "lance" ? 12 * Math.sin(this.temps * 60) : 0, this.temps * 30, 0.72);
          harpon(ctx, mx, my, h.ang, TAILLE_H, b.place);
        } else if (h.etat === "retour") this.main(ctx, b, v, k);
        if (v.plante < 0.16 && h.etat === "tient") for (let i = 0; i < 9; i++) { const a = v.pa + Math.PI + (i / 8 - 0.5) * 2.4, d = 14 + 190 * v.plante; goutte(ctx, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, a, 20, 1 - v.plante / 0.16, i % 3 === 0); }
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    main(ctx, b, v, k = b.r / 48) {   // à côté de la bille ; au retour, il revient se ranger
      const c = Math.cos(v.an), s = Math.sin(v.an), av = (8 - 24 * v.rec) * k, x = b.x + c * av - s * 57 * k, y = b.y + s * av + c * 57 * k, h = b.harpon;
      if (h?.etat === "retour") { const u = lis(v.retour / 0.4), a = ((v.an - v.ra + Math.PI) % T + T) % T - Math.PI; harpon(ctx, mix(v.rx, x, u), mix(v.ry, y, u), v.ra + a * u, mix(TAILLE_H, TAILLE_H * k, u), b.place); return; }
      harpon(ctx, x, y, v.an, TAILLE_H * k, b.place);
    }
    tour(ctx, b, h, w) {   // traînée d'eau de l'ennemi qui tourne : elle s'allonge avec la vitesse
      if (!w) return; const L = mix(0.12, 1.25, h.fait * h.fait), n = 26, r0 = Math.hypot(w.x - b.x, w.y - b.y), sg = h.sens;
      for (let c = 0; c < 7; c++) {
        ctx.globalAlpha = TAL[c]; ctx.fillStyle = TRAINE[c]; const l = 40 * (1 - c * 0.135); ctx.beginPath();
        for (let i = 0; i <= n; i++) { const f = i / n, a = h.ang - sg * (L * (1 - f) + 0.12), r = r0 + 20 + 22 * Math.pow(f, 0.8); ctx.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); }
        for (let i = n; i >= 0; i--) { const f = i / n, a = h.ang - sg * (L * (1 - f) + 0.12), r = r0 + 20 + 22 * Math.pow(f, 0.8) - l * Math.pow(f, 0.7) * 1.25; ctx.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); }
        ctx.fill();
      }
      for (let i = 0; i < 12; i++) { const f = (h01(i) + this.temps * 1.7) % 1, a = h.ang - sg * (0.2 + f * L * 0.9), r = r0 + 34 + f * 46 * h01(i + 40); goutte(ctx, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, a + sg * (Math.PI / 2 - 0.5), 12 + 8 * h01(i + 9), (1 - f) * lis(h.fait * 4), false); }
    }
    volee(ctx, w, v) {   // lâché : une grande goutte derrière lui
      const an = Math.atan2(w.jete.dy, w.jete.dx), l = Math.min(200, (v.jet ? Math.hypot(w.x - v.vx, w.y - v.vy) : 0) * 1.4 + 40), k = w.r / 48; ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(an);
      for (let c = 0; c < 5; c++) { const L = l * (1 - c * 0.13), h = (50 - c * 9) * k; ctx.globalAlpha = c ? 1 : 0.9; ctx.fillStyle = TRAINE[c + 2]; ctx.beginPath(); ctx.moveTo(-L - 30, 0); ctx.quadraticCurveTo(-L * 0.4, -h * 1.05, 0, -h); ctx.quadraticCurveTo(h * 1.32, 0, 0, h); ctx.quadraticCurveTo(-L * 0.4, h * 1.05, -L - 30, 0); ctx.fill(); }
      ctx.restore();
    }
    gerbe(ctx, o) {   // impact au mur : fissures, gerbe d'eau, éclair blanc
      const q = o.q, g = o.g; ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.an);
      const f = 1 - lis((q - 1.1) / 0.6); ctx.globalAlpha = f;
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.9, l = (34 + 44 * h01(i + 3 + g)) * sec(q / 0.07), x1 = Math.cos(a) * l * 0.5, y1 = Math.sin(a) * l * 0.9, x2 = Math.cos(a + 0.25 * (h01(i + g) - 0.5)) * l * 0.62, y2 = Math.sin(a + 0.3 * (h01(i + g) - 0.5)) * l * 1.5; ctx.fillStyle = i % 2 ? "#dff4ff" : "#6fc6ff"; ctx.beginPath(); ctx.moveTo(0, y1 * 0.12 - 2.6); ctx.lineTo(x1, y1 - 1.8); ctx.lineTo(x2, y2); ctx.lineTo(x1 + 1.5, y1 + 1.8); ctx.lineTo(0, y1 * 0.12 + 2.6); ctx.fill(); }
      if (q < 0.75) {
        const u = sec(q / 0.4), z = 1 - lis((q - 0.28) / 0.42);
        for (let c = 0; c < 3; c++) { ctx.fillStyle = c === 0 ? "#2f9bf0" : c === 1 ? "#8fd8ff" : "#ffffff"; ctx.globalAlpha = c ? 1 : 0.85; for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.75, l = (70 + 85 * h01(i + 21 + g)) * u * (1 - c * 0.2), w = (15 + 8 * h01(i + 5 + g)) * (1 - c * 0.3) * z; ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(8, -w * 0.5); ctx.quadraticCurveTo(l * 0.55, -w * 0.55, l, 0); ctx.quadraticCurveTo(l * 0.55, w * 0.55, 8, w * 0.5); ctx.fill(); ctx.restore(); } }
        for (let i = 0; i < 20; i++) { const a = (h01(i + 60 + g) - 0.5) * 2.7, d = (150 + 330 * h01(i + 70 + g)) * q * (1 - q * 0.5); goutte(ctx, Math.cos(a) * d, Math.sin(a) * d, a, 13 + 9 * h01(i + g), z, i % 4 === 0); }
        if (q < 0.13) { ctx.globalAlpha = 1 - q / 0.13; ctx.fillStyle = "#ffffff"; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i * T / 16, r = i % 2 ? 26 : i % 4 ? 70 : 112; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); }
      }
      ctx.restore();
    }
  }
  BVB.harponneur = { etat: () => new Etat(), pret, couronne };
  addEventListener("load", () => setTimeout(charger, 900));
})();
