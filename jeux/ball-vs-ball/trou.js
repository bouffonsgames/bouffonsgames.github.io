// Ball vs Ball : le Trou noir, une galaxie en spirale qui tombe sans fin vers la bille. Affichage seulement ; règles dans simulation.js (REGLES.trou_noir).
// Calculé en direct par la carte graphique (un seul canvas WebGL caché, partagé), puis posé SOUS les billes : la photo et les PV restent toujours visibles.
// Sans WebGL correct, ou si l'appareil peine, on passe tout seul à une image qui tourne (sprites/trou/galaxie.webp).
// BVB.trou.etat()                                                                  mémoire d'une bille (créée une fois)
// BVB.trou.dessiner(ctx, E, x, y, r, niveau, écoulé, reste, charge, temps, taille, couleur du joueur)  écoulé < 0 : au repos
// BVB.trou.exploser(E, x, y, rayon)                                                 niveau 3 ; renvoie false s'il faut dessiner l'onde autrement
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, VERSION = 1;
  // actif : vitesse de rotation pendant l'aspiration (0,5 au repos) ; tailles en rayons de bille ; repos : part de la galaxie visible entre deux aspirations
  const reglages = { disque: [0, 3, 3.5, 4], coeur: 1.32, repos: 0.2, vitesse: 1, actif: 1.9, spirale: 3.7, vagues: 1, lueur: 1, or: "#ffab45", onde: 1, mode: null };
  const SOMMETS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const SHADER = `
precision highp float;
uniform vec2 uRes;            // taille du canvas en pixels
uniform float uBille;         // rayon de la bille en pixels
uniform float uCoeur, uDisque, uSpirale, uLueur;
uniform float uRot, uChute, uPouls, uTemps;   // phases accumulées en JS : changer une vitesse ne fait jamais sauter l'image
uniform float uOuvert;        // 0 : fermé, 1 : galaxie entière
uniform float uOnde, uFlash;  // explosion : avancée de l'onde (0 à 1) et éclair
uniform vec3 uOr, uBleu;
const float TAU = 6.2831853;

float hash(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float bruit(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float nuage(vec3 p){ return bruit(p)*.56 + bruit(p*2.03+7.1)*.29 + bruit(p*4.1+3.7)*.15; }

// Micro-étoiles : une grille dans le repère de la spirale, donc elles tombent en tournant vers la bille.
float etoiles(float th, float r, float lr){
  vec2 g = vec2((th + uRot*.55 + lr*.9) / TAU * 46., (lr + uChute*.32) * 7.), c = floor(g), f = fract(g) - .5;
  c.x = mod(c.x, 46.); float h = hash(vec3(c, 5.)); if (h < .86) return 0.;
  vec2 d = f - (vec2(hash(vec3(c, 9.)), hash(vec3(c, 13.))) - .5) * .6;
  d.y /= 7.; d.x = d.x*TAU/46. - .9*d.y; d *= r;                 // distance réelle : l'étoile reste ronde
  float t = .55 + .45 * sin(uTemps * (1.5 + h*3.) + h*90.);
  float s = mix(.012, .03, hash(vec3(c, 21.)));
  return t * (exp(-dot(d,d)/(s*s)) + .16*exp(-dot(d,d)/(s*s*9.)));
}

void main(){
  vec2 p = (gl_FragCoord.xy - .5*uRes) / uBille; p.y = -p.y;      // repère : rayon de bille = 1, y vers le bas
  float r = length(p), th = atan(p.y, p.x);
  vec3 lum = vec3(0.); float noir = 0.;
  vec3 orP = pow(uOr, vec3(1.75)), bleuP = pow(uBleu, vec3(1.45));   // couleurs plus profondes : l'addition de lumière les éclaircit ensuite

  if (uOuvert > .001 && r < 1. + (uDisque*1.35 - 1.)*uOuvert) {   // rien à calculer au-delà de la galaxie
    float rq = 1. + max(r - 1., 0.) / uOuvert;                           // la galaxie s'ouvre depuis le bord de la bille
    float lr = log(rq);
    // Un bras = une ligne où "a" est constant. Près du trou, la gravité l'enroule de plus en plus.
    float a = th + uSpirale*lr + uRot + .8/(rq - .45);
    vec2 u = vec2(cos(a), sin(a));
    float flou = nuage(vec3(u*1.5, lr*1.7 + uChute*.5));          // ondulation lente : bras organiques
    a += (flou - .5) * 2.1; u = vec2(cos(a), sin(a));
    float pinceau = nuage(vec3(u*4.2, lr*1.5 + uChute*.55 + 4.)); // coups de pinceau le long des bras
    float fibre   = nuage(vec3(u*13., lr*2.6 + uChute*.8 + 9.));  // fibres fines
    float grain   = bruit(vec3(p*24., 2.)) * .5 + bruit(vec3(u*60., lr*34. + uChute*7.)) * .5;  // poussière

    float x = (rq - uCoeur) / (uDisque - uCoeur);                 // 0 au bord du vide, 1 au bord de la galaxie
    float b2 = .5 + .5*cos(2.*a), b4 = .5 + .5*cos(4.*a + 1.3);
    float bras = smoothstep(.2, .98, b2*.7 + b4*.3);
    float bras4 = smoothstep(.42, 1., b4*.8 + b2*.2);                     // bras froids, plus fins et plus nombreux
    float matiere = smoothstep(.2, .82, pinceau) * (.55 + .75*fibre);

    // Jeux de lumière : respiration lente, vagues qui coulent vers le centre, un côté plus chaud que l'autre
    float respire = 1. + .1*sin(uPouls*.9);
    float vague = 1. + .38*pow(.5 + .5*sin(lr*5.5 + 2.*a*.5 + uPouls*1.7), 3.);
    float cote = 1. + .3*cos(th - uTemps*.22 + .8) + .14*cos(2.*th + uTemps*.31);

    float bord = smoothstep(-.09, .07, x);
    float pOr = bord * exp(-pow(max(x - .06, 0.) / .19, 1.8));            // anneau chaud
    float pOrBras = bord * exp(-pow(max(x - .08, 0.) / .36, 2.)) * bras;   // l'or qui file dans les bras
    float pBleu = smoothstep(.02, .34, x) * smoothstep(1.02, .5, x);
    float pLoin = smoothstep(.35, .7, x) * smoothstep(1.06, .72, x);

    vec3 violet = mix(bleuP*.75, vec3(.2,.13,.42), .42), gris = mix(bleuP, vec3(.4,.42,.55), .1),   // uBleu : la couleur du joueur dans les grands bras
          creme = mix(orP, vec3(1.,.86,.55), .7);
    float chaud = (pOr*(.3 + .75*bras) + .55*pOrBras) * (.2 + 1.05*matiere) * vague * cote;
    lum += orP * chaud * .92;
    lum += creme * pow(chaud, 3.) * .42;
    lum += mix(orP, vec3(.5,.18,.12), .6) * pOrBras * .24;
    lum += violet * pBleu * (.22 + .78*bras) * (.2 + matiere) * .62 * mix(1., vague, .5);
    lum += gris * pBleu * bras4 * (.15 + matiere) * .95;
    lum += mix(gris, violet, .35) * pLoin * (.35*bras + .65*bras4) * (.12 + matiere) * .5;
    lum *= .68 + .64*grain;

    // Lueur additive douce : la même spirale, sans détail
    float halo = exp(-pow((x - .1) / .24, 2.)) * (.45 + .55*b2);
    lum += uLueur * (orP * halo * .16 * cote + violet * exp(-pow((x - .4) / .36, 2.)) * (.35 + .65*b2) * .13);
    lum *= respire;

    float et = etoiles(th, rq, lr) * smoothstep(-.02, .15, x) * smoothstep(1.25, .85, x);
    lum += et * mix(vec3(1.,.86,.66), vec3(.78,.84,1.), smoothstep(.2, .6, x)) * 1.1;

    float presence = smoothstep(0., .3, uOuvert);
    lum *= presence;
    noir = presence * max(smoothstep(.13, -.1, x) * .97, .6*smoothstep(1., .1, x));   // le vide, puis un voile sombre sous les bras
  }

  // Explosion : l'onde part du bord de la bille
  if (uOnde > 0.) {
    float av = 1. - pow(1. - uOnde, 2.6), R = 1. + av * (uDisque*1.12 - 1.), f = 1. - uOnde;
    float n = nuage(vec3(cos(th)*3., sin(th)*3., uOnde*2.)), d = r - R + (n - .5)*.5*av;
    float e = .06 + .17*av, front = exp(-d*d/(e*e)), traine = d < 0. ? exp(d / (.35 + 1.5*av)) : 0.;
    float rai = pow(nuage(vec3(cos(th)*7., sin(th)*7., 3.)), 2.) * 2.2;
    lum += (mix(orP, vec3(1.,.86,.55), .55*f) * front * 2.6 + mix(bleuP, orP, .55*smoothstep(-.7, 0., d)) * traine * (.12 + rai*rai) * 1.5) * f * smoothstep(0., .06, uOnde);
  }
  lum += mix(orP, vec3(1.,.88,.62), .6) * uFlash * exp(-max(r - 1., 0.) * .9) * 1.5;

  lum = 1. - exp(-lum * 1.45);                                     // montée douce vers la lumière : jamais de blanc brûlé
  float al = clamp(max(max(lum.r, max(lum.g, lum.b)), noir), 0., 1.);
  gl_FragColor = vec4(lum, al);                                    // alpha prémultiplié
}`;
  const lis = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), etat = () => ({ rot: Math.random() * T, chute: Math.random() * 20, pouls: 0, avant: -1, nova: -1, nx: 0, ny: 0, nr: 0 });

  // --- carte graphique
  const NOMS = ["uRes", "uBille", "uCoeur", "uDisque", "uSpirale", "uLueur", "uRot", "uChute", "uPouls", "uTemps", "uOuvert", "uOnde", "uFlash", "uOr", "uBleu"], U = {};
  let toile = null, gl = null, etatGl = 0, COTE = 768, lent = 0, dernier = 0;   // etatGl : 0 pas encore essayé, 1 prêt, -1 on utilise l'image
  const RVB = {}, rvb = (h) => (RVB[h] ||= (() => { const n = parseInt(h.slice(1), 16); return new Float32Array([(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]); })()); let teinte = "";
  function preparer() {
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, SHADER]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); }
    gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr); for (const n of NOMS) U[n] = gl.getUniformLocation(pr, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(U.uOr, rvb(reglages.or)); teinte = "";
    gl.uniform1f(U.uCoeur, reglages.coeur); gl.uniform1f(U.uSpirale, reglages.spirale); gl.uniform1f(U.uLueur, reglages.lueur); return true;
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
  // Si le jeu tombe sous 25 images par seconde pendant qu'on dessine, on allège ; puis on passe à l'image.
  function surveiller() {
    const t = performance.now(), d = t - dernier; if (d < 4) return; dernier = t; if (d > 250 || reglages.mode) return;
    lent += (d - lent) * 0.03; if (lent < 40) return;
    lent = 16; if (COTE > 400) { COTE = 384; toile.width = toile.height = COTE; } else etatGl = -1;
  }
  function rendre(ctx, x, y, r, E, disque, ouvert, onde, flash, temps, etendue, coul) {
    const n = Math.max(64, Math.min(COTE, Math.ceil(2 * etendue * r * (BVB.marbre?.ecran || 1)))), R = etendue * r;
    gl.viewport(0, 0, n, n); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (teinte !== coul) gl.uniform3fv(U.uBleu, rvb(teinte = coul)); gl.uniform2f(U.uRes, n, n); gl.uniform1f(U.uBille, n / 2 / etendue); gl.uniform1f(U.uDisque, disque); gl.uniform1f(U.uRot, E.rot); gl.uniform1f(U.uChute, E.chute); gl.uniform1f(U.uPouls, E.pouls); gl.uniform1f(U.uTemps, temps);
    gl.uniform1f(U.uOuvert, ouvert); gl.uniform1f(U.uOnde, onde); gl.uniform1f(U.uFlash, flash); gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(toile, 0, COTE - n, n, n, x - R, y - R, 2 * R, 2 * R);
  }

  // --- secours : l'image qui tourne et rapetisse, sur deux copies qui se relaient
  let im = null, ok = false, nuit = null, bord = null, ciel = null;
  function charger() { if (!im) { im = new Image(); im.onload = () => { ok = true; }; im.src = `sprites/trou/galaxie.webp?v=${VERSION}`; } return ok; }
  function rond(paliers) { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), d = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [p, a] of paliers) d.addColorStop(p, `rgba(3,4,14,${a})`); g.fillStyle = d; g.fillRect(0, 0, 256, 256); return c; }
  const TEINTES = {};
  function teinter(coul) {   // les grands bras à la couleur du joueur, le centre reste doré ; peint une fois par couleur
    const c = document.createElement("canvas"); c.width = c.height = 640; const g = c.getContext("2d"), d = g.createRadialGradient(320, 320, 0, 320, 320, 320), [r, v, b] = rvb(coul).map((x) => Math.round(x * 255));
    d.addColorStop(0.5, `rgba(${r},${v},${b},0)`); d.addColorStop(0.72, `rgba(${r},${v},${b},.9)`);
    g.drawImage(im, 0, 0, 640, 640); g.globalCompositeOperation = "color"; g.fillStyle = d; g.fillRect(0, 0, 640, 640); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0, 640, 640); return c;
  }
  function image(ctx, x, y, r, E, disque, ouvert, coul) {
    if (!charger()) return; const gal = TEINTES[coul] ||= teinter(coul); if (!nuit) { nuit = rond([[0, .97], [.42, .94], [.7, .62], [1, 0]]); bord = rond([[0, 1], [.76, .98], [.88, .55], [1, 0]]); }
    const R = r * (1 + (disque - 1) * ouvert), base = ctx.globalAlpha, v = Math.min(1, ouvert * 4), n = r * (1.12 + 0.34 * ouvert);
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = base * v; ctx.drawImage(nuit, -R * .86, -R * .86, R * 1.72, R * 1.72); ctx.rotate(-E.rot * 2);
    for (let i = 0; i < 2; i++) {
      const p = (E.chute * 2 + i / 2) % 1, z = R * (1.24 - .46 * p); ctx.globalAlpha = base * v * Math.sin(p * Math.PI) ** 2; ctx.drawImage(gal, -z, -z, 2 * z, 2 * z);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= .6; ctx.drawImage(gal, -z, -z, 2 * z, 2 * z); ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = base * v; ctx.drawImage(bord, -n, -n, 2 * n, 2 * n); ctx.restore();
  }

  function dessiner(ctx, E, x, y, r, niv, ecoule, reste, charge, temps, taille, coul) {
    let dt = temps - E.avant; if (E.avant < 0 || dt < 0 || dt > 0.1) dt = 0.016; E.avant = temps;
    const q = reglages.repos, gl1 = carte(), disque = reglages.disque[niv] * (taille || 1); let o, vite = 0.5, flash = 0, onde = 0;
    if (E.nova === -2) E.nova = temps; if (E.nova >= 0) { onde = (temps - E.nova) / reglages.onde; if (onde < 0 || onde > 1.5) { onde = 0; E.nova = -1; } }
    if (ecoule >= 0) {   // aspiration : la galaxie s'ouvre, puis se referme ; au niveau 3 elle s'écrase dans la bille
      o = 1.45 * q + (1 - 1.45 * q) * lis(ecoule / 0.45); vite = 1.25 + (reglages.actif - 1.25) * lis(ecoule / 0.35);
      if (niv === 3) { const k = 1 - reste / 0.35; if (k > 0) { o *= 1 - k * k * 0.94; vite += 5 * k; flash = k * k * k * 0.8; } } else o = Math.min(o, q + (1 - q) * lis(reste / 0.45));
    } else {   // repos : une petite galaxie au ras de la bille, qui grossit quand l'aspiration approche
      const pres = lis((charge - 0.82) / 0.18); o = q * (1 + 0.45 * pres) * (E.nova >= 0 ? lis((onde - 0.8) / 0.7) : 1); vite += 0.75 * pres;
    }
    const v = dt * reglages.vitesse * vite; E.rot = (E.rot + v * 0.85) % (T * 100); E.chute = (E.chute + v * 0.32) % 4000; E.pouls += dt * reglages.vagues;
    if (E.clair) { ciel ||= rond([[0, 1], [.7, .97], [.86, .6], [1, 0]]); const R = r * (1 + (disque - 1) * o) * 1.12; ctx.drawImage(ciel, x - R, y - R, 2 * R, 2 * R); }   // aperçu sur fond clair : un rond de nuit derrière la galaxie
    if (!gl1) { if (o > 0.01) image(ctx, x, y, r, E, disque, o, coul); return; }
    surveiller();
    if (onde > 0 && onde < 1) { const D = E.nr / r / 1.12; rendre(ctx, E.nx, E.ny, r, E, D, 0, onde, (1 - onde) ** 4, temps, D * 1.3, coul); }
    if (o > 0.004) rendre(ctx, x, y, r, E, disque, o, 0, flash, temps, Math.max(1 + (disque - 1) * o, flash * 3) * 1.24, coul);
  }
  function exploser(E, x, y, rayon) { E.nova = -2; E.nx = x; E.ny = y; E.nr = rayon; return carte(); }
  BVB.trou = { etat, dessiner, exploser, reglages };
  charger();
})();
