# Ball vs Ball : suivi de la grosse mise à jour

Liste « fait / reste à faire », pour reprendre sans rien oublier si le travail est coupé.


# Nouveau dessin des cartes (29 décembre, demandé)

- Base choisie par l'utilisateur : rectangle arrondi, liseré fin, lumière au centre, étoile sur le bord du haut. **La couleur dit le rang** (bleu acier, or, violet), **les étoiles disent le niveau** (1 à 3), **l'image dit le type**.
- `carteHTML` (ball-vs-ball.js) sert au draft, aux améliorations et à la bibliothèque. Tout est réglé sur la largeur de la carte (`cqw`).
- Pouvoirs : la vraie bille du joueur, dessinée par `majMinis` avec le moteur de la vitrine (`animerVitrine`). `ZOOM` : cadrage de chaque pouvoir ; `POSE` : moment de la photo. L'image est fixe, une seule est dessinée à la fois.
- Passifs : l'emoji dans un rond, **en attendant** les 60 symboles à dessiner.
- Téléphone : 3 petites cartes (image et nom), et celle qu'on touche s'affiche en grand dessous (`.bvb-detail`). En mode test, l'aperçu flotte toujours en bas à droite.
- Prévu ensuite, une étape à la fois : 1. rayons doux derrière la bille aux niveaux 2 et 3 ; 2. un grand effet qui déborde du cadre au niveau 3 ; 3. reflet, étoiles qui brillent, particules.

# Map en image (29 décembre, demandé)

