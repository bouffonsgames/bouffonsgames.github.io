-- Ball vs Ball : nouveau pouvoir « Champ de force ».
create or replace function public.bvb_cartes_type(t integer)
 returns text[]
 language sql
 immutable
 set search_path to ''
as $function$
  select case t when 0 then array['pics', 'eclair', 'canon', 'trou_noir', 'champ']
                when 1 then array['epines', 'vampire', 'carapace', 'rage']
                else array['turbo', 'geante', 'rebond', 'mini'] end
$function$;
