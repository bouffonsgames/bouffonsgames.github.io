"""Ball vs Ball, pouvoir Portail : découpe la porte en bois (dessin Gemini, fond vert) et prépare ses images.
usage : python3 outils/bvb_porte_pieces.py porte.png
Repère de la porte : le mur en y = 0, l'arène en dessous ; ouverture de x = -60 à 60 ; unités de l'arène. Fenêtre des images : x de -140 à 100, y de -36 à 112, E pixels par unité.
cadre.webp ; battant.webp : 12 étapes d'ouverture (4 par ligne), de fermé à ouvert ; lampe.webp : la lampe en gris, teintée par le jeu ; lumiere.webp et rayons.webp : la lumière blanche."""
import sys, os, numpy as np, cv2
SORTIE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../jeux/ball-vs-ball/sprites/porte")
W, H, E, N = 60, 21, 2.4, 12
X0, Y0, LX, LY = -140, -36, 240, 148
TX, TY = round(LX * E), round(LY * E)
src = cv2.imread(sys.argv[1]).astype(np.float32); K = 6.4 * 1344 / 1600
versImage = lambda p: ((p[0] * 6.4 + 960) * .84, (p[1] * 6.4 + 310) * .84)
# --- détourage du vert : la part de vert en trop donne la transparence, puis on enlève le reflet vert
b, v, r = src[..., 0], src[..., 1], src[..., 2]
trop = v - np.maximum(b, r); alpha = np.clip(1 - trop / 215, 0, 1); alpha[trop < 18] = 1
coul = src.copy(); coul[..., 1] = np.minimum(v, np.maximum(b, r))
f = np.maximum(alpha, .15)[..., None]; coul = np.where(alpha[..., None] < 1, np.clip((src - (1 - f) * np.array([0, 255, 0])) / f, 0, 255), coul); coul[..., 1] = np.minimum(coul[..., 1], np.maximum(coul[..., 0], coul[..., 2]))
img = np.dstack([coul * alpha[..., None], alpha * 255])   # couleurs prémultipliées
def points(o):
    an = np.radians(o * 112); ux, uy = np.cos(an), np.sin(an); D = 2 * W - (2 * W - 84) * min(1, o * 1.2); k = min(1, o * 1.5)
    P = lambda u, w: np.array([-W + ux * D * u - k * (9 + 31 * u) * w, uy * D * u - (H + k * 3 - k * 6 * u) * w])
    e = np.array([-7 * np.sin(an), -3 * np.sin(an)]); return P, e
masque = np.zeros(alpha.shape, np.uint8)
P, e = points(1)
cv2.fillPoly(masque, [np.int32([versImage(p) for p in (P(0, 0), P(1, 0), P(1, 0) + e * .3 + [0, 2], P(1, 1) + e, P(0, 1) + e, P(0, 1))])], 255)
masque = cv2.dilate(masque, np.ones((9, 9)))
hsv0 = cv2.cvtColor(np.clip(coul, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV); gond = np.zeros_like(masque); gond[160:226, 446:492] = 255   # la charnière dépasse : seulement le laiton
gond[(hsv0[..., 0] < 11) | (hsv0[..., 0] > 34) | (hsv0[..., 2] < 95) | (alpha < .5)] = 0; gond = cv2.morphologyEx(gond, cv2.MORPH_CLOSE, np.ones((7, 7))); masque = np.maximum(masque, cv2.dilate(gond, np.ones((3, 3))))
battant = img * (masque[..., None] / 255.)
battant[:, 495:] = 0
# --- le cadre : sa moitié droite, retournée pour la gauche (cachée par la porte) ; la lampe garde son dessin
cadre = img.copy(); axe = 806
g = cadre[:, axe:axe + 402][:, ::-1]; h = cadre.copy(); h[:, :axe] = 0; h[:, axe - g.shape[1]:axe] = g; h[60:145, 735:axe] = img[60:145, 735:axe]
cadre = h; cadre[300:] = 0
def poser(im, M=None):   # de l'image Gemini vers la fenêtre
    s = E / K; A = np.float32([[s, 0, (-960 / 6.4 - X0) * E], [0, s, (-310 / 6.4 - Y0) * E]])
    return cv2.warpAffine(cv2.GaussianBlur(im, (0, 0), .9), A, (TX, TY), flags=cv2.INTER_AREA)
def bois(im, k): im = im.copy(); im[..., :3] = np.minimum(im[..., :3] * k, im[..., 3:]); return im
def sauver(nom, im, q=88):
    a = im[..., 3:]; c = np.where(a > 0, im[..., :3] * 255 / np.maximum(a, 1e-3), 0); cv2.imwrite(f"{SORTIE}/{nom}.webp", np.clip(np.dstack([c, a]), 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
versFen = lambda p: ((p[0] - X0) * E, (p[1] - Y0) * E)
def dessus(fond, im): return im + fond * (1 - im[..., 3:] / 255)
def quad(o):   # le battant à l'étape o : la face et sa tranche, remises en perspective
    P, e = points(o); Q, d = points(1)
    plat = np.float32([P(0, 0), P(1, 0), P(1, 1), P(0, 1)]); profil = not cv2.isContourConvex(plat) or abs(cv2.contourArea(plat)) < 700 or .5 < o < .7   # vue par la tranche : on ne montre que l'épaisseur
    if profil: u = P(1, .5) - P(0, .5); e = np.array([-u[1], u[0]]) / np.hypot(*u) * 9
    out = np.zeros((TY, TX, 4), np.float32); S = 3
    for face, src4, dst4 in ((0, [Q(0, 1), Q(1, 1), Q(1, 1) + d, Q(0, 1) + d], [P(0, 1), P(1, 1), P(1, 1) + e, P(0, 1) + e]), (1, [Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1)], [P(0, 0), P(1, 0), P(1, 1), P(0, 1)])):
        a = np.float32([versImage(p) for p in src4]); z = np.float32([versFen(p) for p in dst4]) * S
        aire = abs(cv2.contourArea(z)); 
        if aire < 60 or face and profil: continue
        m = np.zeros(alpha.shape, np.uint8); cv2.fillConvexPoly(m, np.int32(a), 255); m = cv2.dilate(m, np.ones((5, 5)))
        t = cv2.warpPerspective(battant * (m[..., None] / 255.), cv2.getPerspectiveTransform(a, z), (TX * S, TY * S), flags=cv2.INTER_LINEAR)
        out = dessus(out, cv2.resize(t, (TX, TY), interpolation=cv2.INTER_AREA))
    return out
def contour(im, k=1.3):   # un fin contour sombre : la porte doit se lire sur le sol bleu nuit
    a = im[..., 3]; g = cv2.GaussianBlur(cv2.dilate(a, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))), (0, 0), .7); bord = np.zeros_like(im); bord[..., 3] = g * .9; bord[..., 0] = 14 * g * .9 / 255; bord[..., 2] = 8 * g * .9 / 255; return dessus(bord, im)
