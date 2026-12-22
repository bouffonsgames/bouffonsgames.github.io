// Ball vs Ball : explosions et impacts vus de dessus, en couches (affichage seulement, Canvas 2D).
//
//   const vfx = new BVB.ImpactVFXSystem({ max: 32 });
//   vfx.spawn({ preset: "bomb", x, y, radius: 130, seed: 7, color: "#ff4d5e" });
//   vfx.spawn({ preset: "missile", x, y, angle });      // angle : axe du cône de projection, en radians (sans angle : gerbe ronde)
//   vfx.spawn({ preset: "cannon", x, y, angle, radius: 22 });
//   Partout : radius, intensity, seed, duration (sinon, ceux du préréglage), color.
//   vfx.update(dt);                      // dt en secondes
//   vfx.drawUnder(ctx);                  // sous les billes : lumière au sol, fumée, boule de feu
//   vfx.drawOver(ctx);                   // par-dessus : débris, étincelles, onde de choc, flash
//   ctx.translate(vfx.shakeX, vfx.shakeY)   secousse amortie, à appliquer avant de dessiner la scène
//   if (vfx.hitstop > 0) …               temps d'arrêt conseillé (0 si l'option hitstop est coupée)
//
// Réglages : PRESETS ci-dessous ; vfx.layers.<couche> = true/false pour isoler une couche (voir COUCHES) ; vfx.seek(t) place tout
// à l'instant t (en secondes). Page d'essai, les trois côte à côte : apercu-impacts.html.
//
// Chronologie, en part de la durée : flash → expansion (onde, feu, lumière) → dissipation (débris, fumée).
//   bomb 1,15 s : flash 0,045 · onde 0,30 · lumière 0,42   |   missile 0,55 s : 0,07 · 0,34 · 0,45   |   cannon 0,30 s : 0,11 · 0,42 · 0,40
//
// Tout mouvement est une formule de l'âge (freinage exponentiel), pas une accumulation : même rendu à 30 ou 144 images/s, retour en
// arrière possible, et même graine = même image. Particules dans des tampons fixes, réutilisés : rien n'est alloué pendant le rendu.
(() => {
  const BVB = (typeof window !== "undefined" ? (window.BVB = window.BVB || {}) : {});
  const COUCHES = ["flash", "onde", "fumee", "feu", "etincelles", "debris", "lumiere"];
  const NF = 15, NB = 15, NE = 40, NBR = 16, ND = 13, TAU = Math.PI * 2;   // nuages, langues de feu, étincelles, braises, débris (par explosion)
  // Préréglages. nf, nb, ne, nbr, nd : nombre de nuages, langues de feu, étincelles, braises, débris (au plus NF, NB, NE, NBR, ND).
  // tempo : vitesse de l'horloge des particules (1 = celle de la bombe) ; cone : demi-ouverture de la gerbe (π = tout autour), dont « axe » est la part
  // de particules envoyées dans le cône ; flash et onde : [part de la durée, taille ou épaisseur, force] ; noyau : cœur blanc, en secondes.
  const PRESETS = {
    bomb: { radius: 130, duration: 1.15, tempo: 1, cone: Math.PI, axe: 1, nf: 15, nb: 15, ne: 40, nbr: 16, nd: 13, flash: [0.045, 1, 1], onde: [0.3, 13, 1], lumiere: [0.42, 0.85], suie: 0.8, fumee: 0.72, noyau: 0.15, etincelle: 1, eclat: 1, saut: 9, shake: 7.5 },
    missile: { radius: 66, duration: 0.55, tempo: 1.7, cone: 0.95, axe: 0.78, nf: 9, nb: 7, ne: 32, nbr: 10, nd: 7, flash: [0.07, 1.15, 0.95], onde: [0.34, 6, 0.85], lumiere: [0.45, 0.75], suie: 0.4, fumee: 0.78, noyau: 0.13, etincelle: 1.45, eclat: 1.05, saut: 6, shake: 2.4 },
    cannon: { radius: 38, duration: 0.3, tempo: 2.3, cone: 0.72, axe: 0.86, nf: 4, nb: 0, ne: 17, nbr: 0, nd: 5, flash: [0.11, 1.25, 1], onde: [0.42, 3.4, 0.95], lumiere: [0.4, 0.5], suie: 0, fumee: 0.42, noyau: 0, etincelle: 2, eclat: 0.95, saut: 3, shake: 1 },
  };
  const lisse = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
  const freine = (v, k, t) => (v / k) * (1 - Math.exp(-k * t));             // distance parcourue avec un freinage k
  function graine(s) { let x = (s * 2654435761) >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }

  // ------------------------------------------------------------------ Textures, fabriquées une seule fois
  let TEX = null;
  const DEBRIS = {};   // éclats par couleur de joueur
  const toile = (l, h) => { const c = document.createElement("canvas"); c.width = l; c.height = h; return c; };
  function bruit(R) {   // bruit lissé à 4 octaves
    const N = 32, T = new Float32Array(N * N); for (let i = 0; i < T.length; i++) T[i] = R();
    const v = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w), g = (p, q) => T[(q & 31) * N + (p & 31)]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
    return (x, y) => v(x, y) * 0.52 + v(x * 2.1 + 7, y * 2.1) * 0.27 + v(x * 4.3, y * 4.3 + 3) * 0.14 + v(x * 8.7 + 5, y * 8.7) * 0.07;
  }
  function peindre(taille, f) {   // f(x, y, r, sortie) avec x, y de -1 à 1
    const c = toile(taille, taille), g = c.getContext("2d"), im = g.createImageData(taille, taille), s = [0, 0, 0, 0];
    for (let j = 0; j < taille; j++) for (let i = 0; i < taille; i++) { const x = (i + 0.5) / taille * 2 - 1, y = (j + 0.5) / taille * 2 - 1; f(x, y, Math.sqrt(x * x + y * y), s); const k = (j * taille + i) * 4; for (let q = 0; q < 4; q++) im.data[k + q] = s[q]; }
    g.putImageData(im, 0, 0); return c;
  }
  // Boule de feu : 4 étapes de refroidissement. Le seuil monte à chaque étape : la flamme se troue et se déchire, elle ne fait pas que pâlir.
  const FEU = [[[255, 251, 238], [255, 216, 128], -0.02], [[255, 228, 150], [255, 146, 38], 0.08], [[255, 158, 58], [206, 62, 18], 0.2], [[176, 50, 26], [66, 20, 24], 0.34]];
  function textures() {
    if (TEX || typeof document === "undefined") return TEX;
    const R = graine(4242), feu = [[], [], [], []], froid = [], chaud = [];
    for (let v = 0; v < 4; v++) {
      const n = bruit(R), ox = R() * 9, oy = R() * 9;
      FEU.forEach(([c1, c2, seuil], e) => feu[e].push(peindre(112, (x, y, r, s) => {
        const d = 1 - r * 1.12 + (n(x * 2.3 + ox + 9, y * 2.3 + oy + 9) - 0.5) * 1.35 * Math.min(1, r * 1.6 + 0.25), a = lisse(seuil, seuil + 0.24, d) * (1 - lisse(0.8, 1, r)), m = lisse(seuil + 0.1, seuil + 0.75, d);
        for (let q = 0; q < 3; q++) s[q] = c2[q] + (c1[q] - c2[q]) * m; s[3] = a * 255;
      })));
      const m = bruit(R), px = R() * 9, py = R() * 9;
      const nuage = (sombre, clair) => peindre(128, (x, y, r, s) => {
        const X = x * 2 + px + 9, Y = y * 2 + py + 9, h = m(X, Y), d = 1 - r * 1.08 + (h - 0.5) * 1.15 * Math.min(1, r + 0.35), a = Math.pow(lisse(0.02, 0.62, d), 1.15) * (1 - lisse(0.75, 1, r));
        const l = Math.max(0, Math.min(1, 0.42 + (m(X - 0.16, Y - 0.16) - m(X + 0.16, Y + 0.16)) * 2.6 - (x + y) * 0.13 + (h - 0.5) * 0.5));   // volume : lumière venant d'en haut à gauche
        for (let q = 0; q < 3; q++) s[q] = sombre[q] + (clair[q] - sombre[q]) * l; s[3] = a * 235;
      });
      froid.push(nuage([22, 26, 40], [104, 114, 142])); chaud.push(nuage([64, 26, 22], [226, 118, 52]));
    }
    const rond = (arrets) => { const c = toile(128, 128), g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [p, k] of arrets) r.addColorStop(p, k); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c; };
    TEX = { feu, froid, chaud,
      flash: rond([[0, "rgba(255,253,244,1)"], [0.22, "rgba(255,244,208,.92)"], [0.5, "rgba(255,196,96,.34)"], [1, "rgba(255,140,40,0)"]]),
      lueur: rond([[0, "rgba(255,190,96,.75)"], [0.35, "rgba(255,138,46,.32)"], [0.7, "rgba(200,70,24,.09)"], [1, "rgba(160,40,20,0)"]]),
      suie: rond([[0, "rgba(6,8,18,.62)"], [0.55, "rgba(6,8,18,.34)"], [1, "rgba(6,8,18,0)"]]) };
    return TEX;
  }
  function debris(couleur) {   // 8 éclats : 4 d'acier sombre, 2 à la couleur du joueur, 2 d'acier clair (canon) ; biseaux clairs d'un côté, sombres de l'autre
    if (DEBRIS[couleur]) return DEBRIS[couleur];
    const R = graine(99), l = [];
    for (let i = 0; i < 8; i++) {
      const c = toile(48, 48), g = c.getContext("2d"), n = 4 + (i % 3), p = [], peint = i === 4 || i === 5, clair = i > 5, al = 0.55 + R() * 0.45;
      for (let k = 0; k < n; k++) { const a = (k + 0.7 * R()) * TAU / n, r = 13 + R() * 8; p.push([24 + Math.cos(a) * r, 24 + Math.sin(a) * r * al]); }
      const forme = () => { g.beginPath(); p.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
      const d = g.createLinearGradient(8, 8, 40, 40); d.addColorStop(0, peint ? couleur : clair ? "#e3e9f5" : "#7d889f"); d.addColorStop(0.5, peint ? couleur : clair ? "#a3aec4" : "#434c60"); d.addColorStop(1, peint ? couleur : clair ? "#58627a" : "#1d2331"); forme(); g.fillStyle = d; g.fill();
      g.save(); forme(); g.clip(); if (peint) { const o = g.createLinearGradient(8, 8, 40, 40); o.addColorStop(0, "rgba(255,255,255,.28)"); o.addColorStop(0.45, "rgba(0,0,0,0)"); o.addColorStop(1, "rgba(10,4,16,.62)"); g.fillStyle = o; g.fillRect(0, 0, 48, 48); }
      g.lineWidth = 3.2; for (let k = 0; k < n; k++) { const [x1, y1] = p[k], [x2, y2] = p[(k + 1) % n], h = (x1 + x2) / 2 + (y1 + y2) / 2 < 48; g.strokeStyle = h ? "rgba(226,234,250,.6)" : "rgba(8,10,20,.45)"; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
      g.restore(); l.push(c);
    }
    return (DEBRIS[couleur] = l);
  }

  // ------------------------------------------------------------------ Une explosion (réutilisée : tampons fixes)
  class Explosion {
    constructor() {
      this.actif = false; this.age = 0;
      const t = (n) => new Float32Array(n);
      this.f = { a: t(NF), v: t(NF), r: t(NF), t0: t(NF), rot: t(NF), vr: t(NF), i: new Uint8Array(NF) };
      this.b = { a: t(NB), v: t(NB), r: t(NB), t0: t(NB), rot: t(NB), vr: t(NB), d: t(NB), i: new Uint8Array(NB) };
      this.e = { a: t(NE), v: t(NE), k: t(NE), d: t(NE), l: t(NE), c: new Uint8Array(NE) };
      this.p = { a: t(NBR), v: t(NBR), d: t(NBR), r: t(NBR), o: t(NBR) };
      this.d = { a: t(ND), v: t(ND), z: t(ND), r: t(ND), rot: t(ND), vr: t(ND), d: t(ND), i: new Uint8Array(ND) };
    }
    lancer(o) {
      const R = graine((o.seed ?? 1) + 11), { f, b, e, p, d } = this, P = (this.P = PRESETS[o.preset] || PRESETS.bomb), rond = P.cone > 3 || o.angle == null, ax = o.angle || 0;
      this.x = o.x; this.y = o.y; this.rayon = o.radius ?? P.radius; this.force = o.intensity ?? 1; this.duree = o.duration ?? P.duration; this.D = this.duree * P.tempo;  this.eclats = debris(o.color || "#ff4d5e");
      this.age = 0; this.actif = true; this.phase = R() * TAU; this.sang = R() < 0.5 ? -1 : 1;
      for (let i = 0; i < P.nf; i++) { const c = i < P.nf / 3; f.a[i] = (i + R() * 0.8) * TAU / (c ? P.nf / 3 : P.nf * 2 / 3); f.v[i] = (c ? 0.5 : 1.5) + R() * (c ? 0.5 : 1.1); f.r[i] = 0.2 + R() * 0.13; f.t0[i] = 0.015 + R() * 0.07; f.rot[i] = R() * TAU; f.vr[i] = (R() - 0.5) * 1.6; f.i[i] = i & 3; }
      for (let i = 0; i < P.nb; i++) { const c = i < P.nb / 3; b.a[i] = (i + R()) * TAU / (c ? P.nb / 3 : P.nb * 2 / 3); b.v[i] = (c ? 0.7 : 2.6) + R() * (c ? 0.6 : 1.5); b.r[i] = (c ? 0.3 : 0.19) + R() * 0.1; b.t0[i] = c ? 0 : R() * 0.045; b.d[i] = 0.26 + R() * 0.2; b.rot[i] = R() * TAU; b.vr[i] = (R() - 0.5) * 4; b.i[i] = (i * 3) & 3; }
      for (let i = 0; i < P.ne; i++) { const vite = R(); e.a[i] = (i + R()) * TAU / P.ne; e.v[i] = 3.2 + 7 * vite * vite; e.k[i] = 4.5 + R() * 3; e.d[i] = 0.2 + R() * 0.38; e.l[i] = 0.9 + R() * 1.1; e.c[i] = R() < 0.3 ? 0 : R() < 0.6 ? 1 : 2; }
      for (let i = 0; i < P.nbr; i++) { p.a[i] = R() * TAU; p.v[i] = 1 + R() * 2.6; p.d[i] = 0.45 + R() * 0.5; p.r[i] = 1.1 + R() * 1.3; p.o[i] = R() * TAU; }
      for (let i = 0; i < P.nd; i++) { d.a[i] = (i + R() * 0.9) * TAU / P.nd; d.v[i] = 1.9 + R() * 2.8; d.z[i] = 0.5 + R() * 0.7; d.r[i] = 4.5 + R() * 5.5; d.rot[i] = R() * TAU; d.vr[i] = (R() - 0.5) * 26; d.d[i] = 0.6 + R() * 0.25; d.i[i] = P.nd > 7 ? i % 6 : i % 4 === 3 ? 4 + (i >> 2) % 2 : P === PRESETS.cannon ? 6 + (i & 1) : i % 4; }
      if (rond) return;   // gerbe orientée : l'essentiel part dans le cône, plus vite près de l'axe ; le reste s'étale sur les côtés
      const viser = (t, n, l, rapide, lent) => { for (let i = 0; i < n; i++) { if (i < n * P.axe) { const c = ((i + R()) / Math.ceil(n * P.axe) * 2 - 1); t.a[i] = ax + c * P.cone * l; t.v[i] *= rapide * (1.15 - 0.5 * c * c); } else { t.a[i] = ax + (R() < 0.5 ? -1 : 1) * (P.cone + R() * (Math.PI - P.cone)); t.v[i] *= lent; } } };
      viser(e, P.ne, 1, 1.35, 0.5); viser(p, P.nbr, 1.1, 1.3, 0.6); viser(d, P.nd, 1.1, 1.15, 0.7); viser(f, P.nf, 1.2, 1.35, 0.6); viser(b, P.nb, 1.05, 1.25, 0.2);
    }
  }

  // ------------------------------------------------------------------ Le système
  class ImpactVFXSystem {
    constructor({ max = 32, shake = 1, hitstop = 0 } = {}) {
      this.liste = Array.from({ length: max }, () => new Explosion()); this.suivante = 0;
      this.layers = {}; for (const c of COUCHES) this.layers[c] = true;
      this.shake = shake; this.dureeArret = hitstop; this.hitstop = 0; this.shakeX = this.shakeY = 0;
    }
    spawn(o) {
      textures();
      let x = null; for (const e of this.liste) if (!e.actif) { x = e; break; }
      if (!x) { x = this.liste[this.suivante]; this.suivante = (this.suivante + 1) % this.liste.length; }   // réserve pleine : la plus ancienne est reprise
      x.lancer(o); if (x.P === PRESETS.bomb) this.hitstop = Math.max(this.hitstop, this.dureeArret); this.secouer(); return x;
    }
    get active() { for (const e of this.liste) if (e.actif) return true; return false; }
    clear() { for (const e of this.liste) e.actif = false; this.hitstop = 0; this.shakeX = this.shakeY = 0; }
    seek(t) { for (const e of this.liste) if (e.actif) e.age = Math.max(0, t); this.secouer(); }
    update(dt) {
      dt = Math.max(0, dt);
      if (this.hitstop > 0) { const m = Math.min(this.hitstop, dt); this.hitstop -= m; dt -= m; }   // l'explosion attend, figée sur son flash
      for (let i = 0; i < this.liste.length; i++) { const e = this.liste[i]; if (e.actif && (e.age += dt) > e.duree) e.actif = false; }
      this.secouer();
    }
    secouer() {   // décroissance exponentielle, deux fréquences ; plusieurs explosions ne s'empilent pas sans limite
      let x = 0, y = 0;
      for (let i = 0; i < this.liste.length; i++) { const e = this.liste[i]; if (!e.actif || e.age > 0.45) continue; const a = e.P.shake * e.force * Math.min(1.25, e.rayon / e.P.radius) * Math.exp(-e.age * 11 * e.P.tempo) * this.shake; x += a * Math.sin(e.age * 78 + e.phase); y += a * Math.sin(e.age * 91 + e.phase * 1.7 + 1.3); }
      const l = Math.hypot(x, y), m = l > 10 ? 10 / l : 1; this.shakeX = x * m; this.shakeY = y * m;
    }
    drawUnder(ctx) {
      if (!TEX) return; const L = this.layers;
      for (let i = 0; i < this.liste.length; i++) { const e = this.liste[i]; if (!e.actif) continue; ctx.save(); ctx.translate(e.x, e.y); if (L.lumiere) this.lumiere(ctx, e); if (L.fumee) this.fumee(ctx, e); if (L.feu) this.feu(ctx, e); ctx.restore(); }
    }
    drawOver(ctx) {
      if (!TEX) return; const L = this.layers;
      for (let i = 0; i < this.liste.length; i++) { const e = this.liste[i]; if (!e.actif) continue; ctx.save(); ctx.translate(e.x, e.y); if (L.debris) this.debris(ctx, e); if (L.etincelles) this.etincelles(ctx, e); if (L.onde) this.onde(ctx, e); if (L.flash) this.flash(ctx, e); ctx.restore(); }
    }
    // Couche 5 — lumière chaude posée sur l'arène, et trace de suie qui s'efface
    lumiere(ctx, e) {
      const p = e.age / e.duree, R = e.rayon, s = lisse(0, 0.1, p) * (1 - lisse(0.55, 1, p)), l = Math.pow(1 - Math.min(1, p / e.P.lumiere[0]), 1.8);
      if (e.P.suie) { ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = e.P.suie * s; ctx.drawImage(TEX.suie, -R * 0.62, -R * 0.62, R * 1.24, R * 1.24); }
      if (l > 0.004) { const r = R * (1.35 + 0.25 * p); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.min(1, e.P.lumiere[1] * l * e.force); ctx.drawImage(TEX.lueur, -r, -r, r * 2, r * 2); }
    }
    // Couche 1 — fumée basse : poussée vers l'extérieur, freinée, chauffée par le feu au début puis froide
    fumee(ctx, e) {
      const f = e.f, R = e.rayon, D = e.D; ctx.globalCompositeOperation = "source-over";
      for (let i = 0; i < e.P.nf; i++) {
        const t = e.age * e.P.tempo - f.t0[i]; if (t <= 0) continue;
        const u = Math.min(1, t / (D - f.t0[i])), d = freine(f.v[i], 3.6, t) * R, r = R * f.r[i] * (0.55 + 1.05 * (1 - Math.exp(-3.4 * t)) + 0.2 * u), x = Math.cos(f.a[i]) * d, y = Math.sin(f.a[i]) * d;
        const a = lisse(0, 0.07, t) * Math.pow(1 - u, 1.35) * e.P.fumee, c = Math.exp(-t * 7.5), q = f.rot[i] + f.vr[i] * t * 0.6;
        ctx.save(); ctx.translate(x, y); ctx.rotate(q); ctx.globalAlpha = a * (1 - 0.7 * c); ctx.drawImage(TEX.froid[f.i[i]], -r, -r, r * 2, r * 2);
        if (c > 0.05) { ctx.globalAlpha = a * c; ctx.drawImage(TEX.chaud[f.i[i]], -r, -r, r * 2, r * 2); }
        ctx.restore();
      }
    }
    // Couche 2 — boule de feu : langues qui refroidissent du blanc au rouge sombre en se déchirant, et noyau blanc très bref
    feu(ctx, e) {
      const b = e.b, R = e.rayon;
      for (let i = e.P.nb - 1; i >= 0; i--) {
        const t = e.age * e.P.tempo - b.t0[i], vie = b.d[i] * (e.D / (e.P === PRESETS.bomb ? 1.15 : 0.935)), u = t / vie; if (t <= 0 || u >= 1) continue;
        const d = freine(b.v[i], 7.5, t) * R, r = R * b.r[i] * (0.5 + 0.95 * (1 - Math.exp(-13 * t))) * (1 - 0.12 * u), st = Math.min(2.999, u * 3.1), k = Math.floor(st), m = st - k, fin = 1 - lisse(0.72, 1, u);
        ctx.save(); ctx.translate(Math.cos(b.a[i]) * d, Math.sin(b.a[i]) * d); ctx.rotate(b.rot[i] + b.vr[i] * t);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = fin * (1 - m); ctx.drawImage(TEX.feu[k][b.i[i]], -r, -r, r * 2, r * 2);
        ctx.globalAlpha = fin * m; ctx.drawImage(TEX.feu[k + 1][b.i[i]], -r, -r, r * 2, r * 2);
        if (u < 0.3) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.3 * (1 - u / 0.3); ctx.drawImage(TEX.feu[1][b.i[i]], -r * 0.8, -r * 0.8, r * 1.6, r * 1.6); }
        ctx.restore();
      }
      const n = e.P.noyau ? 1 - (e.age * e.P.tempo) / e.P.noyau : 0; if (n > 0) { const r = R * (0.2 + 0.2 * (1 - n * n)); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = Math.sqrt(n); ctx.save(); ctx.rotate(e.phase + e.age * 3); ctx.drawImage(TEX.feu[0][1], -r, -r, r * 2, r * 2); ctx.restore(); }
    }
    // Couche 4 — débris : acier sombre et éclats peints ; petite hauteur simulée (ombre décalée, deux rebonds), puis friction
    debris(ctx, e) {
      const d = e.d, R = e.rayon; ctx.globalCompositeOperation = "source-over";
      for (let i = 0; i < e.P.nd; i++) {
        const t = e.age * e.P.tempo - 0.012, vie = d.d[i] * e.D, u = t / vie; if (t <= 0 || u >= 1) continue;
        const s = freine(d.v[i], 4.2, t) * R, x = Math.cos(d.a[i]) * s, y = Math.sin(d.a[i]) * s, T1 = 0.3 * d.z[i] + 0.06, T2 = T1 * 1.55;
        const h = t < T1 ? 4 * (t / T1) * (1 - t / T1) : t < T2 ? 1.3 * ((t - T1) / (T2 - T1)) * (1 - (t - T1) / (T2 - T1)) : 0, z = h * e.P.saut * d.z[i], r = d.r[i] * (1 + 0.32 * h) * e.P.eclat * (e.P === PRESETS.bomb ? Math.min(1.2, R / 130) : 0.62 * Math.min(1.2, R / e.P.radius)), a = 1 - lisse(0.62, 1, u), q = d.rot[i] + freine(d.vr[i], 3.4, t);
        ctx.globalAlpha = 0.34 * a; ctx.fillStyle = "#03050f"; ctx.beginPath(); ctx.ellipse(x + z * 0.5 + 1, y + z * 0.8 + 1.5, r * 0.85, r * 0.62, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(x, y - z * 0.35); ctx.rotate(q); ctx.globalAlpha = a; ctx.drawImage(e.eclats[d.i[i]], -r, -r, r * 2, r * 2); ctx.restore();
      }
    }
    // Couche 3 — étincelles (traits étirés selon leur vitesse) et braises (points qui flottent)
    etincelles(ctx, e) {
      const s = e.e, p = e.p, R = e.rayon, T = e.age * e.P.tempo, L = e.P.etincelle; ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (let c = 0; c < 3; c++) {
        ctx.strokeStyle = c === 0 ? "#fff3d2" : c === 1 ? "#ffb545" : "#ff6a26";
        for (let i = 0; i < e.P.ne; i++) {
          if (s.c[i] !== c) continue; const u = T / s.d[i]; if (u >= 1) continue;
          const d = freine(s.v[i], s.k[i], T) * R * 0.62 * Math.sqrt(L) + R * 0.06, v = s.v[i] * Math.exp(-s.k[i] * T) * R, l = Math.min(R * 0.3 * L, v * 0.034 * L + 1.2), g = 16 * e.age * e.age, x = Math.cos(s.a[i]), y = Math.sin(s.a[i]);   // g : très légère retombée
          ctx.globalAlpha = Math.min(1, (1 - u) * 1.5) * Math.min(1, e.force); ctx.lineWidth = s.l[i] * (1 - 0.6 * u); ctx.beginPath(); ctx.moveTo(x * d, y * d + g); ctx.lineTo(x * Math.max(0, d - l), y * Math.max(0, d - l) + g); ctx.stroke();
        }
      }
      ctx.fillStyle = "#ff8a34";
      for (let i = 0; i < e.P.nbr; i++) {
        const u = T / (p.d[i] * e.D); if (u >= 1) continue; const d = freine(p.v[i], 3.4, T) * R, w = Math.sin(T * 9 + p.o[i]);
        ctx.globalAlpha = (1 - u) * (0.62 + 0.3 * w); ctx.beginPath(); ctx.arc(Math.cos(p.a[i]) * d + w * 1.6, Math.sin(p.a[i]) * d + 10 * e.age * e.age, p.r[i] * (1 - 0.5 * u), 0, TAU); ctx.fill();
      }
    }
    // Couche 0 — onde de choc : s'arrête exactement au rayon des dégâts. Un liseré sombre juste derrière donne l'impression que le sol se déforme.
    onde(ctx, e) {
      const u = e.age / (e.P.onde[0] * e.duree); if (u >= 1) return;
      const r = e.rayon * (0.1 + 0.9 * (1 - Math.pow(1 - u, 3))), a = Math.pow(1 - u, 1.25) * e.P.onde[2], w = e.P.onde[1] * Math.pow(1 - u, 1.6) + 1;
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.34 * a; ctx.strokeStyle = "#04060f"; ctx.lineWidth = w * 0.9; ctx.beginPath(); ctx.arc(0, 0, Math.max(0.5, r - w * 1.05), 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "#ffc478"; ctx.globalAlpha = 0.16 * a; ctx.lineWidth = w * 2; ctx.beginPath(); ctx.arc(0, 0, Math.max(0.5, r - w * 0.6), 0, TAU); ctx.stroke();
      ctx.strokeStyle = "#fff0d6"; ctx.globalAlpha = 0.8 * a; ctx.lineWidth = Math.max(0.9, w * 0.26); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    }
    flash(ctx, e) {
      const u = e.age / (e.P.flash[0] * e.duree); if (u >= 1) return;
      const r = e.rayon * (0.62 + 0.4 * u) * e.P.flash[1]; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.min(1, (1 - u * u) * e.P.flash[2] * e.force); ctx.drawImage(TEX.flash, -r, -r, r * 2, r * 2);
    }
  }
  ImpactVFXSystem.COUCHES = COUCHES; ImpactVFXSystem.PRESETS = PRESETS; ImpactVFXSystem.preparer = textures;
  BVB.ImpactVFXSystem = ImpactVFXSystem;
  if (typeof addEventListener !== "undefined") addEventListener("load", () => setTimeout(textures, 1200));
})();
