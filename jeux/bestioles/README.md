# Bestioles (en maintenance)

Arène de mutants, 1 à 8 joueurs. Chaque joueur fait grandir une bestiole en lui greffant des pièces, puis les
bestioles s'affrontent en duels automatiques. La dernière debout gagne.

Accès : seuls les comptes de `bs_acces_maintenance` (Frosty, broskiiii, Batzizi) créent des parties ; toute personne qui a le code
d'une partie créée par eux peut la rejoindre.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Page (accueil, salon, greffe, combat, fin, guide, réglages du son) |
| `bestioles.js` | Application (module) : appels au serveur, synchronisation, écrans, lecture des combats |
| `regles.js` | Noms, descriptions et calculs d'affichage (mêmes résultats que le serveur, vérifiés par les tests) |
| `dessin.js` | Assembleur des bestioles (même API qu'avant : `bestiole`, `humeur`, `piece`, `decor`…) ; ré-exporte les assets de `art/` |
| `art/materiaux.js` | 8 couleurs guides, dégradés (matières des pièces), outils de dessin |
| `art/corps.js` | Corps commun, points d'ancrage, ordre des couches, visage et 8 expressions (neutre, déterminé, joie, surprise, douleur, peur, victoire, K.O.) |
| `art/pieces-tete.js` … `art/pieces-queue.js` | Les 15 pièces × 3 niveaux, rangées par emplacement ; les pièces ne prennent jamais la couleur du joueur |
| `art/icones.js` | Icônes (statistiques, statuts, postures, emplacements, 6 combos, états) |
| `art/arenes.js`, `art/effets.js` | 4 arènes, effets de combat (impact, critique, esquive, soin, poison, étourdi, renvoi, bouclier, greffe, K.O.) |
| `tokens.css` | Jetons visuels `--bst-*` (couleurs, rayons, espacements, ombres, mouvements) du dossier de design |
| `galerie.html` | Page de contrôle (non indexée) : toutes les pièces, couleurs, expressions, combos, arènes, effets, icônes |
| `son.js` | Effets sonores et musique d'ambiance générés en Web Audio, réglages musique / effets / muet |
| `bestioles.css` | Style (console sombre propre au jeu, n'utilise que les jetons de `tokens.css` ; les deux fichiers sont exclus de la conversion automatique de `js/perso.js`) |
| `EQUILIBRAGE.md` | Résultats des simulations et historique des réglages |
| `apercu.js`, `art/mannequin.js` | Aperçu animé d'une carte sur le mannequin d'entraînement (écran de greffe) |
| `../../supabase/20261217170000_bestioles_refonte.sql` | Déroulé des parties côté serveur (salon, greffe, combats, fin) |
| `../../supabase/20261218150000_bestioles_v4_guerrier.sql` | v4 : configuration, pièces, offres, choix des robots, calcul des duels |
| `../../tests/bestioles.sql`, `../../tests/bestioles.test.mjs` | Tests |

## Règles (résumé) : v4, le monstre guerrier

- 3 emplacements : **arme** (ce qui fait mal), **armure** (comment on encaisse), **pouvoir** (effet spécial).
  Armes : pince, griffes, dard, massue, crocs. Armures : carapace, piques, écailles, casque à cornes.
  Pouvoirs : ailes, troisième œil, pattes de lièvre, sabots. 3 niveaux par pièce.
- Greffe : à chaque manche, 3 cartes (une par emplacement) et **une seule à prendre**, appliquée à la fin du chrono
  (35 s, ou dès que tout le monde est prêt). Emplacement vide : nouvelle pièce au niveau 1. Emplacement occupé : la
  même pièce fusionne et monte d'un niveau (3 max). Une carte = un nom, une phrase de 12 mots au plus, 1 à 3 repères
  chiffrés ; la carte survolée ou choisie est montrée en action sur un mannequin d'entraînement (`apercu.js`).
- Posture secrète : Agressif bat Rusé, Rusé bat Prudent, Prudent bat Agressif (+1 dégât une attaque sur deux).
- 6 combos (une arme avec une armure ou un pouvoir) : Guêpe, Crabe blindé, Taureau, Prédateur, Hérisson, Dragon.
  Version du combo = plus petit niveau des deux pièces. Valeurs exactes : `bs_prive.config()`.
- 15 PV de partie. Défaite : `2 + (manche − 1) / 2`, plus un supplément tant qu'il reste beaucoup de bestioles
  (jamais à la manche 1). Nombre impair : une bestiole sauvage construite avec les mêmes règles.
- Temps écoulé : carte et posture tirées au hasard par le serveur, le joueur est prévenu.

## Fonctionnement

- Le serveur décide de tout (`public.bestioles(action, code, options)`) : propositions, choix (gardés secrets dans
  `bs_prive.choix`), combats, PV, éliminations. Chaque action est vérifiée et ne peut s'appliquer qu'une fois
  (double clic, double envoi, deux joueurs qui font avancer le chrono en même temps).
- Les combats sont calculés en entier par le serveur ; chaque écran rejoue le journal à partir de l'heure de début,
  recalée sur l'horloge du serveur. Une actualisation de page reprend le combat là où il en est.
- Mises à jour en direct (canal `partie:<id>`) + interrogation toutes les 4 s en secours ; présence en ligne dans le
  salon (canal `bs-presence:<id>`).
- Robots : choisissent côté serveur dès le début de la greffe (stratégie mixte, posture au hasard).

## Tests

```bash
node --test tests/bestioles.test.mjs          # règles côté interface = règles du serveur, dessins
psql -f tests/bestioles.sql                   # règles SQL, invariants de 400 duels, partie complète (annulé à la fin)
psql -At -f tests/bestioles-cas.sql > tests/bestioles-cas.json   # régénère les cas de référence après un changement de config
```
