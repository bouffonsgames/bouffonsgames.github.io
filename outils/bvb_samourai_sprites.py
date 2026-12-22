"""Ball vs Ball : découpe les dessins du Samouraï (fond transparent, 1024 × 1024) en pièces pour le jeu.

Usage : python3 outils/bvb_samourai_sprites.py niveau_1.webp      (chapeau, katana)
        python3 outils/bvb_samourai_sprites.py sabre_niveau_3.webp 3 modele_niveau_3.webp    (katana3, puis casque et machoire)
Sortie : jeux/ball-vs-ball/sprites/samourai/{chapeau,katana}.png et les mêmes avec « _couleur » (parties rouges en gris,
teintées par le jeu à la couleur du joueur). Repères de samourai.js : chapeau, 7,4 px = 1 unité, centre de la bille en (512, 740) ;
katana, 6,7 px = 1 unité, garde en (300, 760), pointe à droite. Niveau 3 : casque et mâchoire sont détourés dans l'image modèle (bille
comprise), donc déjà à leur place : 5,1 px = 1 unité, centre de la bille en (513, 532) ; katana3, 7 px, garde en (291, 908). Les traits noirs qui restent dans le dessin du niveau 3 sont adoucis ici (`sans_traits`).
"""
import sys, pathlib
import numpy as np
from PIL import Image
if len(sys.argv) not in (2, 4): sys.exit(__doc__)
NIV3 = sys.argv[2:3] == ["3"]
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "samourai"
SORTIE.mkdir(parents=True, exist_ok=True)
a = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32)
assert a.shape[:2] == (1024, 1024) and a[3, 3, 3] == 0, "il faut un dessin 1024 x 1024 à fond transparent"
def sans_traits(a):   # efface les traits noirs fins (fermeture) et rogne le liseré noir du bord
    import cv2
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)); al = a[..., 3].astype(np.uint8); dedans = (al > 200).astype(np.uint8)
    rgb = a[..., :3].astype(np.uint8).copy(); rgb[dedans == 0] = 0
    lum = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY); ferme = cv2.morphologyEx(lum, cv2.MORPH_CLOSE, k)
    trait = np.clip((ferme.astype(np.float32) - lum - 10) / 22, 0, 1) * np.clip((78 - lum.astype(np.float32)) / 30, 0, 1)
    trait = cv2.GaussianBlur(trait, (0, 0), .8)
    m = ((trait > .12) & (dedans == 1)).astype(np.uint8); m |= cv2.morphologyEx(dedans, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) & dedans & (lum < 45)
    net = cv2.inpaint(rgb, m, 4, cv2.INPAINT_TELEA).astype(np.float32); f = np.clip(trait * 1.5, 0, 1)[..., None] * .8
    r = a.copy(); r[..., :3] += f * (net * .9 - r[..., :3])
    r[..., 3] = np.minimum(a[..., 3], cv2.GaussianBlur(cv2.erode(al, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))), (0, 0), .7)); return r
def masque(poly):   # polygone lissé
    import cv2
    m = np.zeros((4096, 4096), np.uint8); cv2.fillPoly(m, [np.round((np.array(poly, np.float32) + .5) * 4).astype(np.int32)], 255); return cv2.resize(m, (1024, 1024), interpolation=cv2.INTER_AREA)
