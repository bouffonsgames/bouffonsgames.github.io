-- Ball vs Ball : sorti pour tout le monde (29 décembre). Plus de mode test ni de pouvoirs Prismatiques imposés.
-- bvb_acces reste appelée par les autres fonctions : pour remettre le jeu en maintenance, reprendre sa version de supabase/95 et avant.
-- bvb_acces_maintenance.tirage : le compte qui voit la simulation (bvb_tirage_permis).
create or replace function public.bvb_acces(p_code text default null) returns boolean language sql stable security definer set search_path to '' as $f$ select true $f$;
do $maj$
declare d text := pg_get_functiondef('public.ball_vs_ball(text,text,jsonb)'::regprocedure); r record;
begin
  for r in select * from (values
    ('if not public.bvb_acces() then raise exception ''Le mode test est réservé aux testeurs.'' using errcode = ''42501''; end if;', 'raise exception ''Le mode test n''''existe plus.'' using errcode = ''42501'';'),
    ('if not public.bvb_tirage_permis() then raise exception ''Ce réglage est réservé.'' using errcode = ''42501''; end if;', 'raise exception ''Ce réglage n''''existe plus.'' using errcode = ''42501'';'),
    ('if p.hote <> moi then raise exception ''Seul l''''hôte peut lancer.''; end if;', 'if p.hote <> moi then raise exception ''Seul l''''hôte peut lancer.''; end if;' || E'\n    p.mode_test := false; p.rang_force := null;   -- vieux salons')
  ) as v(a, b) loop
    if (length(d) - length(replace(d, r.a, ''))) / length(r.a) <> 1 then raise exception 'Texte introuvable dans ball_vs_ball : %', r.a; end if;
    d := replace(d, r.a, r.b);
  end loop;
  execute d;
end $maj$;
