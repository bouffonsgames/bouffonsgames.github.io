#!/usr/bin/env python3
# Ball vs Ball : peint les pièces du Chronomancien (chapeau, clé, engrenage, aiguilles, cadran) dans jeux/ball-vs-ball/sprites/chrono/.
# Style de la maison : figurine en vinyle mat, sans contour, longs dégradés, une lumière douce en haut à gauche.
# Usage : python3 outils/bvb_chrono_pieces.py   (numpy, opencv-python, pillow)
import os, math
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "chrono")
SS = 3                                  # suréchantillonnage des formes
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
rampe = lambda *h: [hexa(x) for x in h]
OR, ACIER, OS = rampe("#a45f10", "#efb035", "#ffe190"), rampe("#333f58", "#64748f", "#a5b4ca"), rampe("#bda47a", "#efe3c6", "#fffbef")
NUIT = rampe("#1b2338", "#2f3b57", "#4a5878")
JOUEURS = [rampe("#8a1220", "#d92f3a", "#ff8088"), rampe("#0d4a8c", "#1f7fe0", "#7cc0ff"), rampe("#07663a", "#17ad60", "#78e6ab"), rampe("#a36a00", "#eba914", "#ffdf80")]

class Toile:
    """Repère : unités de la bille (rayon 48), centre en (cx, cy)."""
    def __init__(s, w, h, cx, cy, k):
        s.w, s.h, s.cx, s.cy, s.k = w, h, cx, cy, k * SS
        s.W, s.H = round(w * s.k), round(h * s.k); s.c = np.zeros((s.H, s.W, 3), np.float32); s.a = np.zeros((s.H, s.W), np.float32)
    def pts(s, P): return np.round((np.array(P, np.float64) + [s.cx, s.cy]) * s.k * 16).astype(np.int32)
    def masque(s, *polys, trous=()):
        m = np.zeros((s.H, s.W), np.uint8)
        for p in polys: cv2.fillPoly(m, [s.pts(p)], 255, cv2.LINE_AA, 4)
        for p in trous: cv2.fillPoly(m, [s.pts(p)], 0, cv2.LINE_AA, 4)
        return m.astype(np.float32) / 255
    def peindre(s, m, r, rond=6., relief=1., alpha=1., ombre=0.):
        """m : forme ; r : (ombre, couleur, lumière) ; rond : largeur du bord arrondi ; ombre : ombre douce portée sur ce qui est dessous."""
        if ombre:
            o = cv2.GaussianBlur(m, (0, 0), ombre * s.k * 0.6); o = np.roll(o, (round(ombre * s.k * .7), round(ombre * s.k * .35)), (0, 1)) * .5
            s.c *= (1 - o * .62)[..., None]
        d = cv2.distanceTransform((m > .5).astype(np.uint8), cv2.DIST_L2, 5) / s.k; u = np.clip(d / rond, 0, 1)
        h = np.sqrt(np.clip(1 - (1 - u) ** 2, 0, 1)) * rond * relief; h = cv2.GaussianBlur(h.astype(np.float32), (0, 0), max(.6, rond * .22) * s.k)
        gy, gx = np.gradient(h * s.k); n = np.sqrt(gx * gx + gy * gy + 1); lam = (gx * .5 + gy * .62 + .6) / n   # lumière en haut à gauche (gx > 0 : pente face à la gauche)
        ys, xs = np.nonzero(m > .02); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        Y, X = np.mgrid[0:s.H, 0:s.W]; long = ((X - x0) / (x1 - x0) * .4 + (Y - y0) / (y1 - y0) * .6)            # long dégradé sur toute la pièce
        t = np.clip(.5 + (lam - .6) * .62 + (.42 - long) * .42, 0, 1)[..., None].astype(np.float32); f = t * t * (3 - 2 * t)
        col = np.where(t < .5, r[0] + (r[1] - r[0]) * np.minimum(1, f * 2), r[1] + (r[2] - r[1]) * np.maximum(0, f * 2 - 1))
        A = (m * alpha)[..., None]; s.c = s.c * (1 - A) + col * A; s.a = s.a * (1 - m * alpha) + m * alpha
    def sauver(s, nom, q=92):
        a = np.clip(s.a, 0, 1); im = np.dstack([s.c, a[..., None] * 255]); T = (round(s.W / SS), round(s.H / SS)); im = cv2.resize(im, T, interpolation=cv2.INTER_AREA)
        al = im[..., 3:] / 255; im[..., :3] = np.where(al > .003, im[..., :3] / np.maximum(al, .003), 0)      # couleurs prémultipliées par construction
        Image.fromarray(np.clip(np.round(im), 0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=q, method=6); print(nom, T)

def arc(cx, cy, rx, ry, a0=0, a1=360, n=120): return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def bez(*p, n=40):
    o = []
    for i in range(n + 1):
        t = i / n; q = [np.array(x, float) for x in p]
        while len(q) > 1: q = [a + (b - a) * t for a, b in zip(q, q[1:])]
        o.append(tuple(q[0]))
    return o
def aiguille(L, w, dos, pal):   # feuille allongée, vers la droite, avec un rond au bout de la queue
    f = lambda sg: bez((0, sg * w * .32), (L * .34, sg * w * .3), (L * .46, sg * w * 1.25), (L * .8, sg * w * .55), (L, 0))
    return [f(-1) + f(1)[::-1], [(-dos, -w * .3), (2, -w * .34), (2, w * .34), (-dos, w * .3)], arc(-dos, 0, pal, pal)]

def chapeau(p):   # haut-de-forme d'horloger, posé sur la bille ; repère : centre de la bille
    J = JOUEURS[p]; t = Toile(100, 78, 50, 100, 5)
    corps = bez((-23, -46), (-25, -62), (-30, -84), (-27.5, -88)) + bez((-27.5, -88), (-14, -94), (14, -94), (27.5, -88)) + bez((27.5, -88), (30, -84), (25, -62), (23, -46)) + bez((23, -46), (10, -41), (-10, -41), (-23, -46))
    t.peindre(t.masque(corps), ACIER, 17, .8)
    t.peindre(t.masque(arc(0, -88.2, 26.6, 4.6)), rampe("#4d5b75", "#7c8ca7", "#a9b7cc"), 3, .5)
    ruban = bez((-24.4, -60), (-10, -54), (10, -54), (24.4, -60)) + bez((23, -46), (10, -40), (-10, -40), (-23, -46))
    t.peindre(t.masque(ruban), J, 6, .7)
    bord = bez((-43, -47), (-47, -53), (-30, -50), (-23.4, -47.5)) + bez((-23.4, -47.5), (-10, -42), (10, -42), (23.4, -47.5)) + bez((23.4, -47.5), (30, -50), (47, -53), (43, -47)) + bez((43, -47), (22, -30.5), (-22, -30.5), (-43, -47))
    t.peindre(t.masque(bord), ACIER, 5, .9, ombre=1.5)
    t.peindre(t.masque(arc(0, -61, 14.5, 14.5)), OR, 4.2, 1, ombre=2)                   # la montre
    t.peindre(t.masque(arc(0, -61, 10.6, 10.6)), OS, 3, -.35)
    for a in range(0, 360, 90): c, d = math.cos(math.radians(a)), math.sin(math.radians(a)); t.peindre(t.masque(arc(c * 8.2, -61 + d * 8.2, 1.05, 1.05, n=24)), NUIT, 1, .4)
    for x, y in ((0, -68.2), (5.2, -58)):
        d = math.hypot(x, y + 61); nx, ny = -(y + 61) / d * 1.15, x / d * 1.15; t.peindre(t.masque([(nx, -61 + ny), (x, y), (-nx, -61 - ny)] , arc(0, -61, 1.7, 1.7, n=24), arc(x, y, .8, .8, n=16)), NUIT, 1.4, .4)
    t.sauver(f"chapeau{p}")
def cle():        # clé de remontoir, derrière la bille ; repère : son axe, vers la droite
    t = Toile(56, 56, 6, 28, 5)
    t.peindre(t.masque([(-4, -4), (22, -4), (22, 4), (-4, 4)]), ACIER, 4, 1)
    ailes = [arc(33, sg * 12, 14.5, 12) for sg in (-1, 1)]; trous = [arc(34, sg * 13, 6.6, 5) for sg in (-1, 1)]
    t.peindre(t.masque(*ailes, arc(25, 0, 7, 9), trous=trous), OR, 5.4, 1, ombre=1.5)
    t.sauver("cle")
def engrenage():  # niveau 3 : grande roue derrière la bille
    t = Toile(152, 152, 76, 76, 4); P = []; n = 12
    for i in range(n):
        for a, r in ((-7.6, 62), (-4.4, 73), (4.4, 73), (7.6, 62)): P.append((math.radians(i * 30 + a), r))
    poly = []
    for i, (a, r) in enumerate(P):
        b, q = P[(i + 1) % len(P)]; b = b if b > a else b + 2 * math.pi
        for k in range(12): u = k / 12; poly.append((math.cos(a + (b - a) * u) * (r + (q - r) * u), math.sin(a + (b - a) * u) * (r + (q - r) * u)))
    m = t.masque(poly, trous=[arc(0, 0, 44, 44)]); m = cv2.GaussianBlur(m, (0, 0), .9 * t.k); m = np.clip((m - .5) * t.k * 1.2 + .5, 0, 1)   # coins adoucis
    t.peindre(m, OR, 6, .9); t.peindre(t.masque(arc(0, 0, 57, 57), trous=[arc(0, 0, 40, 40)]), ACIER, 6, .8, ombre=1.5); t.sauver("engrenage")
def cadran(p):    # le cadran posé au sol, rayon 100 ; repère : son centre
    J = JOUEURS[p]; t = Toile(216, 216, 108, 108, 3)
    fond = [J[i] * .34 + hexa("#141c3a") * .66 for i in range(3)]
    t.peindre(t.masque(arc(0, 0, 97, 97, n=240)), fond, 20, -.25, alpha=.8)
    t.peindre(t.masque(arc(0, 0, 100, 100, n=240), trous=[arc(0, 0, 89, 89, n=240)]), J, 5.5, .9)
    t.peindre(t.masque(arc(0, 0, 88.4, 88.4, n=240), trous=[arc(0, 0, 86, 86, n=240)]), OR, 1.2, .8)
    for i in range(12):
        a = math.radians(i * 30); c, d = math.cos(a), math.sin(a); g = i % 3 == 0; r0, r1, w = (67, 81, 3.4) if g else (74, 81, 2)
        t.peindre(t.masque([(c * r0 - d * w, d * r0 + c * w), (c * r1 - d * w, d * r1 + c * w), (c * r1 + d * w, d * r1 - c * w), (c * r0 + d * w, d * r0 - c * w)], arc(c * r0, d * r0, w, w, n=24), arc(c * r1, d * r1, w, w, n=24)), OR if g else OS, 3, .8, ombre=1.2)
    t.sauver(f"cadran{p}", 88)
def aiguilles():
    t = Toile(104, 26, 20, 13, 4); t.peindre(t.masque(*aiguille(76, 9, 13, 4.6)), OS, 5, .9); t.peindre(t.masque(arc(0, 0, 6.4, 6.4)), OR, 5, .9, ombre=1.2); t.sauver("grande")
    t = Toile(74, 26, 12, 13, 4); t.peindre(t.masque(*aiguille(48, 10, 6, 3.4)), OR, 5, .9); t.sauver("petite")

if __name__ == "__main__":
    os.makedirs(ICI, exist_ok=True)
    for p in range(4): chapeau(p); cadran(p)
    cle(); engrenage(); aiguilles()
