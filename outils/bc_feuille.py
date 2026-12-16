# Bouffon Clash : génère le tableau des capacités (.xlsx) à partir de cartes.js.
# node … > /tmp/cartes_full.json (voir l'export dans l'historique), puis python3 outils/bc_feuille.py
import json
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter as L

D = json.load(open("/tmp/cartes_full.json"))
RAR = {r["id"]: r for r in D["raretes"]}
ORDRE = ["secrete", "legendaire", "epique", "rare", "commune"]
EFF = {"degats": "Dégâts", "soin": "Soin", "poison": "Poison", "etourdir": "Étourdir", "handicap": "Handicap", "bouclier": "Bouclier",
       "energie": "Bouff'Power", "pvmax": "PV max (% des dégâts reçus)", "renvoi": "Renvoi (% des dégâts)", "purge": "Purification"}
CIB = {"ennemi": "Un ennemi (au choix)", "ennemis2": "Deux ennemis (au choix)", "ennemis": "Tous les ennemis", "aleatoire": "Un ennemi au hasard",
       "soi": "Lui-même", "allie": "Un allié (au choix)", "allies": "Toute l'équipe", "au_choix": "Ennemi ou allié (au choix)"}
DECL = {"toujours": "Toujours", "degats_recus": "Quand il reçoit des dégâts", "debut_tour": "Début de mon tour", "ko": "Quand il est K.O."}
CIB_TXT = {"ennemi": "un ennemi", "ennemis2": "deux ennemis au choix", "ennemis": "tous les ennemis", "aleatoire": "un ennemi au hasard",
           "soi": "lui-même", "allie": "un allié", "allies": "toute l'équipe", "au_choix": "une carte au choix"}

def val(v, atk):
    if isinstance(v, str) and v.endswith("%"): return round(atk * float(v[:-1]) / 100)
    return v
def cible_def(e): return e.get("cible") or ("soi" if e["type"] in ("soin", "bouclier", "renfort", "energie") else "ennemi")
def texte(e, atk):
    t, c = e["type"], cible_def(e); v = val(e.get("valeur"), atk); sur = CIB_TXT.get(c, c)
    if t == "degats":
        if c == "au_choix": return f"{v} dégâts à un ennemi ou {v} de soin à un allié (au choix)"
        if e.get("coups", 1) > 1: return f"{e['coups']} × {v} dégâts" + (", chaque coup au hasard" if c == "aleatoire" else f" à {sur}")
        return f"{v} dégâts à {sur}"
    return {"soin": f"soigne {v} PV ({sur})", "bouclier": f"Bouclier sur {sur}", "renvoi": f"Renvoi de {v} % des dégâts à l'attaquant",
            "pvmax": f"gagne {v} % des dégâts reçus en PV max", "energie": f"+{v} Bouff'Power pour l'équipe",
            "poison": f"Poison {v}/tour pendant {e.get('tours', 2)} tours" + ("" if c == "ennemi" else f" ({sur})"),
            "etourdir": f"Étourdit {sur}", "handicap": "Handicap permanent" if c == "soi" else f"Handicape {sur}",
            "purge": f"Purifie {sur}"}.get(t, t)

def ranger(caps): return sorted(caps, key=lambda x: 1000 if x.get("type") == "passive" else x.get("recharge", 1))

wb = Workbook()
# ---------------- Capacités
ws = wb.active; ws.title = "Capacités"
ent = ["Carte", "Rareté", "❤ PV", "N°", "Capacité", "Type", "Recharge (tours)", "Déclencheur (passif)"]
for i in range(1, 5): ent += [f"Effet {i}", f"Valeur {i}", f"Cible {i}", f"Tours {i}"]
ent += ["Ce que ça fait (texte du jeu)", "Perso ?", "ID carte"]
ws.append(ent)
cartes = sorted(D["cartes"], key=lambda c: (ORDRE.index(c["rarete"]), -c["pv"]))
NB_EFF = 4
ligne = 2; bandes = []
for ci, c in enumerate(cartes):
    perso = bool(c.get("capacites"))
    caps = ranger(c["capacites"]) if perso else D["defaut"]
    lignes = max(3, len(caps))
    debut = ligne
    for n in range(lignes):
        cap = caps[n] if n < len(caps) else None
        row = [c["nom"], RAR[c["rarete"]]["nom"], f"=INDEX(Cartes!$C:$C,MATCH($AA{ligne},Cartes!$F:$F,0))", n + 1]
        if cap:
            pas = cap.get("type") == "passive"
            row += [cap["nom"], "Passive" if pas else "Active", None if pas else cap.get("recharge", 1), DECL.get(cap.get("declencheur")) if pas else None]
            effs = cap.get("effets", [])
            for k in range(NB_EFF):
                if k < len(effs):
                    e = effs[k]; v = val(e.get("valeur"), c["attaque"])
                    if e.get("coups", 1) > 1: v = f"{e['coups']}*{v}"
                    if e["type"] in ("bouclier", "etourdir", "handicap", "purge"): v = None
                    tours = e.get("tours") if e["type"] in ("poison", "etourdir") else None
                    if e["type"] == "poison" and tours is None: tours = 2
                    if e["type"] == "etourdir" and tours is None: tours = 1
                    show_cib = None if e["type"] in ("energie", "pvmax", "renvoi") or (e["type"] == "handicap" and cible_def(e) == "soi") else CIB.get(cible_def(e))
                    row += [EFF.get(e["type"], e["type"]), v, show_cib, tours]
                else: row += [None] * 4
            row += [cap.get("description") or ", ".join(texte(e, c["attaque"]) for e in effs), "Oui" if perso else "", c["id"]]
        else:
            row += [None] * (4 + 4 * NB_EFF + 1) + ["Oui" if perso else "", c["id"]]
        ws.append(row); ligne += 1
    bandes.append((debut, ligne - 1, ci % 2, c["rarete"], perso))

