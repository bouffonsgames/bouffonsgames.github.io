# Bestioles : équilibrage (V1 de la refonte)

Toutes les valeurs du jeu sont dans une seule fonction SQL, `bs_prive.config()` (fichier
`supabase/20261217170000_bestioles_refonte.sql`). L'interface les lit avec `public.bestioles_regles()`, et les
simulations utilisent exactement les mêmes fonctions que les vraies parties (`bs_prive.offres`, `bs_prive.choisir`,
`bs_prive.appliquer`, `bs_prive.duels_manche`, `bs_prive.duel`, `bs_prive.sauvage`, `bs_prive.perte`,
`bs_prive.resultats`, rassemblées dans `bs_prive.simuler_partie`).

## Comment les simulations ont été faites

- Moteur : PostgreSQL 16 local avec le même fichier de migration que la base en ligne (aucune simulation n'a tourné
  sur la base en ligne).
- Parties complètes : `bs_prive.simuler_partie(stratégies)`, une stratégie par joueur tirée au hasard parmi
  aleatoire, offensif, defensif, combos, fusion, mixte (le solo utilise mixte). Postures au hasard.
- Duels isolés (statistiques des pièces) : deux créatures aléatoires avec **le même nombre total de niveaux**
  (2 à 15), postures au hasard. Une pièce est comptée quand un seul des deux côtés l'a. Comme une pièce occupe un
  emplacement et des niveaux qui auraient pu servir ailleurs, 50 % veut dire « ni meilleure ni pire que la moyenne ».
- Marge d'erreur : environ ±1,5 point sur les pourcentages de pièces (environ 5 000 duels par pièce), ±2 points sur
  les combos.

## Résultats finaux (configuration actuelle)

42 000 parties complètes et 15 000 duels isolés, tous exécutés.

### Durée des parties

| Joueurs | Parties | Manches (moyenne) | Médiane | Min / max | Entre 6 et 8 manches |
|---|---|---|---|---|---|
| 1 (solo) | 2 000 | 10,1 | 9 | 6 / 30 | 39 % |
| 2 | 20 000 | 7,0 | 7 | 6 / 9 | 95 % |
| 4 | 10 000 | 7,8 | 8 | 6 / 11 | 76 % |
| 6 | 5 000 | 8,3 | 8 | 6 / 11 | 60 % |
| 8 | 5 000 | 8,6 | 9 | 6 / 12 | 46 % |

Aucune bestiole n'est éliminée avant la manche 4 (vérifié par les simulations et par un test). Part des joueurs
éliminés à la manche 4 : 12 % à 4 joueurs, 25 % à 6, 35 % à 8.

### Duels

- 515 000 duels : 17,7 tours en moyenne, 7 % finissent au 40e tour sans K.O. (départage aux PV restants).
- Bestioles sauvages : gagnent 45 % de leurs duels en partie à plusieurs, 41 % en solo.
- Posture gagnante : le côté qui a la bonne posture gagne 73 % du temps (voir « Limites »).

### Pièces (duels isolés, % de victoire)

| Pièce | Global | Niv. 1 | Niv. 2 | Niv. 3 |
|---|---|---|---|---|
| Carapace | 62,7 | 52,8 | 65,2 | 73,6 |
| Queue massue | 57,5 | 50,0 | 61,4 | 63,4 |
| Queue de lézard | 55,4 | 45,5 | 58,8 | 65,9 |
| Crocs | 55,3 | 53,6 | 50,5 | 64,0 |
| Piques | 54,5 | 45,2 | 56,6 | 65,9 |
| Griffes | 51,2 | 44,4 | 55,6 | 56,0 |
| Pattes de lièvre | 49,8 | 52,5 | 49,7 | 46,0 |
| Dard | 49,8 | 44,2 | 55,8 | 50,1 |
| Cornes | 48,8 | 48,4 | 49,6 | 48,1 |
| Tentacules | 48,6 | 50,4 | 48,2 | 46,4 |
| Sabots | 47,6 | 53,1 | 46,2 | 41,0 |
| Ailes | 45,1 | 42,2 | 46,6 | 47,8 |
| Troisième œil | 44,2 | 48,1 | 43,0 | 40,1 |
| Pinces | 43,2 | 48,0 | 42,1 | 37,7 |
| Ventouses | 42,2 | 46,7 | 39,6 | 38,4 |

Écart final : de 42 à 63 % (avant réglage : de 24 à 71 %).

### Combos (% de victoire quand un seul côté l'a)

Tortue 67,6 · Crabe blindé 65,4 · Prédateur 55,3 · Taureau 55,3 · Guêpe 49,7 · Pieuvre 46,1
(avant réglage : Tortue 75,5, Crabe 71,2, Guêpe 39,9).

### Stratégies (victoire de partie, 2 à 8 joueurs ; attendu au hasard : 26,7 %)

combos 35,2 · mixte 31,1 · défensif 28,4 · aléatoire 24,9 · fusion 22,2 · offensif 18,2.
Construire des combos est la stratégie qui paie le plus, ce qui est voulu. Le robot utilise « mixte ».

## Historique des changements (par rapport aux valeurs V1 du cahier des charges)

Chaque changement a été testé sur au moins 6 000 duels isolés avant d'être gardé.

