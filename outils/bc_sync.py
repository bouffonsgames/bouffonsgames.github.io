#!/usr/bin/env python3
"""Bouffon Clash : génère le SQL qui recopie jeux/bouffon-clash/cartes.js dans la table public.bc_cartes.
Usage : python3 outils/bc_sync.py > /tmp/bc_cartes.sql   (puis exécuter ce SQL sur Supabase)
Le serveur ne lit que bc_cartes : après avoir changé une carte ou ses capacités, il faut relancer ce script."""
import json, re, sys, pathlib

RACINE = pathlib.Path(__file__).resolve().parent.parent
texte = (RACINE / "jeux/bouffon-clash/cartes.js").read_text()

def tableau(nom):
    debut = texte.index(f"BC.{nom} = [") + len(f"BC.{nom} = ")
    prof, i = 0, debut
    for i, ch in enumerate(texte[debut:], debut):
        prof += ch == "["; prof -= ch == "]"
        if prof == 0: break
    bloc = texte[debut:i + 1]
    bloc = re.sub(r"//[^\n]*", "", bloc)                       # commentaires
    bloc = re.sub(r"([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:", r'\1"\2":', bloc)  # clés sans guillemets
    bloc = re.sub(r",(\s*[\]}])", r"\1", bloc)                 # virgules finales
    return json.loads(bloc)

defaut = tableau("CAPACITES_PAR_DEFAUT")
cartes = tableau("CARTES")
ids = set()
lignes = []
for c in cartes:
    if c["id"] in ids: sys.exit(f"id en double : {c['id']}")
    ids.add(c["id"])
    pv = c.get("pv") or 2 * c["defense"] + 40
    caps = c.get("capacites")   # null = capacités par défaut (rangées dans bc_config)
    if caps:   # même ordre que le jeu : recharge la plus courte en haut, passifs à la fin
        caps = sorted(caps, key=lambda x: 1000 if x.get("type") == "passive" else x.get("recharge", 1))
    q = lambda s: "'" + str(s).replace("'", "''") + "'"
    lignes.append(f"({q(c['id'])}, {q(c['nom'])}, {q(c['rarete'])}, {int(c['attaque'])}, {int(c['defense'])}, {int(pv)}, {(q(json.dumps(caps, ensure_ascii=False)) + '::jsonb') if caps else 'null'})")
q = lambda s: "'" + str(s).replace("'", "''") + "'"
print("insert into public.bc_config (cle, valeur) values ('capacites_defaut', " + q(json.dumps(defaut, ensure_ascii=False)) + "::jsonb)"
      " on conflict (cle) do update set valeur = excluded.valeur;")
print("insert into public.bc_cartes (id, nom, rarete, attaque, defense, pv, capacites) values\n  " + ",\n  ".join(lignes))
print("on conflict (id) do update set nom = excluded.nom, rarete = excluded.rarete, attaque = excluded.attaque, defense = excluded.defense, pv = excluded.pv, capacites = excluded.capacites;")
print("delete from public.bc_cartes where id not in (" + ", ".join("'" + i.replace("'", "''") + "'" for i in sorted(ids)) + ");")
