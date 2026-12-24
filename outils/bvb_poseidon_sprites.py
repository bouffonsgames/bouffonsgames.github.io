"""Ball vs Ball : découpe la planche de Poséidon niveau 1 (1024 x 1024, fond vert : couronne en haut, harpon en bas).

Usage : python3 outils/bvb_poseidon_sprites.py planche.webp
Sortie : jeux/ball-vs-ball/sprites/poseidon/couronne1.png et harpon.png, et les mêmes avec « _couleur » (parties rouges en gris,
teintées par le jeu à la couleur du joueur). Les coups de pinceau sont lissés, sans toucher aux arêtes.
Le dessous de la couronne (l'intérieur visible) est retiré : le bord du bas suit l'arrondi de la bille.
"""
import sys, pathlib
import numpy as np, cv2
from PIL import Image
if len(sys.argv) != 2: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "poseidon"; SORTIE.mkdir(parents=True, exist_ok=True)
im = np.asarray(Image.open(sys.argv[1]).convert("RGB")); a = im.astype(np.float32)
vert = a[..., 1] - np.maximum(a[..., 0], a[..., 2])                      # fond : vert très au-dessus du rouge et du bleu
fond = float(np.median(vert[:40])); alpha = np.clip(1 - (vert - 6) / (fond * .86 - 6), 0, 1)
n, lab, st, _ = cv2.connectedComponentsWithStats((alpha > .5).astype(np.uint8)); gros = np.isin(lab, [i for i in range(1, n) if st[i, 4] > 2000]).astype(np.uint8)
alpha *= cv2.dilate(gros, np.ones((5, 5), np.uint8))
# couleur des bords : prise juste à l'intérieur, pour ne garder aucun reflet vert
dedans = cv2.erode((alpha > .98).astype(np.uint8), np.ones((5, 5), np.uint8)); _, proche = cv2.distanceTransformWithLabels(1 - dedans, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.nonzero(dedans); t = np.zeros(proche.max() + 1, int); t[proche[ys, xs]] = np.arange(len(ys)); k = t[proche]; plein = im[ys[k], xs[k]]
# lissage : les aplats se fondent, les arêtes restent nettes
l = plein.copy()
for _ in range(7): l = cv2.bilateralFilter(l, 11, 17, 7)
l = l.astype(np.float32); g = l.mean(2, keepdims=True); l = np.clip(g + (l - g) * 1.12, 0, 255); l = np.clip((l - 128) * 1.06 + 131, 0, 255)
rgba = np.dstack([l, alpha * 255])
y, x = np.mgrid[:1024, :1024]; bas = 541 - 37 * np.sqrt(np.clip(1 - ((x - 512) / 266) ** 2, 0, 1)); rgba[..., 3] *= np.where(y < 600, np.clip(bas - y + .5, 0, 1), 1)
def separer(a):
    R = np.maximum(a[..., 0], 1); m = np.maximum(a[..., 1], a[..., 2]); rouge = np.clip(((R - m) / R - .3) / .2, 0, 1) * np.clip((.3 - (a[..., 1] - a[..., 2]) / R) / .1, 0, 1)
    gris = a[..., :3] @ np.array([.3, .59, .11], np.float32); base = a.copy(); rose = np.clip((a[..., 0] - a[..., 1] - 8) / 14, 0, 1) * np.clip((a[..., 2] - a[..., 1] + 24) / 12, 0, 1)   # reflets rosés de la pierre : rendus neutres
    base[..., :3] += np.maximum(rouge, rose)[..., None] * (gris[..., None] - base[..., :3])
    coul = np.zeros_like(a); coul[..., :3] = 255 * (np.clip(a[..., :1] * .9 + a[..., 1:2] * .5, 0, 255) / 255) ** 1.3; coul[..., 3] = a[..., 3] * rouge; return base, coul
for nom, (x0, y0, x1, y1), e in (("couronne1", (172, 82, 852, 552), .5), ("harpon", (74, 636, 950, 926), .56)):
    z = rgba[y0:y1, x0:x1]
    for suf, q in zip(("", "_couleur"), separer(z)):
        i = Image.fromarray(np.clip(q + .5, 0, 255).astype(np.uint8), "RGBA"); i.convert("RGBa").resize((round(i.width * e), round(i.height * e)), Image.LANCZOS).convert("RGBA").save(SORTIE / f"{nom}{suf}.png", optimize=True)
