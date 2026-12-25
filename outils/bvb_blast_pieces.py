#!/usr/bin/env python3
# Ball vs Ball : le blaster du Blast (coque blanche, deux rails), découpé dans l'image de Gemini (1024 x 1024, fond transparent, tourné vers la droite).
# Range blaster0 à blaster3 (la pierre à la couleur du joueur, barre d'énergie éteinte) et barre (la barre rose seule) dans jeux/ball-vs-ball/sprites/blast/.
# Usage : python3 outils/bvb_blast_pieces.py blaster_gemini.webp   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "blast"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
im = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32); c, a = im[..., :3], im[..., 3] / 255; H, W = a.shape; assert a[3, 3] < .05, "il faut un fond transparent"
# les griffes sont dessinées pour une bille bien plus petite : on ouvre leur courbe pour qu'elles épousent la vraie (rayon 48) ; le corps du blaster ne bouge pas
y, x = np.mgrid[0:H, 0:W].astype(np.float32); d = np.abs(y - 511.5); R0, R1, X0 = 235., 48.2 * 15.6, 166.
ecart = np.where(d < 182, np.sqrt(R1 ** 2 - np.minimum(d, 182) ** 2) - R1 - np.sqrt(R0 ** 2 - np.minimum(d, 182) ** 2) + R0, 63.8 - (d - 182) * .27); src = x.copy()
for _ in range(12): t = np.clip((src - 110) / 225, 0, 1); src = x - ecart * (1 - t * t * (3 - 2 * t))
q = cv2.remap(np.dstack([c * a[..., None], a * 255]), src, y, cv2.INTER_CUBIC).clip(0, 255); a = q[..., 3] / 255; c = np.clip(q[..., :3] / np.maximum(a, 1e-3)[..., None], 0, 255)
flou = lambda m, s: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s); grand = lambda m: (lambda q: (q[1] == 1 + np.argmax(q[2][1:, 4])).astype(np.uint8))(cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=4))
plein = grand(a > .5); a = a * cv2.dilate(plein, np.ones((5, 5), np.uint8)); q = cv2.erode((a > .97).astype(np.uint8), np.ones((3, 3), np.uint8)); c = c.copy()   # sans les poussières ; le bord prend la couleur de l'intérieur
for _ in range(7):
    n = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c * q[..., None], (3, 3)) / np.maximum(w, 1e-3)[..., None]; z = (n > 0) & (q == 0); c[z] = v[z]; q = n
r, g, b = c[..., 0], c[..., 1], c[..., 2]
pierre = cv2.morphologyEx(grand((b - r > 70) & (plein > 0)), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); pierre = flou(cv2.dilate(pierre, np.ones((3, 3), np.uint8)), 1.); rose = cv2.morphologyEx(grand((r - g > 110) & (plein > 0)), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); rose = flou(cv2.dilate(rose, np.ones((3, 3), np.uint8)), 1.)
lum = c @ np.array([.3, .5, .2], np.float32); norme = lambda m: (lambda p, q: np.clip((lum - p) / max(q - p, 1), 0, 1))(*np.percentile(lum[m > .9], [1, 99.5])); K = 9 / 15.6   # 9 pixels par unité dans le jeu ; 15,6 pixels par unité sur l'image
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
def sauver(nom, col, al): p = cv2.resize(np.dstack([col * al[..., None], al * 255]).astype(np.float32), (round(W * K), round(H * K)), interpolation=cv2.INTER_AREA); w = np.maximum(p[..., 3:] / 255, 1e-3); Image.fromarray(np.dstack([p[..., :3] / w, p[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=93, alpha_quality=96, method=6); print(nom, p.shape)
reflet = np.clip((r - g - 6) / 30, 0, 1) * (rose < .5); base = c + (np.dstack([lum * .97, lum, lum * 1.05]) - c) * reflet[..., None]   # sans la lueur rose peinte sur les rails : le jeu l'ajoute seulement quand la barre est chargée
base = base * (1 - rose[..., None]) + rampe(norme(rose), ((44, 34, 48), (74, 52, 70), (112, 84, 104))) * rose[..., None]
for p in range(4): sauver(f"blaster{p}", base * (1 - pierre[..., None]) + rampe(norme(pierre) * .92 + .04, JOUEURS[p]) * pierre[..., None], a)
sauver("barre", c, a * rose); v, u = np.nonzero(rose > .5); print("barre", u.min(), u.max(), v.min(), v.max(), "silhouette", *[(t.min(), t.max()) for t in np.nonzero(plein)[::-1]], "contact", np.nonzero(plein[512])[0].min())
