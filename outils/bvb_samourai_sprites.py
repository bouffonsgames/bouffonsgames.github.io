"""Ball vs Ball : découpe les dessins du Samouraï (fond transparent, 1024 × 1024) en pièces pour le jeu.

Usage : python3 outils/bvb_samourai_sprites.py niveau_1.webp
Sortie : jeux/ball-vs-ball/sprites/samourai/{chapeau,katana}.png et les mêmes avec « _couleur » (parties rouges en gris,
teintées par le jeu à la couleur du joueur). Repères de samourai.js : chapeau, 7,4 px = 1 unité, centre de la bille en (512, 740) ;
katana, 6,7 px = 1 unité, garde en (300, 760), pointe à droite.
"""
import sys, pathlib
import numpy as np
from PIL import Image
if len(sys.argv) != 2: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "samourai"
SORTIE.mkdir(parents=True, exist_ok=True)
a = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32)
assert a.shape[:2] == (1024, 1024) and a[3, 3, 3] == 0, "il faut un dessin 1024 x 1024 à fond transparent"
seuil = np.where(np.arange(1024)[:, None] < 580, 62, 16)   # chapeau : seuil haut, la paille ne doit pas être prise pour du rouge
rouge = np.clip((a[..., 0] - np.maximum(a[..., 1], a[..., 2]) - seuil) / 40, 0, 1)
rouge *= np.clip((60 - np.abs(a[..., 1] - a[..., 2])) / 25, 0, 1)
gris = a[..., :3] @ np.array([.3, .59, .11], np.float32)
base = a.copy(); base[..., :3] += rouge[..., None] * (gris[..., None] - base[..., :3])
coul = np.zeros_like(a); coul[..., :3] = np.clip(a[..., :1] * 1.12 + a[..., 1:2] * .3, 0, 255); coul[..., 3] = a[..., 3] * rouge
for nom, cadre, ech in (("chapeau", (50, 196, 974, 480), .42), ("katana", (28, 660, 960, 820), .5)):
    for suf, im in (("", base), ("_couleur", coul)):
        i = Image.fromarray(np.clip(im + .5, 0, 255).astype(np.uint8), "RGBA").crop(cadre)
        p = i.convert("RGBa").resize((round(i.width * ech), round(i.height * ech)), Image.LANCZOS).convert("RGBA")
        p.save(SORTIE / f"{nom}{suf}.png"); print(nom + suf, p.size, (SORTIE / f"{nom}{suf}.png").stat().st_size, "octets")
