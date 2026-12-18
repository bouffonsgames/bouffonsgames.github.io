-- Produit tests/bestioles-cas.json (cas de référence des tests de regles.js) à partir des fonctions du serveur.
-- Lancer : psql -At -f tests/bestioles-cas.sql > tests/bestioles-cas.json
with cas as (
  select m, bs_prive.offres(m) o from (
    select (select coalesce(jsonb_object_agg(e, jsonb_build_object('id',
              (select k from jsonb_each(bs_prive.config()->'pieces') q(k, v) where v->>'e' = e and g > 0 order by random() limit 1), 'niv', n)) filter (where n > 0), '{}'::jsonb)
            from (select e, floor(random() * 4)::int n from jsonb_array_elements_text(bs_prive.config()->'emplacements') e) z) m
    from generate_series(1, 160) g
  ) x
), avec_choix as (
  select m, o, bs_prive.choisir(m, o, (array['aleatoire','offensif','defensif','combos','fusion','mixte'])[1 + floor(random() * 6)::int]) ch,
    case when jsonb_array_length(o->'liste') >= 2 then jsonb_build_array(o->'liste'->0->>'e', o->'liste'->1->>'e') else jsonb_build_array('nulle_part') end inv
  from cas
)
select jsonb_build_object('config', bs_prive.config(), 'cas', jsonb_agg(jsonb_build_object(
  'm', m, 'stats', bs_prive.stats(m) - 'combos', 'combos', bs_prive.combos(m), 'offres', o, 'choix', ch,
  'resultat', bs_prive.appliquer(m, o, ch), 'valide', bs_prive.choix_valide(o, ch), 'invalide', inv, 'invalide_ok', bs_prive.choix_valide(o, inv))))
from avec_choix;
