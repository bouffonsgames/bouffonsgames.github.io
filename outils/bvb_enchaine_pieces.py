#!/usr/bin/env python3
# Ball vs Ball : la bille enchaînée (Prisonnier niveau 3), assemblée avec les pièces de la planche de Gemini (864 x 1152) : le cadenas seul et une chaîne avec son attache.
# On n'utilise pas le grand dessin, où la bille est déjà peinte. Quatre chaînes en diagonale, le cadenas par-dessus, une ombre douce dessous ; le rouge prend la couleur du joueur.
# Range lien{joueur}.webp dans jeux/ball-vs-ball/sprites/prisonnier/ : carré de 112 unités, bille de rayon 48 au centre.
# Usage : python3 outils/bvb_enchaine_pieces.py planche.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "prisonnier")
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
COTE, PPU, TRAVAIL = 112, 7, 14   # unités ; pixels par unité du fichier ; pixels par unité pendant l'assemblage
im = Image.open(sys.argv[1]).convert("RGBA"); tout = np.array(im).astype(np.float32); print(im.size)
if tout[2, 2, 3] > 9: raise SystemExit("il faut la version à fond transparent")
def piece(x0, y0, x1, y1):
    z = tout[y0:y1, x0:x1].copy(); a = z[..., 3] / 255; q = cv2.erode((a > .97).astype(np.uint8), np.ones((3, 3), np.uint8)); c = z[..., :3] * q[..., None]
    for _ in range(5): d = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c, (3, 3)) / np.maximum(w, 1e-3)[..., None]; n = (d > 0) & (q == 0); c[n] = v[n]; q = d
    return np.dstack([c * a[..., None], z[..., 3]]).astype(np.float32)   # couleurs prémultipliées
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
N = COTE * TRAVAIL; U = 48 * TRAVAIL / 313   # 313 : rayon de la bille sur la planche
def poser(fond, z, cx, cy, e, ang, X, Y):   # le point (cx, cy) de la pièce va en (X, Y), agrandi de e, tourné de ang
    c, s = np.cos(ang) * e, np.sin(ang) * e; M = np.float32([[c, -s, X - c * cx + s * cy], [s, c, Y - s * cx - c * cy]]); p = np.clip(cv2.warpAffine(z, M, (N, N), flags=cv2.INTER_AREA if e < 1 else cv2.INTER_CUBIC), 0, 255); return p + fond * (1 - p[..., 3:] / 255)
chaine, cadenas = piece(364, 860, 815, 1046), piece(66, 784, 328, 1106); F = np.zeros((N, N, 4), np.float32); m = N / 2
for k in (3, 1, 5, 7):   # le bord de l'attache dépasse un peu de la bille
    a = k * np.pi / 4; R = 350 * U; F = poser(F, chaine, 805 - 364, 953 - 860, .76 * U, a, m + np.cos(a) * R, m + np.sin(a) * R)
F = poser(F, cadenas, 196.5 - 66, 987 - 784, .95 * U, 0, m, m + 6 * U)
al = F[..., 3] / 255; c = F[..., :3] / np.maximum(al, 1e-3)[..., None]; r, g, b = c[..., 0], c[..., 1], c[..., 2]
rouge = cv2.GaussianBlur(np.clip((r - np.maximum(g, b) - 24) / 36, 0, 1), (0, 0), 1.2); lum = c @ np.array([.4, .45, .15], np.float32); s = (rouge > .9) & (al > .9); p0, p1 = np.percentile(lum[s], [1, 99.6]); ton = np.clip((lum - p0) / (p1 - p0), 0, 1) * .84 + .04
acier = np.clip(c * 1.14 + 8, 0, 255)   # un peu plus clair : même acier que la chaîne du jeu
Y, X = np.mgrid[0:N, 0:N].astype(np.float32); bille = np.clip(48 * TRAVAIL - np.hypot(X - m, Y - m), 0, 1)
ombre = cv2.GaussianBlur(np.roll(np.roll(al, int(2.2 * TRAVAIL), 0), int(.8 * TRAVAIL), 1), (0, 0), 1.7 * TRAVAIL) * .42 * bille
for j in range(4):
    o = (acier * (1 - rouge[..., None]) + rampe(ton, JOUEURS[j]) * rouge[..., None]) * al[..., None]; q = ombre * (1 - al); t = np.dstack([o + np.array([8, 12, 34], np.float32) * q[..., None], (al + q) * 255]).astype(np.float32)
    t = cv2.resize(t, (COTE * PPU, COTE * PPU), interpolation=cv2.INTER_AREA); v = np.maximum(t[..., 3:] / 255, 1e-3)
    Image.fromarray(np.dstack([t[..., :3] / v, t[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, f"lien{j}.webp"), quality=92, alpha_quality=95, method=6)
