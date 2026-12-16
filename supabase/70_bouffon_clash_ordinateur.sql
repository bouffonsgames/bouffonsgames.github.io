-- Bouffon Clash : jouer contre l'ordinateur.
-- L'ordinateur est un joueur sans compte (id fixe, "ia": true) dans bc_parties.joueurs.
-- Pendant son tour, le client du joueur appelle l'action « ia » (une fois par seconde environ) :
-- le serveur choisit UNE action de l'ordinateur et la joue avec les mêmes règles qu'un humain, ou finit son tour.

-- L'ordinateur passe la maintenance (uniquement pendant un coup qu'il joue lui-même).
create or replace function public.bc_acces() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bc_acces_maintenance where joueur = auth.uid())
      or (auth.uid() = '00000000-0000-4000-8000-0000000000b0'::uuid and coalesce(current_setting('bc.ia', true), '') = 'oui')
$$;
revoke all on function public.bc_acces() from public, anon, authenticated;
grant execute on function public.bc_acces() to authenticated;

-- Choisit et joue un coup de l'ordinateur (ou finit son tour).
create or replace function public.bc_ia_jouer(pid uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  bot constant uuid := '00000000-0000-4000-8000-0000000000b0';
  p public.bc_parties; place int; adv int; k int; c jsonb; r record; e jsonb; ener int;
  choix jsonb := null; opt jsonb; ok boolean; typs text[]; cibs text[]; v int;
  ennemi int; ennemi2 int; allie int; allie_statut int; manque int;
  claims text; res jsonb;
begin
  select * into p from public.bc_parties where id = pid;
  select (j->>'place')::int into place from jsonb_array_elements(p.joueurs) j where coalesce((j->>'ia')::boolean, false);
  if place is null or p.statut <> 'jeu' or p.tour <> place then return to_jsonb(p); end if;
  adv := 1 - place;
  ener := coalesce((select (j->>'energie')::int from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = place), 0);
  -- Cibles préférées : l'ennemi le plus faible (en évitant les handicapés), mon allié le plus abîmé.
  select o - 1 into ennemi from jsonb_array_elements(p.plateau->adv) with ordinality z(x, o) where (x->>'pv')::int > 0
    order by coalesce((x->>'handicap')::boolean, false), (x->>'pv')::int limit 1;
  select o - 1 into ennemi2 from jsonb_array_elements(p.plateau->adv) with ordinality z(x, o) where (x->>'pv')::int > 0 and o - 1 <> ennemi
    order by coalesce((x->>'handicap')::boolean, false), (x->>'pv')::int limit 1;
  select o - 1, (x->>'pvmax')::int - (x->>'pv')::int into allie, manque from jsonb_array_elements(p.plateau->place) with ordinality z(x, o) where (x->>'pv')::int > 0
    order by (x->>'pv')::float / greatest(1, (x->>'pvmax')::int) limit 1;
  select o - 1 into allie_statut from jsonb_array_elements(p.plateau->place) with ordinality z(x, o) where (x->>'pv')::int > 0
    and (coalesce((x->>'handicap')::boolean, false) or jsonb_typeof(x->'poison') = 'object' or coalesce((x->>'etourdi')::int, 0) > 0)
    order by coalesce((x->>'handicap')::boolean, false) desc limit 1;

  if ennemi is not null then
    <<cartes>>
    for k in 0..jsonb_array_length(p.plateau->place) - 1 loop
      c := p.plateau->place->k;
      continue when (c->>'pv')::int <= 0 or coalesce((c->>'handicap')::boolean, false) or coalesce((c->>'etourdi')::int, 0) > 0;
      -- Les grosses capacités d'abord (recharge la plus longue).
      for r in select (o - 1)::int as ci, x as cap from jsonb_array_elements(coalesce(c->'caps', '[]'::jsonb)) with ordinality z(x, o)
               order by coalesce((x->>'recharge')::int, 1) desc loop
        continue when r.cap->>'type' = 'passive' or coalesce((c->'cd'->>r.ci)::int, 0) > 0;
        select array_agg(x->>'type'), array_agg(coalesce(x->>'cible', case when x->>'type' in ('soin', 'bouclier', 'renfort', 'energie') then 'soi' else 'ennemi' end))
          into typs, cibs from jsonb_array_elements(coalesce(r.cap->'effets', '[]'::jsonb)) x;
        opt := jsonb_build_object('carte', k, 'capacite', r.ci);
        ok := true;
        -- Utile ? (pas de soin pour rien, pas de Bouff'Power au maximum)
        if not (typs && array['degats', 'poison', 'etourdir', 'handicap']) then
          if 'energie' = any(typs) and ener < 5 then ok := true;
          elsif 'purge' = any(typs) and allie_statut is not null then ok := true;
          elsif 'soin' = any(typs) then
            v := coalesce((select public.bc_val(x->'valeur', (c->>'atk')::int) from jsonb_array_elements(r.cap->'effets') x where x->>'type' = 'soin' limit 1), 0);
            ok := case when 'soi' = any(cibs) and not ('allie' = any(cibs)) then ((c->>'pvmax')::int - (c->>'pv')::int) >= v * 0.6 else manque >= v * 0.6 end;
          elsif 'bouclier' = any(typs) then ok := true;
          else ok := false;
          end if;
        end if;
        continue when not ok;
        if 'ennemi' = any(cibs) then opt := opt || jsonb_build_object('cible', ennemi); end if;
        if 'ennemis2' = any(cibs) then
          opt := opt || jsonb_build_object('cibles', case when ennemi2 is null then jsonb_build_array(ennemi) else jsonb_build_array(ennemi, ennemi2) end);
        end if;
        if 'allie' = any(cibs) then
          opt := opt || jsonb_build_object('cible_allie', case when 'purge' = any(typs) and allie_statut is not null then allie_statut else allie end);
        end if;
        if 'au_choix' = any(cibs) then   -- soigne un allié bien abîmé, sinon tape
          v := coalesce((select public.bc_val(x->'valeur', (c->>'atk')::int) from jsonb_array_elements(r.cap->'effets') x where x->>'cible' = 'au_choix' limit 1), 0);
          opt := opt || case when manque >= v then jsonb_build_object('cible_allie', allie) else jsonb_build_object('cible', ennemi) end;
        end if;
        choix := opt;
        exit cartes;
      end loop;
    end loop;
  end if;

  claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claims', json_build_object('sub', bot, 'role', 'authenticated')::text, true);
  perform set_config('bc.ia', 'oui', true);
  begin
    res := public.bouffon_clash(case when choix is null then 'fin_tour' else 'capacite' end, p.code, coalesce(choix, '{}'::jsonb));
  exception when others then
    res := public.bouffon_clash('fin_tour', p.code, '{}'::jsonb);   -- coup refusé : il finit son tour
  end;
  perform set_config('bc.ia', '', true);
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  return res;
end $$;
revoke all on function public.bc_ia_jouer(uuid) from public, anon, authenticated;

do $$
declare f text; n text; m text;
begin
  f := pg_get_functiondef('public.bouffon_clash(text, text, jsonb)'::regprocedure); n := f;
  m := replace(n, $q$  select pseudo into mon_pseudo from public.joueurs where id = moi;$q$, $q$  select pseudo into mon_pseudo from public.joueurs where id = moi;
  if mon_pseudo is null and moi = '00000000-0000-4000-8000-0000000000b0'::uuid and coalesce(current_setting('bc.ia', true), '') = 'oui' then
    mon_pseudo := 'Ordinateur';
  end if;$q$);
  if m = n then raise exception 'patch 1'; end if; n := m;
  m := replace(n, $q$  elsif action = 'echanger' then$q$, $q$  elsif action = 'ajouter_ia' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut ajouter l''ordinateur.'; end if;
    if exists (select 1 from jsonb_array_elements(p.joueurs) j where coalesce((j->>'ia')::boolean, false)) then raise exception 'L''ordinateur est déjà là.'; end if;
    if jsonb_array_length(p.joueurs) >= 2 then raise exception 'Il y a déjà un adversaire.'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', '00000000-0000-4000-8000-0000000000b0'::uuid, 'pseudo', 'Ordinateur', 'ia', true);
    p.dernier_evenement := '🤖 L''ordinateur rejoint la partie.';

  elsif action = 'retirer_ia' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut retirer l''ordinateur.'; end if;
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)
      where not coalesce((j->>'ia')::boolean, false);
    p.dernier_evenement := 'L''ordinateur est parti.';

  elsif action = 'echanger' then$q$);
  if m = n then raise exception 'patch 2'; end if; n := m;
  m := replace(n, $q$  elsif action = 'fin_tour' then$q$, $q$  elsif action = 'ia' then
    return public.bc_ia_jouer(p.id);

  elsif action = 'fin_tour' then$q$);
  if m = n then raise exception 'patch 3'; end if; n := m;
  m := replace(n, $q$      p.statut := 'choix'; p.numero := p.numero + 1;$q$, $q$      p.statut := 'choix'; p.numero := p.numero + 1;
      -- L'ordinateur choisit ses 4 cartes tout de suite (au hasard, les plus rares plus souvent).
      select jsonb_agg(case when coalesce((j->>'ia')::boolean, false) then j || jsonb_build_object('pret', true, 'offre', '[]'::jsonb,
          'deck', (select jsonb_agg(id) from (select id from public.bc_cartes
                   order by random() * case rarete when 'legendaire' then 3 when 'epique' then 2.2 when 'rare' then 1.6 when 'secrete' then 0.6 else 1 end desc limit 4) z))
        else j end order by o) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);$q$);
  if m = n then raise exception 'patch 4'; end if; n := m;
  m := replace(n, $q$    if jsonb_array_length(liste) = 0 then delete from public.bc_parties where id = p.id; return '{}'::jsonb; end if;$q$,
    $q$    if not exists (select 1 from jsonb_array_elements(liste) j where not coalesce((j->>'ia')::boolean, false)) then delete from public.bc_parties where id = p.id; return '{}'::jsonb; end if;$q$);
  if m = n then raise exception 'patch 5'; end if; n := m;
  m := replace(n, $q$    if p.hote = moi then p.hote := (liste->0->>'id')::uuid; end if;$q$,
    $q$    if p.hote = moi then p.hote := (select (j->>'id')::uuid from jsonb_array_elements(liste) j where not coalesce((j->>'ia')::boolean, false) limit 1); end if;$q$);
  if m = n then raise exception 'patch 6'; end if; n := m;
  execute n;
end $$;
