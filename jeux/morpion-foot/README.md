# Morpion Foot

Deux joueurs alignent trois footballeurs qui croisent un club en colonne et un critère en ligne. Classique utilise les nationalités ; Mix Foot ajoute clubs, entraîneurs, championnats et vainqueurs de la C1.

Le répertoire contient **28 158 joueurs distincts**, 449 grilles classiques et 720 grilles Mix. Les 257 identifiants historiques sont conservés pour les sauvegardes et salons existants. Chaque grille admet neuf réponses distinctes.

## Chronomètre

Chaque tour dure 30 secondes dès le changement de joueur, en ligne et sur le même écran. Rechercher un nom, changer de case ou recharger la page ne redonne pas de temps. Après expiration, la main passe et la case reste libre. Deux tours passés d’affilée, par choix ou par expiration, font match nul.

En ligne, `mf_parties.fin_phase` est l’échéance commune. La fonction `morpion_foot` la vérifie après verrouillage du match. Les deux clients peuvent signaler une expiration sans passer deux fois le même tour. En local, la sauvegarde contient la date de fin du tour.

## Origine et couverture

L'extension utilise [dcaribou/transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets), données CC0, instantané du 6 juillet 2026 : 50 149 profils et 1 894 350 apparitions examinés. L'admission exige une apparition en équipe première d'un club couvert par le jeu de données. Les inscriptions sans match, équipes de jeunes et réserves seules ne suffisent pas. Les ligues couvertes sont principalement européennes, depuis 2012 ; ce catalogue n'est pas une liste exhaustive de tous les professionnels du monde.

Les appartenances aux seize clubs et les championnats reposent sur les apparitions réelles. Les entraîneurs correspondent au manager du club lors du match. Le critère C1 est attribué aux participants du club vainqueur dans cette édition. Le catalogue initial conserve ses faits historiques.

2 099 fiches de carrière Wikipedia ont été collectées pour compléter les passages anciens et les légendes. Seules les équipes premières avec des apparitions positives sont ajoutées, avec contrôle d'identité et d'année de naissance. Les homonymes restent distincts ; les variantes du nom d'un même joueur sont fusionnées. Les liens source figurent dans les champs `wiki` des fiches enrichies. Les compléments de carrière sont datés du 11 décembre 2026.

Le pays représente la nationalité sportive, lorsqu'une sélection senior est connue dans la source ; à défaut, la nationalité du profil. Les cas multinationaux et les périodes antérieures à la couverture peuvent encore nécessiter une correction sourcée.

## Chargement et serveur

`catalogue.json` référence quinze fichiers `repertoire/joueurs-NN.json`. `repertoire.js` vérifie le chargement complet avant de permettre de jouer. L'index de recherche est préparé une fois ; deux lettres suffisent, avec jusqu'à seize suggestions classées par correspondance puis notoriété.

Le mode local utilise `moteur.js` et une sauvegarde de session. Le mode en ligne utilise Supabase `morpion_foot`, avec contrôle d'appartenance, verrou de ligne, version et score serveur. La migration de structure initiale reste `supabase/49_morpion_foot_refonte.sql`.

Pour synchroniser les mêmes données côté serveur, exécuter les sorties SQL suivantes par lots, en augmentant l'offset de 2 000 jusqu'au total du catalogue :

```sh
node jeux/morpion-foot/outils/exporter-sql.cjs 0 2000
node jeux/morpion-foot/outils/exporter-sql.cjs 2000 2000
```

L'export met à jour les fiches par identifiant et ne supprime aucune sauvegarde ni partie.

## Médias et validation

Les 299 médias locaux de la refonte conservent leurs crédits dans `credits.json` et `credits.html`. Les fiches ajoutées utilisent des portraits distants Wikimedia ou Transfermarkt, avec silhouette si l'image échoue. Les drapeaux supplémentaires viennent de FlagCDN. La licence CC0 du jeu de données ne constitue pas une licence des photographies ou des marques.

Tests avec Node.js 22 ou plus récent :

```sh
node jeux/morpion-foot/tests/moteur.test.mjs
```

Ils couvrent les règles, les tirages, les médias, les identités, les homonymes, le chargement complet et les cas Koke / Marcos Llorente pour Atlético × Espagne.
