-- Motus : le premier qui trouve sabote tout de suite, dans la manche en cours (Points, Battle royale).
-- En Classique la manche s'arrête au premier mot trouvé : le sabotage reste pour la manche suivante.
-- Ceux qui ont fini leur grille (trouvé ou plus d'essais) peuvent regarder les grilles des autres, lettres comprises.
do $$ declare d text; n int; begin
  d := pg_get_functiondef('public.motus(text,text,jsonb)'::regprocedure);
  n := length(d);
  d := replace(d, $a$    elsif essai = mot and (e->>'rang')::int = 1 then
      p.fin_phase := least(p.fin_phase, now() + interval '45 seconds');$a$,
  $a$    elsif essai = mot and (e->>'rang')::int = 1 then
      p.fin_phase := least(p.fin_phase, now() + interval '45 seconds');
      if coalesce((p.reglages->>'sabotage')::boolean, true) and regle <> 'impose' then
        p.sabotage := jsonb_build_object('manche', p.manche, 'equipe', mon_eq, 'utilise', false);
      end if;$a$);
  if length(d) = n then raise exception 'motif motus'; end if;
  execute d;
  d := pg_get_functiondef('public.mo_cloturer(public.mo_parties)'::regprocedure);
  n := length(d);
  d := replace(d, $a$and regle <> 'impose' and premier is not null$a$, $a$and regle = 'classique' and premier is not null$a$);
  if length(d) = n then raise exception 'motif cloturer'; end if;
  execute d;
  d := pg_get_functiondef('public.motus_grilles(text,integer)'::regprocedure);
  n := length(d);
  d := replace(d, $a$and x->>'spectateur' is not null)) then$a$,
    $a$and (x->>'spectateur' is not null or coalesce((x->>'trouve')::boolean, false) or coalesce((x->>'fini')::boolean, false)))) then$a$);
  if length(d) = n then raise exception 'motif grilles'; end if;
  execute d;
end $$;
