#!/usr/bin/env python3
"""Ball vs Ball : découpe la roulette de Gemini (fond bleu) en trois images : les cases, le métal doré, la petite bille.
Les cases et le métal sont séparés parce que le jeu les affiche avec une opacité différente.
Usage : python3 outils/bvb_roulette_pieces.py <image de Gemini>"""
import sys
import numpy as np
from PIL import Image
im = np.array(Image.open(sys.argv[1]).convert("RGB")).astype(float); H, L = im.shape[:2]
R, G, B = im[..., 0], im[..., 1], im[..., 2]
Y, X = np.mgrid[0:H, 0:L]
fond = (B > 150) & (R < 90) & (G < 90)
def boite(m): y, x = np.where(m); return x.min(), x.max() + 1, y.min(), y.max() + 1
grand = ~fond & (np.hypot(X - L / 2, Y - H / 2) < L * 0.482); x0, x1, y0, y1 = boite(grand); cx, cy, ray = (x0 + x1) / 2, (y0 + y1) / 2, ((x1 - x0) + (y1 - y0)) / 4
petite = ~fond & (X > L * 0.84) & (Y > H * 0.84) & (np.hypot(X - cx, Y - cy) > ray + 4); a0, a1, b0, b1 = boite(petite); bx, by, br = (a0 + a1) / 2, (b0 + b1) / 2, ((a1 - a0) + (b1 - b0)) / 4
d = np.hypot(X + 0.5 - cx, Y + 0.5 - cy); trou = np.sqrt((fond & (d < ray * 0.6)).sum() / np.pi)
print(f"roue centre {cx} {cy} rayon {ray}, trou {trou:.1f}, bille {bx} {by} rayon {br}")
rond = lambda r, sens=1: np.clip(sens * (r - d) + 0.5, 0, 1)
alpha = rond(ray - 1.5) * rond(trou + 1.5, -1)                      # un cercle net : le bord bleuté est rogné
t = np.clip((np.minimum(R, G) - B - 12) / 30, 0, 1); metal = t * t * (3 - 2 * t)
def sortir(rgb, a, x, y, r, nom, taille):
    r = int(np.ceil(r)); q = Image.fromarray(np.dstack([rgb, a * 255]).clip(0, 255).astype("uint8"), "RGBA").crop((round(x) - r, round(y) - r, round(x) + r, round(y) + r))
    q = q.convert("RGBa").resize((taille, taille), Image.LANCZOS).convert("RGBA"); q.save(f"jeux/ball-vs-ball/sprites/roulette/{nom}.webp", quality=82, method=6)
import os; os.makedirs("jeux/ball-vs-ball/sprites/roulette", exist_ok=True)
sortir(im, alpha * (1 - metal), cx, cy, ray, "cases", 640); sortir(im, alpha * metal, cx, cy, ray, "metal", 640)
db = np.hypot(X + 0.5 - bx, Y + 0.5 - by); sortir(im, np.clip(br - 1.5 - db + 0.5, 0, 1), bx, by, br, "bille", 64)
