-- Bestioles (en maintenance) : chacun fait grandir sa bestiole en lui greffant des morceaux, puis les bestioles
-- s'affrontent en duels. Le perdant d'un duel perd des PV de vie ; à 0 il est éliminé. Le dernier debout gagne.
--
-- Une manche :
--   greffe  : chacun choisit 1 morceau parmi 3 proposés (tête, bras, dos, pattes, queue) et une posture secrète
--             (agressif, prudent, rusé). Deux fois le même morceau = fusion (niveau 2, puis 3).
--             Certains morceaux différents forment un combo (pouvoir caché).
--   combat  : le serveur calcule tous les duels (journal coup par coup), les écrans les rejouent.
-- En solo (ou nombre impair), on affronte une bestiole sauvage.
-- Accès : comptes de bs_acces_maintenance, ou parties d'un testeur (lien avec le code).

-- ======================================================================= Accès (maintenance)
create table if not exists public.bs_acces_maintenance (joueur uuid primary key references public.joueurs(id) on delete cascade);
alter table public.bs_acces_maintenance enable row level security;
revoke all on public.bs_acces_maintenance from anon, authenticated;
insert into public.bs_acces_maintenance values ('23461866-dfce-4fad-b374-ae6f7335166e') on conflict do nothing;   -- Frosty

create schema if not exists bs_prive;
revoke all on schema bs_prive from public, anon, authenticated;

-- ======================================================================= Tables
create table if not exists public.bs_parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  hote uuid not null references public.joueurs(id) on delete cascade,
  statut text not null default 'salon' check (statut in ('salon', 'greffe', 'combat', 'finie')),
  joueurs jsonb not null default '[]'::jsonb,   -- [{id, pseudo, pv, vivant, morceaux: {tete: {id, niv}, ...}, offres: [ids], pret, gagne, victoires}]
  manche int not null default 0,
  duels jsonb not null default '[]'::jsonb,     -- manche en cours : [{a, b, sauvage, postures, journal, gagnant, perte, pvmax}]
  debut timestamptz,
  fin_phase timestamptz,
  historique jsonb not null default '[]'::jsonb,
  dernier_evenement text,
  numero int not null default 0,
  version int not null default 0,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
alter table public.bs_parties enable row level security;
drop policy if exists "Les joueurs connectés lisent les parties" on public.bs_parties;
create policy "Les joueurs connectés lisent les parties" on public.bs_parties for select to authenticated using (true);
revoke insert, update, delete on public.bs_parties from anon, authenticated;
drop trigger if exists zz_diffuser on public.bs_parties;
create trigger zz_diffuser after insert or update or delete on public.bs_parties for each row execute function public.diffuser('partie:{id}');

-- Postures secrètes (révélées dans le journal des duels)
create table if not exists bs_prive.postures (
  partie_id uuid not null references public.bs_parties(id) on delete cascade,
  joueur uuid not null, manche int not null, posture text not null,
  primary key (partie_id, joueur, manche)
);

create or replace function public.bs_acces(p_code text default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bs_acces_maintenance where joueur = auth.uid())
      or (p_code is not null and exists (select 1 from public.bs_parties b
            where b.code = upper(btrim(p_code))
              and (b.joueurs @> jsonb_build_array(jsonb_build_object('id', auth.uid()::text))
                   or exists (select 1 from public.bs_acces_maintenance m where m.joueur = b.hote))))
$$;
revoke all on function public.bs_acces(text) from public, anon, authenticated;
grant execute on function public.bs_acces(text) to authenticated;

-- ======================================================================= Morceaux
-- Emplacement de chaque morceau
create or replace function bs_prive.emplacement(m text) returns text language sql immutable as $$
  select case
    when m in ('cornes', 'oeil', 'crocs') then 'tete'
    when m in ('pince', 'griffes', 'tentacule') then 'bras'
    when m in ('carapace', 'ailes', 'epines') then 'dos'
    when m in ('lievre', 'ventouses', 'sabots') then 'pattes'
    when m in ('dard', 'massue', 'lezard') then 'queue' end
