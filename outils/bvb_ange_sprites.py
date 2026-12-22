"""Ball vs Ball : découpe les sprites de l'Ange en pièces animables pour le jeu.

On garde les ailes, l'auréole, l'œil et les deux anneaux du niveau 3. La bille, le portrait et les PV
sont retirés : le jeu les dessine déjà. Les racines des ailes sont prolongées sous la bille, pour qu'aucun trou
n'apparaisse quand elles battent. Les anneaux sont tirés de la différence entre chaque variante du niveau 3
et la variante sans anneau.

Usage :
  python3 outils/bvb_ange_sprites.py N1.png N2.png N3_deux_anneaux.png N3_anneau_droit.png N3_anneau_gauche.png N3_sans_anneau.png
Sortie : jeux/ball-vs-ball/sprites/ange/*.png et pieces.json (cadre de chaque pièce dans le dessin d'origine,
point d'attache, ovale de la bille). Les 5 images des niveaux 2 et 3 doivent être alignées sur le même cadre ;
le niveau 1 peut avoir son propre cadre et sa propre taille. Chaque dessin est d'abord ramené à une bille d'environ
218 px de rayon (les seuils ci-dessous sont en pixels à cette échelle).
"""
import sys, json, pathlib
import numpy as np, cv2
from PIL import Image

if len(sys.argv) != 7: sys.exit(__doc__)
SOURCES = dict(zip(["N1", "N2", "N3_deux", "N3_droit", "N3_gauche", "N3_aucun"], sys.argv[1:]))
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "ange"
SORTIE.mkdir(parents=True, exist_ok=True)
RAYON_REF = 218
def boule(a):
    r, g, b, al = [a[..., k].astype(int) for k in range(4)]
    rouge = ((r > 150) & (g < 110) & (b < 120) & (r - g > 80) & (al > 200)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(rouge, 8)
    k = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]); cadre = (lab == k).astype(np.uint8)
    cont, _ = cv2.findContours(cadre, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cont, key=cv2.contourArea)
    plein = np.zeros_like(cadre); cv2.drawContours(plein, [c], -1, 1, -1)
    (cx, cy), (ax, ay), ang = cv2.fitEllipse(c)
    return plein, dict(cx=cx, cy=cy, demiL=min(ax, ay) / 2, demiH=max(ax, ay) / 2, ang=ang)
def brut(n): return np.array(Image.open(SOURCES[n]).convert("RGBA"))
def echelle(n): _, e = boule(brut(n)); return RAYON_REF / np.sqrt(e["demiL"] * e["demiH"])
# Le niveau 1 a son cadre à lui ; les niveaux 2 et 3 partagent l'échelle du dessin sans anneau (les anneaux viennent
# des différences entre variantes : elles doivent rester superposables pixel à pixel).
ECHELLES = {"N1": echelle("N1")}
ECHELLES.update(dict.fromkeys(["N2", "N3_deux", "N3_droit", "N3_gauche", "N3_aucun"], echelle("N3_aucun")))
def charge(n):
    a, s = brut(n), ECHELLES[n]
    if abs(s - 1) > 0.06:   # dessin d'une autre taille : on le ramène à l'échelle de référence
        a = np.array(Image.fromarray(a).resize((round(a.shape[1] * s), round(a.shape[0] * s)), Image.LANCZOS))
    return a
ECH = 0.5   # réduction des textures (la bille fait ~110 px de rayon : assez net pour l'aperçu du draft)
meta = {"echelle": ECH, "jeux": {}}

def premul(a):
    f = a.astype(np.float32) / 255; f[..., :3] *= f[..., 3:4]; return f
def depremul(f):
    out = f.copy(); al = np.clip(out[..., 3:4], 1e-4, 1); out[..., :3] = np.where(out[..., 3:4] > 1e-4, out[..., :3] / al, 0)
    return np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)

def rogner(img, marge=3):
    ys, xs = np.nonzero(img[..., 3] > 2)
    x0, y0 = max(0, xs.min() - marge), max(0, ys.min() - marge)
    x1, y1 = min(img.shape[1], xs.max() + 1 + marge), min(img.shape[0], ys.max() + 1 + marge)
    return img[y0:y1, x0:x1], (int(x0), int(y0))

