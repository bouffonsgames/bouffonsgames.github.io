-- Chaud Bouillant : pause entre deux manches raccourcie (14 s -> 3 s) et départ presque immédiat (3 s -> 0,5 s).
-- Appliqué en remplaçant ces deux valeurs dans cb_prive.finir_manche et cb_prive.nouvelle_manche (déjà à jour dans 75 et 77).
do $$
declare d text;
begin
  d := pg_get_functiondef('cb_prive.finir_manche(public.cb_parties, int)'::regprocedure);
  execute replace(d, 'interval ''14 seconds''', 'interval ''3 seconds''');
  d := pg_get_functiondef('cb_prive.nouvelle_manche(public.cb_parties)'::regprocedure);
  execute replace(d, 'p.debut := now() + interval ''3 seconds'';', 'p.debut := now() + interval ''500 milliseconds'';');
  -- L'appel « temps » est accepté 0,2 s après la fin de la pause (au lieu de 1 s).
  d := pg_get_functiondef('public.chaud_bouillant(text,text,jsonb)'::regprocedure);
  execute replace(d, 'now() < p.fin_phase + interval ''1 second'' then return to_jsonb(p);', 'now() < p.fin_phase + interval ''200 milliseconds'' then return to_jsonb(p);');
end $$;