1. **Point de départ** (valeurs exactes du cahier des charges) : Ailes 24 %, Troisième œil 35 %, Queue massue 43 %
   contre Piques 71 %, Carapace 70 %, Dard 62 %, Lézard 61 % ; Tortue 76 %. Cause : l'attaque de base vaut 4, donc
   une réduction fixe de 2 à 4 (carapace), un renvoi de 2 à 4 (piques) ou un soin de 2 à 4 par tour (lézard)
   annule presque une frappe entière, alors que les pourcentages (critique, esquive) rapportent très peu.
   Parties trop longues : 9,6 manches à 4 joueurs, 11,6 à 8 ; le solo durait souvent 30 manches (la bestiole
   sauvage plafonnée à des pièces de niveau 1 ou 2 ne pouvait plus gagner).
2. **Carapace** 2 / 3 / 4 → 1 / 2 / 2, et +6 PV au niveau 3 (pour que le niveau 3 apporte quelque chose).
3. **Piques** renvoi 2 / 3 / 4 → 1 / 2 / 2, et +6 PV au niveau 3.
4. **Queue de lézard** régénération 2 / 3 / 4 → 1 / 2 / 3.
5. **Dard** 2×2 / 3×2 / 3×3 tours → 1×2 / 2×2 / 2×3 (le poison se renouvelle à chaque coup : c'était un bonus
   permanent qui traverse la défense).
6. **Ailes** esquive 8 / 12 / 16 → 18 / 26 / 34.
7. **Troisième œil** : toutes les 2 attaques (au lieu de 3), bonus 25 / 40 / 55, et un critique préparé fait
   ×2 / ×2,25 / ×2,5 (au lieu de ×1,5). Avec le plafond de critique à 35 %, les niveaux 2 et 3 du cahier des charges
   donnaient exactement la même chance : il fallait une autre différence entre les niveaux.
8. **Queue massue** +4 / +6 / +8 → +4 / +7 / +9.
9. **Pinces** −1 vit 1 tour / −1 2 tours / −2 2 tours → −2 / −2 / −3 (durées inchangées).
10. **Ventouses** −8 / −12 / −16 esquive → −12 / −18 / −24, durées 1 / 2 / 2 tours.
11. **Tortue** régénération +0 / +1 / +2 → +0 / +1 / +1. **Crabe blindé** réduction +1 / +2 / +2 → +1 / +1 / +2
    (la vitesse en plus pour les pinces passe dès la version 2).
12. **Pénalité de défaite** : la formule du cahier des charges `2 + (manche − 1) / 2` est gardée telle quelle à
    2 joueurs. On y ajoute un supplément quand beaucoup de bestioles sont encore en vie :
    `min(2 × (manche − 1), vivants − 2)`. Rien à la manche 1, donc personne ne peut être éliminé avant la manche 4,
    et les parties nombreuses ne traînent plus (8,6 manches à 8 joueurs au lieu de 11,6).
13. **Bestioles sauvages** : au lieu de pièces tirées au hasard, elles grandissent avec exactement les mêmes règles
    de greffe que les joueurs (2 améliorations par manche, stratégie mixte), puis sont bridées au niveau 1 avant la
    manche 3 et au niveau 2 avant la manche 6. Aucun bonus caché. Elles gagnent maintenant 41 à 45 % de leurs duels.

Rien n'a été changé sur : PV de base 40, attaque 4, vitesse 5, critique 5 % ×1,5, posture +25 %, plafonds
(esquive 55, critique 35, étourdissement 25, sabots 4, régénération 6, dégâts min. 1), 40 tours, 15 PV de partie,
cornes, crocs, griffes, tentacules, pattes de lièvre, sabots, Guêpe, Prédateur, Taureau, Pieuvre.

## Limites connues (honnêtement)

- **Posture** : le côté avantagé gagne 73 % des duels. Avec une attaque de 4, +25 % arrondi donne +1 dégât par coup
  (= +25 % réel) ; un bonus de 15 % donnait le même résultat à cause de l'arrondi. La posture est donc le facteur le
  plus fort d'un duel. Pistes si ça gêne : 15 % avec arrondi inférieur, ou bonus seulement sur les dégâts bonus.
- **Carapace et combos défensifs** restent les plus forts (63 % ; Tortue 68 %, Crabe 65 %). Les baisser encore
  rendrait la carapace de niveau 1 inutile. À surveiller avec de vraies parties.
- **Pinces, ventouses, sabots** perdent de la valeur au niveau 3 dans les duels isolés : leur effet (vitesse,
  esquive, défense de l'adversaire) n'aide que contre certaines bestioles.
- **Solo** : 10 manches en moyenne (médiane 9), 33 % des parties solo dépassent 10 manches. Pour viser 6 à 8, il
  faudrait des sauvages plus forts en fin de partie, ce qui demande d'aller plus loin que « niveau 2 dès la manche
  4 » du cahier des charges.
- Les 50 000 parties évoquées dans le cahier des charges n'ont pas toutes été faites dans une seule
  configuration : la configuration finale a été jouée sur 42 000 parties ; les variantes intermédiaires sur
  environ 1 500 parties et 6 000 à 8 000 duels chacune.

## Refaire les simulations

Dans une base de test qui a la migration (jamais sur la base en ligne, c'est long) :

```sql
-- une partie à 4 joueurs, une stratégie par joueur
select bs_prive.simuler_partie(array['mixte', 'combos', 'offensif', 'aleatoire']);
-- durée moyenne sur 200 parties à 4 joueurs
select avg((bs_prive.simuler_partie(array['mixte','mixte','mixte','mixte'])->>'manches')::int) from generate_series(1, 200);
```
