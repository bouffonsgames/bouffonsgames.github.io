-- En rang !  •  Notes privées et chaîne coopérative de 3 à 8 joueurs.
-- Sur base distante : exécuter dans une seule transaction. Pas de secrets dans er_parties.
set local lock_timeout = '4s';
create schema en_rang_prive;
revoke all on schema en_rang_prive from public, anon, authenticated;
grant usage on schema en_rang_prive to authenticated;

create table public.er_parties (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check (code ~ '^[A-Z]{4}$'),
 hote uuid not null,
 joueurs jsonb not null,
 statut text not null default 'salon' check (statut in ('salon','indices','placement','revelation','finie')),
 reglages jsonb not null default '{"themes":[],"manches":3,"secondes":90,"serre":false}',
 serie uuid not null default gen_random_uuid(),
 manche integer not null default 0,
 question text,
 ordre jsonb not null default '[]',
 indices jsonb not null default '{}',
 prets jsonb not null default '[]',
 messages jsonb not null default '[]',
 resultat jsonb,
 bilan jsonb not null default '[]',
 fin_phase timestamptz,
 dernier_evenement text,
 version integer not null default 1,
 maj_le timestamptz not null default clock_timestamp()
);
alter table public.er_parties enable row level security;
revoke all on public.er_parties from public, anon, authenticated;
grant select on public.er_parties to authenticated;
create policy er_membres on public.er_parties for select to authenticated
 using (joueurs @> jsonb_build_array(jsonb_build_object('id',(select auth.uid())::text)));
create policy er_direct on realtime.messages for select to authenticated
 using (split_part((select realtime.topic()), ':', 1) = 'en-rang' and exists (
   select 1 from public.er_parties p where p.id::text = split_part((select realtime.topic()), ':', 2)
   and p.joueurs @> jsonb_build_array(jsonb_build_object('id',(select auth.uid())::text))));
create trigger zz_diffuser after insert or update or delete on public.er_parties
 for each row execute function public.diffuser('!en-rang:{id}');

create table en_rang_prive.tirages (
 partie uuid primary key references public.er_parties(id) on delete cascade,
 notes jsonb not null default '{}',
 deja text[] not null default '{}'
);
alter table en_rang_prive.tirages enable row level security;
revoke all on en_rang_prive.tirages from public, anon, authenticated;
-- Les indices de questions correspondent à themes.js, dans chaque famille.
create function en_rang_prive.catalogue() returns jsonb language sql immutable set search_path='' as $$
 select '{"lol":16,"foot":16,"anime":16,"rap":16,"cine":16,"gaming":12,"series":12,"son":12,"sport":12,"food":12,"potes":12,"voyage":12,"web":12,"ecole":12,"chaos":12}'::jsonb
$$;

create function en_rang_prive.tirer(p public.er_parties) returns public.er_parties
language plpgsql set search_path='' as $$
declare
 deja_vu text[]; themes jsonb:=p.reglages->'themes'; famille text; q text;
 taille int:=case when (p.reglages->>'serre')::boolean then 28 else 100 end;
 base int:=floor(random()*(101-taille)); attrib jsonb; numeros int[];
begin
 select t.deja into deja_vu from en_rang_prive.tirages t where t.partie=p.id;
 -- Alterner les thèmes sélectionnés avant de les réutiliser. Garder la mémoire entre deux parties.
 select k into famille from jsonb_object_keys(en_rang_prive.catalogue()) k
 where themes='[]' or themes ? k
 order by (select count(*) from jsonb_array_elements(p.bilan) b where split_part(b->>'question',':',1)=k), random() limit 1;
 for tentative in 1..2 loop
   select famille||':'||i into q from generate_series(0,(en_rang_prive.catalogue()->>famille)::int-1) i
   where not (famille||':'||i)=any(deja_vu) and (famille||':'||i) is distinct from p.question
   order by random() limit 1;
   exit when q is not null;
   deja_vu:=array(select x from unnest(deja_vu) x where split_part(x,':',1)<>famille);
 end loop;
 select array(select i+base from generate_series(1,taille) i order by random() limit jsonb_array_length(p.joueurs)) into numeros;
 select jsonb_object_agg(j->>'id',numeros[a::int]), jsonb_agg(j->>'id' order by random())
 into attrib,p.ordre from jsonb_array_elements(p.joueurs) with ordinality t(j,a);
 update en_rang_prive.tirages set notes=attrib,deja=array_append(deja_vu,q) where partie=p.id;
 p.question:=q; p.manche:=p.manche+1; p.statut:='indices';
 p.prets:='[]'; p.indices:='{}'; p.resultat:=null; p.messages:='[]';
 p.fin_phase:=clock_timestamp()+make_interval(secs=>(p.reglages->>'secondes')::int/2);
 return p;
