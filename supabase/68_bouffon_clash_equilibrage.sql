-- Bouffon Clash, équilibrage du 16/12/2026 (parties de 3 manches → 15 à 17 en simulation).
-- 1. Stats des cartes : PV 400-535 et attaque 22-35 selon la rareté (cartes.js puis outils/bc_sync.py).
-- 2. Krimi Jeu des Mèmes : Bombardement 6 × 20 (au lieu de 6 × 30).
--    GP Zennadi x GP Vouille : Respect des anciens 25 % (au lieu de 50 %), Alliance familiale recharge 6 et soin 30.
-- 3. Bouff'Power plafonné à 5 :
do $$
declare f text; m text;
begin
  f := pg_get_functiondef('public.bouffon_clash(text, text, jsonb)'::regprocedure);
  m := replace(f, $q$jsonb_build_object('energie', coalesce((j->>'energie')::int, 0) + v)$q$, $q$jsonb_build_object('energie', least(5, coalesce((j->>'energie')::int, 0) + v))$q$);
  if m = f then raise exception 'patch énergie raté'; end if;
  execute m;
end $$;
