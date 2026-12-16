# Dictionnaire du sens de Chaud Bouillant

Ces scripts ont fabriqué le dictionnaire chargé une seule fois dans Supabase (`cb_prive.lexique`, 73 796 mots, et `cb_prive.mots_secrets`, 501 mots). Il n'y a rien à relancer pour jouer.

1. `construire.py` : lit les vecteurs du modèle français de spaCy `fr_core_news_lg` 3.8.0 (500 000 × 300), garde les mots français en minuscules (dictionnaire `an-array-of-french-words`, plus quelques mots courants hors dictionnaire : burger, sushi, wifi…), recentre, retire les 3 premières composantes principales (« all-but-the-top ») puis normalise. Résultat : deux mots sans rapport sont vers 0 °C, les plus proches vers 55 à 70 °C.
2. `evaluer.py` : vérifie les mots secrets candidats (`candidats.txt`). Un mot n'est retenu que si son 10e voisin dépasse 40 °C, pour que la partie reste jouable.
3. `paquet.py` : quantifie chaque vecteur en 300 entiers sur 8 bits avec une échelle par mot (erreur inférieure à 0,3 °C) et écrit `semantique.bin`, `semantique.json` et `secrets.json`.

Le chargement passait par une fonction Edge temporaire (`charger-semantique`), désactivée depuis.

Température d'un mot = `round((1 - distance cosinus) × 100, 2)`. Le classement « ‰ » vient des 1 000 voisins les plus proches du mot secret, calculés au début de chaque manche.
