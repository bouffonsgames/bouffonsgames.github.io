begin;

create table if not exists ile_fortune.acces_maintenance (
  joueur uuid primary key references public.joueurs(id) on delete cascade
);
alter table ile_fortune.acces_maintenance enable row level security;
revoke all on ile_fortune.acces_maintenance from public, anon, authenticated;

do $$
declare
  pseudo_attendu text;
  compte uuid;
begin
  foreach pseudo_attendu in array array['batzizi','frosty','broskiiii'] loop
    select id into strict compte from public.joueurs where lower(pseudo) = pseudo_attendu;
    insert into ile_fortune.acces_maintenance (joueur) values (compte) on conflict do nothing;
  end loop;
exception
  when no_data_found then raise exception 'Compte introuvable pour la maintenance Monopoly : %', pseudo_attendu;
  when too_many_rows then raise exception 'Plusieurs comptes correspondent à %', pseudo_attendu;
end
$$;

create or replace function public.fortune_acces() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ile_fortune.acces_maintenance where joueur = auth.uid())
$$;
revoke all on function public.fortune_acces() from public, anon, authenticated;
grant execute on function public.fortune_acces() to authenticated;

-- Ajoute le contrôle à la fonction installée en conservant ses règles et ses droits.
do $$
declare
  definition text := pg_get_functiondef('public.fortune_partie(text,text,jsonb,bigint)'::regprocedure);
  controle text := $controle$
  if not public.fortune_acces() then
    raise exception 'Désolé, le Monopoly est en maintenance.' using errcode = '42501';
  end if;
$controle$;
  modifiee text;
begin
  if strpos(definition, controle) > 0 then return; end if;
  modifiee := regexp_replace(definition, E'\\n[ \\t]*begin[ \\t]*\\r?\\n', E'\nbegin\n' || controle, 'i');
  if modifiee = definition then raise exception 'Corps de fortune_partie introuvable.'; end if;
  execute modifiee;
end
$$;

commit;
