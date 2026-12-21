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

- **Équilibrage** fait avec l'outil (détail plus bas), et **captures** de chaque carte à chaque niveau vérifiées (75 vues de pouvoirs, 75 de passifs, draft et bibliothèque).

## Reste à faire
- [ ] **Passifs Argent et Or** : plusieurs sont hors de la cible 42–58 % (voir les questions 1 et 2). J'attends ta réponse sur les passifs de vitesse avant de baisser les plus forts, sinon il faudrait tout refaire après.
- [ ] Astrologue : en attente, pas codé.
- [ ] Chapitres 2 à 11 : pas commencés.

## Résultats d'équilibrage
Simulations faites avec `outils/bvb_simulation.mjs`, la même simulation que le jeu.

**Pouvoirs au niveau 1** (duels entre pouvoirs d'un même rang, 100 combats par paire, environ 40 s par combat) :
- Argent : de 45,6 % (Pyromane) à 54,4 % (Balle puante). Ballon remonté de 38,8 % à 48 %.
- Or : de 44,7 % (Téléporteur) à 56,7 % (Glace).
- Prismatique : de 46,4 % (Poséidon) à 57,1 % (Roi).

**Niveaux des pouvoirs** (niveau 2 ou 3 contre la même carte au niveau 1, 300 combats) :
- niveau 2 : la plupart entre 55 et 68 %. Plus bas : Toile 49 %, Parasite 51 %, Bombe 54 %. Plus haut : Œil infernal 69 %.
- niveau 3 : la plupart entre 68 et 76 %. Plus haut : Œil infernal 81 %, Taureau 79 %, et les Prismatiques Ange, Roi et Poséidon vers 79 %.
- Glace et Chronomancien ne se mesurent pas en duel miroir : deux Glaces se gèlent en même temps, et deux Chronomanciens sont invincibles en même temps. Je les ai donc mesurés contre les autres cartes de leur rang :
  - Chronomancien : 54 % au niveau 1, 63 % au niveau 2, 73 % au niveau 3. Avant ce réglage, il gagnait 93 à 100 % aux niveaux 2 et 3 : le soin du rembobinage (6 PV) et les clones qui tapaient à pleins dégâts étaient bien trop forts.
  - Glace : 52 % au niveau 1, 56 % au niveau 2, 71 % au niveau 3. Le niveau 2 ne peut pas être réglé plus finement : juste au-dessus, il saute à 69 %, car les dégâts sur une bille gelée franchissent un palier.

**Passifs au niveau 1** (duels entre passifs d'un même rang, même pouvoir des deux côtés) :
- Prismatique : de 43,5 % (Démesure) à 53,1 % (Écho et Bouclier bulle). Dans la cible.
- Argent : trop forts : Régénération 74 %, Épines 73 %, Gros cœur 67 %, Premier sang 64 %. Trop faibles : Mini 23 %, Stabilisateur, Lourde, Turbo et Glu vers 38 %.
- Or : trop forts : Vampire 66 %, Rage 63 %. Trop faibles : Rebond 25 %, Géante 22 %.

**Niveaux des passifs** : réglés par dichotomie, la plupart entre 58 et 65 % au niveau 2 et entre 70 et 78 % au niveau 3. Ne se mesurent pas en duel miroir : Stabilisateur, Sang-froid et Explosion finale (leur effet dépend du pouvoir adverse ou ne joue qu'à 3 ou 4 joueurs).

**Mêlée à 4** (1500 parties, pouvoirs au hasard, 6 % d'égalités) : Miroir gagne 59 % des parties et Ange 49 %, alors qu'une chance égale vaut 25 % ; Glace (7 %), Taureau (8 %), Trou noir et Tête chercheuse (9 %) sont très faibles. Les cibles d'équilibrage portaient sur les duels, donc je n'ai pas réglé la mêlée.

## Questions pour toi
1. **Passifs de vitesse** : Turbo, Mini, Glu, Lourde, Géante, Rebond et Stabilisateur ne servent presque à rien en duel. Aller plus vite ou être plus gros ne fait pas plus de dégâts. Deux pistes :
   - (a) faire dépendre les dégâts d'un choc de la vitesse d'impact ;
   - (b) donner à chacun un petit bonus de dégâts ou de PV (par exemple Turbo +1 aux chocs, Géante +15 PV, Mini qui fait rater les projectiles).
   Ta réponse change aussi de combien il faut baisser les passifs trop forts (Régénération, Épines, Gros cœur, Vampire, Rage).
2. **Géante et Mini** : faut-il garder le −5 PV de Mini et le −8 % de vitesse de Géante ?
3. **Niveaux 3 des Prismatiques** : pour rester vers 80 %, j'ai dû baisser fortement les dégâts de base de l'Ange, du Roi et de Poséidon au niveau 3 (à environ 20 % du niveau 1), car leurs nouveaux effets (anneaux d'invincibilité, 5 gardes, ouragan) sont très forts. Préfères-tu garder les dégâts et affaiblir ces effets ?
4. **Roi au niveau 3** : j'ai pris la composition proposée (1 bouclier, 2 cavaliers, 2 archers). Tu confirmes ?
5. **Mêlée à 4** : faut-il aussi équilibrer les parties à 3 ou 4 joueurs (Miroir trop fort, Glace trop faible) ?

## Décisions prises en attendant (à valider)
1. **Pyromane** garde l'identifiant interne `feu`, pour ne pas casser les anciennes parties. Le nom affiché est « Pyromane » partout.
2. **Rangs des 3 tours** : ils sont tirés au lancement de la manche et rangés dans `bvb_parties.rangs`. Un joueur curieux pourrait les lire à l'avance dans le réseau.
3. **Mode test** : le draft dure 3 min, pour avoir le temps de choisir les niveaux. Géante et Mini restent incompatibles, même en mode test.
4. **PV** : ce sont des nombres à virgule dans la simulation (à cause des pourcentages), arrondis au-dessus à l'affichage.
5. **Critique et Insaisissable** ne jouent pas sur les dégâts dans la durée (poison, brûlure, parasites, saignement, nuage). Carapace, Rage, Vampire et Riposte jouent sur tous les dégâts. Le Bouclier bulle absorbe n'importe quel coup.
6. **Rage** : le bonus monte en ligne droite et atteint son maximum quand il reste 40 % des PV.
7. **Recharge rapide** : la recharge dure 25 / 32 / 40 % de moins.
8. **Stabilisateur** :
   - immunisé aux ralentissements et aux reculs ;
   - l'aspiration du Trou noir et la paralysie lui font moitié moins d'effet (rien du tout au niveau 3) ;
   - la vague de Poséidon le pousse deux fois moins fort.
9. **Écho** :
   - sur un pouvoir « au prochain mur » (Pics, Pyromane, Spiderman) : il pose une fois de plus ;
   - sur Glace : le gel dure 0,5 s de plus ;
   - sur Champ de force, Miroir, Chronomancien ou Balle puante : l'actif dure 0,5 s de plus ;
   - sur Ballon : la vidange dure plus longtemps.
10. **Démesure** sur un pouvoir sans taille : +48 / 72 / 96 % de dégâts selon le niveau.
11. **Bouclier bulle** : la bulle est déjà là au début du combat.
12. **Dernier souffle** : 4 PV et 3,5 s au niveau 2 ; au niveau 3, 2 fois par manche, avec 1 PV et 1,4 s à chaque fois.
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
22. **Spiderman** : 5 fils au maximum (6 aux niveaux 2 et 3), et un fil ne blesse pas tout près du centre de l'araignée. Sans ça, comme tous les fils partent de sa bille, l'adversaire collé à elle les traversait tous à la fois.
23. **Miroir** : une bille qui touche le miroir prend 4 dégâts de plus ; un projectile ou un laser renvoyé fait 30 % de dégâts en plus.
24. **Chronomancien** :
    - pendant son ralenti, il fonce sur l'adversaire le plus proche, et ses chocs font +3 dégâts ; sans ça, le pouvoir ne servait presque à rien ;
    - le rembobinage soigne 3 PV ;
    - les chocs des clones font environ 1 dégât au lieu de 5.
25. **Œil infernal** : le premier coup part dès que le laser s'accroche, et il se recharge 1 s après s'être coupé.
26. **Balle puante** : le poison monte tant qu'on reste dans le nuage, puis retombe quand on en sort.
27. **Trou noir** : la force d'aspiration ne change pas avec l'équilibrage, seuls les dégâts changent.
28. **Passifs** : les chiffres ont été arrondis et réglés à la main, puis par dichotomie pour les niveaux. Au niveau 3, Épines et Lourde gardent le chiffre du niveau 2, et leur bonus (saignement, dégâts au mur) reste petit.
29. **Équilibrage par carte** : chaque pouvoir a une force (`force` et `forceNiv` dans `simulation.js`) qui multiplie tous ses dégâts et ses soins. Les textes des cartes donnent les vrais chiffres après réglage, arrondis.