os.makedirs(SORTIE, exist_ok=True)
CL = 1.22
c = contour(bois(poser(cadre), CL)); sauver("cadre", c)
feuille = np.zeros((TY * 3, TX * 4, 4), np.float32)
for i in range(N):
    o = i / (N - 1); im = poser(battant) if i == N - 1 else quad(o); feuille[(i // 4) * TY:(i // 4 + 1) * TY, (i % 4) * TX:(i % 4 + 1) * TX] = contour(bois(im, CL))
sauver("battant", feuille)
# --- la lampe, en gris (le jeu la teinte)
m = np.zeros(alpha.shape, np.uint8); cv2.rectangle(m, (756, 103), (856, 136), 255, -1); hsv = cv2.cvtColor(np.clip(coul, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
rouge = ((hsv[..., 0] < 9) | (hsv[..., 0] > 168)) & (hsv[..., 1] > 90); m = cv2.morphologyEx((m * rouge).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15)))
L = np.clip(coul.max(2) * .55 + coul.mean(2) * .75, 0, 255); l4 = np.dstack([L, L, L, np.full_like(L, 255)]) * (m[..., None] / 255.); sauver("lampe", poser(l4))
# --- la lumière : l'intérieur éclatant, puis une nappe qui déborde un peu sur le sol. Blanc, à peine doré au bord.
y, x = np.mgrid[0:TY, 0:TX].astype(np.float32); x = x / E + X0; y = y / E + Y0
def lum(a): a = np.clip(a, 0, 1); t = np.clip(a * 1.5, 0, 1); return np.dstack([(205 + 50 * t) * a, (240 + 15 * t) * a, 255 * a, 255 * a]).astype(np.float32)
dedans = np.exp(-np.maximum(0, np.abs(x) - 58) ** 2 / 6) * ((y > -H) & (y <= 1.5)); larg = 58 + np.maximum(0, y) * .42
sol = np.where(y > 0, np.exp(-y / 30) * 1.12 / (1 + np.exp((np.abs(x) - larg) / (2.5 + np.maximum(0, y) * .16))), 0) * np.clip((104 - y) / 40, 0, 1)
sauver("lumiere", lum(np.maximum(dedans, sol)), 92)
cy = -34.; an = np.arctan2(x, y - cy); g = np.zeros_like(an)
for a0, l, f in ((-.62, .05, .7), (-.42, .035, 1), (-.2, .06, .8), (.02, .04, 1), (.2, .035, .7), (.37, .06, .95), (.6, .045, .75)): g += f * np.exp(-((an - a0) / l) ** 2)
r = np.where(y > 0, g * np.exp(-y / 46) * np.clip((108 - y) / 45, 0, 1) * np.clip(y / 6, 0, 1), 0); sauver("rayons", lum(cv2.GaussianBlur(r.astype(np.float32), (0, 0), 2) * .75), 90)
print(TX, TY)
