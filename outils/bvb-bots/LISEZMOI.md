# Refaire les bots du classé (après un gros rééquilibrage)
1. `node match.js 1 20000 h1.jsonl` : combats au hasard. Puis `python3 apprendre.py poids.json h1.jsonl` : la note de chaque carte (il faut scikit-learn).
2. `node produire.js 1 1200 k1.jsonl` : combats entre bots, puis `python3 apprendre.py poids.json h1.jsonl k1.jsonl`. Viser plus de 150 000 combats en tout.
3. `node calibrer.js 1 1200 b1.json`, puis `python3 bt.py b1.json` : force de chaque justesse. Dans `ancres.json` : Elo = 2000 + 3 × (force − force du meilleur).
4. `cp poids.json poids2.json && python3 sql.py` écrit `98.sql` (notes) et `99.sql` (réglage). En faire une nouvelle migration, et comparer les notes en base avec `poids_sql.json`.
