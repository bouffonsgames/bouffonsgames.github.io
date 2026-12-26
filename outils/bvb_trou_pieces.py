# Trou noir : prépare la galaxie (image de Gemini, fond bleu nuit, bille rouge au centre) pour le jeu.
# Usage : python3 outils/bvb_trou_pieces.py galaxie.png   (numpy, opencv-python, pillow)
# Range sprites/trou/galaxie.webp (spirale seule, sans bille ni petites étoiles, bras transparents) ; 1024 px pour un rayon de 250 px de l'image d'origine.
import sys, os, numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../jeux/ball-vs-ball/sprites/trou"); C, D, S = (246.5, 260.), 250, 1024
a = np.array(Image.open(sys.argv[1]).convert("RGB")); med = cv2.medianBlur(a, 9); etoile = (a.max(2).astype(int) - med.max(2) > 16)[..., None]; a = np.where(cv2.dilate(etoile.astype(np.uint8), np.ones((5, 5)))[..., None] > 0, med, a)
M = np.float32([[S / 2 / D, 0, S / 2 - C[0] * S / 2 / D], [0, S / 2 / D, S / 2 - C[1] * S / 2 / D]]); g = cv2.warpAffine(a, M, (S, S), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(16, 22, 40)).astype(np.float32); g = cv2.GaussianBlur(g, (0, 0), 1.2)
fond = np.array([16, 22, 40], np.float32); y, x = np.mgrid[0:S, 0:S] - S / 2 + .5; r = np.hypot(x, y) * D * 2 / S; lis = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
e = np.clip(g - fond, 0, None); al = np.clip(e.max(2) / 150, 0, 1) ** .8 * lis((r - 58) / 16) * lis((246 - r) / 34)
c = np.clip(fond + e / np.maximum(np.clip(e.max(2) / 150, .02, 1) ** .8, .04)[..., None], 0, 255)
Image.fromarray(np.dstack([c, al * 255]).round().astype(np.uint8), "RGBA").save(os.path.join(ICI, "galaxie.webp"), quality=90, alpha_quality=92, method=6)
