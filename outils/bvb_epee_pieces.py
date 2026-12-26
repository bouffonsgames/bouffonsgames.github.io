#!/usr/bin/env python3
# Ball vs Ball : les trois épées de l'Épée volante, découpées dans la planche de Gemini (une sous l'autre, pointe à droite, fond transparent).
# Le petit bord foncé disparaît sous la couleur de l'intérieur ; le rouge prend la couleur du joueur ; l'or et l'acier ne changent pas.
# Range epee{niveau}{joueur}.webp dans jeux/ball-vs-ball/sprites/epee/ : 8 pixels par unité, bout du pommeau à gauche, pointe à droite, sans marge.
# Usage : python3 outils/bvb_epee_pieces.py planche.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "epee"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
LONG = [21 + 48, 21 + 63, 21 + 63]   # garde + lame (REGLES.epee)
el = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n)); flou = lambda m, s: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)
def etendre(c, q, n):   # la couleur de l'intérieur déborde de n pixels
    c, q = c.copy(), q.astype(np.uint8)
    for _ in range(n): g = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c * q[..., None], (3, 3)) / np.maximum(w, 1e-3)[..., None]; z = (g > 0) & (q == 0); c[z] = v[z]; q = g
    return c
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
tout = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32); lignes = np.nonzero((tout[..., 3] > 128).sum(1) > 3)[0]; bandes = [b for b in np.split(lignes, np.nonzero(np.diff(lignes) > 12)[0] + 1) if len(b) > 60]; assert len(bandes) == 3
for niv, b in enumerate(bandes, 1):
    z = tout[b[0] - 12:b[-1] + 13]; al = z[..., 3] / 255; g = etendre(z[..., :3], cv2.erode((al > .98).astype(np.uint8), np.ones((3, 3), np.uint8)), 12)   # la couleur de l'intérieur remplace le bord
    gros = lambda q: cv2.resize(q, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC).astype(np.float32); g, al = np.clip(gros(g), 0, 255), np.clip(gros(al), 0, 1); o = (al > .5).astype(np.uint8); _, l, s, _ = cv2.connectedComponentsWithStats(o, connectivity=4); o = (l == 1 + np.argmax(s[1:, 4])).astype(np.uint8)
    c = etendre(g, cv2.erode(o, el(9)), 8); a = flou(cv2.erode(o, el(5)), 1.3); lum = c @ np.array([.4, .45, .15], np.float32)
    rouge = np.clip((np.minimum(c[..., 0] - c[..., 1], c[..., 0] - c[..., 2]) - 22) / 26, 0, 1) * np.clip(1 - (c[..., 1] - c[..., 2] - 22) / 16, 0, 1); rouge = flou(cv2.morphologyEx(rouge, cv2.MORPH_CLOSE, el(7)), .8); rouge[a < .02] = 0
    p, q = np.percentile(lum[rouge > .9], [2, 99.5]); ton = np.clip((lum - p) / (q - p), 0, 1) * .86 + .1
    reste = c + (np.dstack([lum * 1.0, lum * 1.02, lum * 1.06]) - c) * (np.clip((c[..., 0] - c[..., 2]) / 20, 0, 1) * np.clip(1 - np.abs(c[..., 1] - c[..., 2]) / 16, 0, 1) * (rouge < .5))[..., None]   # reflets roses sur l'acier
    ys, xs = np.nonzero(a > .5); x0, x1 = xs.min(), xs.max() + 1; cy = (ys.min() + ys.max() + 1) / 2; dh = int(np.ceil(max(cy - ys.min(), ys.max() + 1 - cy))) + 3; y0 = int(round(cy)) - dh; k = LONG[niv - 1] * 8 / (x1 - x0)
    P = lambda z: np.pad(z, ((12, 12),) + ((0, 0),) * (z.ndim - 1))[y0 + 12:y0 + 12 + 2 * dh, x0:x1]
    for j in range(4):
        r = reste * (1 - rouge[..., None]) + rampe(ton, JOUEURS[j]) * rouge[..., None]; z = cv2.resize(P(np.dstack([r * a[..., None], a * 255]).astype(np.float32)), None, fx=k, fy=k, interpolation=cv2.INTER_AREA); v = np.maximum(z[..., 3:] / 255, 1e-3)
        Image.fromarray(np.dstack([z[..., :3] / v, z[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, f"epee{niv}{j}.webp"), quality=93, alpha_quality=96, method=6)
    print("niveau", niv, z.shape, "demi-hauteur", z.shape[0] / 16)
