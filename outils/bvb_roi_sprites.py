"""Ball vs Ball : découpe les trois planches du Roi (1024 x 1024, fond transparent ou blanc) en pièces pour le jeu.

Usage : python3 outils/bvb_roi_sprites.py prehistoire.webp moyen_age.webp futur.webp
Sortie : jeux/ball-vs-ball/sprites/roi/<piece><niveau>.png, et la même avec « _couleur » (parties rouges en gris, teintées par le jeu à la
couleur du joueur). Pièces : couronne, soldat, bouclier, arme (de près), tir (à distance), et fleche2.
Le script affiche la table PIECES à recopier dans roi.js : [x, y, largeur, hauteur] en unités, autour du point d'accroche
(couronne : haut de la bille ; soldat : son centre ; armes : la main).
"""
import sys, pathlib, json
import numpy as np, cv2
from PIL import Image
if len(sys.argv) != 4: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "roi"; SORTIE.mkdir(parents=True, exist_ok=True)
# nom : (cadre, point d'accroche, pixels par unité). Unité : la bille du chef a un rayon de 48, le soldat un rayon de 15.
ZONES = [
 {"couronne1": ((20, 60, 560, 362), (290, 250), 7), "soldat1": ((605, 15, 935, 345), (770, 215), 8.2), "bouclier1": ((100, 455, 212, 762), (124, 610), 7), "arme1": ((468, 352, 880, 582), (551, 471), 8.5), "tir1": ((130, 812, 852, 968), (480, 890), 12)},
 {"couronne2": ((18, 30, 542, 360), (280, 290), 7), "soldat2": ((628, 66, 892, 420), (760, 300), 7.4), "bouclier2": ((90, 462, 228, 778), (124, 620), 7), "arme2": ((480, 415, 906, 598), (554, 506), 9), "tir2": ((340, 728, 468, 990), (378, 860), 6), "fleche2": ((498, 826, 906, 952), (700, 890), 13)},
 {"couronne3": ((28, 42, 532, 384), (280, 290), 6.78), "soldat3": ((612, 72, 908, 374), (760, 240), 8.2), "bouclier3": ((132, 466, 282, 772), (161, 620), 5.6), "arme3": ((440, 468, 862, 546), (524, 506), 9), "tir3": ((408, 806, 792, 984), (537, 863), 9)}]
def detourer(im):   # fond blanc -> transparent, sans liseré : près du bord, la couleur est celle de l'intérieur et l'opacité se déduit du mélange avec le blanc
    a = np.array(im.convert("RGBA")).astype(np.float32)
    if a[3, 3, 3] == 0: return a
    c = a[..., :3]; clair = (c.min(2) > 244).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(clair, connectivity=4)
    fond = np.isin(lab, [i for i in range(1, n) if st[i, 4] > 150]).astype(np.uint8)
    objet = 1 - fond; n, lab, st, _ = cv2.connectedComponentsWithStats(objet, connectivity=8); objet = np.isin(lab, [i for i in range(1, n) if st[i, 4] > 1500]).astype(np.uint8)
    dedans = cv2.erode(objet, np.ones((7, 7), np.uint8)); fin = objet & (1 - cv2.dilate(dedans, np.ones((9, 9), np.uint8)))   # morceaux très fins : gardés tels quels
    _, proche = cv2.distanceTransformWithLabels(1 - dedans, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(dedans); table = np.zeros(proche.max() + 1, int); table[proche[ys, xs]] = np.arange(len(ys)); k = table[proche]
    F = c[ys[k], xs[k]]; bord = (objet == 1) & (dedans == 0) & (fin == 0); v = F - 255; al = np.clip(((c - 255) * v).sum(2) / np.maximum((v * v).sum(2), 1), 0, 1)
    s = np.zeros_like(a); s[..., :3] = np.where(bord[..., None], F, c); s[..., 3] = 255 * np.where(bord, np.clip(al * 1.04, 0, 1), objet)
    return s
def separer(a):   # pièce sans le rouge, et rouge seul en gris ; le bois, le cuir et l'or (vert nettement au-dessus du bleu) sont écartés
    R = np.maximum(a[..., 0], 1); m = np.maximum(a[..., 1], a[..., 2]); rouge = np.clip(((R - m) / R - .16) / .2, 0, 1) * np.clip((.2 - (a[..., 1] - a[..., 2]) / R) / .07, 0, 1) * np.clip((R - 26) / 26, 0, 1)
    gris = a[..., :3] @ np.array([.3, .59, .11], np.float32); base = a.copy(); base[..., :3] += rouge[..., None] * (gris[..., None] - base[..., :3])
    coul = np.zeros_like(a); coul[..., :3] = 255 * (np.clip(a[..., :1] * .88 + a[..., 1:2] * .5, 0, 255) / 255) ** 1.3; coul[..., 3] = a[..., 3] * rouge; return base, coul
table = {}
for f, zones in zip(sys.argv[1:], ZONES):
    a = detourer(Image.open(f))
    for nom, ((x0, y0, x1, y1), (cx, cy), e) in zones.items():
        q = a.copy()
        if nom == "tir2": q[768:952, :370, 3] = 0   # la corde est dessinée par le jeu, qui la tend
        z = q[y0:y1, x0:x1]; bord = np.concatenate([z[0, :, 3], z[-1, :, 3], z[:, 0, 3], z[:, -1, 3]]).max(); assert bord < 30, (nom, "touche son cadre", bord)
        for suf, im in zip(("", "_couleur"), separer(z)):
            i = Image.fromarray(np.clip(im + .5, 0, 255).astype(np.uint8), "RGBA"); k = min(1, 4.6 / e) if not nom.startswith("couronne") else .62
            i.convert("RGBa").resize((round(i.width * k), round(i.height * k)), Image.LANCZOS).convert("RGBA").save(SORTIE / f"{nom}{suf}.png")
        table[nom] = [round(v, 2) for v in ((x0 - cx) / e, (y0 - cy) / e, (x1 - x0) / e, (y1 - y0) / e)]
print(json.dumps(table))
