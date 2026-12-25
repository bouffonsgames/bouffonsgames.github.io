#!/usr/bin/env python3
# Ball vs Ball : la ruche de la balle Parasite, découpée dans les images de Gemini (une bille rouge par niveau, vue de face).
# Rien ne garde sa couleur rouge : le jeu peint les parois avec la peinture de la bille, et les creux dans un ton foncé de la même couleur.
# Calques empilés dans ruche1 à ruche3 : forme, ombres, lumières, creux, lumière des creux. tete.webp : la tête de la larve.
# Usage : python3 outils/bvb_parasite_ruche.py niveau=image.png:cx:cy:rayon ...   (après bvb_parasite_pieces.py ; numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image, ImageDraw
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "parasite")
K, SS, LW, LH = 7, 2, 156, 136; n = K * SS; Y, X = np.mgrid[0:LH * n, 0:LW * n].astype(np.float32); X, Y = (X + .5) / n - LW / 2, (Y + .5) / n - LH / 2; rho, th = np.hypot(X, Y), np.arctan2(Y, X)
doux = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1)); flou = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s * n); el = lambda u: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(u * n) | 1,) * 2)
def lisse(v, m, s): return flou(v * m, s) / np.maximum(flou(m, s), 1e-3)
def niveau(n0, chemin, cx, cy, R, ecart=.6):   # ecart : la ruche est poussée vers l'extérieur, pour laisser la photo de profil entière
    im = np.array(Image.open(chemin).convert("RGB")).astype(np.float32); q = R / 48
    lire = lambda r: cv2.remap(im, (cx + np.cos(th) * r * q).astype(np.float32), (cy + np.sin(th) * r * q).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 255)
    creux = lambda c: ((c[..., 0] < 165) & (c[..., 0] - c[..., 2] > 18) & (c[..., 1] < 95))
    # où sont les alvéoles, angle par angle
    c = lire(rho); t = cv2.morphologyEx((creux(c) & (rho > 30)).astype(np.uint8), cv2.MORPH_OPEN, el(2.4)); T = np.radians(np.arange(-180, 181)); P = np.zeros(361); a = np.degrees(th[t > 0]).round().astype(int) + 180; h = np.bincount(a, minlength=361); P[h > 40] = 1
    P = np.convolve(np.pad(P, 30, mode="wrap"), np.ones(11), "same")[30:-30] > 0; P = np.convolve(np.pad(P.astype(float), 30, mode="wrap"), np.hanning(17) / np.hanning(17).sum(), "same")[30:-30]; w = np.interp(th, T, P).astype(np.float32)
    c = lire(rho - ecart * w); obj = (c[..., 0] - c[..., 2] > 20).astype(np.uint8); obj = cv2.erode(cv2.morphologyEx(obj, cv2.MORPH_CLOSE, el(2)), el(.45))
    t = cv2.morphologyEx((creux(c) & (rho > 33) & (w > .3)).astype(np.uint8), cv2.MORPH_OPEN, el(2.4)); t = cv2.morphologyEx(t, cv2.MORPH_CLOSE, el(2.2)); f = np.zeros_like(t); k, _ = cv2.findContours(t, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(f, [z for z in k if cv2.contourArea(z) > 40 * n], -1, 1, -1)
    trou = doux((flou(f, .28) - .3) / .4); dist = cv2.distanceTransform(1 - f, cv2.DIST_L2, 5) / n; print(n0, "alvéoles :", cv2.connectedComponents(f)[0] - 1, "bord intérieur :", round(float(rho[f > 0].min()), 1), "extérieur :", round(float(rho[obj > 0].max()), 1))
    lum = c[..., 0] * .5 + c[..., 1] * .5; mur = obj * (1 - cv2.dilate(f, el(.7))); mur = mur.astype(np.float32); net = lisse(lum, mur, .22); base = lisse(lum, mur, 5); d = net / np.maximum(base, 1) - 1; pres = doux((6.5 - dist) / 4) * doux((rho - 38.2) / 2.5)
    ombre, lumi = np.clip(-d * 1.5, 0, .6) * pres, np.clip(d * 1.1, 0, .4) * pres; bord = np.clip(1 - dist / 1.1, 0, 1); ombre = np.maximum(ombre, bord * .16 * pres)
    ext = doux((flou(obj, .3) - .3) / .4); ext = np.where(rho > 48, ext * np.where(w < .02, 0, 1), 0); forme = np.where(rho < 48, pres * doux((5.2 - dist) / 3), ext)
    fond = lisse(lum, f.astype(np.float32), .07); g = fond[f > 0]; fond = np.clip((fond - np.percentile(g, 3)) / (np.percentile(g, 97) - np.percentile(g, 3)), 0, 1)   # l'intérieur est gardé tel quel, avec ses marches (demandé)
    L = []
    for a in (forme, ombre, lumi, trou, trou * fond): a = cv2.resize(a.astype(np.float32), (LW * K, LH * K), interpolation=cv2.INTER_AREA); L.append(np.dstack([np.full(a.shape + (3,), 255, np.float32), a * 255]))
    Image.fromarray(np.vstack(L).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, f"ruche{n0}.webp"), quality=92, alpha_quality=95, method=6)
def tete():
    A = Image.open(os.path.join(ICI, "larve.webp")).convert("RGBA").crop((720, 0, 1080, 240)); al = np.array(A)[..., 3]; bx = np.where(al.max(0) > 40)[0].max(); q = 59; hy = np.where(al[:, bx - q] > 40)[0].min() + 57
    T = A.crop((bx - 2 * q, hy - q, bx + 2, hy + q + 2)); m = Image.new("L", (480, 480), 0); ImageDraw.Draw(m).ellipse((6, 6, 474, 470), fill=255); T.putalpha(Image.fromarray(np.minimum(np.array(m.resize(T.size, Image.LANCZOS)), np.array(T)[..., 3]))); T.save(os.path.join(ICI, "tete.webp"), quality=92, alpha_quality=95, method=6)
for a in sys.argv[1:]: k, v = a.split("=", 1); f, cx, cy, R = v.rsplit(":", 3); niveau(int(k), f, float(cx), float(cy), float(R))
tete()