$$;
create or replace function bs_prive.tous() returns text[] language sql immutable as $$
  select array['cornes','oeil','crocs','pince','griffes','tentacule','carapace','ailes','epines','lievre','ventouses','sabots','dard','massue','lezard']
$$;

-- Caractéristiques d'une bestiole à partir de ses morceaux {emplacement: {id, niv}}
create or replace function bs_prive.stats(morceaux jsonb) returns jsonb language plpgsql immutable as $$
declare
  pv int := 40; atq numeric := 4; def int := 0; vit int := 5; esq numeric := 0; crit numeric := 5;
  vol numeric := 0; epines int := 0; poison int := 0; regen int := 0; etourdi numeric := 0; multi int := 1;
  m record; n int; a text[] := '{}'; combos text[] := '{}';
begin
  for m in select v->>'id' id, coalesce((v->>'niv')::int, 1) niv from jsonb_each(coalesce(morceaux, '{}'::jsonb)) e(k, v) loop
    n := m.niv; a := array_append(a, m.id::text);
    case m.id
      when 'cornes' then atq := atq + 2 * n;
      when 'oeil' then crit := crit + 12 * n;
      when 'crocs' then vol := vol + 15 * n;
      when 'pince' then atq := atq + 3 * n; vit := vit - 1;
      when 'griffes' then multi := 2; atq := atq + n;
      when 'tentacule' then etourdi := etourdi + 12 * n;
      when 'carapace' then def := def + 2 * n; vit := vit - 1;
      when 'ailes' then esq := esq + 10 * n; vit := vit + 2;
      when 'epines' then epines := epines + 2 * n;
      when 'lievre' then vit := vit + 3 * n; esq := esq + 4 * n;
      when 'ventouses' then pv := pv + 8 * n;
      when 'sabots' then atq := atq + n; def := def + n;
      when 'dard' then poison := poison + 2 * n;
      when 'massue' then atq := atq + 4 * n; vit := vit - 2;
      when 'lezard' then regen := regen + 2 * n;
      else null;
    end case;
  end loop;
  -- Combos : deux morceaux précis, peu importe le niveau
  if a @> array['ailes', 'dard'] then combos := array_append(combos, 'guepe'); end if;           -- Piqué : premier coup x2
  if a @> array['carapace', 'pince'] then combos := array_append(combos, 'crabe'); epines := epines + 4; def := def + 2; end if;
  if a @> array['crocs', 'griffes'] then combos := array_append(combos, 'predateur'); end if;     -- +30 % si la cible est sous la moitié de ses PV
  if a @> array['cornes', 'sabots'] then combos := array_append(combos, 'taureau'); end if;       -- Charge : premier coup +8
  if a @> array['tentacule', 'ventouses'] then combos := array_append(combos, 'pieuvre'); etourdi := etourdi + 20; end if;
  if a @> array['carapace', 'lezard'] then combos := array_append(combos, 'tortue'); regen := regen + 3; pv := pv + 10; end if;
  return jsonb_build_object('pv', pv, 'atq', atq, 'def', def, 'vit', vit, 'esq', least(esq, 60), 'crit', least(crit, 70),
    'vol', vol, 'epines', epines, 'poison', poison, 'regen', regen, 'etourdi', least(etourdi, 60), 'multi', multi, 'combos', to_jsonb(combos));
end $$;

-- Bestiole sauvage : quelques morceaux au hasard, plus solide à chaque manche
create or replace function bs_prive.sauvage(manche int) returns jsonb language plpgsql volatile as $$
declare m jsonb := '{}'::jsonb; x text; nb int := least(5, 1 + manche);
begin
  for x in select t from unnest(bs_prive.tous()) t order by random() loop
    exit when nb = 0;
    if m ? bs_prive.emplacement(x) then continue; end if;
    m := m || jsonb_build_object(bs_prive.emplacement(x), jsonb_build_object('id', x, 'niv', case when manche >= 4 and random() < .4 then 2 else 1 end));
    nb := nb - 1;
  end loop;
  return m;
end $$;

