#!/usr/bin/env python3
# Ball vs Ball : le blaster du Blast. Deux images de Gemini : le blaster (1024 x 1024, fond transparent) et son accroche (393 x 355, blaster posé sur une bille rouge),
# dont on ne garde que la base et ses deux griffes, sans les traits de contour. Fond transparent, tourné vers la droite.
# Range blaster0 à blaster3 (la pierre à la couleur du joueur, barre éteinte), barre (la barre rose seule) et ombre (sous les griffes) dans jeux/ball-vs-ball/sprites/blast/.
# Usage : python3 outils/bvb_blast_pieces.py blaster.webp accroche.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "blast"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
OX, H, W, K = 120, 1024, 1100, 9 / 16.5   # toile de travail : le blaster décalé de 120 pixels ; 16,5 pixels par unité, 9 dans le jeu
el = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n)); flou = lambda m, s: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)
grand = lambda m: (lambda q: (q[1] == 1 + np.argmax(q[2][1:, 4])).astype(np.uint8))(cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=4))
def etendre(c, q, n):   # la couleur de l'intérieur déborde de n pixels
    c, q = c.copy(), q.astype(np.uint8)
    for _ in range(n): g = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c * q[..., None], (3, 3)) / np.maximum(w, 1e-3)[..., None]; z = (g > 0) & (q == 0); c[z] = v[z]; q = g
    return c
# --- le blaster
im = np.zeros((H, W, 4), np.float32); im[:, OX:OX + 980] = np.array(Image.open(sys.argv[1]).convert("RGBA"))[:, :980]; c, a = im[..., :3], im[..., 3] / 255
plein = grand(a > .5); a = a * cv2.dilate(plein, np.ones((5, 5), np.uint8)); c = etendre(c, cv2.erode((a > .97).astype(np.uint8), np.ones((3, 3), np.uint8)), 7)
# --- l'accroche, agrandie 3,2 fois et posée sur le même repère (centre de la pierre sur centre de la pierre)
g = np.array(Image.open(sys.argv[2]).convert("RGB")).astype(np.uint8); g = cv2.bilateralFilter(g, 5, 14, 2).astype(np.float32); E = 3.2; y, x = np.mgrid[0:H, 0:W].astype(np.float32)
g = cv2.remap(g, 208.7 + (x - OX - 382) / E, 198.4 + (y - 512) / E, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 255); lum = g.mean(2); sat = g.max(2) - g.min(2); zone = (x < OX + 300) & (np.abs(y - 512) < 440)
fond = cv2.dilate(((lum > 246)).astype(np.uint8), np.ones((3, 3), np.uint8)); _, l, st, _ = cv2.connectedComponentsWithStats(fond); fond = np.isin(l, [i for i in range(1, len(st)) if st[i, 4] > 6000])
clair = (lum > 148) & (sat < 46) & ~fond & zone; clair = cv2.morphologyEx(clair.astype(np.uint8), cv2.MORPH_OPEN, el(7)); _, l, st, _ = cv2.connectedComponentsWithStats(clair); clair = np.isin(l, [i for i in range(1, len(st)) if st[i, 4] > 2500]).astype(np.uint8)
sombre = cv2.morphologyEx(((lum < 112) & (sat < 46) & zone).astype(np.uint8), cv2.MORPH_OPEN, el(13))   # les grosses pièces foncées restent, les traits fins disparaissent
coque = cv2.morphologyEx(clair, cv2.MORPH_CLOSE, el(9)) & (1 - sombre); coque = cv2.dilate(coque, el(5)) & (1 - cv2.erode(sombre, el(5)))
# pièces foncées : derrière la coque à droite, on bouche les trous ; sous les griffes, le patin est redessiné (la griffe elle-même, décalée vers la bille)
droite = cv2.morphologyEx(sombre * (x > OX + 85).astype(np.uint8), cv2.MORPH_CLOSE, el(33)); griffe = coque * ((x < OX + 78) & (np.abs(y - 512) > 150)).astype(np.uint8); patin = np.zeros_like(griffe)
for sg in (-1, 1):
    m = griffe * ((y - 512) * sg > 0).astype(np.uint8)
    for q in range(1, 9): patin |= cv2.warpAffine(m, np.float32([[1, 0, -1.9 * q], [0, 1, -sg * 1.7 * q]]), (W, H))
