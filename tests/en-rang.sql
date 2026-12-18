-- Test avec annulation automatique de tous les profils et résultats de vérification.
begin;
-- Tests à exécuter dans une transaction qui sera annulée.
select set_config('er.fixtures',(select array_agg(gen_random_uuid())::text from generate_series(1,9)),true);
insert into auth.users(id) select unnest(current_setting('er.fixtures')::uuid[]);
insert into public.joueurs(id,pseudo) select x,'ER_'||left(replace(x::text,'-',''),14) from unnest(current_setting('er.fixtures')::uuid[]) as x;
set local role authenticated;
do $test$
declare
 ids uuid[]:=current_setting('er.fixtures')::uuid[]; p jsonb; z jsonb; c text; m jsonb;
 sol jsonb;notes int[];checklist text[]:='{}'; e bool; auteur text; autre text; cible text;
begin
 perform set_config('request.jwt.claim.sub',ids[1]::text,true);
 p:=public.en_rang('creer');c:=p->>'code';
 e:=false;begin perform public.en_rang('lancer',c);exception when others then e:=sqlerrm like 'Il faut%';end;
 if not e then raise exception 'minimum';end if;
 p:=public.en_rang('configurer',c,'{"themes":["lol"],"manches":3,"secondes":60}');
 if (p->'reglages')?'secondes' then raise exception 'ancien réglage de durée';end if;
 p:=public.en_rang('perso',c,'{"perso":4}');
 for i in 2..4 loop
  perform set_config('request.jwt.claim.sub',ids[i]::text,true);
  p:=public.en_rang('rejoindre',c);
 end loop;
 e:=false;begin perform public.en_rang('lancer',c);exception when others then e:=sqlerrm like 'Il faut%';end;
 if not e then raise exception 'autorisation';end if;
 perform set_config('request.jwt.claim.sub',ids[1]::text,true);
 p:=public.en_rang('lancer',c);
 perform public.en_rang_apercu((p->>'id')::uuid,(p->>'version')::int,2);
 if p->>'statut'<>'indices' or p->>'question'<>'lol:0' then raise exception 'départ';end if;
 perform set_config('request.jwt.claim.sub',ids[9]::text,true);
 if exists(select from public.er_parties where code=c) or public.en_rang_moi((p->>'id')::uuid) is not null then raise exception 'RLS';end if;
 e:=false;begin perform * from en_rang_prive.tirages;exception when insufficient_privilege then e:=true;end;
 if not e then raise exception 'notes publiques';end if;
 for tour in 1..3 loop
  notes:='{}';
  if p->>'question'=any(checklist) then raise exception 'Répétition';end if;
  checklist:=array_append(checklist,p->>'question');
  for i in 1..4 loop
   perform set_config('request.jwt.claim.sub',ids[i]::text,true);
   m:=public.en_rang_moi((p->>'id')::uuid);
   if m->>'note' is null or (m->>'note')::int not between 0 and 100 or (m->>'note')::int=any(notes) or m?'notes' then raise exception 'tirage';end if;
   notes:=array_append(notes,(m->>'note')::int);
   if p->>'resultat' is not null or p?'notes' then raise exception 'fuite';end if;
  end loop;
  if p->'file_indices' is distinct from p->'ordre' then raise exception 'ordre de passage';end if;
  for i in 1..4 loop
   if p->>'fin_phase' is not null then raise exception 'chrono sur la saisie';end if;
   auteur:=p->'file_indices'->>0;
   autre:=case when auteur=ids[1]::text then ids[2] else ids[1] end;
   perform set_config('request.jwt.claim.sub',autre,true);
   if public.en_rang('temps',c) is distinct from p then raise exception 'tour sauté';end if;
   e:=false;begin perform public.en_rang('indice',c,p||'{"texte":"avant mon tour"}'::jsonb);
     exception when others then e:=sqlerrm like 'Ce n%';end;
   if not e then raise exception 'indice prématuré';end if;
   e:=false;begin perform public.en_rang('message',c,p||'{"texte":"mon indice"}'::jsonb);
     exception when others then e:=sqlerrm like 'Le chat%';end;
   if not e then raise exception 'chat prématuré';end if;
   e:=false;begin perform public.en_rang('bouger',c,p||jsonb_build_object('cible',auteur,'place',0));
     exception when others then e:=sqlerrm like 'Ce joueur%';end;
   if not e then raise exception 'bouger sans mot';end if;
   perform set_config('request.jwt.claim.sub',auteur,true);
   p:=public.en_rang('indice',c,p||jsonb_build_object('texte','indice '||i));
   if i<4 and (p->>'statut'<>'indices' or p->'file_indices'->>0=auteur) then raise exception 'pas de passage immédiat';end if;
   if i=4 and p->>'statut'<>'placement' then raise exception 'pas de classement final';end if;
   foreach cible in array array['bouger','viser'] loop
    e:=false;begin perform public.en_rang(cible,c,p||jsonb_build_object('cible',auteur,'place',0));
     exception when others then e:=sqlerrm like 'Seuls les autres%';end;
    if not e then raise exception 'auto-classement %',cible;end if;
   end loop;
   perform set_config('request.jwt.claim.sub',autre,true);
   if i<4 then
     e:=false;begin perform public.en_rang('bouger',c,p||jsonb_build_object('cible',auteur,'place',i));
       exception when others then e:=sqlerrm like 'Place indisponible%';end;
     if not e then raise exception 'sortie du classement';end if;
   end if;
   z:=p;
   perform public.en_rang('viser',c,p||jsonb_build_object('cible',auteur,'place',0));
   p:=public.en_rang('bouger',c,p||jsonb_build_object('cible',auteur,'place',0));
   if p->'ordre'->>0 is distinct from auteur then raise exception 'insertion';end if;
   if i=3 then
     -- Un ancien indice reste déplaçable pendant que la dernière personne écrit.
     cible:=p->'ordre'->>2;
     perform set_config('request.jwt.claim.sub',auteur,true);
     p:=public.en_rang('bouger',c,p||jsonb_build_object('cible',cible,'place',0));
     if p->'ordre'->>0 is distinct from cible then raise exception 'ancien mot bloqué';end if;
   end if;
   if p->'file_indices'<>z->'file_indices' or p->>'fin_phase'<>z->>'fin_phase' then raise exception 'tour décalé';end if;
   if jsonb_array_length(p->'file_indices')<>4-i then raise exception 'file';end if;
  end loop;
  if p->>'statut'<>'placement' then raise exception 'phase';end if;
  if p->>'fin_phase' is not null or public.en_rang('temps',c) is distinct from p then raise exception 'chrono sur le classement';end if;
  p:=public.en_rang('message',c,p||'{"texte":"🔥"}'::jsonb);
  p:=public.en_rang('pret',c,p||'{"valide":true}'::jsonb);
  if jsonb_array_length(p->'prets')<>1 then raise exception 'validation';end if;
  z:=p;
  perform set_config('request.jwt.claim.sub',p->'ordre'->>0,true);
  e:=false;begin perform public.en_rang('bouger',c,p||jsonb_build_object('cible',p->'ordre'->>0,'place',3));
   exception when others then e:=sqlerrm like 'Seuls les autres%';end;
  if not e then raise exception 'auto-classement final';end if;
  perform set_config('request.jwt.claim.sub',p->'ordre'->>1,true);
  p:=public.en_rang('bouger',c,p||jsonb_build_object('cible',p->'ordre'->>0,'place',3));
  if p->'ordre'->>3<>z->'ordre'->>0 or p->'prets'<>'[]' then raise exception 'déplacement';end if;
  p:=public.en_rang('pret',c,z||'{"valide":true}'::jsonb);
  if p->'prets'<>'[]' then raise exception 'vote périmé';end if;
  select jsonb_agg(ids[i] order by notes[i] desc) into sol from generate_series(1,4) i;
  for i in 0..3 loop
   perform set_config('request.jwt.claim.sub',sol->>((i+1)%4),true);
   p:=public.en_rang('bouger',c,p||jsonb_build_object('cible',sol->>i,'place',i));
  end loop;
  for i in 1..4 loop
   perform set_config('request.jwt.claim.sub',ids[i]::text,true);
   p:=public.en_rang('pret',c,p||'{"valide":true}'::jsonb);
  end loop;
  if p->>'statut'<>'revelation' or p->'resultat'->'justes'<>sol then raise exception 'révélation';end if;
  perform set_config('request.jwt.claim.sub',ids[1]::text,true);
  if p->>'fin_phase' is not null or public.en_rang('temps',c) is distinct from p then raise exception 'chrono après révélation';end if;
  p:=public.en_rang('suite',c,p);
 end loop;
 if p->>'statut'<>'finie' or jsonb_array_length(p->'bilan')<>3 then raise exception 'fin';end if;
 perform set_config('er.serie',p->>'serie',true);
 p:=public.en_rang('rejouer',c);
 for i in 5..8 loop
  perform set_config('request.jwt.claim.sub',ids[i]::text,true);
  p:=public.en_rang('rejoindre',c);
 end loop;
 perform set_config('request.jwt.claim.sub',ids[9]::text,true);
 e:=false;begin perform public.en_rang('rejoindre',c);exception when others then e:=sqlerrm like '%complet%';end;
 if not e then raise exception 'maximum';end if;
 perform set_config('request.jwt.claim.sub',ids[1]::text,true);
 p:=public.en_rang('configurer',c,'{"themes":["foot","rap"],"manches":1,"serre":true}');
 p:=public.en_rang('lancer',c);
 if p->>'statut'<>'indices' or jsonb_array_length(p->'ordre')<>8 then raise exception 'revanche';end if;
 perform set_config('er.c',c,true);
