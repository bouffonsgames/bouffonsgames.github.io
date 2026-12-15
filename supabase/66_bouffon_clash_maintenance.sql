-- Bouffon Clash en ligne mais « en maintenance » : seuls les comptes de bc_acces_maintenance peuvent jouer.
-- Ajouter un testeur :  insert into public.bc_acces_maintenance (joueur) select id from public.joueurs where lower(pseudo) = 'pseudo';
-- Sortir de maintenance : retirer la ligne « if not public.bc_acces() … » de bouffon_clash() et l'attribut data-maintenance des pages.
create table if not exists public.bc_acces_maintenance (
  joueur uuid primary key references public.joueurs(id) on delete cascade
);
alter table public.bc_acces_maintenance enable row level security;
revoke all on public.bc_acces_maintenance from public, anon, authenticated;

do $$
declare compte uuid;
begin
  select id into strict compte from public.joueurs where lower(pseudo) = 'batzizi';
  insert into public.bc_acces_maintenance (joueur) values (compte) on conflict do nothing;
end $$;

create or replace function public.bc_acces() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bc_acces_maintenance where joueur = auth.uid())
$$;
revoke all on function public.bc_acces() from public, anon, authenticated;
grant execute on function public.bc_acces() to authenticated;

do $$
declare f text; m text;
begin
  f := pg_get_functiondef('public.bouffon_clash(text, text, jsonb)'::regprocedure);
  m := replace(f, $q$  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;$q$,
$q$  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;
  if not public.bc_acces() then raise exception 'Bouffon Clash est en maintenance.' using errcode = '42501'; end if;$q$);
  if m = f then raise exception 'patch maintenance raté'; end if;
  execute m;
end $$;
