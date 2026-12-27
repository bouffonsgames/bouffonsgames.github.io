#!/usr/bin/env python3
# Ball vs Ball : les trois battes, découpées dans la planche de Gemini (l'une sous l'autre, gros bout à droite, fond transparent).
# Le rouge prend la couleur du joueur ; le bois et l'acier ne changent pas. Un peu épaissies (x1,15) : elles se lisent mieux en petit.
# Range batte{niveau}{joueur}.webp dans jeux/ball-vs-ball/sprites/batte/ : 8 pixels par unité, pommeau à gauche, bout à droite, sans marge, axe au milieu.
# Usage : python3 outils/bvb_batte_pieces.py planche.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "batte"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
LONG, EPAIS, PPU = [82, 100, 100], 1.15, 8   # LONG : REGLES.batte.long
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
tout = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32); assert tout[2, 2, 3] < 9, "il faut la version à fond transparent"
lignes = np.nonzero((tout[..., 3] > 128).sum(1) > 3)[0]; bandes = [b for b in np.split(lignes, np.nonzero(np.diff(lignes) > 25)[0] + 1) if len(b) > 60]; assert len(bandes) == 3, len(bandes)
for niv, b in enumerate(bandes, 1):
    z = tout[b[0] - 6:b[-1] + 7]; a = z[..., 3] / 255; x = np.nonzero((a > .5).any(0))[0]; x0, x1 = x[0], x[-1] + 1
    pom = np.nonzero((a[:, x0:x0 + 60] > .5).any(1))[0]; cy = (pom[0] + pom[-1]) / 2   # l'axe : le milieu du pommeau
    dh = int(max(cy, z.shape[0] - cy)) + 1; z = np.pad(z, ((dh, dh), (0, 0), (0, 0))); y0 = int(round(cy)); z = z[y0:y0 + 2 * dh, x0:x1]; a = z[..., 3] / 255
    q = cv2.erode((a > .97).astype(np.uint8), np.ones((3, 3), np.uint8)); c = z[..., :3] * q[..., None]   # la couleur de l'intérieur remplace celle du bord
    for _ in range(5): d = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c, (3, 3)) / np.maximum(w, 1e-3)[..., None]; n = (d > 0) & (q == 0); c[n] = v[n]; q = d
    r, g, bl = c[..., 0], c[..., 1], c[..., 2]; m = np.clip((np.minimum(r - g, r - bl) - 24) / 26, 0, 1) * np.clip(1 - (g - bl - 20) / 16, 0, 1); fin = int(z.shape[1] * .45); m[:, fin:] = 0
    m = cv2.GaussianBlur(cv2.morphologyEx(m.astype(np.float32), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)), (0, 0), .7); lum = c @ np.array([.4, .45, .15], np.float32); s = (m > .9) & (a > .9); p0, p1 = np.percentile(lum[s], [2, 99.5]); ton = np.clip((lum - p0) / (p1 - p0), 0, 1) * .82 + .08
    k = LONG[niv - 1] * PPU / z.shape[1]
    for j in range(4):
        o = np.clip(c * 1.04 + 3, 0, 255) * (1 - m[..., None]) + rampe(ton, JOUEURS[j]) * m[..., None]; t = cv2.resize(np.dstack([o * a[..., None], a * 255]).astype(np.float32), None, fx=k, fy=k * EPAIS, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); t = np.clip(t, 0, 255); v = np.maximum(t[..., 3:] / 255, 1e-3)
        Image.fromarray(np.dstack([t[..., :3] / v, t[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, f"batte{niv}{j}.webp"), quality=93, alpha_quality=96, method=6)
    corps = np.nonzero((a[:, int(z.shape[1] * .93)] > .5))[0]; print("niveau", niv, t.shape, "demi-épaisseur du bout", round((corps[-1] - corps[0]) / 2 * k * EPAIS / PPU, 1), "hauteur", round(t.shape[0] / PPU, 1))
