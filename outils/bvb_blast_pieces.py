#!/usr/bin/env python3
# Ball vs Ball : le blaster du Blast. Deux images de Gemini au même repère (1024 x 1024, tourné vers la droite) : le blaster seul sur fond transparent,
# et le même accroché à une bille rouge sur fond blanc, dont on ne garde que la base et ses deux griffes.
# Range blaster0 à blaster3 (la pierre à la couleur du joueur, barre éteinte), barre (la barre rose seule) et ombre (sous les griffes) dans jeux/ball-vs-ball/sprites/blast/.
# Usage : python3 outils/bvb_blast_pieces.py blaster.webp blaster_accroche.webp   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "blast"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
OX, H, W, K = 0, 1024, 980, 9 / 15.6   # 15,6 pixels par unité, 9 dans le jeu
el = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n)); flou = lambda m, s: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)
grand = lambda m: (lambda q: (q[1] == 1 + np.argmax(q[2][1:, 4])).astype(np.uint8))(cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=4))
def etendre(c, q, n):   # la couleur de l'intérieur déborde de n pixels
    c, q = c.copy(), q.astype(np.uint8)
    for _ in range(n): g = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c * q[..., None], (3, 3)) / np.maximum(w, 1e-3)[..., None]; z = (g > 0) & (q == 0); c[z] = v[z]; q = g
    return c
# --- le blaster
im = np.zeros((H, W, 4), np.float32); im[:, OX:OX + 980] = np.array(Image.open(sys.argv[1]).convert("RGBA"))[:, :980]; c, a = im[..., :3], im[..., 3] / 255
plein = grand(a > .5); a = a * cv2.dilate(plein, np.ones((5, 5), np.uint8)); c = etendre(c, cv2.erode((a > .97).astype(np.uint8), np.ones((3, 3), np.uint8)), 7)
# --- l'accroche : ni le rouge de la bille, ni le blanc du fond (la coque s'en sépare par ses bords gris)
g = np.array(Image.open(sys.argv[2]).convert("RGB")).astype(np.float32)[:, :W]; y, x = np.mgrid[0:H, 0:W].astype(np.float32); rouge = (g[..., 0] - g[..., 1] > 42).astype(np.uint8)
m = cv2.morphologyEx(((g.min(2) < 248) | (rouge > 0)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)); t = np.pad(1 - m, ((1, 1), (0, 1)), constant_values=1); _, l = cv2.connectedComponents(t.astype(np.uint8), connectivity=4); fond = (l == l[0, -1])[1:-1, :-1]
objet = grand((~fond) & (rouge == 0) & (x < 330)); objet = cv2.morphologyEx(cv2.morphologyEx(objet, cv2.MORPH_CLOSE, el(9)), cv2.MORPH_OPEN, el(9)); objet = (flou(cv2.dilate(objet, el(3)), 5.5) > .5).astype(np.uint8)
base = etendre(g, cv2.erode(objet, el(9)), 9); teinte = np.clip((base[..., 0] - base[..., 1] - 4) / 20, 0, 1)[..., None] * (x < 292)[..., None]; gris = base @ np.array([.3, .5, .2], np.float32); base = base + (np.dstack([gris * .97, gris, gris * 1.04]) - base) * teinte   # sans le reflet rouge de la bille
aile = flou(cv2.erode(objet, np.ones((3, 3), np.uint8)), 1.)
# --- assemblage : l'accroche à gauche, le blaster net à droite
k = np.clip((x - 312) / 6, 0, 1); a2 = aile * (1 - k) + a * k; c = (base * (aile * (1 - k))[..., None] + c * (a * k)[..., None]) / np.maximum(a2, 1e-3)[..., None]; a = a2; c = c.clip(0, 255)
r, g, b = c[..., 0], c[..., 1], c[..., 2]; plein = a > .5
pierre = cv2.morphologyEx(grand((b - r > 70) & plein), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); pierre = flou(cv2.dilate(pierre, np.ones((3, 3), np.uint8)), 1.); rose = cv2.morphologyEx(grand((r - g > 110) & plein), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); rose = flou(cv2.dilate(rose, np.ones((3, 3), np.uint8)), 1.)
lum = c @ np.array([.3, .5, .2], np.float32); norme = lambda m: (lambda p, q: np.clip((lum - p) / max(q - p, 1), 0, 1))(*np.percentile(lum[m > .9], [1, 99.5]))
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
def sauver(nom, col, al): p = cv2.resize(np.dstack([col * al[..., None], al * 255]).astype(np.float32), (round(W * K), round(H * K)), interpolation=cv2.INTER_AREA); w = np.maximum(p[..., 3:] / 255, 1e-3); Image.fromarray(np.dstack([p[..., :3] / w, p[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=93, alpha_quality=96, method=6); print(nom, p.shape)
reflet = np.clip((r - g - 6) / 30, 0, 1) * (rose < .5); base = c + (np.dstack([lum * .97, lum, lum * 1.05]) - c) * reflet[..., None]   # sans la lueur rose peinte sur les rails ni le reflet de la bille rouge
base = base * (1 - rose[..., None]) + rampe(norme(rose), ((44, 34, 48), (74, 52, 70), (112, 84, 104))) * rose[..., None]
for p in range(4): sauver(f"blaster{p}", base * (1 - pierre[..., None]) + rampe(norme(pierre) * .92 + .04, JOUEURS[p]) * pierre[..., None], a)
sauver("barre", c, a * rose); sauver("ombre", np.full(c.shape, 255.), flou(a * (x < 300), 12)); v, u = np.nonzero(rose > .5); w = np.nonzero(plein); print("barre", u.min(), u.max(), "x", w[1].min(), w[1].max(), "y", w[0].min(), w[0].max(), "bord intérieur", np.nonzero(plein[512])[0].min())
