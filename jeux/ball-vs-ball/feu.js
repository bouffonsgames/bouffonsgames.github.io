// Ball vs Ball : le feu du Dragon de feu (souffle sous pression, murs en flammes). Affichage seulement ; règles dans simulation.js (REGLES.feu, majSouffle, allumer).
// Les flammes sont calculées par la carte graphique (un seul canvas WebGL caché, partagé) : bruit étiré dans le sens du jet, température qui va du blanc au rouge puis à la fumée.
// Autour, en Canvas 2D : lumière au sol, étincelles et braises (réserve fixe, rien n'est alloué pendant le rendu). Sans WebGL correct, ou si l'appareil peine : langues de feu peintes d'avance, en mode additif.
// BVB.feu.sol(ctx, cle, bs, feux, couleurs, temps)   sous les billes. cle : l'objet du combat ou de l'aperçu, il garde sa mémoire ; bs : les billes ; feux : les murs en feu
// BVB.feu.billes(ctx, cle, bs)                       reflet chaud sur les billes proches du jet, par-dessus elles, très léger
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, PAS = 1 / 240;
  const reglages = { mode: null, vitesse: 1400, coupe: 0.3, vie: 0.8, mur: 50, echelle: 1.35 };   // mode : null (automatique), "carte" ou "image" ; coupe : quand la gueule se ferme ; vie : durée du jet, dissipation comprise
  const lis = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); }, hasard = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

  // ------------------------------------------------------------------ Carte graphique
  const SOMMETS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const SHADER = `
precision highp float;
uniform vec2 uCoin, uRes, uTaille;   // coin et taille du rendu en pixels ; taille en unités du jeu
uniform float uMode, uTemps, uGraine;
uniform vec4 uA, uB;                 // jet : longueur, front, queue, dissipation / rayon de bille, pente du cône, force — mur : demi-longueur, hauteur, force
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bruit(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float nuage(vec2 p){ float s = bruit(p)*.5; p = mat2(1.6,.35,-.35,1.6)*p + 3.1; s += bruit(p)*.27; p = mat2(1.7,-.3,.3,1.7)*p + 7.7; s += bruit(p)*.15; return s + bruit(p*2.1 + 1.3)*.08; }
vec3 chaleur(float t){               // température : rouge sombre, rouge orangé, orange, jaune, blanc
  vec3 c = mix(vec3(.30,.025,.01), vec3(.86,.13,.02), smoothstep(0., .24, t));
  c = mix(c, vec3(1.,.40,.035), smoothstep(.2, .46, t)); c = mix(c, vec3(1.,.74,.17), smoothstep(.44, .72, t)); return mix(c, vec3(1.,.97,.80), smoothstep(.7, 1., t));
}
void main(){
  vec2 p = (gl_FragCoord.xy - uCoin) / uRes * uTaille; float f, t, fumee = 0.;
  if (uMode < .5) {                                     // le jet : x le long de l'axe depuis la gueule, y en travers
    float x = p.x - 14., y = p.y - uTaille.y*.5, L = uA.x, u = clamp(x / L, 0., 1.2);
    float w = mix(6.5, (uB.x + x)*uB.y*1.04, smoothstep(-.02, .42, u));
    float n1 = nuage(vec2(x*.015 - uTemps*11., y*.030) + uGraine);
    float n4 = nuage(vec2(x*.034 - uTemps*19., y*.02) + uGraine*1.7);
    y += ((n1 - .5)*1.5 + (n4 - .5)*.8 + .13*sin(x*.055 - uTemps*46. + uGraine)) * w * min(u*1.5, 1.);   // la flamme fouette de plus en plus loin de la gueule
    float n2 = nuage(vec2(x*.021 - uTemps*18., y*.062 + n1*2.2) + uGraine*.6);
    float n3 = nuage(vec2(x*.040 - uTemps*32., y*.17 + n2*1.6) + 9.);          // fibres fines, étirées dans le sens du jet
    float d = 1. - abs(y)/w;
    f = d*1.45 + (n2 - .5)*2.3*(.18 + u) + (n3 - .5)*(.35 + .9*u) - u*.12 - uA.w*1.7*(.45 + n2);
    f = min(f, (uA.y - x + (n1 - .5)*70. + (1. - abs(y)/w)*26.) / 34.);        // tête du jet, arrondie et déchirée
    if (uA.z > 0.) f = min(f, (x - uA.z + (n2 - .5)*110.) / 40.);              // la gueule s'est fermée : la fin du jet file à son tour
    f *= smoothstep(-6., 4., x);
    t = clamp(f, 0., 1.05) * (1.05 - .56*u) * (.62 + .62*n3) + .30*exp(-x*.020)*step(.02, f) - uA.w*.30;
    fumee = smoothstep(-.55, .12, f) * smoothstep(.42, .95, u + uA.w*.5) * (.35 + .5*n2) * .62 * smoothstep(uA.y + 30., uA.y - 20., x) * (1. - uA.w*uA.w);
    f *= uB.z;
  } else {                                              // le mur : x le long du bord, y la hauteur vers l'intérieur
    float x = p.x - uTaille.x*.5, y = p.y, L = uA.x;
    float bout = smoothstep(0., 30., L - abs(x) + (bruit(vec2(x*.05, uTemps*2.) + uGraine) - .5)*26.);
    float h = uA.y * uA.z * bout * (.30 + 1.05*nuage(vec2(x*.032 + uGraine, uTemps*1.5))) + .01, v = y / h;
    float x2 = x + (nuage(vec2(x*.024, y*.034 - uTemps*2.6) + uGraine) - .5) * y * 1.7 + sin(y*.12 - uTemps*13. + x*.05)*y*.09;   // léchage : la pointe se tord plus que la base
    float n = nuage(vec2(x2*.095, y*.026 - uTemps*3.6) + uGraine), g = nuage(vec2(x2*.21, y*.05 - uTemps*5.6) + 4.);
    f = 1.02 - v*.92 + ((n - .5)*2.5 + (g - .5)*1.0) * smoothstep(.0, .55, v + .06); f *= step(.02, bout*uA.z);
    t = clamp(f, 0., 1.) * (.80 - .22*v) * (.70 + .6*g) + .62*exp(-y/5.5);
    fumee = smoothstep(-.7, .1, f) * smoothstep(.7, 1.7, v) * .10 * bout;
    f += exp(-y/2.6)*bout*uA.z;
  }
  float dens = smoothstep(.02, .30, f); vec3 c = chaleur(clamp(t, 0., 1.));
  float a = dens * mix(.62, 1., smoothstep(.05, .45, t)); fumee *= 1. - dens;
  vec2 q = min(p, uTaille - p); float cadre = smoothstep(0., 9., q.x) * (uMode < .5 ? smoothstep(0., 9., q.y) : smoothstep(0., 30., uTaille.y - p.y));
  gl_FragColor = vec4(c*a + vec3(.075,.055,.06)*fumee, a + fumee) * cadre;   // alpha prémultiplié
}`;
  const NOMS = ["uCoin", "uRes", "uTaille", "uMode", "uTemps", "uGraine", "uA", "uB"], U = {}; let COTE = 1024, toile = null, gl = null, etatGl = 0, lent = 0, dernier = 0, allege = 1;
  function preparer() {
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, SHADER]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn("feu.js", gl.getShaderInfoLog(s)); gl.attachShader(pr, s); }
    gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr); for (const n of NOMS) U[n] = gl.getUniformLocation(pr, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return true;
  }
  function carte() {
    if (reglages.mode === "image") return false;
    if (!etatGl) {
      etatGl = -1;
      try {
        toile = document.createElement("canvas"); toile.width = toile.height = COTE;
        gl = toile.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, failIfMajorPerformanceCaveat: reglages.mode !== "carte" });
        if (gl && preparer()) etatGl = 1;
        toile.addEventListener("webglcontextlost", (e) => { e.preventDefault(); etatGl = -1; }); toile.addEventListener("webglcontextrestored", () => { if (preparer()) etatGl = 1; });
      } catch { etatGl = -1; }
    }
    return etatGl === 1;
  }
  function surveiller() {   // moins de 25 images par seconde pendant qu'il y a du feu : on calcule moins fin, puis on passe aux images peintes
    const t = performance.now(), d = t - dernier; if (d < 4) return; dernier = t; if (d > 250 || reglages.mode) return;
    lent += (d - lent) * 0.03; if (lent < 40) return; lent = 16; if (allege > 0.6) allege = 0.6; else etatGl = -1;
  }
  const echelle = () => Math.min(reglages.echelle, BVB.marbre?.ecran || 1) * allege;
  // Un rendu dans un coin de la toile ; il est posé ensuite par « coller »
  function rendre(px, py, pw, ph, lw, lh, mode, temps, graine, a0, a1, a2, a3, b0, b1, b2) {
    gl.viewport(px, py, pw, ph); gl.uniform2f(U.uCoin, px, py); gl.uniform2f(U.uRes, pw, ph); gl.uniform2f(U.uTaille, lw, lh); gl.uniform1f(U.uMode, mode); gl.uniform1f(U.uTemps, temps % 97); gl.uniform1f(U.uGraine, graine); gl.uniform4f(U.uA, a0, a1, a2, a3); gl.uniform4f(U.uB, b0, b1, b2, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const vider = () => { gl.viewport(0, 0, COTE, COTE); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
  function coller(ctx, px, py, pw, ph, x, y, w, h, lueur) {
    ctx.drawImage(toile, px, COTE - py - ph, pw, ph, x, y, w, h);
    const base = ctx.globalAlpha; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * lueur; ctx.drawImage(toile, px, COTE - py - ph, pw, ph, x, y, w, h); ctx.globalAlpha = base; ctx.globalCompositeOperation = "source-over";
  }

  // ------------------------------------------------------------------ Images peintes une seule fois
  let TEX = null;
  function textures() {
    if (TEX) return TEX;
    const rond = (l, h, arrets) => { const c = document.createElement("canvas"); c.width = l; c.height = h; const g = c.getContext("2d"); g.scale(l / 128, h / 128); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [p, k] of arrets) r.addColorStop(p, k); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c; };
    const langue = (dedans, dehors, a) => { const c = document.createElement("canvas"); c.width = 128; c.height = 48; const g = c.getContext("2d"), im = g.createImageData(128, 48); for (let j = 0; j < 48; j++) for (let i = 0; i < 128; i++) { const x = i / 127, y = (j - 23.5) / 23.5, w = Math.sin(Math.min(1, x * 1.5) * Math.PI / 2) ** .8 * (1 - x) ** .55 * 1.05 + .001, d = 1 - Math.abs(y + .22 * Math.sin(x * 7)) / w, k = (j * 128 + i) * 4, m = lis(.1, .8, d); for (let q = 0; q < 3; q++) im.data[k + q] = dehors[q] + (dedans[q] - dehors[q]) * m; im.data[k + 3] = 255 * a * lis(0, .45, d); } g.putImageData(im, 0, 0); return c; };   // pointe à droite
    return (TEX = {
      sol: rond(128, 128, [[0, "rgba(255,176,72,.80)"], [.3, "rgba(255,122,34,.40)"], [.65, "rgba(220,66,16,.12)"], [1, "rgba(170,36,8,0)"]]),
      rouge: rond(128, 128, [[0, "rgba(255,92,28,.75)"], [.4, "rgba(214,44,12,.34)"], [1, "rgba(120,14,4,0)"]]),
      coeur: rond(96, 96, [[0, "rgba(255,253,240,1)"], [.2, "rgba(255,238,170,.96)"], [.45, "rgba(255,166,52,.5)"], [1, "rgba(255,84,16,0)"]]),
      langues: [langue([255, 252, 226], [255, 206, 92], 1), langue([255, 224, 116], [255, 142, 26], .95), langue([255, 158, 40], [238, 74, 14], .85), langue([226, 74, 20], [140, 24, 10], .6)],
      fumee: rond(96, 96, [[0, "rgba(34,26,30,.42)"], [.5, "rgba(26,20,26,.22)"], [1, "rgba(20,16,24,0)"]]) });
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
  function jetDe(M, place) { return (M.jets[place] ||= { debut: -1, age: -1, x: 0, y: 0, a: 0, r: 48, L: 250, graine: 0, pente: .3 }); }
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
    if (carte()) {
      const lw = q.L + 70, lh = 2 * ((q.r + q.L) * q.pente * 1.04) + 70, z = echelle(), pw = Math.min(COTE, Math.ceil(lw * z)), ph = Math.min(COTE, Math.ceil(lh * z));
      vider(); rendre(0, 0, pw, ph, lw, lh, 0, temps, q.graine, q.L, front, queue, diss, q.r, q.pente, 1); coller(ctx, 0, 0, pw, ph, q.r - 14, -lh / 2, lw, lh, .30);
    } else jetPeint(ctx, X, q, front, queue, diss, temps, base);
    ctx.restore();
    if (q.age < reglages.coupe + .1) {   // étincelles qui sautent hors du cône, et braises qui restent en l'air
      M.reste += dt * 330; while (M.reste >= 1) { M.reste--; const h = Math.random(), e = (Math.random() - .5) * 2 * q.pente * (h < .35 ? 2.1 : 1.15), a = q.a + e, d = q.r + 8 + Math.random() * Math.min(front, q.L) * .75, v = 420 + Math.random() * 620, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d; if (h < .8) graine(M, 0, x, y, Math.cos(a) * v, Math.sin(a) * v, .16 + Math.random() * .32, 1 + Math.random() * 1.5); else graine(M, 1, x, y, dx * (60 + v * .3) + (Math.random() - .5) * 120, dy * (60 + v * .3) + (Math.random() - .5) * 120, .7 + Math.random() * .9, 1.1 + Math.random() * 1.3); }
    }
  }
  function jetPeint(ctx, X, q, front, queue, diss, temps, base) {   // secours sans carte graphique : langues étirées dans le sens du jet, en additif
    const NB = 90; for (let i = 0; i < NB; i++) {
      const v = temps * (3.2 + 1.4 * hasard(i)) + hasard(i + 200), u = v - Math.floor(v), t = Math.floor(v) % 991, x = u * q.L; if (x > front || x < queue) continue;
      const h = hasard(i * 3 + t * 17), e = (h - .5) * 1.7, w = (6 + (q.r + x) * q.pente * lis(0, .4, u)), y = e * w + Math.sin(x * .05 - temps * 40 + i) * w * .22 * u, l = (30 + 62 * u) * (.7 + .6 * hasard(i + t)), g = (9 + 25 * u) * (.7 + .6 * h), c = Math.min(3, Math.floor(u * 3.3 + Math.abs(e) * .9)), al = base * (1 - diss) * lis(0, .06, u) * (1 - lis(.72, 1, u));
      ctx.save(); ctx.translate(q.r + x, y); ctx.rotate(e * q.pente + .35 * Math.sin(temps * 23 + i * 2.4) * u); if (c === 3) { ctx.globalAlpha = al * .8; ctx.drawImage(X.fumee, -l * .5, -g, l * 1.2, g * 2); } ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = al * .8; ctx.drawImage(X.langues[c], -l * .4, -g / 2, l, g); ctx.restore();
    }
  }

  // ------------------------------------------------------------------ Les murs en feu
  const ANGLES = [Math.PI / 2, -Math.PI / 2, Math.PI, 0];   // le mur devient le bas du dessin
  function murs(ctx, M, liste, couls, temps, dt) {
    const S = BVB.sim, X = textures(), base = ctx.globalAlpha, g = carte(), z = echelle() * .9, H = reglages.mur, lh = H * 1.9; let px = 0, py = 0;
    const vigueur = (f) => { const age = (f.duree - f.reste) * PAS; return lis(0, .75, age + .12) * lis(0, .55, f.reste * PAS); };   // elles montent peu à peu, et s'éteignent pareil
    if (g) { vider(); for (const f of liste) { const v = vigueur(f), lw = 2 * f.longueur + 24, pw = Math.min(COTE, Math.ceil(lw * z)), ph = Math.ceil(lh * z); if (px + pw > COTE) { px = 0; py += ph; } if (py + ph > COTE) { f.gx = -1; continue; } rendre(px, py, pw, ph, lw, lh, 1, temps, (f.x * .13 + f.y * .29) % 61, f.longueur, H, v, 0, 0, 0, 0); f.gx = px; f.gy = py; f.gw = pw; px += pw; } }
    for (const f of liste) {
      const v = vigueur(f), L = f.longueur, tr = 1 + .13 * Math.sin(temps * 17 + f.x) + .08 * Math.sin(temps * 41 + f.y); if (!(v > 0)) continue; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(ANGLES[f.cote]); ctx.imageSmoothingQuality = "high";
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * .62 * v * tr; ctx.drawImage(X.sol, -L * 1.3, -H * 1.75, L * 2.6, H * 2.3);   // lumière au sol, et reflet sur le métal du bord
      ctx.globalAlpha = base * .8 * v * tr; ctx.drawImage(X.coeur, -L * 1.02, -4, L * 2.04, 15);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = base * v; ctx.fillStyle = couls[f.place].fond; ctx.fillRect(-L * .96, 5, L * 1.92, 2.6);   // un filet à la couleur du dragon, dans le métal : on sait à qui est le feu
      ctx.beginPath(); ctx.rect(-L * 1.2, -H * 2, L * 2.4, H * 2); ctx.clip(); ctx.rotate(-ANGLES[f.cote]); ctx.translate(-f.x, -f.y); dansArene(ctx); ctx.translate(f.x, f.y); ctx.rotate(ANGLES[f.cote]);
      ctx.globalAlpha = base; if (g && f.gx >= 0) coller(ctx, f.gx, f.gy, f.gw, Math.ceil(lh * z), -L - 12, -lh, 2 * L + 24, lh, .38);
      else { ctx.globalCompositeOperation = "lighter"; const nb = Math.max(4, Math.round(L / 3.2)); for (let c = 2; c >= 0; c--) for (let i = 0; i <= nb; i++) { const u = (i + c * .33) / nb * 2 - 1; if (u > 1) continue; const h = hasard(i * 5 + c * 31), l = H * [.5, .85, 1.2][c] * (.55 + .5 * h) * (1 - .6 * u ** 6) * v * (1 + .26 * Math.sin(temps * (13 + 7 * h) + i * 2.1)), e = 15 + 7 * h; ctx.save(); ctx.translate(u * L, 3); ctx.rotate(-Math.PI / 2 + .26 * Math.sin(temps * (8 + 4 * h) + i * 1.3)); ctx.globalAlpha = base * .7 * v; ctx.drawImage(X.langues[c], -4, -e / 2, l, e); ctx.restore(); } }
      ctx.restore();
      if (Math.random() < dt * (3 + L * .09) * v) { const d = (Math.random() - .5) * 1.9 * L, nx = f.cote === 0 ? 1 : f.cote === 1 ? -1 : 0, ny = f.cote === 2 ? 1 : f.cote === 3 ? -1 : 0, w = 50 + Math.random() * 130; graine(M, 1, (f.cote < 2 ? f.x : f.x + d) + nx * 14, (f.cote < 2 ? f.y + d : f.y) + ny * 14, nx * w + (Math.random() - .5) * 70, ny * w + (Math.random() - .5) * 70, .8 + Math.random() * 1.1, 1 + Math.random() * 1.2); }
    }
  }

  // ------------------------------------------------------------------ Appels du jeu
  function sol(ctx, cle, bs, feux, couls, temps) {
    let utile = feux?.length > 0; for (const b of bs) if (b.pouvoir === "feu") { utile = true; break; } const vieux = MEMOIRES.get(cle); if (!utile && !vieux) return;
    const M = memoire(cle); let dt = temps - M.avant; if (M.avant < 0 || dt < 0 || dt > .1) dt = .016; M.avant = temps; textures(); let actif = false;
    if (feux?.length) { murs(ctx, M, feux, couls, temps, dt); actif = true; }
    for (const b of bs) {
      if (b.pouvoir !== "feu" && !M.jets[b.place]) continue; const s = b.pouvoir === "feu" && b.pv > 0 ? b.souffle : null, q = jetDe(M, b.place);
      if (s && b.t < s.debut) telegraphe(ctx, b, s, temps);
      else if (s) { const age = (b.t - s.debut) * PAS; if (q.debut !== s.debut) { q.debut = s.debut; q.graine = Math.random() * 60; q.age = age; q.x = b.x; q.y = b.y; q.a = s.a; q.r = b.r; q.L = portee(b, s); q.pente = Math.tan(BVB.sim.REGLES.feu.ouvre); } else q.age = Math.max(q.age, Math.min(age, reglages.vie)); }
      if (q.age >= 0 && q.age < reglages.vie) { actif = true; jet(ctx, M, q, temps, dt); q.age += s && b.t >= s.debut ? 0 : dt; if (q.age >= reglages.vie) q.age = -1; }
    }
    particules(ctx, M, dt); if (actif && etatGl === 1) surveiller();
  }
  function billes(ctx, cle, bs) {   // reflet chaud sur le côté des billes tourné vers le jet : la photo et les PV restent nets
    const M = MEMOIRES.get(cle); if (!M) return; const X = textures();
    for (const q of M.jets) if (q && q.age >= 0 && q.age < reglages.vie) for (const b of bs) {
      if (!(b.pv > 0)) continue; const e = Math.max(0, Math.min(q.L, (b.x - q.x) * Math.cos(q.a) + (b.y - q.y) * Math.sin(q.a) - q.r)) + q.r, lx = q.x + Math.cos(q.a) * e, ly = q.y + Math.sin(q.a) * e, dx = lx - b.x, dy = ly - b.y, d = Math.hypot(dx, dy) || 1, f = (1 - lis(40, 190, d)) * (1 - lis(.3, reglages.vie, q.age)); if (f < .02) continue;
      ctx.save(); ctx.beginPath(); ctx.arc(b.x, b.y, b.r - .5, 0, T); ctx.clip(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .55 * f; const r = b.r * 1.05, m = Math.min(1, d / 30) * b.r * .95; ctx.drawImage(X.sol, b.x + dx / d * m - r, b.y + dy / d * m - r, 2 * r, 2 * r); ctx.restore();
    }
  }
  BVB.feu = { sol, billes, reglages };
  addEventListener("load", () => setTimeout(textures, 1500));
})();