-- 3 morceaux proposés ; si on peut fusionner, au moins un morceau qu'on a déjà
create or replace function bs_prive.offres(morceaux jsonb) returns jsonb language plpgsql volatile as $$
declare deja text[]; fusion text; res text[];
begin
  select coalesce(array_agg(v->>'id'), '{}') into deja from jsonb_each(coalesce(morceaux, '{}'::jsonb)) e(k, v) where coalesce((v->>'niv')::int, 1) < 3;
  select x into fusion from unnest(deja) x order by random() limit 1;
  res := case when fusion is null then '{}'::text[] else array[fusion] end;
  res := res || array(select x from unnest(bs_prive.tous()) x where x <> all(res) order by random() limit 3 - cardinality(res));
  return to_jsonb(array(select x from unnest(res) x order by random()));
end $$;

-- Greffe : même morceau = fusion (niveau +1, max 3), sinon il prend la place
create or replace function bs_prive.greffer(morceaux jsonb, m text) returns jsonb language plpgsql immutable as $$
declare e text := bs_prive.emplacement(m); actuel jsonb := coalesce(morceaux, '{}'::jsonb)->e;
begin
  if actuel is not null and actuel->>'id' = m then
    return coalesce(morceaux, '{}'::jsonb) || jsonb_build_object(e, jsonb_build_object('id', m, 'niv', least(3, coalesce((actuel->>'niv')::int, 1) + 1)));
  end if;
  return coalesce(morceaux, '{}'::jsonb) || jsonb_build_object(e, jsonb_build_object('id', m, 'niv', 1));
end $$;

-- ======================================================================= Duel
-- Journal : [{q: qui agit (0|1), t: coup|crit|esquive|poison|soin|etourdi|renvoi, d: valeur, s: étourdit, pv: [pv0, pv1]}]
-- Postures : agressif bat rusé, rusé bat prudent, prudent bat agressif (le gagnant frappe +35 %).
create or replace function bs_prive.duel(m0 jsonb, m1 jsonb, p0 text, p1 text) returns jsonb language plpgsql volatile as $$
declare
  s jsonb[] := array[bs_prive.stats(m0), bs_prive.stats(m1)];
  pv int[]; pvmax int[]; pois int[] := array[0, 0]; etourdi boolean[] := array[false, false]; premier boolean[] := array[true, true];
  bonus numeric[] := array[1, 1]; j jsonb := '[]'::jsonb;
  tour int := 0; a int; d int; h int; dmg numeric; x int; crit boolean; esq numeric; soin int; g int;
