"""Ball vs Ball, Joker : monte toutes les cartes à partir des morceaux de Gemini (fond vert).
usage : python3 outils/bvb_joker_cartes.py chiffres.png signes.png cartes1.png   (cartes1 : seulement pour le mot JOKER)
cartes.webp : une planche de 11 colonnes (la valeur, 0 = le joker et son étoile) et 5 lignes (pique, coeur, carreau, trèfle, joker qui a pris une valeur). dore.webp : le halo doré des combos, à dessiner dessous."""
import sys, os, numpy as np, cv2
SORTIE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../jeux/ball-vs-ball/sprites/joker"); os.makedirs(SORTIE, exist_ok=True)
CL, CH, M = 128, 179, 18   # carte et marge, en pixels (32 x 45 unités : 4 pixels par unité)
def detourer(f):   # vert -> transparence ; rend des couleurs non prémultipliées et l'alpha (0 à 1)
    s = cv2.imread(f).astype(np.float32); b, v, r = s[..., 0], s[..., 1], s[..., 2]; m = np.maximum(b, r); a = np.clip(1 - (v - m) / 200, 0, 1); a[v - m < 14] = 1
    c = np.clip((s - (1 - a[..., None]) * np.array([0, 255, 0])) / np.maximum(a, .2)[..., None], 0, 255); c[..., 1] = np.minimum(c[..., 1], np.maximum(c[..., 0], c[..., 2])); return c, a
def morceaux(f, mini=1500):   # chaque dessin isolé, rangé par ligne puis de gauche à droite
    c, a = detourer(f); n, _, st, _ = cv2.connectedComponentsWithStats((a > .4).astype(np.uint8)); z = [st[i][:4] for i in range(1, n) if st[i][4] > mini]; z.sort(key=lambda q: (q[1] + q[3] / 2 > 378, q[0])); P = 3
    return [(c[y - P:y + h + P, x - P:x + w + P], a[y - P:y + h + P, x - P:x + w + P]) for x, y, w, h in z]
def teindre(p, bas, haut):   # garde le relief, change la couleur (B, V, R)
    c, a = p; L = c @ np.array([.114, .587, .299]); d = L[a > .9]; lo, mi, hi = np.percentile(d, [2, 50, 99]); t = np.clip(np.where(L < mi, .42 * (L - lo) / (mi - lo), .42 + .58 * (L - mi) / (hi - mi)), 0, 1)[..., None]
    return np.array(bas) * (1 - t) + np.array(haut) * t, a
NOIR, VIOLET = ((26, 16, 14), (138, 110, 98)), ((120, 22, 66), (255, 150, 200))
ch = morceaux(sys.argv[1]); si = morceaux(sys.argv[2]); assert len(ch) == 10 and len(si) == 6, (len(ch), len(si))
coeur, carreau, pique, trefle, vide, etoile = si
def reduire(p, h, w=None):   # à la bonne taille, prémultiplié
    c, a = p; w = w or max(1, round(h * a.shape[1] / a.shape[0])); im = np.dstack([c * a[..., None], a * 255]); return cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
def poser(fond, im, cx, cy):
    h, w = im.shape[:2]; x, y = round(cx - w / 2), round(cy - h / 2); z = fond[y:y + h, x:x + w]; z[:] = im + z * (1 - im[..., 3:] / 255)
# --- la carte vide : le cadre rouge devient un calque qu'on repeint
c, a = vide; rouge = np.clip((c[..., 2] - c[..., 1] - 45) / 95, 0, 1); papier = cv2.inpaint(np.clip(c, 0, 255).astype(np.uint8), cv2.dilate((rouge > .03).astype(np.uint8), np.ones((5, 5))), 5, cv2.INPAINT_TELEA).astype(np.float32)
def carte(couleur):
    p = papier * (1 - rouge[..., None]) + np.array(couleur) * rouge[..., None]; f = np.zeros((CH + 2 * M, CL + 2 * M, 4), np.float32); k = reduire((p, a), CH, CL)
    g = np.zeros(f.shape[:2], np.float32); g[M:M + CH, M:M + CL] = k[..., 3]; g = cv2.GaussianBlur(cv2.dilate(g, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))), (0, 0), .6); f[..., 3] = g; f[..., :3] = np.array([20, 14, 12]) * g[..., None] / 255   # contour sombre
    f[M:M + CH, M:M + CL] = k + f[M:M + CH, M:M + CL] * (1 - k[..., 3:] / 255); return f
