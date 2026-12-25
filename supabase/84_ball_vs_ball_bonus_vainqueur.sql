-- Ball vs Ball, mode Classique : le vainqueur d'une manche améliore un passif de plus, après son choix normal.
-- La règle ne s'applique qu'aux parties lancées par une page à jour (option « bonus » de lancer / rejouer) : les parties en cours ne changent pas.
-- Par joueur : gagnant_manche (a droit au bonus), etape = 'bonus' (son choix normal est fait, il lui reste le bonus), premier_choix (ce choix normal).
alter table public.bvb_parties add column if not exists bonus_vainqueur boolean not null default false;

-- Un joueur vient de faire un choix : le vainqueur passe au bonus, les autres ont fini.
create or replace function public.bvb_apres_choix(j jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case
    when j->>'etape' = 'bonus' then j || jsonb_build_object('choix_fait', true, 'etape', null, 'gagnant_manche', false)
    when coalesce((j->>'gagnant_manche')::boolean, false)
         and exists (select 1 from jsonb_array_elements(public.bvb_niveaux(j)) with ordinality as x(v, o) where o > 1 and (v #>> '{}')::int < 3)
      then j || jsonb_build_object('choix_fait', false, 'etape', 'bonus', 'premier_choix', j->'dernier_choix')
    else j || jsonb_build_object('choix_fait', true) end
$$;

-- L'ancien choix au hasard, inchangé, prend le nom bvb_choix_seul ; bvb_choix_auto fait en plus le bonus s'il reste à faire.
do $m$
declare d text := pg_get_functiondef('public.bvb_choix_auto(jsonb,integer,integer)'::regprocedure);
begin
  if to_regprocedure('public.bvb_choix_seul(jsonb,integer,integer)') is null then
    execute replace(d, 'FUNCTION public.bvb_choix_auto(', 'FUNCTION public.bvb_choix_seul(');
  end if;
end $m$;
create or replace function public.bvb_choix_auto(j jsonb, manche int, rang int) returns jsonb language plpgsql set search_path = '' as $$
declare r jsonb := j; i int; nvx jsonb;
begin
  if coalesce((j->>'choix_fait')::boolean, false) then return j; end if;
  if j->>'etape' is distinct from 'bonus' then r := public.bvb_apres_choix(public.bvb_choix_seul(j, manche, rang)); end if;
  if coalesce((r->>'choix_fait')::boolean, false) then return r; end if;
  nvx := public.bvb_niveaux(r);
  select (o - 1)::int into i from jsonb_array_elements(nvx) with ordinality as x(v, o) where o > 1 and (v #>> '{}')::int < 3 order by random() limit 1;
  if i is not null then
    r := r || jsonb_build_object('niveaux', jsonb_set(nvx, array[i::text], to_jsonb((nvx->>i)::int + 1)),
      'dernier_choix', jsonb_build_object('type', 'amelioration', 'carte', r->'cartes'->>i, 'niveau', (nvx->>i)::int + 1, 'auto', true));
  end if;
  return public.bvb_apres_choix(r);
end $$;
revoke all on function public.bvb_apres_choix(jsonb), public.bvb_choix_seul(jsonb, int, int), public.bvb_choix_auto(jsonb, int, int) from public, anon, authenticated;

-- Les autres fonctions sont retouchées sur place : chaque morceau remplacé doit exister exactement le bon nombre de fois, sinon tout est annulé.
create or replace function pg_temp.retouche(d text, avant text, apres text, fois int default 1) returns text language plpgsql as $$
begin
  if (length(d) - length(replace(d, avant, ''))) / length(avant) <> fois then raise exception 'Morceau introuvable : %', avant; end if;
  return replace(d, avant, apres);
end $$;
do $m$
declare d text;
begin
  -- Entre deux manches : on note qui a gagné la précédente.
  d := pg_get_functiondef('public.bvb_ouvrir_choix(public.bvb_parties)'::regprocedure);
  d := pg_temp.retouche(d, 'where (v #>> ''{}'')::int < 3)) end as j',
    'where (v #>> ''{}'')::int < 3)) end
                  || jsonb_build_object(''gagnant_manche'', p.bonus_vainqueur and coalesce((j->>''place'')::int = (p.resultat->>''gagnant'')::int, false), ''etape'', null, ''premier_choix'', null) as j');
  execute d;

  d := pg_get_functiondef('public.ball_vs_ball(text,text,jsonb)'::regprocedure);
  d := pg_temp.retouche(d, 'p.partis := ''[]''::jsonb; p.rang_choix := null;',
    'p.partis := ''[]''::jsonb; p.rang_choix := null;
    p.bonus_vainqueur := p.mode = ''classique'' and coalesce(options->>''bonus'', '''') = ''true'';');
  d := pg_temp.retouche(d, '''choix_fait'', false, ''dernier_choix'', null) order by o)', '''choix_fait'', false, ''dernier_choix'', null, ''gagnant_manche'', false, ''etape'', null, ''premier_choix'', null) order by o)');
  -- choisir, manches 2 et 4
  d := pg_temp.retouche(d, 'then j || jsonb_build_object(
          ''cartes'', coalesce(j->''cartes'', ''[]''::jsonb) || to_jsonb(essai), ''niveaux''', 'then public.bvb_apres_choix(j || jsonb_build_object(
          ''cartes'', coalesce(j->''cartes'', ''[]''::jsonb) || to_jsonb(essai), ''niveaux''');
  d := pg_temp.retouche(d, '''carte'', essai, ''niveau'', nv)) else j end', '''carte'', essai, ''niveau'', nv))) else j end');
  -- ameliorer, manches 3 et 5, et le bonus du vainqueur (un passif seulement : la carte 0 est le pouvoir)
  d := pg_temp.retouche(d, 'if p.statut <> ''choix'' or ma_place is null or public.bvb_calendrier(p.manche) <> ''amelioration'' then',
    'if p.statut <> ''choix'' or ma_place is null or (public.bvb_calendrier(p.manche) <> ''amelioration'' and moi_j->>''etape'' is distinct from ''bonus'') then');
  d := pg_temp.retouche(d, 'if (nvx->>i)::int >= 3 then', 'if i = 0 and moi_j->>''etape'' = ''bonus'' then raise exception ''Le bonus du vainqueur améliore un passif, pas ton pouvoir.''; end if;
    if (nvx->>i)::int >= 3 then');
  d := pg_temp.retouche(d, 'then j || jsonb_build_object(
          ''niveaux'', jsonb_set(', 'then public.bvb_apres_choix(j || jsonb_build_object(
          ''niveaux'', jsonb_set(');
  d := pg_temp.retouche(d, '''carte'', essai, ''niveau'', (nvx->>i)::int + 1)) else j end', '''carte'', essai, ''niveau'', (nvx->>i)::int + 1))) else j end');
  -- après un choix, celui qui passe au bonus a au moins 15 secondes
  d := pg_temp.retouche(d, 'if not exists (select 1 from jsonb_array_elements(p.joueurs) j where not coalesce((j->>''choix_fait'')::boolean, false)) then',
    'if p.joueurs @> jsonb_build_array(jsonb_build_object(''id'', moi, ''etape'', ''bonus'')) then p.fin_phase := greatest(p.fin_phase, now() + interval ''15 seconds''); end if;
    if not exists (select 1 from jsonb_array_elements(p.joueurs) j where not coalesce((j->>''choix_fait'')::boolean, false)) then', 2);
  d := pg_temp.retouche(d, 'public.bvb_calendrier(p.manche) = ''passif'' and not coalesce(', 'public.bvb_calendrier(p.manche) = ''passif'' and moi_j->>''etape'' is distinct from ''bonus'' and not coalesce(');
  d := pg_temp.retouche(d, 'rang_choix = p.rang_choix, partis = p.partis,', 'rang_choix = p.rang_choix, partis = p.partis, bonus_vainqueur = p.bonus_vainqueur,');
  execute d;
end $m$;