def enregistrer(jeu, nom, img, ancre=None, extra=None):
    piece, (x0, y0) = rogner(img)
    h, w = piece.shape[:2]
    petit = cv2.resize(piece, (max(1, round(w * ECH)), max(1, round(h * ECH))), interpolation=cv2.INTER_AREA)
    Image.fromarray(petit).save(SORTIE / f"{nom}.png", optimize=True)
    d = {"fichier": f"{nom}.png", "x": x0, "y": y0, "l": w, "h": h}
    if ancre is not None: d["ancre"] = [round(float(ancre[0]), 1), round(float(ancre[1]), 1)]
    if extra: d.update(extra)
    meta["jeux"][jeu]["pieces"][nom] = d
    return d

def separer(a, M):
    """Composantes hors de la bille : chaque pixel (même le halo léger) va à la composante opaque la plus proche."""
    al = a[..., 3]
    Md = cv2.dilate(M, np.ones((7, 7), np.uint8))
    opaque = ((al > 128) & (Md == 0)).astype(np.uint8)
    n, lab, st, cen = cv2.connectedComponentsWithStats(opaque, 8)
    garde = [k for k in range(1, n) if st[k, cv2.CC_STAT_AREA] > 400 and st[k, cv2.CC_STAT_HEIGHT] > 14]
    marqueurs = np.zeros(lab.shape, np.int32)
    for k in garde: marqueurs[lab == k] = k
    # le plus proche des pixels semi-transparents (lueur, bords)
    fond = (marqueurs == 0).astype(np.uint8)
    _, idx = cv2.distanceTransformWithLabels(fond, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(fond == 0)
    table = np.zeros(idx.max() + 1, np.int32); table[idx[ys, xs]] = marqueurs[ys, xs]
    proche = table[idx]
    dist = cv2.distanceTransform(fond, cv2.DIST_L2, 5)
    proche[(al <= 2) | (Md > 0) | (dist > 45)] = 0
    return proche, {k: dict(x=int(st[k][0]), y=int(st[k][1]), l=int(st[k][2]), h=int(st[k][3]), cx=float(cen[k][0]), cy=float(cen[k][1])) for k in garde}

def piece(a, lab, k):
    out = np.zeros_like(a); m = lab == k; out[m] = a[m]; return out

def prolonger_racine(img, M, profondeur=40):
    """Prolonge l'aile sous la bille (cachée en jeu) pour qu'aucun trou n'apparaisse quand elle bat :
    chaque pixel ajouté prend la couleur du pixel d'aile opaque le plus proche."""
    # la bande qui touche le cadre rouge est teintée (reflets, ombre) : on l'enlève avant de prolonger
    contact = cv2.dilate(M, np.ones((25, 25), np.uint8))
    img = img.copy(); img[contact > 0] = 0
    al = (img[..., 3] > 200).astype(np.uint8)
    zone = cv2.dilate(al, np.ones((profondeur * 2 + 1, profondeur * 2 + 1), np.uint8)) & contact & (1 - al)
    if zone.sum() == 0: return img
    # couleur prise à l'intérieur des plumes, pas sur leur contour bleu (sinon le prolongement fait une tache sombre)
    source = cv2.erode(al, np.ones((9, 9), np.uint8))
    if source.sum() < 50: source = al
    fond = (source == 0).astype(np.uint8)
    _, idx = cv2.distanceTransformWithLabels(fond, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(source)
    tx = np.zeros(idx.max() + 1, np.int32); ty = np.zeros(idx.max() + 1, np.int32); tx[idx[ys, xs]] = xs; ty[idx[ys, xs]] = ys
    out = img.copy(); zy, zx = np.nonzero(zone)
    out[zy, zx, :3] = img[ty[idx[zy, zx]], tx[idx[zy, zx]], :3]; out[zy, zx, 3] = 255
    return out

RENTRE = 0.86   # comme dans ange.js : les racines passent un peu sous la bille
def garder_sous_la_bille(img, prolong, root, e, marge=0.93):
    """Ne garde du prolongement que ce qui tombe sous la bille ronde du jeu (le reste dépasserait)."""
    k = 1 / np.sqrt(e["demiL"] * e["demiH"])
    gx0 = (root[0] - e["cx"]) / e["demiL"] * RENTRE; gy0 = (root[1] - e["cy"]) / e["demiH"] * RENTRE
    ys, xs = np.nonzero(prolong)
    gx = gx0 + (xs - root[0]) * k; gy = gy0 + (ys - root[1]) * k
    dehors = gx * gx + gy * gy > marge * marge
    img[ys[dehors], xs[dehors], 3] = 0
    return img

def racine(img, M):
    """Point d'attache : le milieu de la partie de l'aile qui touche la bille."""
    al = (img[..., 3] > 128).astype(np.uint8)
    contact = al & cv2.dilate(M, np.ones((15, 15), np.uint8))
    ys, xs = np.nonzero(contact)
    return float(xs.mean()), float(ys.mean())

def jeu_ailes(jeu, source, nom_ailes):
    a = charge(source); M, e = boule(a)
    meta["jeux"][jeu] = {"boule": {k: round(float(v), 1) for k, v in e.items() if k != "ang"}, "pieces": {}}
    lab, comps = separer(a, M)
    tri = sorted(comps.items(), key=lambda kv: (kv[1]["cy"], kv[1]["cx"]))
    for k, c in tri:
        img = piece(a, lab, k)
        petit = c["l"] < 120 and c["h"] < 80
        if petit:   # un œil : on garde sa seule boîte (pas les miettes du bord de la bille)
            boite = np.zeros(img.shape[:2], bool); boite[c["y"] - 3:c["y"] + c["h"] + 3, c["x"] - 3:c["x"] + c["l"] + 3] = True
            img[~boite] = 0
            if f"{jeu}_oeil" not in meta["jeux"][jeu]["pieces"]:
                enregistrer(jeu, f"{jeu}_oeil", img, (c["cx"], c["cy"]))
            meta["jeux"][jeu].setdefault("yeux", []).append([round(c["cx"], 1), round(c["cy"], 1)])
        elif c["cy"] < e["cy"] - e["demiH"] * 0.9 and abs(c["cx"] - e["cx"]) < 60:   # l'auréole (et l'œil du haut collé à sa lueur)
            enregistrer_aureole(jeu, img, a, M)
        else:   # une aile
            cote = "g" if c["cx"] < e["cx"] else "d"
            haut = c["cy"] < e["cy"]
            nom = f"{jeu}_aile_{'haut' if haut else 'bas'}_{cote}" if nom_ailes == 4 else f"{jeu}_aile_{cote}"
            r0 = racine(piece(a, lab, k), M)
            avant = img[..., 3] > 200
            img = prolonger_racine(img, M)
            img = garder_sous_la_bille(img, (img[..., 3] > 0) & ~avant, r0, e)
            enregistrer(jeu, nom, img, r0)
    return a, M, e

def anneau_dore(img):
    al = img[..., 3].astype(np.float32)
    garde = np.clip((al - 175) / 60, 0, 1)   # la lueur légère part (le jeu ajoute la sienne), le bord reste doux
    out = img.copy(); out[..., 3] = (al * garde).astype(np.uint8); return out
def enregistrer_aureole(jeu, img, a, M):
    """Sépare l'œil du haut (blanc et noir, opaque) de l'auréole dorée et de sa lueur."""
    rgb = img[..., :3].astype(int); al = img[..., 3]
    sat = rgb.max(-1) - rgb.min(-1)
    neutre = ((sat < 60) & (al > 160)).astype(np.uint8)   # blanc, gris, noir : l'œil
    n, lab, st, cen = cv2.connectedComponentsWithStats(neutre, 8)
    oeil = None
    for k in range(1, n):
        x, y, w, h, ar = st[k]
        if 50 < w < 120 and 30 < h < 80 and ar > 800: oeil = k
    if oeil is None:
        enregistrer(jeu, f"{jeu}_aureole", anneau_dore(img), None); return
    x, y, w, h, _ = st[oeil]
    zone_oeil = np.zeros(al.shape, np.uint8); zone_oeil[max(0, y - 3):y + h + 3, max(0, x - 3):x + w + 3] = 1
    eye = np.zeros_like(img); eye[zone_oeil > 0] = img[zone_oeil > 0]
    meta["jeux"][jeu].setdefault("yeux", []).insert(0, [round(x + w / 2, 1), round(y + h / 2, 1)])
    if f"{jeu}_oeil" not in meta["jeux"][jeu]["pieces"]: enregistrer(jeu, f"{jeu}_oeil", eye, (x + w / 2, y + h / 2))
    # auréole : on bouche le trou de l'œil dans la lueur (douce, elle s'interpole bien)
    halo = img.copy()
    trou = cv2.dilate(zone_oeil, np.ones((5, 5), np.uint8))
    for c in range(4): halo[..., c] = cv2.inpaint(np.ascontiguousarray(halo[..., c]), trou, 9, cv2.INPAINT_TELEA)
    # pas d'or opaque recréé dans le trou : seule la lueur légère
    halo[trou > 0, 3] = np.minimum(halo[trou > 0, 3], 90)
    enregistrer(jeu, f"{jeu}_aureole", anneau_dore(halo), None)

# --- Niveau 1 : 2 ailes + auréole
jeu_ailes("n1", "N1", 2)
# --- Niveaux 2 et 3 : 4 ailes + auréole + yeux (même cadre pour N2 et les 4 variantes du N3)
base, M3, e3 = jeu_ailes("n23", "N3_aucun", 4)

# --- Anneaux du niveau 3 : différence entre chaque variante et celle sans anneau
def anneau(source, nom):
    c = charge(source); B = premul(base); C = premul(c)
    d = np.abs(C - B).sum(-1)
    coeur = (d > 0.35).astype(np.uint8)
    coeur = cv2.morphologyEx(coeur, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(coeur, 8)
    k = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]); coeur = (lab == k).astype(np.uint8)
    # là où l'or passe sur les cheveux roux, l'écart est faible : on referme la bande le long de l'anneau
    coeur = cv2.morphologyEx(coeur, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (23, 23)))
    coeur = cv2.erode(coeur, np.ones((3, 3), np.uint8))
    bande = cv2.dilate(coeur, np.ones((5, 5), np.uint8))
    # couleur de l'anneau : celle du cœur le plus proche ; alpha par moindres carrés (C = a·F + (1 − a)·B)
    fond = (coeur == 0).astype(np.uint8)
    _, idx = cv2.distanceTransformWithLabels(fond, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(coeur)
    tx = np.zeros(idx.max() + 1, np.int32); ty = np.zeros(idx.max() + 1, np.int32)
    tx[idx[ys, xs]] = xs; ty[idx[ys, xs]] = ys
    F = C[ty[idx], tx[idx]]; F[..., :3] = F[..., :3] / np.clip(F[..., 3:4], 1e-4, 1); F[..., 3] = 1
    dF, dC = F - B, C - B
    alpha = np.clip((dF * dC).sum(-1) / np.clip((dF * dF).sum(-1), 1e-4, None), 0, 1)
    alpha[coeur > 0] = np.maximum(alpha[coeur > 0], np.clip(C[..., 3][coeur > 0], 0, 1))
    alpha[bande == 0] = 0
    out = np.zeros_like(c)
    rgb = np.where(coeur[..., None] > 0, C[..., :3] / np.clip(C[..., 3:4], 1e-4, 1), F[..., :3])
    out[..., :3] = np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8); out[..., 3] = np.clip(alpha * 255 + 0.5, 0, 255).astype(np.uint8)
    out[coeur > 0, :3] = c[coeur > 0, :3]
    # seulement l'or et ses reflets clairs (pas les miettes d'aile ou de cheveux restées dans la bande)
    r, g, b = [out[..., i].astype(int) for i in range(3)]
    dore = ((r >= g - 8) & (g >= b - 8) & (r > 110)) | (np.minimum(np.minimum(r, g), b) > 205)
    out[~dore, 3] = 0
    # anneau vu en perspective : on ne garde que l'intérieur de son ellipse (ni lueur, ni liseré de la bille)
    H, W = r.shape; yy, xx = np.mgrid[:H, :W]; gauche = nom.endswith("gauche")
    or_vif = ((r > 200) & (g > 120) & (b < 120) & (r - b > 100) & (c[..., 3] > 240) & (coeur > 0)).astype(np.uint8)
    or_vif = cv2.morphologyEx(or_vif, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)); ys, xs = np.nonzero(or_vif)
    y0, y1 = ys.min() - 3, ys.max() + 3; ex = float(xs[ys < ys.min() + 5].mean()); bord = (xs.min() - 3) if gauche else (xs.max() + 3)
    rx, ry, ey = abs(ex - bord), (y1 - y0) / 2, (y0 + y1) / 2
    d = np.sqrt(((xx - ex) / rx) ** 2 + ((yy - ey) / ry) ** 2); interieur = np.clip((1.012 - d) * rx * 0.8, 0, 1)
    net = cv2.morphologyEx((out[..., 3] > 200).astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    out[..., 3] = (out[..., 3] * interieur * (cv2.dilate(net, np.ones((3, 3), np.uint8)) > 0)).astype(np.uint8)
    return enregistrer("n23", nom, out, (e3["cx"], e3["cy"]))
anneau("N3_gauche", "n23_anneau_gauche")
anneau("N3_droit", "n23_anneau_droit")

json.dump(meta, open(SORTIE / "pieces.json", "w"), indent=1, ensure_ascii=False)
print(json.dumps({j: {"boule": v["boule"], "pieces": {k: (p["l"], p["h"], p.get("ancre")) for k, p in v["pieces"].items()}, "yeux": v.get("yeux")} for j, v in meta["jeux"].items()}, ensure_ascii=False, indent=1))
