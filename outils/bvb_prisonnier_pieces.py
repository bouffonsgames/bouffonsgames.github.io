#!/usr/bin/env python3
# Ball vs Ball : les pièces du Prisonnier, découpées dans la chaîne vue de 3 quarts (2256 x 416, fond transparent).
# Quatre pièces, toutes centrées sur l'axe de la chaîne : attache (pince + premier maillon), face (maillon debout), cote (maillon couché), casse (dernier maillon).
# Les maillons se tiennent vraiment : le haut du maillon couché passe devant son voisin, le bas passe derrière. prisonnier.js les dessine donc en trois passes ; ici, on complète ce que le voisin cachait.
# Le rouge prend la couleur du joueur. Range {attache,face,cote}{joueur}.webp et casse.webp dans jeux/ball-vs-ball/sprites/prisonnier/ (tailles affichées à la fin, à reporter dans prisonnier.js).
# La pince, collée à la bille, reste vue bien à plat : son anneau vient de la première planche (1152 x 864).
# Usage : python3 outils/bvb_prisonnier_pieces.py chaine.png premiere_planche.webp accroches.png cle.webp   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "prisonnier"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
PPU = float(os.environ.get("PPU", 12)); PAS, AXE, HAUT = 148, 211.5, 211; K = 8.7 / PAS   # PAS : entre deux maillons ; AXE : milieu de la chaîne ; HAUT : bas de la barre de devant ; K : unités du jeu par pixel
tout = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32); assert tout.shape[:2] == (416, 2256)
Y, X = np.mgrid[0:416, 0:2256].astype(np.float32); X += .5; Y += .5
def ovale(cx, dx, dy, rx, ry, cy, m=0):   # rectangle à bouts ronds (ellipse rx, ry), agrandi de m
    ex = np.maximum(np.abs(X - cx) - (dx - rx), 0) / (rx + m); return ex ** 2 + ((Y - cy) / (ry + m)) ** 2 <= 1
def anneau(cx, m=0): return ovale(cx, 122.5, 79.5, 79.5, 79.5, AXE, m) & ~ovale(cx, 74.5, 31.5, 31.5, 31.5, AXE, -m)   # maillon debout
def couche(cx, m=0): return ovale(cx, 122.5, 54, 75, 54, 216, m)                                                      # maillon couché
bande = lambda cx, l: np.abs(X - cx) < l
def debout(cx, voisins):   # le haut est caché par les maillons couchés : on relie les couleurs d'au-dessus et d'en dessous
    z = tout.copy(); an = anneau(cx, 1); cache = np.zeros_like(an)
    for v in voisins: cache |= an & couche(v, 3) & (Y < HAUT + 3)
    for x in np.nonzero(cache.any(0))[0]:
        q = np.nonzero(cache[:, x])[0]; a, b = q[0] - 2, q[-1] + 2; A = z[a, x, :3] if an[a, x] and z[a, x, 3] > 250 else z[b, x, :3]; B = z[b, x, :3] if an[b, x] and z[b, x, 3] > 250 else A
        t = ((q - a) / (b - a))[:, None]; z[q, x, :3] = A * (1 - t) + B * t; z[q, x, 3] = 255
    z[..., 3] *= cv2.GaussianBlur((an | bande(cx, 23)).astype(np.float32), (0, 0), .6); return z
def allonge(z, forme, voisins, milieu):   # la barre du fond est cachée par les maillons debout : on la prolonge
    barre = z[:, milieu - 10:milieu + 10].mean(1); vide = np.zeros(forme.shape, bool)
    for v in voisins: vide |= anneau(v, 1.5) & (Y > HAUT)
    n = np.repeat(barre[:, None], z.shape[1], 1); fond = vide & forme & (Y > 223); z[vide] = 0; z[fond] = n[fond]; return z
