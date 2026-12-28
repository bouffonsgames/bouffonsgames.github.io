// Ball vs Ball : animations, entailles et impacts du Samouraï (affichage seulement : aucune règle, aucun dégât ici).
//
// const v = new BVB.SamouraiVFX()
//   v.evenement(e, bs)      un événement de la simulation (katana, coupe, superCoup, tornadeCoup, combo…)
//   v.maj(dt, bs)           avance les animations ; les gels (hitstop) n'arrêtent QUE l'affichage, jamais la simulation
//   v.poser(bs) / v.rendre(bs)   avant / après le dessin : décale les billes (recul, fente, gel), puis remet les positions exactes
//   v.ecraser(place)        { a, x, y } : étirement de la bille dans la direction du coup, ou null
//   v.dessous(ctx, bs)      calques sous les billes ; v.dessus(ctx, bs) : calques au-dessus
//   v.sorti(place)          0 : sabres rangés dans le dos, 1 : sortis (lu par samourai.js)
//   v.sx, v.sy              secousse courte, dans la direction du coup
// Calques : 0 traits de vitesse et envol (sous les billes) · 1 entailles en croissant · 2 lames et images rémanentes
//           3 micro-coupures et lignes de fracture · 4 éclats et morceaux · 5 flash et texte « COUPÉ ! »
// Tout se règle dans CHOREO (secondes, unités d'arène, radians). Tableaux fixes : rien n'est alloué pendant le combat.
(() => {
  const BVB = (window.BVB = window.BVB || {}), TAU = Math.PI * 2, PAS = 1 / 240;
  const CHOREO = {
    // balaye : durée du geste · gel : arrêt sur image · fond : la traînée se referme · ouvre : angle du croissant · ep : épaisseur au centre
    // persp : aplatissement (perspective) · recul : anticipation · fente : avancée de la bille · etire : étirement (0,1 = 10 %)
    n1: { balaye: 0.075, gel: 0.03, fond: 0.17, ouvre: 2.5, ep: 25, persp: 0.84, recul: 5, fente: 9, etire: 0.09, eclats: 7, secousse: 2.5 },
    n2: { balaye: 0.08, gel: 0.035, fond: 0.2, ouvre: 3.1, ep: 35, persp: 0.86, recul: 6, fente: 11, etire: 0.11, eclats: 12, secousse: 3.5 },
    n3: { balaye: 0.07, gel: 0.045, fond: 0.2, ouvre: 2.7, ep: 31, persp: 0.72, croise: 0.62, allonge: 16, recul: 5, fente: 10, etire: 0.1, eclats: 9, secousse: 3, decale: 0.035 },
    coupe: { gel: 0.035, flash: 0.07, ligne: 0.17, longueur: 74, morceaux: 0.5, ecart: 190, eclats: 9, texte: 0.62, secousse: 2.5 },
    super: { balaye: 0.09, gel: 0.075, fond: 0.3, ouvre: 4.1, ep: 54, persp: 0.88, recul: 9, fente: 27, etire: 0.17, eclats: 18, secousse: 10, onde: 0.3, ondeLoin: 125 },
    tornade: { entree: 0.18, sortie: 0.25, vitesse: 9.5, variation: 6.5, rythme: 5.2, aspire: 46, repos: 14, secousse: 3 },
    // Ultime niveau 3. Nombre de coupures et rythme : SIM.REGLES.samourai (slashCount, comboPrepa, comboTous, comboArret). gel : en images (1/60 s)
    // L : demi-longueur du ruban · ep : épaisseur · courbe : cambrure · ecart : angle de chaque branche de la croix finale
    combo: {
      anticipation: { duree: 0.16, vibre: 2.4, squash: 0.13, flash: 46 },
      coupe: { balaye: 0.045, gel: 5, fond: 0.12, L: 165, ep: 50, courbe: 0.5, secousse: 7, cicatrice: 0.36, rebond: 12, eclats: 9 },
      fin: { balaye: 0.07, gel: 8, fond: 0.28, L: 172, ep: 60, courbe: 0.42, ecart: 0.98, decale: 0.03, fente: 22, etire: 0.16, eclats: 20, secousse: 14, onde: 0.34, ondeLoin: 105 } },
    arme: 0.1,   // l'anticipation commence ce temps avant un coup prévisible (ennemi à portée, recharge presque finie)
  };
  // Palette : blanc (tranchant), couleur vive du joueur (rouge pour le rouge), or (parade, critique), gris bleuté (acier).
  const VIF = ["#ff2430", "#1f8fff", "#14c96c", "#ffb000"], FONCE = ["#a80d22", "#0a4fae", "#067a41", "#b36a00"], CLAIR = ["#ff8d84", "#a6d6ff", "#a6f2c8", "#ffe3a0"], BLANC = "#ffffff", OR = "#ffc53d", ACIER = "#c9d6ea", ACIER2 = "#64728c";
  // Croissant : du plus large et transparent au plus fin et blanc -> dégradé blanc, couleur, transparent, sans créer de gradient.
  const NC = 18, EPAIS = [], FORCE = [], TEINTE = [];
  for (let i = 0; i < NC; i++) { const t = i / (NC - 1); EPAIS.push(1 - 0.92 * Math.pow(t, 0.92)); FORCE.push(t < 0.3 ? 0.09 + 0.2 * t : t < 0.62 ? 0.2 + 0.6 * (t - 0.3) : t < 0.76 ? 0.5 : 0.85); TEINTE.push(t < 0.24 ? 1 : t < 0.66 ? 0 : t < 0.78 ? 2 : 3); }
  const borne = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const sec = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 4));                                       // départ explosif, arrivée nette (le coup)
  const ressort = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2));   // dépasse un peu puis revient (sortie des lames, texte)
  const N = 30, COS = new Float32Array(N + 1), SIN = new Float32Array(N + 1), PROF = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) PROF[i] = Math.pow(Math.sin(Math.PI * Math.pow(i / N, 1.2)), 0.85);   // épais au centre, effilé aux deux bouts
  function croissant(ctx, R, a0, a1, ep, p, al) {
    if (Math.abs(a1 - a0) < 0.04 || al <= 0.01) return;
    for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N; COS[i] = Math.cos(a); SIN[i] = Math.sin(a); }
    for (let c = 0; c < NC; c++) {
      ctx.globalAlpha = al * FORCE[c]; ctx.fillStyle = TEINTE[c] === 0 ? VIF[p] : TEINTE[c] === 1 ? FONCE[p] : TEINTE[c] === 2 ? CLAIR[p] : BLANC;
      const e = ep * EPAIS[c]; ctx.beginPath(); ctx.moveTo(R * COS[0], R * SIN[0]);
      for (let i = 1; i <= N; i++) ctx.lineTo(R * COS[i], R * SIN[i]);
      for (let i = N; i >= 0; i--) { const r = R - e * PROF[i]; ctx.lineTo(r * COS[i], r * SIN[i]); }
      ctx.fill();
    }
  }
  function lentille(ctx, L, w, coul, al) { ctx.globalAlpha = al; ctx.fillStyle = coul; ctx.beginPath(); ctx.moveTo(-L, 0); ctx.quadraticCurveTo(0, -w * 2, L, 0); ctx.quadraticCurveTo(0, w * 2, -L, 0); ctx.fill(); }
  function etoile(ctx, x, y, r, a, coul, al) {   // flash net à quatre branches (pas de halo)
    ctx.globalAlpha = al; ctx.fillStyle = coul; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const q = a + i * TAU / 8, d = i % 2 ? r * 0.16 : i % 4 ? r * 0.6 : r; ctx.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d); }
    ctx.fill();
  }
  // Angle de chaque grosse coupure par rapport à l'axe Samouraï -> cible : diagonale, diagonale inverse, verticale, traversante
  const ANGLES = [0.85, -0.8, 1.52, -0.3, 0.45];
  const NR = 16, RX = new Float32Array(N + 1), RY = new Float32Array(N + 1), RNX = new Float32Array(N + 1), RNY = new Float32Array(N + 1);
  // Grand ruban de coupe : traverse l'origine de -L à +L, cambré, effilé aux deux bouts ; corps vif, tranchant blanc
  function ruban(ctx, L, ep, courbe, t0, t1, p, al) {
    if (t1 - t0 < 0.03 || al <= 0.01) return; const Rc = L / Math.sin(courbe);
    for (let i = 0; i <= N; i++) { const f = courbe * (t0 + (t1 - t0) * i / N); RNX[i] = Math.sin(f); RNY[i] = Math.cos(f); RX[i] = Rc * RNX[i]; RY[i] = Rc * (RNY[i] - 1); }
    for (let c = 0; c < NR; c++) {
      const t = c / (NR - 1), ext = ep * 0.44, int = ext - ep * (1 - 0.8 * t);   // le tranchant (bord extérieur) est blanc et net, le corps rouge s'étend derrière
      ctx.globalAlpha = al * (t < 0.2 ? 0.2 + 1.2 * t : t < 0.58 ? 0.5 : 0.85); ctx.fillStyle = t < 0.58 ? VIF[p] : t < 0.7 ? CLAIR[p] : BLANC; ctx.beginPath();
      for (let i = 0; i <= N; i++) ctx.lineTo(RX[i] + RNX[i] * ext * PROF[i], RY[i] + RNY[i] * ext * PROF[i]);
      for (let i = N; i >= 0; i--) ctx.lineTo(RX[i] + RNX[i] * int * PROF[i], RY[i] + RNY[i] * int * PROF[i]);
      ctx.fill();
    }
  }
  const pool = (n, f) => Array.from({ length: n }, f), alea = (a, b) => a + (b - a) * Math.random();

  class SamouraiVFX {
    constructor() {
      this.arcs = pool(14, () => ({ on: false })); this.micro = pool(40, () => ({ on: false })); this.eclats = pool(200, () => ({ on: false })); this.morceaux = pool(10, () => ({ on: false }));
      this.ondes = pool(5, () => ({ on: false })); this.flashs = pool(12, () => ({ on: false })); this.textes = pool(4, () => ({ on: false }));
      this.acteurs = pool(4, () => ({ type: "", age: 9, an: 0, sens: 1, arme: 0, armeVu: false, claque: 0, sorti: 0, t: 0, phi: 0, tor: 0, k: 0, gx: 0, gy: 0, tg: 9, dg: 0, x: 0, y: 0, dx: 0, dy: 0, ex: 1, ey: 1, vol: 0, superVu: -1, finVu: -1, hx: 0, hy: 0, ha: 9, vib: 0, bx: 0, by: 0, dernier: false, cic: pool(6, () => ({ age: 9, an: 0 })) }));
      this.rubans = pool(8, () => ({ on: false })); this.guide = false;
      this.gel = 0; this.gelDans = 0; this.gelPuis = 0; this.sx = this.sy = 0; this.sec = { dx: 0, dy: 0, f: 0, t: 0 }; this.temps = 0; this.montre = [true, true, true, true, true, true]; this.actif = false; this.etir = { a: 0, x: 1, y: 1 };
    }
    prendre(l) { for (const q of l) if (!q.on) return q; let m = l[0]; for (const q of l) if (q.age > m.age) m = q; return m; }
    arc(b, R, an, sens, c, o = null) {   // croissant attaché à la bille b
      const q = this.prendre(this.arcs); q.on = true; q.age = -(o?.delai || 0); q.b = b; q.p = b.place % 4; q.R = R; q.an = an; q.sens = sens; q.c = c; q.ep = o?.ep || c.ep; q.persp = c.persp || 0.86; q.tilt = o?.tilt || 0; q.al = o?.al || 1; return q;
    }
    coupure(x, y, an, L, w, dur, or = false, p = 0, delai = 0) { const q = this.prendre(this.micro); q.on = true; q.age = -delai; q.x = x; q.y = y; q.an = an; q.L = L; q.w = w; q.dur = dur; q.or = or; q.p = p; }
    eclat(x, y, a, v, len, dur, teinte, p, w = 2.4) { const q = this.prendre(this.eclats); q.on = true; q.age = 0; q.x = x; q.y = y; q.vx = Math.cos(a) * v; q.vy = Math.sin(a) * v; q.len = len; q.dur = dur; q.teinte = teinte; q.p = p; q.w = w; }
    gerbe(x, y, an, ouvre, n, v0, v1, p, or = 0.3) { for (let i = 0; i < n; i++) this.eclat(x, y, an + alea(-ouvre, ouvre), alea(v0, v1), alea(9, 22), alea(0.14, 0.28), Math.random() < or ? 2 : i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 3, p); }
    flash(x, y, r, dur, or = false) { const q = this.prendre(this.flashs); q.on = true; q.age = 0; q.x = x; q.y = y; q.r = r; q.dur = dur; q.or = or; q.a = alea(0, 1.5); }
    onde(b, R, an, c, p) { const q = this.prendre(this.ondes); q.on = true; q.age = 0; q.x = b.x; q.y = b.y; q.R = R; q.an = an; q.dur = c.onde; q.loin = c.ondeLoin; q.p = p; }
    secouer(an, f) { if (f >= this.sec.f * (1 - this.sec.t / 0.2)) { this.sec.dx = Math.cos(an); this.sec.dy = Math.sin(an); this.sec.f = f; this.sec.t = 0; } }
    geler(c) { this.gelPuis = Math.max(this.gelPuis, c.gel); this.gelDans = (c.balaye || 0) * 0.3; }   // la lame file d'abord jusqu'à la cible, puis tout s'arrête dessus
    figer(b, d) { const a = this.acteurs[b.place % 4]; a.gx = b.x; a.gy = b.y; a.tg = 0; a.dg = d; }
    action(b, type, an) { const a = this.acteurs[b.place % 4]; a.type = type; a.age = 0; a.an = an; a.sens = -a.sens; a.arme = 0; a.armeVu = false; return a; }
    // --- Ultime niveau 3, en modules ---
    anticipation(b, w) {   // temps d'arrêt : la bille se tasse et vibre, les deux lames se croisent devant elle et flashent
      const a = this.action(b, "degaine", w ? Math.atan2(w.y - b.y, w.x - b.x) : 0); a.k = 0; a.dernier = false; a.flashe = false;
    }
    heavySlash(b, w, angle, width, color, c = CHOREO.combo.coupe, delai = 0, courbe = 1) {   // une grosse coupure qui traverse la cible w ; angle en radians, width en px, color : 0 à 3 (couleur du joueur)
      const q = this.prendre(this.rubans); q.on = true; q.age = -delai; q.b = b; q.x = w.x; q.y = w.y; q.an = angle; q.ep = width; q.p = color; q.c = c; q.courbe = courbe; return q;
    }
    hitstop(images, apres) { this.gelPuis = Math.max(this.gelPuis, images / 60); this.gelDans = apres; }   // arrêt sur image, une fois la coupure ouverte
    impact(w, angle, c, p) {   // sur la cible : cicatrice dans l'axe de la coupe, vibration pendant l'arrêt, puis rebond sec
      const a = this.acteurs[w.place % 4]; a.hx = Math.cos(angle); a.hy = Math.sin(angle); a.ha = 0; a.parCic = p; a.vib = c.rebond || 0; let m = a.cic[0]; for (const q of a.cic) if (q.age > m.age) m = q; m.age = 0; m.an = angle;
    }
    finisher(b, w, an) {   // double croix massive, plantée à l'endroit de l'impact
      const c = CHOREO.combo.fin, p = b.place % 4, a = this.action(b, "fin", an); a.sens = 1; a.finVu = b.t;
      this.heavySlash(b, w, an + c.ecart, c.ep, p, c, 0, 1); this.heavySlash(b, w, an + Math.PI - c.ecart, c.ep, p, c, c.decale, -1);
      this.flash(w.x, w.y, 60, 0.12, true); this.hitstop(c.gel, c.balaye + c.decale); this.figer(b, c.gel / 60); this.secouer(an, c.secousse);
    }
    knockback(b, w, an) {   // la cible part dans l'axe du coup : front d'acier et éclats dirigés, rien d'autre
      const c = CHOREO.combo.fin, p = b.place % 4, a = this.acteurs[w.place % 4]; this.figer(w, c.gel / 60 + 0.05); a.vol = 0.6 + c.gel / 60; a.par = p; a.vib = 0;
      this.onde(w, w.r + 6, an, c, p); this.gerbe(w.x + Math.cos(an) * w.r, w.y + Math.sin(an) * w.r, an, 0.38, c.eclats, 420, 900, p, 0.4);
    }
    portee(b, x) { return b.r + x * BVB.sim.T(b); }

    evenement(e, bs) {
      const b = bs[e.place]; if (!b || b.pouvoir !== "samourai") return false;
      const R = BVB.sim.REGLES.samourai, niv = BVB.sim.nv(b, "samourai"), p = b.place % 4, w = e.cible != null ? bs[e.cible] : null; this.actif = true;
      switch (e.quoi) {
        case "katana": {
          if (b.combo || this.acteurs[p].finVu === b.t) return true;   // l'enchaînement a ses propres événements
          if (this.acteurs[p].superVu === b.t) { if (w) this.touche(b, w, e.ang, CHOREO.super, p); return true; }
          if (b.tornadeFin > b.t) { if (w) this.happe(b, w, p); return true; }
          const c = niv === 3 ? CHOREO.n3 : niv === 2 ? CHOREO.n2 : CHOREO.n1, a = this.action(b, "coup", e.ang), D = this.portee(b, R.portee) + (c.allonge || 0);
          if (niv === 3) { this.arc(b, D, e.ang, 1, c, { tilt: c.croise }); this.arc(b, D, e.ang, -1, c, { tilt: -c.croise, delai: c.decale }); }
          else { this.arc(b, D, e.ang, a.sens, c, { tilt: 0.16 * a.sens }); if (niv === 2) { this.arc(b, D + 7, e.ang, a.sens, c, { tilt: 0.3 * a.sens, delai: 0.03, ep: 11, al: 0.6 }); a.claque = 1; } }
          if (w) this.touche(b, w, e.ang, c, p, niv);
          this.geler(c); this.secouer(e.ang, c.secousse); return true;
        }
        case "coupe": {
          const c = CHOREO.coupe, long = e.k === "missile" || e.k === "fleche" || e.k === "lance", ar = Math.atan2(e.vy || 0, e.vx || 1), al = e.ang + 1.2 * this.acteurs[p].sens;
          if (!b.combo && !(b.tornadeFin > b.t)) { const n = niv === 3 ? CHOREO.n3 : niv === 2 ? CHOREO.n2 : CHOREO.n1, a = this.action(b, "coup", e.ang); this.arc(b, this.portee(b, R.portee), e.ang, a.sens, n, { ep: n.ep * 0.85, tilt: 0.16 * a.sens }); }
          this.coupure(e.x, e.y, al, c.longueur, 5.5, c.ligne, true, p); this.flash(e.x, e.y, 34, c.flash, true);
          for (let i = -1; i <= 1; i += 2) {   // les deux morceaux s'écartent de part et d'autre de la coupure et partent vers l'extérieur
            const q = this.prendre(this.morceaux), n = al + i * Math.PI / 2; q.on = true; q.age = 0; q.x = e.x; q.y = e.y; q.i = i; q.a = al; q.ar = ar - al; q.long = long; q.r = Math.max(12, e.r || 9); q.p = p; q.rot = 0; q.vr = i * alea(7, 11); q.vx = Math.cos(n) * c.ecart + Math.cos(e.ang) * 110; q.vy = Math.sin(n) * c.ecart + Math.sin(e.ang) * 110;
          }
          this.gerbe(e.x, e.y, al, 0.35, Math.ceil(c.eclats / 2), 240, 460, p, 0.75); this.gerbe(e.x, e.y, al + Math.PI, 0.35, Math.floor(c.eclats / 2), 240, 460, p, 0.75);
          if (!b.combo) { const q = this.prendre(this.textes); q.on = true; q.age = 0; q.x = e.x + Math.cos(e.ang) * 34; q.y = e.y + Math.sin(e.ang) * 30 - 12; q.pen = alea(-0.09, 0.09); }
          if (!b.combo) { this.geler(c); this.secouer(e.ang, c.secousse); } return true;
        }
        case "superPret": this.flash(b.x - b.r * 0.98, b.y + b.r * 0.76, 26, 0.16, true); return true;
        case "superCoup": {
          const c = CHOREO.super, t = this.proche(b, bs), an = t ? Math.atan2(t.y - b.y, t.x - b.x) : Math.atan2(b.vy, b.vx), D = this.portee(b, R.superPortee), a = this.action(b, "super", an); a.superVu = b.t;
          this.arc(b, D, an, a.sens, c); this.arc(b, D - 16, an, a.sens, c, { ep: 20, delai: 0.028, al: 0.7, tilt: 0.1 * a.sens }); this.onde(b, D - 14, an, c, p); this.figer(b, c.gel); this.geler(c);
          for (let i = 0; i < 9; i++) { const n = alea(-1, 1); const q = b.r * Math.sqrt(1 - n * n * 0.8) + 34; this.eclat(b.x - Math.cos(an) * q - Math.sin(an) * n * b.r, b.y - Math.sin(an) * q + Math.cos(an) * n * b.r, an + Math.PI, alea(160, 420), alea(26, 52), 0.22, i % 3 ? 3 : 0, p, 3); }   // traits de vitesse de la fente
          this.gerbe(b.x + Math.cos(an) * D * 0.86, b.y + Math.sin(an) * D * 0.86, an, 0.9, c.eclats, 260, 640, p, 0.3); this.secouer(an, c.secousse); return true;
        }
        case "tornade": this.acteurs[p].phi = Math.atan2(b.vy, b.vx); return true;
        case "tornadeCoup": return true;
        case "comboDebut": this.anticipation(b, w); return true;
        case "comboCoup": {   // le Samouraï reste en place, c'est la coupure qui traverse la cible
          const c = CHOREO.combo.coupe, a = this.action(b, "rafale", e.ang), th = e.ang + ANGLES[(e.k - 1) % 5] + (e.k % 2 ? 0 : Math.PI); a.k = e.k; a.dernier = e.dernier; if (!w) return true;
          this.heavySlash(b, w, th, c.ep, p, c, 0, e.k % 2 ? 1 : -1); this.impact(w, th, c, p); this.hitstop(c.gel, c.balaye); this.secouer(th, c.secousse);
          this.gerbe(e.x + Math.cos(th) * w.r, e.y + Math.sin(th) * w.r, th, 0.3, c.eclats, 300, 640, p, 0.35); this.flash(e.x - Math.cos(th) * w.r, e.y - Math.sin(th) * w.r, 34, 0.07, true); return true;
        }
        case "comboFin": if (w) { this.finisher(b, w, e.ang); this.knockback(b, w, e.ang); } return true;
        case "comboRate": this.acteurs[p].type = ""; return true;
      }
      return false;
    }
    proche(b, bs) { let m = null, d = 1e9; for (const w of bs) if (w !== b && w.pv > 0) { const q = (w.x - b.x) ** 2 + (w.y - b.y) ** 2; if (q < d) { d = q; m = w; } } return m; }
    touche(b, w, an, c, p, niv = 1) {   // éclats sur la cible, dans le sens du tranchant
      const x = w.x - Math.cos(an) * w.r * 0.8, y = w.y - Math.sin(an) * w.r * 0.8, s = this.acteurs[p].sens; this.flash(x, y, 24 + c.ep * 0.4, 0.07, niv === 2);
      this.gerbe(x, y, an + s * 1.1, 0.55, c.eclats, 200, 480, p, niv === 2 ? 0.6 : 0.2);
    }
    happe(b, w, p) {   // tornade : la cible est tailladée, les éclats sont éjectés vers l'extérieur
      const an = Math.atan2(w.y - b.y, w.x - b.x), x = w.x - Math.cos(an) * w.r * 0.75, y = w.y - Math.sin(an) * w.r * 0.75;
      this.coupure(x, y, an + Math.PI / 2 + alea(-0.4, 0.4), 62, 6, 0.17, false, p); this.gerbe(x, y, an + 0.75, 0.4, 8, 260, 560, p, 0.35); this.flash(x, y, 30, 0.07); this.secouer(an + 0.8, CHOREO.tornade.secousse);
    }

    maj(dtReel, bs) {
      if (!this.actif) { for (const b of bs) if (b.pouvoir === "samourai") this.actif = true; if (!this.actif) return; }
      if (this.gelPuis > 0 && (this.gelDans -= dtReel) <= 0) { this.gel = this.gelPuis; this.gelPuis = 0; }
      let dt = dtReel; if (this.gel > 0) { const g = Math.min(this.gel, dt); this.gel -= g; dt -= g * 0.94; }   // arrêt sur image : l'animation avance à 6 %
      this.temps += dt; const q = this.sec; q.t += dtReel; const f = q.t < 0.2 ? q.f * Math.pow(1 - q.t / 0.2, 2) * Math.cos(q.t * 95) : 0; this.sx = q.dx * f; this.sy = q.dy * f;
      for (const l of [this.arcs, this.micro, this.morceaux, this.ondes, this.flashs, this.textes]) for (const o of l) if (o.on) o.age += dt;
      for (const o of this.arcs) if (o.on && o.age > o.c.balaye + o.c.fond) o.on = false;
      for (const o of this.micro) if (o.on && o.age > o.dur) o.on = false;
      for (const o of this.rubans) if (o.on) { o.age += dt; if (o.age > o.c.balaye + o.c.fond) o.on = false; }
      for (const o of this.flashs) if (o.on && o.age > o.dur) o.on = false;
      for (const o of this.ondes) if (o.on && o.age > o.dur) o.on = false;
      for (const o of this.textes) if (o.on && o.age > CHOREO.coupe.texte) o.on = false;
      for (const o of this.morceaux) if (o.on) { o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= 1 - 2.4 * dt; o.vy *= 1 - 2.4 * dt; o.rot += o.vr * dt; if (o.age > CHOREO.coupe.morceaux) o.on = false; }
      for (const o of this.eclats) if (o.on) { o.age += dt; o.x += o.vx * dt; o.y += o.vy * dt; const k = 1 - 4.5 * dt; o.vx *= k; o.vy *= k; if (o.age > o.dur) o.on = false; }
      for (const b of bs) { const a = this.acteurs[b.place % 4]; a.tg += dtReel; if (a.vol > 0) a.vol -= dtReel; for (const q of a.cic) if (q.age < 9) q.age += dt;
        if (a.vib > 0) { if (this.gel > 0) { const v = 3 * Math.sin(a.tg * 170); a.bx = a.hx * v; a.by = a.hy * v; } else { a.ha += dt; const v = a.vib * Math.exp(-a.ha * 15) * Math.sin(a.ha * 46); a.bx = a.hx * v; a.by = a.hy * v; if (a.ha > 0.35) a.vib = a.bx = a.by = 0; } } else a.bx = a.by = 0;
        if (b.pouvoir === "samourai" && b.pv > 0) this.majActeur(a, b, bs, dt); else { a.dx = a.dy = 0; a.ex = a.ey = 1; } }
    }
    majActeur(a, b, bs, dt) {
      const R = BVB.sim.REGLES.samourai, niv = BVB.sim.nv(b, "samourai"), tor = b.tornadeFin > b.t; a.age += dt; a.claque = Math.max(0, a.claque - dt * 3.2);
      // Anticipation : un ennemi va être à portée et la recharge se termine -> la bille se ramasse, la garde brille
      let vise = 0; const w = this.proche(b, bs), prete = (b.t - b.katana) * PAS > R.tous - CHOREO.arme;
      if (w && prete && !b.combo && !tor) { const lim = b.r + w.r + (b.superPret ? (niv === 3 ? R.comboPortee : R.superPortee) : R.portee) * BVB.sim.T(b), d = Math.hypot(w.x - b.x, w.y - b.y), app = ((w.vx - b.vx) * (w.x - b.x) + (w.vy - b.vy) * (w.y - b.y)) / (d || 1); if (d < lim + Math.max(0, -app) * CHOREO.arme + 4) vise = 1; if (vise) a.anA = Math.atan2(w.y - b.y, w.x - b.x); }
      a.arme += (vise - a.arme) * Math.min(1, dt * (vise ? 26 : 12)); if (vise && !a.armeVu && a.arme > 0.25) { a.armeVu = true; this.flash(b.x - b.r * 0.98, b.y + b.r * 0.76, 17, 0.09, true); } if (!vise) a.armeVu = false;
      const c = a.type === "super" ? CHOREO.super : a.type === "fin" ? CHOREO.combo.fin : niv === 3 ? CHOREO.n3 : niv === 2 ? CHOREO.n2 : CHOREO.n1, dur = c.balaye + c.fond;
      let av = 0, et = 0, an = a.an; const u = a.age;
      if ((a.type === "coup" || a.type === "super" || a.type === "fin") && u < dur) { const m = u < c.balaye ? sec(u / c.balaye) : 1 - lisse((u - c.balaye) / c.fond); av = c.fente * m; et = c.etire * m; }
      else if (a.type === "rafale" && b.combo) { const m = 1 - borne(u / 0.12); av = 11 * m; et = 0.12 * m; if (a.dernier && u > 0.1) { a.type = "leve"; a.age = 0; } }
      else if (a.type === "leve" && b.combo) { const m = lisse(u / 0.13); av = -11 * m + 0.8 * Math.sin(this.temps * 150) * m; et = -0.1 * m; }
      else if (a.type === "degaine" && b.combo) { const q = CHOREO.combo.anticipation, m = lisse(u / 0.06); av = -7 * m + q.vibre * Math.sin(u * 190) * m; et = -q.squash * m;
        if (!a.flashe && u > q.duree * 0.35) { a.flashe = true; const d = b.r * 1.62; this.flash(b.x + Math.cos(an) * d, b.y + Math.sin(an) * d, q.flash, 0.13, true); } }
      else if (a.arme > 0.02) { av = -(b.superPret ? CHOREO.super.recul : CHOREO["n" + niv].recul) * a.arme; et = -0.07 * a.arme; an = a.anA ?? a.an; }
      a.dx = Math.cos(an) * av; a.dy = Math.sin(an) * av; a.ea = an; a.ex = 1 + et; a.ey = 1 - et * 0.75;
      // Sabres sortis ou dans le dos
      const dehors = b.combo || tor || ((a.type === "coup" || a.type === "super" || a.type === "fin") && u < dur * 0.86); a.sorti += ((dehors ? 1 : 0) - a.sorti) * Math.min(1, dt * (dehors ? 60 : 16)); if (dehors) a.sorti = 1;
      // Tornade : vitesse variable (bourrasques), micro-traînées aspirées
      const T = CHOREO.tornade, but = tor ? Math.min(1, (b.tornadeFin - b.t) * PAS / T.sortie) : 0; a.tor += (but - a.tor) * Math.min(1, dt / T.entree * 3); if (a.tor < 0.01 && !tor) a.tor = 0;
      if (a.tor > 0) {
        a.phi += dt * (T.vitesse + T.variation * (0.5 + 0.5 * Math.sin(this.temps * T.rythme))); a.claque = Math.max(a.claque, 0.5);
        const D = this.portee(b, R.tornadePortee), pres = w && Math.hypot(w.x - b.x, w.y - b.y) < D * 2.3; if (Math.random() < (pres ? T.aspire : T.repos) * dt) { const q = Math.random() * TAU, d = D * alea(1.35, 1.75); this.eclat(b.x + Math.cos(q) * d, b.y + Math.sin(q) * d, q + Math.PI - 0.75, alea(260, 400), alea(16, 30), 0.24, Math.random() < 0.5 ? 3 : 1, b.place % 4, 2.2); }
      }
    }
    // Décalages d'affichage : la position exacte est gardée puis remise, la simulation n'est jamais touchée.
    poser(bs) {
      if (!this.actif) return;
      for (const b of bs) { const a = this.acteurs[b.place % 4]; a.x = b.x; a.y = b.y; if (a.tg < a.dg + 0.1) { const k = a.tg < a.dg ? 1 : 1 - lisse((a.tg - a.dg) / 0.1); b.x += (a.gx - b.x) * k; b.y += (a.gy - b.y) * k; } b.x += a.dx + a.bx; b.y += a.dy + a.by; }
    }
    rendre(bs) { if (this.actif) for (const b of bs) { const a = this.acteurs[b.place % 4]; b.x = a.x; b.y = a.y; } }
    ecraser(i) { const a = this.acteurs[i % 4]; if (!this.actif || (a.ex === 1 && a.ey === 1)) return null; const e = this.etir; e.a = a.ea || 0; e.x = a.ex; e.y = a.ey; return e; }
    fige(i) { const a = this.acteurs[i % 4]; return a.tg < a.dg + 0.1; }   // pendant l'arrêt du coup final, pas de traînée qui part avant la bille
    sorti(i) { return this.acteurs[i % 4].sorti; } claque(i) { return this.acteurs[i % 4].claque; }

    dessous(ctx, bs) {
      if (!this.actif || !this.montre[0]) return; ctx.save();
      for (const w of bs) {   // l'ennemi projeté : cinq traits de vitesse nets et parallèles
        const a = this.acteurs[w.place % 4], v = Math.hypot(w.kx, w.ky); if (a.vol <= 0 || a.tg < a.dg || v < 60 || w.pv <= 0) continue;
        const L = Math.min(230, v * 0.22), k = Math.min(1, a.vol / 0.25); ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(Math.atan2(w.ky, w.kx));
        for (let i = -2; i <= 2; i++) { const l = L * (1 - Math.abs(i) * 0.2), y = i * w.r * 0.36, e = i ? 4.5 : 7; ctx.globalAlpha = 0.85 * k; ctx.fillStyle = i % 2 ? BLANC : VIF[a.par || 0]; ctx.beginPath(); ctx.moveTo(-w.r * 0.6, y - e); ctx.lineTo(-w.r * 0.6 - l, y); ctx.lineTo(-w.r * 0.6, y + e); ctx.fill(); }
        ctx.restore();
      }
      ctx.restore();
    }
    dessus(ctx, bs) {
      if (!this.actif) return; ctx.save(); ctx.lineCap = "butt";
      // Onde de choc directionnelle : un front d'acier qui part devant, pas un cercle
      if (this.montre[1]) for (const o of this.ondes) if (o.on) { const u = o.age / o.dur, m = sec(u), al = 1 - lisse((u - 0.3) / 0.7); ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.an); const r = o.R + o.loin * m, d = 0.62 * (1 - 0.35 * u); croissant(ctx, r, -d, d, 17 * (1 - 0.6 * u), o.p, al * 0.85); ctx.restore(); }
      for (const w of bs) if (w.pv > 0 && this.montre[3]) for (const q of this.acteurs[w.place % 4].cic) this.dessinerCicatrice(ctx, w, q);
      for (const b of bs) {
        if (b.pouvoir !== "samourai" || !(b.pv > 0)) continue;
        ctx.save(); ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); ctx.arc(b.x, b.y, b.r + 0.5, 0, TAU); ctx.clip("evenodd"); if (this.montre[1]) for (const o of this.rubans) if (o.on && o.b === b && o.age > 0) this.dessinerRuban(ctx, o); ctx.translate(b.x, b.y);   // jamais par-dessus la photo ni les PV du Samouraï
        const a = this.acteurs[b.place % 4]; if (this.montre[1]) for (const o of this.arcs) if (o.on && o.b === b && o.age > 0) this.dessinerArc(ctx, o);
        if (a.tor > 0) this.dessinerTornade(ctx, a, b);
        if (this.montre[2]) this.dessinerLames(ctx, a, b);
        ctx.restore();
      }
      ctx.save(); ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); for (const b of bs) if (b.pouvoir === "samourai" && b.pv > 0) { ctx.moveTo(b.x + b.r, b.y); ctx.arc(b.x, b.y, b.r, 0, TAU); } ctx.clip("evenodd");   // ni coupure ni éclat sur la photo et les PV du Samouraï
      if (this.montre[3]) for (const o of this.micro) if (o.on && o.age > 0) {   // coupures : blanc au cœur, couleur au bord ; s'ouvrent en 2 images puis s'amincissent
        const u = o.age / o.dur, L = o.L * (0.45 + 0.55 * sec(u * 4)), w = o.w * (1 - lisse((u - 0.2) / 0.8)); ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.an);
        lentille(ctx, L, w * 1.5, o.or ? OR : FONCE[o.p], 0.55); lentille(ctx, L * 0.97, w, o.or ? OR : VIF[o.p], 0.95); lentille(ctx, L * 0.92, w * 0.5, BLANC, 1); ctx.restore();
      }
      if (this.montre[4]) { this.dessinerMorceaux(ctx); this.dessinerEclats(ctx); }
      ctx.restore();
      if (this.montre[5]) {
        for (const o of this.flashs) if (o.on) { const u = o.age / o.dur, r = o.r * (0.55 + 0.45 * sec(u * 3)) * (1 - 0.5 * u); etoile(ctx, o.x, o.y, r, o.a, o.or ? OR : ACIER, 0.9 * (1 - u * u)); etoile(ctx, o.x, o.y, r * 0.66, o.a, BLANC, 1 - u * u); }
        for (const o of this.textes) if (o.on) {   // « COUPÉ ! » : apparaît d'un coup, dépasse, puis s'élève
          const T = CHOREO.coupe.texte, u = o.age / T, e = (0.45 + 0.75 * ressort(o.age / 0.13)) * (1 - 0.15 * lisse((o.age - 0.13) / 0.12)); ctx.save(); ctx.translate(o.x, o.y - 30 * sec(u)); ctx.rotate(o.pen * (1 - u)); ctx.scale(e, e); ctx.font = "900 25px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          const al = 1 - lisse((u - 0.65) / 0.35); ctx.globalAlpha = 0.45 * al; ctx.fillStyle = "#1a0b14"; ctx.fillText("COUPÉ !", 0, 2.2); ctx.globalAlpha = al; ctx.fillStyle = o.age < 0.07 ? BLANC : OR; ctx.fillText("COUPÉ !", 0, 0); ctx.restore();
        }
      }
      if (this.guide) this.dessinerGuide(ctx);
      ctx.restore();
    }
    tete(c, u, sens, fin = 0.4) { return sens * c.ouvre * (-(1 - fin) + sec(u / c.balaye)); }   // angle de la lame par rapport à la cible
    dessinerArc(ctx, o) {
      const c = o.c, u = o.age, h = this.tete(c, u, o.sens), k = lisse((u - c.balaye - 0.01) / c.fond), d = -o.sens * c.ouvre * 0.6, q = d + (h - d) * k * 0.92;   // la queue rattrape la lame
      ctx.save(); ctx.rotate(o.an + o.tilt); ctx.scale(1, o.persp); croissant(ctx, o.R, q, h, o.ep * (1 - 0.55 * k), o.p, o.al * (1 - 0.35 * k)); ctx.restore();
    }
    dessinerRuban(ctx, o) {   // s'ouvre d'un bord à l'autre, tient pendant l'arrêt, puis la queue rattrape la pointe en s'amincissant
      const c = o.c, u = o.age, k = lisse((u - c.balaye - 0.012) / c.fond); ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.an); ctx.scale(1, o.courbe);
      ruban(ctx, c.L, o.ep * (1 - 0.72 * k), c.courbe, -1 + 1.75 * k * k, -1 + 2 * sec(u / c.balaye), o.p, 1 - 0.3 * k); ctx.restore();
    }
    dessinerCicatrice(ctx, w, q) {   // fracture courte, collée à la cible : blanche, puis couleur, puis plus rien
      const T = CHOREO.combo.coupe.cicatrice, u = q.age / T; if (u >= 1) return; const L = w.r * 0.86, e = 5.5 * (1 - lisse((u - 0.35) / 0.65)), p = (this.acteurs[w.place % 4].parCic || 0);
      ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(q.an); for (let i = 0; i < 2; i++) { const g = i ? 0.5 : 1.25; ctx.globalAlpha = 1 - lisse((u - 0.55) / 0.45); ctx.fillStyle = i ? (u < 0.45 ? BLANC : CLAIR[p]) : VIF[p]; ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(-L * 0.35, -e * g - 3); ctx.lineTo(-L * 0.2, -e * g + 3); ctx.lineTo(L * 0.4, -e * g); ctx.lineTo(L, 0); ctx.lineTo(L * 0.3, e * g + 3); ctx.lineTo(L * 0.15, e * g - 3); ctx.lineTo(-L * 0.45, e * g); ctx.fill(); } ctx.restore();
    }
    dessinerGuide(ctx) {   // réglage : axe, angle et épaisseur de chaque coupure
      for (const o of this.rubans) if (o.on && o.age > 0) { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.an); ctx.globalAlpha = 1; ctx.strokeStyle = "#7dffb0"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-o.c.L, 0); ctx.lineTo(o.c.L, 0); ctx.moveTo(0, -o.ep / 2); ctx.lineTo(0, o.ep / 2); ctx.moveTo(-6, -o.ep / 2); ctx.lineTo(6, -o.ep / 2); ctx.moveTo(-6, o.ep / 2); ctx.lineTo(6, o.ep / 2); ctx.stroke();
        ctx.rotate(-o.an); ctx.fillStyle = "#7dffb0"; ctx.font = "700 11px system-ui"; ctx.textAlign = "left"; ctx.fillText(`${Math.round(((o.an * 180 / Math.PI) % 180 + 180) % 180)}° · ${Math.round(o.ep)} px`, 12, o.courbe > 0 ? -62 : 70); ctx.restore(); }
    }
    lame(ctx, b, R, an, persp, axe, niv, al) { const k = R / 97; ctx.save(); ctx.rotate(axe); ctx.scale(1, persp); ctx.rotate(an); ctx.scale(k, k * (niv === 3 ? 1.2 : 1.3)); ctx.globalAlpha = al; BVB.samourai.lame(ctx, b.place % 4, niv); ctx.restore(); }
    dessinerLames(ctx, a, b) {
      const R = BVB.sim.REGLES.samourai, niv = BVB.sim.nv(b, "samourai"), u = a.age;
      if (a.tor > 0) return;
      if (a.type === "coup" || a.type === "super") {
        const c = a.type === "super" ? CHOREO.super : niv === 3 ? CHOREO.n3 : niv === 2 ? CHOREO.n2 : CHOREO.n1, dur = c.balaye + c.fond; if (u > dur) return;
        const D = this.portee(b, a.type === "super" ? R.superPortee : R.portee) + (niv === 3 ? c.allonge || 0 : 0), al = 1 - lisse((u - dur * 0.62) / (dur * 0.38)), deux = niv === 3 && a.type === "coup";
        for (let s = 0; s < (deux ? 2 : 1); s++) {
          const sens = deux ? (s ? -1 : 1) : a.sens, t = Math.max(0, u - (s ? c.decale : 0)), axe = a.an + (deux ? c.croise * sens : 0.16 * sens * (a.type === "super" ? 0 : 1));
          for (let g = 3; g >= 1; g--) if (t < c.balaye + 0.05) this.lame(ctx, b, D, this.tete(c, Math.max(0, t - g * 0.011), sens), c.persp, axe, niv, 0.34 / g);   // images rémanentes, nettes
          this.lame(ctx, b, D, this.tete(c, t, sens) + sens * 0.05, c.persp, axe, niv, al);
        }
        return;
      }
      if (!b.combo && a.type !== "fin") return;
      const D = this.portee(b, R.comboPortee) + 26, an = a.an; let x = 0, prec = 0, al = 1, r = D;   // enchaînement : les deux sabres, en miroir
      if (a.type === "degaine") {   // les deux lames croisées devant la bille
        const m = ressort(u / 0.09), d = b.r * 0.8; for (let s = -1; s <= 1; s += 2) { ctx.save(); ctx.translate(-Math.sin(an) * s * d, Math.cos(an) * s * d); this.lame(ctx, b, b.r + 62, -s * (0.5 * m - 1.3 * (1 - m)), 1, an, 3, borne(u / 0.04)); ctx.restore(); } return;
      }
      else if (a.type === "rafale") { const f = a.k % 2 === 1, m = sec(u / CHOREO.combo.coupe.balaye), d = f ? 1.15 : -0.6; x = d + ((f ? -0.6 : 1.15) - d) * m; prec = (f ? 0.2 : -0.2) * (1 - m) * 3; }
      else if (a.type === "leve") { const m = lisse(u / 0.12); x = -0.6 + 2.7 * m + (u > 0.12 ? 0.02 * Math.sin(this.temps * 80) : 0); }
      else {   // coup final : les deux lames s'abattent en croix
        const c = CHOREO.combo.fin, dur = c.balaye + c.fond; if (u > dur) return; r = D + 22; const m = sec(u / c.balaye); al = 1 - lisse((u - dur * 0.5) / (dur * 0.5)); x = 2.1 - 2.75 * m; prec = 0.22 * (1 - m) * 3;
      }
      for (let s = -1; s <= 1; s += 2) { if (prec) for (let g = 2; g >= 1; g--) this.lame(ctx, b, r, s * (x + prec * g), 0.94, an, 3, al * 0.26 / g); this.lame(ctx, b, r, s * x, 0.94, an, 3, al); }
      if (a.type === "leve" && u > 0.09 && this.montre[5]) { const v = borne((u - 0.09) / 0.1); for (let s = -1; s <= 1; s += 2) { const q = an + s * x, d = r * (0.6 + 0.36 * v); etoile(ctx, Math.cos(q) * d, Math.sin(q) * d, 24 * Math.sin(v * Math.PI), 0.4, BLANC, 1); } }   // un éclat remonte chaque lame
    }
    dessinerTornade(ctx, a, b) {   // vortex de coupes : quatre croissants décalés, chacun sur son plan incliné
      const D = this.portee(b, BVB.sim.V(b, "samourai", "tornadePortee")), f = a.tor, p = b.place % 4;
      if (this.montre[1]) for (let i = 0; i < 4; i++) {
        const r = D * [1, 0.86, 0.95, 0.78][i] * (0.75 + 0.25 * f), h = a.phi * [1, 1.13, 0.94, 1.22][i] + i * 1.571, o = [1.75, 1.35, 1.55, 1.15][i] + 0.35 * Math.sin(this.temps * 6 + i * 2); ctx.save(); ctx.rotate(i * 0.785 + this.temps * 0.9); ctx.scale(1, [0.98, 0.84, 0.92, 0.78][i]); const q = h - (i * 0.785 + this.temps * 0.9); croissant(ctx, r, q - o, q, [34, 22, 27, 16][i], p, f * [1, 0.72, 0.85, 0.6][i]); ctx.restore();
      }
      if (this.montre[2]) { for (let g = 3; g >= 1; g--) this.lame(ctx, b, D, a.phi - g * 0.16, 1, 0, 2, 0.3 * f / g); this.lame(ctx, b, D, a.phi + 0.06, 1, 0, 2, f); }
    }
    dessinerMorceaux(ctx) {
      for (const o of this.morceaux) if (o.on) {
        const u = o.age / CHOREO.coupe.morceaux, al = 1 - lisse((u - 0.55) / 0.45), v = Math.hypot(o.vx, o.vy) || 1, r = o.r;
        ctx.save(); ctx.translate(o.x, o.y); ctx.save(); ctx.rotate(Math.atan2(o.vy, o.vx)); ctx.translate(-r * 0.6 - v * 0.05, 0); lentille(ctx, v * 0.06 + 6, r * 0.28, ACIER, 0.55 * (1 - u)); ctx.restore();   // traînée courte
        ctx.rotate(o.a + o.rot); ctx.globalAlpha = al;   // le bord coupé est l'axe x ; le morceau est du côté i
        if (o.long) { const L = r * 1.9, s = Math.cos(o.ar) < 0 ? -1 : 1; ctx.fillStyle = ACIER2; ctx.beginPath(); ctx.moveTo(-r * 0.55, 0); ctx.lineTo(-r * 0.55, o.i * L * 0.75); ctx.quadraticCurveTo(0, o.i * L * (o.i * s > 0 ? 1.35 : 0.8), r * 0.55, o.i * L * 0.75); ctx.lineTo(r * 0.55, 0); ctx.fill(); ctx.fillStyle = ACIER; ctx.globalAlpha = al * 0.7; ctx.fillRect(-r * 0.4, o.i > 0 ? 0 : -L * 0.7, r * 0.22, L * 0.7); }
        else { ctx.fillStyle = ACIER2; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI, o.i < 0); ctx.fill(); ctx.fillStyle = ACIER; ctx.globalAlpha = al * 0.75; ctx.beginPath(); ctx.ellipse(-r * 0.3, o.i * r * 0.5, r * 0.32, r * 0.18, 0, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = al; ctx.fillStyle = u < 0.35 ? BLANC : OR; ctx.fillRect(-r, -1.5, r * 2, 3); ctx.restore();   // tranche encore brillante
      }
    }
    dessinerEclats(ctx) {
      for (const o of this.eclats) if (o.on) { const u = o.age / o.dur, v = Math.hypot(o.vx, o.vy) || 1, L = o.len * (1 - 0.6 * u), w = o.w * (1 - u * u), ux = o.vx / v, uy = o.vy / v; ctx.globalAlpha = 1 - u * u; ctx.fillStyle = o.teinte === 0 ? BLANC : o.teinte === 1 ? VIF[o.p] : o.teinte === 2 ? OR : ACIER; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x - ux * L * 0.3 - uy * w, o.y - uy * L * 0.3 + ux * w); ctx.lineTo(o.x - ux * L, o.y - uy * L); ctx.lineTo(o.x - ux * L * 0.3 + uy * w, o.y - uy * L * 0.3 - ux * w); ctx.fill(); }
    }
  }
  SamouraiVFX.CHOREO = CHOREO; BVB.SamouraiVFX = SamouraiVFX;
})();
