// Ball vs Ball : le feu du Dragon de feu, façon dessin animé (souffle et murs en flammes). Affichage seulement ; règles dans simulation.js (REGLES.feu, majSouffle, allumer).
// Tout est peint en Canvas 2D avec de grandes formes nettes, en couches emboîtées : rouge, orange, or, cœur blanc. Ni image, ni carte graphique ; les dégradés sont fabriqués une seule fois, les étincelles viennent d'une réserve fixe.
// BVB.feu.sol(ctx, cle, bs, feux, couleurs, temps)   sous les billes. cle : l'objet du combat ou de l'aperçu, il garde sa mémoire ; bs : les billes ; feux : les murs en feu
// BVB.feu.billes(ctx, cle, bs)                       reflet chaud sur les billes proches du jet, par-dessus elles, très léger
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, PAS = 1 / 240;
  const reglages = { vitesse: 1400, mur: 54, pas: 27 };   // mur : hauteur des flammes ; pas : écart entre deux flammes d'un mur
  // Une couche : largeur, longueur, couleurs (près de la gueule ou du mur, puis à la pointe)
  const COUCHES = [[1, 1, "#ff7420", "#ee2c17"], [.78, .84, "#ffa51f", "#ff6a14"], [.55, .66, "#ffdf45", "#ffae22"], [.31, .46, "#fffdec", "#ffef86"]];
  const lis = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); }, hasard = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const rebond = (x) => { if (x <= 0) return 0; if (x >= 1) return 1; const y = x - 1; return 1 + 2.7 * y * y * y + 1.7 * y * y; };   // dépasse un peu, puis se pose

  // ------------------------------------------------------------------ Lumières et dégradés, faits une seule fois
  let TEX = null; const RADIAUX = {}; let DROITS = null;
  function textures() {
    if (TEX) return TEX;
    const rond = (arrets) => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [p, k] of arrets) r.addColorStop(p, k); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c; };
    return (TEX = { sol: rond([[0, "rgba(255,176,72,.80)"], [.3, "rgba(255,122,34,.42)"], [.65, "rgba(220,66,16,.13)"], [1, "rgba(170,36,8,0)"]]), zone: rond([[0, "rgba(255,120,40,.72)"], [.35, "rgba(255,92,28,.44)"], [.7, "rgba(230,60,18,.16)"], [1, "rgba(190,40,10,0)"]]), coeur: rond([[0, "rgba(255,250,225,1)"], [.25, "rgba(255,226,120,.8)"], [.55, "rgba(255,140,36,.32)"], [1, "rgba(255,84,16,0)"]]) });
  }
  const radial = (ctx, r, L) => (RADIAUX[r + ":" + Math.round(L)] ||= (() => { const l = COUCHES.map(([, , a, b]) => { const g = ctx.createRadialGradient(0, 0, r, 0, 0, r + L); g.addColorStop(0, a); g.addColorStop(.35, a); g.addColorStop(1, b); return g; }); return l; })());
  const droits = (ctx) => (DROITS ||= COUCHES.map(([, h, a, b]) => { const g = ctx.createLinearGradient(0, 0, 0, -reglages.mur * h * 1.1); g.addColorStop(0, a); g.addColorStop(.3, a); g.addColorStop(1, b); return g; }));

  // ------------------------------------------------------------------ Étincelles : de petits losanges étirés, dans une réserve fixe
  const N = 110, MEMOIRES = new WeakMap(), COUL = ["#fff0a0", "#ffc23a", "#ff7a1c"];
  function memoire(cle) {
    let M = MEMOIRES.get(cle); if (M) return M; const t = () => new Float32Array(N);
    M = { x: t(), y: t(), vx: t(), vy: t(), vie: t(), max: t(), g: t(), k: new Uint8Array(N), suite: 0, avant: -1, jets: [], reste: 0 }; MEMOIRES.set(cle, M); return M;
  }
  function graine(M, k, x, y, vx, vy, vie, g) { const i = M.suite; M.suite = (i + 1) % N; M.x[i] = x; M.y[i] = y; M.vx[i] = vx; M.vy[i] = vy; M.vie[i] = M.max[i] = vie; M.g[i] = g; M.k[i] = k; }   // k 0 : étincelle rapide, 1 : braise qui saute d'un mur, 2 : goutte de feu
  function particules(ctx, M, dt) {
    const A = BVB.sim.TAILLE; ctx.save();
    for (let i = 0; i < N; i++) { if (M.vie[i] <= 0) continue; M.vie[i] -= dt; const f = Math.exp(-(M.k[i] === 1 ? 2.2 : 3.6) * dt); M.vx[i] *= f; M.vy[i] *= f; M.x[i] += M.vx[i] * dt; M.y[i] += M.vy[i] * dt; if (M.x[i] < 2 || M.x[i] > A - 2 || M.y[i] < 2 || M.y[i] > A - 2) M.vie[i] = 0; }
    for (let c = 2; c >= 0; c--) {   // une seule forme par couleur : très peu d'appels de dessin
      ctx.fillStyle = COUL[c]; ctx.beginPath();
      for (let i = 0; i < N; i++) {
        if (M.vie[i] <= 0) continue; const u = 1 - M.vie[i] / M.max[i], q = u < .35 ? 0 : u < .7 ? 1 : 2; if (M.k[i] === 2 ? c === 0 : q !== c) continue;
        const v = Math.hypot(M.vx[i], M.vy[i]) || 1, dx = M.vx[i] / v, dy = M.vy[i] / v, g = M.g[i] * (M.k[i] === 2 ? (1 - u) ** .7 * (c === 1 ? .55 : 1) : 1 - u * u), l = g * (M.k[i] === 2 ? 2.3 : 1.5) + v * .018, x = M.x[i], y = M.y[i];
        if (M.k[i] === 2) { ctx.moveTo(x + dx * l, y + dy * l); ctx.quadraticCurveTo(x + dx * g * .4 - dy * g * 1.25, y + dy * g * .4 + dx * g * 1.25, x - dx * g * .75, y - dy * g * .75); ctx.quadraticCurveTo(x + dx * g * .4 + dy * g * 1.25, y + dy * g * .4 - dx * g * 1.25, x + dx * l, y + dy * l); }   // goutte, la pointe en avant
        else { ctx.moveTo(x + dx * g * 1.5, y + dy * g * 1.5); ctx.lineTo(x - dy * g, y + dx * g); ctx.lineTo(x - dx * l, y - dy * l); ctx.lineTo(x + dy * g, y - dx * g); ctx.closePath(); }
      }
      ctx.fill();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ Le souffle
  const dansArene = (ctx) => { ctx.beginPath(); ctx.rect(0, 0, BVB.sim.TAILLE, BVB.sim.TAILLE); ctx.clip(); };
  const portee = (b, s) => s.vue ?? BVB.sim.V(b, "feu", "portee") * BVB.sim.T(b), ouvre = (b) => BVB.sim.V(b, "feu", "ouvre");
  const vague = (x) => { const p = x - Math.floor(x); return p < .7 ? (p / .7) ** 2 : lis(0, 1, (1 - p) / .3); };   // une crête couchée vers l'avant
  const doigt = (x) => { const p = 1 - Math.abs((x - Math.floor(x)) * 2 - 1); return p * p * (.55 + .45 * p); };   // une langue : base ronde, pointe effilée
  // Le contour d'une couche du jet, dans le repère du dragon (centre de la bille, axe vers la droite). d0, d1 : début et fin de la flamme, comptés depuis le bord de la bille
  function contour(ctx, r, d0, d1, O, large, long, temps, k) {
    const D = d1 * long, n = 30, F = Math.round(2 + O * 7), bord = (d, s) => { const u = d / Math.max(1, D), nez = lis(0, .38, d / 120 + .02); let a = O * large * (.42 + .58 * nez) * (1 + .30 * (.15 + u) * vague(u * 1.9 - temps * 4.4 + (s > 0 ? 0 : .5))); if (d0 > 0) a *= lis(0, .42, (d - d0) / Math.max(1, D - d0)) ** .8; return a * s; };
    if (D <= d0 + 4) return; ctx.beginPath();
    for (let i = 0; i <= n; i++) { const d = d0 + (D * .76 - d0) * i / n, a = bord(d, -1), p = r + d - (d0 > 0 ? 0 : 5); ctx.lineTo(Math.cos(a) * p, Math.sin(a) * p); }
    const a0 = bord(D * .76, -1), a1 = bord(D * .76, 1);
    for (let i = 0; i <= F * 18; i++) { const e = i / (F * 18), q = e * F + .14 * Math.sin(temps * 9), j = Math.floor(q), h = .62 + .38 * Math.sin(temps * (15 + 3 * hasard(j + 5)) + j * 2.3), c = 1 - Math.abs(e * 2 - 1) ** 2.6, p = r + D * (.76 + .06 * c + .34 * doigt(q) * (.5 + .5 * h) * (.5 + .5 * c)), a = a0 + (a1 - a0) * e; ctx.lineTo(Math.cos(a) * p, Math.sin(a) * p); }
    for (let i = n; i >= 0; i--) { const d = d0 + (D * .76 - d0) * i / n, a = bord(d, 1), p = r + d - (d0 > 0 ? 0 : 5); ctx.lineTo(Math.cos(a) * p, Math.sin(a) * p); }
    ctx.closePath();
  }
  const FIN = .42;   // une fois la gueule fermée (q.coupe), la flamme file et se rétracte pendant ce temps
  function telegraphe(ctx, b, s, temps) {   // avant : une boule de feu qui gonfle devant la gueule en aspirant des gouttes, et le sol qui s'éclaire là où ça va brûler
    const X = textures(), f = Math.max(0, Math.min(1, 1 - (s.debut - b.t) / Math.max(1, s.debut - s.n))), k = b.r / 48, L = portee(b, s), O = ouvre(b), base = ctx.globalAlpha, tr = 1 + .06 * Math.sin(temps * 40);
    ctx.save(); dansArene(ctx); ctx.translate(b.x, b.y); ctx.rotate(s.a);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * lis(0, .8, f) * tr; const l = L * (.45 + .75 * lis(0, .85, f)), e = 2.5 * l * Math.tan(O); ctx.drawImage(X.zone, b.r - l * .12, -e / 2, l * 1.12, e);
    const m = b.r + (7 + 5 * f) * k, R = (7 + 15 * f * f + 7 * rebond((f - .8) / .2)) * k * tr; ctx.globalAlpha = base * lis(0, .2, f); ctx.drawImage(X.sol, m - R * 3.4, -R * 3.4, R * 6.8, R * 6.8); ctx.globalCompositeOperation = "source-over";
    for (let c = 0; c < 3; c++) {   // gouttes aspirées, la pointe derrière elles
      ctx.fillStyle = COUL[2 - c]; ctx.beginPath();
      for (let i = c; i < 12; i += 3) { const v = temps * (1.5 + .5 * hasard(i)) + hasard(i + 50), q = v - Math.floor(v), t = Math.floor(v), an = (hasard(i * 7 + t * 13) - .5) * 2.8, d = (52 + 46 * hasard(i + t * 5)) * k * (1 - q) ** 1.5 + R * .5, g = (2.4 + 2.6 * hasard(i + 9)) * k * lis(0, .3, q), x = m + Math.cos(an) * d, y = Math.sin(an) * d, ux = Math.cos(an), uy = Math.sin(an), l = g * (2 + 3 * q); ctx.moveTo(x + ux * l, y + uy * l); ctx.lineTo(x - uy * g, y + ux * g); ctx.lineTo(x - ux * g * 1.2, y - uy * g * 1.2); ctx.lineTo(x + uy * g, y - ux * g); ctx.closePath(); }
      ctx.fill();
    }
    for (let c = 0; c < 4; c++) { const [z, , , bout] = COUCHES[c]; ctx.fillStyle = c === 3 ? "#fffbe4" : c === 2 ? "#ffd63c" : bout; ctx.beginPath(); for (let i = 0; i < 72; i++) { const a = i / 72 * T, h = R * (z + .02) * (1 + (c < 3 ? .42 : .1) * doigt(i / 12 + temps * (c % 2 ? -1.1 : 1.3) + c * .3)); ctx.lineTo(m + Math.cos(a) * h, Math.sin(a) * h); } ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function jet(ctx, M, q, temps, dt) {
    const X = textures(), base = ctx.globalAlpha, V = reglages.vitesse, d1 = Math.min(q.L, 14 + V * q.age), t = q.age - q.coupe, d0 = t > 0 ? Math.min(q.L * .9, t * V * .60) : 0, diss = lis(.1, FIN, t), k = q.r / 48, O = q.O, force = 1 - lis(.1, FIN, t), tr = 1 + .09 * Math.sin(temps * 52) + .05 * Math.sin(temps * 83);
    ctx.save(); dansArene(ctx); ctx.imageSmoothingQuality = "low"; ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.globalCompositeOperation = "lighter";
    const m = q.r + (d0 + d1) / 2, R = 78 + q.L * .5; ctx.globalAlpha = base * .9 * force * tr; ctx.drawImage(X.sol, m - R * 1.25, -R * .95, R * 2.5, R * 1.9);   // le halo au sol
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = base; const G = radial(ctx, q.r, q.L);
    for (let c = 0; c < 4; c++) { const [w, l] = COUCHES[c], z = 1 - diss * (1 + .35 * c); if (z <= .04) continue; contour(ctx, q.r, d0, d1, O, w * (.25 + .75 * z) * 1.02, l + (1 - l) * d0 / q.L, temps, c); ctx.fillStyle = G[c]; ctx.fill(); if (c === 1) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * .16; ctx.fill(); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = base; } }
    if (q.age < .14) { const u = q.age / .14, z = (30 + 34 * u) * k; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * (1 - u); ctx.drawImage(X.coeur, q.r + 8 * k - z, -z, 2 * z, 2 * z); }   // l'éclair du départ
    ctx.restore();
    if (t < .16) {
      M.reste += dt * (55 + O * 100); while (M.reste >= 1) { M.reste--; const h = Math.random(), goutte = h < .42, a = q.a + (Math.random() - .5) * 2 * O * (goutte ? 1 : 1.35), d = q.r + (goutte ? d1 * (.7 + .3 * Math.random()) : 10 + Math.random() * d1 * .8), v = 300 + Math.random() * 380; graine(M, goutte ? 2 : 0, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, Math.cos(a) * v, Math.sin(a) * v, goutte ? .28 + Math.random() * .22 : .24 + Math.random() * .3, (goutte ? 5.5 + Math.random() * 5.5 : 2 + Math.random() * 2) * k); }
    }
  }

  // ------------------------------------------------------------------ Les murs en feu
  const ANGLES = [Math.PI / 2, -Math.PI / 2, Math.PI, 0];   // le mur devient le bas du dessin
  function murs(ctx, M, liste, couls, temps, dt) {
    const X = textures(), base = ctx.globalAlpha, H = reglages.mur, E = reglages.pas, G = droits(ctx);
    for (const f of liste) {
      const L = f.longueur, fin = lis(0, .4, f.reste * PAS), tr = 1 + .10 * Math.sin(temps * 14 + f.x) + .05 * Math.sin(temps * 31 + f.y); if (!(fin > 0)) continue; const nb = Math.floor((L + 10) / E);
      ctx.save(); ctx.imageSmoothingQuality = "low"; ctx.translate(f.x, f.y); ctx.rotate(ANGLES[f.cote]);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * .62 * fin * tr; ctx.drawImage(X.sol, -L * 1.25, -H * 1.9, L * 2.5, H * 2.5); ctx.globalAlpha = base * .7 * fin * tr; ctx.drawImage(X.coeur, -L * 1.02, -5, L * 2.04, 17);   // lumière au sol, et reflet sur le métal
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = base * fin; ctx.fillStyle = couls[f.place].fond; ctx.fillRect(-L * .96, 5, L * 1.92, 2.6);   // à qui est le feu
      ctx.rotate(-ANGLES[f.cote]); ctx.translate(-f.x, -f.y); dansArene(ctx); ctx.translate(f.x, f.y); ctx.rotate(ANGLES[f.cote]); ctx.globalAlpha = base;
      for (let c = 0; c < 4; c++) {   // chaque couche est une seule forme : toutes les flammes du mur, côte à côte
        const [w, l] = COUCHES[c]; ctx.fillStyle = G[c]; ctx.beginPath();
        for (let i = -nb; i <= nb; i++) {
          const x = i * E, g = rebond((L + 6 - Math.abs(x)) / 20) * fin; if (g <= .02) continue;   // elles s'allument une par une, du milieu vers les bouts
          const n = i + 40, grand = i & 1 ? .66 : 1, s = Math.sin(temps * 7.5 + i * 1.9), h = H * l * grand * (.88 + .2 * hasard(n + f.n % 53)) * (1 + .15 * s) * g, e = E * .74 * w * (.94 + .14 * hasard(n * 3)) * (1 - .08 * s) * Math.min(1, g * 1.2), p = E * (.34 * Math.sin(temps * 4.6 + i * 1.3) + .22) * l;   // p : la pointe se balance
          ctx.moveTo(x - e * .86, 1); ctx.bezierCurveTo(x - e * 1.32, -h * .30, x - e * .78, -h * .62, x + p, -h); ctx.bezierCurveTo(x + e * .30 + p * .5, -h * .74, x + e * 1.42, -h * .40, x + e * .86, 1); ctx.closePath();
        }
        if (c > 1) { const y = c === 3 ? 6 : 11, z = Math.max(0, Math.min(L, nb * E + E * .7)) * (c === 3 ? .97 : 1); ctx.moveTo(-z, 1); ctx.quadraticCurveTo(-z + 2, -y * fin, -z + 14, -y * fin); ctx.lineTo(z - 14, -y * fin); ctx.quadraticCurveTo(z - 2, -y * fin, z, 1); ctx.closePath(); }   // le foyer, collé au mur
        ctx.fill();
      }
      ctx.restore();
      if (Math.random() < dt * (1.5 + L * .035) * fin) { const d = (Math.random() - .5) * 1.8 * L, nx = f.cote === 0 ? 1 : f.cote === 1 ? -1 : 0, ny = f.cote === 2 ? 1 : f.cote === 3 ? -1 : 0, w = 110 + Math.random() * 120; graine(M, 1, (f.cote < 2 ? f.x : f.x + d) + nx * 24, (f.cote < 2 ? f.y + d : f.y) + ny * 24, nx * w + ny * (Math.random() - .5) * 90, ny * w + nx * (Math.random() - .5) * 90, .5 + Math.random() * .5, 2 + Math.random() * 1.8); }
    }
  }

  // ------------------------------------------------------------------ Appels du jeu
  function sol(ctx, cle, bs, feux, couls, temps) {
    let utile = feux?.length > 0; for (const b of bs) if (b.pouvoir === "feu") { utile = true; break; } const vieux = MEMOIRES.get(cle); if (!utile && !vieux) return;
    const M = memoire(cle); let dt = temps - M.avant; if (M.avant < 0 || dt < 0 || dt > .1) dt = .016; M.avant = temps;
    if (feux?.length) murs(ctx, M, feux, couls, temps, dt);
    for (const b of bs) {
      if (b.pouvoir !== "feu" && !M.jets[b.place]) continue; const s = b.pouvoir === "feu" && b.pv > 0 ? b.souffle : null, q = (M.jets[b.place] ||= { debut: -1, age: -1, x: 0, y: 0, a: 0, r: 48, L: 250, O: .3, coupe: .3 });
      if (s && b.t < s.debut) telegraphe(ctx, b, s, temps);
      else if (s) { const age = (b.t - s.debut) * PAS; q.coupe = (s.fin - s.debut) * PAS - .15; if (q.debut !== s.debut || q.age >= 0) q.age = age; q.debut = s.debut; if (age < q.coupe) { q.x = b.x; q.y = b.y; q.a = s.a; q.r = b.r; q.L = portee(b, s); q.O = ouvre(b); } }   // la flamme suit la gueule tant qu'elle est ouverte
      else if (q.age >= 0) q.coupe = Math.min(q.coupe, q.age);   // souffle coupé net (gelé, mort…)
      if (q.age >= 0 && q.age < q.coupe + FIN) { jet(ctx, M, q, temps, dt); if (!(s && b.t >= s.debut)) q.age += dt; if (q.age >= q.coupe + FIN) q.age = -1; }
    }
    particules(ctx, M, dt);
  }
  function billes(ctx, cle, bs) {   // reflet chaud sur le côté des billes tourné vers le jet : la photo et les PV restent nets
    const M = MEMOIRES.get(cle); if (!M) return; const X = textures();
    for (const q of M.jets) if (q && q.age >= 0) for (const b of bs) {
      if (!(b.pv > 0)) continue; const e = Math.max(0, Math.min(q.L, (b.x - q.x) * Math.cos(q.a) + (b.y - q.y) * Math.sin(q.a) - q.r)) + q.r, lx = q.x + Math.cos(q.a) * e, ly = q.y + Math.sin(q.a) * e, dx = lx - b.x, dy = ly - b.y, d = Math.hypot(dx, dy) || 1, f = (1 - lis(40, 190, d)) * (1 - lis(0, FIN, q.age - q.coupe)); if (f < .02) continue;
      ctx.save(); ctx.beginPath(); ctx.arc(b.x, b.y, b.r - .5, 0, T); ctx.clip(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .55 * f; const r = b.r * 1.05, m = Math.min(1, d / 30) * b.r * .95; ctx.drawImage(X.sol, b.x + dx / d * m - r, b.y + dy / d * m - r, 2 * r, 2 * r); ctx.restore();
    }
  }
  BVB.feu = { sol, billes, reglages };
  addEventListener("load", () => setTimeout(textures, 1500));
})();
