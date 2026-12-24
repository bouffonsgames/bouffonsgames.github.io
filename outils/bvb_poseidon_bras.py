"""Ball vs Ball : découpe la planche des bras de Poséidon niveau 2 (fond vert : tentacule, petite patte, canon à eau, de haut en bas).

Usage : python3 outils/bvb_poseidon_bras.py planche.png
Sortie : jeux/ball-vs-ball/sprites/poseidon/{bras,patte,canon}{0..3}.webp, une version par couleur de joueur (rouge, bleu, vert, or).
Le tentacule et la patte sont redressés (racine à gauche, ventouses en bas) : c'est poseidon.js qui les plie. Coups de pinceau lissés.
"""
import sys, pathlib
import numpy as np, cv2
from PIL import Image
if len(sys.argv) != 2: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "poseidon"
im = np.asarray(Image.open(sys.argv[1]).convert("RGB")); a = im.astype(np.float32); H, W = a.shape[:2]; e = W / 1024
vert = a[..., 1] - np.maximum(a[..., 0], a[..., 2]); fond = float(np.median(vert[:40])); al = np.clip(1 - (vert - 6) / (fond * .86 - 6), 0, 1)
n, lab, st, _ = cv2.connectedComponentsWithStats((al > .5).astype(np.uint8)); g = sorted([i for i in range(1, n) if st[i, 4] > 3000], key=lambda i: st[i, 1])
# couleur des bords : prise juste à l'intérieur, pour ne garder aucun reflet vert ; puis lissage
ded = cv2.erode((al > .98).astype(np.uint8), np.ones((5, 5), np.uint8)); _, pr = cv2.distanceTransformWithLabels(1 - ded, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.nonzero(ded); t = np.zeros(pr.max() + 1, int); t[pr[ys, xs]] = np.arange(len(ys)); k = t[pr]; p = im[ys[k], xs[k]]
for _ in range(6): p = cv2.bilateralFilter(p, 11, 16, 7)
p = p.astype(np.float32); m = p.mean(2, keepdims=True); p = np.clip(m + (p - m) * 1.08, 0, 255)
COUL = np.array([[238, 38, 56], [31, 134, 242], [20, 189, 104], [247, 174, 12]], np.float32)
def teinte(p, q, force):   # rouge (franc ou rosé) -> couleur du joueur : part de couleur + part de blanc
    r, v, b = p[..., 0], p[..., 1], p[..., 2]; w = np.minimum(v, b); rouge = np.clip((r - np.maximum(v, b) - 14) / 30, 0, 1) * np.clip((46 - (v - b)) / 22, 0, 1)
    f = (r - w) / 200 * force; c = COUL[q]; mc = c.min(); out = (w - 8)[..., None] + (mc - 38) * np.clip(f, 0, 1)[..., None] + f[..., None] * (c - mc)
    return np.clip(p + (out - p) * rouge[..., None], 0, 255)
def sauver(nom, rgb, al, ech):
    i = Image.fromarray(np.dstack([rgb, al * 255]).clip(0, 255).astype(np.uint8), "RGBA").convert("RGBa")
    i.resize((round(i.width * ech), round(i.height * ech)), Image.LANCZOS).convert("RGBA").save(SORTIE / f"{nom}.webp", quality=92, method=6)
for nom, i, h in (("bras", g[0], 230), ("patte", g[1], 190)):
    x, y, w, hh, _ = st[i]; x -= 2; w += 4; msk = lab == i; j = np.arange(w)
    b = [np.nonzero(msk[:, min(W - 1, x + c)])[0] for c in j]; ok = np.array([len(z) > 0 for z in b]); mil = np.interp(j, j[ok], [(z[0] + z[-1]) / 2 for z in b if len(z)])
    s = (j > w * .05) & (j < w * .98); mil = np.polyval(np.polyfit(j[s] / w, mil[s], 5), np.clip(j / w, .05, .99))   # axe lissé, sans suivre les bosses des ventouses
    h = int(h * e); mx = np.tile((x + j).astype(np.float32), (h, 1)); my = (np.arange(h)[:, None] - h / 2 + mil[None]).astype(np.float32)
    rgb = cv2.remap(p, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); A = cv2.remap((al * cv2.dilate(msk.astype(np.uint8), np.ones((5, 5)))).astype(np.float32), mx, my, cv2.INTER_LINEAR, borderValue=0)
    for q in range(4): sauver(f"{nom}{q}", teinte(rgb, q, 1.12), A, .75 / e)
x, y, w, hh, _ = st[g[2]]; s = np.s_[y - 3:y + hh + 3, x - 3:x + w + 3]
for q in range(4): sauver(f"canon{q}", teinte(p[s], q, 1.1), al[s], .62 / e)
