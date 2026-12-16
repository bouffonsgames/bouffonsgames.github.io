-- Ball vs Ball de 2 à 4 joueurs. Zones de départ : 2 = deux moitiés (gauche / droite), 3 = trois bandes verticales,
-- 4 = quatre carrés (haut gauche, haut droite, bas gauche, bas droite). Arène 640 × 640, boules de rayon 48.
create or replace function public.bvb_zone(place int, n int) returns jsonb language sql immutable set search_path = '' as $$
  select case
    when n = 4 then jsonb_build_object('x0', (place % 2) * 320 + 48, 'x1', (place % 2 + 1) * 320 - 48, 'y0', (place / 2) * 320 + 48, 'y1', (place / 2 + 1) * 320 - 48)
    when n = 3 then jsonb_build_object('x0', round(place * 640 / 3.0 + 48, 1), 'x1', round((place + 1) * 640 / 3.0 - 48, 1), 'y0', 48, 'y1', 592)
    else jsonb_build_object('x0', place * 320 + 48, 'x1', (place + 1) * 320 - 48, 'y0', 48, 'y1', 592) end
$$;
drop function if exists public.bvb_depart_hasard(int);
create or replace function public.bvb_depart_hasard(place int, n int) returns jsonb language sql volatile set search_path = '' as $$
  select public.bvb_depart(((z->>'x0')::numeric + random() * ((z->>'x1')::numeric - (z->>'x0')::numeric))::numeric,
                           ((z->>'y0')::numeric + random() * ((z->>'y1')::numeric - (z->>'y0')::numeric))::numeric, (random() * 2 * pi())::numeric)
  from (select public.bvb_zone(place, n) as z) q
