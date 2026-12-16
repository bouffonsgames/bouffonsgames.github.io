-- Bouffon Clash : cible « au_choix » (un ennemi OU un allié : dégâts sur l'ennemi, soin sur l'allié — Jet de cyprine)
-- et effet « purge » (retire handicap, poison et étourdissement ; le handicap rend les PV max d'avant — Bénédiction).
create or replace function public.bc_handicaper(p public.bc_parties, cote int, k int) returns public.bc_parties language plpgsql security definer set search_path = '' as $$
declare c jsonb := p.plateau->cote->k;
begin
  if c is null or (c->>'pv')::int <= 0 or coalesce((c->>'handicap')::boolean, false) then return p; end if;
  c := c || jsonb_build_object('handicap', true, 'pv', 21, 'pvmax', 21, 'pvmax_avant', (c->>'pvmax')::int);
  p.plateau := jsonb_set(p.plateau, array[cote::text, k::text], c);
  return public.bc_log(p, jsonb_build_object('type', 'handicap', 'cible', jsonb_build_array(cote, k)));
end $$;
revoke all on function public.bc_handicaper(public.bc_parties, int, int) from public, anon, authenticated;

do $$
declare f text; n text; m text;
begin
  f := pg_get_functiondef('public.bouffon_clash(text, text, jsonb)'::regprocedure); n := f;
  m := replace(n, $q$d := d || jsonb_build_object('handicap', true, 'pv', 21, 'pvmax', 21);$q$,
                  $q$d := d || jsonb_build_object('handicap', true, 'pv', 21, 'pvmax', 21, 'pvmax_avant', (d->>'pvmax')::int);$q$);
  if m = n then raise exception 'patch 1'; end if; n := m;
  m := replace(n, $q$cote_cible := case when cib in ('ennemi', 'ennemis', 'ennemis2', 'aleatoire')$q$,
                  $q$cote_cible := case when cib = 'au_choix' then (case when options->>'cible' is not null then 1 - ma_place else ma_place end)
                        when cib in ('ennemi', 'ennemis', 'ennemis2', 'aleatoire')$q$);
  if m = n then raise exception 'patch 2'; end if; n := m;
  m := replace(n, $q$      elsif cib = 'ennemis2' then$q$, $q$      elsif cib = 'au_choix' then   -- ennemi : l'effet tel quel ; allié : les dégâts deviennent un soin
        cibles := array[case when options->>'cible' is not null then cible_choisie else (options->>'cible_allie')::int end];
        if cote_cible = ma_place and typ = 'degats' then typ := 'soin'; end if;
      elsif cib = 'ennemis2' then$q$);
  if m = n then raise exception 'patch 3'; end if; n := m;
  m := replace(n, $q$    for e in select x from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x loop$q$,
$q$    if exists (select 1 from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x where x->>'cible' = 'au_choix') then
      if options->>'cible' is not null then
        if coalesce(((p.plateau->(1 - ma_place)->cible_choisie)->>'pv')::int, 0) <= 0 then raise exception 'Choisis une carte encore debout.'; end if;
      elsif options->>'cible_allie' is null or coalesce(((p.plateau->ma_place->((options->>'cible_allie')::int))->>'pv')::int, 0) <= 0 then
        raise exception 'Choisis une carte encore debout (adverse ou à toi).';
      end if;
    end if;
    for e in select x from jsonb_array_elements(coalesce(cap->'effets', '[]'::jsonb)) x loop$q$);
  if m = n then raise exception 'patch 4'; end if; n := m;
  m := replace(n, $q$        elsif typ = 'renfort' then$q$, $q$        elsif typ = 'purge' then
          d := (d - 'pvmax_avant') || jsonb_build_object('handicap', false, 'poison', null, 'etourdi', 0,
                 'pvmax', coalesce((d->>'pvmax_avant')::int, (d->>'pvmax')::int));
          p := public.bc_log(p, jsonb_build_object('type', 'purge', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t)));
        elsif typ = 'renfort' then$q$);
  if m = n then raise exception 'patch 5'; end if; n := m;
  execute n;
end $$;
