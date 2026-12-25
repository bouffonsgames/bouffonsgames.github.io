-- Ball vs Ball : l'hôte autorisé peut imposer la catégorie du tour des pouvoirs (bouton « Pouvoirs Prismatiques »), pour tous les joueurs de la partie.
-- Réservé aux comptes marqués « tirage » dans bvb_acces_maintenance : le serveur vérifie, pas seulement la page. Les passifs restent tirés au hasard.
-- Les parties en cours ne changent pas : rang_force est vide partout.
alter table public.bvb_acces_maintenance add column if not exists tirage boolean not null default false;
update public.bvb_acces_maintenance set tirage = true where joueur = (select id from public.joueurs where pseudo = 'Batzizi');
alter table public.bvb_parties add column if not exists rang_force int check (rang_force between 0 and 2);

create or replace function public.bvb_tirage_permis() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bvb_acces_maintenance where joueur = auth.uid() and tirage)
$$;
revoke all on function public.bvb_tirage_permis() from public, anon;
grant execute on function public.bvb_tirage_permis() to authenticated;

-- ball_vs_ball est retouchée sur place : chaque morceau remplacé doit exister exactement une fois, sinon tout est annulé.
do $m$
declare d text := pg_get_functiondef('public.ball_vs_ball(text,text,jsonb)'::regprocedure); r record;
begin
  if position('rang_force' in d) > 0 then return; end if;
  for r in select * from (values
    -- le réglage, dans le salon ou à la fin d'un combat
    ('  elsif action in (''lancer'', ''rejouer'') then',
     '  elsif action = ''tirage'' then   -- catégorie imposée pour le tour des pouvoirs (compte autorisé seulement)
    if not public.bvb_tirage_permis() then raise exception ''Ce réglage est réservé.'' using errcode = ''42501''; end if;
    if p.hote <> moi or p.statut not in (''salon'', ''finie'') then raise exception ''Seul l''''hôte peut changer ce réglage, avant de lancer.''; end if;
    p.rang_force := case when coalesce(options->>''rang'', '''') ~ ''^[012]$'' then (options->>''rang'')::int end;

  elsif action in (''lancer'', ''rejouer'') then'),
    ('    p.rangs := jsonb_build_array(public.bvb_rang_tour(), public.bvb_rang_tour(), public.bvb_rang_tour());',
     '    p.rangs := jsonb_build_array(coalesce(p.rang_force, public.bvb_rang_tour()), public.bvb_rang_tour(), public.bvb_rang_tour());'),
    -- l'hôte qui avait fait ce réglage s'en va : le tirage redevient normal
    ('    if p.hote = moi then p.hote :=', '    if p.hote = moi then p.rang_force := null; p.hote :='),
    -- reroll du pouvoir : on reste dans la catégorie imposée, sans compléter en Or
    ('coalesce(moi_j->''cartes'', ''[]''::jsonb) || coalesce(moi_j->''offre'', ''[]''::jsonb));
    elsif p.statut = ''choix''',
     'coalesce(moi_j->''cartes'', ''[]''::jsonb) || coalesce(moi_j->''offre'', ''[]''::jsonb));
      if n = 0 and p.rang_force is not null then
        select coalesce(jsonb_agg(c), ''[]''::jsonb) into liste from jsonb_array_elements_text(liste) c where c = any (public.bvb_cartes_rang(0, p.rang_force));
      end if;
    elsif p.statut = ''choix'''),
    ('bonus_vainqueur = p.bonus_vainqueur,', 'bonus_vainqueur = p.bonus_vainqueur, rang_force = p.rang_force,')
  ) as x(avant, apres) loop
    if (length(d) - length(replace(d, r.avant, ''))) / length(r.avant) <> 1 then raise exception 'Morceau introuvable : %', r.avant; end if;
    d := replace(d, r.avant, r.apres);
  end loop;
  execute d;
end $m$;