begin
  pv := array[(s[1]->>'pv')::int, (s[2]->>'pv')::int]; pvmax := pv;
  if (p0, p1) in (('agressif', 'ruse'), ('ruse', 'prudent'), ('prudent', 'agressif')) then bonus[1] := 1.35; end if;
  if (p1, p0) in (('agressif', 'ruse'), ('ruse', 'prudent'), ('prudent', 'agressif')) then bonus[2] := 1.35; end if;
  -- Le plus rapide commence
  a := case when (s[1]->>'vit')::int > (s[2]->>'vit')::int then 1 when (s[1]->>'vit')::int < (s[2]->>'vit')::int then 2 when random() < .5 then 1 else 2 end;
  while tour < 40 and pv[1] > 0 and pv[2] > 0 loop
    d := 3 - a;
    -- Poison puis régénération au début du tour
    if pois[a] > 0 then
      pv[a] := pv[a] - pois[a];
      j := j || jsonb_build_object('q', a - 1, 't', 'poison', 'd', pois[a], 'pv', to_jsonb(pv));
      exit when pv[a] <= 0;
    end if;
    if (s[a]->>'regen')::int > 0 and pv[a] < pvmax[a] then
      soin := least((s[a]->>'regen')::int, pvmax[a] - pv[a]); pv[a] := pv[a] + soin;
      j := j || jsonb_build_object('q', a - 1, 't', 'soin', 'd', soin, 'pv', to_jsonb(pv));
    end if;
    if etourdi[a] then
      etourdi[a] := false;
      j := j || jsonb_build_object('q', a - 1, 't', 'etourdi', 'pv', to_jsonb(pv));
    else
      for h in 1..(s[a]->>'multi')::int loop
        exit when pv[d] <= 0 or pv[a] <= 0;
        esq := (s[d]->>'esq')::numeric + greatest(0, (s[d]->>'vit')::int - (s[a]->>'vit')::int) * 2;
        if random() * 100 < least(esq, 65) then
          j := j || jsonb_build_object('q', a - 1, 't', 'esquive', 'pv', to_jsonb(pv));
          continue;
        end if;
        dmg := (s[a]->>'atq')::numeric * case when (s[a]->>'multi')::int = 2 then .6 else 1 end * bonus[a];
        if premier[a] and (s[a]->'combos') ? 'guepe' then dmg := dmg * 2; end if;
        if premier[a] and (s[a]->'combos') ? 'taureau' then dmg := dmg + 8; end if;
        if (s[a]->'combos') ? 'predateur' and pv[d] * 2 < pvmax[d] then dmg := dmg * 1.3; end if;
        crit := random() * 100 < (s[a]->>'crit')::numeric;
        if crit then dmg := dmg * 1.6; end if;
        x := greatest(1, round(dmg - (s[d]->>'def')::int)::int);
        premier[a] := false;
        pv[d] := pv[d] - x;
        -- Vol de vie, poison, étourdissement
        soin := least(round(x * (s[a]->>'vol')::numeric / 100)::int, pvmax[a] - pv[a]);
        if soin > 0 then pv[a] := pv[a] + soin; end if;
        if (s[a]->>'poison')::int > 0 then pois[d] := greatest(pois[d], (s[a]->>'poison')::int); end if;
        g := case when random() * 100 < (s[a]->>'etourdi')::numeric then 1 else 0 end;
        if g = 1 then etourdi[d] := true; end if;
        j := j || jsonb_build_object('q', a - 1, 't', case when crit then 'crit' else 'coup' end, 'd', x, 'v', soin, 's', g, 'pv', to_jsonb(pv));
        -- Épines : renvoi au contact
        if (s[d]->>'epines')::int > 0 and pv[d] > 0 then
          pv[a] := pv[a] - (s[d]->>'epines')::int;
          j := j || jsonb_build_object('q', d - 1, 't', 'renvoi', 'd', (s[d]->>'epines')::int, 'pv', to_jsonb(pv));
        end if;
      end loop;
    end if;
    a := d; tour := tour + 1;
  end loop;
  g := case when pv[1] <= 0 and pv[2] > 0 then 1 when pv[2] <= 0 and pv[1] > 0 then 0
            when pv[1]::numeric / pvmax[1] >= pv[2]::numeric / pvmax[2] then 0 else 1 end;
  return jsonb_build_object('journal', j, 'gagnant', g, 'pvmax', to_jsonb(pvmax), 'stats', jsonb_build_array(s[1], s[2]));
end $$;

-- ======================================================================= Déroulé
create or replace function bs_prive.nouvelle_greffe(p public.bs_parties) returns public.bs_parties
language plpgsql security definer set search_path = '' as $$
begin
  p.manche := p.manche + 1;
  select jsonb_agg(case when (j->>'vivant')::boolean
           then j || jsonb_build_object('offres', bs_prive.offres(j->'morceaux'), 'pret', false)
           else j || '{"offres": [], "pret": true}'::jsonb end order by o)
    into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality t(j, o);
  p.duels := '[]'::jsonb;
  p.statut := 'greffe';
  p.debut := now();
  p.fin_phase := now() + interval '35 seconds';
  p.dernier_evenement := 'Manche ' || p.manche || ' : choisis un morceau !';
  return p;
end $$;

create or replace function bs_prive.lancer_combats(p public.bs_parties) returns public.bs_parties
language plpgsql security definer set search_path = '' as $$
declare
  vivants int[]; i int; k int; j jsonb; m text; po text; d jsonb; duels jsonb := '[]'::jsonb; sv jsonb; perte int;
  pa text; pb text; long int := 0;
