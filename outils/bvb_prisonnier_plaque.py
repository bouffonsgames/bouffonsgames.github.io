#!/usr/bin/env python3
# Ball vs Ball : la plaque d'acier du Prisonnier, courbée sur le bord de la bille (rayon 48). La pince (attache{joueur}.webp) sort de ses deux manchons.
# Range plaque.webp dans jeux/ball-vs-ball/sprites/prisonnier/ ; cadre : de R0 à R1 vers l'extérieur, plus ou moins DEMI le long du bord, en unités du jeu. Usage : python3 outils/bvb_prisonnier_plaque.py   (numpy, opencv-python, pillow)
import os
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "prisonnier")
R0, R1, DEMI, K = 34, 60, 24, 24
Y, X = np.mgrid[0:2 * DEMI * K, 0:(R1 - R0) * K].astype(np.float32); X = R0 + (X + .5) / K; Y = -DEMI + (Y + .5) / K
ray = np.hypot(X, Y); arc = np.arctan2(Y, X) * 48
def boite(r, v, dr, dv, c): a = np.abs(ray - r) - dr + c; b = np.abs(arc - v) - dv + c; return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - c   # distance au bord, négative dedans
def dome(d, larg, haut): t = np.clip(-d / larg, 0, 1); return haut * np.sqrt(1 - (1 - t) ** 2)
plaque = boite(46.9, 0, 4.7, 17.2, 2.6); manchons = np.minimum(boite(51.4, 8.6, 3.0, 3.1, 1.3), boite(51.4, -8.6, 3.0, 3.1, 1.3)); rivets = np.minimum(*[np.hypot(ray - 46.7, arc - s * 14) - 1.75 for s in (1, -1)])
h = dome(plaque, 1.5, 1.3) + dome(manchons, 1.6, 1.5) + dome(rivets, 1.6, 1.2)
h = cv2.GaussianBlur(h, (0, 0), .16 * K); gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / 8 * K; gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / 8 * K
n = 1 / np.sqrt(1 + gx ** 2 + gy ** 2); lum = (gx * .42 + gy * .5 + .76) * n   # lumière douce, en haut à gauche
t = np.clip(.60 + (lum - .76) * .62 - (arc / 17) ** 2 * .10 - np.clip((ray - 47) / 6, 0, 1) * .10, 0, 1)
creux = lambda d, l, f: f * np.exp(-np.maximum(d, 0) / l) * (d > 0)   # petite ombre au pied des rivets et des manchons
t = np.clip(t - creux(rivets, .5, .30) - creux(manchons, .6, .26), 0, 1)[..., None]
q = [np.array(x, np.float32) for x in ((62, 70, 98), (152, 165, 186), (236, 242, 250))]; coul = np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
a = np.clip(.5 - np.minimum(plaque, manchons) * K, 0, 1); bille = np.clip((48 - ray) * K, 0, 1)
o = np.exp(-(np.maximum(plaque, 0) / 1.5) ** 2) * .58 * bille   # un creux sombre sur la bille, tout autour : la plaque est enfoncée dedans
al = a + o * (1 - a); c = (coul * a[..., None] + np.array([10, 8, 24], np.float32) * (o * (1 - a))[..., None])
im = cv2.resize(np.dstack([c, al * 255]).astype(np.float32), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); v = np.maximum(im[..., 3:] / 255, 1e-3)
Image.fromarray(np.dstack([im[..., :3] / v, im[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, "plaque.webp"), quality=94, alpha_quality=97, method=6)
