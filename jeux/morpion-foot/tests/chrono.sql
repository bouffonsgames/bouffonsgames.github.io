-- Essai isolé de l'horloge en ligne. Les deux comptes et le match sont annulés à la fin.
begin;
select set_config('mf.test_ids',(select array_agg(gen_random_uuid())::text from generate_series(1,3)),true);
insert into auth.users(id) select unnest(current_setting('mf.test_ids')::uuid[]);
insert into public.joueurs(id,pseudo) select x,'MF_'||left(replace(x::text,'-',''),14) from unnest(current_setting('mf.test_ids')::uuid[]) as x;
set local role authenticated;
do $initial$
declare
  ids uuid[]:=current_setting('mf.test_ids')::uuid[];
  p jsonb; q jsonb; c text; refus boolean:=false;
begin
  perform set_config('request.jwt.claim.sub',ids[1]::text,true);
  p:=public.morpion_foot('creer'); c:=p->>'code';
  if p->>'fin_phase' is not null then raise exception 'chrono en salon'; end if;
  perform set_config('request.jwt.claim.sub',ids[2]::text,true);
  perform public.morpion_foot('rejoindre',c);
  perform set_config('request.jwt.claim.sub',ids[1]::text,true);
  p:=public.morpion_foot('lancer',c);
  if (p->>'fin_phase')::timestamptz-(p->>'maj_le')::timestamptz is distinct from interval '30 seconds' then raise exception 'durée'; end if;
  q:=public.morpion_foot('temps',c);
  if q->'version'<>p->'version' or q->'fin_phase'<>p->'fin_phase' then raise exception 'expiration précoce'; end if;
  perform set_config('request.jwt.claim.sub',ids[2]::text,true);
  q:=public.morpion_foot('rejoindre',c);
  if q->'fin_phase'<>p->'fin_phase' or (q->>'maj_le')::timestamptz < (p->>'maj_le')::timestamptz then raise exception 'reconnexion'; end if;
  perform set_config('request.jwt.claim.sub',ids[3]::text,true);
  begin perform public.morpion_foot('temps',c);exception when others then refus:=sqlerrm like 'Tu ne participes%';end;
  if not refus then raise exception 'non participant'; end if;
  perform set_config('mf.code_test',c,true);
end $initial$;
reset role;
update public.mf_parties set fin_phase=clock_timestamp()-interval '1 second' where code=current_setting('mf.code_test');
set local role authenticated;
do $retard$
declare
  ids uuid[]:=current_setting('mf.test_ids')::uuid[];
  c text:=current_setting('mf.code_test'); p jsonb; q jsonb; v int;
begin
  perform set_config('request.jwt.claim.sub',ids[1]::text,true);
  p:=public.morpion_foot('etat',c); v:=(p->>'version')::int;
  q:=public.morpion_foot('jouer',c,jsonb_build_object('case',0,'version',v,'joueur','kylian-mbappe'));
  if q->'cases'<>p->'cases' or q->>'tour'<>'1' or q->>'coups'<>'1' or q->'historique'->0->>'type' is distinct from 'temps' then raise exception 'réponse hors délai'; end if;
  if (q->>'fin_phase')::timestamptz-(q->>'maj_le')::timestamptz is distinct from interval '30 seconds' then raise exception 'nouveau tour'; end if;
  perform set_config('request.jwt.claim.sub',ids[2]::text,true);
  p:=public.morpion_foot('temps',c);
  if p->'version'<>q->'version' or p->'fin_phase'<>q->'fin_phase' then raise exception 'expiration double'; end if;
  p:=public.morpion_foot('jouer',c,jsonb_build_object('case',0,'version',q->'version','joueur','kylian-mbappe'));
  if p->>'coups'<>'2' or p->>'tour'<>'0' or p->>'passes'<>'0' or (p->>'fin_phase')::timestamptz-(p->>'maj_le')::timestamptz is distinct from interval '30 seconds' then raise exception 'nouveau chrono après réponse'; end if;
  perform set_config('request.jwt.claim.sub',ids[1]::text,true);
  p:=public.morpion_foot('passer',c,p);
  if p->>'passes'<>'1' or p->>'tour'<>'1' then raise exception 'passe';end if;
end $retard$;
reset role;
update public.mf_parties set fin_phase=clock_timestamp()-interval '1 second' where code=current_setting('mf.code_test');
set local role authenticated;
do $fin$
declare
  ids uuid[]:=current_setting('mf.test_ids')::uuid[];
  c text:=current_setting('mf.code_test'); p jsonb;
begin
  perform set_config('request.jwt.claim.sub',ids[1]::text,true);
  p:=public.morpion_foot('temps',c);
  if p->>'statut'<>'finie' or p->>'fin_phase' is not null or p->>'gagnant' is not null or p->>'coups'<>'4' then raise exception 'match nul';end if;
  p:=public.morpion_foot('rejouer',c);
  if p->>'statut'<>'jeu' or p->>'passes'<>'0' or p->>'tour'<>'1' or (p->>'fin_phase')::timestamptz-(p->>'maj_le')::timestamptz is distinct from interval '30 seconds' then raise exception 'revanche';end if;
end $fin$;
reset role;
select true as tests_ok;
rollback;