- `export-map.html` (non reliée au site) : exporte `map_debug_exact`, `map_floor_only`, `map_walls_mask` (blanc = jouable) et `map_a_redessiner` en 2816 × 2816 (×4), et permet d'essayer une image redessinée.
- Mesures : vue 704 × 704, terrain 640 × 640 à partir de (32, 32), murs de 32. Dans les PNG : 128 de mur, 2560 de terrain.
- Pour activer la nouvelle map : `maps/arena_final.png`, puis `decor: { image: "maps/arena_final.png" }` dans le thème `test` (arene.js). `dessus` : calque de mur par-dessus les effets. `jouable` : recaler une image décalée. La physique ne lit jamais l'image.
- **Map du jeu : « Ardoise »** (choisie par l'utilisateur le 29 décembre parmi 20 couleurs), thème `ardoise`, image `maps/ardoise.webp` (dessin Gemini rendu symétrique). Tant que l'image n'est pas chargée, la map en code s'affiche dans les mêmes tons. L'ancienne map bleue reste dans le thème `test`.
- Map « Temple de jade » (thème `temple`, `maps/temple-640/736/832.webp`, une image par taille) : **seulement au choix dans la simulation** (bouton 🗺️, `p.local`), retenue sur l'appareil. Les vraies parties gardent Ardoise (demandé). Pas de lumières de camps sur cette map. Pour ajouter une map : un thème + son nom dans `MAPS`.
- **MODÈLE COMMUN À TOUTES LES MAPS (demandé le 29 décembre)** : bord de 32 sur les 4 côtés (jamais plus), la même pièce aux 4 coins (environ 50), un ornement identique au milieu de chaque côté (environ 110), un motif rond au centre du sol (diamètre 180 à 500), caméra au centre donc face intérieure des 4 murs visible, vrai carré. Seuls les objets, les matières et les couleurs changent. Les bords peuvent être irréguliers de quelques unités.
- Map « Désert » (thème `desert`, `maps/desert-640/736/832.webp`) : **seulement au choix dans la simulation**. Dessin final de Gemini (cercle doré), agrandi ×4 (`outils/agrandir_x4.py`), recalé sur le modèle commun et contours foncés des murs effacés par `outils/bvb_map_desert.py`. La map se choisit dans une **liste déroulante** (`data-map`) ; toute map ajoutée à `MAPS` y apparaît. L'essai « Forêt » est abandonné (demandé) : il reste dans l'historique du dépôt. Gemini a aussi fait Volcan, Glace et Forêt en ruines dans le même style : même méthode.
- Objectif de l'utilisateur : 10 maps, dont une en hexagone (à faire en dernier : la physique et les pouvoirs qui utilisent les murs changent).
- `decor.coin` (20 par défaut) : partie des coins qui ne s'étire pas à 3 et 4 joueurs.
- Les 19 autres couleurs sont gardées de côté pour d'autres maps.

# Équilibrage à 3 et 4 joueurs (29 décembre, validé par l'utilisateur)

- Tout est dans `PLUSIEURS` (simulation.js), une table pour 3 joueurs et une pour 4 : `force` (dégâts du pouvoir, par niveau), `choc`, `lent` (rythme de la recharge), et pour 4 passifs `chocs` ou `pv`. Le 1 contre 1 n'en a pas : strictement identique (480 combats comparés).
- Cause du déséquilibre : la recharge ralentie à plusieurs ne punissait que les pouvoirs à recharge. Presque tous retrouvent leur rythme du 1 contre 1.
- Règle : ne pas changer la façon de jouer d'un pouvoir ; les dégâts ne baissent jamais d'un niveau à l'autre.
- Mesuré (10 000 combats) : pouvoirs de 29 à 38 % à 3 (moyenne 33), de 20 à 29 % à 4 (moyenne 25) ; durée médiane 32 s et 38 s.
- Les cartes affichent « À n joueurs … » quand les chiffres changent (`mentionPlusieurs`).
- **À revoir plus tard (idée de l'utilisateur)** : juger un passif sur ses bons combos, pas au hasard ; enlever les bonus qui n'ont rien à voir avec l'idée de la carte (PV de Mini ; à 3 et 4, chocs de Turbo, Rebond et Aimant, PV de Pacte). Ne rien changer pour l'instant : il teste.

# Grande carte à 3 et 4 joueurs (29 décembre, demandé)

- Côté du terrain : 640 à 2 joueurs (inchangé), 736 à 3 (+15 %), 832 à 4 (+30 %), réduit le 29 décembre au matin (c'était +25 % et +50 %) : `SIM.tailleArene(n)`. Le serveur ne connaît toujours que 640 : les départs sont agrandis par `SIM.creer` et réduits avant l'envoi (`ECH`). `partie.taille` force une taille (démos et vitrine : 640).
- Côté dessin, `cadrer(p)` pose le terrain affiché ; les textes de dégâts grossissent un peu avec le terrain. Les PV, eux, ne dépendent que de la taille de la bille et ne dépassent jamais (demandé).
- Mesuré avec +15 % / +30 % (11 000 combats) : durée médiane 32 s à 3 joueurs, 39 s à 4 (18 % au-dessus de 50 s). 1 contre 1 strictement identique.

# État des lieux des designs (25 décembre, 23 h 15, rempli par l'utilisateur)

Même réponse pour les 3 niveaux de chaque pouvoir.

- Finis (7) : Ange, Ballon, Blast, Champ de force, Parasite, Roi, Samouraï.
- À améliorer (8) : Balle puante, Bombe, Canon, Chronomancien, Pendule du chaos, Poséidon, Tête chercheuse, Tourelle. Ce qu'il faut changer n'est pas encore précisé.
- Pas faits (7) : Électricité, Miroir, Œil infernal, Onde de choc, Pics de poison, Spiderman, Taureau. (Trou noir : refait le 26 décembre, à valider.)
- En cours : la Tourelle (planche de 9 styles demandée à Gemini). Les 25 passifs ne sont pas dans cet état des lieux.

# Nouveaux dessins des cartes (Gemini + découpe)

- Méthode : je dessine une ébauche aux bonnes proportions, l'utilisateur la fait embellir par Gemini (PNG à fond transparent), je découpe, j'anime et je fais la lumière en code.
- Style choisi (22 décembre, 19 h 15) : **sans bordure noire**, volumes donnés par la lumière et les ombres. Ni ancien, ni trop futuriste.
- Fait : Canon (`canon.js`, `sprites/canon/`, `outils/bvb_canon_sprites.py`) : tube qui recule au tir, anneau et tour du boulet à la couleur du joueur, 1 / 4 / 8 canons.
- Textes de combat (−1, COUPÉ !, esquive, CRIT !…) : plus de bordure noire, ombre légère ; un texte se décale si la place est déjà prise.
- Fait : Tête chercheuse (`missile.js`, `sprites/missile/`, `outils/bvb_missile_sprites.py`) : rail ouvert, missile visible qui se recharge, flamme et traînée en code. L'écart entre lanceurs affichés suit maintenant celui des tirs (0,45).
- Fait : Tourelle (`tourelle.js`, `sprites/tourelle/`, `outils/bvb_tourelle_sprites.py`) : socle à quatre pieds, un seul canon qui recule au tir, balles en sprites. L'ombre ronde au sol est enlevée (demandé le 25 décembre à 22 h 34).
- Fait : Bombe (`bombe.js`, `sprites/bombe/`, `outils/bvb_bombe_sprites.py`) : bombe ronde, voyant à la couleur du joueur qui clignote de plus en plus vite avec un clic à chaque fois, explosion sans ronds de fumée. Groupe des armes terminé.
- Explosions et impacts : `impacts.js` (classe `BVB.ImpactVFXSystem`, 7 couches, préréglages `bomb`, `missile`, `cannon` dans `PRESETS` ; réglages `radius`, `intensity`, `seed`, `duration`, `angle`). La balle de tourelle utilise `cannon` à 66 %. Page d'essai : `apercu-impacts.html` (les trois côte à côte, couches une par une, curseur de temps). Fumée et feu passent sous les billes, pour garder photo et PV lisibles. Temps d'arrêt (hitstop) prévu mais coupé dans le jeu.
- Règle changée (22 décembre, 20 h 41, demandée) : la bille **lance** ses bombes autour d'elle (100 à 165 px, `REGLES.bombe.jet`), dans des directions opposées s'il y en a deux. Dégâts ajustés : 14 / 12 / 8 (10 et 7 avant aux niveaux 2 et 3). Contre les autres Argent niveau 1 : 56 % (52 % avant) ; niveau 3 contre niveau 1 : 63 % (65 % avant).
- Fait : Samouraï niveau 1 (`samourai.js`, `sprites/samourai/`, `outils/bvb_samourai_sprites.py`) : chapeau de paille et sabre rangé derrière la bille, lame qui sort à la vraie portée avec une traînée effilée, lame qui brille quand le coup spécial est prêt. Validé le 22 décembre, 21 h 20 (trois autres chapeaux proposés, l'utilisateur garde celui de base). Règles et dégâts inchangés. Le niveau 2 utilise ce dessin en attendant le sien.
- Fait : Samouraï niveau 3, « samouraï démon » (validé le 22 décembre, 21 h 55) : casque Oni, épaulières et mâchoire détourés dans l'image modèle de l'utilisateur, donc exactement à leur place ; deux sabres croisés (un seul sort à chaque coup) ; volutes de lumière qui sortent des yeux ; colère (`b.rageSam`, affichage seulement) juste avant et pendant les coups géants : aura, lames qui rougeoient, mâchoire qui claque ; coups géants en entailles effilées à la couleur du joueur, annoncés par une ligne de lumière. Règles inchangées.
- **DIRECTION ARTISTIQUE OFFICIELLE (écrite par l'utilisateur, 23 décembre, 0 h 52). Elle vaut pour toutes les cartes :**
  - Style : 2D brawler / jeu mobile moderne, borderless (zéro contour noir ou foncé, ni extérieur ni intérieur).
  - Volume et matière : rendu lisse type figurine peinte / shading 3D stylisé ; séparation des plans par dégradés, ambient occlusion douce, biseaux et reflets spéculaires nets (pas de hachures, pas de textures réalistes).
  - Lumière : source unique venant du haut / légèrement haut-gauche, rim light discret sur les arêtes sombres.
  - Couleurs : rouge vif / carmin (identité bille, accents), gris bleuté acier (jamais noir pur sur fond bleu nuit), or chaud (cornes, crocs, détails), beige doré (cordes, paille), blanc (lisibilité UI, tranchants). Pas de néon, pas de glow envahissant, pas de drop shadow sale.
  - Composition et UX : accessoires modulaires (sprites séparés sur fond transparent quand possible), silhouettes lisibles à ~100 px, aucune superposition sur la zone centrale / HUD.
  - À savoir : le rouge des dessins est remplacé par la couleur du joueur au chargement. Références : planches du Samouraï.
- Samouraï démon simplifié (22 décembre, 22 h 10, demandé : trop de détails en jeu) : nouvelle planche de Gemini, formes lisses, cornes dorées, gris clair, lames blanches. `bvb_samourai_sprites.py … 3` range chaque pièce à la place exacte de l'image modèle ; l'arrière du casque (`nuque`) passe derrière la bille. Effets allégés : une volute par œil et pas de flammes hors colère. **Règle pour les prochaines cartes : peu de grandes formes, couleurs claires, vérifier à la taille d'un téléphone (bille d'environ 50 px).**
- Samouraï niveau 1 redessiné dans le même style simple (22 décembre, 22 h 15, image de l'utilisateur) : chapeau doré lisse à bandeau, sabre à lame claire. L'intérieur gris du chapeau (`dessous`) passe derrière la bille, la paille devant : on ne doit pas voir l'intérieur. Mêmes animations. Le niveau 2 l'utilise en attendant son masque Oni.
- Samouraï niveau 2 (22 décembre, 22 h 35) : masque Oni porté sur le côté (`masque.png`, tiré de la planche du niveau 3), sans bandeau ni nœud (demandé) ; il s'éveille avant et pendant la tornade. Tornade refaite : trois entailles à la couleur du joueur, sabre en tête. L'aperçu du choix des cartes montre aussi le coup de sabre. Version Gemini avec la **ceinture de corde nouée** posée à 22 h 50 (`bvb_samourai_sprites.py … 2`) : la corde passe derrière la bille à gauche, ses deux bouts (`bout1`, `bout2`) se balancent avec le mouvement. **Samouraï terminé aux trois niveaux.**
- Yeux des masques à la couleur du joueur, niveaux 2 et 3 (demandé), au lieu de jaune.
- Mâchoire du démon fixe (22 décembre, 23 h 18, demandé) : plus de mouvement de haut en bas.
- À savoir : le casque couvre le haut de la photo (choix de l'utilisateur) ; le bout des cornes est coupé quand la bille touche le mur du haut.
- À faire ensuite : Prismatiques (Roi, Poséidon, Chronomancien), objets et créatures, effets de lumière, passifs.

# Refonte des Prismatiques (en discussion, 23 décembre)

- Idée de l'utilisateur : chaque Prismatique a une mécanique principale. Lasers : Ange (parfait, ne pas toucher). Zones : Chronomancien. Invocations : Roi. Corps à corps : Samouraï. Contrôle des déplacements : Poséidon. Places vides : projectiles, pièges, effets.
- Chronomancien niveau 1, refait le 27 décembre (demandé à 17 h 22) : une **aura** autour de lui (rayon 135) où les ennemis et leurs projectiles ont un temps à 45 %, et le cadran posé **au hasard** sur la carte (graine), 3 s puis DONG. Dessins gardés. Niveau 2 : temps à 28 % autour de lui, 6 fois moins vite dans le cadran (17 h 34 : on doit pouvoir en sortir), donc plus de rembobinage à ce niveau. Niveau 3 (17 h 34) : aura 6 fois moins vite ; dans le cadran, 4 puis 6, 8, 10… fois moins vite, un cran par 0,5 s passée dedans (remis à zéro en sortant ; projectiles : 4) ; s'il est dans son cadran avec un ennemi, la fin arrive en 0,5 s ; son cadran l'accélère (x1,6) et le DONG le soigne (8 PV). Choix faits seul : le rembobinage est gardé au niveau 3 seulement, à la fin normale ; « Minuit » est mis de côté (`max: 0`) ; précisé à 17 h 45 : explosion rapide dès le niveau 1, soin dès le niveau 2, accélération au niveau 3. Règles : `REGLES.chrono.aura`, `facteurTemps`.
- **Batte** (id `batte`, Or, 12e), idée du 27 décembre, 18 h 36 : comme l'Épée volante, mais solide. Les ennemis rebondissent dessus et s'envolent dans le sens du coup ; choix fait seul : elle renvoie aussi les tirs (ils deviennent les siens), pas les lasers. Une batte aux niveaux 1 et 2, deux au 3. Niveau 3 : les barbelés font saigner, 1 dégât par seconde pendant 4 s (l'accroche à la batte, essayée à 18 h 53, a été retirée à 19 h : il n'aimait pas ; commit 32dced7). Règles : `REGLES.batte` (`barbele`), `majBatte`, `renvoiBatte`. Dessin de Gemini (18 h 48, barbelés au niveau 3) : `sprites/batte/`, découpé par `outils/bvb_batte_pieces.py`. Base : `supabase/89_ball_vs_ball_batte.sql`.
- Chronomancien « les horloges au sol » (idée validée par l'utilisateur, mis dans le jeu directement, 25 décembre, 2 h 14). Niveau 1 l'Horloger : un cadran posé près de l'ennemi le plus proche, ennemis dedans ralentis, DONG à la fin du tour. Niveau 2 le Rembobineur : les échappés sont ramenés par leur propre chemin. Niveau 3 Minuit : les cadrans restent (et sonnent une première fois), au troisième le temps s'arrête, noir et blanc, les trois sonnent ensemble. Retirés : zone collée à lui, invincibilité, clones, course vers l'ennemi, soin. Règles : `REGLES.chrono`, `majCadrans`, `majMinuit` ; dessin : `chrono.js`, pièces peintes par outils/bvb_chrono_pieces.py (chapeau à montre ; clé au niveau 2 ; roue dentée au niveau 3).
- Chronomancien, petites décisions prises seul : deux cadrans d'un même joueur ne se posent jamais l'un sur l'autre ; à Minuit chacun revient dans le dernier cadran traversé ; le Stabilisateur n'est jamais ramené ; Écho pose un cadran de plus ; il ne recharge pas pendant Minuit. L'onde du DONG et les silhouettes passent sous les billes. Aucun équilibrage : niveau 1 touche environ 4 fois sur 10, niveaux 2 et 3 gagnent presque toujours (tous ceux qui passent dans un cadran sont touchés).
- Poséidon, remis au niveau 1 à tous les niveaux le 27 décembre (demandé à 17 h 49 : il n'aimait pas les niveaux 2 et 3). `REGLES.poseidon.niveauMax: 1` ; le code et les images des tentacules, du canon et de la pieuvre restent. Nouveau à tous les niveaux : la **glisse**. Il surfe et choisit lui-même sa vitesse, de x0,5 à x1,5 au niveau 1, x0,25 à x1,75 au niveau 2, x0,04 à x2 au niveau 3 (demandé à 18 h 10) : 20 fois par seconde il compare sept vitesses sur 0,9 s, évite les tirs et les billes, et cherche le choc s'il a 15 PV d'avance (jamais contre Samouraï ni Taureau). Portée du harpon : 240 au niveau 1 (au lieu de 330, demandé à 18 h 21), 330 aux niveaux 2 et 3. Règles : `REGLES.poseidon.glisse`, `majGlisse`. Dessin : nappe d'eau et sillage, `surf` dans poseidon.js.
- Poséidon : idée validée le 23 décembre, 21 h 13, un personnage à distance que personne n'approche (fort contre le corps à corps, faible contre les tireurs). Niveau 1 « le Harponneur » fait et mis en ligne à la demande de l'utilisateur (21 h 33) : règles `REGLES.harpon`, `majHarpon`, `volerJete` dans `simulation.js` ; dessin dans `poseidon.js`. Harpon réduit de moitié à la demande de l'utilisateur (21 h 49), puis remonté de 25 % (22 h 10) et de 10 % (22 h 15, `TAILLE_H`). Demandé (21 h 38) : aucun équilibrage pour l'instant, il gagne donc presque toujours. Valeurs déjà testées pour plus tard : `harpon.mur` 7, `harpon.degats` 2.5, recharge 4,3 s donnent environ 70 % contre le Samouraï, 30 % contre l'Ange.
- Poséidon, visuel des trois niveaux (25 décembre, demandé : « tout en mat ») : couronne, harpon, canon et tentacule de la planche mate de Gemini (sans points de lumière), découpés par outils/bvb_poseidon_pieces.py. Niveau 1 : aussi trois petites ventouses au bord de la bille. Refusés : nageoires, chaîne enroulée, corail, reflets brillants.
- Poséidon niveau 2 « deux tentacules » (vidéo validée par l'utilisateur, en ligne le 25 décembre) : bras droit = harpon (plante, léger élan, un seul geste d'environ 90 degrés, contre un mur au hasard tiré par la graine) ; bras gauche = canon à eau en coquillage (idée de l'utilisateur) ; couronne gardée ; deux petites pattes en bas, le début du niveau 3. Refusé : tout ce qui fait tourner le corps ou plusieurs tours complets avant de lancer. Règles : `REGLES.harpon.quart`, `REGLES.jetEau`, `prendreElan`, `majJet` ; dessin : `lesBras` et `jet` dans poseidon.js, sous toutes les billes (photo et PV toujours devant l'eau).
- Poséidon niveau 2, petites décisions prises seul : canon à portée de la moitié du harpon (plus loin seulement pour celui que le harpon vient de lancer, pour le combo), jet de 1,3 s, recharge 4 s, dégâts de l'eau seulement contre un mur ; Stabilisateur : poussé deux fois moins et jamais collé ; dégâts du harpon comme au niveau 1. Aucun équilibrage (demandé) : il gagne presque toujours. Le niveau 1 garde son tour complet, sauf demande contraire.
- Poséidon niveau 3 « la pieuvre » (vidéo validée, en ligne le 25 décembre) : quatre tentacules. En haut à droite, le harpon, court, qui reste en main et pique ce qui passe tout près ; en bas à droite, une tentacule nue qui attrape plus loin, ramène et plante l'ennemi sur le harpon, qui le jette contre un mur ; en bas à gauche, une tentacule nue qui crache une flaque de poison par ses ventouses ; en haut à gauche, le canon du niveau 2. Refusés par l'utilisateur : amphore, coquillage, bouclier, goutte. Règles : `REGLES.court`, `prise`, `encre` ; `majPrise`, `majEncre`, `flaques`. Dessin : `brasDuBas`, `chemin`, `crachat`, `flaque`. Flaque peinte par outils/bvb_poseidon_flaque.py (brief de l'utilisateur : liquide épais, bord fondu à la couleur du joueur, un seul reflet).
- DA à donner à Gemini (25 décembre) : les planches du Roi (trois époques) et du Samouraï. Figurine en vinyle peinte à l'aérographe : dégradés longs et fondus, une lumière douce en haut à gauche, un seul reflet flou, ombre de la même couleur en plus foncé et plus chaud, aucun contour, rendu mat. L'utilisateur n'aime pas les reflets blancs à bords nets ni les taches de lumière.
- Poséidon niveau 3, petites décisions prises seul : flaque toutes les 6 s, 5 s au sol, 2 au plus, moitié de vitesse, 2 dégâts par seconde (poison gardé 2 s) ; prise toutes les 4,5 s, jamais sur Stabilisateur ; plus de bouclier, donc faible contre les tireurs en théorie. Aucun équilibrage (demandé) : il gagne presque toujours.
- Durées mesurées le 24 décembre : en 1 contre 1, environ 35 s par manche ; à 4 joueurs, 21 s (trop court, à voir à l'équilibrage).
- Billes en relief (boule.js, brief de l'utilisateur du 24 décembre, 20 h 34, en ligne sur toutes les billes) : base, sphère, reflet, contre-jour, ombres d'accessoires, photo et texte. Lumière unique en haut à gauche (-0,45 ; -0,65), aucun contour noir. Couleur des billes : champ `bille` de COULEURS. Réglage et couches séparées : apercu-billes.html. Dans la console du jeu : `BVB.marbre.couches.rim = false; BVB.marbre.vider()`, et `BVB.marbre.reglages.ppMaskMode = "clean_ring"` pour une photo nette avec un anneau. Tout nouvel accessoire posé sur une bille se dessine avec `BVB.marbre.piece` et s'ajoute à `ombresAccessoires`.
- Rendu « toy_soft » des billes (figurine peinte, douce, jamais brillante) : validé et mis en ligne pour toutes les billes le 24 décembre à 21 h 08, avec les réglages de l'utilisateur : pastille 0,26, bord assombri 0,40, contre-jour 0,10, ombres des accessoires 0,35. Comparer dans le jeu : ?billes=old ou ?billes=flat à la fin de l'adresse ; côte à côte dans apercu-billes.html.
- Photos de profil sur les billes (24 décembre) : « medaillon » en ligne à la demande de l'utilisateur (21 h 18, gardé) : photo à plat, sans déformation, enfoncée dans la bille, PV sur la couleur du joueur. L'ancienne (« under_specular ») était bombée et déformait le visage. Autres choix dans boule.js (`ppMaskMode`) et apercu-billes.html : « pleine », « autocollant ».
- Bille avec photo, version choisie le 24 décembre, 23 h 29 (en ligne) : l'arc (`pvForme: "arc"`), chiffre posé sur l'anneau, sans lueur autour de la bille, ombre à l'intérieur plus forte en haut à gauche (« elle est bien »), coins arrondis, et rebond de lumière fondu sous la photo, dans la couleur du joueur, sans trait visible (brief de 23 h 34 : ni liseré, ni rose, ni blanc ; `peindreLisere` dans boule.js, réglages `rebondBas` 0,5 et `rebondDouceur` 5,5). Pas de reflet sur l'anneau. La pilule, essayée le même soir, reste disponible (`pvForme: "pilule"`). Les billes sans photo gardent leur pastille douce. Contrôle : bouton « Zoom ×4 des raccords » dans apercu-billes.html.
- Idées des niveaux suivants (pas encore demandées) : 2 = cercle d'eau qui ralentit et repousse ; 3 = Kraken, des tentacules qui jettent ceux qui passent. En attendant, les niveaux 2 et 3 gardent l'ancien pouvoir. Reste à faire : une tenue pour la bille au niveau 1, et le harpon redessiné par Gemini si l'utilisateur le veut.
- Roi refait (validé et mis en ligne le 23 décembre, 15 h 57 ; à perfectionner plus tard) : 4, 5 ou 6 soldats selon le niveau (cavernes, chevaliers, futur). Règles dans `simulation.js` (`ordresRoi`, `majGardes`, réglages `REGLES.roi`), dessin dans `roi.js`, pièces `sprites/roi/` découpées par `outils/bvb_roi_sprites.py` depuis les trois planches Gemini de l'utilisateur. La recharge du pouvoir fait revenir un soldat tombé, donc Écho et Recharge restent utiles. Contre les autres Prismatiques niveau 1 (120 combats chacun) : 51 %, 67 % et 76 % de victoires aux niveaux 1, 2 et 3. Point faible : l'Ange (12 % au niveau 1).
- Cercle de recharge retiré partout, mode test compris (demandé le 23 décembre, 15 h 04).
- Fait : animations du Samouraï, niveaux 1 à 3 (validé et mis en ligne le 23 décembre, 14 h 59). Tout est dans `samourai-vfx.js` : table `CHOREO` (durées, angles, épaisseurs, éclats), calques 0 à 5, affichage seulement (la simulation n'est jamais touchée). Page de réglage : `apercu-samourai.html` (ralenti ×0,5, ×0,25, ×0,1, image par image, calques, curseurs, angle et épaisseur des coupes).
- Fait : ultime du Samouraï niveau 3. Le premier ennemi à portée est bloqué avec lui, prend 4 grosses coupures traversantes puis une double croix qui l'envoie au loin (environ 15 dégâts). Modules `anticipation`, `heavySlash`, `hitstop`, `finisher`, `knockback`. `slashCount` (3 à 5) est dans `simulation.js` ; `comboDegats` est le total partagé entre les coupures. Demandé : le Samouraï ne se téléporte pas, croix finale réduite (`finisher` L 172, ep 60).
- Reste à faire : équilibrer le Samouraï niveau 3, trop fort (presque 100 % de victoires contre Canon, Ange et Poséidon niveau 3).
- Roi : une petite armée d'un seul type de soldat qui change de posture tout seul : bouclier si une bille ou un projectile va toucher le chef, arme de près si une bille est proche sans menacer, arme à distance sinon. Une époque par niveau : préhistoire (bois, battes, lances), Moyen Âge (acier, épées, arcs), futur proche (boucliers d'énergie qui renvoient les tirs, matraques, fusils à balles). La carte reste « Le Roi » : c'est un roi aux trois niveaux, reconnaissable à sa couronne (os et crocs, or, acier et pierres d'énergie), décidé le 23 décembre à 15 h 14.

- Jauge de recharge (23 décembre, 1 h 05, demandé) : celle de l'Ange passe tout au fond, derrière les ailes, comme derrière le casque du Samouraï niveau 3. À faire pour les prochaines cartes habillées.
- **Essai en cours (23 décembre, 1 h 16, demandé)** : plus de cercle de recharge en combat, et aucun signal à la place. Il reste visible en mode test. Si on s'aperçoit que quelque chose manque : lueur derrière la bille pendant la dernière seconde (déjà essayée), ou un signal propre à chaque personnage.

# Compte à rebours (22 décembre, 18 h 10)

- Bug : après un rechargement de page en pleine partie, l'horloge se calait sur une heure ancienne du serveur (compte à rebours de 10 s). Corrigé dans `js/partie-commune.js`. Le même calage existe dans leurs propres fichiers pour Petit Bac, Motus et Chaud Bouillant : pas encore touché.
- Compte à rebours de 3 s au lieu de 1,5 s (`supabase/83_ball_vs_ball_compte_a_rebours.sql`).

# L'Ange, que des lasers (27 décembre, 14 h 12, demandé par l'utilisateur)

- Niveau 1 : inchangé. Niveau 2 : l'œil du haut tire un gros laser qui suit l'ennemi pendant 2 s. Niveau 3 : les 4 yeux tirent 4 lasers. Même rayon et mêmes effets qu'au niveau 1 (`rayon-ange.js`), un vrai rayon en ligne droite jusqu'au mur.
- Demandé à 14 h 23 : il ne bouge pas de toute la charge et de tout le tir (niveaux 2 et 3, comme au niveau 1) ; au niveau 3, chaque laser est légèrement imprécis (`flou` : 0,13 rad au plus, tiré de la graine).
- Demandé à 14 h 30 : les lasers passent devant toutes les billes, même s'ils cachent la photo et les PV. C'est une exception voulue à la règle « photo et PV toujours lisibles ».
- Retirés : les fils courbés et le soin (niveau 2), les 2 anneaux de 25 PV et la pluie de projectiles (niveau 3). Les fichiers `rayons-yeux.js` et `orbes-ange.js` sont supprimés (l'historique git les garde). Ce qui est écrit plus bas sur eux ne vaut plus.
- Décisions prises seul (à valider) : à plusieurs ennemis, les 4 yeux se les partagent ; le laser suit assez vite mais pas parfaitement (`suivi` : 2,6 rad/s) ; un tir toutes les 6 s (niveau 2) ou 6,5 s (niveau 3) ; dégâts de départ, pas un équilibrage.

# Rayons des yeux de l'Ange (niveaux 2 et 3)

- Niveau 3 redécoupé à partir des 4 nouveaux dessins (deux anneaux, droit, gauche, aucun) : anneaux en perspective sur les flancs, visage et PV dégagés. Les ailes et l'auréole servent aussi au niveau 2.
- Yeux redessinés en code dans `ange.js` (toiles préparées une fois) : plus grands, pupille qui suit la cible, version dorée + 24 % de taille quand l'œil tire (`st.act`, adouci), par-dessus la jauge. Le rayon part de la pupille.
- Niveau 3 : contour des ailes en or (validé ; plumes inchangées), reflet qui court sur la bordure toutes les 3,6 s et petits éclats. Toiles préparées au chargement (`dorer` dans `ange.js`).
- Salve du niveau 3 (`orbes-ange.js`, 22 décembre) : chaque orbe est une comète dorée effilée, orientée selon sa vitesse, dont la queue (38 px) suit le chemin parcouru. Une couche = un seul tracé pour toutes les orbes, donc pas de saturation quand elles se croisent. Halo lumineux flou autour de chaque orbe et pas de fil vers la cible (demandés à 18 h 04). Affichage seulement : règles et dégâts inchangés.
- Règle des anneaux (22 décembre, 17 h 44, demandée par l'utilisateur) : bouclier de début de combat, 2 anneaux de 25 vrais PV (hors réglage de force) qui se brisent l'un après l'autre (le premier du côté du coup) et ne reviennent pas ; le surplus du dernier coup est absorbé. Niveau 3 contre niveau 1 = 90 % (77 % avant) ; entre Prismatiques niveau 3 = 27 % (avant-dernier, devant Poséidon).
- À noter : les anneaux font 1,26 rayon de haut dans le dessin, la zone de contact avec anneaux reste à 1,5 rayon (règle inchangée).
- `rayons-yeux.js` : le rayon sort tout droit dans l'axe de l'œil puis se courbe vers la cible en ondulant (40 segments, tampons fixes ; si la cible est derrière l'œil, il contourne la bille de l'Ange), halo, gaine, cœur, filament, 3 impulsions, éclat sur l'œil, point chaud et micro-étincelles. Affinée vers la cible, qui reste visible : le rayon s'arrête sur son bord.
- Le rayon part de l'œil réellement dessiné ; au niveau 3, de l'œil le plus proche de la cible. Il passe derrière la photo de l'Ange. Dégâts et portée : inchangés (lien à distance, dans la simulation).

# Mode test refait

- En partie rapide, les billes test sont des cibles (`sac`) : ni pouvoir ni passif, 999 PV qui se rechargent, aucun dégât. Le combat n'a pas de limite de temps.
- Au draft : « Lancer avec cette carte » dès la 1re carte, et « Changer … » pour reprendre la dernière carte (avec son niveau). Pendant le placement et le combat : « Changer de cartes » et « ← Menu » (retour au salon, hôte seulement).
- En combat, seul contre une cible : vitesse ×0,25 / ×0,5 / ×1, pause (Espace), image par image (flèche droite), et niveau 1 / 2 / 3 de chaque carte en direct (la bille repart à neuf sur place, l'arène est vidée). Tout est local à l'écran, le serveur ne le sait pas.
- Serveur : `supabase/82_ball_vs_ball_mode_test.sql` (actions `pret`, `retour`, `salon`). Décision : en Classique, le mode test garde les billes test normales, sinon une manche ne finirait jamais.

# Balle puante : la cheminée d'usine (25 décembre, 3 h 02, validée par l'utilisateur, agrandie de 15 % à sa demande)

- Petite cheminée boulonnée à l'arrière de la bille (image de Gemini, dans l'esprit des tourelles et des bombes, qu'il aime) : elle tourne pour rester à l'opposé du mouvement, tremble en crachant. Le poison du hublot sert de jauge. Anneau à la couleur du joueur. Même dessin aux trois niveaux pour l'instant (il a demandé le niveau 1).
- Dessin : `puante.js` ; pièces : outils/bvb_puante_pieces.py (image source hors du dépôt). La fumée sort du bout de la cheminée (`REGLES.puante.sortie`, en rayons) et plus du centre de la bille. Conséquence : environ 15 points de victoires de plus au niveau 1 (Canon 30 → 45 %, Lance-missiles 49 → 67 %, Pyromane 55 → 65 %). Rien n'a été rééquilibré.
- Refusés : bocal en verre rond, grande cheminée à trois fentes, idées non industrielles (fiole, champignon, mouffette, chaudron, plante, aérosol, fromage, baril, volcan). **Goût de l'utilisateur pour les machines : métal sombre taillé net, biseaux, gros boulons, style usine.**

# Champ de force : la bulle élastique (25 décembre, 17 h 34, style 2 choisi par l'utilisateur)

- Une bulle de savon épaisse (violet, reflets rose et turquoise) remplace les arcs violets. Son esquisse : quand un ennemi entre, la paroi s'enfonce ; quand il sort, elle s'étire autour de lui, le lâche et revient en vibrant. Elle s'aplatit contre les murs, tremble quand la bille rebondit, gonfle quand elle s'allume ; éteinte, elle est plus petite et presque transparente.
- Dessin : `champ.js` (120 points reliés par des ressorts). Affichage seulement : les règles, la zone de dégâts et l'équilibre n'ont pas changé. Même style aux trois niveaux (plus grande aux niveaux 2 et 3).
- Styles essayés et non retenus : nid d'abeilles, lignes de champ, paroi liquide.

# Pendule du chaos (25 décembre, 17 h 51, idée de l'utilisateur, remplace le Téléporteur parmi les pouvoirs Or)

- Son croquis : une plaque qui tourne autour de la bille, un bras, un coude, un deuxième bras, une masse à pointes. Un vrai double pendule, avec un moteur par bras qui change de sens et de vitesse au hasard (`bs.alea`, donc le même combat sur tous les écrans). Dégâts 4 à 9 selon la vitesse de la masse, qui repousse l'ennemi et rebondit.
- Niveau 2 : un troisième bras. Niveau 3 : en plus, un deuxième pendule à deux bras de l'autre côté.
- Règles : `REGLES.chaos`, `nouveauPendule`, `majPendule` ; dessin : `chaos.js`, toujours sous toutes les billes ; pièces : outils/bvb_chaos_pieces.py. Serveur : `supabase/85_ball_vs_ball_pendule_du_chaos.sql`.
- Décisions prises seul (à valider) : permanent, donc pas de jauge ; Recharge rapide et Crescendo font tourner les moteurs plus vite ; Écho redonne 40 % du coup au même ennemi ; Démesure agrandit la masse, et un peu les bras. Crescendo ne change presque rien dessus (49 % de victoires).
- Téléporteur : marqué `retiree` dans `cartes.js` (plus proposé, plus dans la bibliothèque ni la simulation), mais encore jouable pour les parties en cours.
- Pas d'équilibrage : niveau 1 environ 57 % contre le Canon et 33 % contre le Samouraï ; niveau 3 trop fort (93 à 100 %).

# Ballon : trois nœuds, un par niveau (25 décembre, 18 h 39, planche de Gemini envoyée par l'utilisateur)

- Niveau 1 fin et étiré, niveau 2 dodu, niveau 3 énorme avec collerette. Sans contour et mat (redemandé à 18 h 42).
- Le nœud n'a pas sa propre couleur : il est peint avec la peinture de la bille (`BVB.marbre.prolonger` dans `boule.js`), même lumière quelle que soit la direction, et se fond sur le bord de la bille. Il s'écrase, s'éclaire et disparaît avec elle.
- La ficelle est une petite corde simulée ; le nœud tremble quand le ballon se vide. Craquelures du ballon gonflé : enlevées (demandé).
- Affichage seulement : les règles et l'équilibre n'ont pas changé.
- Dessin : `ballon.js` ; calques : `sprites/ballon/` ; découpe : outils/bvb_ballon_pieces.py.
- Remplacé : le nœud dodu unique de 18 h 24, agrandi ou réduit selon le niveau (refusé : « le même design »).

# Parasite : la larve (25 décembre, 19 h 23, image de Gemini envoyée par l'utilisateur)

- Petite larve dodue couleur os, deux dents, mate et sans contour, à la place des chenilles vertes à bord noir. Elle saute sur l'ennemi, rampe sur son bord, puis rapetisse à la fin. Jamais devant la photo ni les PV.
- Réduite d'un tiers à 19 h 35 (demandé) : `TAILLE` dans `parasite.js`.
- Affichage seulement : les règles et l'équilibre n'ont pas changé.
- Dessin : `parasite.js` ; image : `sprites/parasite/larve.webp` ; découpe et animation : outils/bvb_parasite_pieces.py.

# Parasite : la balle ruche (25 décembre, 20 h 14, trois images de Gemini envoyées par l'utilisateur)

- Des alvéoles poussent dans le bord de la bille : 3 de chaque côté au niveau 1, 5 au niveau 2, tout le tour (14) au niveau 3. Jamais devant la photo ni les PV ; elles ne tournent pas avec la bille.
- Peintes avec la peinture de la bille, creux dans un ton foncé de la même couleur. L'intérieur des trous garde ses marches (demandé).
- 20 h 21 : larves refaites par Gemini, tassées dans l'alvéole et qui épousent l'hexagone. Cachées au fond pendant la recharge, elles avancent jusqu'au bord quand le parasite est prêt.
- 20 h 29 (demandé) : quand un parasite s'accroche à un ennemi, une seule larve quitte la ruche, la plus proche de lui. Les autres restent. Pendant la recharge, une nouvelle grandit dans une alvéole libre tirée au hasard (2, 4 puis 6 larves selon le niveau). Même tirage sur tous les écrans, sans toucher à la simulation. La contagion du niveau 3 ne vide pas la ruche.
- Affichage seulement : la bille ne touche pas de plus loin, les règles et l'équilibre n'ont pas changé.
- Dessin : `parasite.js` ; calques : `sprites/parasite/ruche1` à `ruche3` et `tete` ; découpe : outils/bvb_parasite_ruche.py (niveau=image:centre x:centre y:rayon ; 512:512:342, 515:448.5:372.5, 512:512:351).

# Blast : blaster double rail et nouveau rayon (25 décembre, 21 h 06, image de Gemini et cahier des charges de l'utilisateur)

- Blaster à coque blanche et deux rails, pierre à la couleur du joueur (image de Gemini envoyée à 21 h 51 ; il remplace le blaster en acier de 21 h 06, trop chargé). La barre rose se remplit pendant la recharge et se vide pendant le tir ; il tremble avant de tirer et recule pendant.
- Accroche (image de Gemini envoyée à 22 h 02, avec des patins foncés sous les griffes) : la base et deux griffes mordent sur le bord de la bille, avec une ombre d'appui, sans jamais toucher la photo. Quand elle passe devant les PV, une petite plaque de la couleur de la bille garde le chiffre lisible (`gene` dans `dessinerBoule`).
- Goût de l'utilisateur (21 h 23) : son design préféré est le Samouraï, parce qu'il est simple. Peu de pièces, grosses et lisses, couleurs franches, silhouette reconnaissable.
- Rayon en couches : aura prune, gaine magenta, ondes qui défilent, cœur blanc effilé, éclair de bouche, décharge à l'impact (murs, entrée et sortie de chaque ennemi traversé) orientée selon la surface. Il passe sous les billes. Renvoyé par un Miroir, il devient bleu glace.
- Affichage seulement : trajectoire, zone touchée, dégâts et rotation n'ont pas changé. Au niveau 3, les deux rayons sont dessinés 16 % plus fins pour garder l'arène lisible.
- Dessin : `blast.js` (`rayon`, `impact`, `blaster`, `THEMES`, `reglages`), textures peintes une seule fois ; images : `sprites/blast/` ; découpe : outils/bvb_blast_pieces.py.
- Niveau 2 (image de Gemini envoyée à 22 h 07) : plus costaud, avec deux ailerons ; ses touches dorées prennent la couleur du joueur (demandé). Décision prise seul : le niveau 3 utilise aussi ce blaster, en double, pour ne pas revenir en arrière.
- Tailles (demandé à 23 h 02) : blaster agrandi de 15 % au niveau 1 et de 25 % au niveau 2 (`tailles` dans les réglages de `blast.js`) ; le vaisseau du niveau 3 ne change pas.
- Niveau 3 (idée de l'utilisateur, image de Gemini envoyée à 22 h 18) : la bille devient un vaisseau, deux canons reliés par une armature qui en fait le tour, sans cacher la photo. Contours enlevés, or et pierres à la couleur du joueur. Décisions prises seul : canons raccourcis d'environ un quart, et côté gauche identique au côté droit. Remplace les deux blasters du niveau 2. Affichage seulement : ni la zone de contact ni les dégâts ne changent.

# Trou noir : la galaxie (26 décembre, 20 h 33, image de Gemini et cahier des charges de l'utilisateur)

- Refait : une galaxie en spirale, calculée en direct par la carte graphique (`trou.js`, un seul canvas WebGL caché), posée sous les billes. Rien ne passe devant la photo ni les PV.
- Anneau doré pour tout le monde ; les grands bras et l'intérieur de l'explosion prennent la couleur du joueur (demandé à 20 h 35).
- Au repos : petite galaxie au ras de la bille, qui grossit quand l'aspiration approche. Aspiration : elle s'ouvre en grand, plus grande à chaque niveau. Niveau 3 : elle s'écrase dans la bille puis explose en onde dorée, à la vraie portée de l'explosion.
- Pendant l'aspiration, il tourne 40 % plus vite qu'au début (demandé le 27 décembre à 14 h 05 ; `actif` dans les réglages de `trou.js`).
- Secours : sans WebGL, ou sous 25 images par seconde, on passe tout seul à une image qui tourne (`sprites/trou/galaxie.webp`, préparée par `outils/bvb_trou_pieces.py`).
- Affichage seulement : règles et dégâts inchangés. Reste à vérifier : la fluidité sur un vrai téléphone.

# Nouveaux rangs des pouvoirs (27 décembre, 22 h 25, tier list de l'utilisateur)
- Argent (10) : Bombe, Ballon, Canon, Épée volante, Tourelle, Œil infernal, Balle puante, Parasite, Miroir, Pics de poison.
- Or (10) : Batte, Dragon de feu, Dragon de glace, Blast, Champ de force, Trou noir, Pendule du chaos, Électricité, Spiderman, Tête chercheuse.
- Prismatique (5) : Ange, Chronomancien, Roi, Samouraï, Prisonnier.
- **Retirés** (`retiree: true`, plus proposés nulle part ; le code reste pour les anciennes parties) : Taureau, Onde de choc (supprimés), Poséidon (mis de côté, à décider plus tard). Passifs inchangés.
- Base : `supabase/91_ball_vs_ball_reclassement.sql`. Les forces de l'équilibrage n'ont pas encore été adaptées aux nouveaux rangs.

# Passifs invisibles (27 décembre, 22 h 29, demandé)
- Les passifs **Argent et Or** n'ont plus aucun dessin, texte, son ni lueur de niveau (`cachee` dans ball-vs-ball.js) ; leurs effets ne changent pas. Les Prismatiques (Écho, Dernier souffle, Démesure, Crescendo, Bouclier bulle) gardent le leur.
- Restent visibles, car c'est la bille elle-même ou des dégâts : la taille de Géante et Mini, les chiffres de dégâts et de soin, l'explosion d'Explosion finale (choix fait seul : sinon on perd des PV sans comprendre).
- Le code des anciens dessins est gardé : si un passif passe Prismatique dans cartes.js, son dessin revient tout seul.

# Passifs : Prolongation, Bulle en Or, plus d'Explosion finale (27 décembre, 22 h 38, demandé)
- **Explosion finale** retirée (`retiree`, code gardé pour les anciennes parties). C'était la cause principale des égalités.
- **Bouclier bulle** passe en Or (son dessin reste visible, voir plus haut).
- **Prolongation** (id `prolonge`, Prismatique, nouveau) : la durée du pouvoir est multipliée par 1,4 / 1,6 / 1,8 (`DUREE_DE` et `long` dans simulation.js). Pouvoirs sans durée (`SANS_DUREE` : Bombe, Canon, Épée, Tourelle, Batte, Pendule, Spiderman, Tête chercheuse, Roi, et Prisonnier niveau 1) : dégâts multipliés à la place (choix fait seul, comme Démesure).
- Dessin provisoire : un petit sablier qui tourne autour de la bille. Base : `supabase/92_ball_vs_ball_prolongation.sql`.

# Vitesse = dégâts, taille = résistance (27 décembre, 22 h 49, idée de l'utilisateur)
- **Élan** : le choc fait 5 dégâts à vitesse normale, puis plus la bille va vite, plus il fait mal (Mini 5,8 ; Turbo 6,5 ; Rebond explosif 8, plafond). Jamais moins de 5. Valable pour tout ce qui accélère une bille (brûlure, cadran…), sauf le Ballon qui se vide.
- **Carrure** : une bille plus grosse prend moins de dégâts de toute sorte (Géante −15, −18, −20 %), une plus petite en prend plus (Mini +10, +12, +14 %). Le Ballon gonflé ne compte pas.
- À régler demain, mesuré contre le même pouvoir sans passif (niveau 1, avant → après) : Turbo 60 → 88 %, Rebond explosif 62 → 94 %, Géante 56 → 82 %, Mini 34 → 35 %.
- Petits bonus de dégâts de niveau 3 de Turbo, Mini et Rebond explosif retirés (doublon). Réglages : `ELAN` et `CARRURE` dans simulation.js.

# Second équilibrage du 1 contre 1 (29 décembre, 9 h, validé par l'utilisateur)

- Règles demandées : chaque pouvoir et passif entre 40 et 60 % de victoires ; un duel jamais au-dessus de 85 % ; Argent niveau 3 = Or niveau 2 = Prismatique niveau 1 ; les dégâts d'un pouvoir ne baissent jamais d'un niveau à l'autre.
- Chaque pouvoir a ses propres dégâts de choc, de 2 à 6 (`REGLES[id].choc`, `chocDe`).
- Bombe : vise là où l'ennemi va passer (12, 15, 15 dégâts). Chrono : cadran le plus proche de l'ennemi entre 2 essais.
- Mesuré avant la mise en ligne : pouvoirs de 42 à 59 %, passifs de 41 à 58 % (Prolongation baissée ensuite, à remesurer) ; durée médiane 40 s en manche 1, 30 s en manche 5.
- À surveiller : Ballon 61 % en BO5 avec passifs ; Glace contre Feu au niveau 3, 86 %.

# Grand équilibrage du 1 contre 1 (28 décembre, 20 h 12, demandé et validé par l'utilisateur)

Ses règles : chaque pouvoir entre 45 et 55 % de victoires contre ceux de son rang (au même niveau, sans passif), jamais plus de 85 % dans un duel, et **Argent niveau 3 = Or niveau 2 = Prismatique niveau 1**. Passifs : entre 40 et 60 % en vraie partie. Mesuré : pouvoirs 45 à 55 %, pire duel 84 %, passifs 41 à 61 % (sur 11 000 combats de parties en 5 manches).
- **Les chiffres de `REGLES` sont les vrais** : les coefficients `force` et `forceNiv` ont disparu pour les pouvoirs du jeu (ils restent acceptés, et servent encore aux pouvoirs retirés).
- **Champ de force** : toujours allumé (idée de l'utilisateur). **Spiderman** : chaque mur touché fait un fil, chaque fil fait ses propres dégâts (idée de l'utilisateur) ; 6 fils au maximum, 8 aux niveaux 2 et 3.
- **Miroir** : miroir complet plus court, le toucher fait plus mal ; un Ballon qui se vide passe à moitié. **Batte** : 60 % des missiles passent à travers.
- **Passifs** : Lourde et Glu donnent des dégâts, Stabilisateur et Sang-froid de la résistance, Mini des PV ; Opportuniste marche aussi pendant 2 s après un coup de ton pouvoir ; Écho fait baisser les dégâts du pouvoir.
- **Effet de remplacement** quand un passif ne sert à rien avec un pouvoir (Recharge, Crescendo, Écho, Démesure, Prolongation) : le pouvoir fait plus de dégâts (voir `P` dans `simulation.js`).
- **Reste à faire** : 3 et 4 joueurs ; les combats de la manche 5 sont trop courts (27 s pour un objectif de 30 à 40 s).

# Aimant, le 60ᵉ passif (28 décembre, 11 h 44, choisi par l'utilisateur)
- Or : la bille tourne doucement vers l'ennemi le plus proche (50 % de chocs en plus). Sans bonus, il gagnait 46 % (un choc blesse autant les deux) : ajouté seul, +1 dégât par choc. Total : 25 Argent, 23 Or, 12 Prismatiques. Migration 94.

# Plus tard, en option : quêtes et BO7 (28 décembre, 11 h 41, décidé avec l'utilisateur)
- Pour l'instant, on équilibre seulement le mode Classique : 1 pouvoir + 2 passifs à la manche 1, BO5. D'abord le 1 contre 1, ensuite 3 et 4 joueurs (PV, vitesse de recharge, et au besoin un chiffre à part pour quelques cartes).
- **Quêtes** : à la manche 1, la quête remplacerait le 2ᵉ passif. Un objectif sur toute la partie, sans niveau, visible par tous, et un gros bonus une fois réussie, faisable vers la manche 3 ; des quêtes aussi pour celui qui perd. Exemples : Bélier (chocs), Artilleur (dégâts du pouvoir), Survivant, Revanche, Encaisseur, 2 passifs du même rang, pouvoir amélioré une fois.
- **BO7** : seulement à 2 joueurs, pour éviter les 3 à 0 ; manche 6 un passif, manche 7 une amélioration.

# 11 passifs qui grandissent ou changent d'une manche à l'autre (28 décembre, choisis par l'utilisateur)
- Refusés : Kilométrage, Cicatrices, Trophées, Dévoreur. Gardés : Entraînement, Cœur d'acier, Rancune, Collectionneur, Transmutation (Argent) ; Croissance, Moissonneur, Quête (Or) ; Évolution, Métamorphose, Boîte de Pandore (Prismatique). Total : 59 passifs.
- Le serveur garde un compteur par joueur (`cumuls`), que le combat lit au départ (`grandir`) et renvoie à la fin (`SIM.compte`, action `fin`). `bvb_transformer` change les cartes au début du combat, une fois par manche. Migration 93 (elle ajoute aussi les 23 autres passifs) ; testée sur 3 parties complètes annulées.
- Proposés seulement en Classique, manches 1 et 2, pour ceux qui ont besoin de temps (`bvb_interdits`) ; tout est proposé en mode test.
- Chiffres changés par rapport à la proposition, car un combat compte environ 9 chocs : Cœur d'acier 1 PV par choc (au lieu de 1 pour 5), Quête 20 chocs (au lieu de 30), Moissonneur 1,5 % par coup, 60 % au plus (au lieu de 0,5 %). La Boîte de Pandore se transforme aussi elle-même.
- Mesuré contre le même pouvoir sans passif, manches 1, 3 et 5 : Entraînement 66, 77, 82 % ; Rancune 46, 72, 78 ; Cœur d'acier 73, 90, 97 ; Croissance 80, 90, 97 ; Moissonneur 60, 78, 85 ; Quête 46, 85, 87 ; Collectionneur 69 (seul). Cœur d'acier et Croissance sont sans doute trop forts à la fin.
- Au début du combat, ce qui a changé pour soi s'écrit 3 s en haut du terrain (`annoncesDebut`).

# 23 nouveaux passifs (28 décembre, choisis par l'utilisateur)
- On retombait trop souvent sur les mêmes : on passe de 25 à 48 passifs. Refusés par l'utilisateur : Satellites, Vengeance, Deuxième pouvoir.
- Argent : Départ canon, Bien réveillé, Achèvement, Tueur de géants, Opportuniste, Sursaut, Plan d'évasion, Repousseur, Mur douillet, Déjà prêt. Or : Puissance, Jamais deux sans trois, Coup de jus, Brise-armure, Rétrécisseur, Boule de neige, Élan, Pacte de sang, Douleur différée. Prismatique : Forme finale, Poupée russe, Intouchable, Copieur.
- **Poupée russe** : elle revient avec 15 PV, sans pouvoir ni passif (demandé), et ce qu'elle avait posé disparaît. Elle renaît à la fin du pas (`renaitre`), jamais au milieu d'un coup.
- Choix faits seul : un pouvoir permanent (épée, batte, Pendule, Œil, chaînes) n'a pas de recharge, donc Déjà prêt, Coup de jus et Intouchable lui donnent autre chose, écrit sur la carte ; Intouchable marche au plus une fois toutes les 5 s ; Copieur prend un passif Argent si personne n'en a.
- **Règle demandée : un passif n'a de dessin que si on en a absolument besoin** (`PASSIFS_VISIBLES`). Visibles : Forme finale (aucun dessin sur la bille, demandé : elle grossit et « FORME FINALE » s'écrit une fois), Poupée russe (la bille éclate et devient petite), Dernier souffle et Intouchable (halo blanc pendant l'invincibilité), Bouclier bulle. Invisibles : Écho, Crescendo, Démesure, Prolongation (sablier retiré) et Copieur, qui écrit juste au début ce qu'il a copié. Les passifs ne donnent plus non plus la lueur des niveaux 2 et 3.
- Mesuré, niveau 1, contre le même pouvoir sans passif (les anciens passifs sont vers 80 %) : trop faibles Repousseur 49 %, Copieur 53 % (l'adversaire avait un passif de son côté), Opportuniste 57 %, Pacte 63 %, Déjà prêt 63 % ; les plus forts Boule de neige 89 %, Élan 88 %.
- Base : migration 93.

# Chiffre des PV plus gros (28 décembre)
- La pastille du bas a été remontée, puis **remise comme avant** (11 h 22, demande de l'utilisateur) : seule la taille du chiffre change (`POLICE_PV`, `MILIEU_PV`). **Taille choisie par l'utilisateur : 19, hauteur +0,5** (21 à 2 chiffres, 21,5 à 1 chiffre). Prisonnier : quand une attache passe en bas, les PV sont redessinés par-dessus, sur une petite plaque.

# Des coups plus rares mais plus forts (28 décembre, 1 h 23, validé par l'utilisateur)
- Constat : la vitesse des billes est la même que dans le jeu Roblox comparé (0,66 terrain par seconde), mais il se passait trop de choses. À 4 joueurs : 5,5 chiffres de dégâts par seconde en manche 1, maintenant 3,8 ; en manche 5, de 7,4 à 4,7 ; à 2 joueurs, de 1,6 à 1,1.
- Presque tous les pouvoirs frappent moins souvent et plus fort, à dégâts par seconde à peu près égaux (mesuré pouvoir par pouvoir, niveaux 1, 2, 3). Pas touchés : Épée, Batte, Trou noir, Ballon, Miroir. Le Pendule garde presque ses dégâts d'avant (4 à 10) : il ne touchait déjà pas souvent, seul le deuxième pendule du niveau 3 se calme.
- Poison, brûlure, parasites, saignement, balle puante : ils s'additionnent et tombent en un seul chiffre toutes les 2 s (`TOUS_DOT`, `goutte`). Pics et Parasite font environ 20 % de dégâts de plus qu'avant (ils perdaient leurs dernières secondes) ; ils étaient faibles.
- À 3 joueurs, les pouvoirs se rechargent 25 % plus lentement, à 4, 50 % (`rythmeDe`, `b.lent`). Cela vaut aussi pour l'épée, la batte et les chaînes, qui tournent moins vite.
- Mini temps d'arrêt (`ARRET`) : 0,06 s sur un coup de 9 ou plus (au plus un toutes les 0,9 s), 0,14 s sur une élimination. Il est dans la simulation : tous les écrans se figent pareil. Pas pour le Samouraï, qui a déjà les siens.
- Effets rangés par importance (`GROS`, `discret`, `fx.densite`) : un petit coup a moins de particules et presque pas de secousse, encore moins à 3 et 4 joueurs ; un coup de 9 ou plus a un gros chiffre doré et un cercle.

# PV de départ selon le nombre de joueurs (28 décembre, 0 h 13, validé par l'utilisateur)
- 2 joueurs : 100 PV ; **3 joueurs : 125 ; 4 joueurs : 150** (`pvDepart` dans simulation.js). Durée médiane mesurée, manche 1 puis 5 : 3 joueurs 27 s et 23 s, 4 joueurs 26 s et 22 s. À remonter après l'équilibrage si c'est encore court.

# Objectif de durée pour l'équilibrage (27 décembre, 23 h 59, demande de l'utilisateur)
- **Un combat doit durer entre 30 et 40 s ; minimum 20 s, maximum 50 s, « si on peut ».**
- Mesuré avant équilibrage, en 1 contre 1 : médiane 32 s en manche 1, 25 s en manche 5 ; 3 joueurs 22 s, 4 joueurs 18 s (manche 1). Sous 15 s : 2 % en manche 1, 10 % en manche 5, surtout avec Rebond explosif et Turbo.
- Pistes, pas encore validées : baisser Rebond et Turbo, plus de PV au fil des manches et à 3-4 joueurs, mort subite plus forte après 40 s.

# Plus jamais d'égalité (27 décembre, 23 h 12, règle de l'utilisateur)
- Si les dernières billes meurent au même instant, on compare leurs PV finaux, même négatifs : la plus haute gagne (0 bat −5). À PV égaux : celle qui a fait le plus de dégâts, puis le hasard de la graine (choix fait seul). `departager` dans simulation.js ; à l'écran, « DE JUSTESSE ! » et les PV finaux.
- À 3 joueurs et plus, les billes mortes au même instant sont aussi classées par PV finaux. Le serveur garde sa règle de manche rejouée, qui ne sert plus que si un combat dépasse 5 minutes.
- **Bouclier bulle** reste visible bien qu'il soit en Or (seule exception aux passifs invisibles, demandée).

# Mort subite (27 décembre, 22 h 01, chapitre 4)
- À 40 s, tous les dégâts montent de 20 %, puis encore de 20 % toutes les 5 s (`SUBITE` dans simulation.js). Annonce « MORT SUBITE ! », bord rouge qui bat comme un cœur, battements de cœur, rappel « Dégâts +40 % ».
- À partir de 45 s, les billes tournent aussi un peu vers l'ennemi le plus proche, de plus en plus (choix fait seul) : les combats sans fin venaient de billes qui ne se croisaient jamais.
- Pas en mode test, ni dans le simulateur, ni face à la cible (demandé). Les outils d'équilibrage, eux, l'ont : ils simulent de vraies parties.
- Mesuré avant : 27 % des duels de manche 1 dépassent 40 s (médiane 33 s, le plus long 295 s), 2 à 4 % à 3 ou 4 joueurs.

# Les deux dragons (27 décembre, 19 h 04 à 19 h 50, idée de l'utilisateur)
- Le Pyromane devient le **Dragon de feu** (id `feu`, passe en Or) et Glace devient le **Dragon de glace** (id `glace`, Or). Les anciennes règles sont retirées. La bille est le dragon : ailes, cornes et queue autour d'elle.
- Feu : toutes les 5 s, un souffle (cône) sur l'ennemi le plus proche, qui le met en feu ; le mur atteint par le souffle brûle 4 s. Niveau 2 : souffle plus long, le feu s'étale le long du mur, 6 s. Niveau 3 : le mur en feu explose et renvoie l'ennemi vers le milieu.
- Demandé à 20 h 06 : pendant qu'il vise (0,7 s) et crache (1,1 s), le dragon de feu **est arrêté**, comme l'Ange, puis il repart dans la même direction. La zone de feu ne tourne plus une fois lancée (choix fait seul). Le gameplay d'abord, le dessin ensuite.
- Demandé à 20 h 17 : avant le souffle, la zone qui va brûler s'affiche en pointillés, comme la visée de l'Ange, et se remplit jusqu'au départ du feu. Visée passée de 0,5 à 0,7 s pour qu'on ait le temps de la voir.
- Demandé à 20 h 21 : le souffle devient une **salve** (0,45 s au lieu de 1,1 s) : un seul coup, plus fort, et le feu file vers le bout de la zone.
- Feu refait à 20 h 39 (cahier des charges de l'utilisateur) : tout est dans `feu.js`. Avant le tir, plus de pointillés : des braises aspirées vers la gueule et le sol qui rougeoie. Souffle blanc → jaune → orange → rouge → fumée, étincelles et braises (réserve fixe de 320), lumière au sol et sur les billes proches, caméra qui tremble. Murs : foyer blanc-jaune au bord, langues vers l'intérieur, montée progressive, reflet sur le métal. Règles et zones de dégâts inchangées ; le feu reste visible environ 0,35 s après la fin des dégâts.
- 20 h 55 puis 21 h 03 : le rendu WebGL ne tournait pas chez l'utilisateur, puis des films calculés d'avance ont été jugés trop lourds et trop réalistes. Version finale **cartoon**, peinte en Canvas 2D dans `feu.js` : quatre formes emboîtées (rouge, orange, or, cœur blanc) aux bords nets, gouttes et losanges en guise d'étincelles, halo au sol, boule de charge devant la gueule. Murs : grandes et petites flammes alternées tous les 27, allumées une par une du milieu vers les bouts, foyer blanc-jaune collé au bord. Ni image à charger, ni carte graphique, pas de fumée.
- Demandé à 21 h 16 : au niveau 2 (et 3), les deux souffles font un **arc deux fois plus large** (`ouvre` : 0,3 puis 0,62 de chaque côté, soit 34° puis 71°).
- Demandé à 21 h 17 : au **niveau 3**, le souffle dure **3 s** ; le dragon ne s'arrête plus et suit l'ennemi tout du long (4 radians par seconde). Choix faits seul : un coup toutes les 0,5 s, moins fort (environ 1 pour le feu, 1,5 pour la glace), recharge de 6,5 s ; la glace ne gèle qu'une fois par souffle, ensuite elle ralentit. Les murs du niveau 3 (explosion, prise dans la glace) sont gardés.
- Glace, refait à 20 h 29 (« souffle de glace aussi ») : même souffle que le feu (il s'arrête, zone en pointillés, salve de 0,45 s, toutes les 5 s), mais l'ennemi touché est **gelé** 1 s puis ralenti 2 s, et le mur atteint gèle 6 s. Il ne gèle plus les murs en les touchant. Niveau 2 : portée plus longue, pics solides de 24 unités, 8 s. Niveau 3 : l'ennemi reste pris 0,9 s dans la glace du mur.
- Choix faits seul : les murs et le souffle sont sous les billes ; une bille en feu garde ses +25 % de vitesse (ancienne règle) ; le miroir et les gardes n'arrêtent pas le souffle.
- Force de départ : environ 45 à 65 % de victoires contre dix pouvoirs Argent et Or, à régler plus tard.
- Dessin **provisoire** : `dragon.js` (peint en code). En attente : la planche de Gemini. Base : `supabase/90_ball_vs_ball_dragons.sql`.

# Prisonnier, nouveau pouvoir Prismatique (27 décembre, 14 h 35, idée de l'utilisateur)

- Deux chaînes souples attachées à la bille tournent autour d'elle (un tour en 2 s environ) et traînent derrière comme des fouets. Elles frappent ce qu'elles touchent et le repoussent. Niveaux 2 et 3 : identiques au niveau 1, il les définira plus tard.
- Règles : `REGLES.prisonnier`, `chaine` (la forme, lue aussi par le dessin) et `majPrisonnier` ; dessin : `prisonnier.js`, sous les billes. Serveur : `supabase/88_ball_vs_ball_prisonnier.sql`. Il y a donc 6 pouvoirs Prismatiques.
- Décisions prises seul (à valider) : 5 dégâts par coup, au plus un coup toutes les 0,5 s par chaîne (chiffres de départ) ; mêmes effets des passifs que l'Épée volante.
- Demandé à 14 h 44 : plus rien au bout, maillons plus petits et deux fois plus nombreux (14), même longueur ; la couleur du joueur est sur l'anneau d'attache, contre la bille.
- Dessin final de Gemini (27/12, 15 h) : `sprites/prisonnier/`, découpé par `outils/bvb_prisonnier_pieces.py`. L'or et le rouge prennent la couleur du joueur ; le dernier maillon est cassé ; la pince sort à moitié de sous la bille. Règles inchangées.
- Demandé à 15 h 06 : chaîne 10 % plus grande (maillons, longueur, pince) et rotation 20 % plus rapide (3 → 3,6).
- Corrigé à 15 h 30 : les maillons de côté passent par-dessus les autres (avec une ombre au croisement), sinon la chaîne avait l'air coupée.
- Dessin de 3 quarts (validé à 15 h 39, version C) : `outils/bvb_prisonnier_pieces.py` découpe la nouvelle planche ; les maillons sont dessinés en trois passes pour se tenir vraiment. 10 maillons 40 % plus gros au lieu de 14, même longueur ; cercle de 28 maillons. La pince, elle, est bien à plat (demandé à 15 h 43) : elle est collée à la bille.
- Demandé à 16 h 12 : zone 15 % plus petite (rayon 85) et maillons du cercle 25 % plus petits (32 maillons).
- Niveau 2 : la **cellule** (règle refaite à 15 h 50). Toutes les 8 s, un cercle de chaînes s'ouvre au hasard sur la carte (graine), si possible pas sur une bille. Vide, on entre librement ; le premier ennemi qui entre est enfermé 2,5 s, 1 dégât par rebond (au plus un toutes les 0,35 s). Fermée, c'est un mur pour toutes les autres billes, Prisonnier compris. Choix faits seul : vide, elle disparaît après 5 s ; le Prisonnier peut traverser une cellule ouverte sans être pris ; une bille à cheval est repoussée dehors ; les tirs passent ; un ennemi emporté ou téléporté s'évade. Règles : `REGLES.prisonnier.cellule`, `majCellules`, `murCellule`.
- Niveau 3 (demandé à 16 h 18) : la bille enfermée est **enchaînée** (chaînes et cadenas dessus), sans pouvoir ni passifs jusqu'à ce que la prison éclate. Choix faits seul : ce qu'elle a déjà lancé ou posé reste dans l'arène, mais ses tourelles et ses cadrans s'arrêtent ; un effet en cours (laser, harpon, trou noir…) est coupé net ; sa taille et ses PV max ne changent pas. Règles : `enchainer`, `dechainer`. Dessin de Gemini (16 h 32) : `lien0` à `lien3.webp`, assemblés par `outils/bvb_enchaine_pieces.py`, le rouge à la couleur du Prisonnier.
- Demandé à 16 h 51 : après la prison, la bille reste cadenassée jusqu'à ce qu'elle passe sur sa **clé** (posée au hasard, à plus de 200 d'elle, anneau à sa couleur) ; au bout de 5 s, le cadenas casse tout seul. Seule la bille enchaînée peut la prendre ; si le Prisonnier meurt, elle est libérée. Chaînes : 10, 11 puis 12 maillons aux niveaux 1, 2, 3. Équilibrage remis à plus tard (demandé). Clé dessinée par Gemini (17 h 01), découpée par `outils/bvb_prisonnier_pieces.py`. L'accroche de base reste aux trois niveaux (demandé à 17 h 18 ; les accroches renforcées des niveaux 2 et 3 sont dans l'historique, commit 5f1f6c0). Règles : `REGLES.prisonnier.cle`, `majCle`.
- Accroche finale (image de Gemini, 27/12 à 19 h 35) : une **plaque d'acier** courbée sur le bord de la bille, un anneau et une chape à la couleur du joueur. Découpe : `outils/bvb_prisonnier_plaque.py` (`attache0-3` : l'accroche entière, sous les billes ; `plaque0-3` : la partie qui mord sur la bille, par-dessus, avec un creux sombre autour). Le premier maillon passe vraiment autour de l'axe de la chape. Même accroche aux trois niveaux, règles inchangées. La grande plaque vissée de 19 h 10 (commit 1e894b6) n'avait pas plu.

# Épée volante, nouveau pouvoir Or (26 décembre, 20 h 48, idée de l'utilisateur, façon A du croquis)

- Une épée lévite et tourne à vitesse régulière autour de la bille (un tour en 1,75 s environ), la pointe vers l'extérieur. Elle coupe une fois à chaque passage et pousse l'ennemi. Niveau 2 : plus longue et plus large. Niveau 3 : deux grandes épées face à face, qui brillent.
- Règles : `REGLES.epee`, `majEpee` ; dessin : `epee.js` (peint une fois par couleur et par niveau, toujours sous les billes). Serveur : `supabase/87_ball_vs_ball_epee_volante.sql`. Il y a donc 11 pouvoirs Or.
- Décisions prises seul (à valider) : le nom ; 10, 10 et 6 dégâts par coup (chiffres de départ, pas un équilibrage) ; Démesure l'agrandit ; Recharge rapide et Crescendo la font tourner plus vite ; Écho redonne 40 % du coup.
- Agrandies de 20 % à tous les niveaux (demandé à 21 h 38) : le dessin et la portée ensemble. Elle gagne plus souvent qu'avant (environ 67, 75 et 85 % contre Canon, Tourelle et Spiderman) ; dégâts inchangés, à voir à l'équilibrage.
- Dessin : trois épées de Gemini (image à fond transparent envoyée à 21 h 34), une par niveau, sans contour ; le rouge prend la couleur du joueur (`outils/bvb_epee_pieces.py`).

# Bouton « Pouvoirs Prismatiques » (25 décembre, 20 h 50, demandé par l'utilisateur)

- Dans le salon (et sur l'écran de fin, avant de rejouer), l'hôte autorisé peut imposer le Prismatique au tour des pouvoirs, pour tous les joueurs. Les passifs restent au hasard. Le reroll du pouvoir reste en Prismatique (2 cartes, il n'y en a que 5).
- Visible seulement sur son compte : colonne `tirage` de `bvb_acces_maintenance`, vérifiée par le serveur (action `tirage`, colonne `bvb_parties.rang_force`). Le réglage dure tant qu'on reste dans la partie, et s'annule si l'hôte la quitte.
- Masqué en mode test, qui propose déjà toutes les cartes. Migration : `supabase/86_ball_vs_ball_pouvoirs_prismatiques.sql`.

# Simulateur 1 contre 1 (demandé le 23 décembre, 19 h 47)

- On choisit le pouvoir, les 2 passifs et les niveaux des DEUX billes, puis elles s'affrontent comme dans une vraie partie (vrais PV, dégâts, un gagnant). Changer une carte remet les billes au départ et attend : le combat ne part qu'avec « Prêt, lancer le combat » ou Espace (demandé, 19 h 57).
- Deux entrées : le bouton « Simulation » de l'accueil (partie locale, `p.local`, sans code ni serveur), et le mode test à deux billes (au choix des cartes et sous l'arène). L'option « Cible » garde les PV infinis ; contre elle, son propre niveau change toujours en direct.
- « Simuler 100 combats » (demandé, 20 h 04) : pourcentage de victoires, égalités, durée et PV restants, calculés dans des Workers avec `SIM.simuler` ; les billes échangent leurs côtés un combat sur deux ; recliquer en ajoute 100.
- Tout est local à l'écran (`adapterDuel`, `preparerDuel`, `lancerDuel` dans `ball-vs-ball.js`) : aucun appel au serveur, aucune migration. Les choix sont retenus dans le navigateur (`bvb_simulation`). Avec 3 ou 4 billes, le mode test en ligne reste comme avant.
- De 2 à 4 joueurs et vitesse ×2 (demandé, 25 décembre, 2 h 04) : « Ajouter un joueur » et « Retirer » dans la partie locale ; chaque adversaire a ses cartes et ses niveaux (`duo.local.advs`). La cible aux PV infinis n'existe qu'à deux billes. Les 100 combats marchent aussi à 3 ou 4, les billes changeant de place à chaque combat. Le ×2 est proposé partout où il y avait déjà le ralenti.

# Pics de poison en sprites (mis en ligne pour test)

- `pics.js` + `sprites/pics/` : niveau 1 = 3 pointes ; niveau 2 = couronne de ronces à 4 pointes ; niveau 3 = la même + 4 grands cristaux. Pic de mur en cristal, avec un socle à la couleur du joueur. La bille reste celle du jeu. L'ancien dessin sert de secours si les images ne se chargent pas.
- Outil de découpe : `outils/bvb_pics_sprites.py` (dessins sur fond magenta). Règles et zone de contact inchangées.

# Map 1 : chambre d'essai (rendu de l'arène)

## Fait
- `arene.js` : `BVB.arenaRenderer` (cache statique hors écran, refait seulement si la taille du canvas ou le nombre de joueurs change ; impacts des murs dans un tampon fixe par combat) et `BVB.mapThemes` (une map = palette + épaisseur de mur + couches + réaction des murs ; une image de décor peut s'ajouter pour une map hybride).
- Map 1 d'après la référence : sol béton clair, sous-grille 16 et grille 80, cadre de mesure gradué, cadre en pointillés, équerres, axes rouge / bleu, cible concentrique ; mur biseauté en profondeur (rebord, faces, joints, fentes, plaques, rayures, rainure) avec accents lumineux des camps qui restent dans le mur ; flash et ondes sur le segment de mur touché.
- Le mur est dessiné autour du terrain (32 unités de chaque côté) : le terrain reste 0…640, les billes rebondissent au pied du mur ; la vue et les clics de placement en tiennent compte. Simulation et serveur : inchangés.

## Décisions prises en attendant (à valider)
- Arène carrée gardée (mobile, équilibrage, zones du serveur) ; une arène rectangulaire serait une map à part.
- Le terrain occupe environ 91 % du canvas (le reste est le mur).
- Les accents suivent les zones de départ : rouge / bleu à 2 ; à 3, rouge à gauche, bleu au milieu (plaques centrales), vert à droite ; à 4, une couleur par quart.
- Version affichée : bleu nuit (thème `test`), validée à la place de la claire ; les effets additifs y gardent leurs couleurs. La palette claire reste dans le thème `test_clair`, non affichée.

# L'Ange en sprites

## Fait
- Les 6 dessins de l'Ange (N1, N2, N3 deux anneaux / droit / gauche / aucun) découpés en pièces dans `sprites/ange/` : ailes (une par pièce, racine prolongée sous la bille), auréole, œil, anneau gauche, anneau droit, et `pieces.json` (points d'attache, échelle). Ni la bille ni le portrait ne sont gardés : le jeu dessine toujours sa propre bille, sa photo et ses PV.
- Outil de découpe : `outils/bvb_ange_sprites.py` (à relancer si les dessins changent ; les originaux ne sont pas dans le dépôt).
- `ange.js` : chargement des pièces, dessin et animations (flottement, inclinaison selon la vitesse, battement d'ailes plus vif en mouvement, sursaut au choc, flash, petit tremblement, écrasement commun avec la bille, clignement, regard vers la cible, éclats dorés quand un anneau est touché, se brise ou revient).
- Si les pièces ne sont pas encore chargées (ou ne se chargent pas), l'ancien dessin reste affiché.
- La simulation n'a pas bougé (hitbox 1,5 rayon tant qu'un anneau tient, PV des anneaux, retour après 10 s) : `verif` 300 combats OK.

- Rayon du niveau 1 refait en couches dans `rayon-ange.js` : charge (ligne guide, boule d'énergie, particules qui convergent), tir (halo additif, gaine dorée, filaments, stries de vitesse, cœur blanc fin, épaisseur qui respire), flash et gerbe d'étincelles au bout du rayon et à l'entrée dans chaque bille touchée, onde de choc au départ, recul de l'Ange (dans `ange.js`). Collision, portée et rebonds sur les Miroirs : inchangés (segments de la simulation).
- Rien ne passe sur la photo ni sur les PV de l'Ange, même un rayon renvoyé par un Miroir (il s'arrête à sa surface).

## Décisions prises en attendant (à valider)
- Le rayon de l'Ange passe toujours par-dessus les billes qu'il traverse (comme avant) : il les touche toutes, la simulation ne l'arrête pas à la première.
- Pas de passage visuel au niveau 2 quand les anneaux tombent : la carte reste au niveau 3, donc l'Ange garde ses 4 ailes et ses 4 yeux.
- Les PV d'un anneau se lisent à sa transparence (plus il est abîmé, plus il pâlit) ; aucun chiffre n'est dessiné dans le sprite.
- Les pupilles sont dans le dessin : le regard ne fait plus qu'un petit décalage de l'œil vers la cible.

# Chapitre 2 : les manches et le draft

## Fait
- **Supabase** (`supabase/81_ball_vs_ball_chapitre2.sql`, appliquée sous le nom `ball_vs_ball_chapitre2`) :
  - nouvelles colonnes de `bvb_parties` : `mode` (`rapide` ou `classique`, `rapide` par défaut), `manche`, `historique`, `rang_choix`, `partis` ;
  - nouveau statut `choix` (l'écran entre deux manches) ;
  - par joueur : `score`, `victoires`, `bonus` (rerolls gagnés en perdant), `rerolls`, `choix_fait`, `dernier_choix` ;
  - nouvelles actions : `mode`, `reroll`, `ameliorer` ; `choisir` sert aussi au nouveau passif des manches 2 et 4 ;
  - `fin` reçoit aussi le classement de la manche et le numéro du combat (un vieux résultat est ignoré) ;
  - `temps` : choix au hasard si le temps est écoulé, et un combat trop long en Classique est une égalité ;
  - les parties déjà commencées restent en Partie rapide et se jouent comme avant ;
  - tout testé dans un bloc qui s'annule : BO5 complet, 4 joueurs aux points, égalités, temps écoulé, abandons, Revanche, Partie rapide.
- **Client** :
  - choix du mode dans le salon (hôte), avec le calendrier des manches ;
  - score de la partie toujours visible en Classique (« Manche 3 · Adam 2 – 1 Bille test 1 », ou les points à 3 joueurs et plus) ;
  - écran entre les manches : le résultat seul pendant 4 s, puis le choix (nouveau passif parmi 3, ou amélioration d'une carte), avec 30 s et l'aperçu de la bille ;
  - bouton reroll au draft et aux manches 2 et 4 ;
  - message « Égalité : on rejoue la manche » au placement ;
  - écran de fin : vainqueur de la partie, score, médailles à plusieurs, et les manches une par une ; la Revanche relance une partie complète ;
  - la simulation note l'instant de chaque élimination (`mortN`) et donne le classement (`classement`), sans changer le combat.
- **Tests** dans le banc d'essai (faux serveur qui reprend la logique de la migration) : un BO5 complet en 1 contre 1, une partie à 4 aux points, sur ordinateur et sur téléphone, avec une capture de chaque écran. Partie rapide et mode test vérifiés aussi.

## Reste à faire
- [ ] Tes réponses aux questions ci-dessous (surtout Explosion finale).
- [ ] Chapitres 3 à 11.

## Valeurs par défaut appliquées (à confirmer)
- Points à 3 joueurs et plus : 1ᵉʳ 3, 2ᵉ 2, 3ᵉ 1, 4ᵉ 0. Les ex æquo (éliminés au même instant) ont les mêmes points.
- Égalité dans une manche (personne ne survit) : la manche est rejouée avec les mêmes cartes, sans nouveau choix. Un combat de plus de 5 minutes aussi.
- Temps pour choisir entre les manches : 30 s (plus 4 s pour lire le résultat). À la fin du temps, choix au hasard.
- Joueur qui quitte une partie Classique : il perd les manches restantes. En 1 contre 1, l'autre gagne la partie ; à plusieurs, les autres continuent, et la manche en cours reprend au placement si un combat était lancé.

## Décisions prises en attendant (à valider)
1. **Reroll bonus du perdant** : si le choix suivant est une amélioration (où un reroll ne sert à rien), il est gardé jusqu'au prochain choix de carte. Les bonus s'additionnent.
2. **Le perdant à 3 joueurs et plus** : le dernier de la manche (tous les ex æquo).
3. **Rerolls en Partie rapide** : oui, 1 par choix de carte, comme en Classique. Pas de reroll en mode test (toutes les cartes sont déjà proposées).
4. **Un reroll** propose 3 autres cartes du même rang, sans celles qu'on voit. S'il n'en reste pas assez (Prismatiques), l'offre est complétée en Or.
5. **Égalité de points à la fin** (3 joueurs et plus) : le plus de manches gagnées l'emporte, sinon c'est une égalité.
6. **Mode par défaut du salon** : Partie rapide (rien ne change pour ceux qui ne touchent à rien).
7. **Mode test en Classique** : aux manches 2 et 4, tous les passifs sont proposés, avec le choix du niveau.
8. **Si plus rien ne peut être amélioré** (tout au niveau 3, possible en mode test), le choix est passé.

## Bonus du vainqueur (demandé, 25 décembre, 16 h 35)
- En Classique, le vainqueur d'une manche fait son choix normal comme tout le monde, puis améliore un passif en plus (pas son pouvoir). Écran « 🏆 Bonus du vainqueur ».
- Serveur : `supabase/84_ball_vs_ball_bonus_vainqueur.sql`. Colonne `bonus_vainqueur`, écrite au lancement si la page envoie `bonus: true` (`optionsLancer`) : les parties déjà lancées gardent l'ancienne règle. Par joueur : `gagnant_manche`, `etape` (« bonus »), `premier_choix`.
- Décisions prises seul (à valider) : le bonus vient après le choix normal, donc le nouveau passif peut être amélioré tout de suite ; aux manches 3 et 5, on peut améliorer deux fois le même passif ; au moins 15 s pour le bonus ; temps écoulé = passif au hasard ; rien si tous ses passifs sont au niveau 3 ; à 3 ou 4, seul le 1ᵉʳ l'a ; la bille test qui gagne l'a aussi.
- Testé sur une copie locale de la base (60 parties de 2 à 4 joueurs, égalités, temps écoulé, Revanche, ancienne règle), puis en ligne dans un bloc annulé.

## Questions pour toi
1. **Explosion finale et les égalités** : en mourant, l'Explosion tue souvent le dernier adversaire au même instant, donc égalité. En 1 contre 1, cela arrive dans 24 à 42 % des duels avec Explosion finale, contre 2 % sans. Avec « égalité = manche rejouée », un joueur qui a cette carte transforme environ 4 défaites sur 10 en manche rejouée. Dans le test à 4 joueurs, la manche 5 a été rejouée 3 fois de suite. Pistes :
   - (a) garder comme ça ;
   - (b) à égalité, celui qui est mort en dernier gagne : l'Explosion ne sauve plus une manche, mais ne sert alors presque plus en 1 contre 1 ;
   - (c) limiter les manches rejouées (par exemple 2 fois), puis départager aux PV restants juste avant la fin.
2. **Égalité à 3 joueurs et plus** : faut-il vraiment rejouer, ou donner simplement la 1ʳᵉ place aux deux dernières billes ?

# Chapitre 1 : les cartes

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
15. **Chronomancien** : idem, voir la refonte des Prismatiques.
16. **Super Ange (niveau 2)** : pas de jauge, puisque ses rayons sont permanents.
17. **Samouraï** : il se soigne de 60 % des dégâts de saignement qu'il inflige.
18. **Ange au niveau 1** : une seule paire d'ailes vue de face, comme sur l'esquisse ; les ailes ne tournent plus dans le sens du mouvement.
19. **Canon aux niveaux 2 et 3** : les canons fixes sont alignés sur les axes, et sur les diagonales en plus au niveau 3.
20. **Glace au niveau 2** : l'aura gèle au bout de 1,2 s passées dedans, et ce gel utilise la recharge du pouvoir.
21. **Visuels du chapitre 6** : je n'ai pas refait les visuels existants (Parasite, Pyromane, Bombe, Vampire, Turbo), seulement ceux des nouvelles cartes.
22. **Spiderman** : 5 fils au maximum (6 aux niveaux 2 et 3), et un fil ne blesse pas tout près du centre de l'araignée. Sans ça, comme tous les fils partent de sa bille, l'adversaire collé à elle les traversait tous à la fois.
23. **Miroir** : une bille qui touche le miroir prend 4 dégâts de plus ; un projectile ou un laser renvoyé fait 30 % de dégâts en plus.
24. **Chronomancien** : règles remplacées le 25 décembre (horloges au sol, voir la refonte des Prismatiques).
25. **Œil infernal** : le premier coup part dès que le laser s'accroche, et il se recharge 1 s après s'être coupé.
26. **Balle puante** : le poison monte tant qu'on reste dans le nuage, puis retombe quand on en sort.
27. **Trou noir** : la force d'aspiration ne change pas avec l'équilibrage, seuls les dégâts changent.
28. **Passifs** : les chiffres ont été arrondis et réglés à la main, puis par dichotomie pour les niveaux. Au niveau 3, Épines et Lourde gardent le chiffre du niveau 2, et leur bonus (saignement, dégâts au mur) reste petit.
29. **Équilibrage par carte** : chaque pouvoir a une force (`force` et `forceNiv` dans `simulation.js`) qui multiplie tous ses dégâts et ses soins. Les textes des cartes donnent les vrais chiffres après réglage, arrondis.

# Passifs refaits (29 décembre, avis de l'utilisateur passif par passif)
- Un passif est jugé sur ses **bons combos** (55 à 66 %), pas avec un pouvoir au hasard. Jamais de bonus sans rapport avec l'idée de la carte : trop faible, on renforce l'idée.
- **Aucun effet sur un pouvoir permanent** (plus de dégâts à la place) : Écho, Recharge rapide, Crescendo, Prolongation, Intouchable, Déjà prêt, Coup de jus. Démesure ne fait rien s'il n'y a rien à agrandir.
- **Glu** : l'ennemi reste accroché à la bille (`coller`, `suivreColle`, `w.colle`), puis il est ralenti ; pas recollé pendant 1,5 s. **Stabilisateur** : `tient` (poussées) et `glisse` (ralentis, gel, temps), immunisé aux poussées seulement au niveau 3. **Repousseur** : pousse et ralentit, zone plus grande à chaque niveau, sans dégâts. **Sang-froid** : durée −25 / −50 / −75 %, plus d'immunité au poison.
- **Écho** : 1 / 1 / 2 échos, −18 % de dégâts au niveau 1 seulement, recharge 25 % plus longue (`lent`) ; un pouvoir qui dure est prolongé de 90 % (`suite`).
- `PLUSIEURS` ne contient plus de passifs : Aimant, Rebond, Turbo et Pacte n'ont plus de bonus à 3 et 4 joueurs. Chaos +10 % à 4 joueurs.
- À surveiller : Repousseur faible (47 % dans ses meilleurs combos), Aimant et Glu très faibles à 4 joueurs, Stabilisateur contre Chronomancien 84 %, Rebond contre Bombe 85 %, Sang-froid contre Parasite 77 %.

# Mode classé (29 décembre)
- Bouton « 🏅 Classé » sur l'accueil : l'Elo du joueur (pas de rang pour l'instant), ses victoires et défaites, et une partie en Classique (premier à 3) contre un bot. Vue `vue-classe`, code « Classé » dans ball-vs-ball.js.
- Serveur : `supabase/95_ball_vs_ball_classe.sql` (appliquée sous le nom `ball_vs_ball_classe`). Table `bvb_elo`, colonnes `classee` et `elo` de `bvb_parties`, fonction `bvb_classe('etat' | 'lancer')`. `ball_vs_ball` n'a pas changé : l'Elo est compté par un déclencheur quand la partie passe à « finie », ou quand elle est supprimée en cours (défaite).
- Départ à 1000, 32 points en jeu, le bot vaut 1000. Une seule partie classée à la fois : on reprend celle en cours.
- **À faire** : de vrais bots avec un Elo chacun (aujourd'hui il choisit tout au hasard) ; faire vérifier le vainqueur par le serveur (c'est encore l'écran du joueur qui annonce le résultat).

# Choix secrets et écran VS (29 décembre, demandé)
- **Règle : pendant « draft » et « choix », on ne voit d'un adversaire que son avancement** (« 2/3 », « ✅ prêt »). Manche 1 : aucune carte. Ensuite : ses cartes et niveaux de la manche d'avant, et les PV qui vont avec. Tout nouvel affichage d'un adversaire doit passer par `vuDe(p, j)` (ball-vs-ball.js). La simulation et le mode test ne changent pas.
- Serveur : `supabase/96_ball_vs_ball_choix_secrets.sql` (appliquée sous le nom `ball_vs_ball_choix_secrets`). `bvb_parties` est publique : pendant les choix, elle ne contient ni les cartes choisies ni les offres (chaque joueur y porte `cache: true`, et `avance` au draft). Les vraies cartes sont dans `bvb_secrets`, illisible. `ball_vs_ball` et `bvb_voir(code)` rendent à chacun les siennes. **Une fonction SQL qui lit `joueurs` pendant les choix doit passer par `bvb_ouvrir_secret`.**
- Page : `partiel` et `completer` (options de `BG.partieCommune`) redemandent notre partie quand la version publique arrive.
- **Écran VS** (`ouvrirVS`, `fermerVS`, `majVS`, styles `.bvb-vs`) : au passage au placement, 5 s (3 s au départ, trop court pour lire : demandé), une fois par manche. Choc à 0,8 s, pseudos à 1 s, cartes retournées ensuite ; manche 2 et plus, seule la nouveauté (`nouveautes`) se retourne, en dernier. Pas d'écran si on recharge, si on arrive en retard, après une égalité, en simulation ni en mode test. Animations réduites : tout s'affiche d'un coup.
- Le serveur ajoute 5 s au placement quand un écran VS le précède (35 s, `supabase/97`).
- Vérifié : 4 parties simulées avec deux comptes (Classique à 2, à 3, Rapide, classé), 224 contrôles, aucune fuite. Pas encore essayé sur un vrai iPhone.

# Bots du classé (29 décembre, demandé)
- **Honnêtes (demandé)** : mêmes offres, rerolls et PV qu'un joueur, jamais d'avantage. Ils ne connaissent que le pouvoir adverse, à partir de la manche 2. Seule la qualité des décisions change avec l'Elo.
- Un seul cerveau, dans le serveur (`supabase/98` : les notes, `supabase/99` : réglage et branchements). Chaque carte a une note (seule, avec le pouvoir, avec les autres passifs, contre le pouvoir adverse), apprise sur 158 000 combats. `bvb_bot_justesse(elo)` règle les erreurs : négatif vers 500 (préfère les mauvaises cartes), 0 vers 970 (hasard), 20 à 2000 (presque aucune erreur).
- Placement au hasard : mesuré, un bon départ ne rapporte rien sans connaître celui de l'autre.
- Échelle de l'Elo élargie : 1200 points au lieu de 400 dans la formule, 60 points en jeu. Vérifié sur 25 000 parties : 1500 contre 1000 = 70 % (prévu 72), 2000 contre 1000 = 85 % (prévu 87).
- Bot à ± 75 points du joueur, entre 530 et 2000, avec un nom selon son niveau. « Nouvelle partie classée » passe par `bvb_classe('lancer')`, `rejouer` est refusé en classé.
- **Après un gros rééquilibrage, refaire les notes** : `outils/bvb-bots/LISEZMOI.md`.
- À faire : faire vérifier le vainqueur par le serveur.

# Rangs et classement du classé (29 décembre, demandé)
- `RANGS_ELO` (ball-vs-ball.js) : Bronze (départ), Argent 1100, Or 1300, Diamant 1550, Maître 1800. Écusson dessiné par `ecusson(i)`. Le rang se lit toujours dans l'Elo : rien n'est enregistré.
- Choix fait seul : on commence à 1000, en Bronze, pour avoir quelque chose à gravir ; Maître demande de battre souvent des bots qui font très peu d'erreurs.
- Classement : `bvb_classement()` (`supabase/100`), les 50 meilleurs et sa propre ligne si on est plus bas. Seulement les joueurs qui ont fini au moins une partie classée, jamais les bots.

# Sortie pour tous (29 décembre, demandé)
- Le jeu est ouvert à tous les comptes : `bvb_acces` répond toujours oui (`supabase/101`), la carte de l'accueil est normale et la page n'a plus d'écran de maintenance.
- **Mode test et pouvoirs Prismatiques imposés : supprimés** pour tout le monde (boutons retirés, actions refusées par le serveur). Les anciens salons en mode test redeviennent normaux au lancement.
- **Simulation : ouverte à tout le monde** (demandé le 31 décembre à 23 h 47), tout est calculé dans le navigateur. Les pouvoirs en test (`BVB.EN_TEST`) restent visibles, dans la bibliothèque et dans la simulation, seulement par le compte de l'utilisateur (colonne `tirage`, `bvb_tirage_permis`, `voitTests`, `montrable`).
- Les billes test restent dans les salons, pour s'entraîner sans classé.
- À faire en priorité maintenant que le jeu est public : faire vérifier le vainqueur du classé par le serveur.

# Classé : vainqueur vérifié et recherche d'un joueur (29 décembre, demandé)
- **Le serveur décide du vainqueur** : à la fin d'un combat classé, la page appelle la fonction `bvb-verifier` (`supabase/functions/`). Elle relit la partie, refait le combat avec `simulation.js` du site (relue toutes les minutes, donc rien à redéployer après un équilibrage) et enregistre elle-même le résultat. `fin` et `temps` envoyés par une page sont ignorés pendant un combat classé (`supabase/102`). Un GET sur la fonction refait un combat d'essai (contrôle de santé).
- **Recherche** : « Jouer » ouvre une fenêtre ; la page appelle `bvb_classe('chercher')` toutes les 2 s (table `bvb_file`). Écart d'Elo accepté : 200, puis 40 de plus par seconde. Plus de nouvelles pendant 7 s : sorti de la file. « Jouer contre un bot » marche à tout moment.
- **Elo pour les deux joueurs** : `bvb_noter_elo(joueurs, vainqueur)`, résultat dans `p.elo.joueurs[id]`. Quitter = défaite, et victoire pour l'autre.
- **Départs secrets en classé** jusqu'au combat (`bvb_secrete`, `bvb_masquer`, `place_fait`) : sinon on pouvait calculer le combat d'avance et choisir un départ gagnant.
- Corrigé : billes étirées et coupées (écran VS, aperçus) quand leur image devait faire exactement 300 pixels de large. Un canvas neuf fait 300 × 150 : toujours vérifier la largeur **et** la hauteur.
- **Quitter une partie classée (demandé)** : plus de « Reprendre ». Contre un vrai joueur : défaite. Contre un bot : rien pendant la manche 1, défaite à partir de la manche 2. La page envoie `bvb_classe('present')` toutes les 10 s (table `bvb_presence`) ; après 45 s sans nouvelles, ou si on relance une recherche, `bvb_classe_quitter` abandonne la partie (`supabase/103`). Recharger la page ramène dans la partie grâce au code dans l'adresse.
- Bouton « Quitter » pendant une partie classée (à côté du son) : quitte tout de suite, avec le choix de relancer une recherche. Sinon, « Jouer » ferme aussi l'ancienne partie sans attendre les 45 s.

# Chronomancien : dessins de Gemini (30 décembre, demandé)
- Refait pièce par pièce. **Chapeau : fait** (`outils/bvb_chrono_gemini.py chapeau image.png` : découpe, 4 couleurs, même place). **Clé** (anneau à la couleur du joueur) et **roue dentée : faites**. **Cadran, deux aiguilles et zone au sol : faits** (`aura0` à `aura3`, une image par joueur, plus dense à chaque niveau). Tout est refait.
- Ne plus relancer `outils/bvb_chrono_pieces.py` : il remettrait les anciens dessins.
- Zone au sol (demandé le 30 décembre) : plus de cercle intérieur ni de rond au milieu. Un seul dégradé, fort au bord et presque nul contre la bille, pour qu'on lise une zone et pas un anneau.

# Passifs proposés : seulement ceux qui servent (30 décembre, demandé)
- `bvb_sans_effet` (`supabase/104`) : la liste des passifs qui ne changent rien selon le pouvoir. Mesurée en rejouant les mêmes combats avec et sans chaque passif. **À remettre à jour si un pouvoir ou un passif change de fonctionnement.**
- Prisonnier et Ange : quelques passifs ne servent qu'à partir du niveau 2 du pouvoir. Ils sont exclus aussi, car au draft le pouvoir est au niveau 1.
- Opportuniste : proposé seulement aux 7 pouvoirs qui affaiblissent (Pics, Feu, Glace, Électricité, Parasite, Chronomancien, Samouraï). Le combo Glu + Opportuniste n'est donc plus possible avec les autres.

# Défis en classé (30 décembre, demandé)
- Table `bvb_defis` (`supabase/105`) : impose l’Elo du prochain bot d’un joueur, pour une seule partie contre un bot. L’Elo gagné ou perdu suit la formule normale.

# Choix de cartes « réflexion » (31 décembre, demandé)
- Toujours 3 cartes. Départ : pouvoir, passif, puis passif **ou** amélioration du 1ᵉʳ. Manches 2 et 4 : nouveau passif, avec une amélioration 1 fois sur 2. Manches 3 et 5 : 3 de ses cartes à améliorer, **le pouvoir toujours en premier** tant qu'il n'est pas au niveau 3 (demandé, `supabase/110`), les autres au hasard. Bonus du vainqueur : 3 de ses passifs au hasard. Une amélioration = **+1 niveau à tous les tours** (demandé).
- **Un reroll sous chaque carte, remis à neuf à chaque choix** (`j.relances`, `supabase/111`, demandé le 1er janvier). Avant : 3 par emplacement pour la partie, +1 pour le perdant ; ce bonus n'existe plus.
- Serveur : `supabase/106` (`bvb_proposer`, `bvb_relancer`, `bvb_prendre`, `bvb_bot_tour`). Une carte de l'offre qu'on a déjà est une amélioration. `j.extra` compte les améliorations du départ.
- Mesuré : au tour Argent ou Or, +1 niveau vaut un nouveau passif ; au tour Prismatique, le nouveau passif vaut un peu plus. Les Elo des bots restent justes (vérifié sur 1 067 parties).

# Bombe : pluie au hasard (31 décembre, demandé)
- Elle ne vise plus : 2 bombes (3 au niveau 3) partent au hasard autour de la bille toutes les 3,5 s, 12 dégâts chacune, chocs 3,5 / 4 / 4. « La même au hasard » ne gagnait que 3 % ; ainsi réglée : environ 50 % contre les Argent, 27 à 33 % à 3 joueurs, 20 à 30 % à 4. Avec Démesure : environ 67 %, à surveiller.
- Les notes des bots n'ont pas été refaites (force de la Bombe presque inchangée).

## Reflets : le Miroir refait (31 décembre)

- Demande : « le miroir, on comprend pas ce qu'il fait ». L'arc qui tournait et les renvois de tirs sont supprimés. L'identifiant reste `miroir`, le nom affiché devient « Reflets » (choix fait seul).
- Toutes les 6 s : 2 copies de verre (3 au niveau 3) partent dans une direction tirée de la graine, rebondissent sur les murs 2,5 s (3 s ensuite), et se brisent sur l'ennemi (6,5 / 8,5 / 8,5 dégâts). Niveau 3 : une copie brisée se casse en 2 petites copies (2 dégâts, 1 s).
- Mesures : 54 % en 1v1 contre les Argent (45 à 59 % selon l'adversaire), 30 % à 3, 25 % à 4. Démesure 64 %, Écho 78 % (Canon + Écho : 72 %), Prolongation 70 %.
- Moissonneur sert maintenant (migration 107) ; Opportuniste toujours inutile (mesuré : 0 combat changé sur 24).
- À refaire plus tard : les notes des bots connaissent encore l'ancien Miroir.

## Portail : nouveau pouvoir Or (31 décembre)

**En test, pas sorti** (demandé le 31 décembre à 17 h 51) : jamais proposé en partie (migration 109), visible seulement par le compte de l'utilisateur (`BVB.EN_TEST` dans cartes.js). À sortir quand il sera équilibré et validé.

- Idée de Batzizi : au lieu de rebondir, la bille entre dans un portail et ressort d'un autre mur (au hasard de la graine), toujours plus vite ; au premier choc, la vitesse part en dégâts et tout retombe à zéro.
- Par portail : +27 / 30 / 30 % de vitesse, +1,4 / 1,75 / 1,9 dégât ; 4 / 5 / 6 portails au plus, 2,6 fois la vitesse normale au plus. La jauge autour de la bille montre l'élan gagné.
- **Niveau 3, portes sur la map** (demandé le 31 décembre) : il pose aussi des portes au milieu de l'arène (`poserPorte`), pour esquiver une bille ou un projectile qui arrive, pour attaquer quand il est à fond, ou de temps en temps pour prendre de l'élan. Environ 4 par combat, 1,8 s au moins entre deux ; il ne réagit pas à tous les dangers (`adresse`). Ses sorties sont sur la map une fois sur deux. Limites : un seul duo à la fois, 230 au moins entre les deux portes quand l'une est sur la map, jamais collées aux murs ni à un ennemi. Une porte = `{ cote, x, y, nx, ny }` (cote -1 : sur la map) ; `b.porte = { A, B }`.
- Corrigé en même temps : entre deux murs opposés, la bille ressortait avec l'angle en miroir ; sa trajectoire continue maintenant vraiment tout droit (écart mesuré : 0°).
- Dessin (31 décembre, porte de Gemini choisie par Batzizi) : une porte d'hôtel en bois foncé, un seul battant, d'où sort une lumière blanche. Images : `outils/bvb_porte_pieces.py` (12 étapes d'ouverture à partir d'un seul dessin) ; jeu : `porte.js` ; la petite lampe du cadre est à la couleur du joueur.
- Son point faible (demandé le 31 décembre) : le moindre dégât reçu (poison, brûlure, parasite, slash…) remet son élan à zéro ; un coup bloqué (Bouclier bulle, esquive, invincible) ne compte pas.
- Niveaux 2 et 3 (refaits le 31 décembre) : il choisit ses sorties (`adresse` : 60 / 75 % du temps, sinon au hasard). Pas encore à fond : il ressort loin de l'ennemi ; à fond : vers lui. Mesuré avant réglage fin, au niveau 2 : environ 1 choc sur 2 à fond, contre 28 % au hasard. Les portails se ferment à tous les niveaux dès que la bille est sortie, et il n'y a jamais qu'un duo.
- **À équilibrer** : demandé de ne pas y toucher pour le moment. Les niveaux 2 et 3 gagnent trop (80 à 90 % en 1v1 mesurés avec une adresse de 70 / 85 %) ; les mesures plus bas datent d'avant.
- Règles à part, pour que les duels restent justes : une tête chercheuse le suit dans son portail et y gagne un peu d'élan ; lancé, il prend moins de dégâts des fils de Spiderman (× 0,75) et du champ de force (× 0,9).
- Vrai passage (demandé le 31 décembre) : les portails s'ouvrent 0,18 s avant le mur, la bille s'y enfonce petit à petit pendant qu'elle ressort de l'autre côté puis ils se referment. Elle garde sa vitesse et son angle, comme s'il n'y avait pas de mur : le portail garde toujours la même taille (la bille peut en dépasser un peu de biais, c'est voulu), et seuls les angles presque parallèles au mur sont un peu redressés (`PENTE`). `b.porte` : les deux portails ouverts ; `b.passe` : le passage en cours ; `SIM.jumelle(b)` : l'autre moitié, pour le dessin. Un choc pendant l'entrée la fait ressortir par où elle entrait, sans gagner d'élan.
- Mesures (1410 duels) : 51 % en 1v1 contre les Or, de 34 % (Pendule du chaos, Spiderman) à 76 % (Dragon de feu) ; 32 % à 3 ; 23 % à 4.
- Passifs sans effet, jamais proposés avec lui : migration 108. Notes des bots provisoires (moyennes).

## Joker : nouveau pouvoir Prismatique, en test (31 décembre)

**En test, pas sorti** (`BVB.EN_TEST`) : visible seulement par le compte de l'utilisateur. Le serveur ne le connaît pas.

- Idée de Batzizi : à chaque recharge, il tire 5 cartes une par une (de gauche à droite, l'éventail tourné vers l'ennemi le plus proche), puis les lance en éventail. Une carte fait les dégâts écrits dessus : 1 à 10, joker 15.
- Combos de poker : les cartes du combo se dorent, sortent plus de la bille, et leur valeur est multipliée. Cartes pareilles : la somme du groupe (deux 3 = 6 chacun, trois 3 = 9 chacun). Suite de 4 : ses 4 cartes × 2. Grande suite (5) : toutes × 3. Le nom du combo s'affiche au-dessus de la bille.
- Paquet sans signes (demandé, pour voir plus souvent les beaux combos) : 1 à 10 et joker (valet, dame et roi enlevés ensuite, demandé), tirés au hasard à chaque carte, la même peut retomber ; plus de Couleur. Les grosses cartes sont plus rares, et de moins en moins avec les niveaux (demandé) : `petites`, `grosses`, `jokers` dans REGLES.joker. Décisions prises seul : niveau 2, seulement plus de grosses cartes (l'échange des 2 plus petites a été enlevé, demandé) ; niveau 3, deux fois plus de jokers, et un joker prend la valeur du meilleur combo.
- Équilibrage (31 décembre au soir, demandé) : une main toutes les 6,2 / 5,2 / 4,8 s, éventail plus serré (`cone`), et les cartes dorées passent à travers les boucliers, les lames et la batte (`interceptions`). Mesuré sur 1 533 combats par niveau contre les Prismatiques : 56 / 51 / 57 % (Roi 30 à 35 %, Prisonnier jusqu'à 75 %) ; 36 % à 3 joueurs, 19 % à 4 (un peu bas, 168 combats seulement). Environ 30 % des cartes touchent ; serrer encore l'éventail ne change presque rien.
- Fichiers : `majJoker`, `combo` (simulation.js), `joker.js`, `outils/bvb_joker_cartes.py` (monte les cartes à partir des chiffres, des signes et de la carte vide de Gemini ; signes et couleurs : seulement pour le style, `q.s`). Le halo doré des combos est fait à la main.
- Le pouvoir Portail s'appelle maintenant « Le portier » (id `portail`).

## Roulette : nouveau pouvoir Or, en test (31 décembre)

**En test, pas sorti** (`BVB.EN_TEST`) ; le serveur ne le connaît pas.

- Idée de Batzizi : une roulette de casino autour de la bille. Au bout de 7 s, la petite bille tombe sur un numéro (0 à 24 ; réglages du dessin choisis par Batzizi sur la page « Réglage de la Roulette » le 31/12 : roue 100, cases 50 %, chiffres 80 %, chiffres 16,5, creux 21, petite bille 6) ; images de Gemini dans `sprites/roulette/` (cases et métal séparés pour garder les deux opacités, chiffres écrits par le code) ; quand la petite bille est tombée, la roue se referme comme une pupille (0,3 s d'attente puis 0,38 s) et son vrai bord doré (`sprites/roulette/bord.webp`, même épaisseur, sans lueur) vient se coller à la bille, le numéro seul (gros, blanc, sans pastille) monte au-dessus une fois la roue refermée, reste jusqu'au choc, redescend, puis la roue s'ouvre : les deux ne se superposent jamais, et la roue se rouvre au choc : le prochain choc fait exactement ces dégâts, puis elle se relance. Tant que le choc n'a pas eu lieu, elle attend. Pendant qu'elle tourne, les chocs font 1,5 dégât.
- Décisions prises seul : le 0 fait 0 dégât ; niveau 2, la bille tombe en 5,5 s ; niveau 3, deux billes et la plus grosse compte.
- Mesuré, pas équilibré : 17 % de victoires contre les Or en 1v1, 7 % à 3, 6 % à 4. Environ 4 gros chocs par combat, 18 dégâts en moyenne ; le choc arrive environ 3,7 s après que la bille est tombée.
- Fichiers : `tirerRoulette` (simulation.js), `roulette.js` (tout est dessiné par le code).

## Plus de lueur de niveau (1er janvier, 0 h 34, demandé)

La lueur du niveau 2 et la lueur avec particules du niveau 3 (`dessinerNiveau`, `nivDefaut`) sont enlevées pour tous les pouvoirs, ainsi que la lueur de l'Épée volante au niveau 3 : chaque pouvoir a déjà ses propres versions. Ne pas les remettre.

## Joker : les cartes touchent (1er janvier, 0 h 42, demandé)

- Avant : 1,6 carte sur 5 touchait, 0 carte dans 20 % des mains. Les cartes visaient l'endroit où l'ennemi était, et partaient en parallèle de tout le tour de la bille.
- Maintenant : vitesse 900 (520 avant), visée anticipée avec les rebonds (`viserJoker`), et chaque carte vise la cible depuis sa place. Environ 3,5 cartes sur 5 touchent, 0 carte dans 4 % des mains.
- En échange : une carte fait la moitié de son chiffre, arrondie au-dessus (`part`, `degatsCarte`), choc 3, tirage toutes les 6,7 / 5,7 / 5,6 s. À 3 et 4 joueurs, même rythme qu'en 1 contre 1.

## Joker : les combos s'additionnent (1er janvier, 3 h 45, demandé)

- Chaque carte d'un combo fait la moitié de l'addition de toutes les cartes de ce combo, arrondie au-dessus (`sommeCarte`, `degatsCarte`) : 2 3 4 5 = 14, donc 7 chacune. Remplace les × 2 et × 3 des suites ; pour les cartes pareilles, c'est presque pareil qu'avant (deux 8 = 16, donc 8 chacun).
- Double paire et Full : chaque groupe s'additionne de son côté. Une carte en double dans une suite de 4 reste une carte normale.
- Mesuré contre les Prismatiques : environ 50 % à 2, 40 % à 3, 24 % à 4.

## Barres de vie sur les côtés (1er janvier, 13 h 42, demandé)

**En test, seulement sur le compte de l'utilisateur** (`html[data-bvb-da]`, posé quand `voitTests` est vrai ; demandé à 13 h 47). Sur ordinateur (fenêtre d'au moins 1240 px), dans tous les modes : chaque barre est à côté de l'arène, du côté de sa bille (0 et 2 à gauche, 1 et 3 à droite), le son et « Quitter » en haut à droite. En dessous de 1240 px et sur téléphone, rien ne change. Tout est en CSS, à la fin de `ball-vs-ball.css`.
- **1er janvier, 18 h 42 : la nouvelle présentation est ouverte à tout le monde**, à la demande de Batzizi (`data-bvb-da` est posé directement dans `index.html`, l'enlever = revenir à l'ancienne). Toutes les lignes « même test » ci-dessous sont donc publiques. Portail, Joker et Roulette restent en test, sur son compte seulement (`EN_TEST`). Téléphone inchangé.
- **Petite fenêtre au survol d'une carte prise** (19 h 56, pour tous, souris seulement) : `majFiche` / `.bvb-fiche`, sous la plaque : icône, nom, niveau, étoiles et texte court du niveau actuel (`textes_courts.js`). Remplace la bulle grise du navigateur. Les chiffres de niveau dans les plaques sont de la couleur du rang (`--n0/1/2`).
- **Cartes affichées tout de suite entre deux manches** (20 h) : sur ordinateur, plus d'attente de 4 s sur le résultat (`grandeDA()`) ; on a donc 34 s pour choisir. Téléphone : les 4 s restent.
- **Nouvelle présentation (EN TEST, compte de l'auteur seulement : `html[data-bvb-da]`)** : tout est dans `jeux/ball-vs-ball/da.css`. Accueil « Néons » (dès 700 px), combat « Plaques » (dès 1240 px) : plaques flottantes avec juste le nom et les PV, score en points à deux joueurs (`.bvb-points`). Téléphone inchangé. Pour l'ouvrir à tous : poser l'attribut pour tout le monde.
- **Choix des cartes, même test** (1er janvier, 14 h 13) : les cartes au milieu, chaque bille animée sous sa plaque (`majCotes`, `#bvb-cotes`). La sienne en direct avec la carte regardée ; l'adversaire comme à la manche d'avant (`cartesAvant`), nu à la manche 1, jamais son choix en cours.
- **Stats des deux billes, même test** (14 h 27) : sous chaque bille, PV, choc, vitesse, puis les dégâts de la manche d'avant par carte (`statsHTML`, `garderStats`). La simulation tient `stats[place].det` : chaque dégât est partagé entre le pouvoir, les chocs et les passifs qui l'ont renforcé (`repartir`), la somme fait toujours `inflige`. 3 000 combats comparés avant/après : identiques. Limite : Écho, Démesure, Crescendo et Recharge sont comptés avec le pouvoir. Les cartes prises sont dans la plaque pendant le choix.
- **Résultat de la manche, même test** (14 h 40) : le grand cadre jaune devient une petite ligne « Manche 2 gagnée » (`.bvb-resultat-ligne`), sur ordinateur seulement.
- **Cartes dans les plaques partout, même test** (14 h 44) : pendant le choix, le placement et le combat.
- **Grandes billes pendant le choix, même test** (15 h 01) : PV plus hauts, stats plus bas, bille environ 1,6 fois plus grande, phrase « Clique sur une carte… » retirée (ordinateur seulement).
- **Nouvelles cartes, même test** (15 h 58, ordinateur seulement) : 9 dessins de Gemini (3 rangs × 3 niveaux) et l'étoile « 4 » (grande lumière douce), dans `sprites/cartes/`, découpés avec `outils/bvb_cartes_pieces.py` (sources gardées hors du dépôt). Toujours la même forme (344 × 490). Textes courts, un par niveau : `textes_courts.js` (**à changer en même temps que `cartes.js` quand un chiffre bouge**). Les textes complets restent dans la bibliothèque, qui garde l'ancien dessin pour l'instant.
- **Icônes des 61 passifs, même test** (16 h 40, ordinateur seulement) : silhouettes de Gemini en noir sur blanc, découpées (`outils/bvb_icones_couper.py`, `bvb_icones_integrer.py`) en masques blancs dans `sprites/icones/<carte>.webp`, colorées en CSS selon le rang (`symbole()`, `.bvb-ic`). Décor derrière l'icône selon le rang et le niveau : `sprites/cartes/fond_*.svg`. Utilisées sur les cartes, dans les plaques, les stats et l'écran VS ; ailleurs et pour les autres comptes, l'emoji reste. Un nouveau passif doit avoir son icône.
- **Icônes des 28 pouvoirs, même test** (17 h 23, ordinateur seulement) : même méthode. **Hexagone = pouvoir, rond = passif** : `sprites/cartes/hexa_*.svg` derrière l'icône, étiquette « POUVOIR », pouvoir en premier dans la plaque puis un trait, hexagone plus grand sur l'écran VS (`.pv`). Sur les cartes de choix, l'icône remplace la bille du joueur (qu'on voit déjà en grand sur le côté). Les 4 pouvoirs retirés n'ont pas d'icône.
- **Question notée** : Prolongation sur Électricité n'allonge que la paralysie (0,25 s → 0,34 s au niveau 1) ; 2 000 duels : 71,3 % sans, 71,4 % avec. Passif quasi inutile sur ce pouvoir : à retirer des cartes proposées, ou à changer, selon sa réponse.

## Trou noir refait (1er janvier, 23 h, demandé, en ligne pour tous)

- **Règle** : la bille devient un trou noir (`aspirer`, `recracher`). Elle attire billes, clones, tirs, bombes, tourelles, pics, nuages, flaques et fils de toile à sa portée, prend leurs dégâts (`avale`), puis les renvoie en une explosion sur toute la map, partagés entre les ennemis encore en vie (à 3 : ÷ 2, à 4 : ÷ 3). Niveau 2 : plus loin, 3 s. Niveau 3 : encore plus loin, renvoie × 1,5. Les lasers ne sont pas courbés, mais leurs dégâts comptent.
- **À 3 et 4 joueurs** : `PLUSIEURS.trou_noir.garde` = part des dégâts avalés qu'il ne prend pas sur lui ; le total renvoyé compte en entier. Sans ça : 10 % et 4 % de victoires.
- **Mesuré** contre les pouvoirs Or du même niveau : 54 / 54 / 58 % à 2 (selon le niveau), environ 26 à 37 % à 3, 23 à 30 % à 4. Point faible : Dragon de glace (22 à 27 % aux niveaux 1 et 2). Combats courts au niveau 3 (18 s).
- **Dessin** : `coeur-noir.js`, image de Gemini redressée (`sprites/trou/coeur.webp`) et carte de lentille gravitationnelle (`lentille.png` : pour chaque pixel, rayon et angle du disque), la matière coule dessus. Réglages en haut du fichier (`intensity`, `hueShift`, `pulseSpeed`, `absorbBoost`, `rotation`, `teinte`). Sans WebGL : image fixe teintée. `trou.js` ne sert plus qu'au repos et à l'explosion.
- **Transformation** : la bille se tord et s'effondre (0,42 s), puis le trou noir jaillit ; affichage seulement.
- **En attente, pas en ligne** : Dragon de feu niveau 2 qui avance en crachant (essai validé à l'œil, équilibrage à finir : trop fort contre Missile, Éclair, Trou noir).