CX, YC, YS = M + CL / 2, M + CH * .335, M + CH * .765
def chiffre(f, v, teinte):
    l = [ch[int(x)] for x in str(v)]; l = [teindre(p, *teinte) if teinte else p for p in l]; h = 78 if len(l) == 1 else 68; ims = [reduire(p, h) for p in l]; ec = -2 if len(l) > 1 else 0; tot = sum(i.shape[1] for i in ims) + ec * (len(ims) - 1); x = CX - tot / 2
    for i in ims: poser(f, i, x + i.shape[1] / 2, YC); x += i.shape[1] + ec
    if v in (6, 9): r = np.zeros((5, 42, 4), np.float32); cv2.rectangle(r, (0, 0), (41, 4), [*(teinte[0] if teinte else (40, 22, 170)), 255], -1); poser(f, r, CX, YC + 45)   # souligné : un 6 à l'envers n'est pas un 9
planche = np.zeros((5 * (CH + 2 * M), 11 * (CL + 2 * M), 4), np.float32)
def ranger(f, l, c2): planche[l * f.shape[0]:(l + 1) * f.shape[0], c2 * f.shape[1]:(c2 + 1) * f.shape[1]] = f
for l, (signe, teinte, cadre) in enumerate(((pique, NOIR, (52, 34, 30)), (coeur, None, (46, 30, 190)), (carreau, None, (46, 30, 190)), (trefle, NOIR, (52, 34, 30)))):
    s = reduire(teindre(signe, *teinte) if teinte else signe, 44)
    for v in range(1, 11): f = carte(cadre); chiffre(f, v, teinte); poser(f, s, CX, YS); ranger(f, l, v)
c1, a1 = detourer(sys.argv[3]); V = (172, 38, 106)
z = c1[442:502, 740:920]; rz = np.clip((200 - z[..., 1]) / 110, 0, 1); ys, xs = np.where(rz > .5); z2 = rz[ys.min() - 1:ys.max() + 2, xs.min() - 1:xs.max() + 2]; mot = reduire((np.full((*z2.shape, 3), V, np.float32), z2), 20)
f = carte(V); poser(f, reduire(etoile, 88), CX, M + CH * .39); poser(f, mot, CX, M + CH * .76); ranger(f, 0, 0)
for v in range(1, 11): f = carte(V); chiffre(f, v, VIOLET); poser(f, reduire(etoile, 44), CX, YS); ranger(f, 4, v)   # niveau 3 : il a pris cette valeur
def sauver(nom, im, q): al = im[..., 3:]; cv2.imwrite(f"{SORTIE}/{nom}.webp", np.clip(np.dstack([np.where(al > 0, im[..., :3] * 255 / np.maximum(al, 1e-3), 0), al]), 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
sauver("cartes", planche, 90)
# --- le halo doré : un liseré d'or net et une lueur autour (marge plus grande)
G = 44; H, W = CH + 2 * G, CL + 2 * G; y, x = np.mgrid[0:H, 0:W].astype(np.float32); r = 20; dx = np.maximum(np.abs(x - W / 2) - CL / 2 + r, 0); dy = np.maximum(np.abs(y - H / 2) - CH / 2 + r, 0); d = np.hypot(dx, dy) - r
lisere = np.clip(9.5 - d, 0, 1); lueur = np.clip(np.exp(-np.maximum(0, d - 8) / 9) * .85, 0, 1) * np.clip((G - d) / 12, 0, 1); al = np.maximum(lisere, lueur); t = np.clip((x / W + y / H) / 2 * 2.2 % 1, 0, 1); o = np.abs(np.sin((x + y) / 42))[..., None] ** 2
net = np.array([60, 200, 255]) * (1 - o) + np.array([190, 245, 255]) * o; bord = ((d > 7.6) & (d < 10))[..., None]; coul = np.where(lisere[..., None] > .5, np.where(bord, np.array([0, 120, 215]), net), np.array([40, 190, 255]))
sauver("dore", np.dstack([coul * al[..., None], al * 255]).astype(np.float32), 90); print(planche.shape)