def modele(chemin):   # casque, épaulières et mâchoire, détourés à l'intérieur de leur contour noir
    import cv2
    im = np.array(Image.open(chemin).convert("RGB")); I = im.astype(np.int16); r, g, b = I[..., 0], I[..., 1], I[..., 2]; F = np.zeros((1024, 1024), bool)
    bleu = ((b - r > 26) & (b - g > 14)) | ((b - r > 18) & (r > 70) & (b > 95) & (b - g > 12)); bille = (r - g > 95) & (r - b > 70)
    for M, graines in ((bleu, [(10, 10), (10, 1000), (320, 340)]), (bille, [(600, 400), (460, 350), (460, 690)])):
        _, l = cv2.connectedComponents(M.astype(np.uint8), connectivity=4)
        for y, x in graines:
            if l[y, x]: F |= l == l[y, x]
    cou = [(320, 60), (513, 60), (513, 480), (425, 480), (425, 436), (385, 436), (384, 393), (366, 386), (377, 362), (375, 350), (366, 333), (354, 321), (359, 300), (367, 283), (352, 262), (320, 220)]
    epaule = [(246, 348), (267, 324), (287, 298), (294, 292), (302, 292), (320, 297), (340, 309), (355, 323), (367, 339), (374, 354), (375, 362), (369, 376), (354, 393), (340, 412), (333, 423), (328, 425), (312, 454), (307, 457), (303, 460), (285, 499), (279, 501), (267, 540), (261, 542), (254, 543), (252, 557), (250, 575),
              (242, 599), (237, 600), (220, 588), (220, 567), (212, 567), (202, 574), (185, 548), (201, 512), (202, 505), (201, 483), (214, 495), (218, 490), (231, 468), (229, 455), (229, 443), (239, 450), (242, 447), (255, 424), (254, 404), (266, 411), (270, 407), (277, 396), (280, 388), (292, 377), (280, 366), (262, 358)]
    mach = [(352, 707), (370, 721), (396, 731), (402, 739), (408, 756), (418, 771), (421, 741), (427, 730), (433, 745), (446, 766), (456, 776), (458, 769), (463, 768), (469, 779), (478, 789), (480, 785), (550, 785), (553, 788), (560, 769), (565, 768), (571, 780), (574, 779), (590, 761), (602, 730), (608, 745), (609, 770), (620, 763), (628, 736), (634, 731), (655, 723), (677, 707),
            (681, 712), (675, 728), (661, 752), (660, 776), (650, 784), (625, 797), (611, 812), (601, 837), (580, 853), (557, 869), (540, 862), (512, 859), (488, 862), (474, 869), (450, 853), (430, 837), (421, 815), (405, 797), (382, 786), (370, 775), (368, 755), (358, 735), (350, 718)]
    sym = lambda q: [(1026 - x, y) for x, y in q]
    tete = ((masque(cou) > 100) | (masque(sym(cou)) > 100)) & ~F; _, l, st, _ = cv2.connectedComponentsWithStats(tete.astype(np.uint8)); tete = (l == 1 + st[1:, 4].argmax()).astype(np.uint8)
    f = np.zeros((1026, 1026), np.uint8); t2 = tete.copy(); cv2.floodFill(t2, f, (2, 2), 1); tete |= (t2 == 0).astype(np.uint8)   # bouche les trous
    tete = cv2.GaussianBlur(cv2.erode(tete * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))), (0, 0), .9)
    haut = np.maximum(tete, np.maximum(masque(epaule), masque(sym(epaule)))); f2 = cv2.morphologyEx(haut, cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8)); f2[:, 384:643] = 0; f2[:318] = 0; f2[386:] = 0; haut = np.maximum(haut, f2); bas = masque(mach); out = np.zeros((1024, 1024, 4), np.float32); out[..., :3] = im; out[..., 3] = np.maximum(haut, bas); return out
if NIV3: a = sans_traits(a); m3 = sans_traits(modele(sys.argv[3]))
def separer(a):   # -> pièce sans le rouge, et rouge seul en gris
    seuil = 45 if NIV3 else np.where(np.arange(1024)[:, None] < 580, 62, 16)   # chapeau : seuil haut, la paille ne doit pas être prise pour du rouge
    rouge = np.clip((a[..., 0] - np.maximum(a[..., 1], a[..., 2]) - seuil) / 40, 0, 1)
    rouge *= np.clip((60 - np.abs(a[..., 1] - a[..., 2])) / 25, 0, 1)
    if NIV3:   # d'après la saturation, pour prendre aussi les rouges sombres ; l'or (vert bien plus fort que le bleu) est écarté
        R = np.maximum(a[..., 0], 1); rouge = np.clip(((R - np.maximum(a[..., 1], a[..., 2])) / R - .3) / .2, 0, 1) * np.clip((.3 - np.abs(a[..., 1] - a[..., 2]) / R) / .1, 0, 1) * np.clip((R - 26) / 26, 0, 1)
    gris = a[..., :3] @ np.array([.3, .59, .11], np.float32)
    base = a.copy(); base[..., :3] += rouge[..., None] * (gris[..., None] - base[..., :3])
    coul = np.zeros_like(a); coul[..., :3] = np.clip(a[..., :1] * (.88 if NIV3 else 1.12) + a[..., 1:2] * (.5 if NIV3 else .3), 0, 255); coul[..., 3] = a[..., 3] * rouge
    return base, coul
PIECES = ((a, "katana3", (46, 848, 976, 974), .7), (m3, "casque", (178, 64, 848, 606), .9), (m3, "machoire", (343, 700, 687, 876), .9)) if NIV3 else ((a, "chapeau", (50, 196, 974, 480), .42), (a, "katana", (28, 660, 960, 820), .5))
for source, nom, cadre, ech in PIECES:
    base, coul = separer(source)
    for suf, im in (("", base), ("_couleur", coul)):
        i = Image.fromarray(np.clip(im + .5, 0, 255).astype(np.uint8), "RGBA").crop(cadre)
        p = i.convert("RGBa").resize((round(i.width * ech), round(i.height * ech)), Image.LANCZOS).convert("RGBA")
        p.save(SORTIE / f"{nom}{suf}.png"); print(nom + suf, p.size, (SORTIE / f"{nom}{suf}.png").stat().st_size, "octets")
