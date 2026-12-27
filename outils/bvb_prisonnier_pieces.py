#!/usr/bin/env python3
# Ball vs Ball : les pièces du Prisonnier, découpées dans la planche de Gemini (1152 x 864, fond transparent) : maillon de face, maillon de côté, dernier maillon cassé, attache.
# L'or et le rouge prennent la couleur du joueur ; l'acier est un peu éclairci, pour rester lisible sur l'arène.
# Range face{joueur}, cote{joueur}, attache{joueur}.webp et casse.webp dans jeux/ball-vs-ball/sprites/prisonnier/ (tailles affichées à la fin, à reporter dans prisonnier.js).
# Usage : python3 outils/bvb_prisonnier_pieces.py planche.webp   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "prisonnier"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
PPU = 10; MAILLON = 14.6   # pixels par unité ; longueur d'un maillon dans le jeu
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
tout = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32); assert tout.shape[:2] == (864, 1152)
def coupe(x0, y0, x1, y1): return tout[y0:y1, x0:x1].copy()
def propre(z):   # couleur de l'intérieur étendue sous le bord, silhouette rentrée d'un demi-pixel
    a = z[..., 3] / 255; q = cv2.erode((a > .97).astype(np.uint8), np.ones((3, 3), np.uint8)); c = z[..., :3] * q[..., None]
    for _ in range(6): g = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c, (3, 3)) / np.maximum(w, 1e-3)[..., None]; n = (g > 0) & (q == 0); c[n] = v[n]; q = g
    return c, np.clip((cv2.GaussianBlur(a, (0, 0), .8) - .5) * 1.7 + .32, 0, 1) * (a > .02)
def ecrire(nom, c, a, k):
    z = cv2.resize(np.dstack([c * a[..., None], a * 255]).astype(np.float32), None, fx=k * PPU, fy=k * PPU, interpolation=cv2.INTER_AREA); v = np.maximum(z[..., 3:] / 255, 1e-3)
    Image.fromarray(np.dstack([z[..., :3] / v, z[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=93, alpha_quality=96, method=6); return z.shape[1] / PPU, z.shape[0] / PPU
def acier(c): return np.clip(c * 1.28 + 14, 0, 255)
def teinter(nom, z, k):
    c, a = propre(z); r, g, b = c[..., 0], c[..., 1], c[..., 2]; m = cv2.GaussianBlur(np.clip((r - b - 14) / 34, 0, 1), (0, 0), .7); lum = c @ np.array([.4, .45, .15], np.float32); ton = np.zeros_like(lum)
    for q in ((g - b > 45), (g - b <= 45)):   # l'or, puis le rouge : chacun a sa propre échelle de lumière
        s = q & (m > .9) & (a > .9)
        if s.sum() > 200: p0, p1 = np.percentile(lum[s], [2, 99.5]); ton = np.where(q, np.clip((lum - p0) / (p1 - p0), 0, 1) * .72 + .16, ton)
    for j in range(4): t = ecrire(nom + str(j), acier(c) * (1 - m[..., None]) + rampe(ton, JOUEURS[j]) * m[..., None], a, k)
    print(nom, t)
k = MAILLON / 293; PAS = 8.7 / k   # PAS : écart entre deux maillons, en pixels de la planche
cotes = coupe(645, 335, 951, 437)
def ombrer(z, bouts):   # l'ombre des maillons de côté, qui passent par-dessus les bouts de celui-ci
    h, l = z.shape[:2]; o = np.zeros((h, l), np.float32)
    for sens in bouts: x = l / 2 + sens * PAS; cv2.line(o, (int(x - 112), h // 2 + 7), (int(x + 112), h // 2 + 7), 1, 74)
    o = cv2.GaussianBlur(o, (0, 0), 9)[..., None] * .62; z = z.copy(); z[..., :3] *= 1 - o * np.array([1, .93, .8], np.float32); return z
face = coupe(201, 275, 503, 497); teinter("face", ombrer(face, (-1, 1)), k); teinter("cote", cotes, k)
# maillon cassé : le maillon de face, sans ses bagues ; en haut, la cassure prise au bout de la chaîne
z = face.copy(); t = np.linspace(0, 1, 196 - 106)[None, :, None]; z[111:, 106:196] = face[111:, 106:107] * (1 - t) + face[111:, 196:197] * t
f = 293 / 153; gros = np.clip(cv2.resize(tout[92:211, 950:1120], None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC), 0, 255); ox, oy = int(round((958 - 950) * f)) - 4, int(round((151.5 - 92) * f)) - 111; g = gros[oy:oy + 222, ox:ox + 302]
x = np.arange(302)[None, :, None]; t = np.clip((x - 104) / 8, 0, 1) * np.clip((200 - x) / 8, 0, 1); z[:111] = z[:111] * (1 - t) + g[:111] * t
c, a = propre(ombrer(z, (-1,))); print("casse", ecrire("casse", acier(c), a, k))
# attache : la pièce rouge et ses rivets, sans le maillon gris passé dedans
z = coupe(296, 546, 620, 821); gris = np.clip((z[..., 2] - z[..., 0] + 4) / 8, 0, 1); gris[:, :235] = 0; l = np.zeros_like(gris); l[108:164, 240:] = 1; z[..., 3] *= 1 - np.maximum(gris, l * (z[..., 0] - z[..., 2] < 40)); teinter("attache", z, 14.6 / 202 * 1.2)
