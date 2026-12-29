import json,re,sys
W=json.load(open("poids2.json")); src=open("./match.js").read()
import subprocess
PV,PA=json.loads(subprocess.check_output(["node","-e",'const G=require("./match.js");console.log(JSON.stringify([G.PV.flat(),G.PA.flat()]))'],env={**__import__("os").environ}))
AL="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"; P=.07
def ch(v): return AL[max(0,min(63,round(v/P)+32))]
w=lambda k:W.get(k,0); T=PV+PA
bases=["".join(ch(w("b:"+c+s)) for c in T) for s in("","+2","+3")]; S="".join(ch(w(f"s:{x}|{p}")) for x in PA for p in PV); C="".join(ch(w(f"c:{x}|{p}")) for x in PA for p in PV)
D="".join(ch(w("p:"+"|".join(sorted((PA[i],PA[j]))))) for i in range(len(PA)) for j in range(i))
Q={}
dv=lambda c:round((AL.index(c)-32)*P,2)
json.dump({"PV":PV,"PA":PA},open("cartes.json","w"))
# version arrondie, pour vérifier qu'elle joue aussi bien
q={}
for s,l in zip(("","+2","+3"),bases):
    for c,x in zip(T,l): q["b:"+c+s]=dv(x)
i=0
for x in PA:
    for p in PV: q[f"s:{x}|{p}"]=dv(S[i]); q[f"c:{x}|{p}"]=dv(C[i]); i+=1
i=0
for a in range(len(PA)):
    for b in range(a): q["p:"+"|".join(sorted((PA[a],PA[b])))]=dv(D[i]); i+=1
