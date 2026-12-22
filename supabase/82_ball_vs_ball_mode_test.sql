-- Ball vs Ball : refonte du mode test (partie rapide seulement ; le Classique garde ses billes test normales).
--  · les billes test deviennent des cibles : ni pouvoir ni passif (« sac » : true ; PV et dégâts sont gérés par la simulation)
--  · pret    : lancer le combat dès qu'on a au moins une carte
--  · retour  : au draft, reprendre sa dernière carte ; pendant le placement ou le combat, revenir au draft avec ses cartes
--  · salon   : l'hôte ramène tout le monde au salon
-- La fonction ball_vs_ball est modifiée sur place (le texte complet est dans 81_…) ; chaque morceau doit être trouvé une fois.
create or replace function public.bvb_draft_fini(joueurs jsonb) returns boolean language sql immutable set search_path = '' as $$
  select not exists (select 1 from jsonb_array_elements(joueurs) j
    where not coalesce((j->>'sac')::boolean, false) and not coalesce((j->>'pret')::boolean, false)
      and jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) < 3)
$$;
revoke all on function public.bvb_draft_fini(jsonb) from public, anon, authenticated;

create or replace function public.bvb_combat(p public.bvb_parties) returns public.bvb_parties language plpgsql set search_path = '' as $$
declare n int := jsonb_array_length(p.joueurs);
begin
  select jsonb_agg(case when (j->>'place') is not null and j->'depart' is null then j || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int, n)) else j end order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
  p.statut := 'combat'; p.debut := now() + interval '1500 milliseconds';
  -- contre une cible, l'entraînement n'a pas de fin
  p.fin_phase := case when p.joueurs @> '[{"sac": true}]'::jsonb then null else now() + interval '5 minutes' end;
  p.dernier_evenement := 'Combat !';
  return p;
end $$;

do $patch$
declare d text := pg_get_functiondef('public.ball_vs_ball(text,text,jsonb)'::regprocedure); r text[]; k int;
  morceaux text[][] := array[
    array[$a$          then public.bvb_completer((j - 'depart' - 'cartes' - 'offre' - 'niveaux') ||$a$,
          $b$          and p.mode_test and p.mode = 'rapide'
          then (j - 'depart' - 'offre') || jsonb_build_object('place', o - 1, 'cartes', '[]'::jsonb, 'niveaux', '[]'::jsonb, 'sac', true, 'depart', public.bvb_depart_hasard((o - 1)::int, n))
          when coalesce((j->>'test')::boolean, false)
          then public.bvb_completer((j - 'depart' - 'cartes' - 'offre' - 'niveaux' - 'sac') ||$b$, '1'],
    array[$a$else (j - 'depart' - 'cartes' - 'niveaux') ||$a$, $b$else (j - 'depart' - 'cartes' - 'niveaux' - 'pret') ||$b$, '1'],
    array[$a$interval '180 seconds'$a$, $b$interval '15 minutes'$b$, '1'],
    array[$a$if not exists (select 1 from jsonb_array_elements(p.joueurs) j where jsonb_array_length(coalesce(j->'cartes', '[]'::jsonb)) < 3) then$a$,
          $b$if public.bvb_draft_fini(p.joueurs) then$b$, '1'],
    array[$a$p.fin_phase := now() + interval '30 seconds'; p.dernier_evenement := 'Choisissez votre départ !';$a$,
          $b$p.fin_phase := now() + case when p.mode_test then interval '10 minutes' else interval '30 seconds' end; p.dernier_evenement := 'Choisissez votre départ !';$b$, '2'],
    array[$a$select jsonb_agg(public.bvb_completer(j, p.rangs) order by o)$a$,
          $b$select jsonb_agg(case when coalesce((j->>'sac')::boolean, false) or coalesce((j->>'pret')::boolean, false) then j else public.bvb_completer(j, p.rangs) end order by o)$b$, '1'],
    array[$a$  elsif action = 'choisir' then
    raise exception 'Ce n''est pas le moment.';$a$,
$b$  elsif action = 'pret' then   -- mode test : on lance sans prendre les cartes suivantes
    if not p.mode_test or p.mode <> 'rapide' or p.statut <> 'draft' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    if jsonb_array_length(coalesce(moi_j->'cartes', '[]'::jsonb)) < 1 then raise exception 'Choisis d''abord une carte.'; end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || '{"pret": true}'::jsonb else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if public.bvb_draft_fini(p.joueurs) then
      p.statut := 'placement'; p.fin_phase := now() + interval '10 minutes'; p.dernier_evenement := 'Choisissez votre départ !';
    end if;

  elsif action = 'retour' then   -- mode test : corriger ses cartes
    if not p.mode_test or p.mode <> 'rapide' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    if p.statut = 'draft' then
      n := jsonb_array_length(coalesce(moi_j->'cartes', '[]'::jsonb)) - 1;
      if n < 0 then raise exception 'Tu n''as pas encore de carte.'; end if;
      select jsonb_agg(case when j->>'id' = moi::text then (j - 'pret') || jsonb_build_object('cartes', (j->'cartes') - n, 'niveaux', (j->'niveaux') - n,
            'offre', public.bvb_offre_partie(n, true, (p.rangs->>n)::int, (j->'cartes') - n)) else j end order by o)
        into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    elsif p.statut in ('placement', 'combat', 'finie') then
      if p.hote <> moi then raise exception 'Seul l''hôte peut revenir au choix des cartes.'; end if;
      n := jsonb_array_length(p.joueurs);
      select jsonb_agg(case when coalesce((j->>'sac')::boolean, false) then j || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int, n))
                            else j - 'depart' - 'pret' end order by o)
        into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
      p.statut := 'draft'; p.numero := p.numero + 1; p.debut := null; p.resultat := null; p.gagnant := null; p.raison := null;
      p.fin_phase := now() + interval '15 minutes'; p.dernier_evenement := 'Retour au choix des cartes.';
    else raise exception 'Ce n''est pas le moment.';
    end if;

  elsif action = 'salon' then   -- mode test : retour au menu de la partie
    if not p.mode_test then raise exception 'Réservé au mode test.'; end if;
    if p.hote <> moi then raise exception 'Seul l''hôte peut revenir au menu.'; end if;
    select jsonb_agg(j - 'depart' - 'cartes' - 'offre' - 'niveaux' - 'place' - 'sac' - 'pret' order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    p.statut := 'salon'; p.debut := null; p.fin_phase := null; p.resultat := null; p.gagnant := null; p.raison := null;
    p.dernier_evenement := 'Retour au menu.';

  elsif action = 'choisir' then
    raise exception 'Ce n''est pas le moment.';$b$, '1']];
begin
  foreach r slice 1 in array morceaux loop
    k := (length(d) - length(replace(d, r[1], ''))) / length(r[1]);
    if k <> r[3]::int then raise exception 'Morceau trouvé % fois au lieu de % : %', k, r[3], left(r[1], 70); end if;
    d := replace(d, r[1], r[2]);
  end loop;
  execute d;
end $patch$;
