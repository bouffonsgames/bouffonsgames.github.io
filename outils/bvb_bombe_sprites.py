"""Ball vs Ball : prépare le dessin de la Bombe (fond transparent, 1024 × 1024, centrée) pour le jeu.

Usage : python3 outils/bvb_bombe_sprites.py bombe.webp
Sortie : jeux/ball-vs-ball/sprites/bombe/{bombe,bombe_couleur}.png (« _couleur » : anneau et voyant en gris, teintés par
le jeu à la couleur du joueur). Repères de bombe.js : centre (512, 512), coque de 357 px de rayon, voyant de 76 px.
"""
import sys, pathlib
import numpy as np
from PIL import Image
if len(sys.argv) != 2: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "bombe"
SORTIE.mkdir(parents=True, exist_ok=True)
CADRE, COTE = (148, 148, 876, 876), 260
a = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32)
assert a.shape[:2] == (1024, 1024) and a[3, 3, 3] == 0, "il faut un dessin 1024 x 1024 à fond transparent"
rouge = np.clip((a[..., 0] - np.maximum(a[..., 1], a[..., 2]) - 12) / 45, 0, 1); gris = a[..., :3] @ np.array([.3, .59, .11], np.float32)
base = a.copy(); base[..., :3] += rouge[..., None] * (gris[..., None] - base[..., :3])
coul = np.zeros_like(a); coul[..., :3] = np.clip(a[..., :1] * 1.12 + a[..., 1:2] * .3, 0, 255); coul[..., 3] = a[..., 3] * rouge
for nom, im in (("bombe", base), ("bombe_couleur", coul)):
    p = Image.fromarray(np.clip(im + .5, 0, 255).astype(np.uint8), "RGBA").crop(CADRE).convert("RGBa").resize((COTE, COTE), Image.LANCZOS).convert("RGBA")
    p.save(SORTIE / f"{nom}.png"); print(nom, p.size, (SORTIE / f"{nom}.png").stat().st_size, "octets")
