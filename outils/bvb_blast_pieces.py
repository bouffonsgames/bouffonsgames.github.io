#!/usr/bin/env python3
# Ball vs Ball : les blasters du Blast, découpés dans les images de Gemini (toutes au même repère : 1024 x 1024, tourné vers la droite, accroché à une bille rouge sur fond blanc).
# Niveau 1 : le corps vient d'une image à fond transparent, l'accroche de la version posée sur la bille. Niveau 2 : tout vient d'une seule image ; son or prend la couleur du joueur.
# Range blaster{niveau}{joueur} (pierre et touches à la couleur du joueur, barre éteinte), barre (la barre rose seule) et ombre (sous les griffes) dans jeux/ball-vs-ball/sprites/blast/.
# Usage : python3 outils/bvb_blast_pieces.py corps1.webp niveau1.png niveau2.png vaisseau3.webp   (numpy, opencv-python, pillow)
import os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "blast"); os.makedirs(ICI, exist_ok=True)
JOUEURS = [((112, 10, 26), (226, 42, 58), (255, 140, 146)), ((10, 66, 150), (31, 140, 236), (130, 204, 255)), ((5, 84, 50), (23, 173, 96), (130, 236, 178)), ((140, 88, 0), (240, 172, 22), (255, 228, 140))]
OX, H, W, K = 0, 1024, 980, 9 / 15.6   # 15,6 pixels par unité, 9 dans le jeu
el = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n)); flou = lambda m, s: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)
grand = lambda m: (lambda q: (q[1] == 1 + np.argmax(q[2][1:, 4])).astype(np.uint8))(cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=4))
def etendre(c, q, n):   # la couleur de l'intérieur déborde de n pixels
    c, q = c.copy(), q.astype(np.uint8)
    for _ in range(n): g = cv2.dilate(q, np.ones((3, 3), np.uint8)); w = cv2.blur(q.astype(np.float32), (3, 3)); v = cv2.blur(c * q[..., None], (3, 3)) / np.maximum(w, 1e-3)[..., None]; z = (g > 0) & (q == 0); c[z] = v[z]; q = g
    return c
# --- le blaster
im = np.zeros((H, W, 4), np.float32); im[:, OX:OX + 980] = np.array(Image.open(sys.argv[1]).convert("RGBA"))[:, :980]; c, a = im[..., :3], im[..., 3] / 255
plein = grand(a > .5); a = a * cv2.dilate(plein, np.ones((5, 5), np.uint8)); c = etendre(c, cv2.erode((a > .97).astype(np.uint8), np.ones((3, 3), np.uint8)), 7)
# --- découpe sur la bille : ni le rouge de la bille, ni le blanc du fond (la coque s'en sépare par ses bords gris)
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
def decouper(chemin, limite):   # garde ce qui est à gauche de « limite »
    g = np.array(Image.open(chemin).convert("RGB")).astype(np.float32)[:, :W]; rouge = ((g[..., 0] - g[..., 1] > 42) & (x < 200)).astype(np.uint8)
    m = cv2.morphologyEx(((g.min(2) < 248) | (rouge > 0)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)); t = np.pad(1 - m, ((1, 1), (0, 1)), constant_values=1); _, l = cv2.connectedComponents(t.astype(np.uint8), connectivity=4); fond = (l == l[0, -1])[1:-1, :-1]
    objet = grand((~fond) & (rouge == 0) & (x < limite)); objet = cv2.morphologyEx(cv2.morphologyEx(objet, cv2.MORPH_CLOSE, el(9)), cv2.MORPH_OPEN, el(9)); lisse = (flou(cv2.dilate(objet, el(3)), 5.5) > .5).astype(np.uint8); net = (flou(objet, 2.4) > .5).astype(np.uint8) & (1 - cv2.dilate(((g.min(2) > 236) & (x > 494) & (x < 545) & (np.abs(y - 512) < 62) & (g.max(2) - g.min(2) < 12)).astype(np.uint8), el(5))); objet = np.where(x < 262, lisse, net).astype(np.uint8)   # les griffes, au contact du rouge, sont lissées ; le reste garde ses angles
    base = etendre(g, cv2.erode(objet, el(9)), 9); teinte = np.clip((base[..., 0] - base[..., 1] - 4) / 20, 0, 1)[..., None] * (x < 292)[..., None]; gris = base @ np.array([.3, .5, .2], np.float32)
    return base + (np.dstack([gris * .97, gris, gris * 1.04]) - base) * teinte, flou(cv2.erode(objet, np.ones((3, 3), np.uint8)), 1.)   # sans le reflet rouge de la bille
