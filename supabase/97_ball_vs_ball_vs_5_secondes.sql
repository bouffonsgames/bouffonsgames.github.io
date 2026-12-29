-- Ball vs Ball : l'écran VS dure 5 s au lieu de 3. Le serveur ajoute donc 5 s au temps de placement.
do $maj$
declare d text := pg_get_functiondef('public.ball_vs_ball(text,text,jsonb)'::regprocedure); a text := 'p.fin_phase := p.fin_phase + interval ''3 seconds''; end if;   -- le temps de l''écran VS';
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'Texte introuvable dans ball_vs_ball'; end if;
  execute replace(d, a, replace(a, '3 seconds', '5 seconds'));
end $maj$;
