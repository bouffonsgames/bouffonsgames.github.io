// Ball vs Ball : ombres et lumières sphériques des billes (joueurs, clones, toute bille à venir). Affichage seulement.
//
// BVB.marbre.drawMarbleShading(ctx, { radius, baseColor, lightAngle, specularStrength, rimStrength, hasPortrait, portrait, ppMaskMode })
//     dessine une bille centrée sur l'origine du repère courant. Ordre : base, sphère, reflet, contre-jour, photo.
//     Le texte et les ombres d'accessoires se posent ensuite, dans cet ordre :
// BVB.marbre.ombres(ctx, x, y, r, dessin, a, b, c, d)   rejoue « dessin(ctx, a, b, c, d) » en ombre courte, décalée selon la lumière et limitée à la sphère
// BVB.marbre.piece(ctx, image, x, y, w, h)              à la place de ctx.drawImage dans un accessoire : l'image, ou son ombre pendant « ombres »
// BVB.marbre.texte(ctx, txt, x, y, couleur)             texte blanc avec une ombre fine de la même teinte que la bille
// BVB.marbre.reflet(ctx, radius, base, photo)       pastille douce de « toy_soft », à poser après la photo ou la lettre
// BVB.marbre.reglages                                   valeurs par défaut (lumière, forces, ppMaskMode : "under_specular", "clean_ring", "medaillon", "pleine" ou "autocollant")
// BVB.marbre.couches                                    { base, sphere, specular, rim, ombres } : true ou false, pour inspecter chaque couche
//
// Les couches sont peintes une fois par (couleur, taille, lumière, forces, photo ou non), puis seulement posées : rien n'est alloué pendant le rendu.
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, HALO = 14;   // HALO : lueur autour d'une bille de rayon 48
  // Rendus : « toy_soft » (figurine peinte, douce), « old » (24 décembre, plus brillant), « flat » (couleur seule, pour comparer). Essai dans le vrai jeu : ajouter ?billes=old (ou flat) à l'adresse.
  const PRESETS = ["old", "toy_soft", "flat"], voulu = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("billes");
  const reglages = { shadingPreset: PRESETS.includes(voulu) ? voulu : "toy_soft", highlightOpacity: 0.26, edgeDarken: 0.4, rimOpacity: 0.1, ombreDouce: 0.35,   // choisis par l'utilisateur le 24 décembre
    lightAngle: Math.atan2(-0.65, -0.45), specularStrength: 0.5, rimStrength: 0.6, ombreStrength: 0.5, ppMaskMode: "medaillon", pvForme: "arc",
    rebondBas: 0.5, rebondDouceur: 5.5 };   // lumière du bas de la photo : intensité (0 à 1) et largeur du fondu (en unités, rayon de la bille = 48)
  const couches = { base: true, sphere: true, specular: true, rim: true, ombres: true };
  const borne = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);

  // ---- couleurs : éclaircir et assombrir sans griser
  function tsl(h) {
    if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    const [r, v, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, v, b), m = Math.min(r, v, b), l = (M + m) / 2, d = M - m;
    return [d ? ((M === r ? (v - b) / d + 6 : M === v ? (b - r) / d + 2 : (r - v) / d + 4) % 6) * 60 : 0, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
  }
  const TONS = new Map();
  function tons(base) {
    let t = TONS.get(base); if (t) return t; const [h, s, l] = tsl(base), gris = s < 0.12;
    const jaune = h > 34 && h < 70 ? (h - 28) : 0;   // l'or s'assombrit vers l'orange brun, pas vers le kaki
    const c = (dh, ks, kl, ajout = 0) => { const S = gris ? s : borne(s * ks, 0, 1), L = borne(l * kl + ajout, 0.04, 0.96); return (a = 1) => `hsla(${(h + dh + 360) % 360},${S * 100}%,${L * 100}%,${a})`; };
    t = { clair: c(0, 1.05, 1, (1 - l) * 0.24), base: c(0, 1, 1), moyen: c(-jaune * 0.35, 1.12, 0.74), sombre: c(-jaune * 0.6, 1.2, 0.46), profond: c(-jaune * 0.7, 1.25, 0.29), rebond: c(0, 1.1, 1, (1 - l) * 0.52), eclat: c(h > 330 || h < 20 ? 6 : 0, 1.2, 1.13),
      k: (f, a = 1) => c(f < 1 ? -jaune * (1 - f) * 0.9 : 0, 1 + Math.abs(f - 1) * 0.25, f)(a) };   // k(0.7) : 30 % plus sombre, à saturation égale
    TONS.set(base, t); return t;
  }

  // ---- couches peintes, dans un repère où le rayon vaut 48
  const R = 48, D = 2 * (R + HALO + 2);
  const TAILLES = [96, 160, 256, 400, 640];   // demi-tailles d'image disponibles : la plus proche au-dessus de la taille à l'écran
  const toile = (n, f) => { const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"); g.scale(n / D, n / D); g.translate(D / 2, D / 2); g.imageSmoothingQuality = "high"; f(g); return c; };
  const rad = (g, x0, y0, r0, x1, y1, r1, ...l) => { const q = g.createRadialGradient(x0, y0, r0, x1, y1, r1); for (let i = 0; i < l.length; i += 2) q.addColorStop(l[i], l[i + 1]); return q; };
  const disque = (g, f, r = R) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, T); g.fill(); };
  const lune = (g, dx, dy, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, R, 0, T); g.arc(dx, dy, r, 0, T, true); g.fill("evenodd"); };

  function peindreFond(g, base, lueur = 1) {   // 1. base : lueur courte et disque plein
    if (!couches.base) return; const c = tons(base);
    if (lueur > 0) { g.beginPath(); g.arc(0, 0, R + HALO, 0, T); g.arc(0, 0, R - 0.5, 0, T, true); g.fillStyle = rad(g, 0, 0, R - 1, 0, 0, R + HALO, 0, c.base(0.42 * lueur), 0.35, c.base(0.17 * lueur), 1, c.base(0)); g.fill(); }
    disque(g, c.base());
  }
  function peindreLumiere(g, base, ang, spec, rim, pp) {   // 2, 3 et 4 ; pp : 0 sans photo, 1 par-dessus une photo (translucide, jamais de voile clair)
    const c = tons(base), lx = Math.cos(ang), ly = Math.sin(ang);
    g.save(); g.beginPath(); g.arc(0, 0, R, 0, T); g.clip();
    if (couches.sphere) {
      if (!pp) disque(g, rad(g, lx * R * 0.44, ly * R * 0.44, 0, lx * R * 0.2, ly * R * 0.2, R * 1.2, 0, c.clair(), 0.28, c.base(), 0.46, c.base(), 0.74, c.moyen(), 0.97, c.sombre(), 1, c.sombre()));
      else disque(g, rad(g, lx * R * 0.3, ly * R * 0.3, R * 0.7, lx * R * 0.3, ly * R * 0.3, R * 1.3, 0, c.sombre(0), 0.5, c.sombre(0.3), 1, c.sombre(0.72)));
      disque(g, rad(g, lx * R * 0.07, ly * R * 0.07, R * 0.78, lx * R * 0.07, ly * R * 0.07, R * 1.07, 0, c.profond(0), 0.5, c.profond(0.16), 1, c.profond(0.6)));   // bord qui se courbe
    }
    if (couches.specular && spec > 0) {
      const tache = (d, a, b, al, net) => { g.save(); g.translate(lx * R * d, ly * R * d); g.rotate(ang + Math.PI / 2); g.scale(a / 10, b / 10); g.fillStyle = rad(g, 0, 0, 0, 0, 0, 10, 0, `rgba(255,255,255,${al})`, net, `rgba(255,255,255,${al * 0.86})`, 1, "rgba(255,255,255,0)"); g.beginPath(); g.arc(0, 0, 10, 0, T); g.fill(); g.restore(); };
      if (!pp) { tache(0.58, 17, 9.4, spec * 0.62, 0.3); tache(0.66, 9, 4, Math.min(1, spec * 1.5), 0.62); }
      else tache(0.8, 11, 3.2, spec * 0.95, 0.6);   // sur une photo : un petit croissant net, près du bord
      g.save(); g.translate(-lx * R * 0.66, -ly * R * 0.66); g.rotate(ang + Math.PI / 2); g.scale(1.5, 0.62); g.fillStyle = rad(g, 0, 0, 0, 0, 0, 13, 0, c.rebond((pp ? 0.08 : 0.16) * spec * 2), 1, c.rebond(0)); g.beginPath(); g.arc(0, 0, 13, 0, T); g.fill(); g.restore();   // rebond discret
    }
    if (couches.rim && rim > 0) { lune(g, lx * 2.3, ly * 2.3, R + 0.2, c.rebond(rim * 0.55)); lune(g, lx * 1.1, ly * 1.1, R + 0.1, c.rebond(rim)); }
    g.restore();
  }
  function peindreSocle(g, base) {   // sous les PV, avec une photo : la couleur du joueur remonte
    if (!couches.sphere) return; const c = tons(base); g.save(); g.beginPath(); g.arc(0, 0, R, 0, T); g.clip(); g.translate(0, R * 1.02); g.scale(1.6, 1); g.fillStyle = rad(g, 0, 0, 12, 0, 0, 24, 0, c.sombre(0.95), 0.62, c.sombre(0.84), 1, c.sombre(0)); g.beginPath(); g.arc(0, 0, 25, 0, T); g.fill(); g.restore();
  }

  // La peinture de la bille (même dégradé, même lumière), prolongée hors du rond : pour ce qui sort d'elle, comme le nœud du Ballon.
  function prolonger(g, base) {
    const c = tons(base), sombre = reglages.edgeDarken, px = -0.25 * R, py = -0.35 * R, q = g.createRadialGradient(px, py, 0, px, py, R * 1.43), doux = (x) => x * x * (3 - 2 * x);
    for (let i = 0; i <= 12; i++) { const u = i / 12; q.addColorStop(u, c.k(1 + 0.19 * (1 - doux(borne(u / 0.42))) - sombre * doux(borne((u - 0.36) / 0.62)))); } return q;
  }

  // ---- « toy_soft » : figurine peinte. Dégradé doux, bord assombri dans la teinte, filet de contre-jour à peine visible, aucun brillant.
  const doux = (x) => x * x * (3 - 2 * x);
  function peindreDoux(g, base, sombre, rim, sorte) {   // sorte : 0 bille, 2 lumière par-dessus une photo, 3 socle des PV
    const c = tons(base), px = -0.25 * R, py = -0.35 * R, loin = R * 1.43; g.save(); g.beginPath(); g.arc(0, 0, R, 0, T); g.clip();
    if (sorte === 3) { if (couches.sphere) { g.translate(0, R * 1.02); g.scale(1.6, 1); disque(g, rad(g, 0, 0, 12, 0, 0, 24, 0, c.k(1 - sombre * 0.9, 0.97), 0.6, c.k(1 - sombre * 0.8, 0.88), 1, c.k(1 - sombre * 0.8, 0)), 25); } g.restore(); return; }
    if (couches.sphere) {
      const q = g.createRadialGradient(px, py, 0, px, py, loin);
      for (let i = 0; i <= 12; i++) { const u = i / 12, clair = 0.19 * (1 - doux(borne(u / 0.42))), noir = sombre * doux(borne((u - 0.36) / 0.62)); q.addColorStop(u, sorte === 2 ? c.k(1 - sombre * 1.3, noir * 0.75) : c.k(1 + clair - noir)); }
      disque(g, q); disque(g, rad(g, px * 0.12, py * 0.12, R * 0.8, px * 0.12, py * 0.12, R * 1.06, 0, c.k(1 - sombre * 1.15, 0), 1, c.k(1 - sombre * 1.15, sorte === 2 ? 0.12 : 0.3)));
    }
    if (couches.rim && rim > 0) disque(g, rad(g, px * 0.17, py * 0.17, R * 0.95, px * 0.17, py * 0.17, R * 1.073, 0, c.rebond(0), 0.55, c.rebond(rim * 0.45), 1, c.rebond(rim)));
    g.restore();
  }
  function peindrePastille(g, op) {   // petite ellipse floue, inclinée de 35 degrés
    g.translate(-0.32 * R, -0.46 * R); g.rotate(-35 * Math.PI / 180); g.scale(0.25, 0.145); const q = g.createRadialGradient(0, 0, 0, 0, 0, R);
    for (let i = 0; i <= 10; i++) q.addColorStop(i / 10, `rgba(255,255,255,${op * (1 - doux(i / 10))})`); disque(g, q);
  }

  // ---- photos à plat, sans déformation : « medaillon » (incrustée), « pleine » (jusqu'au bord), « autocollant » (posée dessus)
  const MODES = ["under_specular", "clean_ring", "medaillon", "pleine", "autocollant"], RP = [0, 0, 0.8 * R, 0.925 * R, 0.6 * R], YP = [0, 0, 0, 0, -0.075 * R];
  // Forme du bas du médaillon, là où sont les PV (reglages.pvForme). HAUT(x) : hauteur où la photo s'arrête.
  const FORMES = ["arc", "croissant", "droite", "pilule", "chevron", "dome"], forme = () => Math.max(0, FORMES.indexOf(reglages.pvForme));
  // « arc » (en jeu) : le chiffre est posé directement sur l'anneau. « pilule » : la photo est un disque parfait, un seul arc de cercle ; la pilule des PV est posée par-dessus.
  const HAUT = [null, () => 99, () => 27.5, () => 99, (x) => 21 + 0.36 * Math.sqrt(x * x + 10), (x) => (Math.abs(x) < 22 ? 45.5 - Math.sqrt(484 - x * x) : 99)];
  function zoneFormee(g, f) {   // cercle de la photo coupé par HAUT, tracé point par point
    const r = f === 1 ? 0.75 * R : 0.8 * R, y = f === 1 ? -0.14 * R : 0, n = 160; g.beginPath(); g.arc(0, y, r, Math.PI, 0);
    for (let i = 1; i < n; i++) { const x = r * Math.cos(Math.PI * i / n); g.lineTo(x, Math.min(y + Math.sqrt(r * r - x * x), HAUT[f](x))); } g.closePath();
  }
  function peindrePilule(g, base, sombre, e) {   // PV dans une pilule de la couleur du joueur, posée sur la coque sans dépasser de la bille
    const c = tons(base), y = 29.5, h = 16.8; g.save(); g.beginPath(); g.arc(0, 0, R, 0, T); g.clip(); g.shadowColor = c.k(0.22, 0.55); g.shadowBlur = 2.6 * e; g.shadowOffsetY = 0.9 * e;
    const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, c.k(0.98)); q.addColorStop(1, c.k(1 - sombre * 0.62)); g.fillStyle = q; g.beginPath(); g.roundRect(-19.8, y, 39.6, h, h / 2); g.fill(); g.restore();
  }
  // Contour de la photo : un grand cercle, l'arc au-dessus des PV, et deux congés tangents. Rien que de vrais arcs de cercle, sans angle ni facette.
  function arcsPhoto() {
    const r = 0.8 * R, cy = 1.62 * R, rc = 1.08 * R, co = 0.1 * R, a = r - co, b = rc + co, y = (a * a - b * b + cy * cy) / (2 * cy), x = Math.sqrt(a * a - y * y);
    return { r, cy, rc, co, x, y, g1: Math.atan2(y, x), g2: Math.atan2(y - cy, x) };
  }
  // Lumière sur le bord de la cuvette : un ruban posé pile contre la photo (son côté intérieur passe dessous). Même épaisseur tout le long de l'arc du bas ; il s'affine sur les deux côtés jusqu'à disparaître.
  function peindreLisere(g, large, couleur) {
    const a = arcsPhoto(), P = [], debut = -Math.PI - a.g1;
    const arc = (cx, cy, r, d, f, s, k) => { const n = Math.max(12, Math.ceil(Math.abs(f - d) * r * 1.5)); for (let i = 0; i <= n; i++) { const t = d + (f - d) * i / n, nx = Math.cos(t) * s, ny = Math.sin(t) * s; P.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r, nx, ny, large * (k ? k(t) : 1)]); } };
    arc(0, 0, a.r, debut, a.g1, 1, (t) => Math.max(doux(borne((t + 0.55) / 1.25)), doux(borne(1 - (t - debut) / 0.75)))); arc(a.x, a.y, a.co, a.g1, a.g2 + Math.PI, 1); arc(0, a.cy, a.rc, a.g2, -Math.PI - a.g2, -1); arc(-a.x, a.y, a.co, -a.g2, Math.PI - a.g1, 1);
    g.fillStyle = couleur; g.beginPath(); for (const [x, y, nx, ny, w] of P) g.lineTo(x + nx * w, y + ny * w); for (let i = P.length - 1; i >= 0; i--) { const [x, y, nx, ny, w] = P[i]; g.lineTo(x - nx * Math.min(0.7, w), y - ny * Math.min(0.7, w)); } g.closePath(); g.fill();
  }
  function zone(g, m) {   // forme de la photo ; en bas, un arc laisse la place des PV sur la couleur du joueur
    const r = RP[m], y = YP[m]; const f = m === 2 ? forme() : 0; if (f && f !== 3) return zoneFormee(g, f); g.beginPath(); if (f === 3) { g.arc(0, 0, r, 0, T); return; } if (m === 4) { g.arc(0, y, r, 0, T); return; }
    const a = arcsPhoto(); g.arc(0, 0, a.r, Math.PI - a.g1, a.g1); g.arc(a.x, a.y, a.co, a.g1, a.g2 + Math.PI); g.arc(0, a.cy, a.rc, a.g2, -Math.PI - a.g2, true); g.arc(-a.x, a.y, a.co, -a.g2, Math.PI - a.g1); g.closePath();
  }
  function peindreCadre(g, base, sombre, rim, m, e) {   // e : pixels par unité (les ombres du canevas ignorent l'échelle)
    const c = tons(base);
    if (m === 3) { g.save(); zone(g, 3); g.clip(); peindreDoux(g, base, sombre, 0, 2); g.restore(); return; }
    if (m === 4) { g.save(); g.shadowColor = c.k(0.35, 0.6); g.shadowBlur = 5 * e; g.shadowOffsetX = 1.6 * e; g.shadowOffsetY = 2.6 * e; g.fillStyle = "#ffffff"; g.beginPath(); g.arc(0, YP[4], RP[4] + 2.4, 0, T); g.fill(); g.restore(); return; }
    if (forme() !== 0) return;
    // Rebond de lumière peint : 24 voiles très fins, du plus large au plus étroit, dans la couleur du joueur. Aucun bord visible.
    const n = 24, voile = c.eclat(1 - Math.pow(1 - borne(reglages.rebondBas, 0, 0.98), 1 / n)); for (let i = n; i > 0; i--) peindreLisere(g, reglages.rebondDouceur * Math.pow(i / n, 1.4), voile);
  }
  function peindreCreux(g, base, m, e) {   // ombre du bord sur la photo, en haut à gauche : elle est enfoncée dans la bille
    const c = tons(base);
    if (forme() === 3) {   // cuvette : ombre circulaire régulière, un peu plus marquée du côté de la lumière
      const r = RP[2], q = g.createRadialGradient(0.8, 1.2, r - 7, 0.8, 1.2, r + 1.4); for (let i = 0; i <= 8; i++) q.addColorStop(i / 8, c.k(0.22, 0.5 * Math.pow(i / 8, 2.2))); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r + 0.12, 0, T); g.fill(); return;
    }
    g.save(); zone(g, m); g.clip(); g.shadowColor = c.k(0.3, 0.75); g.shadowBlur = 5 * e; g.shadowOffsetX = 1.7 * e; g.shadowOffsetY = 2.4 * e; g.fillStyle = c.k(0.5); zone(g, m); g.rect(-60, -60, 120, 120); g.fill("evenodd"); g.restore();
  }

  // ---- cache
  const FONDS = new Map(), PHOTOS = Array.from({ length: 12 }, () => new WeakMap()), q8 = (x) => Math.round(borne(x, 0, 2) * 100);
  let ecran = 1;   // pixels réels par unité du repère de l'arène (mis à jour par le jeu)
  function rang(radius) { const n = D * radius / R * ecran; for (let i = 0; i < TAILLES.length; i++) if (TAILLES[i] >= n) return i; return TAILLES.length - 1; }
  const masque = () => (couches.base ? 1 : 0) | (couches.sphere ? 2 : 0) | (couches.specular ? 4 : 0) | (couches.rim ? 8 : 0);
  function image(base, ang, spec, rim, sorte, t, pr = 0) {   // sorte : 0 bille sans photo, 1 fond sous une photo fondue, 2 lumière sur la photo, 3 socle des PV, 4 fond autour d'une photo nette, 5 pastille, 6 à 8 cadre d'une photo à plat, 9 creux du médaillon, 10 pilule des PV ; pr : rang du rendu dans PRESETS
    let m = FONDS.get(base); if (!m) FONDS.set(base, (m = new Map()));
    const a = Math.round((((ang % T) + T) % T) * 100), cle = (((((((sorte > 5 ? forme() : 0) * 3 + pr) * 16 + sorte) * 8 + t) * 16 + masque()) * 700 + a) * 201 + q8(spec)) * 201 + q8(rim); let c = m.get(cle); if (c) return c;
    if (m.size > 60) m.clear();   // page de réglage : les vieux essais ne s'accumulent pas
    c = toile(TAILLES[t], (g) => {
      if (sorte >= 6) { const e = TAILLES[t] / D; if (sorte === 10) peindrePilule(g, base, spec, e); else if (sorte === 9) peindreCreux(g, base, 2, e); else peindreCadre(g, base, spec, rim, sorte - 4, e); return; }
      if (pr) { if (sorte === 5) { peindrePastille(g, spec); return; } if (sorte < 2 || sorte === 4) peindreFond(g, base, 0);   // aucune lueur autour de la bille
        if (pr === 1 && sorte !== 5) peindreDoux(g, base, spec, rim, sorte === 1 || sorte === 4 ? 0 : sorte); else if (pr === 2 && sorte === 3) peindreSocle(g, base); }
      else if (sorte < 2 || sorte === 4) { peindreFond(g, base); peindreLumiere(g, base, ang, sorte === 1 ? 0 : spec, sorte === 1 ? 0 : rim, 0); }
      else if (sorte === 2) peindreLumiere(g, base, ang, spec, rim, 1); else peindreSocle(g, base);
    }); m.set(cle, c); return c;
  }
  function photo(im, net) {   // légèrement bombée ; bord net (clean_ring) ou fondu dans la couleur (under_specular)
    const w = PHOTOS[net ? 1 : 0]; let c = w.get(im); if (c) return c; const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, m = Math.min(W, H), r = net ? R * 0.83 : R - 2;
    c = toile(400, (g) => {
      for (let i = 60; i > 0; i--) { const u = i / 60, k = net ? 0.8 : 0.94, s = Math.asin(u * k) / Math.asin(k) / u, e = 2 * r / m / s; g.save(); g.beginPath(); g.arc(0, 0, r * u, 0, T); g.clip(); g.drawImage(im, -W * e / 2, -H * e / 2, W * e, H * e); g.restore(); }
      if (!net) { g.globalCompositeOperation = "destination-in"; disque(g, rad(g, 0, 0, 0, 0, 0, R, 0, "#000", 0.79, "#000", 0.88, "rgba(0,0,0,0)", 1, "rgba(0,0,0,0)")); }
    }); w.set(im, c); return c;
  }
  function photoPlate(im, m) {
    const w = PHOTOS[m === 2 ? 5 + forme() : m]; let c = w.get(im); if (c) return c; const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, haut = m === 2 && forme() === 1, e = 2 * (haut ? 0.75 * R : RP[m]) / Math.min(W, H), y = haut ? -0.14 * R : YP[m];
    c = toile(400, (g) => { zone(g, m); g.clip(); g.drawImage(im, -W * e / 2, y - H * e / 2, W * e, H * e); }); w.set(im, c); return c;
  }
  const poser = (ctx, c, k) => ctx.drawImage(c, -D / 2 * k, -D / 2 * k, D * k, D * k);

  function drawMarbleShading(ctx, o) {
    const radius = o.radius, k = radius / R, base = o.baseColor, ang = o.lightAngle ?? reglages.lightAngle, pr = Math.max(0, PRESETS.indexOf(o.shadingPreset || reglages.shadingPreset)), spec = pr ? reglages.edgeDarken : o.specularStrength ?? reglages.specularStrength, rim = pr ? reglages.rimOpacity : o.rimStrength ?? reglages.rimStrength, t = rang(radius), pp = o.hasPortrait && o.portrait;
    ctx.imageSmoothingQuality = "high";
    if (!pp) { poser(ctx, image(base, ang, spec, rim, 0, t, pr), k); return; }
    const m = MODES.indexOf(o.ppMaskMode || reglages.ppMaskMode), net = m === 1;
    if (m >= 2) {   // photo à plat
      poser(ctx, image(base, ang, spec, rim, 4, t, pr), k); if (m !== 3) poser(ctx, image(base, ang, spec, rim, m + 4, t, pr), k); poser(ctx, photoPlate(pp, m), k);
      if (m === 3) poser(ctx, image(base, ang, spec, rim, 7, t, pr), k); else if (m === 2) { poser(ctx, image(base, ang, spec, rim, 9, t, pr), k); if (reglages.pvForme === "pilule") poser(ctx, image(base, ang, spec, rim, 10, t, pr), k); } return;
    }
    poser(ctx, image(base, ang, spec, rim, net ? 4 : 1, t, pr), k); poser(ctx, photo(pp, net), k);
    if (!net && pr < 2) poser(ctx, image(base, ang, spec, rim, 2, t, pr), k);
    poser(ctx, image(base, ang, spec, rim, 3, t, pr), k);
  }

  function reflet(ctx, radius, base, photo = false, preset = null) { if ((preset || reglages.shadingPreset) !== "toy_soft" || !couches.specular || reglages.highlightOpacity <= 0 || (photo && (reglages.ppMaskMode === "medaillon" || reglages.ppMaskMode === "autocollant"))) return; ctx.imageSmoothingQuality = "high"; poser(ctx, image(base, 0, reglages.highlightOpacity * (photo ? 0.6 : 1), 0, 5, rang(radius), 1), radius / R); }

  // ---- 5. ombres portées des accessoires
  const SIL = new WeakMap(), MARGE = 0.12; let passe = false, teinte = "#ff2430";
  function silhouette(im) {   // forme de l'accessoire, adoucie, dans un ton profond de la bille
    let m = SIL.get(im); if (!m) SIL.set(im, (m = new Map())); let c = m.get(teinte); if (c) return c;
    const e = Math.min(1, 220 / Math.max(im.width, im.height)), w = im.width * e, h = im.height * e, mx = w * MARGE, my = h * MARGE, f = 0.03 * Math.max(w, h);
    c = document.createElement("canvas"); c.width = Math.ceil(w + 2 * mx); c.height = Math.ceil(h + 2 * my); const g = c.getContext("2d"); g.globalAlpha = 0.14;
    for (let i = 0; i < 18; i++) { const a = i * 2.4, d = f * Math.sqrt(i / 17); g.drawImage(im, mx + Math.cos(a) * d, my + Math.sin(a) * d, w, h); }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-in"; g.fillStyle = tons(teinte).profond(); g.fillRect(0, 0, c.width, c.height); m.set(teinte, c); return c;
  }
  function piece(ctx, im, x, y, w, h) { if (passe) ctx.drawImage(silhouette(im), x - w * MARGE, y - h * MARGE, w * (1 + 2 * MARGE), h * (1 + 2 * MARGE)); else ctx.drawImage(im, x, y, w, h); }
  function ombres(ctx, x, y, r, base, dessin, a, b, c, d) {
    if (!couches.ombres || reglages.ombreStrength <= 0) return; const l = 0.085 * r, ang = reglages.lightAngle;
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, T); ctx.clip(); ctx.translate(-Math.cos(ang) * l, -Math.sin(ang) * l); ctx.globalAlpha *= reglages.shadingPreset === "toy_soft" ? reglages.ombreDouce : reglages.ombreStrength; passe = true; teinte = base;
    try { dessin(ctx, a, b, c, d); } finally { passe = false; ctx.restore(); }
  }

  // ---- 6. texte
  function texte(ctx, txt, x, y, base, e = 1) { const c = tons(base); ctx.fillStyle = c.ombreTexte ||= c.profond(0.5); ctx.fillText(txt, x + 0.5 * e, y + 1.3 * e); ctx.fillStyle = "#ffffff"; ctx.fillText(txt, x, y); }

  BVB.marbre = { drawMarbleShading, reflet, PRESETS, ombres, piece, texte, reglages, couches, tons, prolonger, get passe() { return passe; }, set ecran(v) { ecran = v; }, vider() { FONDS.clear(); } };
})();
