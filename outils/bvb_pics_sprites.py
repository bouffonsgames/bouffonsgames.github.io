"""Ball vs Ball : découpe les dessins des Pics de poison (fond magenta #FF00FF) en pièces pour le jeu.

La bille du dessin n'est pas gardée : le jeu dessine toujours la sienne.
Usage : python3 outils/bvb_pics_sprites.py bille_n1.png pic_mur.png ronces.png grande_pointe.png
Sortie : jeux/ball-vs-ball/sprites/pics/{pointe,mur,ronces,grande}.png (pointes vers le haut).
"""
import sys, pathlib
import numpy as np, cv2
from PIL import Image
if len(sys.argv) != 5: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "pics"
SORTIE.mkdir(parents=True, exist_ok=True)
MAGENTA = np.array([255, 0, 255], np.float32)

def detourer(f, bille=False):
    a = np.array(Image.open(f).convert("RGB")).astype(np.float32)
    m = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    al = 1 - np.clip((m - 100) / 120, 0, 1)
    F = np.clip((a - (1 - al[..., None]) * MAGENTA) / np.clip(al[..., None], .05, 1), 0, 255)
    plein = al > .5
    if bille:   # on enlève le cadre rouge et le centre gris
        yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
        plein &= ~((F[..., 0] - F[..., 1] > 45) & (F[..., 0] - F[..., 2] > 22)) & (np.hypot(xx - 512, yy - 513) >= 284)
    n, lab, st, _ = cv2.connectedComponentsWithStats(plein.astype(np.uint8), connectivity=4)
    pieces = []
    for k in range(1, n):
        if st[k, 4] < 1200: continue
        mk = (lab == k).astype(np.uint8)
        if bille: mk = cv2.morphologyEx(mk, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        A = np.where(cv2.dilate(mk, np.ones((3, 3), np.uint8)) > 0, cv2.GaussianBlur(mk.astype(np.float32), (0, 0), .8), 0)
        # la couleur des bords est prise juste à l'intérieur : ni magenta ni rouge
        src = cv2.erode(mk, np.ones((5, 5), np.uint8))
        _, idx = cv2.distanceTransformWithLabels(1 - src, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        ys, xs = np.nonzero(src); t = np.zeros((idx.max() + 1, 2), int); t[idx[ys, xs]] = np.c_[ys, xs]; p = t[idx]
        s = A > .01; out = np.zeros(a.shape[:2] + (4,), np.uint8)
        out[s, :3] = F[p[..., 0], p[..., 1]][s]; out[s, 3] = np.minimum(A[s] * 255, 255)
        pieces.append((st[k].tolist(), out))
    return pieces

def ecrire(nom, im, ech, rogne=True):
    if rogne: im = im.crop(im.getbbox())
    im = im.resize((round(im.width * ech), round(im.height * ech)), Image.LANCZOS); im.save(SORTIE / f"{nom}.png", optimize=True); print(nom, im.size)

n1 = min(detourer(sys.argv[1], True), key=lambda p: p[0][0] + p[0][1] if p[0][0] < 200 and p[0][1] < 300 else 9999)[1]
ecrire("pointe", Image.fromarray(n1).rotate(-45, Image.BICUBIC, center=(230, 236)), 1)
ecrire("mur", Image.fromarray(max(detourer(sys.argv[2]), key=lambda p: p[0][4])[1]), .5)
# ronces : l'arc du haut et celui du bas forment une couronne centrée sur (512, 513) ; l'arc du milieu ne sert pas
fond = Image.new("RGBA", (1024, 1024))
for st, im in detourer(sys.argv[3]):
    if st[1] < 200 or st[1] > 550: fond.alpha_composite(Image.fromarray(im))
ecrire("ronces", fond, .5, False)
ecrire("grande", Image.fromarray(max(detourer(sys.argv[4]), key=lambda p: p[0][4])[1]), .35)
