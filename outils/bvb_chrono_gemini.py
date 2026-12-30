#!/usr/bin/env python3
# Ball vs Ball : pièces du Chronomancien dessinées par Gemini (fond blanc, rouge = couleur du joueur). Elles remplacent celles de bvb_chrono_pieces.py : ne plus relancer cet ancien outil pour ces pièces.
# Usage : python3 outils/bvb_chrono_gemini.py chapeau|cle|engrenage|cadran|grande|petite|aura image.png   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "chrono")
JOUEURS = [None, (212, 1.0, 1.02), (150, 0.95, 0.82), (43, 1.0, 1.1)]   # teinte (degrés), saturation, clarté ; None : le rouge d'origine
PIECES = {   # toile, place du dessin dedans, teinté par joueur, trous à vider
    "chapeau": ((500, 390), (31, 35, 469, 328), True, False),
    "cle": ((280, 280), (9, 19, 268, 261), True, True),
    "engrenage": ((608, 608), (11, 11, 597, 597), False, True),
}

def detourer(im, trous=False, seuil=26):
    """Fond blanc relié au bord → transparent ; le bord est nettoyé de son blanc."""
    a = np.asarray(im.convert("RGB")).astype(np.float32); H, W = a.shape[:2]; ecart = 255 - a.min(2)
    proche = (ecart < seuil).astype(np.uint8); m = np.zeros((H + 2, W + 2), np.uint8); fond = proche.copy()
    cv2.floodFill(fond, m, (0, 0), 2)
    if trous:   # les blancs enfermés dans la pièce (anneaux de la clé, milieu de la roue)
        n, lab, st, _ = cv2.connectedComponentsWithStats((fond == 1).astype(np.uint8))
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] > 4000: fond[lab == i] = 2
    plein = (fond != 2).astype(np.uint8)
    plein = cv2.erode(plein, np.ones((3, 3), np.uint8)); alpha = cv2.GaussianBlur(plein.astype(np.float32), (0, 0), 0.9)
    sur = cv2.erode(plein, np.ones((5, 5), np.uint8)); _, lab = cv2.distanceTransformWithLabels(1 - sur, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(sur); table = np.zeros((lab.max() + 1, 3), np.float32); table[lab[ys, xs]] = a[ys, xs]; coul = np.where(sur[..., None] > 0, a, table[lab])   # le bord prend la couleur de l'intérieur
    return coul, alpha

def teinter(c, j, zone=None):
    if j is None: return c
    h = cv2.cvtColor(np.clip(c / 255, 0, 1).astype(np.float32), cv2.COLOR_RGB2HSV); d = np.minimum(h[..., 0], 360 - h[..., 0])
    k = np.clip((20 - d) / 8, 0, 1) * np.clip((h[..., 1] - .5) / .15, 0, 1); k = (cv2.GaussianBlur(k, (0, 0), .8) if zone is None else zone)[..., None]
    n = h.copy(); n[..., 0] = j[0]; n[..., 1] = np.clip(h[..., 1] * j[1], 0, 1); n[..., 2] = np.clip(h[..., 2] * j[2], 0, 1)
    return c * (1 - k) + cv2.cvtColor(n, cv2.COLOR_HSV2RGB) * 255 * k

def cadran(fichier):
    """L'intérieur prend la teinte sombre du joueur et laisse voir un peu l'arène (80 %), comme avant ; les repères et le cadre restent pleins."""
    coul, al = detourer(Image.open(fichier), seuil=8); H, W = al.shape; Y, X = np.mgrid[0:H, 0:W]; r = np.hypot(X - 511.5, Y - 511.5)
    dedans = cv2.GaussianBlur(((coul.max(2) < 95) & (r < 372)).astype(np.float32), (0, 0), 1)
    al = np.clip(427.5 - r, 0, 1).astype(np.float32); cadre = np.clip((r - 380.5) / 2, 0, 1).astype(np.float32)   # cercle exact ; tout le cadre est teinté, reflets compris
    for i, (j, fond) in enumerate(zip(JOUEURS, [(85, 33, 57), (23, 60, 111), (20, 75, 70), (92, 74, 43)])):
        c = teinter(coul, j, cadre); c = c * (1 - dedans[..., None]) + c * (np.array(fond, np.float32) / (52, 40, 56)) * dedans[..., None]; a = al * (1 - .2 * dedans)
        ecrire(f"cadran{i}", c, a, (648, 648), 301 / 428.5, (511.5, 511.5), (324, 324))

def aiguille(nom, fichier):   # (toile, axe dans la toile, longueur de l'axe à la pointe)
    toile, axe, L = {"grande": ((416, 104), 80, 304), "petite": ((296, 104), 48, 194)}[nom]
    coul, al = detourer(Image.open(fichier), seuil=8); ecrire(nom, coul, al, toile, L / (940 - 243), (243, 511.5), (axe, 52))

def aura(fichier):
    """Lumière rouge sur blanc → lumière à la couleur du joueur, transparente ; les grands repères passent en crème pour se voir sur le sol sombre."""
    a = np.asarray(Image.open(fichier).convert("RGB")).astype(np.float32); e = 255 - a.min(2); e[e < 3] = 0
    # Une vraie zone : le cercle intérieur et le rond du milieu sont enlevés, et la lueur du bord descend sans coupure jusqu'au centre.
    H, W = e.shape; Y, X = np.mgrid[0:H, 0:W]; r = np.hypot(X - 511.5, Y - 511.5); n = np.round(r).astype(int); fond = np.array([np.median(e[n == k]) for k in range(500)], np.float32)
    reperes = np.where(r > 368, np.clip(e - fond[np.minimum(n, 499)] - 6, 0, None), 0); lueur = 185 * (.04 + .50 * np.clip(r / 427, 0, 1) ** 1.9) * np.clip(r / 60, 0, 1); lueur = lueur + reperes * np.clip(1.15 - lueur / 420, 0, 1)
    k = np.clip((r - 423.5) / 3, 0, 1); e = (np.maximum(lueur, 0) * (1 - k) + e * k).astype(np.float32); vifs = (255 - a.min(2)).astype(np.float32)
    al = np.clip(e / 185, 0, 1); rep = cv2.GaussianBlur(np.clip((vifs - 188) / 14, 0, 1), (0, 0), .8)[..., None]
    for i, h in enumerate(["#ff6a74", "#6fb8ff", "#5fe39a", "#ffd465"]):
        c = np.array([int(h[k:k + 2], 16) for k in (1, 3, 5)], np.float32); ecrire(f"aura{i}", c * (1 - rep) + np.array((255, 248, 226), np.float32) * rep, al, (760, 760), 330 / 440, (511.5, 511.5), (380, 380))

def ecrire(nom, c, a, toile, k, d, v):   # le point d de l'image tombe sur le point v de la toile
    M = np.float32([[k, 0, v[0] - k * d[0]], [0, k, v[1] - k * d[1]]]); s = 4; Mg = M * s
    p = cv2.warpAffine(np.dstack([c * a[..., None], a * 255]).astype(np.float32), Mg, (toile[0] * s, toile[1] * s), flags=cv2.INTER_LINEAR); p = cv2.resize(p, toile, interpolation=cv2.INTER_AREA)
    q = np.maximum(p[..., 3:] / 255, 1e-4); p[..., :3] = np.where(q > .002, p[..., :3] / q, 0); Image.fromarray(np.clip(p.round(), 0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=92, method=6); print(nom)

def ranger(nom, fichier):
    (W, H), (x0, y0, x1, y1), joueur, trous = PIECES[nom]; coul, al = detourer(Image.open(fichier), trous); ys, xs = np.nonzero(al > .03); b = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    k = min((x1 - x0) / (b[2] - b[0]), (y1 - y0) / (b[3] - b[1])); w, h = round((b[2] - b[0]) * k), round((b[3] - b[1]) * k)
    for i, j in enumerate(JOUEURS if joueur else [None]):
        c, a = teinter(coul, j)[b[1]:b[3], b[0]:b[2]], al[b[1]:b[3], b[0]:b[2]]; p = cv2.resize(np.dstack([c * a[..., None], a * 255]), (w, h), interpolation=cv2.INTER_AREA); q = np.maximum(p[..., 3:] / 255, 1e-4); p[..., :3] = np.where(q > .002, p[..., :3] / q, 0)
        o = Image.new("RGBA", (W, H)); o.paste(Image.fromarray(np.clip(p.round(), 0, 255).astype(np.uint8), "RGBA"), ((x0 + x1 - w) // 2, (y0 + y1 - h) // 2 if trous else y1 - h)); o.save(os.path.join(ICI, f"{nom}{i if joueur else ''}.webp"), quality=92, method=6)
    print(nom, (w, h))
if __name__ == "__main__":
    n, f = sys.argv[1:3]
    if n in ("grande", "petite"): aiguille(n, f)
    elif n in ("cadran", "aura"): globals()[n](f)
    else: ranger(n, f)
