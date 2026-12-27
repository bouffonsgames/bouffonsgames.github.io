#!/usr/bin/env python3
# Ball vs Ball : la plaque vissée du Prisonnier (planche de 1024 x 1024, fond transparent ou blanc). Elle est redressée puis courbée pour épouser le bord de la bille (rayon 48).
# Range plaque{joueur}.webp (la plaque, avec son ombre sur la bille) et oeillet.webp (la pièce percée, posée par-dessus le premier maillon) dans jeux/ball-vs-ball/sprites/prisonnier/.
# Cadre des deux images : de R0 à R1 vers l'extérieur, plus ou moins DEMI le long du bord, en unités du jeu. Usage : python3 outils/bvb_prisonnier_plaque.py plaque.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "prisonnier")
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
R0, R1, DEMI, PPU, SUR = 32, 62, 24, 12, 2
RAYON, DEDANS, EX, EY = 48, 42.4, .0375, .054   # DEDANS : jusqu'où la plaque entre sur la bille (les PV restent libres) ; EX, EY : unités par pixel de la planche, en épaisseur et en longueur
z = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32); assert z.shape[:2] == (1024, 1024)
if z[2, 2, 3] > 9:   # fond blanc : on le rend transparent depuis les bords
    m = np.zeros((1026, 1026), np.uint8); f = (z[..., :3].min(2) > 246).astype(np.uint8); g = f.copy(); cv2.floodFill(g, m, (0, 0), 2); z[..., 3] = np.where(g == 2, 0, 255)
q = cv2.erode((z[..., 3] > 250).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))); c = z[..., :3] * q[..., None]   # le contour foncé disparaît sous la couleur de l'intérieur
for _ in range(9): d = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c, (3, 3)) / np.maximum(w, 1e-3)[..., None]; n = (d > 0) & (q == 0); c[n] = v[n]; q = d
r, g, b = c[..., 0], c[..., 1], c[..., 2]; m = cv2.GaussianBlur(np.clip((r - np.maximum(g, b) - 24) / 34, 0, 1), (0, 0), 1); lum = c @ np.array([.4, .45, .15], np.float32); s = (m > .9) & (z[..., 3] > 250); p0, p1 = np.percentile(lum[s], [2, 99.5]); ton = np.clip((lum - p0) / (p1 - p0), 0, 1) * .84 + .06
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
acier = np.clip(c * 1.16 + 10, 0, 255); al = cv2.GaussianBlur(z[..., 3], (0, 0), 1)
K = PPU * SUR; H, W = 2 * DEMI * K, (R1 - R0) * K; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X = R0 + (X + .5) / K; Y = -DEMI + (Y + .5) / K; ray = np.hypot(X, Y); arc = np.arctan2(Y, X) * 50
dy = arc / EY; courbe = 440 - np.sqrt(np.maximum(440 ** 2 - dy ** 2, 1))   # la planche est déjà courbée (rayon 440 pixels) : on l'enlève
def poser(im, ix, iy): return np.clip(cv2.remap(im, ix.astype(np.float32), iy.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0), 0, 255)
def ecrire(nom, coul, a): t = cv2.resize(np.dstack([coul * a[..., None], a * 255]).astype(np.float32), None, fx=1 / SUR, fy=1 / SUR, interpolation=cv2.INTER_AREA); v = np.maximum(t[..., 3:] / 255, 1e-3); Image.fromarray(np.dstack([t[..., :3] / v, t[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=93, alpha_quality=96, method=6)
ix, iy = 362 + (ray - DEDANS) / EX - courbe, 510 + dy; a = poser(al, ix, iy) / 255
bille = np.clip((RAYON - ray) * K, 0, 1); ombre = np.clip(cv2.GaussianBlur(cv2.dilate(a, np.ones((K, K), np.uint8)), (0, 0), .8 * K), 0, 1) * .62 * bille   # un creux sombre autour : elle est enfoncée dans la bille
for j in range(4):
    o = poser(acier * (1 - m[..., None]) + rampe(ton, JOUEURS[j]) * m[..., None], ix, iy); t = a + ombre * (1 - a); ecrire("plaque" + str(j), (o * a[..., None] + np.array([10, 8, 24], np.float32) * (ombre * (1 - a))[..., None]) / np.maximum(t, 1e-3)[..., None], t)
P = np.zeros((1024, 1024), np.uint8); cv2.fillPoly(P, [np.array([(540, 447), (618, 447), (642, 468), (684, 476), (691, 492), (691, 548), (678, 563), (642, 572), (616, 592), (540, 594)])], 255); P = cv2.GaussianBlur(P.astype(np.float32), (0, 0), 1.2)
ecrire("oeillet", poser(acier, 535 + (X - 48.4) / .052, 519 + Y / .052), poser(P, 535 + (X - 48.4) / .052, 519 + Y / .052) / 255)
print("cadre", R0, R1, DEMI)