begin
  -- Ceux qui n'ont pas choisi : morceau et posture au hasard
  for k in 0..jsonb_array_length(p.joueurs) - 1 loop
    j := p.joueurs->k;
    if (j->>'vivant')::boolean and not coalesce((j->>'pret')::boolean, false) then
      m := (j->'offres')->>floor(random() * greatest(1, jsonb_array_length(j->'offres')))::int;
      if m is not null then j := jsonb_set(j, '{morceaux}', bs_prive.greffer(j->'morceaux', m)); end if;
      j := j || '{"pret": true}'::jsonb;
      p.joueurs := jsonb_set(p.joueurs, array[k::text], j);
    end if;
    if (j->>'vivant')::boolean and not exists (select 1 from bs_prive.postures where partie_id = p.id and joueur = (j->>'id')::uuid and manche = p.manche) then
      insert into bs_prive.postures values (p.id, (j->>'id')::uuid, p.manche, (array['agressif', 'prudent', 'ruse'])[1 + floor(random() * 3)::int]);
    end if;
  end loop;

  select array_agg(o - 1 order by random()) into vivants from jsonb_array_elements(p.joueurs) with ordinality t(x, o) where (x->>'vivant')::boolean;
  perte := 3 + p.manche;
  i := 1;
  while i <= coalesce(cardinality(vivants), 0) loop
    select posture into pa from bs_prive.postures where partie_id = p.id and joueur = (p.joueurs->vivants[i]->>'id')::uuid and manche = p.manche;
    if i + 1 <= cardinality(vivants) then
      select posture into pb from bs_prive.postures where partie_id = p.id and joueur = (p.joueurs->vivants[i + 1]->>'id')::uuid and manche = p.manche;
      d := bs_prive.duel(p.joueurs->vivants[i]->'morceaux', p.joueurs->vivants[i + 1]->'morceaux', pa, pb);
      duels := duels || (d || jsonb_build_object('a', vivants[i], 'b', vivants[i + 1], 'postures', jsonb_build_array(pa, pb), 'perte', perte));
      i := i + 2;
    else
      sv := bs_prive.sauvage(p.manche);
      pb := (array['agressif', 'prudent', 'ruse'])[1 + floor(random() * 3)::int];
      d := bs_prive.duel(p.joueurs->vivants[i]->'morceaux', sv, pa, pb);
      duels := duels || (d || jsonb_build_object('a', vivants[i], 'b', -1, 'sauvage', sv, 'postures', jsonb_build_array(pa, pb), 'perte', perte));
      i := i + 1;
    end if;
    long := greatest(long, jsonb_array_length(d->'journal'));
  end loop;
  p.duels := duels;
  p.statut := 'combat';
  p.debut := now() + interval '1500 milliseconds';
  -- 1,5 s d'intro + 0,55 s par action + 2,5 s pour voir le résultat
  p.fin_phase := p.debut + make_interval(secs => long * 0.55 + 2.5);
  p.dernier_evenement := 'Combat !';
  return p;
end $$;

create or replace function bs_prive.finir_combats(p public.bs_parties) returns public.bs_parties
language plpgsql security definer set search_path = '' as $$
declare d jsonb; perdant int; gagnant int; j jsonb; vivants int; total int;
begin
  for d in select x from jsonb_array_elements(p.duels) x loop
    gagnant := case when (d->>'gagnant')::int = 0 then (d->>'a')::int else (d->>'b')::int end;
    perdant := case when (d->>'gagnant')::int = 0 then (d->>'b')::int else (d->>'a')::int end;
    if gagnant >= 0 then
      p.joueurs := jsonb_set(p.joueurs, array[gagnant::text, 'victoires'], to_jsonb(coalesce((p.joueurs->gagnant->>'victoires')::int, 0) + 1));
    end if;
    if perdant >= 0 then
      j := p.joueurs->perdant;
      j := jsonb_set(j, '{pv}', to_jsonb(greatest(0, (j->>'pv')::int - (d->>'perte')::int)));
      if (j->>'pv')::int <= 0 then j := j || jsonb_build_object('vivant', false, 'elimine', p.manche); end if;
      p.joueurs := jsonb_set(p.joueurs, array[perdant::text], j);
    end if;
  end loop;
  p.historique := p.historique || jsonb_build_object('manche', p.manche,
    'duels', (select jsonb_agg(jsonb_build_object('a', x->'a', 'b', x->'b', 'gagnant', x->'gagnant')) from jsonb_array_elements(p.duels) x));
  select count(*) filter (where (x->>'vivant')::boolean), count(*) into vivants, total from jsonb_array_elements(p.joueurs) x;
  if (total > 1 and vivants <= 1) or vivants = 0 or p.manche >= 30 then
    select jsonb_agg(x || jsonb_build_object('gagne', total > 1 and (x->>'vivant')::boolean) order by o) into p.joueurs
      from jsonb_array_elements(p.joueurs) with ordinality t(x, o);
    p.statut := 'finie'; p.fin_phase := null;
    p.dernier_evenement := 'Partie terminée !';
    return p;
  end if;
  return bs_prive.nouvelle_greffe(p);
