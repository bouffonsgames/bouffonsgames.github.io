#!/usr/bin/env python3
# Ball vs Ball : pièces du Chronomancien dessinées par Gemini (fond blanc, rouge = couleur du joueur). Elles remplacent celles de bvb_chrono_pieces.py : ne plus relancer cet ancien outil pour ces pièces.
# Usage : python3 outils/bvb_chrono_gemini.py chapeau image.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "chrono")
JOUEURS = [None, (212, 1.0, 1.02), (150, 0.95, 0.82), (43, 1.0, 1.1)]   # teinte (degrés), saturation, clarté ; None : le rouge d'origine
PIECES = {   # toile, place du dessin dedans, teinté par joueur, trous à vider
    "chapeau": ((500, 390), (31, 35, 469, 328), True, False),
    "cle": ((280, 280), (9, 19, 268, 261), True, True),
    "engrenage": ((608, 608), (11, 11, 597, 597), False, True),
}

def detourer(im, trous=False):
    """Fond blanc relié au bord → transparent ; le bord est nettoyé de son blanc."""
    a = np.asarray(im.convert("RGB")).astype(np.float32); H, W = a.shape[:2]; ecart = 255 - a.min(2)
    proche = (ecart < 26).astype(np.uint8); m = np.zeros((H + 2, W + 2), np.uint8); fond = proche.copy()
    cv2.floodFill(fond, m, (0, 0), 2)
    if trous:   # les blancs enfermés dans la pièce (anneaux de la clé, milieu de la roue)
        n, lab, st, _ = cv2.connectedComponentsWithStats((fond == 1).astype(np.uint8))
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] > 4000: fond[lab == i] = 2
    plein = (fond != 2).astype(np.uint8)
    plein = cv2.erode(plein, np.ones((3, 3), np.uint8)); alpha = cv2.GaussianBlur(plein.astype(np.float32), (0, 0), 0.9)
    sur = cv2.erode(plein, np.ones((5, 5), np.uint8)); _, lab = cv2.distanceTransformWithLabels(1 - sur, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(sur); table = np.zeros((lab.max() + 1, 3), np.float32); table[lab[ys, xs]] = a[ys, xs]; coul = np.where(sur[..., None] > 0, a, table[lab])   # le bord prend la couleur de l'intérieur
    return coul, alpha

def teinter(c, j):
    if j is None: return c
    h = cv2.cvtColor(np.clip(c / 255, 0, 1).astype(np.float32), cv2.COLOR_RGB2HSV); d = np.minimum(h[..., 0], 360 - h[..., 0])
    k = np.clip((20 - d) / 8, 0, 1) * np.clip((h[..., 1] - .5) / .15, 0, 1); k = cv2.GaussianBlur(k, (0, 0), .8)[..., None]
    n = h.copy(); n[..., 0] = j[0]; n[..., 1] = np.clip(h[..., 1] * j[1], 0, 1); n[..., 2] = np.clip(h[..., 2] * j[2], 0, 1)
    return c * (1 - k) + cv2.cvtColor(n, cv2.COLOR_HSV2RGB) * 255 * k

def ranger(nom, fichier):
    (W, H), (x0, y0, x1, y1), joueur, trous = PIECES[nom]; coul, al = detourer(Image.open(fichier), trous); ys, xs = np.nonzero(al > .03); b = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    k = min((x1 - x0) / (b[2] - b[0]), (y1 - y0) / (b[3] - b[1])); w, h = round((b[2] - b[0]) * k), round((b[3] - b[1]) * k)
    for i, j in enumerate(JOUEURS if joueur else [None]):
        c, a = teinter(coul, j)[b[1]:b[3], b[0]:b[2]], al[b[1]:b[3], b[0]:b[2]]; p = cv2.resize(np.dstack([c * a[..., None], a * 255]), (w, h), interpolation=cv2.INTER_AREA); q = np.maximum(p[..., 3:] / 255, 1e-4); p[..., :3] = np.where(q > .002, p[..., :3] / q, 0)
        o = Image.new("RGBA", (W, H)); o.paste(Image.fromarray(np.clip(p.round(), 0, 255).astype(np.uint8), "RGBA"), ((x0 + x1 - w) // 2, (y0 + y1 - h) // 2 if trous else y1 - h)); o.save(os.path.join(ICI, f"{nom}{i if joueur else ''}.webp"), quality=92, method=6)
    print(nom, (w, h))
if __name__ == "__main__": ranger(sys.argv[1], sys.argv[2])
