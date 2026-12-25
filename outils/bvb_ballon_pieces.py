#!/usr/bin/env python3
# Ball vs Ball : les trois nœuds du Ballon (un par niveau), découpés dans la planche de Gemini (1344 x 756, trois billes côte à côte), sans contour foncé, en mat.
# La couleur du caoutchouc n'est PAS gardée : le jeu peint le nœud avec la vraie peinture de la bille. On ne range que des calques, empilés de haut en bas dans noeud1 à noeud3 :
#   1. forme (avec un fondu sur le bord de la bille), 2. ombres des plis, 3. lumières des plis, 4. corde (en couleurs)
# Usage : python3 outils/bvb_ballon_pieces.py planche_gemini.png   (numpy, opencv-python, pillow)
import sys, os
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "ballon"); os.makedirs(ICI, exist_ok=True)
K, X0, Y0, LW, LH = 5, -52, 0, 104, 106   # fenêtre en unités (rayon de la bille = 48), repère : centre de la bille, nœud vers le bas
W, H = LW * K, LH * K
BAS = {1: 0, 2: 0, 3: 4}   # le nœud du niveau 3 est descendu un peu : sa corde laisse les PV lisibles
BILLES = {1: (256.5, 304.5, 163.5), 2: (672, 304.5, 163), 3: (1087, 304.5, 164)}   # centre et rayon de chaque bille sur la planche
el = lambda q: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (q, q))
doux = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
flou = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)
def etendre(c, m, n):   # la couleur de l'intérieur déborde de n pixels : le contour foncé disparaît
    c, m = c.copy(), m.astype(np.uint8)
    for _ in range(n):
        g = cv2.dilate(m, np.ones((3, 3), np.uint8)); w = cv2.blur(m.astype(np.float32), (3, 3)); v = cv2.blur(c * m[..., None], (3, 3)) / np.maximum(w, 1e-3)[..., None]; z = (g > 0) & (m == 0); c[z] = v[z]; m = g
    return c
def principal(planche):
    im = np.array(Image.open(planche).convert("RGB")).astype(np.float32); py, px = np.mgrid[0:H, 0:W].astype(np.float32); x, y = X0 + (px + .5) / K, Y0 + (py + .5) / K; rho, th = np.hypot(x, y), np.arctan2(y, x)
    for n, (cx, cy, R) in BILLES.items():
        c = cv2.remap(im, cx + x * R / 48 - .5, cy + (y - BAS[n]) * R / 48 - .5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 255); r, g, b = c[..., 0], c[..., 1], c[..., 2]
        obj = (r - b > 14).astype(np.uint8); obj = cv2.morphologyEx(obj, cv2.MORPH_OPEN, el(5)); corde = ((r - g < 78) & (obj > 0) & (y > 42) & (b > 40) & (g > 75)).astype(np.uint8)
        corde = cv2.morphologyEx(cv2.morphologyEx(corde, cv2.MORPH_CLOSE, el(13)), cv2.MORPH_OPEN, el(9)); _, l, st, _ = cv2.connectedComponentsWithStats(corde); corde = (l == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
        gomme = obj & (1 - cv2.dilate(corde, el(5)))
        # caoutchouc : on retire les 7 pixels du bord (le contour), puis l'intérieur déborde ; les traits fins des plis sont fondus
        c1 = etendre(c, cv2.erode(gomme, el(13)), 30); c1 = cv2.morphologyEx(c1.astype(np.uint8), cv2.MORPH_CLOSE, el(9)).astype(np.float32); c1 = flou(c1, 2.4); bord = flou(1 - cv2.erode(gomme, el(17)), 3)[..., None]; c1 = c1 * (1 - bord) + flou(c1, 7) * bord
        lisse = lambda m, s=2.2: doux((flou(m, s) - .28) / .44)
        sous = cv2.erode(corde, np.ones((1, 15), np.uint8)); forme = np.maximum(cv2.erode(cv2.morphologyEx(gomme, cv2.MORPH_OPEN, el(9)), el(7)), sous); forme = lisse(cv2.morphologyEx(forme, cv2.MORPH_CLOSE, np.ones((25, 1), np.uint8)))
        ombre = np.clip((1 - c1[..., 0] / 222) / .68, 0, 1); lum = np.clip((c1[..., 1] - 50) / 120, 0, 1)
        loin = doux((rho - 47) / 9); ombre = ombre * loin * .92; lum = lum * loin * .3   # mat : les reflets de la planche sont presque éteints
        # fondu : à l'intérieur de la bille, la peinture ne recouvre que son bord, et seulement là où la matière se prolonge dehors
        T = np.linspace(0, np.pi, 361); D = np.zeros(361)
        for i, t in enumerate(T):
            q = np.arange(48.5, 100, .25); u, v = ((np.cos(t) * q - X0) * K).astype(int), ((np.sin(t) * q - Y0) * K).astype(int); ok = (u >= 0) & (u < W) & (v >= 0) & (v < H); s = np.zeros(len(q)); s[ok] = forme[v[ok], u[ok]]; a = np.argmax(s < .5) if (s < .5).any() else len(q); D[i] = a * .25
        P = doux((D - .6) / 5); N = 14; P = np.convolve(np.pad(P, N, mode="edge"), np.hanning(2 * N + 1) / np.hanning(2 * N + 1).sum(), "valid"); poids = np.interp(np.clip(th, 0, np.pi), T, P)
        lim = np.convolve(np.pad(D * doux((D - .3) / 5), 5, mode="edge"), np.ones(11) / 11, "valid"); lim = np.interp(np.clip(th, 0, np.pi), T, lim); d2 = np.interp(np.clip(th, 0, np.pi), T, D)   # le col quitte la bille en pente douce, bord net
        forme = np.where((rho > 47) & (d2 < 6), np.minimum(forme, np.clip((47.8 + lim - rho) * K + .5, 0, 1)), forme); rond = doux((flou(np.maximum(forme, rho < 48), 9) - .42) / .16); q = doux((44 - y) / 8); forme = np.where(rho > 47, forme * (1 - q) + np.minimum(rond, (rho > 47)) * q, forme)   # départ des bourrelets arrondi
        dedans = poids * doux((rho - 39) / 8); k = doux((rho - 47.2) / 1.2); forme = np.where(rho < 47.2, dedans, dedans * (1 - k) * (forme > 0) + forme * k)
        # corde : sans contour, brins adoucis
        c2 = etendre(c, cv2.erode(corde, el(9)), 14); c2 = cv2.morphologyEx(c2.astype(np.uint8), cv2.MORPH_CLOSE, el(7)).astype(np.float32); c2 = flou(c2, 1.1); c2 = c2 * .7 + flou(c2, 7) * .3; c2 = np.where(c2 > 205, 205 + (c2 - 205) * .45, c2); a2 = lisse(cv2.erode(corde, el(5)), 1.8)
        cale = lambda a: np.dstack([np.full((H, W, 3), 255, np.float32), a * 255]); A = np.vstack([cale(forme), cale(ombre), cale(lum), np.dstack([c2, a2 * 255])]).round().clip(0, 255).astype(np.uint8)
        Image.fromarray(A, "RGBA").save(os.path.join(ICI, f"noeud{n}.webp"), quality=90, alpha_quality=92, method=6, exact=True)
        v, u = np.nonzero(corde); print(n, "corde : x", (u.min() / K + X0).round(1), (u.max() / K + X0).round(1), "y", (v.min() / K).round(1), (v.max() / K).round(1))
principal(sys.argv[1])
