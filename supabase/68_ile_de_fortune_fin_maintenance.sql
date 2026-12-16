-- Réouverture aux comptes connectés, joueurs test inclus.
-- fortune_partie vérifie toujours le profil et les droits sur le salon.
begin;
create or replace function public.fortune_acces() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
$$;
revoke all on function public.fortune_acces() from public, anon;
grant execute on function public.fortune_acces() to authenticated;
commit;
