-- Déplacements transitoires sur le canal privé, sans sauvegarde du trajet de la souris.
-- Le serveur vérifie la présence et impose l'identité de l'émetteur.
create function en_rang_prive.apercu(p_id uuid,p_version int,p_place int) returns void
 language plpgsql security definer set search_path='' as $$
declare moi uuid:=auth.uid();
begin
 if moi is null or not exists(select 1 from public.er_parties p
  where p.id=p_id and p.version=p_version and p.statut in ('indices','placement')
   and p.joueurs @> jsonb_build_array(jsonb_build_object('id',moi::text))
   and p_place between 0 and jsonb_array_length(p.joueurs)-1) then return;end if;
 perform realtime.send(jsonb_build_object('type','UPDATE','new',jsonb_build_object(
   'id',moi,'version',p_version,'place',p_place,'date',clock_timestamp())),
   'er_apercu','en-rang:'||p_id::text,true);
end $$;
revoke all on function en_rang_prive.apercu(uuid,int,int) from public,anon;
grant execute on function en_rang_prive.apercu(uuid,int,int) to authenticated;
create function public.en_rang_apercu(p_id uuid,p_version int,p_place int) returns void
 language sql security invoker set search_path='' as $$select en_rang_prive.apercu(p_id,p_version,p_place)$$;
revoke all on function public.en_rang_apercu(uuid,int,int) from public,anon;
grant execute on function public.en_rang_apercu(uuid,int,int) to authenticated;

-- Si le salon a choisi uniquement LoL, commencer par le duo champion / rôle puis tirer sans répétition.
create or replace function en_rang_prive.tirer(p public.er_parties) returns public.er_parties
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
   order by (themes='["lol"]'::jsonb and cardinality(deja_vu)=0 and i=0) desc,random() limit 1;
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

