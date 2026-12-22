// Ball vs Ball : l'Ange dessiné avec ses sprites (ailes, auréole, yeux, anneaux du niveau 3), et ses animations.
// Tout est de l'affichage : la simulation, la zone de collision, la physique et les règles ne changent pas.
// Les pièces sont découpées par outils/bvb_ange_sprites.py (sprites/ange/*.png et pieces.json) : la bille,
// la photo et les PV n'y sont pas, le jeu les dessine déjà.
(() => {
  const BVB = (window.BVB = window.BVB || {});
  const DOSSIER = "sprites/ange/", VERSION = 2, TAU = Math.PI * 2;
  const RENTRE = 0.86;          // les racines des ailes passent un peu sous la bille : rien ne se décolle quand elles battent
  const ANNEAU_DEMI = 1.44;     // demi-hauteur des anneaux, en rayons de bille (la zone de collision avec anneaux fait 1,5 rayon)
  let chargement = 0;           // 0 rien, 1 en cours, 2 prêt, 3 échec (le jeu garde alors l'ancien dessin)
  const jeux = {};              // n1 (2 ailes), n23 (4 ailes, yeux, anneaux) : géométrie en rayons de bille

  // ---------------------------------------------------------------------------------------- chargement
  function preparer(meta) {
    for (const [nom, j] of Object.entries(meta.jeux)) {
      const { cx, cy, demiL, demiH } = j.boule, k = 1 / Math.sqrt(demiL * demiH);
      const P = {};
      for (const [id, p] of Object.entries(j.pieces)) {
        const ax = p.ancre ? p.ancre[0] : p.x + p.l / 2, ay = p.ancre ? p.ancre[1] : p.y + p.h / 2;
        // Le dessin d'origine a une bille ovale : les points d'attache sont ramenés sur la bille ronde du jeu.
        P[id.slice(nom.length + 1)] = { img: null, fichier: p.fichier, dx: p.x - ax, dy: p.y - ay, l: p.l, h: p.h,
          px: ((ax - cx) / demiL) * RENTRE, py: ((ay - cy) / demiH) * RENTRE, ax, ay };
      }
      const J = { k, P, yeux: [] };
      if (P.aureole) {   // même écart au-dessus de la bille que dans le dessin (au moins 0,12 rayon)
        const p = P.aureole, ecart = (cy - demiH) - (p.ay + p.h / 2);
        J.aureoleY = -(1 + Math.max(0.12, ecart * k) + (p.h / 2) * k); J.aureoleX = (p.ax - cx) * k;
      }
      for (const [ex, ey] of j.yeux || []) {   // œil du haut d'abord, puis gauche, droite, bas
        if (ey < cy - demiH * 0.8) J.yeux.push({ x: (ex - cx) * k, y: -(1 + (cy - demiH - ey) * k) });
        else if (ey > cy + demiH * 0.8) J.yeux.push({ x: (ex - cx) * k, y: 1 + (ey - cy - demiH) * k });
        else J.yeux.push({ x: Math.sign(ex - cx) * (1 + (Math.abs(ex - cx) - demiL) * k), y: ((ey - cy) / demiH) * 0.6 });
      }
      for (const nomA of ["anneau_gauche", "anneau_droit"]) {   // anneaux : centrés sur la bille, extrémités pour les éclats
        const p = P[nomA]; if (!p) continue;
        p.kA = (ANNEAU_DEMI * 2) / p.h;
        const g = nomA === "anneau_gauche", x0 = p.dx + p.l * (g ? 0.08 : 0.92), x1 = p.dx + p.l * (g ? 0.92 : 0.08);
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
        im.onload = () => { p.img = im; if (--reste === 0) chargement = 2; };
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
  function aile(ctx, J, p, ang, pli, flash, bob) {
    if (!p) return;
    ctx.save(); ctx.translate(p.px, p.py + bob); ctx.rotate(ang); ctx.scale(J.k * pli, J.k);
    image(ctx, p, flash); ctx.restore();
  }
  function arriere(ctx, b, st, niv, temps, ecr) {   // derrière la bille : les ailes
    const J = niv >= 2 ? jeux.n23 : jeux.n1; if (!J) return;
    const s1 = Math.sin(st.flap), s2 = Math.sin(st.flap - 0.75), bob = Math.sin(temps * 2.4 + st.bob) * 0.03, fl = st.flash * 0.55;
    const haut = s1 * st.amp + st.sursaut * 0.16, bas = s2 * st.amp * 0.8 + st.sursaut * 0.1;
    const pliH = 1 - 0.07 * (0.5 + 0.5 * s1), pliB = 1 - 0.06 * (0.5 + 0.5 * s2);
    ctx.save(); repere(ctx, b, st, ecr);
    if (niv >= 2) {   // la paire du bas d'abord : elle passe derrière celle du haut
      aile(ctx, J, J.P.aile_bas_g, -bas, pliB, fl, bob * 0.6); aile(ctx, J, J.P.aile_bas_d, bas, pliB, fl, bob * 0.6);
      aile(ctx, J, J.P.aile_haut_g, haut, pliH, fl, bob); aile(ctx, J, J.P.aile_haut_d, -haut, pliH, fl, bob);
    } else { aile(ctx, J, J.P.aile_g, haut, pliH, fl, bob); aile(ctx, J, J.P.aile_d, -haut, pliH, fl, bob); }
    ctx.restore();
  }
  const easeRetour = (x) => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  function anneau(ctx, p, an, vie, temps, k) {
    if (!p) return;
    let ech = 1, alpha = 0.74 + 0.26 * vie;
    if (an.vu) { if (an.app < 1) { ech = 0.6 + 0.4 * easeRetour(an.app); alpha *= Math.min(1, an.app * 2); } }
    else if (an.dis < 1) { ech = 1 + 0.35 * an.dis; alpha = 1 - an.dis; }   // anneau brisé : il s'ouvre et s'efface
    else return;
    ctx.save(); ctx.rotate(Math.sin(temps * 1.3 + k * 2.1) * 0.035); ctx.scale(p.kA * ech, p.kA * ech); ctx.globalAlpha *= alpha;
    image(ctx, p, Math.max(an.flash, an.vu ? 0 : 1 - an.dis) * 0.9);
    ctx.restore();
  }
  function avant(ctx, b, st, niv, temps, ecr, cible) {   // devant la bille : anneaux, auréole, yeux
    const J = niv >= 2 ? jeux.n23 : jeux.n1; if (!J) return;
    ctx.save(); repere(ctx, b, st, ecr);
    if (niv === 3) for (const k of ORDRE_ANNEAUX) {   // l'anneau gauche passe devant au croisement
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
    const o = J.P.oeil, nb = niv === 3 ? J.yeux.length : niv === 2 ? 1 : 0;
    if (o && nb) {
      let lx = 0, ly = 0;
      if (cible) { const dx = cible.x - b.x, dy = cible.y - b.y, d = Math.hypot(dx, dy) || 1; lx = (dx / d) * 0.03; ly = (dy / d) * 0.03; }
      const clin = st.clin > 0 ? 1 - 0.88 * Math.sin(st.clin * Math.PI) : 1;
      for (let i = 0; i < nb; i++) {
        const e = J.yeux[i];
        ctx.save(); ctx.translate(e.x + lx, e.y + ly + Math.sin(temps * 2.2 + st.bob + i * 1.3) * 0.025);
        ctx.scale(J.k, J.k * clin); image(ctx, o, st.flash * 0.5); ctx.restore();
      }
    }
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

  // Position exacte de l'œil i tel qu'il est dessiné (flottement et regard compris), écrite dans out : les rayons s'y accrochent.
  function oeil(b, st, i, temps, cible, out) {
    const J = jeux.n23, e = J && J.yeux[i]; if (!e) { out[0] = b.x; out[1] = b.y - b.r * 1.27; return out; }
    let x = e.x, y = e.y + Math.sin(temps * 2.2 + st.bob + i * 1.3) * 0.025;
    if (cible) { const dx = cible.x - b.x, dy = cible.y - b.y, d = Math.hypot(dx, dy) || 1; x += (dx / d) * 0.03; y += (dy / d) * 0.03; }
    const c = Math.cos(st.tilt), s = Math.sin(st.tilt);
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

  BVB.ange = { pret, etat, maj, arriere, avant, oeilHaut, oeil, ...reactions };
})();
