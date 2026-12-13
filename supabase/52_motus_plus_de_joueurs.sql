-- Motus : plus de places.
-- * Chacun sa grille : jusqu'à 8 joueurs (avant 6).
-- * Par équipes de 2 : de 2 à 5 équipes (4 à 10 joueurs), au lieu du seul 2 contre 2.
--   On rejoint une équipe précise (« Rejoindre ») ; au lancement, les équipes sont renumérotées sans trou
--   et doivent toutes compter exactement 2 joueurs.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.motus(text,text,jsonb)'::regprocedure);

  -- Places
  d := replace(d, $a$max_j := case when p.reglages->>'mode' = 'duo' then 4 else 6 end;$a$,
                  $a$max_j := case when p.reglages->>'mode' = 'duo' then 10 else 8 end;$a$);

  -- Rejoindre : première équipe qui a une place libre
  d := replace(d, $a$p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'equipe', jsonb_array_length(p.joueurs) % 2);$a$,
                  $a$select min(k) into i from generate_series(0, 4) k
      where (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'equipe')::int = k) < 2;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'equipe', coalesce(i, 0));$a$);

  -- Configurer : passage en équipes = équipes de 2 dans l'ordre d'arrivée
  d := replace(d, $a$if options->>'mode' = 'duo' and jsonb_array_length(p.joueurs) > 4 then raise exception 'Le 2 contre 2 se joue à 4 joueurs maximum.'; end if;$a$,
                  $a$if options->>'mode' = 'duo' and jsonb_array_length(p.joueurs) > 10 then raise exception 'Les équipes de 2 se jouent à 10 joueurs maximum.'; end if;
    if options->>'mode' = 'duo' and coalesce(p.reglages->>'mode', 'solo') <> 'duo' then
      select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(((o - 1) / 2)::int)) order by o) into p.joueurs
        from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
    end if;$a$);

  -- Mélanger : équipes de 2
  d := replace(d, $a$select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(((rn - 1) % 2)::int))) into p.joueurs$a$,
                  $a$select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(((rn - 1) / 2)::int))) into p.joueurs$a$);

  -- Changer d'équipe : vers l'équipe demandée (ou la suivante qui a de la place)
  d := replace(d, $a$    select jsonb_agg(case when j->>'id' = moi::text then jsonb_set(j, '{equipe}', to_jsonb(1 - (j->>'equipe')::int)) else j end) into p.joueurs
      from jsonb_array_elements(p.joueurs) j;$a$,
                  $a$    select (j->>'equipe')::int into mon_eq from jsonb_array_elements(p.joueurs) j where j->>'id' = moi::text;
    if options ? 'equipe' then
      i := (options->>'equipe')::int;
      if i is null or i < 0 or i > 4 then raise exception 'Équipe inconnue.'; end if;
      if (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'equipe')::int = i and j->>'id' <> moi::text) >= 2 then
        raise exception 'Cette équipe est complète.';
      end if;
    else
      select k into i from generate_series(1, 4) s, lateral (select (mon_eq + s) % 5 k) x
        where (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'equipe')::int = x.k) < 2 order by s limit 1;
      if i is null then raise exception 'Toutes les équipes sont complètes.'; end if;
    end if;
    select jsonb_agg(case when j->>'id' = moi::text then jsonb_set(j, '{equipe}', to_jsonb(i)) else j end) into p.joueurs
      from jsonb_array_elements(p.joueurs) j;$a$);

  -- Lancer : équipes renumérotées 0, 1, 2… et toutes de 2 joueurs
  d := replace(d, $a$        if jsonb_array_length(p.joueurs) <> 4 then raise exception 'Le 2 contre 2 se joue à 4 joueurs exactement.'; end if;
        if (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'equipe')::int = 0) <> 2 then
          raise exception 'Il faut 2 joueurs dans chaque équipe.';
        end if;
        p.scores := array[0, 0];$a$,
                  $a$        select jsonb_agg(jsonb_set(j, '{equipe}', to_jsonb(r - 1)) order by o) into p.joueurs from (
          select j, o, dense_rank() over (order by (j->>'equipe')::int) r from jsonb_array_elements(p.joueurs) with ordinality t(j, o)) x;
        nb_eq := jsonb_array_length(p.joueurs) / 2;
        if jsonb_array_length(p.joueurs) < 4 or jsonb_array_length(p.joueurs) % 2 = 1
           or exists (select 1 from jsonb_array_elements(p.joueurs) j group by j->>'equipe' having count(*) <> 2) then
          raise exception 'Il faut des équipes de 2 joueurs (au moins 2 équipes).';
        end if;
        p.scores := array_fill(0, array[nb_eq]);$a$);

  if position('then 10 else 8 end' in d) = 0 or position('generate_series(0, 4) k' in d) = 0 or position('Cette équipe est complète' in d) = 0
     or position('dense_rank()' in d) = 0 or position('((rn - 1) / 2)' in d) = 0 or position('10 joueurs maximum' in d) = 0 then
    raise exception 'motus : un motif n''a pas été trouvé';
  end if;
  execute d;

  -- Nouvelle manche : autant de grilles que d'équipes
  d := pg_get_functiondef('public.mo_nouvelle_manche(public.mo_parties)'::regprocedure);
  if position('for i in 0..1 loop' in d) = 0 then raise exception 'mo_nouvelle_manche : motif introuvable'; end if;
  d := replace(d, 'for i in 0..1 loop', 'for i in 0..(select max((j->>''equipe'')::int) from jsonb_array_elements(p.joueurs) j) loop');
  execute d;
end $$;

-- Message du chat d'équipe
do $$ declare d text; begin
d := pg_get_functiondef('public.motus_chat(text,text)'::regprocedure);
d := replace(d, 'Le chat d''''équipe n''''existe qu''''en 2 contre 2.', 'Le chat d''''équipe n''''existe qu''''en mode équipes.');
execute d; end $$;