$$;
create or replace function public.bvb_combat(p public.bvb_parties) returns public.bvb_parties language plpgsql set search_path = '' as $$
declare n int := jsonb_array_length(p.joueurs);
begin
  select jsonb_agg(case when (j->>'place') is not null and j->'depart' is null then j || jsonb_build_object('depart', public.bvb_depart_hasard((j->>'place')::int, n)) else j end order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
  p.statut := 'combat'; p.debut := now() + interval '1500 milliseconds'; p.fin_phase := now() + interval '5 minutes';
  p.dernier_evenement := 'Combat !';
  return p;
end $$;
revoke all on function public.bvb_zone(int, int), public.bvb_depart_hasard(int, int), public.bvb_combat(public.bvb_parties) from public, anon, authenticated;

create or replace function public.ball_vs_ball(action text, p_code text default null, options jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  mon_pseudo text; mon_avatar text;
  p public.bvb_parties;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; liste jsonb; moi_j jsonb; ma_place int; px numeric; py numeric; pa numeric; g int; n int; zn jsonb;
begin
  select pseudo, avatar into mon_pseudo, mon_avatar from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    if not public.bvb_acces() then raise exception 'Ball vs Ball est en maintenance.' using errcode = '42501'; end if;
    loop
      essai := '';
      for i in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.bvb_parties (code, hote, joueurs, dernier_evenement)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'avatar', mon_avatar)), mon_pseudo || ' a créé la partie.')
          returning * into p;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  select * into p from public.bvb_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;
  select j into moi_j from jsonb_array_elements(p.joueurs) j where j->>'id' = moi::text;
  ma_place := (moi_j->>'place')::int;

  if action = 'rejoindre' then
    if moi_j is not null then return to_jsonb(p); end if;
    if not public.bvb_acces(code_vise) then raise exception 'Ball vs Ball est en maintenance : il faut être invité pour jouer.' using errcode = '42501'; end if;
    if jsonb_array_length(p.joueurs) >= 4 or p.statut <> 'salon' then raise exception 'La partie est pleine (4 joueurs maximum).'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'avatar', mon_avatar);
    p.dernier_evenement := mon_pseudo || ' a rejoint.';

  elsif moi_j is null then
    raise exception 'Tu ne joues pas dans cette partie.';

  elsif action = 'quitter' then
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) with ordinality as x(j, o) where j->>'id' <> moi::text;
    if not exists (select 1 from jsonb_array_elements(liste) j where not coalesce((j->>'test')::boolean, false)) then
      delete from public.bvb_parties where id = p.id; return '{}'::jsonb;
    end if;
    p.joueurs := liste;
    if p.hote = moi then p.hote := (select (j->>'id')::uuid from jsonb_array_elements(liste) j where not coalesce((j->>'test')::boolean, false) limit 1); end if;
    if p.statut in ('placement', 'combat') then p.statut := 'salon'; p.debut := null; p.fin_phase := null; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action = 'ajouter_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut ajouter la bille test.'; end if;
    if jsonb_array_length(p.joueurs) >= 4 then raise exception 'La partie est pleine (4 joueurs maximum).'; end if;
    n := (select count(*) from jsonb_array_elements(p.joueurs) j where coalesce((j->>'test')::boolean, false)) + 1;
    p.joueurs := p.joueurs || jsonb_build_object('id', ('00000000-0000-4000-8000-0000000000b' || n)::uuid, 'pseudo', 'Bille test ' || n, 'test', true);
    p.dernier_evenement := 'La bille test arrive.';

  elsif action = 'retirer_test' then
    if p.hote <> moi or p.statut <> 'salon' then raise exception 'Seul l''hôte peut retirer la bille test.'; end if;
    select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)
      where not coalesce((j->>'test')::boolean, false);

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' and p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
    if action = 'lancer' and p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
    n := jsonb_array_length(p.joueurs);
    if n < 2 then raise exception 'Il faut au moins un adversaire.'; end if;
    -- Places : l'hôte d'abord (rouge), puis dans l'ordre d'arrivée. Les billes test choisissent leur départ tout de suite.
    select jsonb_agg((j - 'depart') || jsonb_build_object('place', o - 1)
        || case when coalesce((j->>'test')::boolean, false) then jsonb_build_object('depart', public.bvb_depart_hasard((o - 1)::int, n)) else '{}'::jsonb end order by o)
      into p.joueurs from (select j, row_number() over (order by (j->>'id' = p.hote::text) desc, o) as o
                           from jsonb_array_elements(p.joueurs) with ordinality as x(j, o)) z;
    p.statut := 'placement'; p.numero := p.numero + 1; p.debut := null; p.resultat := null; p.gagnant := null; p.raison := null;
    p.fin_phase := now() + interval '30 seconds';
    p.dernier_evenement := 'Choisissez votre départ !';

  elsif action = 'placer' then
    if p.statut <> 'placement' or ma_place is null then raise exception 'Ce n''est pas le moment.'; end if;
    px := (options->>'x')::numeric; py := (options->>'y')::numeric; pa := (options->>'a')::numeric;
    if px is null or py is null or pa is null then raise exception 'Départ invalide.'; end if;
    zn := public.bvb_zone(ma_place, jsonb_array_length(p.joueurs));
    if px < (zn->>'x0')::numeric or px > (zn->>'x1')::numeric or py < (zn->>'y0')::numeric or py > (zn->>'y1')::numeric then
      raise exception 'Place ta boule dans ta zone.';
    end if;
    select jsonb_agg(case when j->>'id' = moi::text then j || jsonb_build_object('depart', public.bvb_depart(px, py, pa)) else j end order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
    if (select count(*) from jsonb_array_elements(p.joueurs) j where (j->>'place') is not null and j->'depart' is not null) = jsonb_array_length(p.joueurs) then
      p := public.bvb_combat(p);
    end if;

  elsif action = 'fin' then
    -- Tous les écrans calculent le même combat : le premier qui finit donne le résultat.
    if p.statut <> 'combat' then return to_jsonb(p); end if;
    g := (options->>'gagnant')::int;   -- place du gagnant, ou -1 (égalité)
    p.statut := 'finie'; p.fin_phase := null;
    p.resultat := jsonb_build_object('pv', options->'pv', 'duree', options->'duree');
    p.gagnant := case when g between 0 and 3 then (select (j->>'id')::uuid from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = g) end;
    p.raison := case when g between 0 and 3 then 'ko' else 'egalite' end;
    p.dernier_evenement := 'Combat terminé.';

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase then return to_jsonb(p); end if;
    if p.statut = 'placement' then p := public.bvb_combat(p);
    elsif p.statut = 'combat' then p.statut := 'finie'; p.raison := 'egalite'; p.fin_phase := null;
    else return to_jsonb(p);
    end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.bvb_parties set
    hote = p.hote, statut = p.statut, joueurs = p.joueurs, debut = p.debut, fin_phase = p.fin_phase, resultat = p.resultat,
    gagnant = p.gagnant, raison = p.raison, dernier_evenement = p.dernier_evenement, numero = p.numero, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $$;
revoke all on function public.ball_vs_ball(text, text, jsonb) from public, anon;
grant execute on function public.ball_vs_ball(text, text, jsonb) to authenticated;