end $test$;
reset role;
do $illimite$
declare p jsonb; z jsonb; c text:=current_setting('er.c'); uid text; k uuid;
begin
 -- Même une requête provenant d’une ancienne page avec un délai expiré ne peut plus avancer.
 update public.er_parties set fin_phase=now()-interval '2 days' where code=c returning id, file_indices->>0 into k,uid;
 p:=public.en_rang('temps',c);
 if p->'file_indices'->>0<>uid or jsonb_array_length(p->'file_indices')<>8 then raise exception 'horloge obsolète';end if;
 -- Vérifier spécifiquement qu’une note de zéro est lisible et que « Rien » est un indice valide.
 update en_rang_prive.tirages set notes=jsonb_set(notes,array[uid],'0') where partie=k;
 perform set_config('request.jwt.claim.sub',uid,true);
 if public.en_rang_moi(k)->>'note' is distinct from '0' then raise exception 'note zéro';end if;
 z:=public.en_rang('indice',c,p||'{"texte":"Rien"}'::jsonb);
 if z->'indices'->>uid is distinct from 'Rien' or z->>'fin_phase' is not null or jsonb_array_length(z->'file_indices')<>7
 then raise exception 'passage de main';end if;
 if (select count(*) from public.resultats where partie_id=current_setting('er.serie')::uuid and gagne)<>4 then raise exception 'résultats';end if;
end $illimite$;
select true as tests_ok,public.salon_table('en-rang') as table_jeu;
rollback;