def couleur(m): return np.array(m, np.float32)
def rampe(t, q): t = t[..., None]; q = [couleur(x) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
def ecrire(nom, z, x0, x1, dy, teinte=True):
    y0, y1 = int(AXE - dy + .5), int(AXE + dy + .5); z = z[y0:y1, x0:x1]; c, a = z[..., :3], z[..., 3] / 255; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    q = cv2.erode((a > .97).astype(np.uint8), np.ones((3, 3), np.uint8)); c = c * q[..., None]   # la couleur de l'intérieur remplace celle du bord
    for _ in range(5): d = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c, (3, 3)) / np.maximum(w, 1e-3)[..., None]; n = (d > 0) & (q == 0); c[n] = v[n]; q = d
    r, g, b = c[..., 0], c[..., 1], c[..., 2]; m = cv2.GaussianBlur(np.clip((r - np.maximum(g, b) - 30) / 40, 0, 1), (0, 0), .7); lum = c @ couleur((.4, .45, .15))
    gris = np.dstack([lum * .97, lum * 1.01, lum * 1.07]); c = np.where((r > b + 2)[..., None], gris, c) * (1 - m[..., None]) + c * m[..., None]   # reflets roses sur l'acier
    for j in range(4 if teinte else 1):
        o = c
        if teinte: s = (m > .9) & (a > .9); p0, p1 = np.percentile(lum[s], [1, 99.7]); o = c * (1 - m[..., None]) + rampe(np.clip((lum - p0) / (p1 - p0), 0, 1) * .8 + .08, JOUEURS[j]) * m[..., None]
        t = cv2.resize(np.dstack([o * a[..., None], a * 255]).astype(np.float32), None, fx=K * PPU, fy=K * PPU, interpolation=cv2.INTER_AREA if K * PPU < 1 else cv2.INTER_CUBIC); t = np.clip(t, 0, 255); v = np.maximum(t[..., 3:] / 255, 1e-3)
        Image.fromarray(np.dstack([t[..., :3] / v, t[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + (str(j) if teinte else "") + ".webp"), quality=93, alpha_quality=96, method=6)
    print(nom, "largeur", round((x1 - x0) * K, 2), "hauteur", round((y1 - y0) * K, 2))
F, C = 1234.5, 1086.5
ecrire("face", debout(F, (C, C + 2 * PAS)), 1109, 1360, 90)
z = tout.copy(); f = couche(C, 1); z = allonge(z, f, (F, F - 2 * PAS), 1087); z[..., 3] *= cv2.GaussianBlur((f | (bande(C, 25) & (Y < 219))).astype(np.float32), (0, 0), .6); ecrire("cote", z, 961, 1212, 62)
ecrire("casse", debout(2122, (1974.5,)), 1997, 2248, 90, False)
# le maillon couché, cassé lui aussi : il finit la chaîne du niveau 2 (nombre impair). Sans bague, barre du fond prolongée jusqu'au bout, barre de devant ouverte
z = tout.copy(); f = couche(C, 1); z = allonge(z, f, (F, F - 2 * PAS), 1087); x0, x1 = 1058, 1116; t = np.linspace(0, 1, x1 - x0)[None, :, None]; z[150:222, x0:x1] = z[150:222, x0 - 1:x0] * (1 - t) + z[150:222, x1:x1 + 1] * t
barre = z[225:271, 1080:1081].copy(); z[216:225, 1165:1212] = barre[:1]; z[225:271, 1088:1212] = barre; z[211:225, 1100:1165, 3] = 0
z[..., 3] *= cv2.GaussianBlur(f.astype(np.float32), (0, 0), .6); z[155:213, 1104:1126, 3] = 0
for cx, v in ((1104, .8), (1126, 1.12)): m = (((X - cx) / 6) ** 2 + ((Y - 186.5) / 24) ** 2) <= 1; z[m] = np.array([178 * v, 192 * v, 208 * v, 255], np.float32)
ecrire("cassecouche", z, 961, 1212, 62, False)
f = couche(494.5, 1); z = allonge(tout.copy(), f, (642.5,), 496); g = (X < 517) | f; z[..., 3] *= cv2.GaussianBlur(g.astype(np.float32), (0, 0), .6)
# l'anneau à plat : découpé dans la première planche (centre 403.5, 683.5 ; rayon 133.5), posé à la place de l'anneau de 3 quarts
plat = np.array(Image.open(sys.argv[2]).convert("RGBA")).astype(np.float32); assert plat.shape[:2] == (864, 1152)
yy, xx = np.mgrid[0:864, 0:1152].astype(np.float32); plat[..., 3] *= np.clip(134 - np.hypot(xx + .5 - 403.5, yy + .5 - 683.5), 0, 1); plat[..., :3] *= plat[..., 3:] / 255
R, CX = 170, 190; e = R / 133.5; pose = cv2.warpAffine(plat, np.float32([[e, 0, CX - 403.5 * e], [0, e, AXE - 683.5 * e]]), (2256, 416), flags=cv2.INTER_CUBIC); pose = np.clip(pose, 0, 255)
z[..., 3] *= np.clip((X - 338) / 4, 0, 1) * ((X > 362) | ((Y > 123) & (Y < 300))); a2 = pose[..., 3:] / 255; a1 = z[..., 3:] / 255; s = a2 + a1 * (1 - a2); z = np.dstack([(pose[..., :3] + z[..., :3] * a1 * (1 - a2)) / np.maximum(s, 1e-3), s * 255]).astype(np.float32); ecrire("attache", z, 8, 624, 200); print("attache : axe du premier maillon à", round((494.5 - 8) * K, 2))

# niveaux 2 et 3 : deux accroches à plat (planche 864 x 1152, l'une sous l'autre), avec le premier maillon passé dans la fourche ; et la clé du cadenas (niveau 3), dont le rouge prend la couleur de la bille enchaînée
def eclaircir(z):   # l'acier un peu plus clair, comme celui de la chaîne ; le rouge ne change pas
    c = z[..., :3]; m = np.clip((c[..., 0] - np.maximum(c[..., 1], c[..., 2]) - 20) / 30, 0, 1)[..., None]; z = z.copy(); z[..., :3] = np.clip(c * 1.16 + 8, 0, 255) * (1 - m) + c * m; return z
def sur(h, b):   # h par-dessus b
    a2, a1 = h[..., 3:] / 255, b[..., 3:] / 255; s = a2 + a1 * (1 - a2); return np.dstack([(h[..., :3] * a2 + b[..., :3] * a1 * (1 - a2)) / np.maximum(s, 1e-3), s * 255]).astype(np.float32)
z = tout.copy(); f = couche(C, 1); z = allonge(z, f, (F, F - 2 * PAS), 1087); z[..., 3] *= cv2.GaussianBlur((f | (bande(C, 25) & (Y < 219))).astype(np.float32), (0, 0), .6); z = np.roll(z, -592, 1)   # le premier maillon, milieu en 494.5
acc = eclaircir(np.array(Image.open(sys.argv[3]).convert("RGBA")).astype(np.float32)); acc[..., :3] *= acc[..., 3:] / 255
for niv, (y0, y1, cx, cy, r) in {2: (30, 565, 313, 299.5, 236), 3: (575, 1120, 316, 848, 243)}.items():
    e = R / r; q = acc.copy(); q[:y0] = 0; q[y1:] = 0; q = np.clip(cv2.warpAffine(q, np.float32([[e, 0, CX - cx * e], [0, e, AXE - cy * e]]), (2256, 416), flags=cv2.INTER_AREA), 0, 255); q[..., :3] /= np.maximum(q[..., 3:] / 255, 1e-3)
    dessus = z.copy(); dessus[..., 3] *= (Y < HAUT) | ((X < 400) & (Y < 228)); ombre = np.zeros_like(z); ombre[..., :3] = (20, 26, 48); ombre[..., 3] = cv2.GaussianBlur(np.roll(dessus[..., 3], 5, 0), (0, 0), 4) * .4 * (q[..., 3] / 255)
    ecrire("attache" + str(niv), sur(dessus, sur(ombre, sur(q, z))), 8, 624, 200)
cle = eclaircir(np.array(Image.open(sys.argv[4]).convert("RGBA")).astype(np.float32))[176:541, 74:790]; q = cv2.erode((cle[..., 3] > 250).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))   # le bord foncé disparaît sous la couleur de l'intérieur
c = cle[..., :3] * q[..., None]
for _ in range(9): d = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c, (3, 3)) / np.maximum(w, 1e-3)[..., None]; n = (d > 0) & (q == 0); c[n] = v[n]; q = d
cle[..., :3] = c; fond = np.zeros((416, 2256, 4), np.float32); y = int(AXE - 182.5 + .5); fond[y:y + 365, 0:716] = cle; K = 60 / 716; ecrire("cle", fond, 0, 716, 182)
