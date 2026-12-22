"""Ball vs Ball : découpe les dessins du Samouraï (fond transparent, 1024 × 1024) en pièces pour le jeu.

Usage : python3 outils/bvb_samourai_sprites.py niveau_1.webp      (chapeau, dessous, katana)
        python3 outils/bvb_samourai_sprites.py niveau_3.webp 3    (casque, nuque, machoire, katana3)
        python3 outils/bvb_samourai_sprites.py niveau_2.png 2     (masque, corde, bout1, bout2)
Sortie : jeux/ball-vs-ball/sprites/samourai/{chapeau,katana}.png et les mêmes avec « _couleur » (parties rouges en gris,
teintées par le jeu à la couleur du joueur). Repères de samourai.js : chapeau, 7,4 px = 1 unité, centre de la bille en (512, 740) ;
katana, 6,7 px = 1 unité, garde en (300, 760), pointe à droite. Niveau 3 : casque (devant la bille, avec les épaulières), nuque (derrière la
bille) et mâchoire sont rangés à la place exacte qu'ils ont sur l'image modèle : 5,1 px = 1 unité, centre de la bille en (513, 532) ; katana3 : garde en (325, 865). Planche simplifiée (22 décembre, 22 h 09).
"""
import sys, pathlib
import numpy as np
from PIL import Image
if len(sys.argv) not in (2, 3): sys.exit(__doc__)
NIV3 = sys.argv[2:3] == ["3"]
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "samourai"
SORTIE.mkdir(parents=True, exist_ok=True)
a = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32)
assert a.shape[:2] == (1024, 1024) and a[3, 3, 3] == 0, "il faut un dessin 1024 x 1024 à fond transparent"
def niveau3(a):   # range les pièces dans le repère du modèle (1024 x 1024, 5,1 px = 1 unité, centre de la bille en (513, 532))
    import cv2
    yy, xx = np.mgrid[0:1024, 0:1024]; al = a[..., 3:] / 255; pm = np.concatenate([a[..., :3] * al, a[..., 3:]], 2)
    def pose(zone, ech, x, y, X, Y, garde=None):   # le point (x, y) de la planche va en (X, Y)
        q = pm * zone[..., None]; q = q if garde is None else q * garde[..., None]
        return np.clip(cv2.warpAffine(q, np.float32([[ech, 0, X - ech * x], [0, ech, Y - ech * y]]), (1024, 1024), flags=cv2.INTER_AREA if ech < .9 else cv2.INTER_CUBIC), 0, 255)
    sur = lambda bas, haut: haut + bas * (1 - haut[..., 3:] / 255)
    tete = ((xx < 520) & (yy < 520)).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    vif = cv2.GaussianBlur(cv2.morphologyEx((((r - b > 40) & (r > 70)) | ((yy > 295) & (yy < 370) & (xx > 145) & (xx < 375))).astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), (0, 0), .8) / 255.   # masque rouge, cornes et crocs : devant la bille
    f = np.zeros((1026, 1026), np.uint8); plein = (vif > .5).astype(np.uint8); t = plein.copy(); cv2.floodFill(t, f, (2, 2), 1); trous = (t == 0) & (yy > 280)
    devant = np.maximum(vif, np.maximum((yy < 318) & (xx > 92) & (xx < 429), trous)).astype(np.float32)
    lames = np.clip((xx - (128 + (yy - 318) * -.28)) / 1.5, 0, 1) * np.clip(((521 - xx) - (128 + (yy - 318) * -.28)) / 1.5, 0, 1); nuque = np.where(yy < 318, 1, lames).astype(np.float32)   # sans les lames latérales : les épaulières les remplacent
    C = (tete, .96, 260.5, 48, 512.5, 69); casque, arriere = pose(*C, devant), pose(*C, nuque)
    haut = ((yy > 140) & (yy < 500)).astype(np.float32); G = haut * ((xx > 525) & (xx < 765)); D = haut * (xx >= 765)
    casque = sur(casque, pose(G.astype(np.float32), .938, 538, 155, 183, 291)); casque = sur(casque, pose(D.astype(np.float32), .938, 993, 155, 843, 291))
    bille = ((xx - 513) ** 2 + (yy - 532) ** 2 < 243 ** 2).astype(np.float32); o = cv2.GaussianBlur(np.roll(casque[..., 3], 9, 0), (0, 0), 8) * cv2.GaussianBlur(bille, (0, 0), 1) * .72   # ombre douce sur la bille
    ombre = np.dstack([o * .10, o * .01, o * .06, o]); casque = sur(ombre, casque)
    mach = pose(((yy > 540) & (yy < 770)).astype(np.float32), .938, 512, 587, 515, 729)
    return [np.dstack([q[..., :3] / np.maximum(q[..., 3:], 1) * 255, q[..., 3]]).astype(np.float32) for q in (casque, arriere, mach)]
