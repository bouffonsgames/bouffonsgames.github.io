-- En rang ! Les joueurs décident du rythme, notes distinctes de 0 à 100.
alter table public.er_parties alter column reglages
  set default '{"themes":[],"manches":3,"serre":false}'::jsonb;

CREATE OR REPLACE FUNCTION en_rang_prive.tirer(p public.er_parties)
 RETURNS public.er_parties
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 deja_vu text[]; themes jsonb:=p.reglages->'themes'; famille text; q text;
 taille int:=case when (p.reglages->>'serre')::boolean then 28 else 101 end;
 base int:=floor(random()*(102-taille)); attrib jsonb; numeros int[];
begin
 select t.deja into deja_vu from en_rang_prive.tirages t where t.partie=p.id;
 -- Alterner les thèmes sélectionnés avant de les réutiliser. Garder la mémoire entre deux parties.
 select k into famille from jsonb_object_keys(en_rang_prive.catalogue()) k
 where themes='[]' or themes ? k
 order by (select count(*) from jsonb_array_elements(p.bilan) b where split_part(b->>'question',':',1)=k), random() limit 1;
 for tentative in 1..2 loop
   select famille||':'||i into q from generate_series(0,(en_rang_prive.catalogue()->>famille)::int-1) i
   where not (famille||':'||i)=any(deja_vu) and (famille||':'||i) is distinct from p.question
   order by (themes in ('["lol"]'::jsonb,'["food"]'::jsonb) and cardinality(deja_vu)=0 and i=0) desc,random() limit 1;
   exit when q is not null;
   deja_vu:=array(select x from unnest(deja_vu) x where split_part(x,':',1)<>famille);
 end loop;
 select array(select i+base from generate_series(0,taille-1) i order by random() limit jsonb_array_length(p.joueurs)) into numeros;
 select jsonb_object_agg(j->>'id',numeros[a::int]), jsonb_agg(j->>'id' order by random())
 into attrib,p.ordre from jsonb_array_elements(p.joueurs) with ordinality t(j,a);
 update en_rang_prive.tirages set notes=attrib,deja=array_append(deja_vu,q) where partie=p.id;
 -- L'ordre de passage est indépendant des notes. Le classement occupe le début de la file.
 p.file_indices:=p.ordre;
 p.question:=q; p.manche:=p.manche+1; p.statut:='indices';
 p.prets:='[]'; p.indices:='{}'; p.resultat:=null; p.messages:='[]';
 p.fin_phase:=null;
 return p;
end $function$;

CREATE OR REPLACE FUNCTION en_rang_prive.reveler(p public.er_parties)
 RETURNS public.er_parties
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare notes jsonb; solution jsonb; justes jsonb;
begin
 select t.notes into notes from en_rang_prive.tirages t where t.partie=p.id;
 select jsonb_agg(key order by value::int desc) into solution from jsonb_each_text(notes);
 select coalesce(jsonb_agg(uid order by i),'[]'::jsonb) into justes
 from jsonb_array_elements_text(p.ordre) with ordinality t(uid,i)
 where uid=(solution->>(i::int-1)) and p.indices ? uid;
 p.resultat:=jsonb_build_object('notes',notes,'solution',solution,'justes',justes);
 p.bilan:=p.bilan||jsonb_build_array(jsonb_build_object('question',p.question,'justes',justes));
 p.statut:='revelation'; p.prets:='[]'; p.fin_phase:=null;
 return p;
end $function$;

CREATE OR REPLACE FUNCTION en_rang_prive.avancer(p public.er_parties)
 RETURNS public.er_parties
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare total integer; objectif integer;
begin
 p.fin_phase:=null;
 if p.statut='indices' then
  if jsonb_array_length(p.file_indices)>0 then
    -- Seul l’envoi de l’indice courant fait avancer la file.
    if not (p.indices ? (p.file_indices->>0)) then return p; end if;
    p.file_indices:=p.file_indices-0;
    if jsonb_array_length(p.file_indices)>0 then return p;end if;
  end if;
  p.statut:='placement'; p.prets:='[]';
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
end $function$;

