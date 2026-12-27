// Ball vs Ball : le feu du Dragon de feu (souffle sous pression, murs en flammes). Affichage seulement ; règles dans simulation.js (REGLES.feu, majSouffle, allumer).
// Les flammes sont deux petits films calculés d'avance (sprites/feu/, outils/bvb_feu_planches.py) : même rendu sur tous les appareils, sans carte graphique. Le jet est lu selon son âge, le mur en boucle.
// Autour, en Canvas 2D : lumière au sol, étincelles et braises (réserve fixe, rien n'est alloué pendant le rendu).
// BVB.feu.sol(ctx, cle, bs, feux, couleurs, temps)   sous les billes. cle : l'objet du combat ou de l'aperçu, il garde sa mémoire ; bs : les billes ; feux : les murs en feu
// BVB.feu.billes(ctx, cle, bs)                       reflet chaud sur les billes proches du jet, par-dessus elles, très léger
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, PAS = 1 / 240;
  const reglages = { vitesse: 1400, coupe: 0.3, vie: 0.8, mur: 50 };   // coupe : quand la gueule se ferme ; vie : durée du jet, dissipation comprise (les films ont ces mêmes durées)
  const lis = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); }, hasard = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

  // ------------------------------------------------------------------ Les films (outils/bvb_feu_planches.py) : jet = 40 images sur 0,8 s ; mur = 30 images en boucle
  const VERSION = 1, FILMS = {}, charger = (nom) => { const c = new Image(), f = (FILMS[nom] = { c, ok: false }); c.onload = () => { f.ok = true; }; c.src = `sprites/feu/${nom}.webp?v=${VERSION}`; };
  const demander = () => { if (!FILMS.mur) for (const nom of ["mur", "jet0", "jet1"]) charger(nom); };   // dès qu'un dragon est là, ou tranquillement après le chargement de la page
  const JET = { l: 432, h: 344, col: 8, n: 40, lw: 360, lh: 286.7, L: 290 }, MUR = { l: 460, h: 114, col: 4, n: 30, lw: 384, lh: 95 };

  // ------------------------------------------------------------------ Images peintes une seule fois
  let TEX = null;
  function textures() {
    if (TEX) return TEX;
    const rond = (l, h, arrets) => { const c = document.createElement("canvas"); c.width = l; c.height = h; const g = c.getContext("2d"); g.scale(l / 128, h / 128); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [p, k] of arrets) r.addColorStop(p, k); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c; };
    return (TEX = {
      sol: rond(128, 128, [[0, "rgba(255,176,72,.80)"], [.3, "rgba(255,122,34,.40)"], [.65, "rgba(220,66,16,.12)"], [1, "rgba(170,36,8,0)"]]),
      rouge: rond(128, 128, [[0, "rgba(255,92,28,.75)"], [.4, "rgba(214,44,12,.34)"], [1, "rgba(120,14,4,0)"]]),
      coeur: rond(96, 96, [[0, "rgba(255,253,240,1)"], [.2, "rgba(255,238,170,.96)"], [.45, "rgba(255,166,52,.5)"], [1, "rgba(255,84,16,0)"]]) });
  }

  // ------------------------------------------------------------------ Étincelles et braises : une réserve fixe par écran
  const N = 320, MEMOIRES = new WeakMap(), COUL = ["#fff6d8", "#ffd069", "#ff9a34"];
  function memoire(cle) {
    let M = MEMOIRES.get(cle); if (M) return M; const t = () => new Float32Array(N);
    M = { x: t(), y: t(), vx: t(), vy: t(), vie: t(), max: t(), g: t(), k: new Uint8Array(N), suite: 0, avant: -1, jets: [], reste: 0 }; MEMOIRES.set(cle, M); return M;
  }
  function graine(M, k, x, y, vx, vy, vie, g) { const i = M.suite; M.suite = (i + 1) % N; M.x[i] = x; M.y[i] = y; M.vx[i] = vx; M.vy[i] = vy; M.vie[i] = M.max[i] = vie; M.g[i] = g; M.k[i] = k; }   // k 0 : étincelle (trait), 1 : braise qui flotte
  function particules(ctx, M, dt) {
    const A = BVB.sim.TAILLE; ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; let c = -1;
    for (let i = 0; i < N; i++) {
      if (M.vie[i] <= 0) continue; M.vie[i] -= dt; if (M.vie[i] <= 0) continue;
      const u = 1 - M.vie[i] / M.max[i], b = M.k[i] === 1, f = Math.exp(-(b ? 1.8 : 3.4) * dt); M.vx[i] *= f; M.vy[i] *= f;
      if (b) { M.vx[i] += Math.sin(i * 3.1 + M.vie[i] * 9) * 90 * dt; M.vy[i] += Math.cos(i * 1.7 + M.vie[i] * 7) * 90 * dt; }
      let x = (M.x[i] += M.vx[i] * dt), y = (M.y[i] += M.vy[i] * dt); if (x < 1 || x > A - 1) { M.vx[i] *= -.4; x = M.x[i] = x < 1 ? 1 : A - 1; } if (y < 1 || y > A - 1) { M.vy[i] *= -.4; y = M.y[i] = y < 1 ? 1 : A - 1; }
      const q = u < .3 ? 0 : u < .65 ? 1 : 2; if (q !== c) { c = q; ctx.strokeStyle = ctx.fillStyle = COUL[q]; }
      if (b) { ctx.globalAlpha = (1 - u) * (.65 + .35 * Math.sin(i + M.vie[i] * 26)); ctx.beginPath(); ctx.arc(x, y, M.g[i] * (1 - .5 * u), 0, T); ctx.fill(); }
      else { ctx.globalAlpha = Math.min(1, (1 - u) * 1.6); ctx.lineWidth = M.g[i] * (1 - .6 * u); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - M.vx[i] * .032, y - M.vy[i] * .032); ctx.stroke(); }
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ Le souffle
  const dansArene = (ctx) => { ctx.beginPath(); ctx.rect(0, 0, BVB.sim.TAILLE, BVB.sim.TAILLE); ctx.clip(); };
  function jetDe(M, place) { return (M.jets[place] ||= { debut: -1, age: -1, x: 0, y: 0, a: 0, r: 48, L: 250, film: 0, sens: 1, pente: .3 }); }
  function telegraphe(ctx, b, s, temps) {   // avant : des braises aspirées vers la gueule, une boule qui chauffe, et le sol qui rougeoie là où ça va brûler
    const X = textures(), f = Math.max(0, Math.min(1, 1 - (s.debut - b.t) / Math.max(1, s.debut - s.n))), k = b.r / 48, L = portee(b, s), base = ctx.globalAlpha, tr = 1 + .07 * Math.sin(temps * 47) + .05 * Math.sin(temps * 83);
    ctx.save(); dansArene(ctx); ctx.translate(b.x, b.y); ctx.rotate(s.a); ctx.globalCompositeOperation = "lighter";
    const e = f * f, l = L * (.6 + .6 * f), h = L * (.5 + .4 * f); ctx.globalAlpha = base * (.18 + .82 * e) * tr; ctx.drawImage(X.rouge, b.r - l * .2, -h / 2, l * 1.2, h); ctx.globalAlpha = base * .8 * e * tr; ctx.drawImage(X.sol, b.r - l * .1, -h * .3, l * .8, h * .6);
    ctx.lineCap = "round"; const m = b.r + 9 * k;
    for (let i = 0; i < 26; i++) {   // aspirées de plus en plus vite
      const v = temps * (1.5 + f) * (.8 + .5 * hasard(i)) + hasard(i + 50), p = v - Math.floor(v), t = Math.floor(v), an = (hasard(i * 7 + t * 13) - .5) * 2.7, d0 = (46 + 80 * hasard(i + t * 5)) * k, d = d0 * (1 - p) ** 1.6, x = m + Math.cos(an) * d, y = Math.sin(an) * d, q = d0 * .16 * p + 2; if (d < 5 * k) continue;
      ctx.globalAlpha = base * lis(0, .25, p) * (.5 + .5 * f); ctx.strokeStyle = COUL[i % 3]; ctx.lineWidth = (1.3 + 1.7 * hasard(i + 9)) * k; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); ctx.stroke();
    }
    const r = (9 + 25 * e + 10 * lis(.86, 1, f)) * k * tr; ctx.globalAlpha = base * lis(0, .15, f); ctx.drawImage(X.sol, m - r * 2.3, -r * 2.3, r * 4.6, r * 4.6); ctx.drawImage(X.coeur, m - r, -r, 2 * r, 2 * r); ctx.restore();
  }
  const portee = (b, s) => s.vue ?? BVB.sim.V(b, "feu", "portee") * BVB.sim.T(b);
  function jet(ctx, M, q, temps, dt) {
    const X = textures(), base = ctx.globalAlpha, V = reglages.vitesse, front = Math.min(q.L + 26, 8 + V * q.age), queue = q.age > reglages.coupe ? 1 + (q.age - reglages.coupe) * V * .72 : 0, diss = lis(.38, reglages.vie, q.age), k = q.r / 48, dx = Math.cos(q.a), dy = Math.sin(q.a);
    const milieu = Math.min(q.L, (front + Math.min(queue, q.L)) / 2), force = (1 - diss) * lis(0, .05, q.age), tr = 1 + .10 * Math.sin(temps * 61) + .07 * Math.sin(temps * 97 + 1);
    ctx.save(); dansArene(ctx); ctx.globalCompositeOperation = "lighter";   // la lumière jetée au sol, qui tremble
    ctx.globalAlpha = base * .62 * force * tr; let R = (90 + q.L * .62) * k ** .5; ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.drawImage(X.sol, q.r + milieu - R * 1.25, -R * .92, R * 2.5, R * 1.84);
    if (q.age < .16) { R = 62 * k * (1 - q.age / .16) + 20; ctx.globalAlpha = base * (1 - q.age / .16); ctx.drawImage(X.coeur, q.r + 8 * k - R, -R, 2 * R, 2 * R); }   // l'allumage
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = base; ctx.imageSmoothingQuality = "high";
    const F = FILMS["jet" + q.film]; if (F.ok) {
      const n = Math.max(0, Math.min(JET.n - 1, Math.floor(q.age / reglages.vie * JET.n))), sx = n % JET.col * JET.l, sy = Math.floor(n / JET.col) * JET.h, z = q.L / JET.L, w = JET.lw * z, h = JET.lh * z * Math.max(1, k); ctx.scale(1, q.sens);
      ctx.drawImage(F.c, sx + 1, sy + 1, JET.l - 2, JET.h - 2, q.r - 14 * z, -h / 2, w, h); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * .3; ctx.drawImage(F.c, sx + 1, sy + 1, JET.l - 2, JET.h - 2, q.r - 14 * z, -h / 2, w, h);
    }
    ctx.restore();
    if (q.age < reglages.coupe + .1) {   // étincelles qui sautent hors du cône, et braises qui restent en l'air
      M.reste += dt * 330; while (M.reste >= 1) { M.reste--; const h = Math.random(), e = (Math.random() - .5) * 2 * q.pente * (h < .35 ? 2.1 : 1.15), a = q.a + e, d = q.r + 8 + Math.random() * Math.min(front, q.L) * .75, v = 420 + Math.random() * 620, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d; if (h < .8) graine(M, 0, x, y, Math.cos(a) * v, Math.sin(a) * v, .16 + Math.random() * .32, 1 + Math.random() * 1.5); else graine(M, 1, x, y, dx * (60 + v * .3) + (Math.random() - .5) * 120, dy * (60 + v * .3) + (Math.random() - .5) * 120, .7 + Math.random() * .9, 1.1 + Math.random() * 1.3); }
    }
  }

  // ------------------------------------------------------------------ Les murs en feu
  const ANGLES = [Math.PI / 2, -Math.PI / 2, Math.PI, 0];   // le mur devient le bas du dessin
  function murs(ctx, M, liste, couls, temps, dt) {
    const X = textures(), base = ctx.globalAlpha, H = reglages.mur, F = FILMS.mur;
    const vigueur = (f) => { const age = (f.duree - f.reste) * PAS; return lis(0, .75, age + .12) * lis(0, .55, f.reste * PAS); };   // elles montent peu à peu, et s'éteignent pareil
    for (const f of liste) {
      const v = vigueur(f), L = f.longueur, tr = 1 + .13 * Math.sin(temps * 17 + f.x) + .08 * Math.sin(temps * 41 + f.y); if (!(v > 0)) continue; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(ANGLES[f.cote]); ctx.imageSmoothingQuality = "high";
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * .62 * v * tr; ctx.drawImage(X.sol, -L * 1.3, -H * 1.75, L * 2.6, H * 2.3);   // lumière au sol, et reflet sur le métal du bord
      ctx.globalAlpha = base * .8 * v * tr; ctx.drawImage(X.coeur, -L * 1.02, -4, L * 2.04, 15);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = base * v; ctx.fillStyle = couls[f.place].fond; ctx.fillRect(-L * .96, 5, L * 1.92, 2.6);   // un filet à la couleur du dragon, dans le métal : on sait à qui est le feu
      ctx.beginPath(); ctx.rect(-L * 1.2, -H * 2, L * 2.4, H * 2); ctx.clip(); ctx.rotate(-ANGLES[f.cote]); ctx.translate(-f.x, -f.y); dansArene(ctx); ctx.translate(f.x, f.y); ctx.rotate(ANGLES[f.cote]);
      if (F.ok) {   // la moitié gauche du film, puis la moitié droite ; elles se fondent au milieu, quelle que soit la longueur
        const n = Math.floor(temps * 30 + f.x * .37 + f.y * .61) % MUR.n, sx = n % MUR.col * MUR.l + 1, sy = Math.floor(n / MUR.col) * MUR.h + 3, sh = MUR.h - 3, u = (MUR.l - 2) / MUR.lw, W = L + 12, h = MUR.lh * (.25 + .75 * v), Z = Math.min(14, L * .3), d = MUR.lw - 2 * W;   // Z : demi-largeur du fondu ; d : ce qu'on saute dans le film
        for (let c = 0; c < 2; c++) {
          const fort = base * Math.min(1, v * 1.6) * (c ? .3 : 1); ctx.globalCompositeOperation = c ? "lighter" : "source-over"; ctx.globalAlpha = fort;
          ctx.drawImage(F.c, sx, sy, (W + (c ? 0 : Z)) * u, sh, -W, -h, W + (c ? 0 : Z), h);
          if (!c) for (let q = 0; q < 14; q++) { const x = -Z + q * Z / 7; ctx.globalAlpha = fort * (q + .5) / 14; ctx.drawImage(F.c, sx + (W + x + d) * u, sy, Z / 7 * u, sh, x, -h, Z / 7, h); }
          ctx.globalAlpha = fort; const x = c ? 0 : Z; ctx.drawImage(F.c, sx + (W + x + d) * u, sy, (W - x) * u, sh, x, -h, W - x, h);
        }
      }
      ctx.restore();
      if (Math.random() < dt * (3 + L * .09) * v) { const d = (Math.random() - .5) * 1.9 * L, nx = f.cote === 0 ? 1 : f.cote === 1 ? -1 : 0, ny = f.cote === 2 ? 1 : f.cote === 3 ? -1 : 0, w = 50 + Math.random() * 130; graine(M, 1, (f.cote < 2 ? f.x : f.x + d) + nx * 14, (f.cote < 2 ? f.y + d : f.y) + ny * 14, nx * w + (Math.random() - .5) * 70, ny * w + (Math.random() - .5) * 70, .8 + Math.random() * 1.1, 1 + Math.random() * 1.2); }
    }
  }

  // ------------------------------------------------------------------ Appels du jeu
  function sol(ctx, cle, bs, feux, couls, temps) {
    let utile = feux?.length > 0; for (const b of bs) if (b.pouvoir === "feu") { utile = true; break; } const vieux = MEMOIRES.get(cle); if (!utile && !vieux) return;
    const M = memoire(cle); let dt = temps - M.avant; if (M.avant < 0 || dt < 0 || dt > .1) dt = .016; M.avant = temps; textures(); demander(); 
    if (feux?.length) { murs(ctx, M, feux, couls, temps, dt); }
    for (const b of bs) {
      if (b.pouvoir !== "feu" && !M.jets[b.place]) continue; const s = b.pouvoir === "feu" && b.pv > 0 ? b.souffle : null, q = jetDe(M, b.place);
      if (s && b.t < s.debut) telegraphe(ctx, b, s, temps);
      else if (s) { const age = (b.t - s.debut) * PAS; if (q.debut !== s.debut) { q.debut = s.debut; q.film = Math.random() < .5 ? 0 : 1; q.sens = Math.random() < .5 ? 1 : -1; q.age = age; q.x = b.x; q.y = b.y; q.a = s.a; q.r = b.r; q.L = portee(b, s); q.pente = Math.tan(BVB.sim.REGLES.feu.ouvre); } else q.age = Math.max(q.age, Math.min(age, reglages.vie)); }
      if (q.age >= 0 && q.age < reglages.vie) { jet(ctx, M, q, temps, dt); q.age += s && b.t >= s.debut ? 0 : dt; if (q.age >= reglages.vie) q.age = -1; }
    }
    particules(ctx, M, dt);
  }
  function billes(ctx, cle, bs) {   // reflet chaud sur le côté des billes tourné vers le jet : la photo et les PV restent nets
    const M = MEMOIRES.get(cle); if (!M) return; const X = textures();
    for (const q of M.jets) if (q && q.age >= 0 && q.age < reglages.vie) for (const b of bs) {
      if (!(b.pv > 0)) continue; const e = Math.max(0, Math.min(q.L, (b.x - q.x) * Math.cos(q.a) + (b.y - q.y) * Math.sin(q.a) - q.r)) + q.r, lx = q.x + Math.cos(q.a) * e, ly = q.y + Math.sin(q.a) * e, dx = lx - b.x, dy = ly - b.y, d = Math.hypot(dx, dy) || 1, f = (1 - lis(40, 190, d)) * (1 - lis(.3, reglages.vie, q.age)); if (f < .02) continue;
      ctx.save(); ctx.beginPath(); ctx.arc(b.x, b.y, b.r - .5, 0, T); ctx.clip(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .55 * f; const r = b.r * 1.05, m = Math.min(1, d / 30) * b.r * .95; ctx.drawImage(X.sol, b.x + dx / d * m - r, b.y + dy / d * m - r, 2 * r, 2 * r); ctx.restore();
    }
  }
  BVB.feu = { sol, billes, reglages };
  addEventListener("load", () => setTimeout(() => { textures(); demander(); }, 2500));
})();
