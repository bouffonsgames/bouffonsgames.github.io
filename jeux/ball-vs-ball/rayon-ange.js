// Ball vs Ball : les lasers de l'Ange, dessinés en plusieurs couches (Canvas 2D). Niveau 1 : un rayon fixe tiré par la bille.
// Niveaux 2 et 3 : le même rayon, tiré par ses yeux (f.oeil : 0 haut, 1 gauche, 2 droite, 3 bas) ; il suit l'ennemi et passe derrière la bille de l'Ange.
// Uniquement de l'affichage : la visée, la portée, les segments (rebonds sur les miroirs) et la collision
// restent ceux de la simulation (f.segs, demi-largeur REGLES.ange.largeurs).
// Charge : ligne guide + boule d'énergie + particules qui convergent.
// Départ : onde de choc et étincelles vers l'avant ; l'Ange recule un peu (ange.js).
// Tir : halo additif, gaine dorée, filaments, stries de vitesse, cœur blanc fin, épaisseur qui respire.
// Impact : flash et gerbe d'étincelles au bout du rayon et là où il entre dans une bille ennemie.
// Les textures sont dessinées une seule fois ; la boucle de rendu n'alloue rien (hors particules d'effets).
(() => {
  const BVB = (window.BVB = window.BVB || {});
  const TAU = Math.PI * 2, CHARGE_BOULE = 18;   // la boule de charge flotte à 18 px du bord de la bille
  const DASH = [10, 12], PLEIN = [];

  // ------------------------------------------------------------------ palettes (rayon de l'Ange, rayon renvoyé par un Miroir)
  const OR = { glow: [255, 170, 40], gaine: [255, 208, 90], chaud: [255, 240, 184], fil: "#fff4cf", halo: "#ffd76a", flash: "#fff2b0", anneau: "#ffe08a",
    eclats: ["#ffd76a", "#ffffff", "#ffb83a"] };
  const BLEU = { glow: [70, 190, 255], gaine: [140, 222, 255], chaud: [222, 246, 255], fil: "#e8fbff", halo: "#9fe4ff", flash: "#dff6ff", anneau: "#bfeaff",
    eclats: ["#9fe4ff", "#ffffff", "#5fc8ff"] };

  // ------------------------------------------------------------------ textures (une fois)
  // Profil transversal : une colonne de 64 px, étirée sur toute la longueur du rayon (drawImage). Opaque au centre, gaussien vers les bords.
  function profil(rgb, durete, puiss = 2) {
    const c = document.createElement("canvas"); c.width = 2; c.height = 64;
    const g = c.getContext("2d"), im = g.createImageData(2, 64);
    for (let y = 0; y < 64; y++) {
      const t = ((y + 0.5) / 64) * 2 - 1, a = Math.exp(-Math.pow(Math.abs(t), puiss) * durete);
      for (let x = 0; x < 2; x++) { const i = (y * 2 + x) * 4; im.data[i] = rgb[0]; im.data[i + 1] = rgb[1]; im.data[i + 2] = rgb[2]; im.data[i + 3] = Math.round(a * 255); }
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  // Strie de vitesse : traînée qui s'allume vers la tête (à droite) et s'éteint net après.
  function strie() {
    const c = document.createElement("canvas"); c.width = 64; c.height = 8;
    const g = c.getContext("2d"), im = g.createImageData(64, 8);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 64; x++) {
      const xn = x / 63, ty = ((y + 0.5) / 8) * 2 - 1, a = (xn < 0.85 ? Math.pow(xn / 0.85, 2) : (1 - xn) / 0.15) * Math.exp(-ty * ty * 4.5), i = (y * 64 + x) * 4;
      im.data[i] = 255; im.data[i + 1] = 247; im.data[i + 2] = 220; im.data[i + 3] = Math.round(a * 255);
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  let T = null;
  function textures() {
    if (T) return T;
    const pal = (p) => ({ glow: profil(p.glow, 4.5), gaine: profil(p.gaine, 7), chaud: profil(p.chaud, 10), coeur: profil([255, 255, 255], 14, 3) });
    T = { or: pal(OR), bleu: pal(BLEU), strie: strie() };
    return T;
  }

  // ------------------------------------------------------------------ petits outils sans allocation
  const fract = (x) => x - Math.floor(x);
  const hash = (i) => fract(Math.sin(i * 12.9898 + 4.1414) * 43758.5453);   // pseudo-hasard fixe par strie (rendu seulement)
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const lisse = (x) => x * x * (3 - 2 * x);
  const SEG = { x1: 0, y1: 0, x2: 0, y2: 0, proprio: 0 }, UN = [SEG];   // segment réutilisé (aperçu, ou avant que la simulation l'ait calculé)
  const BOUT = [0, 0];
  function boutMur(ox, oy, dx, dy, taille, out) {   // là où la ligne touche le bord de l'arène
    const tx = dx > 0 ? (taille - ox) / dx : dx < 0 ? -ox / dx : Infinity, ty = dy > 0 ? (taille - oy) / dy : dy < 0 ? -oy / dy : Infinity, l = Math.max(0, Math.min(tx, ty));
    out[0] = ox + dx * l; out[1] = oy + dy * l; return out;
  }
  const sim = () => BVB.sim;
  const taille = (b) => (sim() ? sim().T(b) : 1);
  const largeurDe = (b) => { const R = sim().REGLES.ange; return R.largeurs[sim().nv(b, "ange") - 1]; };
  const grosseur = (b, f) => (f.oeil >= 0 ? largeurDe(b) / sim().REGLES.ange.largeurs[0] : 1) * taille(b);   // le dessin suit la vraie largeur du rayon
  // D'où part le laser : la pupille de l'œil telle qu'elle est dessinée (niveaux 2 et 3), sinon le bord de la bille, à « ecart ».
  const DEP = [0, 0];
  function depart(b, st, f, ecart, temps) {
    if (f.oeil >= 0) {
      if (st && BVB.ange?.pret()) return BVB.ange.oeil(b, st, f.oeil, temps, DEP);
      const o = sim().REGLES.ange.yeux[f.oeil]; DEP[0] = b.x + o[0] * b.r; DEP[1] = b.y + o[1] * b.r; return DEP;
    }
    DEP[0] = b.x + Math.cos(f.visee) * (b.r + ecart); DEP[1] = b.y + Math.sin(f.visee) * (b.r + ecart); return DEP;
  }
  const SEG0 = { x1: 0, y1: 0, x2: 0, y2: 0, proprio: 0, renvoi: undefined };
  function segment(segs, i, b, st, f, temps) {   // le premier morceau part de l'œil dessiné, même s'il flotte un peu
    if (i || !(f.oeil >= 0)) return segs[i]; const q = segs[0], d = depart(b, st, f, 0, temps);
    SEG0.x1 = d[0]; SEG0.y1 = d[1]; SEG0.x2 = q.x2; SEG0.y2 = q.y2; SEG0.proprio = q.proprio; SEG0.renvoi = q.renvoi; return SEG0;
  }
  // Segments du tir : ceux de la simulation, sinon une ligne droite jusqu'au bout donné (aperçu) ou jusqu'au mur.
  function segments(b, f, bout, cote, st, temps) {
    if (f.segs && f.segs.length) return f.segs;
    const dx = Math.cos(f.visee), dy = Math.sin(f.visee);
    const d0 = depart(b, st, f, 10, temps); SEG.x1 = d0[0]; SEG.y1 = d0[1]; SEG.proprio = b.place;
    if (bout && f.oeil >= 0) { SEG.x2 = SEG.x1 + dx * 420; SEG.y2 = SEG.y1 + dy * 420; }
    else if (bout) { SEG.x2 = bout[0]; SEG.y2 = bout[1]; } else { boutMur(SEG.x1, SEG.y1, dx, dy, cote, BOUT); SEG.x2 = BOUT[0]; SEG.y2 = BOUT[1]; }
    return UN;
  }
  // Temps du faisceau, en secondes : avant le tir (charge) et ce qu'il reste après (objet réutilisé).
  const TP = { avant: 0, reste: 0, charge: 0.9 };
  function lireTemps(b, f) { const PAS = sim().PAS; TP.charge = sim().REGLES.ange.charge; TP.avant = (f.chargeFin - b.t) * PAS; TP.reste = (f.fin - b.t) * PAS; return TP; }

  // Tout le halo de bouche est coupé hors de la bille de l'Ange : sa photo et ses PV restent visibles.
  function sansBille(ctx, b, st) {
    const cx = b.x + (st ? st.ox * b.r : 0), cy = b.y + (st ? st.oy * b.r : 0);
    ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); ctx.arc(cx, cy, b.r + 1.5, 0, TAU); ctx.clip("evenodd");
  }
  function halo(ctx, couleur, x, y, l, h) { ctx.drawImage(BVB.halo(couleur), x - l / 2, y - h / 2, l, h); }

  // ------------------------------------------------------------------ charge
  function dessinerCharge(ctx, b, st, f, tp, temps, bout, cote) {
    const fr = clamp01(1 - tp.avant / tp.charge), e = lisse(fr), oeil = f.oeil >= 0, sz = oeil ? Math.min(0.85, grosseur(b, f)) : taille(b), dx = Math.cos(f.visee), dy = Math.sin(f.visee);
    const d0 = depart(b, st, f, CHARGE_BOULE, temps), ox = d0[0], oy = d0[1];
    if (bout && oeil) { BOUT[0] = ox + dx * 420; BOUT[1] = oy + dy * 420; } else if (bout) { BOUT[0] = bout[0]; BOUT[1] = bout[1]; } else boutMur(ox, oy, dx, dy, cote, BOUT);
    const L = Math.hypot(BOUT[0] - ox, BOUT[1] - oy), tex = textures(), fin = fr > 0.82 ? 0.65 + 0.35 * Math.sin(temps * 70) : 1;   // ça clignote juste avant le tir
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    // ligne guide : voile large, pointillés qui filent vers la cible, balayage lumineux, réticule au bout
    ctx.save(); ctx.translate(ox, oy); ctx.rotate(f.visee); ctx.lineCap = "round";
    ctx.globalAlpha = (0.05 + 0.1 * e) * fin; ctx.drawImage(tex.or.gaine, 0, -5 * sz * (0.4 + e), L, 10 * sz * (0.4 + e));
    ctx.globalAlpha = (0.2 + 0.5 * e) * fin; ctx.strokeStyle = OR.halo; ctx.lineWidth = 1.4 * sz; ctx.setLineDash(DASH); ctx.lineDashOffset = -temps * 240;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L, 0); ctx.stroke(); ctx.setLineDash(PLEIN);
    const balaye = fract(temps * 1.7) * L, lb = 70 * sz;
    ctx.globalAlpha = (0.25 + 0.55 * e) * fin; ctx.drawImage(tex.strie, balaye - lb, -2.5 * sz, lb, 5 * sz);
    ctx.globalAlpha = (0.2 + 0.6 * e) * fin; ctx.strokeStyle = OR.flash; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(L, 0, (15 - 7 * e) * sz, 0, TAU); ctx.stroke();
    ctx.restore();
    // boule d'énergie et anneaux qui se resserrent (le halo ne passe jamais sur la bille)
    if (!oeil) sansBille(ctx, b, st);
    const rc = (3 + 6 * e) * sz * (oeil ? 0.7 : 1);
    ctx.globalAlpha = 0.55 + 0.45 * e; halo(ctx, OR.halo, ox, oy, (16 + 46 * e) * sz, (16 + 46 * e) * sz);
    ctx.globalAlpha = 1; halo(ctx, "#ffffff", ox, oy, (8 + 18 * e) * sz, (8 + 18 * e) * sz);
    ctx.strokeStyle = OR.anneau; ctx.lineWidth = 1.5;
    for (let j = 0; j < 2; j++) {
      const ph = fract(temps * 2.6 + j * 0.5);
      ctx.globalAlpha = ph * (0.12 + 0.55 * e); ctx.beginPath(); ctx.arc(ox, oy, (rc + (10 + 30 * (1 - ph)) * sz), 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = fin; ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.arc(ox, oy, rc * (0.9 + 0.12 * Math.sin(temps * 31)), 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------ tir
  function couche(ctx, img, L, w, a) { if (a <= 0.004 || w <= 0.2) return; ctx.globalAlpha = a; ctx.drawImage(img, 0, -w / 2, L, w); }
  function dessinerSegment(ctx, sg, pal, tx, k, wf, sz, temps, depart) {
    const dx = sg.x2 - sg.x1, dy = sg.y2 - sg.y1, L = Math.hypot(dx, dy);
    if (L < 1) return;
    const m = 1 + 0.09 * Math.sin(temps * 43) + 0.05 * Math.sin(temps * 71 + 1.7), W = wf * m * sz;   // l'épaisseur respire
    const W0 = 66 * W, W1 = 32 * W, W2 = 13 * W, W3 = Math.max(1.6, 4.2 * W);   // halo, gaine (≈ zone de collision), cœur chaud, cœur blanc
    ctx.save(); ctx.translate(sg.x1, sg.y1); ctx.rotate(Math.atan2(dy, dx));
    couche(ctx, tx.glow, L, W0, 0.5 * k);
    couche(ctx, tx.gaine, L, W1, 0.85 * k);
    // filaments : deux fils d'énergie qui s'enroulent autour du cœur
    ctx.strokeStyle = pal.fil; ctx.lineWidth = 1.3 * sz; ctx.globalAlpha = 0.45 * k;
    const A = W1 * 0.3, pas = 15;
    for (let j = 0; j < 2; j++) {
      const ph = j * Math.PI - temps * 34 + depart * 0.045;
      ctx.beginPath(); ctx.moveTo(0, Math.sin(ph) * A);
      for (let x = pas; x < L + pas; x += pas) { const xx = x < L ? x : L; ctx.lineTo(xx, Math.sin(xx * 0.045 + ph) * A * (0.75 + 0.25 * Math.sin(xx * 0.013 - temps * 9))); }
      ctx.stroke();
    }
    couche(ctx, tx.chaud, L, W2, k);
    // stries de vitesse qui filent vers le bout
    const n = Math.min(26, Math.ceil(L / 55)), T2 = textures();
    for (let i = 0; i < n; i++) {
      const h1 = hash(i + depart * 0.01), h2 = hash(i * 1.7 + 3.3), v = 1500 + 900 * h1, lg = (28 + 46 * h1) * sz, per = L + lg + 40;
      const x = fract((temps * v) / per + h2) * per - 20, a = clamp01(x / 30) * clamp01((L - x + lg) / 40);
      if (a <= 0) continue;
      ctx.globalAlpha = k * a * (0.45 + 0.5 * h2); ctx.drawImage(T2.strie, x - lg, (h2 - 0.5) * W1 * 0.6 - 1.3 * sz, lg, 2.6 * sz);
    }
    // paquets d'énergie qui glissent le long du rayon
    for (let j = 0; j < 2; j++) { const x = fract(temps * 1.3 + j * 0.5 + depart * 0.002) * L; ctx.globalAlpha = 0.3 * k; halo(ctx, "#ffffff", x, 0, W1 * 1.8, W1 * 0.8); }
    couche(ctx, tx.coeur, L, W3, k);
    ctx.restore();
  }
  // Flash du bout du rayon (mur, garde) ou d'un rebond sur un Miroir.
  function flashBout(ctx, x, y, ang, pal, k, sz, temps, petit) {
    const p = (1 + 0.18 * Math.sin(temps * 57) + 0.1 * Math.sin(temps * 23)) * sz * (petit ? 0.65 : 1);
    ctx.globalAlpha = 0.9 * k; halo(ctx, pal.halo, x, y, 74 * p, 74 * p);
    ctx.globalAlpha = k; halo(ctx, "#ffffff", x, y, 30 * p, 30 * p);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang + Math.PI / 2);   // éclaboussure le long de la surface touchée
    ctx.globalAlpha = 0.7 * k; halo(ctx, pal.flash, 0, 0, 92 * p, 16 * p); ctx.restore();
  }
  // Point où le segment entre dans une bille ennemie (même test que la simulation), ou -1.
  function entree(sg, w, largeur, out) {
    const sdx = sg.x2 - sg.x1, sdy = sg.y2 - sg.y1, L = Math.hypot(sdx, sdy) || 1, ux = sdx / L, uy = sdy / L;
    const px = w.x - sg.x1, py = w.y - sg.y1, le = px * ux + py * uy;
    if (le < -w.r || le > L + w.r) return false;
    const perp = px * -uy + py * ux;
    if (Math.abs(perp) >= w.r + largeur) return false;
    const d = Math.abs(perp) < w.r ? le - Math.sqrt(w.r * w.r - perp * perp) : le, t = d < 0 ? 0 : d > L ? L : d;
    out[0] = sg.x1 + ux * t; out[1] = sg.y1 + uy * t; return true;
  }
  const PE = [0, 0];
  function ennemi(bs, sg, w) { const own = bs[sg.proprio]; return own && w.pv > 0 && w.proprio !== own.proprio; }
  function dessinerTir(ctx, b, st, f, tp, temps, bout, cote, bs) {
    const u = -tp.avant, entre = clamp01(u / 0.06), sort = clamp01(tp.reste / 0.18), k = Math.min(1, entre * 1.5) * sort;
    if (k <= 0) return;
    const coup = clamp01(1 - u / 0.14), oeil = f.oeil >= 0, sz = grosseur(b, f), wf = (0.4 + 0.6 * entre) * (1 + 0.5 * coup) * Math.sqrt(sort), tex = textures();
    const segs = segments(b, f, bout, cote, st, temps), largeur = largeurDe(b) * taille(b);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < segs.length; i++) {
      const sg = segment(segs, i, b, st, f, temps), pal = sg.proprio !== b.place ? BLEU : OR, renvoye = pal === BLEU;
      // rien ne passe sur la photo ni sur les PV de l'Ange : un rayon renvoyé par un Miroir s'arrête à sa surface
      // (le rayon de l'Ange part, lui, au-delà de son bord : pas besoin de découpe, qui coûte cher)
      if (renvoye) { ctx.save(); sansBille(ctx, b, st); }
      dessinerSegment(ctx, sg, pal, pal === OR ? tex.or : tex.bleu, k, wf, sz, temps, i * 97 + (oeil ? f.oeil * 31 : 0));
      const ang = Math.atan2(sg.y2 - sg.y1, sg.x2 - sg.x1);
      flashBout(ctx, sg.x2, sg.y2, ang, pal, k, sz, temps, !!sg.renvoi && i < segs.length - 1);
      if (bs) for (const w of bs) if (ennemi(bs, sg, w) && entree(sg, w, largeur, PE)) {   // flash là où le rayon entre dans la bille touchée
        const p = (1 + 0.25 * Math.sin(temps * 50 + w.place)) * sz;
        ctx.globalAlpha = 0.85 * k; halo(ctx, pal.halo, PE[0], PE[1], 64 * p, 64 * p);
        ctx.globalAlpha = k; halo(ctx, "#ffffff", PE[0], PE[1], 26 * p, 26 * p);
      }
      if (renvoye) ctx.restore();
    }
    // bouche du rayon : flash qui gonfle au départ du tir
    const s0 = segment(segs, 0, b, st, f, temps), a0 = Math.atan2(s0.y2 - s0.y1, s0.x2 - s0.x1), mb = (1 + 1.6 * coup) * (1 + 0.12 * Math.sin(temps * 61)) * sz * (oeil ? 0.75 : 1);
    if (!oeil) sansBille(ctx, b, st);   // le halo de bouche déborderait sur la bille
    ctx.globalAlpha = k; halo(ctx, OR.halo, s0.x1, s0.y1, 58 * mb, 58 * mb); halo(ctx, "#ffffff", s0.x1, s0.y1, 24 * mb, 24 * mb);
    if (u < 0.26) {   // onde de choc du départ
      const o = u / 0.26;
      ctx.globalAlpha = (1 - o) * (1 - o); ctx.strokeStyle = OR.flash; ctx.lineWidth = 3 * (1 - o) + 1;
      ctx.beginPath(); ctx.arc(s0.x1, s0.y1, (6 + 52 * Math.sqrt(o)) * sz, 0, TAU); ctx.stroke();
    }
    ctx.translate(s0.x1, s0.y1); ctx.rotate(a0); ctx.globalAlpha = 0.8 * k; halo(ctx, OR.flash, 10 * mb, 0, 70 * mb, 14 * mb);
    ctx.restore();
  }

  // ------------------------------------------------------------------ entrée : dessin de tous les faisceaux d'une bille
  // bout : point d'arrivée pour l'aperçu (sinon segments de la simulation, ou ligne jusqu'au mur de l'arène de côté « cote »).
  function dessiner(ctx, b, st, temps, bout, cote, bs) {
    if (!b.faisceaux || !b.faisceaux.length || !sim()) return;
    const yeux = b.faisceaux[0].oeil >= 0;
    if (yeux) {   // les lasers des yeux durent longtemps : ils passent derrière toutes les billes, photos et PV restent lisibles
      const cx = b.x + (st ? st.ox * b.r : 0), cy = b.y + (st ? st.oy * b.r : 0);
      ctx.save(); ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); ctx.moveTo(cx + b.r + 1.5, cy); ctx.arc(cx, cy, b.r + 1.5, 0, TAU);
      if (bs) for (const w of bs) if (w !== b && w.pv > 0) { ctx.moveTo(w.x + w.r * 0.97, w.y); ctx.arc(w.x, w.y, w.r * 0.97, 0, TAU); }
      ctx.clip("evenodd");
    }
    for (const f of b.faisceaux) {
      const tp = lireTemps(b, f);
      if (st && f.oeil >= 0) { st.oeilTir[f.oeil] = temps; st.lienVu = temps; st.viseX[f.oeil] = Math.cos(f.visee); st.viseY[f.oeil] = Math.sin(f.visee); }   // l'œil dore, grossit et regarde sa cible
      if (tp.avant > 0) dessinerCharge(ctx, b, st, f, tp, temps, bout, cote);
      else dessinerTir(ctx, b, st, f, tp, temps, bout, cote, bs);
    }
    if (yeux) ctx.restore();
  }

  // ------------------------------------------------------------------ particules (appelé une fois par image, dt en secondes)
  function gerbe(fx, x, y, ang, nb, ouverture, v0, v1, pal, vie = 0.26) {
    for (let i = 0; i < nb; i++) {
      const a = ang + (Math.random() - 0.5) * ouverture, v = v0 + Math.random() * (v1 - v0), c = pal.eclats[i % 3];
      if (i % 4 === 3) fx.point(x, y, Math.cos(a) * v * 0.5, Math.sin(a) * v * 0.5, vie * 2, 1.8 + Math.random() * 1.6, c, { gravite: 520, frein: 0.96 });
      else fx.trait(x, y, Math.cos(a) * v, Math.sin(a) * v, vie * (0.7 + Math.random() * 0.6), 1.6 + Math.random() * 1.2, c);
    }
  }
  function particules(fx, b, st, dt0, bout, cote, bs) {
    if (!b.faisceaux || !sim() || dt0 <= 0) return;
    const R = Math.random, temps = st && st.der > 0 ? st.der : 0;
    for (const f of b.faisceaux) {
      const tp = lireTemps(b, f), dx = Math.cos(f.visee), dy = Math.sin(f.visee), oeil = f.oeil >= 0, sz = oeil ? Math.min(1, grosseur(b, f)) : taille(b), dt = dt0 * (b.faisceaux.length > 2 ? 0.4 : 1);   // à quatre lasers, moins d'étincelles chacun
      if (tp.avant > 0) {   // charge : l'énergie converge vers la boule
        const fr = clamp01(1 - tp.avant / tp.charge), d0 = depart(b, st, f, CHARGE_BOULE, temps), ox = d0[0], oy = d0[1];
        let nb = (40 + 150 * fr) * dt; nb = Math.floor(nb) + (R() < nb % 1 ? 1 : 0);
        for (let i = 0; i < nb; i++) {
          const an = f.visee + (R() - 0.5) * 4.4, d = (34 + R() * 40) * sz, vie = 0.24 + R() * 0.08, v = (d / vie) * 1.35;
          const x = ox + Math.cos(an) * d, y = oy + Math.sin(an) * d;
          if ((x - b.x) ** 2 + (y - b.y) ** 2 < (b.r + 4) ** 2) continue;   // jamais sur la photo
          if (i % 2) fx.trait(x, y, -Math.cos(an) * v, -Math.sin(an) * v, vie, 1.6, R() < 0.5 ? OR.halo : "#ffffff");
          else fx.point(x, y, -Math.cos(an) * v, -Math.sin(an) * v, vie, 2 + R() * 1.2, OR.anneau);
        }
        continue;
      }
      if (tp.reste <= 0) continue;
      const segs = segments(b, f, bout, cote, st, temps), s0 = segs[0], cle = Math.round(f.chargeFin);
      if (st && !(f.oeil > 0) && st.rayonTir !== cle) {   // départ du tir : onde de choc et étincelles vers l'avant
        st.rayonTir = cle;
        gerbe(fx, s0.x1 + dx * 6, s0.y1 + dy * 6, f.visee, 14, 1.9, 260, 680, OR);
      }
      const largeur = largeurDe(b) * taille(b);
      for (let i = 0; i < segs.length; i++) {
        const sg = segs[i], pal = sg.proprio !== b.place ? BLEU : OR, L = Math.hypot(sg.x2 - sg.x1, sg.y2 - sg.y1) || 1, ux = (sg.x2 - sg.x1) / L, uy = (sg.y2 - sg.y1) / L, ang = Math.atan2(uy, ux);
        // étincelles au bout (elles rejaillissent vers le tireur, en éventail)
        let nb = (i === segs.length - 1 || !sg.renvoi ? 80 : 30) * dt; nb = Math.floor(nb) + (R() < nb % 1 ? 1 : 0);
        if (nb) gerbe(fx, sg.x2, sg.y2, ang + Math.PI, nb, 2.6, 180, 620, pal, 0.24);
        // particules qui défilent dans le sens du rayon
        nb = Math.min(4, L / 260) * 12 * dt; nb = Math.floor(nb) + (R() < nb % 1 ? 1 : 0);
        for (let j = 0; j < nb; j++) {
          const t = R() * L, o = (R() - 0.5) * 22 * sz, v = 1100 + R() * 700;
          fx.trait(sg.x1 + ux * t - uy * o, sg.y1 + uy * t + ux * o, ux * v, uy * v, 0.1 + R() * 0.06, 1.4, R() < 0.5 ? "#ffffff" : pal.halo);
        }
        // gerbe continue là où le rayon entre dans une bille ennemie
        if (bs) for (const w of bs) if (ennemi(bs, sg, w) && entree(sg, w, largeur, PE)) {
          let n2 = 55 * dt; n2 = Math.floor(n2) + (R() < n2 % 1 ? 1 : 0);
          if (n2) gerbe(fx, PE[0], PE[1], ang + Math.PI, n2, 2.2, 160, 520, pal, 0.22);
        }
      }
    }
  }

  // Coup porté (événement angeTouche du rayon) : flash blanc, anneau et grosse gerbe au point d'entrée.
  function impact(fx, tireur, cible, e) {
    let x = e.x, y = e.y, ang = Math.random() * TAU;
    const f = tireur && tireur.faisceaux && tireur.faisceaux[0], petit = e.oeil > 0;
    if (cible && tireur) {   // côté d'où vient le rayon : la visée de l'Ange, ou la direction du Miroir qui l'a renvoyé
      ang = e.dx != null ? Math.atan2(-e.dy, -e.dx) : f ? f.visee + Math.PI : Math.atan2(tireur.y - cible.y, tireur.x - cible.x);
      x = cible.x + Math.cos(ang) * cible.r * 0.95; y = cible.y + Math.sin(ang) * cible.r * 0.95;
    }
    if (petit) { gerbe(fx, x, y, ang, 6, 2.4, 240, 620, OR, 0.26); return; }   // niveau 3 : un seul des quatre fait la grosse gerbe
    fx.anneau(x, y, 4, (cible ? cible.r : 30) * 0.9, 0.22, 2.5, OR.flash);
    fx.lueur(x, y, 80, 0.16, OR.anneau);
    gerbe(fx, x, y, ang, 18, 2.4, 240, 720, OR, 0.3);
    gerbe(fx, x, y, ang + Math.PI, 6, 0.9, 300, 600, OR, 0.2);   // quelques-unes traversent
  }

  BVB.rayonAnge = { dessiner, particules, impact };
})();
