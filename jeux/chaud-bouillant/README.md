# Chaud Bouillant

Course au mot secret, façon Cémantix. Chaque mot proposé reçoit une température selon son sens : plus il est proche du mot secret, plus il chauffe. La première équipe qui trouve le mot gagne la manche. Pas de limite de temps : on cherche jusqu'à trouver.

- Modes : chacun pour soi (1 à 8 joueurs) ou équipes de 2 (2 à 5 équipes), comme Motus.
- Réglage : manches à gagner (1, 2, 3).
- On ne voit que les mots de son équipe. Des adversaires, on voit leur meilleure température et leur nombre d'essais.

Affichage : une seule échelle thermique (Glacial < 10 °C, Tiède 10–25, Chaud 25–40, Brûlant 40 et plus) partagée par la jauge, l'historique, la course, la révélation et les résultats. `chaud-bouillant.css` gère lui-même le thème sombre (exclu de la conversion automatique de `js/perso.js`) ; la page porte `data-theme-jeu="chaud-bouillant"`.

Serveur : `supabase/75_chaud_bouillant.sql` (fonction `public.chaud_bouillant`, tables `cb_parties`, `cb_essais`, `cb_chat`, dictionnaire privé `cb_prive.lexique`).
Temps réel : la partie sur `partie:<id>`, les mots et le chat de l'équipe sur le sujet privé `cb-equipe:<partie>:<équipe>`.
Fabrication du dictionnaire : `outils/chaud-bouillant/`.
