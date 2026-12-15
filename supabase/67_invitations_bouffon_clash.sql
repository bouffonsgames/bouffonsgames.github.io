-- Les invitations acceptent Bouffon Clash.
alter table public.invitations drop constraint invitations_jeu_check;
alter table public.invitations add constraint invitations_jeu_check check (jeu = any (array[
  'roland-gamos', 'casting', 'undercover', 'blind-test', 'plus-ou-moins', 'gribouille', 'session', 'chrono-mots', 'petit-bac', 'motus',
  'nom-de-code', 'loup-garou', 'telephone', 'memes', 'bombe-des-mots', 'puissance-4', 'morpion-foot', 'ile-de-fortune', 'fausse-note',
  'triple-jeu', 'point-barre', 'bouffon-clash'
]::text[]));
