# Bouffon Clash : simulateur de parties pour régler l'équilibrage (python3 outils/bc_simulation.py).
# Lit /tmp/cartes.json (export de cartes.js). Joueurs « gloutons » : chaque carte lance tout ce qui est prêt et vise la carte la plus faible.
EMAX=999
import json, random, statistics, sys
CARTES = json.load(open("/tmp/cartes.json"))
RANG = {"commune":0,"rare":1,"epique":2,"legendaire":3,"secrete":4}

def stats(c, P):
    """Nouvelles stats : PV et attaque par rareté, petite variation selon les stats d'origine."""
    r = c["rarete"]
    meme = [x for x in CARTES if x["rarete"] == r]
    def pos(key):
        vs = [x[key] for x in meme]; lo, hi = min(vs), max(vs)
        return 0.5 if hi == lo else (c[key] - lo) / (hi - lo)
    if r == "secrete": return c.get("pv", 21), 0
    pv_lo, pv_hi = P["pv"][r]; a_lo, a_hi = P["atk"][r]
    return round(pv_lo + (pv_hi - pv_lo) * pos("defense")), round(a_lo + (a_hi - a_lo) * pos("attaque"))

def caps(c, P):
    if c.get("capacites"): return c["capacites"]
    _, a = stats(c, P)
    return [{"nom":"Attaque","recharge":1,"effets":[{"type":"degats","valeur":a}]},
            {"nom":"Coup spécial","recharge":3,"effets":[{"type":"degats","valeur":2*a}]}]

def val(e, atk):
    v = e.get("valeur", 0)
    if isinstance(v, str) and v.endswith("%"): return round(atk * float(v[:-1]) / 100)
    return int(v or 0)

