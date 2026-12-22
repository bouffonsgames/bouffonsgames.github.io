"""Ball vs Ball : découpe le dessin du Canon (fond transparent, 1024 × 1024, tir vers la droite) en pièces pour le jeu.

Usage : python3 outils/bvb_canon_sprites.py canon.webp
Sortie : jeux/ball-vs-ball/sprites/canon/{socle,tube,anneau,boulet}.png
Les gros traits noirs du dessin sont retirés (sans_bordure) : il ne reste que des ombres douces.
Le socle ne bouge pas, le tube recule quand le canon tire, l'anneau (en gris) prend la couleur du joueur.
Les trois pièces du canon gardent le même cadre (CADRE) ; les repères en pixels de canon.js en dépendent.
"""
import sys, pathlib
import numpy as np, cv2
from PIL import Image
if len(sys.argv) != 2: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "canon"
SORTIE.mkdir(parents=True, exist_ok=True)
CADRE, BOULET, ECHELLE = (156, 106, 856, 554), (368, 656, 656, 944), 0.4   # canon : 700 × 448 px dans le dessin
COUPE_SOCLE, COUPE_TUBE = 503, 470   # le socle s'arrête après l'anneau ; le tube commence dessous, pour qu'il n'y ait jamais de trou
a = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32)
assert a.shape[:2] == (1024, 1024) and a[3, 3, 3] == 0, "il faut un dessin 1024 x 1024 à fond transparent"
def sans_bordure(a, dedans=5, dehors=10, doux=.75):
    # dedans : pixels repris sur chaque bord des traits ; dehors : pixels retirés autour du dessin ; doux : traits restants changés en ombre
    rgb, al = a[..., :3], a[..., 3]
    clair = (al > 200) & (rgb @ np.array([.3, .59, .11], np.float32) >= 27)
    src = cv2.morphologyEx(cv2.erode(clair.astype(np.uint8), np.ones((5, 5), np.uint8)), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    dist, idx = cv2.distanceTransformWithLabels(1 - src, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(src); t = np.zeros((idx.max() + 1, 2), int); t[idx[ys, xs]] = np.c_[ys, xs]; p = t[idx]
    proche = cv2.GaussianBlur(rgb, (0, 0), 1.2)[p[..., 0], p[..., 1]]; proche = cv2.GaussianBlur(proche, (0, 0), 1.5)
    w = (np.clip(dedans + 3 - dist, 0, 1) * (src == 0))[..., None]
    r = ((1 - w[..., 0]) * (src == 0) * np.clip((14 - dist) / 6, 0, 1) * doux)[..., None]
    out = rgb * (1 - w) + proche * w; out = out * (1 - r) + proche * .62 * r
    # bord extérieur : contour lissé, puis couleur prise un peu à l'intérieur, pour ne laisser aucun liseré irrégulier
    m = cv2.GaussianBlur((cv2.distanceTransform((al > 127).astype(np.uint8), cv2.DIST_L2, 5) > dehors).astype(np.float32), (0, 0), 4)
    dd = cv2.distanceTransform((m > .5).astype(np.uint8), cv2.DIST_L2, 5)
    bord = (np.clip((6 - dd) / 3, 0, 1))[..., None]; out = out * (1 - bord) + proche * bord
    return np.dstack([out, np.clip((m - .5) * 9 + .5, 0, 1) * 255]).astype(np.float32)
a = sans_bordure(a)
xx = np.arange(1024)[None, :].repeat(1024, 0)
rouge = np.clip((a[..., 0] - np.maximum(a[..., 1], a[..., 2]) - 14) / 40, 0, 1) * ((xx > 440) & (xx < 515))
def ecrire(nom, im, cadre):
    i = Image.fromarray(np.clip(im + .5, 0, 255).astype(np.uint8), "RGBA").crop(cadre)
    p = i.convert("RGBa").resize((round(i.width * ECHELLE), round(i.height * ECHELLE)), Image.LANCZOS).convert("RGBA")
    p.save(SORTIE / f"{nom}.png"); print(nom, p.size, (SORTIE / f"{nom}.png").stat().st_size, "octets")
socle = a.copy(); socle[xx > COUPE_SOCLE] = 0
gris = a[..., :3] @ np.array([.3, .59, .11], np.float32)
socle[..., :3] += rouge[..., None] * (gris[..., None] * .8 - socle[..., :3])   # sous l'anneau : gris neutre
tube = a.copy(); tube[xx < COUPE_TUBE] = 0; tube[..., 3] *= 1 - rouge; tube[(xx < 505) & (rouge > 0)] = 0
anneau = np.zeros_like(a); anneau[..., :3] = np.clip(a[..., :1] * 1.12 + a[..., 1:2] * .25, 0, 255); anneau[..., 3] = a[..., 3] * rouge
ecrire("socle", socle, CADRE); ecrire("tube", tube, CADRE); ecrire("anneau", anneau, CADRE); ecrire("boulet", np.where((np.arange(1024)[:, None] > 640)[..., None], a, 0), BOULET)
