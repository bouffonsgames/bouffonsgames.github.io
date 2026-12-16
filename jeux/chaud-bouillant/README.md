# Chaud Bouillant

Course au mot secret, façon Cémantix. Chaque mot proposé reçoit une température selon son sens : plus il est proche du mot secret, plus il chauffe. La première équipe qui trouve le mot gagne la manche ; avec une limite de temps, l'équipe la plus chaude à la fin gagne.

- Modes : chacun pour soi (1 à 8 joueurs) ou équipes de 2 (2 à 5 équipes), comme Motus.
- Réglages : manches à gagner (1, 2, 3), temps par manche (2, 3, 5, 10 min ou illimité).
- Un coup de pouce par équipe et par manche, après 1 minute : un mot nettement plus proche que votre meilleur.
- On ne voit que les mots de son équipe. Des adversaires, on voit leur meilleure température et leur nombre d'essais.

Serveur : `supabase/75_chaud_bouillant.sql` (fonction `public.chaud_bouillant`, tables `cb_parties`, `cb_essais`, `cb_chat`, dictionnaire privé `cb_prive.lexique`).
Temps réel : la partie sur `partie:<id>`, les mots et le chat de l'équipe sur le sujet privé `cb-equipe:<partie>:<équipe>`.
Fabrication du dictionnaire : `outils/chaud-bouillant/`.
