-- Reprendre une partie en cours, et fermer les parties que tout le monde a quittées.
--
-- Pendant une partie, chaque page de jeu « bat » toutes les 3 s (salon_battement). Si un joueur va voir le classement
-- ou une autre page, il reste dans la partie : un bouton « Rejoindre » lui est proposé partout sur le site
-- tant qu'au moins un autre joueur est encore sur la page de la partie.
-- Quand plus personne n'est sur la page d'une partie en cours depuis 2 minutes, la partie est fermée (supprimée).

-- Mes salons (comme avant : 20 s pour revenir) + mes parties en cours où il reste quelqu'un.
create or replace function public.mes_salons() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  moi uuid := auth.uid();
  r record; v_statut text; v_joueurs jsonb; presents int; res jsonb := '[]'::jsonb;
begin
  if moi is null then return res; end if;
  for r in select * from salon_presences where joueur = moi and vu_le > now() - interval '1 hour' order by vu_le desc loop
    v_statut := null;
    execute format('select statut, joueurs from %I p where p.code = $1 and p.joueurs @> $2 order by (p.statut <> ''finie'') desc, p.maj_le desc limit 1', r.tbl)
      into v_statut, v_joueurs using r.code, jsonb_build_array(jsonb_build_object('id', moi::text));
    continue when v_statut is null or v_statut = 'finie';
    if v_statut = 'salon' then
      if r.vu_le > now() - interval '20 seconds' then
        res := res || jsonb_build_object('page', r.page, 'code', r.code, 'type', 'salon',
          'reste', greatest(0, 20 - extract(epoch from now() - r.vu_le))::int);
      end if;
    else
      -- Partie en cours : rejoignable si un autre joueur de la partie a la page ouverte en ce moment.
      select count(*) into presents from salon_presences s
        where s.tbl = r.tbl and s.code = r.code and s.joueur <> moi and not s.parti and s.vu_le > now() - interval '15 seconds'
          and v_joueurs @> jsonb_build_array(jsonb_build_object('id', s.joueur::text));
      if presents > 0 then
        res := res || jsonb_build_object('page', r.page, 'code', r.code, 'type', 'partie', 'presents', presents);
      end if;
    end if;
  end loop;
  return res;
end $$;
revoke all on function public.mes_salons() from public, anon;
grant execute on function public.mes_salons() to authenticated;

-- Ferme les parties en cours que tout le monde a quittées depuis 2 minutes.
create or replace function public.parties_abandonnees_fermer() returns int
language plpgsql security definer set search_path = public as $$
declare t text; n int; total int := 0;
begin
  for t in select distinct public.salon_table(p) from unnest(array['roland-gamos', 'undercover', 'blind-test', 'plus-ou-moins', 'gribouille',
      'petit-bac', 'motus', 'nom-de-code', 'loup-garou', 'telephone', 'memes', 'point-barre', 'fausse-note', 'bombe-des-mots',
      'puissance-4', 'morpion-foot']) p loop
    begin
      execute format($q$
        delete from %1$I p where p.statut not in ('salon', 'finie') and p.maj_le < now() - interval '2 minutes'
          and not exists (select 1 from salon_presences s where s.tbl = %1$L and s.code = p.code and s.vu_le > now() - interval '2 minutes')$q$, t);
      get diagnostics n = row_count;
      total := total + n;
    exception when others then null;   -- une table qui refuse ne bloque pas les autres
    end;
  end loop;
  return total;
end $$;
revoke all on function public.parties_abandonnees_fermer() from public, anon, authenticated;

-- Toutes les minutes.
select cron.unschedule('parties-abandonnees') where exists (select 1 from cron.job where jobname = 'parties-abandonnees');
select cron.schedule('parties-abandonnees', '* * * * *', 'select public.parties_abandonnees_fermer()');
