# Bouffons Games

Hub de mini-jeux en ligne entre potes.

- **Roland Gamos** (`jeux/roland-gamos/`) : chaîne de feats rap, vérifiés via Deezer, vote des joueurs sinon.
- **Casting** (`jeux/casting/`) : mode Acteurs (ont joué ensemble) ou Films (acteur commun), vérifié via Wikidata, vote sinon.
- **Undercover** (`jeux/undercover/`) : mots secrets, indices, votes, Mr White en option.
- **Blind Test** (`jeux/blind-test/`) : extraits Deezer de 30 s joués en même temps pour tous, trouver l'artiste et le titre (1 point chacun, +1 au premier). Thèmes Rap FR, Rap US, Hits, Mélange. Jouable seul.
- **Plus ou moins** (`jeux/plus-ou-moins/`) : deux cartes, une question (fans Deezer, âge des stars, population, transferts, prix, box-office). 3 vies, 10 s par question, le dernier en vie gagne. Jouable seul (record). Fonction serveur `plus-ou-moins`, tables `pm_parties` / `pm_secrets`.

## Structure
- `index.html` : page d accueil (grille des jeux)
- `css/commun.css`, `js/config.js`, `js/compte.js` : style et comptes partagés
- `js/chaine.js`, `css/chaine.css` : moteur commun des jeux en chaîne (chaque page fixe `window.CHAINE`)
- `jeux/<jeu>/` : un dossier par jeu
- `supabase/` : schéma SQL et fonctions serveur (déjà déployés sur le projet Supabase)

## Personnalisation (skins)

Choisie dans la page profil, enregistrée dans `joueurs.cosmetiques` (`js/perso.js` + fin de `css/commun.css`).
Tout est gratuit pour l'instant ; chaque objet a déjà un `prix` dans le catalogue pour la future monnaie.

Dans un jeu :
- Tout élément `[data-joueur="<id>"]` reçoit tout seul la photo, le cadre et le pseudo coloré du joueur.
- `BG.perso.charger([ids])` puis `BG.perso.skin(id, "des")` → le skin de dés choisi par ce joueur.
- `BG.perso.htmlDe(valeur, skin)` → un dé (1 à 6) prêt à afficher, ex. `BG.perso.htmlDe(4, BG.perso.skin(idJoueur, "des"))`.
- Écouter `bg:perso` pour redessiner quand les choix des joueurs arrivent.
- Pour ajouter une catégorie (ex. pions du Monopoly) : l'ajouter dans `CATALOGUE` (js/perso.js), dans la liste
  des catégories de `changer_cosmetiques` (supabase/32_personnalisation.sql) et un onglet dans profil/index.html.

## Temps réel (important pour les nouveaux jeux)

Le site n'utilise plus `postgres_changes` : c'était le plus gros travail de la base et ça faisait ramer
le site dès que plusieurs parties tournaient. À la place, la base **diffuse** chaque changement une seule fois
(voir `supabase/53_temps_reel_diffuse.sql`) :

- Côté base, ajouter un déclencheur sur la table de la partie :
  `create trigger zz_diffuser after insert or update or delete on public.xx_parties for each row execute function public.diffuser('partie:{id}');`
  (pas besoin d'`alter publication supabase_realtime add table`).
- Côté page, écouter avec `BG.direct("partie:" + p.id, { xx_parties: (e) => recevoir(e.new) }).subscribe()`
  (`e` a la même forme qu'avant : `{ eventType, new, old }`). Avec `BG.partieCommune`, c'est déjà fait.
- Sujet privé (chat d'équipe…) : modèle `'!mon-sujet:{colonne}'` dans le déclencheur, `BG.direct(sujet, ecoutes, true)`
  côté page, et une règle sur `realtime.messages` (voir la politique « Sujets privés des jeux »).
