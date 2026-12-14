-- Petit Bac Express : deux fois plus de temps pour vérifier les réponses à la fin de chaque manche.
-- Avant : 25 s + 4 s par catégorie (max 90 s). Maintenant : 50 s + 8 s par catégorie (max 180 s).
-- On passe toujours à la suite plus tôt si tout le monde a cliqué sur « Valider ».
do $$
declare d text := pg_get_functiondef('public.petit_bac(text,text,jsonb)'::regprocedure); n text;
begin
  n := replace(d, 'make_interval(secs => least(90, 25 + 4 * coalesce(array_length(p.categories, 1), 5)))', 'make_interval(secs => least(180, 50 + 8 * coalesce(array_length(p.categories, 1), 5)))');
  if n <> d then execute n; end if;
end $$;
