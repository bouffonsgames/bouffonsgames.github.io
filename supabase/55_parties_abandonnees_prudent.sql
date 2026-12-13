-- Fermeture des parties abandonnées, version prudente (la version à 2 minutes supprimait des parties en cours
-- quand les téléphones se mettaient en veille ou que la base ralentissait).
-- Une partie n'est fermée que si personne n'a eu la page ouverte depuis 30 minutes ET qu'elle n'a pas bougé depuis 30 minutes.
-- Vérification toutes les 10 minutes.
create or replace function public.parties_abandonnees_fermer() returns int
language plpgsql security definer set search_path = public as $$
declare t text; n int; total int := 0;
begin
  for t in select distinct public.salon_table(p) from unnest(array['roland-gamos', 'undercover', 'blind-test', 'plus-ou-moins', 'gribouille',
      'petit-bac', 'motus', 'nom-de-code', 'loup-garou', 'telephone', 'memes', 'point-barre', 'fausse-note', 'bombe-des-mots',
      'puissance-4', 'morpion-foot']) p loop
    begin
      execute format($q$
        delete from %1$I p where p.statut not in ('salon', 'finie') and p.maj_le < now() - interval '30 minutes'
          and not exists (select 1 from salon_presences s where s.tbl = %1$L and s.code = p.code and s.vu_le > now() - interval '30 minutes')$q$, t);
      get diagnostics n = row_count;
      total := total + n;
    exception when others then null;
    end;
  end loop;
  return total;
end $$;
revoke all on function public.parties_abandonnees_fermer() from public, anon, authenticated;
select cron.alter_job((select jobid from cron.job where jobname = 'parties-abandonnees'), schedule := '*/10 * * * *', active := true);
