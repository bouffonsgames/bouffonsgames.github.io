// Ball vs Ball : la bille devenue trou noir (Trou noir pendant l'aspiration). L'image peinte (sprites/trou/coeur.webp) est animée en direct par la carte graphique : la matière tourne, tombe, respire et s'embrase.
// Affichage seulement ; règles dans simulation.js (REGLES.trou_noir). L'explosion de la fin reste dans trou.js. Sans WebGL, ou si l'appareil peine, on passe tout seul à l'image fixe, avec les braises et la respiration.
// BVB.coeur.etat()                                    mémoire d'une bille
// BVB.coeur.dessous(ctx, E, x, y, r, disque, reste, temps, couleur)   sous les billes : l'ombre, le disque, le halo, les braises. disque : demi-longueur en rayons de bille
// BVB.coeur.dessus(ctx, E, x, y, r, disque, couleur)           par-dessus la bille : le coeur noir et la bande qui passe devant
// BVB.coeur.absorber(E, force, temps)                 pic de lumière et onde quand il avale quelque chose (force de 0 à 1)
// Réglages : BVB.coeur.reglages
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, VERSION = 1;
  const reglages = {
    intensity: 1,      // lumière générale (0 à 2)
    hueShift: 0,       // décale les couleurs, en degrés (-180 à 180)
    pulseSpeed: 1,     // vitesse de la respiration
    absorbBoost: 1,    // force du pic de lumière quand il avale
    rotation: 1,       // vitesse de la matière
    teinte: 0.8,       // part de la couleur du joueur sur l'extérieur (0 : image d'origine)
    mode: null,        // "image" : force la version sans carte graphique
  };
  const EX = 4.5, EY = 2.5;   // ce que couvre l'image, en rayons de bille, de chaque côté du centre
  const SHADER = `
precision highp float;
uniform sampler2D uIm, uCarte, uBruit;   // l'image peinte ; la carte de lentille (quel point du disque on voit) ; un bruit qui se répète
uniform vec2 uRes, uZone;      // taille en pixels ; demi-taille de la zone peinte, en rayons de bille
uniform float uDisque, uOuvert, uPh, uSouffle, uForce, uBoost, uOnde, uFlash, uHue, uTeinte, uDevant, uTourne;
uniform vec3 uCoul;
vec3 lire(vec2 p, float flou){ vec2 u = p / vec2(${EX.toFixed(1)}, ${EY.toFixed(1)}) * .5 + .5; vec2 b = step(vec2(0.), u) * step(u, vec2(1.)); return texture2D(uIm, u, flou).rgb * b.x * b.y; }
vec3 tourne(vec3 c, float a){ vec3 k = vec3(.57735); float q = cos(a); return max(c*q + cross(k, c)*sin(a) + k*dot(k, c)*(1. - q), 0.); }
void main(){
  vec2 P = (gl_FragCoord.xy / uRes * 2. - 1.) * uZone; P.y = -P.y;      // repère : rayon de bille = 1, y vers le bas
  float R = length(P); if (uDevant > .5 && R > 1.08) { gl_FragColor = vec4(0.); return; }
  vec2 p = P; float ax = abs(p.x); if (ax > 1.5) p.x = sign(p.x) * (1.5 + (ax - 1.5) * 3. / (uDisque - 1.5));   // le disque s'allonge avec la portée, l'anneau reste rond
  float r = length(p), or = smoothstep(.02, .5, uOuvert);
  // Le courant de matière : autour du coeur il tourne en rond, dans le disque il suit une ellipse très plate. L'axe horizontal ne bouge donc jamais.
  float plat = max(smoothstep(1.55, 2.1, abs(p.x)), (1. - smoothstep(.95, 1.05, r)) * smoothstep(0., .1, p.y));
  vec2 rond = vec2(-p.y, p.x) / max(r, .3), ell = vec2(-(p.y - .1) * 4.6, (p.x) * .05); ell /= max(1., length(ell));
  vec2 v = mix(rond, ell, plat) * .4 * uTourne; v -= p * .11 * smoothstep(1.25, 1.9, r);      // et il tombe vers le centre
  float a = fract(uPh), b = fract(uPh + .5), wa = 1. - abs(2.*a - 1.);
  vec3 c = mix(lire(p - v*(b - .5), 0.), lire(p - v*(a - .5), 0.), wa);
  vec3 fixe = lire(p, -.6); c = max(mix(c, fixe, .42), fixe * .7); c = pow(c * 1.06, vec3(1.1));                                                                   // un peu de l'image nette, pour garder le dessin
  // La matière qui coule : chaque pixel connaît son point du disque (rayon, angle) ; l'intérieur tourne bien plus vite que le bord, donc les paquets brillants s'étirent, se déchirent et renaissent
  vec3 m = texture2D(uCarte, p / vec2(${EX.toFixed(1)}, ${EY.toFixed(1)}) * .5 + .5).rgb; vec2 dir = m.rg * 2. - 1.; float la = smoothstep(.55, .9, length(dir)) * step(abs(p.x), ${EX.toFixed(1)}) * step(abs(p.y), ${EY.toFixed(1)});
  float anneau = (1. - plat) * (1. - smoothstep(1.7, 2.7, r)); dir = mix(dir, vec2(p.x, -p.y) / max(r, .1), anneau * .96);   // en vrai, l'arche ne montre que l'arrière du disque et semble immobile : ici on la fait tourner avec le reste, sinon ça ne se voit pas
  float F = .5, noeud = 0.;
  if (la > 0.) {
    float rd = 3. + 22. * m.b * m.b, phi = atan(dir.y, dir.x), w = 6.4 * pow(4. / rd, 1.05), A = fract(uPh * .55), B = fract(uPh * .55 + .5), ka = 1. - abs(2.*A - 1.);
    float nA = floor(uPh * .55) * .37, nB = floor(uPh * .55 + .5) * .37 + .21, lr = log(rd);
    #define COULE(t, n) vec2((phi - w * (t) * 1.82) * .15915 * 3. + n, lr * .62 + n * 1.7)
    vec2 qa = COULE(A - .5, nA), qb = COULE(B - .5, nB);
    vec4 a1 = texture2D(uBruit, qa), b1 = texture2D(uBruit, qb); float a2 = texture2D(uBruit, qa * vec2(2., 3.) + .31).g, b2 = texture2D(uBruit, qb * vec2(2., 3.) + .31).g;
    F = mix(b1.r * .62 + b2 * .38, a1.r * .62 + a2 * .38, ka); F = smoothstep(.3, .72, F);
    noeud = pow(F, 3.) * mix(b1.g, a1.g, ka);
    // Six paquets de matière brûlante en orbite, chacun avec sa traînée : on les suit de l'oeil par-dessus l'arche, puis devant le coeur
    float comete = 0.;
    for (int j = 0; j < 6; j++) { float q = float(j), rj = 4.3 + q * 1.15 + .9 * sin(q * 2.4), wj = 6.4 * pow(4. / rj, 1.05); float d = fract((wj * uPh - phi + q * 2.399) * .15915) * 6.2832, e = (rd - rj) / (.42 + .07 * rj);
      comete += exp(-e*e) * (exp(-d * 1.15) + exp(-(6.2832 - d) * 11.)) * (.75 + .25 * sin(uPh * (2. + q) + q * 4.)); }
    float bras = .5 + .5 * cos(2. * (phi - 3.4 * uPh) + 2.6 * lr); bras *= bras;                  // deux grands bras de spirale qui tournent d'un bloc : c'est eux qu'on voit de loin
    float cote = 1. - .34 * clamp(dir.x * 1.2, -1., 1.) * smoothstep(20., 6., rd);              // à gauche la matière vient vers nous : plus vive ; à droite elle s'éloigne
    c *= mix(1., (.16 + .34 * F + .62 * min(comete, 1.3) + .7 * bras * (.4 + .8 * F)) * cote, la * .95);
    float prof = smoothstep(3.3, 4.6, rd) * (1. - smoothstep(9., 23., rd));
    c += mix(vec3(1., .5, .14), vec3(1., .93, .74), clamp(noeud + comete * .8, 0., 1.)) * (noeud * .35 * (.4 + bras) + comete * .6) * prof * la * cote * smoothstep(.02, .2, fixe.r + .05);
  }
  vec3 bloom = lire(p, 3.2) * mix(.25, 1., smoothstep(.95, 1.15, r));
  // Le disque se déroule à l'ouverture et s'enroule à la fin
  float bout = 1. + (${EX.toFixed(1)} - .8) * uOuvert; float vue = 1. - smoothstep(bout - .7, bout, r); c *= vue; bloom *= vue;
  float L = max(c.r, max(c.g, c.b));
  float ch = .5 + .5 * uSouffle;
  c *= mix(vec3(1.08, .84, .62), vec3(1., 1.03, 1.12), ch);                                       // température : braise, orange vif, or pâle
  // Couleur du joueur : l'extérieur et les filaments sombres ; le coeur de la lumière reste blanc et or
  float k = uTeinte * smoothstep(1.35, 2.7, r);
  c = mix(c, uCoul * L * 1.25 + vec3(1., .85, .6) * L*L*L * .25, k);
  bloom = mix(bloom, uCoul * max(bloom.r, bloom.g) * 1.1, uTeinte * smoothstep(1.3, 2.4, r));
  float doppler = 1. + (.06 + .5 * uFlash) * clamp(-P.x * .5, -1., 1.);                         // la matière qui vient vers nous brille plus
  float net = c.g * c.g;
  c = c * (1.18 + .2 * uSouffle + .75 * uBoost + .9 * uFlash) * doppler + net * .3 * (uBoost + uFlash) + bloom * (.05 + .05 * uSouffle + .32 * uBoost + .38 * uFlash);
  // Halo en trois couches, seulement à l'extérieur du coeur
  float h = max(R - 1., 0.), dehors = smoothstep(.985, 1.03, R);
  float e = .36 + .16 * uSouffle + .8 * uBoost + 1.0 * uFlash;
  vec3 halo = vec3(1., .93, .74) * exp(-h*11.) * .22 + vec3(1., .52, .14) * exp(-h*3.6) * .10 + mix(vec3(.62, .13, .04), uCoul*.6, uTeinte) * exp(-h*1.7) * .16;
  c += halo * e * dehors * or * (1. - smoothstep(1.7, 2.45, R));
  // Onde : un anneau d'énergie tombe vers le coeur à chaque chose avalée
  if (uOnde > 0. && uOnde < 1.) { float q = R - mix(2.5, 1.02, 1. - (1. - uOnde)*(1. - uOnde)); c += mix(vec3(1., .88, .6), uCoul, .35) * exp(-q*q*260.) * sin(uOnde * 3.1416) * .8 * dehors; }
  c = max(mix(vec3(dot(c, vec3(.3, .55, .15))), c, 1.28), 0.) * 1.06;
  c *= uForce * or; if (uHue != 0.) c = tourne(c, uHue);
  float dedans = 1. - smoothstep(.93, .97, R); c *= 1. - dedans * (1. - smoothstep(.10, .17, P.y)); c *= 1. - dedans * .75 * smoothstep(.42, .62, P.y);   // le haut du coeur reste noir : c'est la place du chiffre
  float mx = max(c.r, max(c.g, c.b)); if (mx > .8) c *= (.8 + .2 * (1. - exp(-(mx - .8) * 2.))) / mx + .25 * max(mx - 1., 0.) / mx;   // la lumière forte garde sa couleur au lieu de virer au blanc
  c = min(c, 1.) * (1. - smoothstep(.88, 1., max(abs(P.x)/uZone.x, abs(P.y)/uZone.y)) * (1. - uDevant)); gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));   // transparent là où il n'y a pas de lumière
}`;
  const lis = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const etat = () => ({ avant: -1, ph: 0, pouls: 0, boost: 0, onde: -1, flash: 0, ouvert: 0, t0: 0, age: 0, pop: 1, fin: -9, cliche: null });
  // L'effondrement : la bille se tord et tombe dans un point (jusqu'à CHUTE), puis le trou noir jaillit. En secondes. Affichage seulement : l'aspiration, elle, commence tout de suite.
  const CHUTE = 0.42, JAILLIT = 0.26;
  const RVB = {}, rvb = (h) => (RVB[h] ||= (() => { const n = parseInt(h.slice(1), 16), c = [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; const m = Math.min(...c) * 0.75, k = Math.max(...c) / (Math.max(...c) - m); return new Float32Array(c.map((x) => (x - m) * k)); })());
  // --- l'image et la carte graphique
  let im = null, carteIm = null, ok = false, toile = null, gl = null, etatGl = 0, LC = 1152, HC = 640, lent = 0, dernier = 0, teinte = ""; const U = {};
  const NOMS = ["uIm", "uCarte", "uBruit", "uRes", "uZone", "uDisque", "uOuvert", "uPh", "uSouffle", "uForce", "uBoost", "uOnde", "uFlash", "uHue", "uTeinte", "uDevant", "uTourne", "uCoul"];
  function charger() { if (!im) { im = new Image(); carteIm = new Image(); let reste = 2; im.onload = carteIm.onload = () => { ok = --reste === 0; }; carteIm.src = `sprites/trou/lentille.png?v=${VERSION}`; im.src = `sprites/trou/coeur.webp?v=${VERSION}`; } return ok; }
  const regler = (f, w) => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); };
  function bruit() {   // deux bruits doux qui se répètent sans couture, calculés une seule fois
    const N = 256, d = new Uint8Array(N * N * 4), v = new Float32Array(N * N);
    for (let canal = 0; canal < 2; canal++) {
      v.fill(0); let tot = 0;
      for (let o = 0, g = 8, amp = 1; o < 4; o++, g *= 2, amp *= 0.55) { tot += amp; const G = g, c = new Float32Array(G * G); for (let i = 0; i < G * G; i++) c[i] = has(i + 977 * o + 5003 * canal); const pas = G / N;
        for (let y = 0; y < N; y++) { const fy = y * pas, y0 = fy | 0, ty = lis(fy - y0), y1 = (y0 + 1) % G; for (let x = 0; x < N; x++) { const fx = x * pas, x0 = fx | 0, tx = lis(fx - x0), x1 = (x0 + 1) % G; v[y * N + x] += amp * ((c[y0 * G + x0] * (1 - tx) + c[y0 * G + x1] * tx) * (1 - ty) + (c[y1 * G + x0] * (1 - tx) + c[y1 * G + x1] * tx) * ty); } } }
      for (let i = 0; i < N * N; i++) { d[i * 4 + canal] = 255 * v[i] / tot; d[i * 4 + 3] = 255; }
    }
    return d;
  }
  function preparer() {
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"], [gl.FRAGMENT_SHADER, SHADER]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(pr, s); }
    gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr); for (const n of NOMS) U[n] = gl.getUniformLocation(pr, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, carteIm); regler(gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bruit()); gl.generateMipmap(gl.TEXTURE_2D); regler(gl.LINEAR, gl.REPEAT);
    gl.uniform1i(U.uIm, 0); gl.uniform1i(U.uCarte, 1); gl.uniform1i(U.uBruit, 2); teinte = ""; return true;
  }
  function carte() {
    if (reglages.mode === "image" || !charger()) return false;
    if (!etatGl) {
      etatGl = -1;
      try {
        toile = document.createElement("canvas"); toile.width = LC; toile.height = HC;
        gl = toile.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, failIfMajorPerformanceCaveat: reglages.mode !== "carte" });
        if (gl && preparer()) etatGl = 1;
        toile.addEventListener("webglcontextlost", (e) => { e.preventDefault(); etatGl = -1; }); toile.addEventListener("webglcontextrestored", () => { if (preparer()) etatGl = 1; });
      } catch { etatGl = -1; }
    }
    return etatGl === 1;
  }
  function surveiller() {   // sous 25 images par seconde : deux fois moins de pixels, puis l'image fixe
    const t = performance.now(), d = t - dernier; if (d < 4) return; dernier = t; if (d > 250 || reglages.mode) return;
    lent += (d - lent) * 0.03; if (lent < 40) return; lent = 16; if (LC > 600) { LC = 576; HC = 320; toile.width = LC; toile.height = HC; } else etatGl = -1;
  }
  function rendre(ctx, E, x, y, r, disque, ouvert, coul, devant) {
    const zx = devant ? 1.1 : disque * 1.04, zy = devant ? 1.1 : EY, e = Math.min(BVB.marbre?.ecran || 1, LC / (2 * zx * r), HC / (2 * zy * r)), w = Math.max(32, Math.ceil(2 * zx * r * e)), h = Math.max(32, Math.ceil(2 * zy * r * e)), G = reglages;
    gl.viewport(0, 0, w, h); if (teinte !== coul) gl.uniform3fv(U.uCoul, rvb(teinte = coul));
    gl.uniform2f(U.uRes, w, h); gl.uniform2f(U.uZone, zx, zy); gl.uniform1f(U.uDisque, disque); gl.uniform1f(U.uOuvert, ouvert); gl.uniform1f(U.uPh, E.ph); gl.uniform1f(U.uSouffle, E.souffle); gl.uniform1f(U.uForce, G.intensity);
    gl.uniform1f(U.uBoost, Math.min(1, E.boost * G.absorbBoost)); gl.uniform1f(U.uOnde, E.ondeU); gl.uniform1f(U.uFlash, E.flash); gl.uniform1f(U.uHue, G.hueShift * Math.PI / 180); gl.uniform1f(U.uTeinte, G.teinte); gl.uniform1f(U.uDevant, devant ? 1 : 0); gl.uniform1f(U.uTourne, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(toile, 0, HC - h, w, h, x - zx * r, y - zy * r, 2 * zx * r, 2 * zy * r);
  }
  // --- sans carte graphique : l'image teintée une seule fois par couleur
  const TEINTES = {};
  function teinter(coul) {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d"), d = g.createRadialGradient(0, 0, 0, 0, 0, 1);   // repère écrasé : un rond devient l'ovale de l'image
    const [R, V, B] = [16, 8, 0].map((q) => parseInt(coul.slice(1), 16) >> q & 255); d.addColorStop(0.3, `rgba(${R},${V},${B},0)`); d.addColorStop(0.62, `rgba(${R},${V},${B},${reglages.teinte})`);
    g.drawImage(im, 0, 0); g.globalCompositeOperation = "color"; g.save(); g.translate(512, 256); g.scale(512, 460); g.fillStyle = d; g.fillRect(-1, -1, 2, 2); g.restore();
    return c;
  }
  function fixe(ctx, E, x, y, r, disque, ouvert, coul) {
    if (!charger()) return; const t = (TEINTES[coul] ||= teinter(coul)), z = (0.55 + 0.45 * ouvert) * r, k = disque / EX, base = ctx.globalAlpha;
    ctx.globalAlpha = base * Math.min(1, (0.84 + 0.16 * E.souffle) * ouvert); ctx.drawImage(t, x - EX * k * z, y - EY * z, 2 * EX * k * z, 2 * EY * z);
    const p = E.boost * 0.6 + E.flash * 0.6; if (p > 0.02) { ctx.globalAlpha = base * Math.min(1, p); ctx.drawImage(t, x - EX * k * z, y - EY * z, 2 * EX * k * z, 2 * EY * z); } ctx.globalAlpha = base;
  }
  // --- braises : 26 points qui tournent sur des ellipses plates et tombent vers le coeur. Calculées à partir du temps, rien n'est gardé en mémoire.
  const has = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  function braises(ctx, E, x, y, r, disque, ouvert, coul) {
    const base = ctx.globalAlpha; ctx.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      const u = E.ph * (0.34 + 0.3 * has(i)) + has(i + 40), v = u - Math.floor(u), q = Math.floor(u), rd = i % 3 === 0, max = rd ? 2.3 : disque * 0.92, d = max - (max - 1.12) * v * v * (1.6 - 0.6 * v), a = has(i * 3 + q * 7) * T + v * (rd ? 5 : 3.6), pl = rd ? 1 : 0.17 + 0.25 * v;
      const c = Math.cos(a), s = Math.sin(a), px = c * d, py = s * d * pl + (rd ? 0 : 0.1); if (px * px + py * py < 1.16) continue;
      const l = 0.07 + 0.16 * v, al = Math.sin(Math.PI * Math.min(1, v * 1.15)) * ouvert * (0.75 + 0.25 * E.boost); if (al <= 0.02) continue;
      ctx.globalAlpha = base * al; ctx.strokeStyle = v > 0.6 ? "#fff0c4" : i % 2 ? "#ffb04a" : coul; ctx.lineWidth = (1 + 1.5 * has(i + 9)) * r / 48; ctx.beginPath(); ctx.moveTo(x + px * r, y + py * r); ctx.lineTo(x + (px + s * l) * r, y + (py - c * l * pl) * r); ctx.stroke();
    }
    ctx.globalAlpha = base;
  }
  let OMBRE = null;
  const ombre = () => (OMBRE ||= (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, "rgba(4,2,8,.9)"); d.addColorStop(0.4, "rgba(4,2,8,.66)"); d.addColorStop(1, "rgba(4,2,8,0)"); g.fillStyle = d; g.fillRect(0, 0, 128, 128); return c; })());
  function dessous(ctx, E, x, y, r, disque, reste, temps, coul) {
    let dt = temps - E.avant; if (E.avant < 0 || dt < 0 || dt > 0.3) { E.t0 = temps; E.boost = 0; E.onde = -1; E.cliche = null; } const age = E.age = E.vitrine ?? temps - E.t0;   // vitrine : on lui donne son âge, elle est parfois dessinée une seule fois
    if (E.avant < 0 || dt < 0 || dt > 0.1) dt = 0.016; E.avant = temps;
    const u = Math.max(0, age - CHUTE) / JAILLIT, o = lis(u * 2.6 + 0.12) * lis(reste / 0.24 + 0.05); E.ouvert = o;
    E.pop = (u <= 0 ? 0 : u >= 1.6 ? 1 : 1 - Math.exp(-4.2 * u) * Math.cos(u * 5.2)) * (0.3 + 0.7 * lis(reste / 0.2)); r *= Math.max(0.02, E.pop);   // il jaillit un peu trop grand, puis se pose ; à la fin il se ratatine avant d'exploser
    E.flash = Math.max(u > 0 && u < 2 ? 0.9 * (1 - lis(u / 2)) : 0, reste < 0.3 ? (1 - reste / 0.3) ** 2 : 0);   // il s'embrase en s'ouvrant, et juste avant d'exploser
    E.boost *= Math.exp(-dt * 5.5); E.pouls += dt * reglages.pulseSpeed; E.souffle = 0.6 * Math.sin(E.pouls * 2.7) + 0.4 * Math.sin(E.pouls * 4.3 + 1.1);
    E.ph = (E.ph + dt * reglages.rotation * (1 + 1.2 * E.flash + 0.9 * E.boost)) % 4096; E.ondeU = E.onde >= 0 ? (temps - E.onde) / 0.42 : -1; if (E.ondeU > 1 || E.ondeU < 0) { E.onde = -1; E.ondeU = -1; }
    const gl1 = carte(); if (u <= 0) return; ctx.save();
    if (E.vitrine == null) { ctx.globalAlpha = 0.85 * o; ctx.drawImage(ombre(), x - disque * 1.05 * r, y - 1.05 * r, 2.1 * disque * r, 2.1 * r); ctx.drawImage(ombre(), x - 2.5 * r, y - 2.5 * r, 5 * r, 5 * r); }   // un peu de nuit dessous : lisible sur les maps claires (pas dans la vitrine, qui n'a pas de fond)
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "lighter"; ctx.imageSmoothingQuality = "high";
    if (gl1) { surveiller(); rendre(ctx, E, x, y, r, disque, o, coul, false); } else fixe(ctx, E, x, y, r, disque, o, coul);
    braises(ctx, E, x, y, r, disque, o, coul); if (u < 2.2) jaillir(ctx, x, y, r / Math.max(0.02, E.pop), disque, u / 2.2, coul); ctx.restore();
  }
  function jaillir(ctx, x, y, r, disque, v, coul) {   // l'instant où il s'ouvre : un trait de lumière à l'horizontale et une onde
    const f = (1 - v) ** 2, e = r * (1.1 + 2.6 * v); ctx.globalAlpha *= (1 - v) ** 3; ctx.drawImage(BVB.halo("#ffb054"), x - e, y - e, 2 * e, 2 * e); ctx.globalAlpha = 1; const L = disque * r * (0.5 + 1.1 * (1 - (1 - v) ** 3)), h = r * (0.1 + 0.5 * f), base = ctx.globalAlpha;
    ctx.globalAlpha = base * f; ctx.drawImage(BVB.halo("#ffe2b0"), x - L, y - h, 2 * L, 2 * h); ctx.drawImage(BVB.halo("#ffffff"), x - L * 0.6, y - h * 0.45, 1.2 * L, 0.9 * h);
    const R = r * (0.6 + 3.2 * (1 - (1 - v) ** 2.4)); ctx.globalAlpha = base * f * 0.9; ctx.strokeStyle = "#fff0cf"; ctx.lineWidth = 1 + 3 * f * r / 48; ctx.beginPath(); ctx.arc(x, y, R, 0, T); ctx.stroke();
    ctx.globalAlpha = base;
  }
  // L'effondrement, à la place de la bille. cliche : la bille photographiée une fois (canvas carré, bille de rayon c.width / 2.5 au milieu). Elle est posée en cercles de plus en plus petits, chacun plus tourné que le précédent : ça fait la spirale.
  const CERCLES = 16;
  function effondrer(ctx, E, x, y, r, cliche, coul) {
    const v = E.age / CHUTE; if (v >= 1) return; const k = v * v * (0.35 + 0.65 * v), R = r * (1 + 0.1 * Math.sin(Math.min(1, v * 4) * Math.PI)) * (1 - 0.94 * k), tour = 7.5 * v * v, m = 1.25 * R, base = ctx.globalAlpha, tr = r * 0.05 * (1 - v);
    x += Math.sin(E.age * 190) * tr; y += Math.cos(E.age * 230) * tr;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; const H = r * (1.5 + 1.1 * v); ctx.globalAlpha = base * 0.85 * v; ctx.drawImage(BVB.halo("#ff9a3a"), x - H, y - H, 2 * H, 2 * H);
    ctx.lineCap = "round"; for (let i = 0; i < 22; i++) {   // l'air autour est aspiré en spirale
      const q = v * 1.5 - 0.5 * has(i + 3); if (q <= 0 || q >= 1) continue; const d0 = (1.5 + 1.5 * has(i)) * r, d = d0 * (1 - q * q) + R * 0.3, a = has(i + 20) * T + 2.4 * q * q, a2 = a - 0.34 * q - 0.04, d2 = d + r * 0.34 * q;
      ctx.globalAlpha = base * Math.sin(q * Math.PI); ctx.strokeStyle = i % 3 ? "#ffd08a" : coul; ctx.lineWidth = (1.2 + 1.8 * has(i + 8)) * r / 48; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); ctx.lineTo(x + Math.cos(a2) * d2, y + Math.sin(a2) * d2); ctx.stroke(); }
    ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.imageSmoothingQuality = "medium";
    for (let i = 0; i < CERCLES; i++) { const g = 1 - i / CERCLES; ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R * g + 0.4, 0, T); ctx.clip(); ctx.rotate(tour * (1 - g) ** 1.5 + tour * 0.35); const z = m * (1 + 0.5 * v * (1 - g)); ctx.drawImage(cliche, -z, -z, 2 * z, 2 * z); ctx.restore(); }
    ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; ctx.strokeStyle = "#ffdca0";   // trois bras de lumière s'enroulent sur la bille
    for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const g = 1 - i / 9, g2 = g - 1 / 9, a = j * T / 3 + tour * (0.35 + (1 - g) ** 1.5) - 1.6 * (1 - g), a2 = j * T / 3 + tour * (0.35 + (1 - g2) ** 1.5) - 1.6 * (1 - g2); ctx.globalAlpha = base * v * 0.75 * (1 - 0.6 * g); ctx.lineWidth = (0.8 + 3.2 * g) * R / 48; ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * g, Math.sin(a) * R * g); ctx.lineTo(Math.cos(a2) * R * g2, Math.sin(a2) * R * g2); ctx.stroke(); }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = base;
    const n = r * (0.02 + 0.5 * v * (1 - v) + 0.06 * v); ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(0, 0, Math.min(n, R * 0.8), 0, T); ctx.fill();   // le point noir qui avale tout, au milieu
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = base * v; ctx.strokeStyle = "#ffe0a8"; ctx.lineWidth = (1 + 2.5 * v) * r / 48; ctx.beginPath(); ctx.arc(0, 0, R + 1, 0, T); ctx.stroke();
    if (v > 0.72) { const f = (v - 0.72) / 0.28, e = r * (0.5 + 0.9 * f); ctx.globalAlpha = base * f; ctx.drawImage(BVB.halo("#fff3d8"), -e, -e, 2 * e, 2 * e); }   // tout est dans un seul point, brûlant
    ctx.restore();
  }
  function dessus(ctx, E, x, y, r, disque, coul) {
    if (E.age < CHUTE) return; const o = E.ouvert; r *= Math.max(0.02, E.pop); ctx.save(); ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(x, y, r * 1.045, 0, T); ctx.fill();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "lighter"; ctx.imageSmoothingQuality = "high"; ctx.beginPath(); ctx.arc(x, y, r * 1.05, 0, T); ctx.clip();
    if (etatGl === 1 && reglages.mode !== "image") rendre(ctx, E, x, y, r, disque, o, coul, true); else fixe(ctx, E, x, y, r, disque, o, coul);
    ctx.restore();
  }
  function absorber(E, force, temps) { E.boost = Math.min(1.2, E.boost + 0.35 + 0.65 * force); E.onde = temps; }
  BVB.coeur = { etat, dessous, dessus, effondrer, absorber, reglages, CHUTE };
  charger();
})();