end $$;

create function en_rang_prive.reveler(p public.er_parties) returns public.er_parties
language plpgsql set search_path='' as $$
declare notes jsonb; solution jsonb; justes jsonb;
begin
 select t.notes into notes from en_rang_prive.tirages t where t.partie=p.id;
 select jsonb_agg(key order by value::int desc) into solution from jsonb_each_text(notes);
 select coalesce(jsonb_agg(uid order by i),'[]'::jsonb) into justes
 from jsonb_array_elements_text(p.ordre) with ordinality t(uid,i)
 where uid=(solution->>(i::int-1)) and p.indices ? uid;
 p.resultat:=jsonb_build_object('notes',notes,'solution',solution,'justes',justes);
 p.bilan:=p.bilan||jsonb_build_array(jsonb_build_object('question',p.question,'justes',justes));
 p.statut:='revelation'; p.prets:='[]'; p.fin_phase:=clock_timestamp()+interval '22 seconds';
 return p;
end $$;

create function en_rang_prive.avancer(p public.er_parties) returns public.er_parties
language plpgsql set search_path='' as $$
declare total integer; objectif integer;
begin
 if p.statut='indices' then
  p.statut:='placement'; p.prets:='[]';
  p.fin_phase:=clock_timestamp()+make_interval(secs=>(p.reglages->>'secondes')::int/2);
 elsif p.statut='placement' then p:=en_rang_prive.reveler(p);
 elsif p.statut='revelation' then
  if p.manche<(p.reglages->>'manches')::int then p:=en_rang_prive.tirer(p);
  else
   p.statut:='finie'; p.fin_phase:=null; p.prets:='[]';
   select sum(jsonb_array_length(b->'justes')) into total from jsonb_array_elements(p.bilan) b;
   objectif:=ceil(jsonb_array_length(p.joueurs)*p.manche*0.60);
   insert into public.resultats(jeu,partie_id,joueur_id,gagne)
     select 'en-rang',p.serie,j.id,total>=objectif from public.joueurs j
     where p.joueurs @> jsonb_build_array(jsonb_build_object('id',j.id::text));
  end if;
 end if;
 return p;
end $$;

