#!/usr/bin/env python3
# Ball vs Ball : l'accroche du Prisonnier (planche de 1024 x 1024 sur fond blanc) : plaque d'acier courbée sur la bille (rayon 48), anneau et chape à la couleur du joueur.
# Range attache{joueur}.webp (l'accroche entière, sous les billes) et plaque{joueur}.webp (la partie de la plaque qui mord sur la bille, avec son ombre, dessinée par-dessus) dans jeux/ball-vs-ball/sprites/prisonnier/.
# Cadre des deux images : de R0 à R1 vers l'extérieur, plus ou moins DEMI le long du bord, en unités du jeu. Usage : python3 outils/bvb_prisonnier_plaque.py accroche.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "prisonnier")
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
R0, R1, DEMI, PPU, SUR = 36, 80, 22, 13, 2
U, DEDANS, BORD_X, CY = 22, 42.4, 165, 512   # U : pixels de la planche par unité ; DEDANS : jusqu'où la plaque entre sur la bille (les PV restent libres)
z = np.array(Image.open(sys.argv[1]).convert("RGB")).astype(np.float32); assert z.shape[:2] == (1024, 1024)
n, lab, st, _ = cv2.connectedComponentsWithStats((z.min(2) > 244).astype(np.uint8), connectivity=4); fond = np.isin(lab, [i for i in range(1, n) if st[i, 4] > 600]).astype(np.uint8)
al = cv2.GaussianBlur((1 - cv2.dilate(fond, np.ones((3, 3), np.uint8))).astype(np.float32), (0, 0), 1)
q = cv2.erode(1 - fond, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))); c = z * q[..., None]   # le liseré blanc disparaît sous la couleur de l'intérieur
for _ in range(9): d = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c, (3, 3)) / np.maximum(w, 1e-3)[..., None]; k = (d > 0) & (q == 0); c[k] = v[k]; q = d
r, g, b = c[..., 0], c[..., 1], c[..., 2]; m = cv2.GaussianBlur(np.clip((r - np.maximum(g, b) - 24) / 34, 0, 1), (0, 0), .8); lum = c @ np.array([.4, .45, .15], np.float32); s = (m > .9) & (al > .95); p0, p1 = np.percentile(lum[s], [1, 99.7]); ton = np.clip((lum - p0) / (p1 - p0), 0, 1) * .84 + .1
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
K = PPU * SUR; Y, X = np.mgrid[0:2 * DEMI * K, 0:(R1 - R0) * K].astype(np.float32); X = R0 + (X + .5) / K; Y = -DEMI + (Y + .5) / K; ray = np.hypot(X, Y)
ix, iy = BORD_X + (X - DEDANS) * U, CY + Y * U
def poser(im): return np.clip(cv2.remap(im.astype(np.float32), ix, iy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0), 0, 255)
def ecrire(nom, coul, a): t = cv2.resize(np.dstack([coul * a[..., None], a * 255]).astype(np.float32), None, fx=1 / SUR, fy=1 / SUR, interpolation=cv2.INTER_AREA); v = np.maximum(t[..., 3:] / 255, 1e-3); Image.fromarray(np.dstack([t[..., :3] / v, t[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=93, alpha_quality=96, method=6)
a = poser(al); dist = cv2.distanceTransform((a < .5).astype(np.uint8), cv2.DIST_L2, 5) / K
ombre = np.exp(-(dist / 1.5) ** 2) * .55 * np.clip((48 - ray) * K / 2, 0, 1); dessus = np.clip((48.7 - ray) * 3, 0, 1)
for j in range(4):
    o = poser(c * (1 - m[..., None]) + rampe(ton, JOUEURS[j]) * m[..., None]); ecrire("attache" + str(j), o, a)
    h = a * dessus; t = h + ombre * (1 - a); ecrire("plaque" + str(j), (o * h[..., None] + np.array([10, 8, 24], np.float32) * (ombre * (1 - a))[..., None]) / np.maximum(t, 1e-3)[..., None], t)
print("cadre", R0, R1, DEMI)
