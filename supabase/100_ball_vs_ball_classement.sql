-- Ball vs Ball : le classement du mode classé (50 meilleurs, et ma ligne si je suis plus bas). Seulement les joueurs qui ont fini au moins une partie classée ; les bots n'y sont pas.
-- Les rangs (Bronze, Argent, Or, Diamant, Maître) se lisent dans l'Elo, côté page : RANGS_ELO dans ball-vs-ball.js.
create or replace function public.bvb_classement() returns jsonb language plpgsql stable security definer set search_path to '' as $f$
begin
  if auth.uid() is null or not public.bvb_acces() then raise exception 'Ball vs Ball est en maintenance.' using errcode = '42501'; end if;
  return (with c as (select e.joueur, e.elo, e.parties, e.victoires, j.pseudo, j.avatar, rank() over (order by e.elo desc) as place from public.bvb_elo e join public.joueurs j on j.id = e.joueur where e.parties > 0),
      l as (select *, row_number() over (order by place, parties desc, pseudo) as n from c)
    select jsonb_build_object('total', (select count(*) from c), 'joueurs', coalesce(jsonb_agg(jsonb_build_object('place', place, 'pseudo', pseudo, 'avatar', avatar, 'elo', elo, 'parties', parties, 'victoires', victoires, 'moi', joueur = auth.uid()) order by n), '[]'::jsonb)) from l where n <= 50 or joueur = auth.uid());
end $f$;
revoke all on function public.bvb_classement() from public, anon, authenticated;
grant execute on function public.bvb_classement() to authenticated;
