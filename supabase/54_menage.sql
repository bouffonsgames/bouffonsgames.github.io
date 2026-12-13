-- Ménage pour alléger la base.
-- 1. Ancienne version du Jeu de la bombe (schéma bombe_mots), remplacée par bb_* : plus utilisée par le site.
drop function if exists public.bombe_mots_partie;
drop table if exists public.bombe_mots_signaux;
drop schema if exists bombe_mots cascade;

-- 2. Historique des tâches automatiques (Monopoly toutes les 5 s, parties abandonnées) : on ne garde qu'une heure.
delete from cron.job_run_details where end_time < now() - interval '1 hour';
select cron.unschedule('historique-taches') where exists (select 1 from cron.job where jobname = 'historique-taches');
select cron.schedule('historique-taches', '17 * * * *', $$delete from cron.job_run_details where end_time < now() - interval '1 hour'$$);
