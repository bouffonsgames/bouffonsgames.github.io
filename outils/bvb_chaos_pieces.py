#!/usr/bin/env python3
# Ball vs Ball : peint les pièces du Pendule du chaos (socle, bras, coude, masse à pointes) dans jeux/ball-vs-ball/sprites/chaos/.
# Style des machines du jeu : métal sombre taillé net, bords biseautés, gros boulons, un anneau à la couleur du joueur, tout en mat.
# Usage : python3 outils/bvb_chaos_pieces.py   (numpy, opencv-python, pillow)
import sys, os, math
sys.dont_write_bytecode = True
import bvb_chrono_pieces as B
from bvb_chrono_pieces import *
B.ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "chaos"); os.makedirs(B.ICI, exist_ok=True)
METAL, CLAIR, NOIR = rampe("#151a25", "#3d485b", "#8b9bb1"), rampe("#232b3a", "#566479", "#a3b2c6"), rampe("#0b0e15", "#161c28", "#2a3344")
def mixer(r, t): t = t[..., None]; return np.where(t < .5, r[0] + (r[1] - r[0]) * np.minimum(1, t * 2), r[1] + (r[2] - r[1]) * np.maximum(0, t * 2 - 1))
def creux(t, m, e=.8, a=.62):   # joint sombre autour d'une pièce posée sur une autre
    g = cv2.GaussianBlur(cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=int(e * t.k)), (0, 0), .35 * t.k); o = np.roll(cv2.GaussianBlur(m, (0, 0), 1.6 * t.k), int(1.3 * t.k), 0) * .4
    t.c *= (1 - np.maximum(g * a, o))[..., None]
def poser(t, m, col, bord=None):
    A = m[..., None]; t.c = t.c * (1 - A) + np.clip(col, 0, 255) * A; t.a = t.a * (1 - m) + m
def plaque(t, P, r, w=2.2, rel=1., trous=(), joint=True):   # pièce plate à bords biseautés, taillée net
    m = t.masque(*(P if isinstance(P[0], list) else [P]), trous=trous); joint and creux(t, m)
    d = cv2.distanceTransform((m > .5).astype(np.uint8), cv2.DIST_L2, 5) / t.k; h = cv2.GaussianBlur(np.minimum(d, w).astype(np.float32), (0, 0), .22 * t.k); gy, gx = np.gradient(h * t.k)
    ys, xs = np.nonzero(m > .5); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; Y, X = np.mgrid[0:t.H, 0:t.W]
    v = .56 - .3 * ((X - x0) / (x1 - x0) * .45 + (Y - y0) / (y1 - y0) * .55) + rel * (gx * .17 + gy * .25); v += .17 * np.exp(-((d - w) / .28) ** 2) * (.6 + np.clip(gx + gy, 0, 1)) * (rel > 0)
    poser(t, m, mixer(r, np.clip(v, 0, 1).astype(np.float32)))
def octo(x0, x1, y0, y1, c, b=None): b = c if b is None else b; return [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - b), (x1 - b, y1), (x0 + b, y1), (x0, y1 - b), (x0, y0 + c)]
def boulon(t, x, y, r=2.1): plaque(t, arc(x, y, r * 1.45, r * 1.45, n=36), METAL, .5, -.7, joint=False); plaque(t, [(x + r * math.cos(math.radians(a)), y + r * math.sin(math.radians(a))) for a in range(30, 390, 60)], CLAIR, .75)
def toile(x0, x1, h): return Toile(x1 - x0, 2 * h, -x0, h, 6)
def arcp(r0, r1, a): return arc(0, 0, r1, r1, -a, a, 40) + arc(0, 0, r0, r0, a, -a, 40)
def socle(p):   # la plaque collée à la bille (axe vers la droite)
    t = toile(34, 74, 30); plaque(t, arcp(42, 56, 27), METAL, 2.2); plaque(t, arcp(49.2, 52.4, 25), JOUEURS[p], .9, .8)
    for sg in (-1, 1): a = math.radians(sg * 20.5); boulon(t, 50.8 * math.cos(a), 50.8 * math.sin(a), 2.2)
    plaque(t, octo(50, 68, -10.5, 10.5, 4), CLAIR, 2.6); plaque(t, octo(54, 64.5, -6, 6, 2.2), METAL, 1.2); t.sauver(f"socle{p}")
def bras(nom, L, h0, h1):   # poutre taillée, avec un vérin clair au milieu ; de 0 à L
    t = toile(-8, L + 8, 14); plaque(t, [(0, -h0), (L, -h1), (L, h1), (0, h0)], METAL, 2.2)
    plaque(t, octo(L * .16, L * .84, -2.9, 2.9, 1.6), NOIR, .9, -.8, joint=False); plaque(t, octo(L * .2, L * .8, -1.5, 1.5, .8), CLAIR, .9, joint=False)
    for x in (L * .16, L * .84): plaque(t, octo(x - 3, x + 3, -h0 - .9, h0 + .9, 1.4), CLAIR, 1.3)
    t.sauver(nom)
def coude(p):
    t = toile(-18, 18, 18); plaque(t, arc(0, 0, 14.5, 14.5), METAL, 2.4); plaque(t, arc(0, 0, 10.6, 10.6), JOUEURS[p], .9); plaque(t, arc(0, 0, 8, 8), METAL, 1.2); boulon(t, 0, 0, 3.8); t.sauver(f"coude{p}")
def masse(p):
    if p == 0:
        t = toile(-34, 34, 34)
        for i in range(8):
            a = math.radians(i * 45 + 22.5); c, s = math.cos(a), math.sin(a); f = lambda x, y: (x * c - y * s, x * s + y * c); plaque(t, [f(13, -7.4), f(20, -6.6), f(29.5, -.8), f(29.5, .8), f(20, 6.6), f(13, 7.4)], CLAIR, 3.4, 1.1)
        t.sauver("pointes")
    t = toile(-24, 24, 24); plaque(t, arc(0, 0, 19.5, 19.5), METAL, 3.4); plaque(t, arc(0, 0, 13.6, 13.6), JOUEURS[p], 1); plaque(t, arc(0, 0, 10.6, 10.6), METAL, 1.4); t.peindre(t.masque(arc(0, 0, 7.6, 7.6)), CLAIR, 7, .9, ombre=.8); t.sauver(f"masse{p}")
for p in range(4): socle(p); coude(p); masse(p)
bras("bras1", 40, 6.2, 5.2); bras("bras2", 58, 5.4, 4.6)
