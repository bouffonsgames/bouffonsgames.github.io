-- Bouffon Clash : capacités passives (type "passive") et effet « handicap ».
-- Handicap : la carte ne peut plus rien faire, ses PV passent à 21 (21 max).
-- Celui qui tue une carte handicapée devient handicapé ; mort par poison : celui qui a posé le poison.

-- Carte handicapée de naissance (passif « toujours » + effet handicap) : 21 PV, marquée handicap.
create or replace function public.bc_carte_etat(cid text, decal int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.bc_cartes; caps jsonb; handi boolean; pv int;
begin
  select * into c from public.bc_cartes where id = cid;
  if not found then raise exception 'Carte inconnue : %', cid; end if;
  caps := coalesce(c.capacites, (select valeur from public.bc_config where cle = 'capacites_defaut'), '[]'::jsonb);
  handi := exists (select 1 from jsonb_array_elements(caps) x, jsonb_array_elements(coalesce(x->'effets', '[]'::jsonb)) e
                   where x->>'type' = 'passive' and coalesce(x->>'declencheur', 'toujours') = 'toujours' and e->>'type' = 'handicap');
  pv := case when handi then 21 else c.pv end;
  return jsonb_build_object('id', c.id, 'nom', c.nom, 'rarete', c.rarete, 'atk', c.attaque, 'pv', pv, 'pvmax', pv, 'caps', caps,
    'cd', (select coalesce(jsonb_agg(greatest(0, coalesce((x->>'recharge')::int, 1) - 1 - decal) order by o), '[]'::jsonb)
           from jsonb_array_elements(caps) with ordinality t(x, o)),
    'bouclier', 0, 'poison', null, 'etourdi', 0, 'renfort', null, 'handicap', handi);
end $$;

-- Rend une carte handicapée (si elle est debout et ne l'est pas déjà).
create or replace function public.bc_handicaper(p public.bc_parties, cote int, k int) returns public.bc_parties language plpgsql security definer set search_path = '' as $$
declare c jsonb := p.plateau->cote->k;
begin
  if c is null or (c->>'pv')::int <= 0 or coalesce((c->>'handicap')::boolean, false) then return p; end if;
  c := c || jsonb_build_object('handicap', true, 'pv', 21, 'pvmax', 21);
  p.plateau := jsonb_set(p.plateau, array[cote::text, k::text], c);
  return public.bc_log(p, jsonb_build_object('type', 'handicap', 'cible', jsonb_build_array(cote, k)));
end $$;
revoke all on function public.bc_handicaper(public.bc_parties, int, int) from public, anon, authenticated;

do $$
declare f text; n text;
begin
  -- Début de tour : le poison garde son poseur ; mort par poison d'une carte handicapée → le poseur est handicapé.
  f := pg_get_functiondef('public.bc_debut_tour(public.bc_parties)'::regprocedure);
  n := replace(f, 'declare cote int := p.tour; k int; c jsonb;', 'declare cote int := p.tour; k int; c jsonb; src jsonb;');
  n := replace(n, 'continue when (c->>''pv'')::int <= 0;', 'continue when (c->>''pv'')::int <= 0;
    src := null;');
  n := replace(n, 'perte := least((c->>''pv'')::int, (c->''poison''->>''v'')::int);', 'perte := least((c->>''pv'')::int, (c->''poison''->>''v'')::int);
      if perte >= (c->>''pv'')::int then src := c->''poison''->''src''; end if;');
  n := replace(n, 'jsonb_build_object(''v'', (c->''poison''->>''v'')::int, ''t'', (c->''poison''->>''t'')::int - 1)', '(c->''poison'') || jsonb_build_object(''t'', (c->''poison''->>''t'')::int - 1)');
  n := replace(n, 'p.plateau := jsonb_set(p.plateau, array[cote::text, k::text], c);', 'p.plateau := jsonb_set(p.plateau, array[cote::text, k::text], c);
    if src is not null and jsonb_typeof(src) = ''array'' and (c->>''pv'')::int <= 0 and coalesce((c->>''handicap'')::boolean, false) then
      p := public.bc_handicaper(p, (src->>0)::int, (src->>1)::int);
    end if;');
  if n = f or n not like '%bc_handicaper%' or n not like '%src := c->''poison''->''src''%' or n not like '%(c->''poison'') || jsonb_build_object%' then raise exception 'patch bc_debut_tour raté'; end if;
  execute n;

  -- Action « capacite » : carte handicapée bloquée, passifs non lançables, poison signé, effet handicap, transmission au tueur.
  f := pg_get_functiondef('public.bouffon_clash(text, text, jsonb)'::regprocedure);
  n := replace(f, 'raise exception ''Cette carte est étourdie ce tour-ci.''; end if;', 'raise exception ''Cette carte est étourdie ce tour-ci.''; end if;
    if coalesce((s->>''handicap'')::boolean, false) then raise exception ''Cette carte est handicapée : elle ne peut plus rien faire.''; end if;');
  n := replace(n, 'if cap is null then raise exception ''Capacité inconnue.''; end if;', 'if cap is null then raise exception ''Capacité inconnue.''; end if;
    if cap->>''type'' = ''passive'' then raise exception ''C''''est un passif : il marche tout seul.''; end if;');
  n := replace(n, 'coalesce((d->''poison''->>''t'')::int, 0))));', 'coalesce((d->''poison''->>''t'')::int, 0)), ''src'', jsonb_build_array(ma_place, k)));');
  n := replace(n, 'elsif typ = ''renfort'' then', 'elsif typ = ''handicap'' then
          if not coalesce((d->>''handicap'')::boolean, false) then
            d := d || jsonb_build_object(''handicap'', true, ''pv'', 21, ''pvmax'', 21);
            p := public.bc_log(p, jsonb_build_object(''type'', ''handicap'', ''src'', jsonb_build_array(ma_place, k), ''cible'', jsonb_build_array(cote_cible, t)));
          end if;
        elsif typ = ''renfort'' then');
  n := replace(n, 'p.plateau := jsonb_set(p.plateau, array[cote_cible::text, t::text], d);', 'p.plateau := jsonb_set(p.plateau, array[cote_cible::text, t::text], d);
        if typ = ''degats'' and (d->>''pv'')::int <= 0 and coalesce((d->>''handicap'')::boolean, false) then
          p := public.bc_handicaper(p, ma_place, k);
        end if;');
  if n not like '%elle ne peut plus rien faire%' or n not like '%''src'', jsonb_build_array(ma_place, k)));%' or n not like '%il marche tout seul%'
     or n not like '%elsif typ = ''handicap'' then%' or n not like '%p := public.bc_handicaper(p, ma_place, k);%' then
    raise exception 'patch bouffon_clash raté';
  end if;
  execute n;
end $$;