# styles
NOIR = PatternFill("solid", fgColor="1F1A3D"); BLANC = Font(bold=True, color="FFFFFF")
for cell in ws[1]: cell.fill = NOIR; cell.font = BLANC; cell.alignment = Alignment(vertical="center", wrap_text=True)
ws.row_dimensions[1].height = 32
fines = Side(style="thin", color="D9D6EA")
EFF_FILL = ["FFF3F3", "F3F8FF", "F6FFF3", "FFF9EC"]
for d, f, alt, rar, perso in bandes:
    for r in range(d, f + 1):
        for col in range(1, len(ent) + 1):
            cell = ws.cell(r, col)
            if alt: cell.fill = PatternFill("solid", fgColor="F7F6FC")
            cell.alignment = Alignment(vertical="center", wrap_text=(col == 25))
        rc = RAR[rar]["couleur"].lstrip("#")
        ws.cell(r, 2).fill = PatternFill("solid", fgColor=rc); ws.cell(r, 2).font = Font(bold=True, color="1F1A3D")
        ws.cell(r, 3).font = Font(color="6B6B75")
        ws.cell(r, 5).font = Font(bold=True)
    ws.cell(d, 1).font = Font(bold=True, size=11)
    for col in range(1, len(ent) + 1): ws.cell(f, col).border = Border(bottom=Side(style="medium", color="B9B4D9"))
larg = {1: 24, 2: 12, 3: 8, 4: 5, 5: 28, 6: 10, 7: 10, 8: 24, 25: 60, 26: 8, 27: 22}
for col in range(1, len(ent) + 1):
    if 9 <= col <= 24: w = [22, 9, 24, 7][(col - 9) % 4]
    else: w = larg.get(col, 12)
    ws.column_dimensions[L(col)].width = w
ws.column_dimensions[L(26)].width = 8
# ID column is AA? check: len(ent)
assert ent[-1] == "ID carte"
ws.freeze_panes = "F2"
N = ligne - 1
def dv(lst, cols):
    v = DataValidation(type="list", formula1='"' + ",".join(lst) + '"', allow_blank=True, showErrorMessage=False)
    ws.add_data_validation(v)
    for col in cols: v.add(f"{col}2:{col}{N + 40}")
dv(["Active", "Passive"], ["F"])
dv(list(DECL.values()), ["H"])
dv(list(EFF.values()), ["I", "M", "Q", "U"])
dv(list(CIB.values()), ["K", "O", "S", "W"])
print("lignes", N, "colonnes", len(ent), "ID col", L(len(ent)))

# ---------------- Cartes
wc = wb.create_sheet("Cartes")
wc.append(["Carte", "Rareté", "❤ PV", "Attaque (par défaut)", "Capacités perso", "ID carte"])
for c in cartes:
    wc.append([c["nom"], RAR[c["rarete"]]["nom"], c["pv"], c["attaque"], "Oui" if c.get("capacites") else "", c["id"]])
for cell in wc[1]: cell.fill = NOIR; cell.font = BLANC
for r in range(2, len(cartes) + 2):
    rar = cartes[r - 2]["rarete"]
    wc.cell(r, 2).fill = PatternFill("solid", fgColor=RAR[rar]["couleur"].lstrip("#")); wc.cell(r, 2).font = Font(bold=True, color="1F1A3D")
    wc.cell(r, 1).font = Font(bold=True)
for col, w in zip("ABCDEF", (26, 12, 9, 18, 15, 24)): wc.column_dimensions[col].width = w
wc.freeze_panes = "B2"

