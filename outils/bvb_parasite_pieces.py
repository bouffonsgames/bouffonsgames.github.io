#!/usr/bin/env python3
# Ball vs Ball : la larve du Parasite, découpée dans l'image de Gemini (1152 x 864, de profil, tête à droite) et animée.
# Range larve.webp dans jeux/ball-vs-ball/sprites/parasite/ : 8 images de la larve qui rampe, côte à côte (36 x 24 unités chacune, pieds à y = 21).
# Usage : python3 outils/bvb_parasite_pieces.py larve_gemini.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "parasite"); os.makedirs(ICI, exist_ok=True)
K, SS = 10, 2; doux = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1)); el = lambda q: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (q, q))
im = np.array(Image.open(sys.argv[1]).convert("RGB")).astype(np.float32); m = (im[..., 0] - im[..., 2] > 0).astype(np.uint8); _, l, st, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(m, cv2.MORPH_OPEN, el(5))); m = (l == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
plein = np.zeros_like(m); c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(plein, c, -1, 1, -1)   # yeux et dents compris
dur = cv2.erode(plein, el(5)); C = im.copy(); q = dur.copy()   # le bord mélangé au fond bleu est remplacé par la couleur de l'intérieur
for _ in range(14):
    g = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(C * q[..., None], (3, 3)) / np.maximum(w, 1e-3)[..., None]; z = (g > 0) & (q == 0); C[z] = v[z]; q = g
A = cv2.GaussianBlur(cv2.erode(plein, el(3)).astype(np.float32), (0, 0), 1.2); v, u = np.nonzero(plein); x0, x1, y1 = u.min(), u.max(), v.max(); E = (x1 - x0) / 29   # la larve mesure 29 unités
n = K * SS; Y, X = np.mgrid[0:24 * n, 0:36 * n].astype(np.float32); X, Y = (X + .5) / n, (Y + .5) / n; L = []
PATTES = [((p - x0) / E + 3.5) for p in (406, 533, 673)]
for f in range(8):
    ph = f / 8 * 2 * np.pi; o = ph - .3 * np.minimum(X, 21); haut = doux((21 - Y) / 9)   # une vague court de la queue à la tête ; la tête bouge d'un bloc
    dx = .75 * np.cos(o); dy = -1.25 * (.5 + .5 * np.sin(o)) * haut
    for i, p in enumerate(PATTES): dy = dy - .95 * max(0, np.sin(ph - i * 2.1)) * np.exp(-((X - p) / 1.7) ** 2) * doux((Y - 15.5) / 3)   # chaque patte se lève à son tour
    sx, sy = (x0 + (X - dx - 3.5) * E).astype(np.float32), (y1 + (Y - dy - 21) * E).astype(np.float32); a = cv2.remap(A, sx, sy, cv2.INTER_LINEAR); c = cv2.remap(C, sx, sy, cv2.INTER_LINEAR)
    p = cv2.resize(np.dstack([c * a[..., None], a * 255]), (36 * K, 24 * K), interpolation=cv2.INTER_AREA); a = p[..., 3:] / 255; L.append(np.dstack([p[..., :3] / np.maximum(a, 1e-3), p[..., 3]]).round().clip(0, 255).astype(np.uint8))
Image.fromarray(np.hstack(L), "RGBA").save(os.path.join(ICI, "larve.webp"), quality=92, alpha_quality=95, method=6)
