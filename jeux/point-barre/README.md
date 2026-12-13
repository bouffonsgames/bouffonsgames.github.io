# Qui est le plus ? (dossier point-barre)

Jeu de bluff entre potes : **2 à 5 joueurs + 1 arbitre**.

## Règles

1. Chaque manche, chaque joueur reçoit en secret un perso tiré au sort dans le thème choisi. Personne ne connaît les persos des autres ; seul l'arbitre les voit tous.
2. Chacun son tour (ordre tiré au sort à chaque manche, affiché en grand), le joueur qui a la parole écrit son affirmation dans le fil : « Je suis le plus rapide. » Elle s'affiche en grand pour tout le monde.
3. L'arbitre donne le point (bouton « Donner le point » sous chaque joueur) à celui dont le perso correspond le mieux, ou passe le tour si personne ne marque. En cas de doute, il peut poser n'importe quelle question à l'IA (bouton « Demander à l'IA ») : questions et réponses ne sont visibles que par lui, car l'IA connaît les persos. Dans les deux cas, la parole passe au joueur suivant. Il peut aussi retirer un point en cas d'erreur (sans changer le tour).
4. Après 2 ou 3 affirmations par joueur (réglage), les persos sont révélés. Nouvelle manche avec de nouveaux persos.
5. Le plus de points après la dernière manche gagne. L'arbitre ne compte pas dans le classement.

Réglages du salon : thème (Mélange, Anime, Super-héros, Jeux vidéo, Dessins animés, Films & séries), 1 à 3 manches, 2 ou 3 affirmations par joueur, arbitre (un joueur précis ou aléatoire).

## Images des persos

Par défaut, chaque perso s'affiche avec son initiale sur une pastille de couleur. Pour ajouter une image : la mettre dans `img/persos/<id>.webp` (id = celui du catalogue, par ex. `goku`) puis ajouter l'id dans la liste `PHOTOS` en haut de `point-barre.js`.

## Technique

- Serveur : `supabase/46_point_barre_refonte.sql` puis `47_point_barre_simple.sql` et `48_point_barre_tours.sql` (table `ptb_parties`, RPC `point_barre` et `point_barre_secret`). Les persos attribués restent dans le schéma privé `ptb_prive` : un joueur ne reçoit que son perso, l'arbitre reçoit tous les persos.
- Fil et IA : `supabase/51_qui_est_le_plus_ia.sql` (table `ptb_chat`, RPC `point_barre_ecrire`, contexte `ptb_ia_contexte`) et la fonction `supabase/functions/qui-est-le-plus-ia` (Google Gemini, secret `GEMINI_API_KEY`, recherche Google quand le quota gratuit le permet).
- Page : `index.html`, `point-barre.js`, `point-barre.css`, sur `js/partie-commune.js` comme les autres jeux.
