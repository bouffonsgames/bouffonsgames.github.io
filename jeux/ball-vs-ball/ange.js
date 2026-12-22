// Ball vs Ball : l'Ange dessiné avec ses sprites (ailes, auréole, yeux, anneaux du niveau 3), et ses animations.
// Tout est de l'affichage : la simulation, la zone de collision, la physique et les règles ne changent pas.
// Les pièces sont découpées par outils/bvb_ange_sprites.py (sprites/ange/*.png et pieces.json) : la bille,
// la photo et les PV n'y sont pas, le jeu les dessine déjà.
(() => {
  const BVB = (window.BVB = window.BVB || {});
  const DOSSIER = "sprites/ange/", VERSION = 3, TAU = Math.PI * 2;
  const RENTRE = 0.86;          // les racines des ailes passent un peu sous la bille : rien ne se décolle quand elles battent
  // Yeux (haut, gauche, droite, bas) : taille de base et écart en plus par rapport au dessin, en rayons de bille.
  const OEIL_TAILLE = [1.32, 1.3, 1.3, 1.2], OEIL_ECART = [0.01, 0.05, 0.05, 0.03], OEIL_ACTIF = 0.24, REGARD_X = 0.066, REGARD_Y = 0.028;
  let chargement = 0;           // 0 rien, 1 en cours, 2 prêt, 3 échec (le jeu garde alors l'ancien dessin)
  const jeux = {};              // n1 (2 ailes), n23 (4 ailes, yeux, anneaux) : géométrie en rayons de bille

  // ---------------------------------------------------------------------------------------- chargement
  function preparer(meta) {
    for (const [nom, j] of Object.entries(meta.jeux)) {
      const { cx, cy, demiL, demiH } = j.boule, k = 1 / Math.sqrt(demiL * demiH);
      const P = {};
      for (const [id, p] of Object.entries(j.pieces)) {
        if (id.endsWith("_oeil")) continue;   // les yeux sont redessinés ici (pupille mobile, version dorée)
        const ax = p.ancre ? p.ancre[0] : p.x + p.l / 2, ay = p.ancre ? p.ancre[1] : p.y + p.h / 2;
        // Le dessin d'origine a une bille ovale : les points d'attache sont ramenés sur la bille ronde du jeu.
        P[id.slice(nom.length + 1)] = { img: null, fichier: p.fichier, dx: p.x - ax, dy: p.y - ay, l: p.l, h: p.h,
          px: ((ax - cx) / demiL) * RENTRE, py: ((ay - cy) / demiH) * RENTRE, ax, ay };
      }
      const J = { k, P, yeux: [] };
      if (P.aureole) {   // même écart au-dessus de la bille que dans le dessin (au moins 0,12 rayon)
        const p = P.aureole, ecart = (cy - demiH) - (p.ay + p.h / 2);
        J.aureoleY = -(1 + Math.max(0.12, ecart * k) + (p.h / 2) * k) - (j.yeux ? 0.05 : 0); J.aureoleX = (p.ax - cx) * k;
      }
      for (const [ex, ey] of j.yeux || []) {   // œil du haut d'abord, puis gauche, droite, bas
        if (ey < cy - demiH * 0.8) J.yeux.push({ x: (ex - cx) * k, y: -(1 + (cy - demiH - ey) * k) });
        else if (ey > cy + demiH * 0.8) J.yeux.push({ x: (ex - cx) * k, y: 1 + (ey - cy - demiH) * k });
        else J.yeux.push({ x: Math.sign(ex - cx) * (1 + (Math.abs(ex - cx) - demiL) * k), y: ((ey - cy) / demiH) * 0.6 });
      }
      J.yeux.forEach((e, i) => { const d = OEIL_ECART[i] || 0; if (i === 1 || i === 2) e.x += Math.sign(e.x) * d; else e.y += Math.sign(e.y) * d; e.t = OEIL_TAILLE[i] || 1.3; });
      for (const nomA of ["anneau_gauche", "anneau_droit"]) {   // anneaux : sur les flancs, à leur place exacte dans le dessin ; barre avant pour les éclats
        const p = P[nomA]; if (!p) continue;
        p.kA = k;
        const g = nomA === "anneau_gauche", x0 = p.dx + p.l * (g ? 0.15 : 0.85), x1 = x0;
        p.bout = [x0 * p.kA, (p.dy + p.h * 0.05) * p.kA, x1 * p.kA, (p.dy + p.h * 0.95) * p.kA];
      }
      jeux[nom] = J;
    }
  }
  function charger() {
    if (chargement) return;
    chargement = 1;
    fetch(`${DOSSIER}pieces.json?v=${VERSION}`).then((r) => r.json()).then((meta) => {
      preparer(meta);
      const toutes = Object.values(jeux).flatMap((J) => Object.values(J.P));
      let reste = toutes.length;
      for (const p of toutes) {
        const im = new Image(); im.decoding = "async";
        im.onload = () => { p.img = im; if (/^n23_aile/.test(p.fichier)) { dorer(p, /_g\./.test(p.fichier)); p.basse = /bas/.test(p.fichier); } if (--reste === 0) chargement = 2; };
        im.onerror = () => { chargement = 3; };
        im.src = `${DOSSIER}${p.fichier}?v=${VERSION}`;
      }
    }).catch(() => { chargement = 3; });
  }
  const pret = () => { if (!chargement) charger(); return chargement === 2; };
  if (document.readyState === "complete") setTimeout(charger, 800); else addEventListener("load", () => setTimeout(charger, 800), { once: true });

  // ---------------------------------------------------------------------------------------- état d'animation
  // Un objet par bille, créé une fois : rien n'est alloué dans la boucle de rendu.
  const etat = () => ({ der: -1, tilt: 0, flap: Math.random() * TAU, amp: 0.05, bob: Math.random() * TAU, sursaut: 0, secousse: 0, ox: 0, oy: 0,
    flash: 0, clin: 0, prochainClin: 1.5 + Math.random() * 3, tirVu: null, rayonTir: null, oeilDe: new Int8Array(4).fill(-1), oeilT: new Float64Array(4), oeilCote: new Int8Array(4), oeilVu: new Float64Array(4).fill(-1e9),
    // yeux : dernier tir, direction visée (écrits par rayons-yeux.js), puis activité et regard adoucis
    oeilTir: new Float64Array(4).fill(-1e9), viseX: new Float32Array(4), viseY: new Float32Array(4), lienVu: -1e9, act: new Float32Array(4), regX: new Float32Array(4), regY: new Float32Array(4),
    anneaux: [{ vu: null, app: 1, dis: 1, flash: 0, max: 0 }, { vu: null, app: 1, dis: 1, flash: 0, max: 0 }] });
  function maj(st, b, temps) {
    const dt = st.der < 0 ? 0 : Math.min(0.05, Math.max(0, temps - st.der)); st.der = temps;
    if (dt <= 0) return;
    const v = Math.hypot(b.vx || 0, b.vy || 0), sp = Math.min(1, v / 650), t = Math.min(1, dt * 7);
    st.tilt += (Math.max(-1, Math.min(1, (b.vx || 0) / 700)) * 0.13 - st.tilt) * t;   // penche dans le sens du mouvement
    st.amp += (0.05 + 0.1 * sp - st.amp) * Math.min(1, dt * 4);                         // battement plus ample en mouvement
    st.flap += dt * (1.15 + 1.6 * sp) * TAU;
    st.sursaut = Math.max(0, st.sursaut - dt * 4.5);
    st.flash = Math.max(0, st.flash - dt * 5);
    st.secousse = Math.max(0, st.secousse - dt * 9);
    if (st.secousse > 0) { const m = 0.045 * st.secousse; st.ox = (Math.random() * 2 - 1) * m; st.oy = (Math.random() * 2 - 1) * m; } else st.ox = st.oy = 0;
    recul(st, b, temps);
    st.prochainClin -= dt;
    if (st.prochainClin <= 0) { st.clin = 1; st.prochainClin = 2.5 + Math.random() * 3.5; }
    st.clin = Math.max(0, st.clin - dt / 0.16);
    const lie = temps - st.lienVu >= 0 && temps - st.lienVu < 0.12, ct = Math.cos(st.tilt), sn = Math.sin(st.tilt);
    for (let i = 0; i < 4; i++) {   // l'œil qui tire grossit et dore vite, puis revient doucement au repos ; le regard glisse vers la cible
      const depuis = temps - st.oeilTir[i], tire = depuis >= 0 && depuis < 0.12;
      st.act[i] += ((tire ? 1 : 0) - st.act[i]) * Math.min(1, dt * (tire ? 14 : 5));
      const vx = lie ? st.viseX[i] * ct + st.viseY[i] * sn : 0, vy = lie ? st.viseY[i] * ct - st.viseX[i] * sn : 0, a = Math.min(1, dt * 12);
      st.regX[i] += (vx - st.regX[i]) * a; st.regY[i] += (vy - st.regY[i]) * a;
    }
    for (let k = 0; k < 2; k++) {   // anneaux : apparition et bris, même sans événement (arrivée en retard, aperçu)
      const an = st.anneaux[k], pv = b.anneaux && b.anneaux[k] ? b.anneaux[k].pv : 0, vu = pv > 0;
      if (an.vu !== null && vu !== an.vu) { if (vu) { an.app = 0; an.max = 0; } else an.dis = 0; }
      an.vu = vu; if (vu) an.max = Math.max(an.max, pv);   // PV de départ de l'anneau : sa « vie » se lit par rapport à eux
      an.app = Math.min(1, an.app + dt * 3); an.dis = Math.min(1, an.dis + dt * 3.2); an.flash = Math.max(0, an.flash - dt * 4);
    }
  }

  // Recul du rayon (niveau 1) : l'Ange se ramasse un peu pendant la charge, encaisse un petit coup en arrière au départ
  // du tir, puis revient en douceur. Tout bouge ensemble (bille, photo, PV, ailes), rien n'est masqué. Lu sur les temps du
  // faisceau : marche aussi dans l'aperçu du draft et la démo, sans événement.
  function recul(st, b, temps) {
    const S = BVB.sim; if (!S || !b.faisceaux || !b.faisceaux.length) return;
    let d = 0, ang = 0;
    for (const f of b.faisceaux) {
      const avant = (f.chargeFin - b.t) * S.PAS, reste = (f.fin - b.t) * S.PAS, ch = S.REGLES.ange.charge;
      let x;
      if (avant > 0) { const fr = Math.max(0, 1 - avant / ch); x = 0.03 * fr * fr; }                      // se ramasse
      else { const u = -avant; x = (0.03 + 0.15 * Math.exp(-u * 10) * Math.min(1, u / 0.035) + 0.006 * Math.sin(temps * 90)) * Math.min(1, Math.max(0, reste) / 0.15); }   // coup, puis vibre un peu
      if (x > d) { d = x; ang = f.visee; }
      if (avant <= 0 && st.tirVu !== Math.round(f.chargeFin)) { st.tirVu = Math.round(f.chargeFin); st.sursaut = Math.max(st.sursaut, 0.7); }   // les ailes sursautent
    }
    st.ox -= Math.cos(ang) * d; st.oy -= Math.sin(ang) * d;
  }

  // ---------------------------------------------------------------------------------------- dessin
  // Repère commun des décorations : centre de la bille, petit tremblement, inclinaison, écrasement du choc (comme la bille).
  function repere(ctx, b, st, ecr) {
    ctx.translate(b.x + st.ox * b.r, b.y + st.oy * b.r);
    ctx.rotate(st.tilt);
    if (ecr && ecr.f > 0) { const f = Math.sin(ecr.f * Math.PI) * ecr.f; ctx.rotate(ecr.a); ctx.scale(1 - 0.2 * f, 1 + 0.14 * f); ctx.rotate(-ecr.a); }
    ctx.scale(b.r, b.r);   // unités : rayons de bille
  }
  function image(ctx, p, flash) {
    ctx.drawImage(p.img, p.dx, p.dy, p.l, p.h);
    if (flash > 0.01) { const g = ctx.globalAlpha, c = ctx.globalCompositeOperation; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = g * flash; ctx.drawImage(p.img, p.dx, p.dy, p.l, p.h); ctx.globalAlpha = g; ctx.globalCompositeOperation = c; }
  }
  // Une aile tourne autour de sa racine ; « pli » la raccourcit un peu sur la largeur, comme si elle battait vers nous.
  // Niveau 3 : contour des ailes en or, plumes inchangées. Deux toiles par aile, préparées une seule fois : l'aile bordée d'or, et la bordure seule (reflet).
  function dorer(p, gauche) {
    const E = 2, w = p.img.naturalWidth * E, h = p.img.naturalHeight * E, neuf = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; return g; };
    const dedans = neuf(), bord = neuf(), or = neuf(), reflet = neuf(), EP = 2.7 * E;
    dedans.drawImage(p.img, 0, 0, w, h); dedans.globalCompositeOperation = "destination-in";   // intérieur : l'aile rognée de EP pixels tout autour
    for (let k = 0; k < 20; k++) dedans.drawImage(p.img, Math.cos((k * TAU) / 20) * EP, Math.sin((k * TAU) / 20) * EP, w, h);
    const borde = (g, peinture) => { g.fillStyle = peinture; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "destination-in"; g.drawImage(p.img, 0, 0, w, h); g.globalCompositeOperation = "destination-out"; g.drawImage(dedans.canvas, 0, 0); };
    const d = bord.createLinearGradient(0, 0, w * 0.35, h);   // or métallique : clair, chaud, clair
    d.addColorStop(0, "#ffe48a"); d.addColorStop(0.3, "#f2ae2e"); d.addColorStop(0.55, "#ffdc74"); d.addColorStop(0.8, "#e0951c"); d.addColorStop(1, "#ffd257");
    borde(bord, d); borde(reflet, "#ffdf90");
    or.drawImage(p.img, 0, 0, w, h); or.drawImage(bord.canvas, 0, 0);
    p.or = or.canvas; p.reflet = reflet.canvas; p.gauche = gauche;
  }
  const TRANCHES = 7;
  function dorures(ctx, p, temps, i) {   // reflet qui glisse de la racine vers la pointe toutes les 3,6 s, et deux petits éclats
    const g = ctx.globalAlpha, W = p.reflet.width, H = p.reflet.height, u = ((temps / 3.6 + i * 0.07) % 1) / 0.36;
    ctx.globalCompositeOperation = "lighter";
    if (u < 1) for (let k = 0; k < TRANCHES; k++) {
      const c = u * 1.4 - 0.2 + ((k + 0.5) / TRANCHES - 0.5) * 0.3, x0 = Math.max(0, c - 0.15 / TRANCHES), x1 = Math.min(1, c + 0.15 / TRANCHES); if (x1 <= x0) continue;
      const a = p.gauche ? 1 - x1 : x0, l = x1 - x0;
      ctx.globalAlpha = g * 0.9 * Math.sin(((k + 0.5) / TRANCHES) * Math.PI) * Math.sin(u * Math.PI);
      ctx.drawImage(p.reflet, a * W, 0, l * W, H, p.dx + a * p.l, p.dy, l * p.l, p.h);
    }
    for (let k = 0; k < 2; k++) {   // éclats : chacun à son rythme, à une place qui change à chaque fois
      const ph = temps * 0.42 + i * 0.37 + k * 0.5, tour = Math.floor(ph), v = (ph - tour) / 0.3; if (v >= 1) continue;
      const n = Math.sin((tour * 7.1 + i * 3.7 + k * 1.9) * 12.9898) * 43758.5453, h = n - Math.floor(n), t = 0.12 + 0.6 * h, f = Math.sin(v * Math.PI), e = p.l * 0.13 * f;
      const x = p.dx + (p.gauche ? t : 1 - t) * p.l, y = p.dy + (p.basse ? 0.85 - t * 0.55 : 0.14 + t * 0.42) * p.h;
      ctx.globalAlpha = g * 0.9 * f; ctx.drawImage(BVB.halo("#ffe9a8"), x - e, y - e * 0.16, e * 2, e * 0.32); ctx.drawImage(BVB.halo("#ffe9a8"), x - e * 0.16, y - e, e * 0.32, e * 2);
      ctx.globalAlpha = g * 0.5 * f; ctx.drawImage(BVB.halo("#ffc846"), x - e * 0.7, y - e * 0.7, e * 1.4, e * 1.4);
    }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = g;
  }
  function aile(ctx, J, p, ang, pli, flash, bob, temps = -1, i = 0) {   // temps ≥ 0 : version dorée
    if (!p) return;
    ctx.save(); ctx.translate(p.px, p.py + bob); ctx.rotate(ang); ctx.scale(J.k * pli, J.k);
    if (temps >= 0 && p.or) { ctx.drawImage(p.or, p.dx, p.dy, p.l, p.h); if (flash > 0.01) { ctx.globalCompositeOperation = "lighter"; const g = ctx.globalAlpha; ctx.globalAlpha = g * flash; ctx.drawImage(p.img, p.dx, p.dy, p.l, p.h); ctx.globalAlpha = g; } dorures(ctx, p, temps, i); }
    else image(ctx, p, flash);
    ctx.restore();
  }
  function arriere(ctx, b, st, niv, temps, ecr) {   // derrière la bille : les ailes
    const J = niv >= 2 ? jeux.n23 : jeux.n1; if (!J) return;
    const s1 = Math.sin(st.flap), s2 = Math.sin(st.flap - 0.75), bob = Math.sin(temps * 2.4 + st.bob) * 0.03, fl = st.flash * 0.55;
    const haut = s1 * st.amp + st.sursaut * 0.16, bas = s2 * st.amp * 0.8 + st.sursaut * 0.1;
    const pliH = 1 - 0.07 * (0.5 + 0.5 * s1), pliB = 1 - 0.06 * (0.5 + 0.5 * s2);
    ctx.save(); repere(ctx, b, st, ecr);
    if (niv >= 2) {   // la paire du bas d'abord : elle passe derrière celle du haut
      const t3 = niv === 3 ? temps : -1;
      aile(ctx, J, J.P.aile_bas_g, -bas, pliB, fl, bob * 0.6, t3, 2); aile(ctx, J, J.P.aile_bas_d, bas, pliB, fl, bob * 0.6, t3, 3);
      aile(ctx, J, J.P.aile_haut_g, haut, pliH, fl, bob, t3, 0); aile(ctx, J, J.P.aile_haut_d, -haut, pliH, fl, bob, t3, 1);
    } else { aile(ctx, J, J.P.aile_g, haut, pliH, fl, bob); aile(ctx, J, J.P.aile_d, -haut, pliH, fl, bob); }
    ctx.restore();
  }
  // ---- yeux : dessinés une fois hors écran (blanc, iris, contour ; version normale et version dorée), puis assemblés
  const OL = 0.215, OH = 0.108, OP = 0.086, OD = 280;   // demi-largeur, demi-hauteur, pupille (en rayons de bille) ; pixels par rayon
  const AMANDE = new Path2D(); AMANDE.moveTo(-OL, 0); AMANDE.bezierCurveTo(-OL * 0.5, -OH * 1.33, OL * 0.5, -OH * 1.33, OL, 0); AMANDE.bezierCurveTo(OL * 0.5, OH * 1.33, -OL * 0.5, OH * 1.33, -OL, 0); AMANDE.closePath();
  function toile(peindre) {
    const c = document.createElement("canvas"); c.width = Math.ceil(0.5 * OD); c.height = Math.ceil(0.3 * OD);
    const g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.scale(OD, OD); g.lineJoin = "round"; peindre(g); return c;
  }
  let YEUX = null;
  function yeux() {
    if (YEUX) return YEUX;
    const blanc = (h, b) => toile((g) => { const d = g.createLinearGradient(-OL, OH, OL, -OH); d.addColorStop(0, b); d.addColorStop(0.55, h); d.addColorStop(1, h); g.fillStyle = d; g.fill(AMANDE); });
    const contour = (dehors, dedans) => toile((g) => { g.strokeStyle = dehors; g.lineWidth = dedans ? 0.026 : 0.016; g.stroke(AMANDE); if (dedans) { g.strokeStyle = dedans; g.lineWidth = 0.016; g.stroke(AMANDE); } });
    const rond = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    return (YEUX = {
      blanc: blanc("#ffffff", "#cfd8ee"), contour: contour("#26365f"), iris: toile((g) => { rond(g, 0, 0, OP, "#0a0e1e"); rond(g, -0.028, -0.03, 0.026, "#ffffff"); }),
      blancOr: blanc("#fff8dc", "#ffd873"), contourOr: contour("#7a4300", "#ffc93c"),
      irisOr: toile((g) => { const d = g.createRadialGradient(0, 0.01, 0.01, 0, 0, OP); d.addColorStop(0, "#fff0a8"); d.addColorStop(0.55, "#ffb51f"); d.addColorStop(1, "#c96a00"); g.fillStyle = d; g.beginPath(); g.arc(0, 0, OP, 0, TAU); g.fill();
        rond(g, 0, 0, 0.034, "#4a2300"); rond(g, -0.028, -0.03, 0.024, "#ffffff"); }),
    });
  }
  const flotte = (st, i, temps) => Math.sin(temps * 2.2 + st.bob + i * 1.3) * 0.022;
  function poser(ctx, im, x, y) { const l = im.width / OD, h = im.height / OD; ctx.drawImage(im, x - l / 2, y - h / 2, l, h); }
  function dessinerOeil(ctx, e, st, i, temps) {
    const Y = yeux(), a = Math.max(0, Math.min(1, st.act[i])), ech = e.t * (1 + OEIL_ACTIF * a + 0.025 * a * Math.sin(temps * 13)), px = st.regX[i] * REGARD_X, py = st.regY[i] * REGARD_Y;
    const clin = st.clin > 0 ? 1 - 0.88 * Math.sin(st.clin * Math.PI) * (1 - a) : 1, g = ctx.globalAlpha;   // un œil qui tire ne cligne pas
    ctx.save(); ctx.translate(e.x, e.y + flotte(st, i, temps)); ctx.scale(ech, ech);
    if (a > 0.01) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = g * 0.42 * a; ctx.drawImage(BVB.halo("#ffb52e"), -0.42, -0.3, 0.84, 0.6); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = g; }
    ctx.scale(1, clin);
    ctx.save(); ctx.clip(AMANDE);
    if (a < 0.99) { poser(ctx, Y.blanc, 0, 0); poser(ctx, Y.iris, px, py); }
    if (a > 0.01) { ctx.globalAlpha = g * a; poser(ctx, Y.blancOr, 0, 0); poser(ctx, Y.irisOr, px, py); ctx.globalAlpha = g; }
    ctx.restore();
    if (a < 0.99) poser(ctx, Y.contour, 0, 0);
    if (a > 0.01) { ctx.globalAlpha = g * a; poser(ctx, Y.contourOr, 0, 0); ctx.globalAlpha = g; }
    if (st.flash > 0.01) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = g * st.flash * 0.4; poser(ctx, Y.blanc, 0, 0); }
    ctx.restore();
  }
  const easeRetour = (x) => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  function anneau(ctx, p, an, vie, temps, k) {
    if (!p) return;
    let ech = 1, alpha = 0.74 + 0.26 * vie;
    if (an.vu) { if (an.app < 1) { ech = 0.6 + 0.4 * easeRetour(an.app); alpha *= Math.min(1, an.app * 2); } }
    else if (an.dis < 1) { ech = 1 + 0.35 * an.dis; alpha = 1 - an.dis; }   // anneau brisé : il s'ouvre et s'efface
    else return;
    ctx.save(); ctx.scale(p.kA * ech, p.kA * ech);   // pas de balancement : l'arrière de l'anneau est caché par la bille, il doit rester calé dessus
    ctx.globalAlpha *= alpha;
    image(ctx, p, Math.max(an.flash, an.vu ? 0 : 1 - an.dis) * 0.9);
    ctx.restore();
  }
  function avant(ctx, b, st, niv, temps, ecr) {   // devant la bille : anneaux, auréole
    const J = niv >= 2 ? jeux.n23 : jeux.n1; if (!J) return;
    ctx.save(); repere(ctx, b, st, ecr);
    if (niv === 3) for (const k of ORDRE_ANNEAUX) {   // un anneau par flanc : ils ne passent ni sur le visage ni sur les PV
      const an = b.anneaux && b.anneaux[k], m = st.anneaux[k].max, vie = an && m > 0 ? Math.max(0, Math.min(1, an.pv / m)) : 1;
      anneau(ctx, J.P[k ? "anneau_droit" : "anneau_gauche"], st.anneaux[k], vie, temps, k);
    }
    const p = J.P.aureole;
    if (p) {   // auréole : flotte, se balance, avec sa lueur douce par-dessous
      const y = J.aureoleY + Math.sin(temps * 2.6 + st.bob) * 0.05, w = p.l * J.k;
      ctx.save(); ctx.translate(J.aureoleX, y); ctx.rotate(Math.sin(temps * 1.7 + st.bob) * 0.05);
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= 0.5 + 0.15 * Math.sin(temps * 3.1); ctx.drawImage(BVB.halo("#ffe08a"), -w * 0.75, -w * 0.38, w * 1.5, w * 0.76); ctx.restore();
      ctx.scale(J.k, J.k); image(ctx, p, st.flash * 0.6); ctx.restore();
    }
    ctx.restore();
  }
  function devantTout(ctx, b, st, niv, temps, ecr) {   // les yeux, en dernier : la jauge de recharge passe derrière eux
    const J = jeux.n23; if (!J || niv < 2) return;
    const nb = niv === 3 ? J.yeux.length : 1;
    ctx.save(); repere(ctx, b, st, ecr);
    for (let i = 0; i < nb; i++) dessinerOeil(ctx, J.yeux[i], st, i, temps);
    ctx.restore();
  }
  const ORDRE_ANNEAUX = [1, 0];
  // Position de l'œil du haut dans l'arène (les rayons du Super Ange en partent).
  const OEIL = [0, 0];
  function oeilHaut(b, st) {
    const J = jeux.n23, e = J && J.yeux[0]; if (!e) { OEIL[0] = b.x; OEIL[1] = b.y - b.r * 1.27; return OEIL; }
    const c = Math.cos(st.tilt), s = Math.sin(st.tilt);
    OEIL[0] = b.x + (st.ox + e.x * c - e.y * s) * b.r; OEIL[1] = b.y + (st.oy + e.x * s + e.y * c) * b.r;
    return OEIL;
  }

  // Position exacte de la pupille de l'œil i telle qu'elle est dessinée (flottement, taille et regard compris), écrite dans out : le rayon en part.
  function oeil(b, st, i, temps, out) {
    const J = jeux.n23, e = J && J.yeux[i]; if (!e) { out[0] = b.x; out[1] = b.y - b.r * 1.27; return out; }
    const ech = e.t * (1 + OEIL_ACTIF * st.act[i]), x = e.x + st.regX[i] * REGARD_X * ech, y = e.y + flotte(st, i, temps) + st.regY[i] * REGARD_Y * ech, c = Math.cos(st.tilt), s = Math.sin(st.tilt);
    out[0] = b.x + (st.ox + x * c - y * s) * b.r; out[1] = b.y + (st.oy + x * s + y * c) * b.r;
    return out;
  }

  // ---------------------------------------------------------------------------------------- réactions aux coups
  const OR = ["#ffd23d", "#fff2b0", "#ffb800"];
  function point(b, st, k, t, out) {   // un point sur l'anneau k (t de 0 à 1), dans l'arène
    const p = jeux.n23 && jeux.n23.P[k ? "anneau_droit" : "anneau_gauche"];
    if (!p) { out[0] = b.x; out[1] = b.y; return out; }
    const x = p.bout[0] + (p.bout[2] - p.bout[0]) * t, y = p.bout[1] + (p.bout[3] - p.bout[1]) * t, c = Math.cos(st.tilt), s = Math.sin(st.tilt);
    out[0] = b.x + (x * c - y * s) * b.r; out[1] = b.y + (x * s + y * c) * b.r;
    return out;
  }
  const PT = [0, 0];
  function eclats(fx, b, st, k, nb, vitesse, vie) {   // éclats dorés le long de l'anneau
    for (let i = 0; i < nb; i++) {
      point(b, st, k, 0.15 + Math.random() * 0.7, PT);
      const an = Math.atan2(PT[1] - b.y, PT[0] - b.x) + (Math.random() - 0.5) * 1.6, v = vitesse * (0.5 + Math.random());
      if (i % 3) fx.point(PT[0], PT[1], Math.cos(an) * v, Math.sin(an) * v, vie * (0.6 + Math.random() * 0.6), 2 + Math.random() * 2.5, OR[i % 3]);
      else fx.eclat(PT[0], PT[1], Math.cos(an) * v, Math.sin(an) * v, vie, 4 + Math.random() * 4, OR[0]);
    }
    point(b, st, k, 0.5, PT); fx.lueur(PT[0], PT[1], b.r * 3, 0.22, "#ffe08a");
  }
  const reactions = {
    touche(st, montant) { if (!st) return; st.flash = 1; st.secousse = Math.min(1, 0.35 + (montant || 0) * 0.05); st.sursaut = Math.max(st.sursaut, 0.8); },
    choc(st, force) { if (!st) return; st.sursaut = 1; st.secousse = Math.max(st.secousse, Math.min(0.8, 0.3 + (force || 0) * 0.03)); },
    anneauTouche(st, k, fx, b) { if (!st || !pret()) return; st.anneaux[k].flash = 1; st.secousse = Math.max(st.secousse, 0.5); st.sursaut = Math.max(st.sursaut, 0.5); eclats(fx, b, st, k, 10, 220, 0.45); },
    anneauBrise(st, k, fx, b) { if (!st || !pret()) return false; st.secousse = 1; st.flash = 0.8; eclats(fx, b, st, k, 26, 380, 0.8); return true; },
    anneauRevient(st, fx, b) { if (!st || !pret()) return; for (const k of ORDRE_ANNEAUX) if (b.anneaux && b.anneaux[k] && b.anneaux[k].pv > 0) eclats(fx, b, st, k, 8, 90, 0.5); },
  };

  BVB.ange = { pret, etat, maj, arriere, avant, devantTout, oeilHaut, oeil, ...reactions };
})();
