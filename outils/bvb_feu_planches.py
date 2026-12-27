#!/usr/bin/env python3
# Ball vs Ball : fabrique les films du feu (jeux/ball-vs-ball/sprites/feu/), joués par feu.js. Les flammes sont calculées ici par un shader, une fois pour toutes : le jeu n'a plus besoin de la carte graphique.
# jet0.webp, jet1.webp : le souffle, 40 images (8 x 5) sur 0,8 s, longueur 290, rayon de bille 48. mur.webp : un mur en feu de 360 unités avec ses deux bouts (marge 12), 30 images (4 x 8) en boucle d'une seconde.
# Usage : python3 outils/bvb_feu_planches.py   (playwright avec Chrome, numpy, pillow)
import base64, io, os
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "feu")
PAGE = r"""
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

  const NOMS = ["uCoin", "uRes", "uTaille", "uMode", "uTemps", "uGraine", "uA", "uB"], U = {}, toile = document.createElement("canvas"), gl = toile.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }), pr = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, SHADER]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); gl.attachShader(pr, s); }
  gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr); gl.useProgram(pr); for (const n of NOMS) U[n] = gl.getUniformLocation(pr, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  window.rendre = (pw, ph, lw, lh, mode, temps, graine, a, b) => { if (toile.width !== pw || toile.height !== ph) { toile.width = pw; toile.height = ph; } gl.viewport(0, 0, pw, ph); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(U.uCoin, 0, 0); gl.uniform2f(U.uRes, pw, ph); gl.uniform2f(U.uTaille, lw, lh); gl.uniform1f(U.uMode, mode); gl.uniform1f(U.uTemps, temps); gl.uniform1f(U.uGraine, graine); gl.uniform4f(U.uA, ...a); gl.uniform4f(U.uB, ...b); gl.drawArrays(gl.TRIANGLES, 0, 3); const o = new Uint8Array(pw * ph * 4); gl.readPixels(0, 0, pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, o); let t = ""; for (let i = 0; i < o.length; i += 32768) t += String.fromCharCode.apply(null, o.subarray(i, i + 32768)); return btoa(t); };
"""
lis = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
SUR = 2   # calculé deux fois plus fin, puis réduit
with sync_playwright() as pw:
    nav = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); pg = nav.new_page(); pg.goto("about:blank"); pg.evaluate("(s) => { (0, eval)('(() => {' + s + '})()'); }", PAGE)
    def image(l, h, *r):   # alpha prémultiplié, en nombres à virgule, réduit
        o = np.frombuffer(base64.b64decode(pg.evaluate("(r) => rendre(...r)", [l * SUR, h * SUR, *r])), np.uint8).reshape(h * SUR, l * SUR, 4)[::-1].astype(np.float32); return o.reshape(h, SUR, l, SUR, 4).mean((1, 3))
    def ranger(nom, ims, cols):
        h, l = ims[0].shape[:2]; lig = -(-len(ims) // cols); W = np.zeros((h * lig, l * cols, 4), np.float32)
        for k, i in enumerate(ims): W[k // cols * h:(k // cols + 1) * h, k % cols * l:(k % cols + 1) * l] = i
        W = np.minimum(W * 1.3, 255)   # l'éclat : comme si la flamme était posée une deuxième fois à 30 %, en additif
        a = np.maximum(W[..., 3:] / 255, 1e-3); W[..., :3] = np.clip(W[..., :3] / a, 0, 255); Image.fromarray(W.round().astype(np.uint8), "RGBA").save(os.path.join(ICI, nom), quality=74, alpha_quality=80, method=6); print(nom, W.shape, os.path.getsize(os.path.join(ICI, nom)) // 1024, "Ko")
    L, V, PENTE = 290, 1400, 0.30934
    for v, g in enumerate((11.3, 37.9)):
        ims = []
        for k in range(40):
            age = (k + .6) / 40 * .8; ims.append(image(432, 344, 360, 286.7, 0, 3 + age + v, g, [L, min(L + 26, 8 + V * age), 1 + (age - .3) * V * .72 if age > .3 else 0, lis(.38, .8, age)], [48, PENTE, 1, 0]))
        ranger("jet%d.webp" % v, ims, 8)
    N, D = 30, 1 / 30; ims = []
    for k in range(N):   # boucle : la fin se fond dans le début
        m = lis(0, 1, max(0, k - (N - 9)) / 9); i = image(460, 114, 384, 95, 1, 5 + k * D, 7.7, [180, 50, 1, 0], [0, 0, 0, 0]); ims.append(i if m == 0 else i * (1 - m) + image(460, 114, 384, 95, 1, 5 + (k - N) * D, 7.7, [180, 50, 1, 0], [0, 0, 0, 0]) * m)
    ranger("mur.webp", ims, 4); nav.close()