json.dump(q,open("poids_sql.json","w"))
A=json.load(open("ancres.json"))
arr=lambda l:"array["+", ".join(f"'{x}'" for x in l)+"]"
sql=f"""-- Ball vs Ball : de vrais bots pour le mode classé. Un seul cerveau, réglé par l'Elo : il note chaque carte proposée et se trompe d'autant plus que son Elo est bas.
-- Honnête : mêmes offres, mêmes rerolls, mêmes PV qu'un joueur ; il ne connaît que ce qui est public (le pouvoir adverse, à partir de la manche 2).
-- Les notes viennent de 158 000 combats simulés (voir SUIVI.md). Après un gros rééquilibrage, il faut les refaire.
create table if not exists public.bvb_bot_notes (cle text primary key, v real not null);
alter table public.bvb_bot_notes enable row level security;
revoke all on public.bvb_bot_notes from anon, authenticated;
do $notes$   -- une lettre par note, par pas de 0,07 ; b : la carte seule (et ses niveaux 2 et 3), s : passif avec un pouvoir, c : passif contre un pouvoir, p : deux passifs ensemble
declare al text := '{AL}';
  pv text[] := {arr(PV)};
  pa text[] := {arr(PA)};
  t text[] := pv || pa; np int := cardinality(pv);
begin
  delete from public.bvb_bot_notes;
  insert into public.bvb_bot_notes select k, (strpos(al, l) - 33) * 0.07 from (
    select 'b:' || t[i] || n.s as k, substr(n.x, i, 1) as l from generate_series(1, cardinality(t)) i, (values
      ('', '{bases[0]}'),
      ('+2', '{bases[1]}'),
      ('+3', '{bases[2]}')) n(s, x)
    union all select n.s || ':' || pa[a] || '|' || pv[b], substr(n.x, (a - 1) * np + b, 1) from generate_series(1, cardinality(pa)) a, generate_series(1, np) b, (values
      ('s', '{S}'),
      ('c', '{C}')) n(s, x)
    union all select 'p:' || case when o then pa[a] || '|' || pa[b] else pa[b] || '|' || pa[a] end, substr('{D}', (a - 1) * (a - 2) / 2 + b, 1)
      from generate_series(2, cardinality(pa)) a, generate_series(1, cardinality(pa) - 1) b, (values (true), (false)) z(o) where b < a) q where l <> 'g';
end $notes$;

create or replace function public.bvb_bot_n(k text) returns double precision language sql stable set search_path to '' as $f$ select coalesce((select v from public.bvb_bot_notes where cle = k), 0)::float8 $f$;
create or replace function public.bvb_bot_niv(c text, n int) returns double precision language sql stable set search_path to '' as $f$
  select public.bvb_bot_n('b:' || c) + case when n > 1 then public.bvb_bot_n('b:' || c || '+2') else 0 end + case when n > 2 then public.bvb_bot_n('b:' || c || '+3') else 0 end $f$;
-- Note d'une carte pour cette bille. adv : le pouvoir adverse, s'il est connu.
create or replace function public.bvb_bot_note(c text, n int, cartes jsonb, adv text) returns double precision language sql stable set search_path to '' as $f$
  select case when c = any (public.bvb_cartes_type(0)) then 0.55 * public.bvb_bot_niv(c, 1) + 0.3 * public.bvb_bot_niv(c, 2) + 0.15 * public.bvb_bot_niv(c, 3)
    else public.bvb_bot_niv(c, n) + (public.bvb_bot_n('s:' || c || '|' || (cartes->>0)) + case when adv is null then 0 else public.bvb_bot_n('c:' || c || '|' || adv) end) * (array[1, 1.35, 1.7])[n]
      + coalesce((select sum(public.bvb_bot_n('p:' || c || '|' || x)) from jsonb_array_elements_text(cartes) with ordinality as y(x, o) where o > 1 and x <> c), 0) end $f$;
-- Justesse de ses choix selon son Elo (mesurée en faisant jouer les bots entre eux) : 0 = au hasard, négatif = il préfère les mauvaises cartes, 20 = presque jamais d'erreur.
create or replace function public.bvb_bot_justesse(elo numeric) returns double precision language sql immutable set search_path to '' as $f$
  select case when elo <= {A[0][0]} then {A[0][1]} when elo >= {A[-1][0]} then {A[-1][1]} else (select s0 + (s1 - s0) * (elo - e0) / (e1 - e0) from (values {", ".join(f"({a[0]}, {b[0]}, {a[1]}, {b[1]})" for a,b in zip(A,A[1:]))}) t(e0, e1, s0, s1) where elo >= e0 and elo < e1) end $f$;
-- Une carte parmi l'offre, avec ses rerolls.
create or replace function public.bvb_bot_carte(t int, r int, cartes jsonb, offre jsonb, interdits jsonb, rerolls int, s double precision, adv text) returns text language plpgsql set search_path to '' as $f$
declare o jsonb := coalesce(offre, '[]'::jsonb); seuil float8; c text; k int; veut boolean;
begin
  if jsonb_array_length(o) = 0 then o := public.bvb_offre(t, r, cartes || interdits); end if;
  select avg(v) + 0.75 * coalesce(stddev_pop(v), 0) into seuil from (select public.bvb_bot_note(x, 1, cartes, adv) v from unnest(public.bvb_cartes_rang(t, r)) x where not (cartes || interdits) ? x and not public.bvb_incompatible(x, cartes)) z;
  for k in 1..coalesce(rerolls, 0) loop
    veut := case when s <= 0 then random() < 0.3 else random() < greatest(0.3, least(1, s / 3)) and (select max(public.bvb_bot_note(x, 1, cartes, adv)) from jsonb_array_elements_text(o) x) < seuil end;
    exit when not coalesce(veut, false);
    if jsonb_array_length(public.bvb_offre(t, r, cartes || o || interdits)) = 0 then exit; end if;
    o := public.bvb_offre(t, r, cartes || o || interdits);
  end loop;
  select x into c from jsonb_array_elements_text(o) x order by s * public.bvb_bot_note(x, 1, cartes, adv) - ln(-ln(random() * 0.999998 + 0.000001)) desc limit 1;
  return c;
end $f$;
create or replace function public.bvb_bot_build(j jsonb, rangs jsonb) returns jsonb language plpgsql set search_path to '' as $f$
declare cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); t int; s float8 := public.bvb_bot_justesse((j->>'elo')::numeric);
begin
  while jsonb_array_length(cartes) < 3 loop
    t := jsonb_array_length(cartes);
    cartes := cartes || to_jsonb(public.bvb_bot_carte(t, (rangs->>t)::int, cartes, null, '[]'::jsonb, 1, s, null));
  end loop;
  return j || jsonb_build_object('cartes', cartes, 'niveaux', case when jsonb_array_length(coalesce(j->'niveaux', '[]'::jsonb)) = 3 then j->'niveaux' else '[1, 1, 1]'::jsonb end, 'offre', '[]'::jsonb);
end $f$;
create or replace function public.bvb_bot_choix(j jsonb, manche int, rang int) returns jsonb language plpgsql set search_path to '' as $f$
declare s float8 := public.bvb_bot_justesse((j->>'elo')::numeric); adv text := case when public.bvb_bot_justesse((j->>'elo')::numeric) >= 1 then j->>'adv' end;
  r jsonb := j; nvx jsonb; c text; i int; tour int;
begin
  for tour in 1..2 loop   -- son choix, puis le bonus s'il a gagné la manche
    if coalesce((r->>'choix_fait')::boolean, false) then return r; end if;
    nvx := public.bvb_niveaux(r);
    if public.bvb_calendrier(manche) = 'passif' and r->>'etape' is distinct from 'bonus' then
      c := public.bvb_bot_carte(1, coalesce(rang, 1), r->'cartes', r->'offre', public.bvb_interdits('classique', manche, false), coalesce((r->>'rerolls')::int, 0), s, adv);
      if c is null then r := public.bvb_apres_choix(r || '{{"offre": []}}'::jsonb); continue; end if;
      r := public.bvb_apres_choix(r || jsonb_build_object('cartes', (r->'cartes') || to_jsonb(c), 'niveaux', nvx || '1'::jsonb, 'offre', '[]'::jsonb, 'dernier_choix', jsonb_build_object('type', 'passif', 'carte', c, 'niveau', 1)));
    else
      select k into i from (select (o - 1)::int as k, x, (nvx->>((o - 1)::int))::int as n from jsonb_array_elements_text(r->'cartes') with ordinality as y(x, o)) z
        where n < 3 and (k > 0 or r->>'etape' is distinct from 'bonus')
        order by s * case when k = 0 then public.bvb_bot_niv(x, n + 1) - public.bvb_bot_niv(x, n) else public.bvb_bot_note(x, n + 1, r->'cartes', adv) - public.bvb_bot_note(x, n, r->'cartes', adv) end - ln(-ln(random() * 0.999998 + 0.000001)) desc limit 1;
      if i is null then return r || jsonb_build_object('choix_fait', true, 'etape', null); end if;
      r := public.bvb_apres_choix(r || jsonb_build_object('niveaux', jsonb_set(nvx, array[i::text], to_jsonb((nvx->>i)::int + 1)), 'dernier_choix', jsonb_build_object('type', 'amelioration', 'carte', r->'cartes'->>i, 'niveau', (nvx->>i)::int + 1)));
    end if;
  end loop;
  return r || jsonb_build_object('choix_fait', true, 'etape', null);
end $f$;

-- Branchements : le bot remplace le hasard dans les fonctions existantes. Les billes test ne changent pas.
do $maj$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.bvb_completer(jsonb,jsonb)'::regprocedure);
  if d not like '%bvb_bot_build%' then
    a := E'begin\\n  while jsonb_array_length(cartes) < 3 loop'; if strpos(d, a) = 0 then raise exception 'bvb_completer a changé'; end if;
    execute replace(d, a, E'begin\\n  if (j->>''bot'')::boolean and j ? ''elo'' then return public.bvb_bot_build(j, rangs); end if;\\n  while jsonb_array_length(cartes) < 3 loop');
  end if;
  d := pg_get_functiondef('public.bvb_choix_auto(jsonb,integer,integer)'::regprocedure);
  if d not like '%bvb_bot_choix%' then
    a := E'  if j->>''etape'' is distinct from ''bonus'' then r :='; if strpos(d, a) = 0 then raise exception 'bvb_choix_auto a changé'; end if;
    execute replace(d, a, E'  if (j->>''bot'')::boolean and j ? ''elo'' then return public.bvb_bot_choix(j, manche, rang); end if;\\n' || a);
  end if;
  d := pg_get_functiondef('public.bvb_ouvrir_choix(public.bvb_parties)'::regprocedure);
  if d not like '%''adv''%' then
    a := 'then public.bvb_choix_auto(z.j, p.manche, p.rang_choix)'; if strpos(d, a) = 0 then raise exception 'bvb_ouvrir_choix a changé'; end if;
    execute replace(d, a, 'then public.bvb_choix_auto(z.j || jsonb_build_object(''adv'', (select e->''cartes''->>0 from jsonb_array_elements(p.joueurs) e where e->>''id'' <> z.j->>''id'' limit 1)), p.manche, p.rang_choix)');
  end if;
  -- Elo : échelle élargie (de 500 à 2000), 60 points en jeu.
  d := pg_get_functiondef('public.bvb_noter_elo(public.bvb_parties,boolean)'::regprocedure);
  if d not like '%1200.0%' then
    if strpos(d, 'round(32 *') = 0 or strpos(d, '/ 400.0') = 0 then raise exception 'bvb_noter_elo a changé'; end if;
    execute replace(replace(d, 'round(32 *', 'round(60 *'), '/ 400.0', '/ 1200.0');
  end if;
  -- Un bot proche de l'Elo du joueur, avec un nom.
  d := pg_get_functiondef('public.bvb_classe(text)'::regprocedure);
  if d not like '%bvb_bot_adversaire%' then
    a := '''pseudo'', mon_pseudo, ''avatar'', mon_avatar)'; b := '''pseudo'', ''Bot'', ''test'', true, ''bot'', true, ''elo'', 1000)';
    if strpos(d, a) = 0 or strpos(d, b) = 0 then raise exception 'bvb_classe a changé'; end if;
    d := replace(replace(d, a, '''pseudo'', mon_pseudo, ''avatar'', mon_avatar, ''elo'', e.elo)'), b, '''test'', true, ''bot'', true) || public.bvb_bot_adversaire(e.elo)');
    execute d;
  end if;
  -- Une nouvelle partie classée passe toujours par bvb_classe, pour tirer un nouveau bot.
  d := pg_get_functiondef('public.bvb_suivre_classe()'::regprocedure);
  if d not like '%Relance%' then
    a := E'    new.elo := null;'; if strpos(d, a) = 0 then raise exception 'bvb_suivre_classe a changé'; end if;
    execute replace(d, a, E'    raise exception ''Relance une partie depuis « Classé » (recharge la page si besoin).'';');
  end if;
end $maj$;
create or replace function public.bvb_bot_adversaire(elo_joueur int) returns jsonb language plpgsql set search_path to '' as $f$
declare x int := greatest({A[0][0]}, least({A[-1][0]}, elo_joueur + round(random() * 150 - 75)::int)); noms text[];
begin
  noms := case when x < 700 then array['Patate', 'Zigoto', 'Bidouille', 'Flagada', 'Pantoufle', 'Gribouille'] when x < 1000 then array['Boulon', 'Pépin', 'Ricochet', 'Cahuète', 'Bricole', 'Pistache']
    when x < 1300 then array['Rafale', 'Domino', 'Mistral', 'Pixel', 'Tornado', 'Jojo'] when x < 1600 then array['Vortex', 'Falcon', 'Nova', 'Cobalt', 'Mamba', 'Rocket']
    when x < 1850 then array['Titan', 'Onyx', 'Maestro', 'Spectre', 'Raptor', 'Vega'] else array['Omega', 'Zénith', 'Kaiser', 'Oracle', 'Infini', 'Goliath'] end;
  return jsonb_build_object('pseudo', noms[1 + floor(random() * cardinality(noms))::int], 'elo', x);
end $f$;
"""
fs=re.findall(r"create or replace function public\.(bvb_bot_\w+)\(([^)]*)\)",sql)
sig=[f"public.{n}({', '.join(' '.join(p.split()[1:]) for p in a.split(','))})" for n,a in fs]
sql+="revoke all on function "+", ".join(sig)+" from public, anon, authenticated;\n"
def ote(a,b):
    global sql
    i=sql.index(a); j=sql.index(b,i); x=sql[i:j]; sql=sql[:i]+sql[j:]; return x
j1=ote("-- Justesse de ses choix","-- Une carte parmi l'offre"); h=ote("-- Branchements :","create or replace function public.bvb_bot_adversaire"); ad=ote("create or replace function public.bvb_bot_adversaire","revoke all on function")
sep=lambda s:", ".join(x for x in sig if (("justesse" in x) or ("adversaire" in x))==s)
sql=sql[:sql.index("revoke all on function public.bvb_bot_n(")]+f"revoke all on function {sep(False)} from public, anon, authenticated;\n"
open("98.sql","w").write(sql); open("99.sql","w").write("-- Ball vs Ball : les bots du classé, réglage par l'Elo et branchements (suite de 98).\n"+j1+ad+f"revoke all on function {sep(True)} from public, anon, authenticated;\n"+h); print(len(sql),len(j1+ad+h))
