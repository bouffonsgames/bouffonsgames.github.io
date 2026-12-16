-- Ball vs Ball : en maintenance, seuls les comptes de bvb_acces_maintenance peuvent y jouer.
-- Ajouter un testeur :  insert into public.bvb_acces_maintenance (joueur) select id from public.joueurs where lower(pseudo) = 'pseudo';
create table if not exists public.bvb_acces_maintenance (
  joueur uuid primary key references public.joueurs(id) on delete cascade
);
alter table public.bvb_acces_maintenance enable row level security;
revoke all on public.bvb_acces_maintenance from public, anon, authenticated;
insert into public.bvb_acces_maintenance (joueur) select id from public.joueurs where lower(pseudo) = 'batzizi' on conflict do nothing;

create or replace function public.bvb_acces() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bvb_acces_maintenance where joueur = auth.uid())
$$;
revoke all on function public.bvb_acces() from public, anon, authenticated;
grant execute on function public.bvb_acces() to authenticated;
