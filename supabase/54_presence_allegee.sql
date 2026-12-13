-- Présence allégée : pendant une partie, les pages ne « battent » plus que toutes les 10 s (5 s dans le salon).
-- On garde donc une marge de 35 s pour « Ta partie continue » (mes_salons) et « ami en partie » (amis_activite).
do $$ declare d text; begin
d := pg_get_functiondef('public.mes_salons()'::regprocedure);
execute replace(d, 's.vu_le > now() - interval ''15 seconds''', 's.vu_le > now() - interval ''35 seconds''');
d := pg_get_functiondef('public.amis_activite()'::regprocedure);
execute replace(d, 'sp.vu_le > now() - interval ''12 seconds''', 'sp.vu_le > now() - interval ''35 seconds''');
end $$;