base, aile = decouper(sys.argv[2], 330)
# --- assemblage : l'accroche à gauche, le blaster net à droite
k = np.clip((x - 312) / 6, 0, 1); a2 = aile * (1 - k) + a * k; c = (base * (aile * (1 - k))[..., None] + c * (a * k)[..., None]) / np.maximum(a2, 1e-3)[..., None]; a = a2; c = c.clip(0, 255)
def rampe(t, q): t = t[..., None]; q = [np.array(x, np.float32) for x in q]; return np.where(t < .5, q[0] + (q[1] - q[0]) * t * 2, q[1] + (q[2] - q[1]) * (t * 2 - 1))
def sauver(nom, col, al): p = cv2.resize(np.dstack([col * al[..., None], al * 255]).astype(np.float32), (round(W * K), round(H * K)), interpolation=cv2.INTER_AREA); w = np.maximum(p[..., 3:] / 255, 1e-3); Image.fromarray(np.dstack([p[..., :3] / w, p[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=93, alpha_quality=96, method=6)
def ranger(niv, c, a):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]; plein = a > .5; carre = np.ones((9, 9), np.uint8); bord = lambda m: flou(cv2.dilate(m, np.ones((3, 3), np.uint8)), 1.)
    pierre = bord(cv2.morphologyEx(grand((b - r > 70) & plein), cv2.MORPH_CLOSE, carre)); rose = bord(cv2.morphologyEx(grand((r - g > 110) & plein), cv2.MORPH_CLOSE, carre))
    dore = ((r - b > 48) & (g - b > 14) & plein & (x > 500)).astype(np.uint8); dore = cv2.morphologyEx(cv2.morphologyEx(dore, cv2.MORPH_CLOSE, carre), cv2.MORPH_OPEN, el(5)); dore = bord(dore) if dore.sum() > 800 else np.zeros_like(a)
    lum = c @ np.array([.3, .5, .2], np.float32); norme = lambda m: (lambda p, q: np.clip((lum - p) / max(q - p, 1), 0, 1))(*np.percentile(lum[m > .9], [1, 99.5]))
    reflet = np.clip((r - g - 6) / 30, 0, 1) * (rose < .5) * (dore < .5); base = c + (np.dstack([lum * .97, lum, lum * 1.05]) - c) * reflet[..., None]   # sans la lueur rose peinte sur les rails
    base = base * (1 - rose[..., None]) + rampe(norme(rose), ((44, 34, 48), (74, 52, 70), (112, 84, 104))) * rose[..., None]
    for p in range(4):
        q = base * (1 - pierre[..., None]) + rampe(norme(pierre) * .92 + .04, JOUEURS[p]) * pierre[..., None]
        if dore.any(): q = q * (1 - dore[..., None]) + rampe(norme(dore) * .72 + .1, JOUEURS[p]) * dore[..., None]
        sauver(f"blaster{niv}{p}", q, a)
    v, u = np.nonzero(rose > .5); w = np.nonzero(plein); print("niveau", niv, "barre", u.min(), u.max(), "x", w[1].min(), w[1].max(), "y", w[0].min(), w[0].max(), "bord intérieur", np.nonzero(plein[512])[0].min()); return rose
rose = ranger(1, c, a); sauver("barre", c, a * rose); sauver("ombre", np.full(c.shape, 255.), flou(a * (x < 300), 12))
if len(sys.argv) > 3: ranger(2, *decouper(sys.argv[3], 2000))
# --- niveau 3 : le vaisseau (image 1344 x 756, deux canons reliés par une armature autour de la bille). On garde la moitié droite, dont le canon est raccourci, puis on la retourne : les deux côtés sont pareils.
# Range vaisseau{joueur}, barre3 (barre rose du canon droit) et ombre3, centrés sur la bille ; 9,2 pixels par unité ici, 6 dans le jeu.
def vaisseau(chemin):
    CX, CY, U, KV = 671, 377.5, 9.2, 6 / 9.2
    g = np.array(Image.open(chemin).convert("RGB"))[:, CX:]; g = cv2.resize(g, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC).astype(np.float32)
    g = np.hstack([g[:, :800], g[:, 930:990], g[:, 1044:]])   # deux bouts droits du canon retirés
    g = np.hstack([g[:, :760], cv2.resize(g[:, 760:], None, fx=.86, fy=1, interpolation=cv2.INTER_AREA)]); h, w = g.shape[:2]; y, x = np.mgrid[0:h, 0:w].astype(np.float32); rr = np.hypot(x, y - 2 * CY)
    r, v, b = g[..., 0], g[..., 1], g[..., 2]
    bille = cv2.morphologyEx(((r - v > 38) & (np.abs(v - b) < 60) & (rr < 412)).astype(np.uint8), cv2.MORPH_CLOSE, el(5)); bille = grand(bille); bille = cv2.dilate(bille, el(5))
    m = cv2.morphologyEx((cv2.medianBlur(g.clip(0, 255).astype(np.uint8), 5).min(2) < 241).astype(np.uint8), cv2.MORPH_CLOSE, el(5)); t = np.pad(1 - m, ((1, 1), (0, 1)), constant_values=1); _, l = cv2.connectedComponents(t.astype(np.uint8), connectivity=4); fond = (l == l[0, -1])[1:-1, :-1]
    fond |= cv2.dilate(((g.min(2) > 200) & (x > 640) & (np.abs(y - 2 * CY) < 66)).astype(np.uint8), el(7)) > 0   # entre les rails, tout ce qui est clair est du fond
    objet = ((~fond) & (bille == 0)).astype(np.uint8); objet = cv2.morphologyEx(objet, cv2.MORPH_OPEN, el(7)); _, l, s, _ = cv2.connectedComponentsWithStats(objet, connectivity=4); objet = np.isin(l, [i for i in range(1, len(s)) if s[i, 4] > 1500]).astype(np.uint8)
    objet = (flou(objet, 3.6) > .5).astype(np.uint8); c = etendre(g, cv2.erode(objet, el(13)), 9); a = flou(cv2.erode(objet, el(5)), 1.1); plein = a > .5   # le trait du bord disparaît sous la couleur de l'intérieur
    r, v, b = c[..., 0], c[..., 1], c[..., 2]; carre = np.ones((9, 9), np.uint8); bord = lambda q: flou(cv2.dilate(q, np.ones((3, 3), np.uint8)), 1.)
    pierre = bord(cv2.morphologyEx(grand((b - r > 70) & plein), cv2.MORPH_CLOSE, carre)); rose = bord(cv2.morphologyEx(grand((r - v > 110) & (x > 600) & plein), cv2.MORPH_CLOSE, carre))
    dore = cv2.morphologyEx(cv2.morphologyEx(((r - b > 40) & (v - b > 10) & plein).astype(np.uint8), cv2.MORPH_CLOSE, el(11)), cv2.MORPH_OPEN, el(7)); dore = bord(dore)
    lum = c @ np.array([.3, .5, .2], np.float32); norme = lambda m: (lambda p, q: np.clip((lum - p) / max(q - p, 1), 0, 1))(*np.percentile(lum[m > .9], [1, 99.5]))
    reflet = np.clip((r - b - 2) / 24, 0, 1) * (rose < .5) * (dore < .5); base = c + (np.dstack([lum * .97, lum, lum * 1.05]) - c) * reflet[..., None]
    base = base * (1 - rose[..., None]) + rampe(norme(rose), ((44, 34, 48), (74, 52, 70), (112, 84, 104))) * rose[..., None]
    def poser(nom, col, al, deux=True, k=KV):
        D = lambda q: np.concatenate([q[:, ::-1], q], 1) if deux else q
        p = cv2.resize(D(np.dstack([col * al[..., None], al * 255]).astype(np.float32)), None, fx=k, fy=k, interpolation=cv2.INTER_AREA); q = np.maximum(p[..., 3:] / 255, 1e-3); Image.fromarray(np.dstack([p[..., :3] / q, p[..., 3]]).round().clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(ICI, nom + ".webp"), quality=92, alpha_quality=96, method=6)
    for p in range(4): poser(f"vaisseau{p}", (base * (1 - pierre[..., None]) + rampe(norme(pierre) * .92 + .04, JOUEURS[p]) * pierre[..., None]) * (1 - dore[..., None]) + rampe(norme(dore) * .72 + .1, JOUEURS[p]) * dore[..., None], a)
    yy, xx = np.nonzero(rose > .5); x0, x1, y0, y1 = xx.min() - 4, xx.max() + 5, yy.min() - 4, yy.max() + 5; poser("barre3", c[y0:y1, x0:x1], (a * rose)[y0:y1, x0:x1], False)
    e = int(56 * U); z = a[int(2 * CY) - e:int(2 * CY) + e, :e]; poser("ombre3", np.full(z.shape + (3,), 255.), flou(np.pad(z, ((0, 0), (e, 0)), mode="symmetric"), 15)[:, e:], True, KV / 2)
    w2 = np.nonzero(plein)[1].max(); print("vaisseau : demi-largeur", w / U, "demi-hauteur", 2 * CY / U, h / U, "bout", w2 / U, "barre", x0 / U, x1 / U, (y0 - 2 * CY) / U, (y1 - 2 * CY) / U, "ombre", e / U)
if len(sys.argv) > 4: vaisseau(sys.argv[4])