end $$;
revoke all on function bs_prive.nouvelle_greffe(public.bs_parties), bs_prive.lancer_combats(public.bs_parties), bs_prive.finir_combats(public.bs_parties) from public, anon, authenticated;

-- ======================================================================= Action principale
create or replace function public.bestioles(action text, p_code text default null, options jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid(); mon_pseudo text; p public.bs_parties; code_vise text := upper(btrim(coalesce(p_code, '')));
  essai text; liste jsonb; k int; j jsonb; m text; po text; tous_prets boolean;
begin
  select pseudo into mon_pseudo from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;

  if action = 'creer' then
    if not public.bs_acces() then raise exception 'Bestioles est en maintenance.' using errcode = '42501'; end if;
    loop
      essai := '';
      for i in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.bs_parties (code, hote, joueurs, dernier_evenement)
          values (essai, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', mon_pseudo)), mon_pseudo || ' a créé la partie.')
          returning * into p;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
    return to_jsonb(p);
  end if;

  select * into p from public.bs_parties where code = code_vise order by (statut = 'salon') desc, maj_le desc limit 1 for update;
  if not found then raise exception 'Aucune partie avec ce code.'; end if;

  if action = 'rejoindre' then
    if p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then return to_jsonb(p); end if;
    if not public.bs_acces(code_vise) then raise exception 'Bestioles est en maintenance.' using errcode = '42501'; end if;
    if p.statut <> 'salon' then raise exception 'La partie a déjà commencé.'; end if;
    if jsonb_array_length(p.joueurs) >= 8 then raise exception 'La partie est pleine.'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', mon_pseudo);
    p.dernier_evenement := mon_pseudo || ' a rejoint.';

  elsif not p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then
    raise exception 'Tu ne joues pas dans cette partie.';

  elsif action = 'quitter' then
    if p.statut not in ('salon', 'finie') then raise exception 'On ne quitte pas une partie en cours.'; end if;
    select coalesce(jsonb_agg(x), '[]'::jsonb) into liste from jsonb_array_elements(p.joueurs) x where x->>'id' <> moi::text;
    if jsonb_array_length(liste) = 0 then delete from public.bs_parties where id = p.id; return '{}'::jsonb; end if;
    p.joueurs := liste;
    if p.hote = moi then p.hote := (liste->0->>'id')::uuid; end if;
    p.dernier_evenement := mon_pseudo || ' est parti.';

  elsif action in ('lancer', 'rejouer') then
    if p.hote <> moi then raise exception 'Seul l''hôte peut lancer.'; end if;
    if action = 'rejouer' and p.statut <> 'finie' then raise exception 'La partie n''est pas finie.'; end if;
    if action = 'lancer' and p.statut <> 'salon' then raise exception 'La partie est déjà lancée.'; end if;
    select jsonb_agg(jsonb_build_object('id', x->>'id', 'pseudo', x->>'pseudo', 'pv', 15, 'vivant', true, 'morceaux', '{}'::jsonb, 'victoires', 0) order by o)
      into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality t(x, o);
    delete from bs_prive.postures where partie_id = p.id;
    p.manche := 0; p.historique := '[]'::jsonb; p.numero := p.numero + 1;
    p := bs_prive.nouvelle_greffe(p);

  elsif action = 'valider' then
    -- Mon morceau (parmi mes 3 offres) et ma posture pour le prochain duel
    if p.statut <> 'greffe' then raise exception 'Ce n''est pas le moment de greffer.'; end if;
    select o - 1, x into k, j from jsonb_array_elements(p.joueurs) with ordinality t(x, o) where x->>'id' = moi::text;
    if not (j->>'vivant')::boolean then raise exception 'Ta bestiole est éliminée.'; end if;
    if coalesce((j->>'pret')::boolean, false) then raise exception 'Tu as déjà choisi.'; end if;
    m := options->>'morceau'; po := options->>'posture';
    if not (j->'offres') ? m then raise exception 'Choisis un des morceaux proposés.'; end if;
    if po not in ('agressif', 'prudent', 'ruse') then raise exception 'Choisis une posture.'; end if;
    j := jsonb_set(j, '{morceaux}', bs_prive.greffer(j->'morceaux', m)) || '{"pret": true}'::jsonb;
    p.joueurs := jsonb_set(p.joueurs, array[k::text], j);
    insert into bs_prive.postures values (p.id, moi, p.manche, po) on conflict (partie_id, joueur, manche) do update set posture = excluded.posture;
    select bool_and(coalesce((x->>'pret')::boolean, false) or not (x->>'vivant')::boolean) into tous_prets from jsonb_array_elements(p.joueurs) x;
    if tous_prets then p := bs_prive.lancer_combats(p); end if;

  elsif action = 'temps' then
    if p.fin_phase is null or now() < p.fin_phase + interval '200 milliseconds' then return to_jsonb(p); end if;
    if p.statut = 'greffe' then p := bs_prive.lancer_combats(p);
    elsif p.statut = 'combat' then p := bs_prive.finir_combats(p);
    else return to_jsonb(p); end if;

  else
    raise exception 'Action inconnue.';
  end if;

  update public.bs_parties set
    hote = p.hote, statut = p.statut, joueurs = p.joueurs, manche = p.manche, duels = p.duels, debut = p.debut, fin_phase = p.fin_phase,
    historique = p.historique, dernier_evenement = p.dernier_evenement, numero = p.numero, version = p.version + 1, maj_le = now()
  where id = p.id returning * into p;
  return to_jsonb(p);
end $$;
revoke all on function public.bestioles(text, text, jsonb) from public, anon;
grant execute on function public.bestioles(text, text, jsonb) to authenticated;

-- Le site connaît la nouvelle page (présence dans les salons, salons abandonnés, changement de pseudo, invitations)
do $$
declare d text;
begin
  d := pg_get_functiondef('public.salon_table(text)'::regprocedure);
  if position('bestioles' in d) = 0 then
    execute replace(d, 'when ''motus'' then ''mo_parties''', 'when ''motus'' then ''mo_parties'' when ''bestioles'' then ''bs_parties''');
  end if;
  d := pg_get_functiondef('public.parties_abandonnees_fermer()'::regprocedure);
  if position('bestioles' in d) = 0 then
    execute replace(d, '''motus'',', '''motus'', ''bestioles'',');
  end if;
  d := pg_get_functiondef('public.changer_pseudo(text)'::regprocedure);
  if position('bs_parties' in d) = 0 then
    execute replace(d, '''cb_parties''] loop', '''cb_parties'', ''bs_parties''] loop');
  end if;
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'invitations_jeu_check' and conrelid = 'public.invitations'::regclass;
  if d is not null and position('bestioles' in d) = 0 then
    alter table public.invitations drop constraint invitations_jeu_check;
    execute 'alter table public.invitations add constraint invitations_jeu_check check (' || substr(d, 7) || ' or jeu = ''bestioles'' or jeu = ''chaud-bouillant'')';
  end if;
end $$;

-- 80 : robots (action « robot » / « retirer_robot » dans le salon). Ils choisissent leur morceau dès le début de la greffe
-- (une fusion s'ils peuvent) et une posture au hasard. Appliqué dans la base par les migrations 80_bestioles_robots et 80b.
