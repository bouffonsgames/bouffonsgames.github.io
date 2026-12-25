// Ball vs Ball : le Blast. Le blaster à coque blanche et double rail (image de Gemini, découpée par outils/bvb_blast_pieces.py) et son rayon d'énergie. Affichage seulement : la trajectoire et les dégâts viennent de simulation.js.
// Tout est peint une fois (bandes et éclats, par thème de couleur), puis seulement posé : rien n'est créé pendant le rendu.
// BVB.blast.rayon(ctx, o)     un segment, sous les billes. o : { x1, y1, x2, y2, temps, k (allumage, 0 à 1), echelle, theme, bouche (part du blaster), fin (dernier segment) }
// BVB.blast.impact(ctx, o)    la décharge. o : { x, y, nx, ny (normale de la surface touchée), temps, k, echelle, theme, taille, graine }
// BVB.blast.blaster(ctx, o)   l'arme et l'éclair de bouche. o : { x, y, r, angle, place, niv, charge (0 à 1), tir (0 à 1), reste (0 à 1), temps, theme, couleur (de la bille, pour l'ombre) }
// BVB.blast.vaisseau(ctx, o)  niveau 3 : les deux canons et l'armature autour de la bille, en une fois. Même o.
// BVB.blast.THEMES, BVB.blast.reglages : couleurs, largeurs, intensités
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, VERSION = 7, IM = [], borne = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), doux = (x) => x * x * (3 - 2 * x);
  const THEMES = {   // du bord vers le cœur
    blast: { aura: [168, 22, 128], bord: [112, 10, 92], gaine: [240, 26, 128], chaud: [255, 118, 186], coeur: [255, 246, 250] },
    renvoi: { aura: [40, 110, 190], bord: [16, 58, 120], gaine: [70, 176, 240], chaud: [176, 230, 255], coeur: [250, 254, 255] },   // renvoyé par un miroir
  };
  const reglages = { aura: 25, gaine: 11.5, coeur: 2.1, opaciteAura: 0.7, opaciteOnde: 0.42, vitesse: 520, tailles: [1, 1.15, 1.25], bouche: [0, 101.1, 106.1, 110.4] };   // demi-largeurs en unités de l'arène (la zone qui blesse fait 12) ; vitesse de défilement ; taille du blaster et distance du bout des rails, par niveau (bille de rayon 48)
  let reste = 16, lance = false;
  function pret() {
    if (!lance) { lance = true; for (let i = 0; i < 16; i++) { const m = IM[i] = new Image(); m.onload = () => { reste--; }; m.src = `sprites/blast/${i === 4 ? "barre" : i === 5 ? "ombre" : i < 4 ? "blaster1" + i : i < 10 ? "blaster2" + (i - 6) : i < 14 ? "vaisseau" + (i - 10) : i === 14 ? "barre3" : "ombre3"}.webp?v=${VERSION}`; } }   // 0 à 3 : niveau 1 ; 6 à 9 : niveau 2 ; 10 à 15 : le vaisseau du niveau 3
    return !reste;
  }
  const toile = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const mel = (a, b, t) => a + (b - a) * t, alea = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // ---- textures : une image de pixels calculée une fois. f(u, v) → [r, v, b, a], couleurs 0 à 255 et opacité 0 à 1
  function peindre(w, h, f) {
    const c = toile(w, h), g = c.getContext("2d"), d = g.createImageData(w, h), p = d.data;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const q = f((x + 0.5) / w, (y + 0.5) / h * 2 - 1); p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; p[i + 3] = 255 * borne(q[3]); }
    g.putImageData(d, 0, 0); return c;
  }
  const teinte = (a, b, t) => [mel(a[0], b[0], t), mel(a[1], b[1], t), mel(a[2], b[2], t)];
  // Coupe de la gaine : d = 0 au centre, 1 au bord. Prune au bord, magenta saturé, rose chaud vers le cœur.
  function coupe(c, d) {
    if (d >= 1) return [...c.bord, 0]; const col = d > 0.5 ? teinte(c.gaine, c.bord, doux(borne((d - 0.5) / 0.4))) : teinte(teinte(c.gaine, c.chaud, 0.5), c.gaine, doux(borne((d - 0.08) / 0.4)));
    return [...col, 0.94 * (1 - doux(borne((d - 0.66) / 0.34)))];
  }
  const PEINT = {};
  function textures(nom) {
    if (PEINT[nom]) return PEINT[nom]; const c = THEMES[nom], t = {};
    t.aura = peindre(4, 128, (u, v) => { const d = Math.abs(v); return [...teinte(c.gaine, c.aura, borne(d * 1.6)), Math.pow(1 - d, 2.2) * 0.75]; });
    // aura, gaine et cœur dans une seule bande (une pose au lieu de trois) ; retrait : part de la largeur, pour le départ effilé et la pointe
    const pile = (v, rg, rc, ra) => {
      const H = reglages.aura, y = Math.abs(v) * H, A = Math.pow(borne(1 - y / (H * ra)), 2) * reglages.opaciteAura, au = teinte(c.gaine, c.aura, borne(y / (H * 0.62))), G = coupe(c, y / (reglages.gaine * rg)), d = y / (reglages.coeur * 2.1 * rc), K = 1 - doux(borne((d - 0.36) / 0.64)), co = teinte(c.coeur, c.chaud, doux(borne((d - 0.42) / 0.5)));
      const a1 = G[3] + A * (1 - G[3]), a = K + a1 * (1 - K); if (a < 0.004) return [0, 0, 0, 0]; return [0, 1, 2].map((q) => (co[q] * K + (G[q] * G[3] + au[q] * A * (1 - G[3])) * (1 - K)) / a).concat(a);
    };
    t.corps = peindre(4, 160, (u, v) => pile(v, 1, 1, 1));
    t.depart = peindre(160, 160, (u, v) => { const x = borne((u - 0.3) / 0.7), av = borne(u / 0.3), q = pile(v, Math.max(0.05, 0.34 + 0.66 * doux(x)) * (u < 0.3 ? 0.001 : 1), Math.max(0.03, Math.pow(x, 0.6)), 0.25 + 0.75 * doux(borne(u * 1.5))); q[3] *= u < 0.3 ? av * av : 1; return q; });
    t.arrivee = peindre(80, 160, (u, v) => pile(v, 1 - 0.25 * u * u, Math.max(0.03, Math.pow(1 - u, 0.6)), 1 - 0.35 * u * u));
    t.onde = peindre(512, 96, (u, v) => {   // deux filets d'énergie qui se croisent, et des stries longues ; se raccorde bout à bout
      const a = 0.42 * Math.sin(u * T * 2) + 0.1 * Math.sin(u * T * 5 + 1), b = 0.42 * Math.sin(u * T * 2 + 2.6) + 0.1 * Math.sin(u * T * 3 + 4), f = Math.exp(-(((v - a) / 0.09) ** 2)) * (0.65 + 0.35 * Math.sin(u * T * 3)) + Math.exp(-(((v - b) / 0.075) ** 2)) * (0.55 + 0.35 * Math.sin(u * T * 4 + 2));
      const s = Math.max(0, Math.sin(u * T * 3 + v * 7) * Math.sin(u * T * 7 + v * 13 + 1.3)) * 0.28; return [...teinte(c.gaine, c.chaud, borne(f * 1.2)), (f * 0.95 + s) * (1 - doux(borne((Math.abs(v) - 0.6) / 0.35)))]; });
    t.bouche = peindre(200, 120, (u, v) => {   // éclair de bouche : une flamme courte vers l'avant et deux langues de côté, sans rond
      const x = u * 2 - 0.42, l = (cx, a, L, e) => { const X = (x - cx) * Math.cos(a) + v * Math.sin(a), Y = -(x - cx) * Math.sin(a) + v * Math.cos(a), k = X / L; return k < -0.12 || k > 1 ? 0 : Math.exp(-((Y / (e * Math.pow(borne((k + 0.12) / 0.35), 0.7) * Math.pow(1 - borne(k), 0.8) + 0.012)) ** 2)) * (1 - borne(k) * 0.55); };
      const f = Math.max(l(0, 0, 1.45, 0.3), l(0.02, 0.72, 0.85, 0.13), l(0.02, -0.72, 0.85, 0.13)), h = Math.max(0, 1 - Math.hypot(x * 1.1 - 0.12, v * 1.25)) ** 2 * 0.5; return [...(f > 0.45 ? teinte(c.chaud, c.coeur, doux((f - 0.45) / 0.55)) : teinte(c.gaine, c.chaud, f / 0.45)), borne(f * 1.05 + h)]; });
    t.eclat = peindre(160, 160, (u, v) => {   // décharge plaquée sur la surface (elle est à gauche) : lueur en demi-lune et pointes
      const x = u * 2 - 0.3, a = Math.atan2(v, x), r = Math.hypot(x, v), pics = 0.5 + 0.5 * Math.pow(Math.abs(Math.cos(a * 3.5 + 0.4)), 5) * (0.7 + 0.3 * Math.sin(a * 9)), f = borne(1 - r / (0.92 * pics + 0.06)), g = Math.exp(-((x / 0.12) ** 2)) * Math.pow(borne(1 - Math.abs(v)), 1.6), h = Math.pow(borne(1 - r / 0.95), 2) * 0.55;
      const s = (f * f * 1.5 + g * 0.9) * borne((x + 0.3) * 5); return [...(s > 0.5 ? teinte(c.chaud, c.coeur, doux(borne((s - 0.5) * 2))) : teinte(c.gaine, c.chaud, s * 2)), borne(s + h) * borne((1 - Math.max(Math.abs(v), x - 0.7)) * 6)]; });
    t.css = (k, a) => `rgba(${c[k].join(",")},${a})`; t.trait = t.css("coeur", 0.95); t.halo = t.css("gaine", 0.6);
    return (PEINT[nom] = t);
  }

  function rayon(ctx, o) {
    const e = o.echelle || 1, k = o.k ?? 1, dx = o.x2 - o.x1, dy = o.y2 - o.y1, L0 = Math.sqrt(dx * dx + dy * dy); if (L0 < 0.5 || k <= 0.01) return; const t = textures(o.theme || "blast"), saut = o.bouche ? Math.min(o.bouche, L0 * 0.8) : 0, L = L0 - saut, temps = o.temps;
    const l = (0.35 + 0.65 * k) * (k > 1 ? 1 + (k - 1) * 0.3 : 1), H = reglages.aura * e * Math.min(1.35, l) * (1 + 0.045 * Math.sin(temps * 17) + 0.03 * Math.sin(temps * 47 + 1)), G = reglages.gaine * H / reglages.aura, base = ctx.globalAlpha;   // la largeur respire légèrement
    ctx.save(); ctx.translate(o.x1, o.y1); ctx.rotate(Math.atan2(dy, dx)); if (saut) ctx.translate(saut, 0); ctx.globalAlpha = base * Math.min(1, k * 1.5);
    // 1, 2 et 4 : aura, gaine, cœur
    const P = o.bouche ? Math.min(L * 0.5, 34 * e) : 0, Z = o.fin ? Math.min(L * 0.3, 14 * e) : 0, av = P * 0.3 / 0.7; if (P) ctx.drawImage(t.depart, -av, -H, P + av + 0.4, 2 * H); ctx.drawImage(t.corps, 1, 0, 2, 160, P, -H, L - P - Z + 0.3, 2 * H); if (Z) ctx.drawImage(t.arrivee, L - Z, -H, Z, 2 * H);
    // 3. ondes : elles défilent le long de l'axe ; une deuxième, plus lente, sur la partie qui sort du blaster
    ctx.globalCompositeOperation = "lighter"; const X0 = P * 0.45, passes = o.bouche ? 2 : 1;
    for (let q = 0; q < passes; q++) { const M = (q ? 150 : 104) * e, h = G * (q ? 0.92 : 0.78), w = t.onde.width; ctx.globalAlpha = base * reglages.opaciteOnde * Math.min(1, k) * (q ? 0.7 : 1.1); for (let x = (temps * reglages.vitesse * (q ? 0.62 : 1)) % M - M; x < L; x += M) { const a = Math.max(x, X0), b = Math.min(x + M, L); if (b - a > 0.5) ctx.drawImage(t.onde, (a - x) / M * w, 0, (b - a) / M * w, 96, a, q ? h : -h, b - a + 0.3, q ? -2 * h : 2 * h); } }
    ctx.restore();
  }
  function arc(ctx, a, l, n, h, w1, w2, t) {   // petit arc électrique : une ligne brisée, un halo puis un trait clair
    ctx.beginPath(); ctx.moveTo(0, 0); for (let i = 1; i <= n; i++) { const r = l * i / n, d = (alea(h + i * 3.7) - 0.5) * l * 0.42 * (i < n ? 1 : 0.5); ctx.lineTo(Math.cos(a) * r - Math.sin(a) * d, Math.sin(a) * r + Math.cos(a) * d); }
    ctx.strokeStyle = t.halo; ctx.lineWidth = w1; ctx.stroke(); ctx.strokeStyle = t.trait; ctx.lineWidth = w2; ctx.stroke();
  }
  function impact(ctx, o) {   // 6. décharge, tournée selon la surface
    const t = textures(o.theme || "blast"), e = (o.echelle || 1) * (o.taille || 1), k = o.k ?? 1; if (k <= 0.02) return; const g = o.graine || 0, trame = Math.floor(o.temps * 22), s = (30 + 5 * alea(trame + g)) * e * (0.6 + 0.4 * k), base = ctx.globalAlpha;
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(Math.atan2(o.ny, o.nx)); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * k; ctx.scale(1, trame % 2 ? 1 : -1); ctx.drawImage(t.eclat, -0.15 * s, -s / 2 * 1.15, s, s * 1.15);
    ctx.lineCap = ctx.lineJoin = "round"; for (let i = 0; i < 3; i++) { const h = trame * 7.3 + i * 31 + g * 13; if (alea(h) < 0.3) continue; arc(ctx, (alea(h + 1) - 0.5) * 2.5, (13 + 15 * alea(h + 2)) * e, 4, h, 3.2 * e, 1.1 * e, t); }
    for (let i = 0; i < 5; i++) { const v = (o.temps * (2.6 + alea(i + g) * 1.8) + alea(i * 5 + g)) % 1, h = Math.floor(o.temps * (2.6 + alea(i + g) * 1.8) + alea(i * 5 + g)), a = (alea(h * 3.1 + i) - 0.5) * 2.7, r = (6 + 30 * v) * e, l = 7 * (1 - v) * e; ctx.globalAlpha = base * k * (1 - v); ctx.strokeStyle = i % 2 ? t.trait : t.halo; ctx.lineWidth = 1.7 * e; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); ctx.lineTo(Math.cos(a) * (r + l), Math.sin(a) * (r + l)); ctx.stroke(); }   // micro-étincelles
    ctx.restore();
  }
  // Blaster : image de 980 x 1024 pixels, 15,6 par unité. Il est posé sur la bille : sa base mord de 4 unités sur le bord et ses deux griffes de 7, sans jamais atteindre la photo (38,4).
  const GX = 43.6 - 155 / 15.6, GY = -512 / 15.6, GW = 980 / 15.6, GH = 1024 / 15.6, B0 = 532 / 980, B1 = 911 / 980, OMBRES = [];
  function ombre(n, coul) {   // ombre d'appui des griffes ou de l'armature (n à partir de 4), dans la teinte foncée de la bille
    const im = IM[n < 4 ? 5 : 15], c = OMBRES[n] = toile(im.width, im.height), g = c.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = BVB.marbre.tons(coul).k(0.2); g.fillRect(0, 0, c.width, c.height); return c;
  }
  function blaster(ctx, o) {
    if (!pret()) return false; const t = textures(o.theme || "blast"), z = o.r / 48, c = borne(o.charge), tir = borne(o.tir || 0), temps = o.temps, g = reglages.tailles[o.niv] || 1, gx = 43.6 * (1 - g);   // agrandi depuis sa base, qui reste sur le bord de la bille
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale(z, z); ctx.imageSmoothingQuality = "high";
    if (o.couleur) { ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 48, 0, T); ctx.clip(); ctx.translate(1.3, 2); ctx.rotate(o.angle); ctx.globalAlpha *= 0.62; ctx.translate(gx, 0); ctx.scale(g, g); ctx.drawImage(OMBRES[o.place % 4] || ombre(o.place % 4, o.couleur), GX, GY, GW, GH); ctx.restore(); }
    ctx.rotate(o.angle);
    const tremble = tir ? 0.55 : c > 0.82 ? (c - 0.82) / 0.18 * 0.5 : 0; ctx.translate(tremble * Math.sin(temps * 83) - 0.7 * tir, tremble * Math.sin(temps * 97 + 1));   // il tremble avant et pendant le tir, sans lâcher la bille
    ctx.translate(gx, 0); ctx.scale(g, g); ctx.drawImage(IM[(o.niv > 1 ? 6 : 0) + o.place % 4], GX, GY, GW, GH);
    const plein = tir ? Math.max(0.12, o.reste ?? 1) : c; if (plein > 0.01) { const im = IM[4], w = (B1 - B0) * plein; ctx.drawImage(im, B0 * im.width, 0, w * im.width, im.height, GX + B0 * GW, GY, w * GW, GH); }   // la barre se remplit avec la recharge et se vide pendant le tir
    const lueur = tir ? 0.75 : c > 0.82 ? (c - 0.82) / 0.18 * 0.5 : 0; if (lueur > 0.02) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = lueur * (0.85 + 0.15 * Math.sin(temps * 37)); ctx.drawImage(t.aura, 1, 0, 2, 128, GX + B0 * GW, -6.5, (B1 - B0) * GW * (tir ? 1 : plein), 13); }
    if (tir > 0.02) {   // 5. éclair de bouche, dans l'axe
      const f = 0.86 + 0.14 * alea(Math.floor(temps * 30)), w = 46 * f * (0.6 + 0.4 * tir), h = 28 * (0.9 + 0.1 * Math.sin(temps * 61)) * (0.5 + 0.5 * tir); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.95 * tir; ctx.drawImage(t.bouche, 93.6 - 2 - w * 0.21, -h / 2, w, h);
    }
    ctx.restore(); return true;
  }
  // Niveau 3 : la bille devient un vaisseau. Une seule image (canons et armature), centrée sur la bille ; l'anneau couvre son bord, de 43,7 à 55 unités : la photo (38,4) et les PV restent dégagés.
  const VW = 120.22, VH = 164.35, VY = -82.07, V0 = 83.91, V1 = 106.96, VB = -3.7, VC = 4.24, VO = 55.98;
  function vaisseau(ctx, o) {
    if (!pret()) return false; const t = textures(o.theme || "blast"), z = o.r / 48, c = borne(o.charge), tir = borne(o.tir || 0), temps = o.temps, n = o.place % 4;
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale(z, z); ctx.imageSmoothingQuality = "high";
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 48, 0, T); ctx.clip(); ctx.translate(1.2, 1.9); ctx.rotate(o.angle); ctx.globalAlpha *= 0.6; ctx.drawImage(OMBRES[4 + n] || ombre(4 + n, o.couleur), -VO, -VO, 2 * VO, 2 * VO); ctx.restore();
    ctx.rotate(o.angle); const tremble = tir ? 0.5 : c > 0.82 ? (c - 0.82) / 0.18 * 0.45 : 0; ctx.translate(tremble * Math.sin(temps * 83), tremble * Math.sin(temps * 97 + 1));
    ctx.drawImage(IM[10 + n], -VW, VY, 2 * VW, VH);
    const plein = tir ? Math.max(0.12, o.reste ?? 1) : c, lueur = tir ? 0.75 : c > 0.82 ? (c - 0.82) / 0.18 * 0.5 : 0, im = IM[14], base = ctx.globalAlpha;
    for (let q = 0; q < 2; q++) {   // les deux canons se chargent et tirent ensemble
      if (q) ctx.rotate(Math.PI); if (plein > 0.01) ctx.drawImage(im, 0, 0, im.width * plein, im.height, V0, VB, (V1 - V0) * plein, VC - VB);
      ctx.globalCompositeOperation = "lighter"; if (lueur > 0.02) { ctx.globalAlpha = base * lueur * (0.85 + 0.15 * Math.sin(temps * 37)); ctx.drawImage(t.aura, 1, 0, 2, 128, V0, -6.5, (V1 - V0) * (tir ? 1 : plein), 13); }
      if (tir > 0.02) { const f = 0.86 + 0.14 * alea(Math.floor(temps * 30) + q * 7), w = 42 * f * (0.6 + 0.4 * tir), h = 26 * (0.9 + 0.1 * Math.sin(temps * 61 + q)) * (0.5 + 0.5 * tir); ctx.globalAlpha = base * 0.95 * tir; ctx.drawImage(t.bouche, reglages.bouche[3] - 2 - w * 0.21, -h / 2, w, h); }
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = base;
    }
    ctx.restore(); return true;
  }
  BVB.blast = { pret, rayon, impact, blaster, vaisseau, THEMES, reglages };
})();