def niveau2(a):   # masque déjà penché (5,4 px = 1 unité, centre de la bille en (712, 518)) ; corde (5,92 px, centre en (457, 477)) et ses deux bouts, qui se balancent
    import cv2
    yy, xx = np.mgrid[0:1024, 0:1024]; corde = (yy > 495) & (yy < 800); bout1 = corde & (xx > 772) & ((yy < 607) | ((xx > 803) & (yy < 645))); bout2 = corde & (xx > 752) & (yy >= 607) & ~bout1 & ((yy > 634) | (xx > 768))
    def garde(m, marge=0):
        q = a.copy(); m = m.astype(np.uint8); m = cv2.dilate(m, np.ones((marge * 2 + 1,) * 2, np.uint8)) if marge else m; q[..., 3] *= m; return q
    c = garde(corde & ~bout1 & ~bout2); d = np.hypot(xx - 457, yy - 477) / 5.92; c[..., 3] *= np.where(xx < 457, np.clip((49.5 - d) * 4, 0, 1), 1)   # à gauche, la corde passe derrière la bille
    o = cv2.GaussianBlur(np.roll(c[..., 3], 9, 0), (0, 0), 6) * .5 * (d < 48); h = c[..., 3:] / 255; al = c[..., 3] + o * (1 - h[..., 0]); c[..., :3] = c[..., :3] * h * 255 / np.maximum(al, 1)[..., None]; c[..., 3] = al   # ombre douce sur la bille
    return garde(yy < 495), c, garde(bout1, 4), garde(bout2, 4)
def yeux(a):   # yeux à la couleur du joueur : bord coloré, cœur blanc, creux foncé autour
    import cv2
    yy, xx = np.mgrid[0:1024, 0:1024]; r, g, b = a[..., 0], a[..., 1], a[..., 2]
    o = ((r > 185) & (g > 110) & (b < 170) & (g - b > 45) & (yy > 308) & (yy < 358) & (((xx > 156) & (xx < 226)) | ((xx > 294) & (xx < 364)))).astype(np.uint8)
    o = cv2.morphologyEx(cv2.morphologyEx(o, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    creux = cv2.GaussianBlur(cv2.dilate(o, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))).astype(np.float32), (0, 0), 3)[..., None]; oeil = cv2.GaussianBlur(o.astype(np.float32), (0, 0), .8)[..., None]
    c = np.clip((cv2.distanceTransform(o, cv2.DIST_L2, 5) - 9) / 7, 0, 1)[..., None]; q = a.copy(); q[..., :3] *= 1 - .82 * creux
    teinte = np.array([255, 30, 30], np.float32) * (1 - c) + 255 * c; q[..., :3] = q[..., :3] * (1 - oeil) + teinte * oeil; return q
NIV2 = sys.argv[2:3] == ["2"]
if NIV2: m2, corde, bout1, bout2 = niveau2(a)
if NIV3: a = yeux(a); casque, arriere, mach = niveau3(a)
def chapeau(a):   # la paille passe devant la bille, l'intérieur gris derrière
    import cv2
    yy = np.mgrid[0:1024, 0:1024][0]; g = ((a[..., 2] - a[..., 0] > -12) & (a[..., 3] > 20) & (yy > 400) & (yy < 500)).astype(np.uint8)
    m = cv2.GaussianBlur(cv2.dilate(g, np.ones((3, 3), np.uint8)) * 255, (0, 0), .8) / 255.; large = cv2.dilate(g, np.ones((9, 9), np.uint8))
    devant, dessous = a.copy(), a.copy(); devant[..., 3] *= 1 - m; dessous[..., 3] *= large; return devant, dessous
def separer(a):   # -> pièce sans le rouge, et rouge seul en gris (d'après la saturation ; l'or et la paille, où le vert dépasse nettement le bleu, sont écartés)
    R = np.maximum(a[..., 0], 1); rouge = np.clip(((R - np.maximum(a[..., 1], a[..., 2])) / R - .3) / .2, 0, 1) * np.clip((.3 - np.abs(a[..., 1] - a[..., 2]) / R) / .1, 0, 1) * np.clip((R - 26) / 26, 0, 1)
    gris = a[..., :3] @ np.array([.3, .59, .11], np.float32)
    base = a.copy(); base[..., :3] += rouge[..., None] * (gris[..., None] - base[..., :3])
    coul = np.zeros_like(a); coul[..., :3] = 255 * (np.clip(a[..., :1] * .88 + a[..., 1:2] * .5, 0, 255) / 255) ** 1.3; coul[..., 3] = a[..., 3] * rouge
    return base, coul
PIECES = ((m2, "masque", (266, 42, 666, 482), .75), (corde, "corde", (170, 500, 790, 680), .7), (bout1, "bout1", (756, 540, 916, 640), .7), (bout2, "bout2", (736, 590, 836, 780), .7)) if NIV2 else ((a, "katana3", (46, 790, 976, 940), .7), (casque, "casque", (178, 64, 848, 606), .9), (arriere, "nuque", (178, 64, 848, 606), .5), (mach, "machoire", (343, 700, 687, 876), .9)) if NIV3 else ((chapeau(a)[0], "chapeau", (50, 196, 974, 480), .42), (chapeau(a)[1], "dessous", (50, 196, 974, 480), .42), (a, "katana", (28, 660, 960, 820), .5))
for source, nom, cadre, ech in PIECES:
    base, coul = separer(source)
    for suf, im in (("", base), ("_couleur", coul)):
        i = Image.fromarray(np.clip(im + .5, 0, 255).astype(np.uint8), "RGBA").crop(cadre)
        p = i.convert("RGBa").resize((round(i.width * ech), round(i.height * ech)), Image.LANCZOS).convert("RGBA")
        p.save(SORTIE / f"{nom}{suf}.png"); print(nom + suf, p.size, (SORTIE / f"{nom}{suf}.png").stat().st_size, "octets")