def jouer(d0, d1, P, une_action=False):
    pl = []
    premier = random.randint(0, 1)
    for cote, deck in enumerate((d0, d1)):
        cs = []
        for c in deck:
            pv, a = stats(c, P); cp = caps(c, P)
            handi = any(x.get("type") == "passive" and any(e["type"] == "handicap" for e in x["effets"]) for x in cp)
            decal = 1 if cote != premier else 0
            cs.append(dict(id=c["id"], pv=21 if handi else pv, pvmax=21 if handi else pv, atk=a, caps=cp, handi=handi, bouclier=0, etourdi=0,
                           cd=[max(0, x.get("recharge", 1) - 1 - decal) if x.get("type") != "passive" else 0 for x in cp]))
        pl.append(cs)
    energie = [0, 0]; tour = premier; num = 1
    vivants = lambda s: [c for c in pl[s] if c["pv"] > 0]
    def passif(c, typ):
        if c["handi"]: return 0
        return sum(val(e, 0) for x in c["caps"] if x.get("type") == "passive" and x.get("declencheur") == "degats_recus" for e in x["effets"] if e["type"] == typ)
    def frapper(src_cote, src, cible, m):
        if cible["pv"] <= 0: return
        if cible["bouclier"]: cible["bouclier"] = 0; return
        ren = round(m * min(100, passif(cible, "renvoi")) / 100) if src is not None else 0
        m = min(cible["pv"], m - ren); cible["pv"] -= m
        g = round(m * passif(cible, "pvmax") / 100) if cible["pv"] > 0 else 0; cible["pvmax"] += g
        if cible["pv"] <= 0 and cible["handi"] and src is not None and src["pv"] > 0 and not src["handi"]:
            src.update(handi=True, pv=21, pvmax=21)
        if ren and src is not None and src["pv"] > 0:
            src["pv"] -= min(src["pv"], ren)
    while True:
        manche = (num + 1) // 2
        s = tour; adv = 1 - s
        # début de tour
        for c in pl[s]:
            c["bouclier"] = 0
            if manche >= 20 and c["pv"] > 0:
                c["pv"] -= min(c["pv"], -(-c["pvmax"] * (10 + 5 * (manche - 20)) // 100))
        if not vivants(0) or not vivants(1): break
        for c in random.sample(pl[s], len(pl[s])):
            if c["pv"] <= 0 or c["handi"] or c["etourdi"] > 0: continue
            ordre = sorted(range(len(c["caps"])), key=lambda i: -c["caps"][i].get("recharge", 1))
            for ci in ordre:
                cap = c["caps"][ci]
                if cap.get("type") == "passive" or c["cd"][ci] > 0 or c["pv"] <= 0 or c["handi"]: continue
                if not vivants(adv): break
                effs = cap["effets"]
                if all(e["type"] == "soin" for e in effs) and c["pvmax"] - c["pv"] < val(effs[0], c["atk"]) * 0.6: continue
                mult = 1 + 0.1 * energie[s]
                for e in effs:
                    t = e["type"]; cib = e.get("cible", "soi" if t in ("soin", "bouclier", "energie") else "ennemi")
                    ennemis = [x for x in vivants(adv) if not (x["handi"])] or vivants(adv)
                    if t == "degats":
                        m = round(val(e, c["atk"]) * mult)
                        for _ in range(e.get("coups", 1)):
                            if cib == "aleatoire": cibles = [random.choice(vivants(adv))] if vivants(adv) else []
                            elif cib == "ennemis": cibles = vivants(adv)
                            elif cib == "ennemis2": cibles = sorted(ennemis, key=lambda x: x["pv"])[:2]
                            else: cibles = [min(ennemis, key=lambda x: x["pv"])] if ennemis else []
                            for x in cibles: frapper(s, c, x, m)
                    elif t == "soin":
                        for x in (vivants(s) if cib == "allies" else [c]): x["pv"] = min(x["pvmax"], x["pv"] + val(e, c["atk"]))
                    elif t == "bouclier":
                        tgt = c if cib == "soi" else min(vivants(s), key=lambda x: x["pv"]); tgt["bouclier"] = 1
                    elif t == "energie": energie[s] = min(EMAX, energie[s] + val(e, c["atk"]))
                    elif t == "etourdir":
                        for x in (vivants(adv) if cib == "ennemis" else ennemis[:1]): x["etourdi"] = max(x["etourdi"], e.get("tours", 1))
                c["cd"][ci] = cap.get("recharge", 1)
                if une_action: break
        # fin de tour
        for c in pl[s]:
            c["cd"] = [max(0, x - 1) for x in c["cd"]]; c["etourdi"] = max(0, c["etourdi"] - 1)
        if not vivants(adv): break
        tour = adv; num += 1
        if num > 200: break
    jouer.gagnant = 0 if vivants(0) and not vivants(1) else 1 if vivants(1) and not vivants(0) else -1
    return (num + 1) // 2

def run(P, n=3000, une_action=False):
    res = {}
    for mode in ("hasard", "fortes"):
        ms = []
        for _ in range(n):
            if mode == "hasard": d0, d1 = random.sample(CARTES, 4), random.sample(CARTES, 4)
            else:
                top = sorted(CARTES, key=lambda c: (RANG[c["rarete"]] if c["rarete"] != "secrete" else -1, c["attaque"] + c["defense"]), reverse=True)[:8]
                d0, d1 = random.sample(top, 4), random.sample(top, 4)
            ms.append(jouer(d0, d1, P, une_action))
        ms.sort()
        res[mode] = (ms[len(ms)//10], statistics.median(ms), ms[9*len(ms)//10])
    return res

ACTUEL = {"pv": {"commune": (66, 86), "rare": (128, 166), "epique": (182, 220), "legendaire": (248, 284)},
          "atk": {"commune": (13, 23), "rare": (46, 65), "epique": (75, 86), "legendaire": (110, 114)}}
if __name__ == "__main__":
    print("actuel", run(ACTUEL, 1000))

def taux(P, deckA, deckB, n=1500):
    import random
    g = 0
    for _ in range(n):
        g += gagnant(deckA, deckB, P) == 0
    return g / n

def gagnant(d0, d1, P):
    # rejoue et renvoie le camp gagnant
    global _dernier
    import sim
    jouer(d0, d1, P); return jouer.gagnant