CREATE OR REPLACE FUNCTION en_rang_prive.jouer(action text, p_code text, options jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 moi uuid:=auth.uid(); cle text:=moi::text; nom text; p public.er_parties; essai text;
 n int; pers int; dest int; liste jsonb; texte text; cible text:=options->>'cible';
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
  if action in ('indice','bouger','viser','pret','message','suite') and
     (p.serie::text is distinct from options->>'serie' or p.manche::text is distinct from options->>'manche'
      or p.statut is distinct from options->>'statut') then return to_jsonb(p); end if;
  -- Les anciennes pages peuvent encore appeler « temps ». Ne jamais sauter de tour.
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
    if jsonb_typeof(options->'serre')='boolean' then p.reglages:=jsonb_set(p.reglages,'{serre}',options->'serre');end if;
   when 'lancer' then
    if p.statut<>'salon' or p.hote<>moi or n not between 3 and 8 then raise exception 'Il faut 3 à 8 joueurs et l’hôte pour lancer.';end if;
    p.serie:=gen_random_uuid();p.manche:=0;p.bilan:='[]';p:=en_rang_prive.tirer(p);
   when 'rejouer' then
    if p.statut<>'finie' or p.hote<>moi then raise exception 'Seul l’hôte peut relancer une partie terminée.';end if;
    p.statut:='salon';p.manche:=0;p.bilan:='[]';p.resultat:=null;p.indices:='{}';p.prets:='[]';p.messages:='[]';p.ordre:='[]';p.file_indices:=null;
    update en_rang_prive.tirages set notes='{}' where partie=p.id;
   when 'indice','message' then
    if p.statut not in ('indices','placement') then return to_jsonb(p);end if;
    if p.file_indices is not null then
      if action='indice' and (p.statut<>'indices' or cle is distinct from p.file_indices->>0) then
        raise exception 'Ce n’est pas à toi d’écrire.';
      end if;
      if action='message' and p.statut<>'placement' then raise exception 'Le chat ouvre au classement final.';end if;
    end if;
    texte:=trim(regexp_replace(coalesce(options->>'texte',''),'[[:space:][:cntrl:]]+',' ','g'));
    if length(texte) not between 1 and 44 then raise exception 'Écris entre 1 et 44 caractères.';end if;
    if texte ~ '^[^[:alpha:]]*[0-9][^[:alpha:]]*$' or texte ~ '[0-9][[:space:]]*(/|sur)[[:space:]]*100' then raise exception 'Garde ta note secrète ! Donne un exemple.';end if;
    if action='indice' then
     if p.indices ? cle then return to_jsonb(p);end if;
     p.indices:=jsonb_set(p.indices,array[cle],to_jsonb(texte)); p.prets:='[]';
     if p.statut='indices' and (p.file_indices is not null or (select count(*) from jsonb_object_keys(p.indices))=n) then
       -- Envoi et passage de main dans la même transaction, sans validation intermédiaire.
       p:=en_rang_prive.avancer(p);
     end if;
    else
     if exists(select from jsonb_array_elements(p.messages) m where m->>'id'=cle and (m->>'date')::timestamptz>clock_timestamp()-interval '900 milliseconds') then return to_jsonb(p);end if;
     if jsonb_array_length(p.messages)>=12 then p.messages:=p.messages-0;end if;
     p.messages:=p.messages||jsonb_build_array(jsonb_build_object('id',cle,'texte',texte,'date',clock_timestamp()));
    end if;
   when 'bouger','viser' then
    if cible is null or not (p.ordre ? cible) then raise exception 'Choisis un joueur.';end if;
    if cible=cle then raise exception 'Seuls les autres peuvent te classer.';end if;
    if p.statut='indices' then
      if p.file_indices is null or not (p.indices ? cible) then raise exception 'Ce joueur n’a pas encore répondu.';end if;
      -- Le classement des indices publiés reste ouvert pendant la saisie suivante.
      select count(*) into n from jsonb_object_keys(p.indices);
    elsif p.statut<>'placement' then
      return to_jsonb(p);
    end if;
    dest:=(options->>'place')::int;
    if dest is null or dest not between 0 and n-1 then raise exception 'Place indisponible.';end if;
    if action='viser' then
      if p.version::text=options->>'version' then
        perform realtime.send(jsonb_build_object('type','UPDATE','new',jsonb_build_object(
          'id',cible,'auteur',cle,'version',p.version,'place',dest,'date',clock_timestamp())),
          'er_apercu','en-rang:'||p.id::text,true);
      end if;
      return '{}'::jsonb;
    end if;
    if p.ordre->>dest=cible then return to_jsonb(p);end if;
    liste:=p.ordre-cible;
    p.ordre:=jsonb_insert(liste,array[dest::text],to_jsonb(cible));p.prets:='[]';
   when 'pret' then
    if p.statut<>'placement' or (options->'ordre') is distinct from p.ordre then return to_jsonb(p);end if;
    if p.file_indices is null and not (p.indices ? cle) then raise exception 'Donne ton indice d’abord.'; end if;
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
 update public.er_parties set joueurs=p.joueurs,hote=p.hote,statut=p.statut,reglages=p.reglages,
   serie=p.serie,manche=p.manche,question=p.question,ordre=p.ordre,indices=p.indices,file_indices=p.file_indices,prets=p.prets,
   messages=p.messages,resultat=p.resultat,bilan=p.bilan,fin_phase=p.fin_phase,maj_le=clock_timestamp(),version=p.version+1
 where id=p.id returning * into p;
 return to_jsonb(p);
end $function$;

-- Retirer les échéances déjà programmées, sans modifier les réponses ni les résultats.
update public.er_parties
set fin_phase=null, reglages=reglages-'secondes', maj_le=clock_timestamp(), version=version+1
where statut in ('salon','indices','placement','revelation') and (fin_phase is not null or reglages ? 'secondes');
