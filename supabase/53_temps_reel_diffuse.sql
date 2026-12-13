-- Temps réel « diffusé » (Broadcast from Database) à la place de postgres_changes.
--
-- Avant : chaque page écoutait les changements des tables (postgres_changes). Pour CHAQUE modification,
-- le serveur vérifiait les droits de CHAQUE abonné : c'était de loin le plus gros travail de la base
-- (5 460 s de calcul en 10 jours, plus que tout le reste réuni), et c'est ce qui faisait ramer le site
-- quand plusieurs parties tournaient en même temps.
--
-- Maintenant : un déclencheur envoie chaque changement une seule fois sur un « sujet » (ex. « partie:<id> »),
-- avec le nom de la table comme événement. Les pages s'abonnent à ce sujet (BG.direct dans js/compte.js).
-- Les sujets privés (chat d'équipe de Motus, IA de l'arbitre de « Qui est le plus ? ») sont protégés
-- par une règle sur realtime.messages, vérifiée une seule fois quand on rejoint le sujet.

-- Déclencheur générique. Arguments : un ou plusieurs modèles de sujet, avec {colonne} remplacé par sa valeur.
-- Un « ! » devant le modèle = sujet privé.
create or replace function public.diffuser() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  modele text; sujet text; prive boolean; col text; i int;
begin
  for i in 0 .. tg_nargs - 1 loop
    modele := tg_argv[i];
    prive := left(modele, 1) = '!';
    sujet := ltrim(modele, '!');
    for col in select (regexp_matches(sujet, '\{([a-z_]+)\}', 'g'))[1] loop
      sujet := replace(sujet, '{' || col || '}', coalesce(r ->> col, ''));
    end loop;
    begin
      perform realtime.send(
        jsonb_build_object('type', tg_op, 'new', case when tg_op = 'DELETE' then null else r end,
                           'old', case when tg_op = 'DELETE' then r else null end),
        tg_table_name, sujet, prive);
    exception when others then null;   -- une diffusion ratée ne doit jamais bloquer le jeu (les pages relisent la partie)
    end;
  end loop;
  return null;
end $$;
revoke execute on function public.diffuser() from public, anon, authenticated;

-- « Qui est le plus ? » : les affirmations pour toute la partie, les échanges avec l'IA pour l'arbitre seul.
create or replace function public.diffuser_ptb_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.ptb_chat := case when tg_op = 'DELETE' then old else new end;
begin
  begin
    perform realtime.send(
      jsonb_build_object('type', tg_op, 'new', case when tg_op = 'DELETE' then null else to_jsonb(r) end,
                         'old', case when tg_op = 'DELETE' then to_jsonb(r) else null end),
      'ptb_chat',
      case when r.genre = 'affirmation' then 'partie:' || r.partie_id else 'ptb-arbitre:' || r.partie_id end,
      r.genre <> 'affirmation');
  exception when others then null;
  end;
  return null;
end $$;
revoke execute on function public.diffuser_ptb_chat() from public, anon, authenticated;

do $$
declare t text;
begin
  -- Les parties : sujet « partie:<id> »
  foreach t in array array['bb_parties','bt_parties','fn_parties','gb_parties','lg_parties','me_parties','mf_parties','mo_parties',
                           'nc_parties','p4_parties','pb_parties','pm_parties','ptb_parties','rg_parties','tl_parties','uc_parties','tj_parties'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_diffuser on public.%I', t);
      execute format('create trigger zz_diffuser after insert or update or delete on public.%I for each row execute function public.diffuser(%L)', t, 'partie:{id}');
    end if;
  end loop;
end $$;

drop trigger if exists zz_diffuser on public.gb_messages;
create trigger zz_diffuser after insert on public.gb_messages for each row execute function public.diffuser('partie:{partie_id}');
drop trigger if exists zz_diffuser on public.mo_chat;
create trigger zz_diffuser after insert on public.mo_chat for each row execute function public.diffuser('!mo-equipe:{partie_id}:{equipe}');
drop trigger if exists zz_diffuser on public.ptb_chat;
create trigger zz_diffuser after insert or delete on public.ptb_chat for each row execute function public.diffuser_ptb_chat();
drop trigger if exists zz_diffuser on public.sessions;
create trigger zz_diffuser after insert or update or delete on public.sessions for each row execute function public.diffuser('session:{id}');
drop trigger if exists zz_diffuser on public.groupes;
create trigger zz_diffuser after insert or update or delete on public.groupes for each row execute function public.diffuser('groupe:{id}');
drop trigger if exists zz_diffuser on public.groupe_membres;
create trigger zz_diffuser after insert or update or delete on public.groupe_membres for each row execute function public.diffuser('groupe:{groupe_id}', 'groupe-moi:{joueur}');
drop trigger if exists zz_diffuser on public.groupe_invitations;
create trigger zz_diffuser after insert or update or delete on public.groupe_invitations for each row execute function public.diffuser('groupe-moi:{a}');
drop trigger if exists zz_diffuser on public.invitations;
create trigger zz_diffuser after insert on public.invitations for each row execute function public.diffuser('amis:{a}');
drop trigger if exists zz_diffuser on public.amities;
create trigger zz_diffuser after insert or update or delete on public.amities for each row execute function public.diffuser('amis:{demandeur}', 'amis:{destinataire}');
drop trigger if exists zz_diffuser on public.fortune_signaux;
create trigger zz_diffuser after insert or update on public.fortune_signaux for each row execute function public.diffuser('fortune:{code}');
drop trigger if exists zz_diffuser on public.chrono_mots_signaux;
create trigger zz_diffuser after insert or update on public.chrono_mots_signaux for each row execute function public.diffuser('chrono-mots:{code}');

-- Sujets privés : vérifiés une fois, quand la page rejoint le sujet.
drop policy if exists "Sujets privés des jeux" on realtime.messages;
create policy "Sujets privés des jeux" on realtime.messages for select to authenticated using (
  case split_part(realtime.topic(), ':', 1)
    when 'mo-equipe' then exists (
      select 1 from public.mo_parties p, jsonb_array_elements(p.joueurs) j
      where p.id::text = split_part(realtime.topic(), ':', 2)
        and j ->> 'id' = (select auth.uid())::text
        and coalesce((j ->> 'equipe')::int, 0)::text = split_part(realtime.topic(), ':', 3))
    when 'ptb-arbitre' then exists (
      select 1 from public.ptb_parties p
      where p.id::text = split_part(realtime.topic(), ':', 2) and p.arbitre = (select auth.uid()))
    else false
  end);

-- Présence dans les salons : les pages battent maintenant toutes les 5 s (au lieu de 3 s) ;
-- un joueur est affiché « absent » après 12 s sans nouvelle (au lieu de 8 s).
do $$ declare d text; begin
d := pg_get_functiondef('public.salon_battement(text,text)'::regprocedure);
d := replace(d, 'interval ''8 seconds''', 'interval ''12 seconds''');
execute d; end $$;

-- Plus aucune page n'utilise postgres_changes : on retire les tables de la publication temps réel.
-- (Pour un nouveau jeu : ajouter un déclencheur « zz_diffuser » comme ci-dessus et écouter avec BG.direct.)
do $$ declare t record; begin
  for t in select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' loop
    execute format('alter publication supabase_realtime drop table %I.%I', t.schemaname, t.tablename);
  end loop;
end $$;
