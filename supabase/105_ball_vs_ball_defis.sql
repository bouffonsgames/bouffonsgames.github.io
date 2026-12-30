-- Ball vs Ball, classé : un défi impose l'Elo du prochain bot d'un joueur, pour une seule partie (demandé le 30 décembre).
-- En créer un : insert into public.bvb_defis (joueur, elo) select id, 2000 from public.joueurs where pseudo = 'Untel';
create table if not exists public.bvb_defis (id bigint generated always as identity primary key, joueur uuid not null references public.joueurs(id) on delete cascade, elo int not null, cree_le timestamptz not null default now(), utilise_le timestamptz);
alter table public.bvb_defis enable row level security;
revoke all on public.bvb_defis from anon, authenticated;
create or replace function public.bvb_bot_pour(qui uuid, elo_joueur int) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare d int;
begin
  update public.bvb_defis set utilise_le = now() where id = (select id from public.bvb_defis where joueur = qui and utilise_le is null order by id limit 1) returning elo into d;
  if d is null then return public.bvb_bot_adversaire(elo_joueur); end if;
  return public.bvb_bot_adversaire(d) || jsonb_build_object('elo', greatest(530, least(2000, d)));
end $f$;
revoke all on function public.bvb_bot_pour(uuid, int) from public, anon, authenticated;
do $maj$ declare d text := pg_get_functiondef('public.bvb_classe(text)'::regprocedure); a text := '|| public.bvb_bot_adversaire(e.elo);'; begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'Texte introuvable'; end if;
  execute replace(d, a, '|| public.bvb_bot_pour(moi, e.elo);'); end $maj$;
