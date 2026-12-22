"""Ball vs Ball : découpe le dessin de la Tête chercheuse (fond transparent, 1024 × 1024, vers la droite) en pièces pour le jeu.

Usage : python3 outils/bvb_missile_sprites.py missile.png
Sortie : jeux/ball-vs-ball/sprites/missile/{lanceur,lanceur_couleur,missile,missile_couleur}.png
Les pièces « _couleur » sont les parties rouges en gris : le jeu les teinte à la couleur du joueur.
Les cadres ci-dessous servent de repères dans missile.js (en pixels du dessin).
"""
import sys, pathlib
import numpy as np
from PIL import Image
if len(sys.argv) != 2: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "missile"
SORTIE.mkdir(parents=True, exist_ok=True)
LANCEUR, MISSILE, ECHELLE = (140, 88, 840, 552), (180, 622, 830, 958), 0.4   # 700 × 464 px et 650 × 336 px
a = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32)
assert a.shape[:2] == (1024, 1024) and a[3, 3, 3] == 0, "il faut un dessin 1024 x 1024 à fond transparent"
rouge = np.clip((a[..., 0] - np.maximum(a[..., 1], a[..., 2]) - 12) / 45, 0, 1)
def ecrire(nom, im, cadre):
    i = Image.fromarray(np.clip(im + .5, 0, 255).astype(np.uint8), "RGBA").crop(cadre)
    p = i.convert("RGBa").resize((round(i.width * ECHELLE), round(i.height * ECHELLE)), Image.LANCZOS).convert("RGBA")
    p.save(SORTIE / f"{nom}.png"); print(nom, p.size, (SORTIE / f"{nom}.png").stat().st_size, "octets")
gris = a[..., :3] @ np.array([.3, .59, .11], np.float32)
base = a.copy(); base[..., :3] += rouge[..., None] * (gris[..., None] - base[..., :3])   # sous la couleur : gris neutre
coul = np.zeros_like(a); coul[..., :3] = np.clip(a[..., :1] * 1.12 + a[..., 1:2] * .3, 0, 255); coul[..., 3] = a[..., 3] * rouge
for nom, cadre in (("lanceur", LANCEUR), ("missile", MISSILE)): ecrire(nom, base, cadre); ecrire(nom + "_couleur", coul, cadre)
