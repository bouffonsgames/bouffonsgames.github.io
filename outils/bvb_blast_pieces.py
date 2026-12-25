#!/usr/bin/env python3
# Ball vs Ball : le blaster du Blast (double rail), découpé dans l'image de Gemini (fond transparent, tourné vers la droite).
# Range blaster0 à blaster3 (la pièce bleue à la couleur du joueur, barre d'énergie éteinte) et barre (la barre rose seule) dans jeux/ball-vs-ball/sprites/blast/.
# Usage : python3 outils/bvb_blast_pieces.py blaster_gemini.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "blast"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 128, 136)), ((10, 60, 130), (31, 127, 224), (124, 192, 255)), ((5, 84, 50), (23, 173, 96), (120, 230, 171)), ((140, 88, 0), (240, 172, 22), (255, 224, 130))]
im = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32); c, a = im[..., :3], im[..., 3] / 255; r, g, b = c[..., 0], c[..., 1], c[..., 2]; H, W = a.shape
flou = lambda m, s: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s); grand = lambda m: (lambda q: (q[1] == 1 + np.argmax(q[2][1:, 4])).astype(np.uint8))(cv2.connectedComponentsWithStats(m.astype(np.uint8)))
bleu = flou(cv2.dilate(grand((b - r > 70) & (a > .5)), np.ones((3, 3), np.uint8)), .8); rose = grand((r - g > 60) & (r - b > 20) & (a > .5)); rose = flou(cv2.dilate(rose, np.ones((3, 3), np.uint8)), .8)
lum = c @ np.array([.3, .5, .2], np.float32); norme = lambda m: (lambda p, q: np.clip((lum - p) / max(q - p, 1), 0, 1))(*np.percentile(lum[m > .9], [1, 99.5])); K = 9 / 20.1   # 9 pixels par unité dans le jeu ; 20,1 pixels par unité sur l'image
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
def sauver(nom, col, al): p = cv2.resize(np.dstack([col * al[..., None], al * 255]).astype(np.float32), (round(W * K), round(H * K)), interpolation=cv2.INTER_AREA); w = np.maximum(p[..., 3:] / 255, 1e-3); Image.fromarray(np.dstack([p[..., :3] / w, p[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=93, alpha_quality=96, method=6); print(nom, p.shape)
eteinte = c * (1 - rose[..., None]) + rampe(norme(rose), ((22, 14, 26), (58, 26, 48), (104, 54, 82))) * rose[..., None]
for p in range(4): sauver(f"blaster{p}", eteinte * (1 - bleu[..., None]) + rampe(norme(bleu) * .92 + .04, JOUEURS[p]) * bleu[..., None], a)
sauver("barre", c, a * rose); v, u = np.nonzero(rose > .5); print("image", W, H, "barre", u.min(), u.max(), v.min(), v.max())
