"""Ball vs Ball : découpe le dessin de la Tourelle (fond transparent, 1024 × 1024, vers la droite) en pièces pour le jeu.

Usage : python3 outils/bvb_tourelle_sprites.py tourelle.webp
Sortie : jeux/ball-vs-ball/sprites/tourelle/{socle,tete,balle}.png, les mêmes avec « _couleur » (parties rouges en gris,
teintées par le jeu à la couleur du joueur) et tube.png (il recule sous la tête quand il tire).
Les cadres ci-dessous servent de repères dans tourelle.js (en pixels du dessin).
"""
import sys, pathlib
import numpy as np
from PIL import Image
if len(sys.argv) != 2: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "tourelle"
SORTIE.mkdir(parents=True, exist_ok=True)
SOCLE, TETE, TUBE, BALLE = (70, 95, 460, 485), (515, 158, 775, 422), (755, 230, 990, 350), (346, 690, 678, 830)
a = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32)
assert a.shape[:2] == (1024, 1024) and a[3, 3, 3] == 0, "il faut un dessin 1024 x 1024 à fond transparent"
yy, xx = np.mgrid[:1024, :1024]
def ecrire(nom, im, cadre, ech):
    i = Image.fromarray(np.clip(im + .5, 0, 255).astype(np.uint8), "RGBA").crop(cadre)
    p = i.convert("RGBa").resize((round(i.width * ech), round(i.height * ech)), Image.LANCZOS).convert("RGBA")
    p.save(SORTIE / f"{nom}.png"); print(nom, p.size, (SORTIE / f"{nom}.png").stat().st_size, "octets")
rouge = np.clip((a[..., 0] - np.maximum(a[..., 1], a[..., 2]) - 12) / 45, 0, 1); gris = a[..., :3] @ np.array([.3, .59, .11], np.float32)
base = a.copy(); base[..., :3] += rouge[..., None] * (gris[..., None] - base[..., :3])
coul = np.zeros_like(a); coul[..., :3] = np.clip(a[..., :1] * 1.12 + a[..., 1:2] * .3, 0, 255); coul[..., 3] = a[..., 3] * rouge
tete = base.copy(); tete[xx > 766] = 0
for nom, im, cadre, ech in (("socle", base, SOCLE, .5), ("tete", tete, TETE, .5), ("balle", base, BALLE, .4)):
    ecrire(nom, im, cadre, ech); ecrire(nom + "_couleur", coul, cadre, ech)
tube = base.copy(); tube[xx < 757] = 0; ecrire("tube", tube, TUBE, .5)
