-- Ball vs Ball, classé : plus de reprise. Quitter = défaite contre un vrai joueur ; contre un bot, rien pendant la manche 1, défaite ensuite.
-- La page dit « je suis là » toutes les 10 s (bvb_classe('present')). 45 s sans nouvelles : le joueur a quitté. Un simple rechargement ne fait donc rien perdre.
create table if not exists public.bvb_presence (partie uuid references public.bvb_parties(id) on delete cascade, joueur uuid, vu_le timestamptz not null default now(), primary key (partie, joueur));
alter table public.bvb_presence enable row level security;
revoke all on public.bvb_presence from anon, authenticated;

-- Fait quitter un joueur, comme s'il l'avait demandé lui-même.
create or replace function public.bvb_classe_quitter(p_code text, qui uuid) returns void language plpgsql security definer set search_path to '' as $f$
declare avant text := current_setting('request.jwt.claims', true);
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', qui, 'role', 'authenticated')::text, true);
  perform public.ball_vs_ball('quitter', p_code);
  perform set_config('request.jwt.claims', coalesce(avant, ''), true);
end $f$;
-- Range les parties dont un joueur est parti. Si les deux sont partis, c'est le premier parti qui perd.
create or replace function public.bvb_classe_absents() returns void language plpgsql security definer set search_path to '' as $f$
declare r record;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('bvb_file', 0)) then return; end if;   -- quelqu'un d'autre s'en occupe
  for r in select distinct on (p.id) p.code, (j->>'id')::uuid as qui
      from public.bvb_parties p cross join lateral jsonb_array_elements(p.joueurs) j left join public.bvb_presence v on v.partie = p.id and v.joueur = (j->>'id')::uuid
      where p.classee and p.statut not in ('finie', 'salon') and not coalesce((j->>'test')::boolean, false)
        and case when v.vu_le is not null then v.vu_le < now() - interval '45 seconds'
                 when exists (select 1 from public.bvb_presence w where w.partie = p.id) then p.cree_le < now() - interval '60 seconds'   -- jamais venu
                 else p.maj_le < now() - interval '10 minutes' end                                                                     -- anciennes pages
      order by p.id, v.vu_le nulls first loop
    perform public.bvb_classe_quitter(r.code, r.qui);
  end loop;
end $f$;
revoke all on function public.bvb_classe_quitter(text, uuid), public.bvb_classe_absents() from public, anon, authenticated;

do $maj$
declare d text; r record;
begin
  for r in select * from (values
    ('public.bvb_classe(text)', '(''etat'', ''lancer'', ''chercher'', ''annuler'')', '(''etat'', ''lancer'', ''chercher'', ''annuler'', ''present'')'),
    ('public.bvb_classe(text)', '  if action <> ''etat'' then perform pg_advisory_xact_lock',
     E'  if action = ''present'' then\n    insert into public.bvb_presence (partie, joueur) select id, moi from public.bvb_parties where classee and joueurs @> jsonb_build_array(jsonb_build_object(''id'', moi)) and statut not in (''finie'', ''salon'')\n      on conflict (partie, joueur) do update set vu_le = now();\n    perform public.bvb_classe_absents(); return ''{}''::jsonb;\n  end if;\n  if action <> ''etat'' then perform pg_advisory_xact_lock'),
    ('public.bvb_classe(text)', '  if action = ''annuler'' then delete', E'  perform public.bvb_classe_absents();\n  if action = ''annuler'' then delete'),
    ('public.bvb_classe(text)', '''en_cours'', p.code);', '''en_cours'', p.code, ''compte'', p.manche >= 2 or not p.joueurs @> ''[{"test": true}]''::jsonb);'),
    ('public.bvb_classe(text)', '  if p.id is not null then delete', E'  if p.id is not null and exists (select 1 from public.bvb_presence where partie = p.id and joueur = moi) then   -- il y a déjà joué, puis il l''a quittée\n    perform public.bvb_classe_quitter(p.code, moi); p := null;\n  end if;\n  if p.id is not null then delete'),
    ('public.bvb_suivre_classe()', 'if old.statut not in (''finie'', ''salon'') then', 'if old.statut not in (''finie'', ''salon'') and coalesce(old.manche, 1) >= 2 then')   -- contre un bot : la manche 1 ne compte pas
  ) as v(f, a, b) loop
    d := pg_get_functiondef(r.f::regprocedure);
    if (length(d) - length(replace(d, r.a, ''))) / length(r.a) <> 1 then raise exception 'Texte introuvable dans % : %', r.f, r.a; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $maj$;