# ---------------- Règles
wr = wb.create_sheet("Règles")
R = [("Comment remplir", None),
     ("Une ligne = une capacité. Chaque carte a au moins 3 lignes : remplis celles que tu veux, laisse vide une ligne inutile.", None),
     ("Les capacités sont rangées dans le jeu par recharge (la plus courte en haut), les passifs en bas.", None),
     ("Une capacité peut avoir jusqu'à 4 effets (Effet 1 à 4), lancés ensemble dans l'ordre.", None),
     ("Plusieurs coups : écris « 6*20 » dans Valeur = 6 coups de 20.", None),
     ("La colonne « Ce que ça fait » et « Perso ? » sont remplies par Claude : pas besoin d'y toucher.", None),
     ("Les PV se changent dans l'onglet Cartes (la colonne PV de Capacités suit toute seule).", None),
     (None, None),
     ("Effet", "Ce qu'il fait"),
     ("Dégâts", "Retire des PV tout de suite. Augmenté de 10 % par Bouff'Power de l'équipe."),
     ("Soin", "Rend des PV, sans dépasser les PV max."),
     ("Poison", "Retire Valeur PV au début de chaque tour de la victime, pendant Tours tours (2 par défaut). Deux poisons ne s'additionnent pas : le plus fort reste."),
     ("Étourdir", "La carte ne peut rien lancer pendant le prochain tour de son joueur (ou Tours tours)."),
     ("Bouclier", "Annule complètement la prochaine attaque reçue, puis se casse. Dure jusqu'au début du prochain tour de celui qui l'a posé."),
     ("Bouff'Power", "Énergie de toute l'équipe, gardée toute la partie. Chaque Bouff'Power = +10 % de dégâts et de poison. 5 au maximum (+50 %)."),
     ("Handicap", "La carte ne peut plus rien faire (ni attaque, ni capacité, ni passif), PV bloqués à 21. Celui qui la tue devient handicapé (avec le poison : celui qui l'a posé)."),
     ("PV max (% des dégâts reçus)", "Passif « Quand il reçoit des dégâts » : gagne Valeur % des dégâts reçus en PV max (il perd quand même les PV). Marche aussi avec le poison."),
     ("Renvoi (% des dégâts)", "Passif « Quand il reçoit des dégâts » : ne prend que (100 − Valeur) % des dégâts, Valeur % sont renvoyés à l'attaquant. Pas sur le poison ; un bouclier passe avant."),
     ("Purification", "Retire le handicap (la carte retrouve ses PV max d'avant), le poison et l'étourdissement."),
     (None, None),
     ("Cible", "Qui reçoit l'effet"),
     ("Un ennemi (au choix)", "Le joueur clique une carte adverse. C'est la cible par défaut des dégâts, du poison et de l'étourdissement."),
     ("Deux ennemis (au choix)", "Le joueur clique 2 cartes adverses différentes."),
     ("Tous les ennemis", "Chaque carte adverse debout."),
     ("Un ennemi au hasard", "Avec plusieurs coups, chaque coup tire une nouvelle cible au hasard."),
     ("Ennemi ou allié (au choix)", "Le joueur clique n'importe quelle carte : adverse = dégâts, à lui = soin du même montant."),
     ("Lui-même", "La carte qui lance. Cible par défaut du soin, du bouclier et du Bouff'Power."),
     ("Un allié (au choix)", "Le joueur clique une de ses cartes (elle-même comprise)."),
     ("Toute l'équipe", "Toutes les cartes debout du joueur."),
     (None, None),
     ("Tours et manches", None),
     ("Un tour = un joueur joue. Une manche = les deux ont joué. Recharges, poison et étourdissement se comptent en tours du joueur concerné.", None),
     ("Pendant son tour, on peut lancer toutes les capacités prêtes de toutes ses cartes. Temps : 15 s par carte debout + 20 s.", None),
     ("À partir de la manche 20, l'usure retire des PV à tout le monde à chaque tour (10 %, puis +5 % par manche).", None)]
for a, b in R: wr.append([a, b])
for r, (a, b) in enumerate(R, start=1):
    if b is None and a in ("Comment remplir", "Tours et manches"): wr.cell(r, 1).font = Font(bold=True, size=13)
    if a in ("Effet", "Cible"): 
        for col in (1, 2): wr.cell(r, col).fill = NOIR; wr.cell(r, col).font = BLANC
    elif b: wr.cell(r, 1).font = Font(bold=True); wr.cell(r, 2).alignment = Alignment(wrap_text=True, vertical="top")
wr.column_dimensions["A"].width = 30; wr.column_dimensions["B"].width = 100
wb.save("/home/claude/sheets/capacites_bouffon_clash_v3.xlsx")