-- Une seule observation par joueur : aucune possibilité de choisir l'identité à consulter.
create function en_rang_prive.ma_note(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('note',t.notes->((select auth.uid())::text),'serie',p.serie,'manche',p.manche,'horloge',clock_timestamp())
 from public.er_parties p join en_rang_prive.tirages t on p.id=t.partie
 where p.id=p_id and (select auth.uid()) is not null and p.statut in ('indices','placement')
   and p.joueurs @> jsonb_build_array(jsonb_build_object('id',(select auth.uid())::text))
$$;

create function en_rang_prive.jouer(action text, p_code text, options jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 moi uuid:=auth.uid(); cle text:=moi::text; nom text; p public.er_parties; essai text;
 n int; pers int; dest int; liste jsonb; texte text; item jsonb; pos int;
begin
 if moi is null then raise exception 'Connecte-toi pour jouer.'; end if;
 select pseudo into nom from public.joueurs where id=moi;
 if nom is null then raise exception 'Choisis ton pseudo.'; end if;
 if action='creer' then
  for tentative in 1..30 loop
   essai:='';
   for i in 1..4 loop essai:=essai||substr('ABCDEFGHJKLMNPQRSTUVWXYZ',1+floor(random()*24)::int,1); end loop;
   insert into public.er_parties(code,hote,joueurs)
    values(essai,moi,jsonb_build_array(jsonb_build_object('id',cle,'pseudo',nom,'perso',0)))
    on conflict(code) do nothing returning * into p;
   exit when found;
  end loop;
  if p.id is null then raise exception 'Réessaie de créer le salon.'; end if;
  insert into en_rang_prive.tirages(partie) values(p.id);
  return to_jsonb(p);
 end if;
 select * into p from public.er_parties where code=upper(trim(p_code)) for update;
 if p.id is null then raise exception 'Aucun salon avec ce code.'; end if;
 n:=jsonb_array_length(p.joueurs);
 if action='rejoindre' then
  if p.joueurs @> jsonb_build_array(jsonb_build_object('id',cle)) then
   return to_jsonb(p)||jsonb_build_object('maj_le',clock_timestamp());
  end if;
  if p.statut<>'salon' then raise exception 'Partie déjà lancée.'; end if;
  if n>=8 then raise exception 'Ce salon est complet.'; end if;
  select i into pers from generate_series(0,7) i where not p.joueurs @> jsonb_build_array(jsonb_build_object('perso',i)) order by i limit 1;
  p.joueurs:=p.joueurs||jsonb_build_array(jsonb_build_object('id',cle,'pseudo',nom,'perso',pers));
 else
  if not p.joueurs @> jsonb_build_array(jsonb_build_object('id',cle)) then raise exception 'Tu ne fais pas partie du salon.'; end if;
  if action in ('indice','bouger','pret','message','suite') and
     (p.serie::text is distinct from options->>'serie' or p.manche::text is distinct from options->>'manche'
      or p.statut is distinct from options->>'statut') then return to_jsonb(p); end if;
  if action in ('temps','indice','bouger','pret','message','suite') and p.fin_phase is not null and clock_timestamp()>=p.fin_phase then
    p:=en_rang_prive.avancer(p);
  else
   case action
   when 'temps' then return to_jsonb(p);
   when 'quitter' then
    if p.statut='finie' then return '{}'; end if;
    if p.statut<>'salon' then raise exception 'La manche est en cours.'; end if;
    if n=1 then delete from public.er_parties where id=p.id;return '{}';end if;
    select jsonb_agg(j order by i) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality x(j,i) where j->>'id'<>cle;
    if moi=p.hote then p.hote:=(p.joueurs->0->>'id')::uuid;end if;
   when 'perso' then
    pers:=(options->>'perso')::int;
    if p.statut<>'salon' or pers is null or pers not between 0 and 7 or p.joueurs @> jsonb_build_array(jsonb_build_object('perso',pers)) then raise exception 'Personnage indisponible.';end if;
    select jsonb_agg(case when j->>'id'=cle then j||jsonb_build_object('perso',pers) else j end order by i) into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality x(j,i);
   when 'configurer' then
    if p.statut<>'salon' or p.hote<>moi then raise exception 'Réglages réservés à l’hôte.'; end if;
    if options ? 'themes' then
     if jsonb_typeof(options->'themes') is distinct from 'array' or jsonb_array_length(options->'themes')>15 then raise exception 'Thèmes incorrects.';end if;
     select coalesce(jsonb_agg(distinct f),'[]'::jsonb) into liste from jsonb_array_elements_text(options->'themes') f where en_rang_prive.catalogue() ? f;
     if jsonb_array_length(liste)<>jsonb_array_length(options->'themes') then raise exception 'Thème inconnu.';end if;
     p.reglages:=jsonb_set(p.reglages,'{themes}',liste);
    end if;
    if (options->>'manches')::int in (1,3,5,7) then p.reglages:=jsonb_set(p.reglages,'{manches}',to_jsonb((options->>'manches')::int));end if;
    if (options->>'secondes')::int in (60,90,120) then p.reglages:=jsonb_set(p.reglages,'{secondes}',to_jsonb((options->>'secondes')::int));end if;
    if jsonb_typeof(options->'serre')='boolean' then p.reglages:=jsonb_set(p.reglages,'{serre}',options->'serre');end if;
   when 'lancer' then
    if p.statut<>'salon' or p.hote<>moi or n not between 3 and 8 then raise exception 'Il faut 3 à 8 joueurs et l’hôte pour lancer.';end if;
    p.serie:=gen_random_uuid();p.manche:=0;p.bilan:='[]';p:=en_rang_prive.tirer(p);
   when 'rejouer' then
    if p.statut<>'finie' or p.hote<>moi then raise exception 'Seul l’hôte peut relancer une partie terminée.';end if;
    p.statut:='salon';p.manche:=0;p.bilan:='[]';p.resultat:=null;p.indices:='{}';p.prets:='[]';p.messages:='[]';p.ordre:='[]';
    update en_rang_prive.tirages set notes='{}' where partie=p.id;
   when 'indice','message' then
    if p.statut not in ('indices','placement') then return to_jsonb(p);end if;
    texte:=trim(regexp_replace(coalesce(options->>'texte',''),'[[:space:][:cntrl:]]+',' ','g'));
    if length(texte) not between 1 and 44 then raise exception 'Écris entre 1 et 44 caractères.';end if;
    if texte ~ '^[^[:alpha:]]*[0-9][^[:alpha:]]*$' or texte ~ '[0-9][[:space:]]*(/|sur)[[:space:]]*100' then raise exception 'Garde ta note secrète ! Donne un exemple.';end if;
    if action='indice' then
     if p.indices ? cle then return to_jsonb(p);end if;
     p.indices:=jsonb_set(p.indices,array[cle],to_jsonb(texte)); p.prets:='[]';
     if p.statut='indices' and (select count(*) from jsonb_object_keys(p.indices))=n then p:=en_rang_prive.avancer(p);end if;
    else
     if exists(select from jsonb_array_elements(p.messages) m where m->>'id'=cle and (m->>'date')::timestamptz>clock_timestamp()-interval '900 milliseconds') then return to_jsonb(p);end if;
     if jsonb_array_length(p.messages)>=12 then p.messages:=p.messages-0;end if;
     p.messages:=p.messages||jsonb_build_array(jsonb_build_object('id',cle,'texte',texte,'date',clock_timestamp()));
    end if;
   when 'bouger' then
    dest:=(options->>'place')::int;
    if p.statut not in ('indices','placement') or dest is null or dest not between 0 and n-1 then raise exception 'Place indisponible.';end if;
    if p.ordre->>dest=cle then return to_jsonb(p);end if;
    -- Retirer uniquement l'appelant, puis l'insérer à la place demandée.
    liste:=p.ordre-cle;
    p.ordre:=jsonb_insert(liste,array[dest::text],to_jsonb(cle));p.prets:='[]';
   when 'pret' then
    if p.statut<>'placement' or (options->'ordre') is distinct from p.ordre then return to_jsonb(p);end if;
    if not (p.indices ? cle) then raise exception 'Donne ton indice d’abord.'; end if;
    if options->>'valide'='true' then
      if p.prets ? cle then return to_jsonb(p);end if;
      p.prets:=p.prets||jsonb_build_array(cle);
      if jsonb_array_length(p.prets)=n then p:=en_rang_prive.avancer(p);end if;
    else p.prets:=p.prets-cle;end if;
   when 'suite' then
    if p.statut<>'revelation' or p.hote<>moi then return to_jsonb(p);end if;
    p:=en_rang_prive.avancer(p);
   else raise exception 'Action inconnue.';
   end case;
  end if;
 end if;
 update public.er_parties set joueurs=p.joueurs,hote=p.hote,statut=p.statut,reglages=p.reglages,
   serie=p.serie,manche=p.manche,question=p.question,ordre=p.ordre,indices=p.indices,prets=p.prets,
   messages=p.messages,resultat=p.resultat,bilan=p.bilan,fin_phase=p.fin_phase,maj_le=clock_timestamp(),version=p.version+1
 where id=p.id returning * into p;
 return to_jsonb(p);
end $$;

revoke execute on all functions in schema en_rang_prive from public, anon, authenticated;
grant execute on function en_rang_prive.jouer(text,text,jsonb), en_rang_prive.ma_note(uuid) to authenticated;
create function public.en_rang(action text,p_code text default null,options jsonb default '{}') returns jsonb
 language sql security invoker set search_path='' as $$select en_rang_prive.jouer(action,p_code,options)$$;
create function public.en_rang_moi(p_id uuid) returns jsonb
 language sql stable security invoker set search_path='' as $$select en_rang_prive.ma_note(p_id)$$;
revoke all on function public.en_rang(text,text,jsonb), public.en_rang_moi(uuid) from public,anon;
grant execute on function public.en_rang(text,text,jsonb), public.en_rang_moi(uuid) to authenticated;

-- Étendre les listes existantes à partir des définitions en place, sans figer les jeux des autres contributeurs.
do $er$
declare c record; src text;
begin
 for c in select conrelid::regclass as tbl, conname, pg_get_expr(conbin,conrelid) as choix
   from pg_constraint where (conrelid='public.resultats'::regclass and conname='resultats_jeu_check')
   or (conrelid='public.invitations'::regclass and conname='invitations_jeu_check') loop
  if position('''en-rang''' in c.choix)=0 then
    execute format('alter table %s drop constraint %I, add constraint %I check ((%s) or jeu = ''en-rang'')', c.tbl,c.conname,c.conname,c.choix);
  end if;
 end loop;
 src:=pg_get_functiondef('public.salon_table(text)'::regprocedure);
 if position('case p_page' in src)=0 then raise exception 'Vérifier salon_table';end if;
 execute replace(src,'case p_page','case p_page when ''en-rang'' then ''er_parties''');
 src:=pg_get_functiondef('public.amis_activite()'::regprocedure);
 if position('case when r.tbl = ''rg_parties'' then 8' in src)>0 then
   execute replace(src,'case when r.tbl = ''rg_parties'' then 8','case when r.tbl in (''rg_parties'', ''er_parties'') then 8');
 end if;
 src:=pg_get_functiondef('public.parties_abandonnees_fermer()'::regprocedure);
 execute replace(src,'unnest(array[''roland-gamos''','unnest(array[''en-rang'',''roland-gamos''');
end $er$;
