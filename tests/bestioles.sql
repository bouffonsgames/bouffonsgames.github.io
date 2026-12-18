-- Tests de Bestioles v4, monstre guerrier : arme, armure, pouvoir (règles, invariants des combats, partie complète, concurrence).
-- Tout est exécuté dans une transaction annulée : aucune donnée n'est conservée.
-- Lancer : psql -f tests/bestioles.sql (ou coller dans l'éditeur SQL de Supabase). Échec = exception « ÉCHEC … ».
begin;
do $test$
declare
  frosty uuid := '23461866-dfce-4fad-b374-ae6f7335166e';
  c jsonb := bs_prive.config();
  autre uuid;
  o jsonb; r jsonb; d jsonb; m jsonb; p jsonb; code text; pid uuid; k int; n int; i int; e jsonb; prec jsonb; ok boolean;
  ev jsonb; dernier_etourdi int[]; tours_q int[]; vus text[]; manche_avant int; ids jsonb;
begin
  select id into autre from public.joueurs where id <> frosty and pseudo is not null order by cree_le limit 1;

  -- ---------------------------------------------------------------- Propositions de greffe
  for i in 1..200 loop
    -- créature au hasard (niveaux 0 à 3 par emplacement)
    m := '{}'::jsonb;
    for e in select x from jsonb_array_elements(bs_prive.config()->'emplacements') x loop
      n := floor(random() * 4)::int;
      if n > 0 then
        m := m || jsonb_build_object(e #>> '{}', jsonb_build_object('id',
          (select k2 from jsonb_each(bs_prive.config()->'pieces') q(k2, v) where v->>'e' = e #>> '{}' order by random() limit 1), 'niv', n));
      end if;
    end loop;
    o := bs_prive.offres(m);
    for e in select x from jsonb_array_elements(o->'liste') x loop
      if (e->>'niv')::int > 3 then raise exception 'ÉCHEC offre au-delà du niveau 3 : %', o; end if;
      if m ? (e->>'e') and m->(e->>'e')->>'id' <> e->>'id' then raise exception 'ÉCHEC remplacement proposé : % / %', m, o; end if;
      if m ? (e->>'e') and (m->(e->>'e')->>'niv')::int >= 3 then raise exception 'ÉCHEC pièce de niveau 3 proposée'; end if;
    end loop;
    if jsonb_array_length(o->'liste') >= 1 and (o->>'requis')::int <> 1 then raise exception 'ÉCHEC requis attendu 1'; end if;
    if jsonb_array_length(o->'liste') > 3 then raise exception 'ÉCHEC plus de 3 cartes'; end if;
    -- une carte par emplacement au plus
    if (select count(distinct x->>'e') from jsonb_array_elements(o->'liste') x) <> jsonb_array_length(o->'liste') then raise exception 'ÉCHEC deux cartes pour le même emplacement : %', o; end if;
    if jsonb_array_length(o->'liste') = 0 and (o->>'requis')::int <> 0 then raise exception 'ÉCHEC requis attendu 0'; end if;
    -- un choix automatique est toujours légal et ne dépasse jamais le niveau 3
    r := bs_prive.choisir(m, o, (array['aleatoire','offensif','defensif','combos','fusion','mixte'])[1 + floor(random() * 6)::int]);
    if not bs_prive.choix_valide(o, r) then raise exception 'ÉCHEC choix automatique illégal : % pour %', r, o; end if;
    r := bs_prive.appliquer(m, o, r);
    for e in select v from jsonb_each(r->'morceaux') q(k2, v) loop
      if (e->>'niv')::int > 3 then raise exception 'ÉCHEC niveau > 3 après greffe'; end if;
    end loop;
    -- aucune pièce équipée n'est jamais remplacée ni perdue
    if exists (select 1 from jsonb_each(m) q(k2, v) where r->'morceaux'->k2->>'id' is distinct from v->>'id' or (r->'morceaux'->k2->>'niv')::int < (v->>'niv')::int) then
      raise exception 'ÉCHEC pièce perdue ou remplacée : % -> %', m, r->'morceaux';
    end if;
  end loop;

  -- Un seul choix parmi trois cartes (arme, armure, pouvoir)
  o := bs_prive.offres('{}');
  if jsonb_array_length(o->'liste') <> 3 or (o->>'requis')::int <> 1 then raise exception 'ÉCHEC 3 cartes et 1 choix attendus : %', o; end if;
  if not (o->'liste' @> '[{"e":"arme"},{"e":"armure"},{"e":"pouvoir"}]') then raise exception 'ÉCHEC une carte par emplacement : %', o; end if;
  if bs_prive.choix_valide(o, jsonb_build_array(o->'liste'->0->>'e', o->'liste'->1->>'e')) then raise exception 'ÉCHEC deux choix acceptés'; end if;
  if bs_prive.choix_valide(o, '["nulle_part"]') then raise exception 'ÉCHEC emplacement inconnu accepté'; end if;
  if bs_prive.choix_valide(o, '[]') then raise exception 'ÉCHEC choix vide accepté'; end if;
  if not bs_prive.choix_valide(o, jsonb_build_array(o->'liste'->2->>'e')) then raise exception 'ÉCHEC choix légal refusé'; end if;
  -- Fusion : la carte d'un emplacement occupé est la même pièce au niveau suivant
  m := '{"arme":{"id":"pince","niv":2},"armure":{"id":"carapace","niv":3}}';
  o := bs_prive.offres(m);
  if jsonb_array_length(o->'liste') <> 2 or not (o->'liste' @> '[{"e":"arme","id":"pince","niv":3,"type":"fusion"}]') then raise exception 'ÉCHEC fusion proposée : %', o; end if;
  if bs_prive.appliquer(m, o, '["arme"]')->'morceaux'->'arme'->>'niv' <> '3' then raise exception 'ÉCHEC fusion non appliquée'; end if;
  m := '{"arme":{"id":"pince","niv":3},"armure":{"id":"carapace","niv":3},"pouvoir":{"id":"ailes","niv":3}}';
  if (bs_prive.offres(m)->>'requis')::int <> 0 then raise exception 'ÉCHEC créature complète'; end if;

  -- ---------------------------------------------------------------- Combos et caractéristiques
  if bs_prive.version_combo(c, '{"pouvoir":{"id":"ailes","niv":3},"arme":{"id":"dard","niv":1}}', 'guepe') <> 1 then raise exception 'ÉCHEC version combo = plus petit niveau'; end if;
  if bs_prive.version_combo(c, '{"pouvoir":{"id":"ailes","niv":2},"arme":{"id":"dard","niv":3}}', 'guepe') <> 2 then raise exception 'ÉCHEC version combo 2'; end if;
  if bs_prive.version_combo(c, '{"pouvoir":{"id":"ailes","niv":2}}', 'guepe') <> 0 then raise exception 'ÉCHEC combo sans les deux pièces'; end if;
  -- chaque combo associe une arme à une armure ou un pouvoir (toujours réalisable)
  if exists (select 1 from jsonb_each(c->'combos') q(k2, v) where c->'pieces'->(v->'pieces'->>0)->>'e' = c->'pieces'->(v->'pieces'->>1)->>'e') then raise exception 'ÉCHEC combo impossible (même emplacement)'; end if;
  -- Caractéristiques calculées à partir de la configuration (aucune valeur recopiée)
  r := bs_prive.stats('{"arme":{"id":"griffes","niv":3},"armure":{"id":"carapace","niv":3}}');
  if (r->>'pv')::int <> (c->'base'->>'pv')::int + bs_prive.val(c, 'carapace', 3, 'pv')
     or (r->>'def')::int <> bs_prive.val(c, 'carapace', 3, 'red')
     or (r->>'atq')::int <> bs_prive.val(c, 'griffes', 3, 'atq') or (r->>'frappes')::int <> bs_prive.val(c, 'griffes', 3, 'frappes') then
    raise exception 'ÉCHEC stats griffes + carapace : %', r;
  end if;
  r := bs_prive.stats('{"armure":{"id":"cornes","niv":2},"pouvoir":{"id":"lievre","niv":3}}');
  if (r->>'pv')::int <> (c->'base'->>'pv')::int + bs_prive.val(c, 'cornes', 2, 'pv') + bs_prive.val(c, 'lievre', 3, 'pv') or (r->>'atq')::int <> (c->'base'->>'atq')::int then raise exception 'ÉCHEC stats cornes + lièvre : %', r; end if;
  -- Pénalités : 2 + (manche - 1) / 2, plus un supplément quand beaucoup de bestioles sont en vie
  if bs_prive.perte(1, 2) <> 2 or bs_prive.perte(2, 2) <> 2 or bs_prive.perte(3, 2) <> 3 or bs_prive.perte(9, 2) <> 6 then raise exception 'ÉCHEC pénalités à 2 joueurs'; end if;
  if bs_prive.perte(1, 8) <> 2 then raise exception 'ÉCHEC pas de supplément à la manche 1'; end if;
  if bs_prive.perte(4, 8) <> 3 + least(3 * coalesce((c->'perte'->>'rampe')::int, 1), (8 - (c->'perte'->>'vivants_min')::int) / (c->'perte'->>'par_vivants')::int) then raise exception 'ÉCHEC pénalité à 8 joueurs'; end if;
  -- personne ne peut être éliminé avant la manche 4, même à 8 joueurs
  if bs_prive.perte(1, 8) + bs_prive.perte(2, 8) + bs_prive.perte(3, 8) >= (c->>'pv_partie')::int then raise exception 'ÉCHEC élimination possible avant la manche 4'; end if;
  if bs_prive.perte(1, 1) <> 2 then raise exception 'ÉCHEC pénalité en solo'; end if;

  -- ---------------------------------------------------------------- Valeurs précises des pouvoirs
  n := (c->'base'->>'atq')::int;
  -- Charge des sabots niv 1 : premier coup = attaque + bonus (×1,5 en critique)
  for i in 1..30 loop
    d := bs_prive.duel('{"pouvoir":{"id":"sabots","niv":1}}', '{}', 'ruse', 'ruse');
    select x into ev from jsonb_array_elements(d->'journal') x where x->>'q' = '0' and x->>'k' = 'coup' limit 1;
    if (ev->>'d')::int not in (n + bs_prive.val(c, 'sabots', 1, 'plus')::int, round((n + bs_prive.val(c, 'sabots', 1, 'plus')) * 1.5)::int) or not (ev->'x'->'p' ? 'charge') then raise exception 'ÉCHEC charge des sabots : %', ev; end if;
  end loop;
  -- Carapace niv 3 : la protection est retirée de chaque coup (minimum 1), critique compris
  k := bs_prive.val(c, 'carapace', 3, 'red');
  d := bs_prive.duel('{}', '{"armure":{"id":"carapace","niv":3}}', 'ruse', 'ruse');
  if exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'coup' and x->>'q' = '0' and (x->>'d')::int not in (greatest(1, n - k), greatest(1, round(n * 1.5)::int - k))) then raise exception 'ÉCHEC carapace'; end if;
  if (d->'pvmax'->>1)::int <> (c->'base'->>'pv')::int + bs_prive.val(c, 'carapace', 3, 'pv') then raise exception 'ÉCHEC PV bonus de la carapace'; end if;
  -- Massue : le coup écrasant (toutes les N attaques) ignore la carapace
  d := bs_prive.duel('{"arme":{"id":"massue","niv":2}}', '{"armure":{"id":"carapace","niv":3}}', 'ruse', 'ruse');
  if not exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'coup' and x->>'q' = '0' and x->'x'->'p' ? 'ecrasement'
     and (x->>'d')::int in (bs_prive.val(c, 'massue', 2, 'atq') + bs_prive.val(c, 'massue', 2, 'plus'), round((bs_prive.val(c, 'massue', 2, 'atq') + bs_prive.val(c, 'massue', 2, 'plus')) * 1.5))) then raise exception 'ÉCHEC coup écrasant : %', d->'journal'; end if;
  -- Griffes : plusieurs coups par attaque
  d := bs_prive.duel('{"arme":{"id":"griffes","niv":3}}', '{}', 'ruse', 'ruse');
  if (d->'bilan'->0->>'coups')::int < 2 * bs_prive.val(c, 'griffes', 3, 'frappes') then raise exception 'ÉCHEC griffes'; end if;
  -- Piques : chaque coup reçu renvoie des dégâts à l'attaquant
  d := bs_prive.duel('{}', '{"armure":{"id":"epines","niv":2}}', 'ruse', 'ruse');
  if not exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'renvoi' and (x->>'d')::int = bs_prive.val(c, 'epines', 2, 'renvoi')) then raise exception 'ÉCHEC réflexion des piques'; end if;
  -- Écailles : régénération jamais au-dessus du maximum
  d := bs_prive.duel('{"arme":{"id":"griffes","niv":2}}', '{"armure":{"id":"ecailles","niv":3}}', 'ruse', 'ruse');
  if not exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'regen') then raise exception 'ÉCHEC pas de régénération'; end if;
  if exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'regen' and ((x->'pv'->>1)::int > (d->'pvmax'->>1)::int or (x->>'d')::int > bs_prive.val(c, 'ecailles', 3, 'regen'))) then raise exception 'ÉCHEC régénération'; end if;
  -- Dard : le poison ne s'additionne pas, il se renouvelle
  d := bs_prive.duel('{"arme":{"id":"dard","niv":3}}', '{}', 'ruse', 'ruse');
  if exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'poison' and (x->>'d')::int <> bs_prive.val(c, 'dard', 3, 'poison')) then raise exception 'ÉCHEC poison'; end if;
  -- Ailes niv 1 : exactement une attaque reçue sur N esquivée (sans prémonition en face)
  d := bs_prive.duel('{}', '{"pouvoir":{"id":"ailes","niv":1}}', 'ruse', 'ruse');
  i := (select count(*) from jsonb_array_elements(d->'journal') x where x->>'q' = '0' and x->>'k' in ('coup', 'esquive'));
  if (d->'bilan'->1->>'esquives')::int <> i / bs_prive.val(c, 'ailes', 1, 'tous')::int then raise exception 'ÉCHEC rythme des ailes : % esquives pour % attaques', d->'bilan'->1->>'esquives', i; end if;
  -- Œil : la prémonition n'est jamais esquivée et est toujours critique
  d := bs_prive.duel('{"pouvoir":{"id":"oeil","niv":3}}', '{"pouvoir":{"id":"ailes","niv":3}}', 'ruse', 'ruse');
  if exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'coup' and x->'x'->'p' ? 'premonition' and not (x->'x'->>'crit')::boolean) then raise exception 'ÉCHEC prémonition non critique'; end if;
  -- Pince niv 3 : l'adversaire perd des tours ; casque à cornes niv 3 : jamais étourdi
  d := bs_prive.duel('{"arme":{"id":"pince","niv":3}}', '{}', 'ruse', 'ruse');
  if (d->'bilan'->0->>'etourdis')::int < 1 then raise exception 'ÉCHEC étreinte de la pince'; end if;
  d := bs_prive.duel('{"arme":{"id":"pince","niv":3}}', '{"armure":{"id":"cornes","niv":3}}', 'ruse', 'ruse');
  if (d->'bilan'->0->>'etourdis')::int <> 0 then raise exception 'ÉCHEC casque à cornes étourdi'; end if;
  -- Lièvre : frappe en premier
  d := bs_prive.duel('{}', '{"pouvoir":{"id":"lievre","niv":1}}', 'ruse', 'ruse');
  if (d->>'demarre')::int <> 1 then raise exception 'ÉCHEC initiative du lièvre'; end if;
  -- Posture gagnante : +1 dégât une attaque sur deux, jamais pour le perdant
  d := bs_prive.duel('{}', '{}', 'agressif', 'ruse');
  if exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'coup' and x->>'q' = '0' and (x->>'d')::int not in (n, n + 1, round(n * 1.5)::int, round((n + 1) * 1.5)::int)) then raise exception 'ÉCHEC bonus de posture : %', d->'journal'; end if;
  if exists (select 1 from jsonb_array_elements(d->'journal') x where x->>'k' = 'coup' and x->>'q' = '1' and (x->>'d')::int not in (n, round(n * 1.5)::int)) then raise exception 'ÉCHEC posture perdante : %', d->'journal'; end if;
  if not (d->'posture_gagne'->>0)::boolean or (d->'posture_gagne'->>1)::boolean then raise exception 'ÉCHEC posture_gagne'; end if;

  -- ---------------------------------------------------------------- Invariants sur 400 duels au hasard
  for i in 1..400 loop
    m := '{}'::jsonb; prec := '{}'::jsonb;
    for e in select x from jsonb_array_elements(bs_prive.config()->'emplacements') x loop
      if random() < .75 then m := m || jsonb_build_object(e #>> '{}', jsonb_build_object('id', (select k2 from jsonb_each(bs_prive.config()->'pieces') q(k2, v) where v->>'e' = e #>> '{}' order by random() limit 1), 'niv', 1 + floor(random() * 3)::int)); end if;
      if random() < .75 then prec := prec || jsonb_build_object(e #>> '{}', jsonb_build_object('id', (select k2 from jsonb_each(bs_prive.config()->'pieces') q(k2, v) where v->>'e' = e #>> '{}' order by random() limit 1), 'niv', 1 + floor(random() * 3)::int)); end if;
    end loop;
    d := bs_prive.duel(m, prec, (array['agressif','prudent','ruse'])[1 + floor(random() * 3)::int], (array['agressif','prudent','ruse'])[1 + floor(random() * 3)::int]);
    if (d->>'tours')::int > 40 then raise exception 'ÉCHEC plus de 40 tours'; end if;
    if jsonb_array_length(d->'journal') > 400 then raise exception 'ÉCHEC journal démesuré'; end if;
    dernier_etourdi := array[-10, -10]; tours_q := array[0, 0];
    for ev in select x from jsonb_array_elements(d->'journal') x loop
      if ev->>'k' = 'coup' and (ev->>'d')::int < 1 then raise exception 'ÉCHEC dégâts < 1'; end if;
      if ev->>'k' = 'regen' and (ev->>'d')::int > 6 then raise exception 'ÉCHEC régénération > 6'; end if;
      if ev->>'k' = 'poison' and (ev->>'d')::int > 6 then raise exception 'ÉCHEC poison multiplié'; end if;
      if (ev->'pv'->>0)::int > (d->'pvmax'->>0)::int or (ev->'pv'->>1)::int > (d->'pvmax'->>1)::int then raise exception 'ÉCHEC soin au-delà du maximum'; end if;
      -- entre deux tours perdus d'une même créature, elle doit avoir agi au moins une fois
      if ev->>'k' in ('coup', 'esquive') then tours_q[(ev->>'q')::int + 1] := 1; end if;
      if ev->>'k' = 'etourdi' then
        if dernier_etourdi[(ev->>'q')::int + 1] = 1 and tours_q[(ev->>'q')::int + 1] = 0 then raise exception 'ÉCHEC deux tours d''étourdissement consécutifs : %', d->'journal'; end if;
        dernier_etourdi[(ev->>'q')::int + 1] := 1; tours_q[(ev->>'q')::int + 1] := 0;
      end if;
    end loop;
    -- pas de réflexion en chaîne : jamais deux renvois de suite
    if exists (select 1 from jsonb_array_elements(d->'journal') with ordinality a(ea, oa) join jsonb_array_elements(d->'journal') with ordinality b(eb, ob) on ob = oa + 1
               where ea->>'k' = 'renvoi' and eb->>'k' = 'renvoi') then raise exception 'ÉCHEC réflexion en chaîne'; end if;
  end loop;

  -- ---------------------------------------------------------------- Partie complète : Frosty + 3 robots
  perform set_config('request.jwt.claims', json_build_object('sub', autre, 'role', 'authenticated')::text, true);
  begin perform public.bestioles('creer'); raise exception 'ÉCHEC maintenance : un autre compte crée une partie'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  perform set_config('request.jwt.claims', json_build_object('sub', frosty, 'role', 'authenticated')::text, true);
  p := public.bestioles('creer'); code := p->>'code'; pid := (p->>'id')::uuid;
  for i in 1..3 loop p := public.bestioles('robot', code); end loop;
  p := public.bestioles('lancer', code);
  if p->>'statut' <> 'greffe' or jsonb_array_length(p->'joueurs') <> 4 then raise exception 'ÉCHEC lancement : %', p; end if;
  -- double clic sur Lancer : rien ne change
  r := public.bestioles('lancer', code);
  if (r->>'manche')::int <> 1 then raise exception 'ÉCHEC double lancement'; end if;
  -- la posture n'est jamais visible dans l'état public
  if (p::text like '%agressif%' or p::text like '%prudent%' or p::text like '%"ruse"%') then raise exception 'ÉCHEC posture visible pendant la greffe'; end if;
  -- choix illégal refusé
  begin perform public.bestioles('valider', code, '{"emplacements": ["arme", "armure"], "posture": "ruse"}'); raise exception 'ÉCHEC choix illégal accepté'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.bestioles('valider', code, '{"emplacements": [], "posture": "ruse"}'); raise exception 'ÉCHEC choix vide accepté'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  n := 0; prec := null;
  while p->>'statut' <> 'finie' and n < 60 loop
    n := n + 1;
    if p->>'statut' = 'greffe' then
      select x into e from jsonb_array_elements(p->'joueurs') x where x->>'id' = frosty::text;
      if (e->>'vivant')::boolean then
        manche_avant := (p->>'manche')::int;
        o := e->'offres';
        r := bs_prive.choisir(e->'morceaux', o, 'mixte');
        p := public.bestioles('valider', code, jsonb_build_object('emplacements', r, 'posture', 'agressif'));
        -- double validation : idempotente
        p := public.bestioles('valider', code, jsonb_build_object('emplacements', r, 'posture', 'prudent'));
        if (select count(*) from bs_prive.choix where partie_id = pid and manche = manche_avant and joueur = frosty) <> 1 then raise exception 'ÉCHEC choix enregistré deux fois'; end if;
        if (select posture from bs_prive.choix where partie_id = pid and manche = manche_avant and joueur = frosty) <> 'agressif' then raise exception 'ÉCHEC choix modifié après validation'; end if;
      else
        update public.bs_parties set fin_phase = now() - interval '1 second' where id = pid;
        p := public.bestioles('temps', code);
      end if;
    end if;
    if p->>'statut' = 'combat' then
      -- greffes appliquées : aucune pièce perdue, aucune au-delà du niveau 3
      for e in select x from jsonb_array_elements(p->'joueurs') x where (x->>'vivant')::boolean loop
        if exists (select 1 from jsonb_each(coalesce(e->'precedent', '{}'::jsonb)) q(k2, v) where e->'morceaux'->k2->>'id' is distinct from v->>'id') then raise exception 'ÉCHEC pièce remplacée en partie'; end if;
        if exists (select 1 from jsonb_each(e->'morceaux') q(k2, v) where (v->>'niv')::int > 3) then raise exception 'ÉCHEC niveau > 3 en partie'; end if;
      end loop;
      manche_avant := (p->>'manche')::int;
      update public.bs_parties set fin_phase = now() - interval '1 second' where id = pid;
      p := public.bestioles('temps', code);
      -- deuxième appel concurrent : la manche n'avance pas deux fois
      r := public.bestioles('temps', code);
      if (r->>'manche')::int <> (p->>'manche')::int or r->>'statut' <> p->>'statut' then raise exception 'ÉCHEC double avancement : % puis %', p->>'manche', r->>'manche'; end if;
      if p->>'statut' <> 'finie' and (p->>'manche')::int <> manche_avant + 1 then raise exception 'ÉCHEC manche suivante'; end if;
    end if;
  end loop;
  if p->>'statut' <> 'finie' then raise exception 'ÉCHEC la partie ne se termine pas (% manches)', p->>'manche'; end if;
  if (select count(*) from jsonb_array_elements(p->'joueurs') x where (x->>'vivant')::boolean) > 1 then raise exception 'ÉCHEC plusieurs survivants'; end if;
  if exists (select 1 from jsonb_array_elements(p->'joueurs') x where not (x->>'vivant')::boolean and (x->>'pv')::int > 0) then raise exception 'ÉCHEC éliminé avec des PV'; end if;
  if (select sum((x->'stats'->>'victoires')::int) from jsonb_array_elements(p->'joueurs') x) < 1 then raise exception 'ÉCHEC statistiques de victoires'; end if;
  -- Rejouer : remise à zéro complète
  p := public.bestioles('rejouer', code);
  if (p->>'manche')::int <> 1 or exists (select 1 from jsonb_array_elements(p->'joueurs') x where (x->>'pv')::int <> 15 or x->'morceaux' <> '{}'::jsonb or (x->'stats'->>'victoires')::int <> 0) then
    raise exception 'ÉCHEC rejouer ne remet pas tout à zéro';
  end if;
  -- Robots seuls après élimination de l'humain : greffe accélérée (2 s)
  update public.bs_parties set joueurs = jsonb_set(joueurs, '{0,vivant}', 'false') where id = pid;
  update public.bs_parties set fin_phase = now() - interval '1 second' where id = pid;
  p := public.bestioles('temps', code);
  update public.bs_parties set fin_phase = now() - interval '1 second' where id = pid;
  p := public.bestioles('temps', code);
  if p->>'statut' = 'greffe' and p->>'fin_phase' is not null and (p->>'fin_phase')::timestamptz > now() + interval '5 seconds' then raise exception 'ÉCHEC greffe des robots non accélérée'; end if;

  raise notice 'Bestioles : tous les tests sont passés (% itérations de partie)', n;
end $test$;
rollback;