patin = (flou(patin, 3) > .5).astype(np.uint8) & (x < OX + 100).astype(np.uint8); sombre = droite | patin; coque = coque & (1 - cv2.erode(droite, el(5))); objet = cv2.morphologyEx(coque | sombre, cv2.MORPH_CLOSE, el(7)); objet = (flou(objet, 2.2) > .5).astype(np.uint8)
cc = etendre(g, cv2.erode(clair, el(7)), 16); n = np.clip((y - 120) / 780, 0, 1)[..., None]; net = cv2.erode(((lum < 112) & (sat < 30)).astype(np.uint8) * droite, el(7)).astype(np.float32); lisse = flou(net, 9)[..., None]; cs = np.stack([flou(g[..., i] * net, 9) for i in range(3)], -1) / np.maximum(lisse, 1e-3); cs = np.where((lisse > .02) & (patin[..., None] == 0), cs, np.array([82, 92, 108]) * (1 - n) + np.array([46, 53, 66]) * n); t = flou(coque, 1.3)[..., None]; base = cc * t + cs * (1 - t); base = cv2.bilateralFilter(base.astype(np.float32), 9, 16, 4)
aile = flou(cv2.erode(objet, np.ones((3, 3), np.uint8)), 1.1) * (x < OX + 300)
# --- assemblage : l'accroche à gauche, le blaster net à droite
k = np.clip((x - OX - 288) / 6, 0, 1); a2 = aile * (1 - k) + a * k; c = (base * (aile * (1 - k))[..., None] + c * (a * k)[..., None]) / np.maximum(a2, 1e-3)[..., None]; a = a2; c = c.clip(0, 255)
r, g, b = c[..., 0], c[..., 1], c[..., 2]; plein = a > .5
pierre = cv2.morphologyEx(grand((b - r > 70) & plein), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); pierre = flou(cv2.dilate(pierre, np.ones((3, 3), np.uint8)), 1.); rose = cv2.morphologyEx(grand((r - g > 110) & plein), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); rose = flou(cv2.dilate(rose, np.ones((3, 3), np.uint8)), 1.)
lum = c @ np.array([.3, .5, .2], np.float32); norme = lambda m: (lambda p, q: np.clip((lum - p) / max(q - p, 1), 0, 1))(*np.percentile(lum[m > .9], [1, 99.5]))
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
def sauver(nom, col, al): p = cv2.resize(np.dstack([col * al[..., None], al * 255]).astype(np.float32), (round(W * K), round(H * K)), interpolation=cv2.INTER_AREA); w = np.maximum(p[..., 3:] / 255, 1e-3); Image.fromarray(np.dstack([p[..., :3] / w, p[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=93, alpha_quality=96, method=6); print(nom, p.shape)
reflet = np.clip((r - g - 6) / 30, 0, 1) * (rose < .5); base = c + (np.dstack([lum * .97, lum, lum * 1.05]) - c) * reflet[..., None]   # sans la lueur rose peinte sur les rails ni le reflet de la bille rouge
base = base * (1 - rose[..., None]) + rampe(norme(rose), ((44, 34, 48), (74, 52, 70), (112, 84, 104))) * rose[..., None]
for p in range(4): sauver(f"blaster{p}", base * (1 - pierre[..., None]) + rampe(norme(pierre) * .92 + .04, JOUEURS[p]) * pierre[..., None], a)
sauver("barre", c, a * rose); sauver("ombre", np.full(c.shape, 255.), flou(a * (x < OX + 300), 14)); v, u = np.nonzero(rose > .5); w = np.nonzero(plein); print("barre", u.min(), u.max(), "x", w[1].min(), w[1].max(), "y", w[0].min(), w[0].max(), "bord intérieur", np.nonzero(plein[512])[0].min())
