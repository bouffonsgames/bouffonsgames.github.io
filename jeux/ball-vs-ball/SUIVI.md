# Ball vs Ball : suivi du chapitre 1 (les cartes)

Liste « fait / reste à faire », pour reprendre sans rien oublier si le travail est coupé.

## Fait
- **Supabase** (`supabase/80_ball_vs_ball_chapitre1.sql`, appliquée sous le nom `ball_vs_ball_chapitre1`) :
  - les 25 pouvoirs et 25 passifs, avec leur rang ;
  - un draft de 1 pouvoir puis 2 passifs ;
  - à chaque tour, un rang commun à tous (40 % Argent, 40 % Or, 20 % Prismatique), complété avec des cartes Or s'il en manque ;
  - un passif déjà pris n'est plus proposé, et Géante et Mini ne sont jamais proposées ensemble ;
  - en mode test, on choisit le niveau de chaque carte.
- **Simulation** sortie dans `simulation.js` (sans DOM, aussi lancée par Node).
  - Système de dégâts unifié (chapitre 4) : invincibilité → Rage, Critique → Insaisissable → Bouclier bulle → Carapace, Ballon → anneaux de l'Ange → PV ; puis Vampire, Riposte, stats par source.
  - Recharge accumulée pour tous les pouvoirs, avec Recharge rapide, Crescendo, le gel et le ralenti du Chronomancien. La jauge est affichée autour de chaque bille.
  - Toutes les cartes et tous les niveaux sont codés : les cartes existantes modifiées, les 15 nouveaux pouvoirs et les 17 nouveaux passifs.
  - Bug de la Glace corrigé : la bille gelée gardait sa vitesse dans le calcul du choc, et le délai de 0,3 s entre deux chocs pouvait l'annuler.
- **Affichage** (`ball-vs-ball.js`) : les visuels de chaque nouvelle carte et de chaque niveau, l'aperçu du draft aux bons niveaux, et la démo de la bibliothèque avec un choix de niveau.
- **Sons** des nouvelles cartes (`effets.js`) : vwoosh, bourdonnement, tic-tac, pfffrrt, vague, katana…
- **Outil d'équilibrage** `outils/bvb_simulation.mjs` : commandes `verif`, `pouvoirs`, `passifs`, `niveaux`, `duel` et `melee`.

## Reste à faire
- [ ] Équilibrage : objectif 42 à 58 % des duels entre cartes d'un même rang ; une carte au niveau 2 gagne environ 60 % contre la même au niveau 1, et environ 70 à 75 % au niveau 3.
- [ ] Captures finales de chaque carte et de chaque niveau.

## Décisions prises en attendant (à valider)
1. **Pyromane** garde l'identifiant interne `feu`, pour ne pas casser les anciennes parties. Le nom affiché est « Pyromane » partout.
2. **Rangs des 3 tours** : ils sont tirés au lancement de la manche et rangés dans `bvb_parties.rangs`. Un joueur curieux pourrait les lire à l'avance dans le réseau.
3. **Mode test** : le draft dure 3 min, pour avoir le temps de choisir les niveaux. Géante et Mini restent incompatibles, même en mode test.
4. **PV** : ce sont des nombres à virgule dans la simulation (à cause des pourcentages), arrondis au-dessus à l'affichage.
5. **Critique et Insaisissable** ne jouent pas sur les dégâts dans la durée (poison, brûlure, parasites, saignement, nuage). Carapace, Rage, Vampire et Riposte jouent sur tous les dégâts. Le Bouclier bulle absorbe n'importe quel coup.
6. **Rage** : le bonus monte en ligne droite et atteint son maximum quand il reste 40 % des PV.
7. **Recharge rapide** : la recharge dure 25 / 35 / 45 % de moins.
8. **Stabilisateur** :
   - immunisé aux ralentissements et aux reculs ;
   - l'aspiration du Trou noir et la paralysie lui font moitié moins d'effet (rien du tout au niveau 3) ;
   - la vague de Poséidon le pousse deux fois moins fort.
9. **Écho** :
   - sur un pouvoir « au prochain mur » (Pics, Pyromane, Spiderman) : il pose une fois de plus ;
   - sur Glace : le gel dure 0,5 s de plus ;
   - sur Champ de force, Miroir, Chronomancien ou Balle puante : l'actif dure 0,5 s de plus ;
   - sur Ballon : la vidange dure plus longtemps.
10. **Démesure** sur un pouvoir sans taille : +30 / 45 / 60 % de dégâts selon le niveau.
11. **Bouclier bulle** : la bulle est déjà là au début du combat.
12. **Dernier souffle** au niveau 3 garde les 20 PV et les 3 s du niveau 2.
13. **Miroir** :
    - la bille qui touche le miroir prend le choc normal, et le porteur ne prend rien ;
    - les tridents de Poséidon ne sont pas renvoyés et ne peuvent pas être coupés ;
    - les rayons du Super Ange, comme celui de l'Œil, ne sont pas renvoyés.
14. **Roi** :
    - seul le garde bouclier bloque les coups (projectiles, rayons, billes) ;
    - les gardes ne sont pas des cibles pour les pouvoirs ennemis et ne prennent pas les explosions ;
    - au niveau 3, j'ai pris la composition proposée : 1 bouclier, 2 cavaliers et 2 archers.
15. **Chronomancien** :
    - au niveau 3, il garde aussi le rembobinage du niveau 2 ;
    - les clones ne sont pas visés par les pouvoirs ennemis ;
    - il y a 3 clones au maximum dès maintenant.
16. **Super Ange (niveau 2)** : pas de jauge, puisque ses rayons sont permanents.
17. **Samouraï** : il se soigne de 60 % des dégâts de saignement qu'il inflige.
18. **Ange au niveau 1** : une seule paire d'ailes vue de face, comme sur l'esquisse ; les ailes ne tournent plus dans le sens du mouvement.
19. **Canon aux niveaux 2 et 3** : les canons fixes sont alignés sur les axes, et sur les diagonales en plus au niveau 3.
20. **Glace au niveau 2** : l'aura gèle au bout de 1,2 s passées dedans, et ce gel utilise la recharge du pouvoir.
21. **Visuels du chapitre 6** : je n'ai pas refait les visuels existants (Parasite, Pyromane, Bombe, Vampire, Turbo), seulement ceux des nouvelles cartes.
