-- Gribouille : un message du tchat (ou une mauvaise réponse) ne verrouille plus la partie.
-- Avant, chaque message faisait « select … for update » sur gb_parties : à 6-7 joueurs qui tapent
-- en même temps, tout le monde attendait son tour (jusqu'à plusieurs secondes, puis délai dépassé).
-- Maintenant on lit sans verrou ; seul un mot trouvé prend le verrou, et on revérifie tout après.
create or replace function public.gb_deviner(p_partie uuid, p_texte text)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  moi uuid := auth.uid();
  v_pseudo text;
  texte text := left(btrim(regexp_replace(coalesce(p_texte, ''), '\s+', ' ', 'g')), 100);
  x public.gb_parties;
  mot text; p text; m text; resultat text; contient bool; tolere int;
  solo bool; deja bool; points int; v_trouves jsonb; nb_devineurs int; tous bool;
  gains jsonb; total int; pour_dessinateur int; nb int; evenement text;
begin
  if moi is null then raise exception 'Connecte-toi d''abord.'; end if;
  if texte = '' then return jsonb_build_object('ok', true); end if;
  select j.pseudo into v_pseudo from public.joueurs j where j.id = moi;
  select * into x from public.gb_parties where id = p_partie;   -- sans verrou
  if not found then raise exception 'Partie introuvable.'; end if;
  if not exists (select 1 from jsonb_array_elements(x.joueurs) e where (e->>'id')::uuid = moi) then
    raise exception 'Tu ne joues pas dans cette partie.';
  end if;
  if not (x.statut = 'dessin' and now() <= x.fin_phase + interval '800 milliseconds') then
    insert into public.gb_messages (partie_id, tour, joueur, pseudo, texte, genre) values (x.id, x.tour, moi, v_pseudo, texte, 'message');
    return jsonb_build_object('ok', true);
  end if;
  select s.mot into mot from public.gb_secrets s where s.partie_id = x.id;
  p := public.gb_simple(texte); m := public.gb_simple(mot);
  tolere := case when length(m) >= 9 then 2 when length(m) >= 4 then 1 else 0 end;
  resultat := case when p = '' or m = '' then 'non' when p = m then 'bon'
                   when tolere > 0 and public.gb_distance(p, m) <= tolere then 'presque' else 'non' end;
  contient := length(m) >= 4 and position(m in p) > 0;
  solo := jsonb_array_length(x.joueurs) = 1;
  deja := exists (select 1 from jsonb_array_elements(x.trouves) t where (t->>'id')::uuid = moi);
  if (x.dessinateur = moi and not solo) or deja then
    if resultat <> 'non' or contient then raise exception 'Chut, pas de réponse dans le tchat !'; end if;
    insert into public.gb_messages (partie_id, tour, joueur, pseudo, texte, genre) values (x.id, x.tour, moi, v_pseudo, texte, 'equipe');
    return jsonb_build_object('ok', true);
  end if;
  if resultat = 'presque' then
    insert into public.gb_messages (partie_id, tour, joueur, pseudo, texte, genre) values (x.id, x.tour, moi, v_pseudo, texte, 'message');
    return jsonb_build_object('ok', true, 'presque', true);
  end if;
  if resultat = 'non' then
    if contient then raise exception 'Écris juste le mot, sans rien autour.'; end if;
    insert into public.gb_messages (partie_id, tour, joueur, pseudo, texte, genre) values (x.id, x.tour, moi, v_pseudo, texte, 'message');
    return jsonb_build_object('ok', true);
  end if;

  -- Bonne réponse : maintenant seulement on verrouille, et on revérifie sur la ligne à jour.
  select * into x from public.gb_parties where id = p_partie for update;
  if not (x.statut = 'dessin' and now() <= x.fin_phase + interval '800 milliseconds')
     or exists (select 1 from jsonb_array_elements(x.trouves) t where (t->>'id')::uuid = moi) then
    return jsonb_build_object('ok', true);
  end if;
  select s.mot into mot from public.gb_secrets s where s.partie_id = x.id;
  if public.gb_simple(mot) <> p then   -- le dessin a changé entre-temps
    insert into public.gb_messages (partie_id, tour, joueur, pseudo, texte, genre) values (x.id, x.tour, moi, v_pseudo, texte, 'message');
    return jsonb_build_object('ok', true);
  end if;
  solo := jsonb_array_length(x.joueurs) = 1;
  points := round(50 + 250 * greatest(0, least(1,
              extract(epoch from (x.fin_phase - now())) / nullif(extract(epoch from (x.fin_phase - x.debut)), 0))))::int
            + case jsonb_array_length(x.trouves) when 0 then 50 when 1 then 25 else 0 end;
  v_trouves := x.trouves || jsonb_build_array(jsonb_build_object('id', moi, 'points', points));
  nb_devineurs := case when solo then 1 else (select count(*) from jsonb_array_elements(x.joueurs) e where (e->>'id')::uuid is distinct from x.dessinateur) end;
  tous := (select count(*) from jsonb_array_elements(x.joueurs) e
           where (solo or (e->>'id')::uuid is distinct from x.dessinateur)
             and not exists (select 1 from jsonb_array_elements(v_trouves) t where t->>'id' = e->>'id')) = 0;
  if not tous then
    update public.gb_parties set trouves = v_trouves, dernier_evenement = v_pseudo || ' a trouvé !',
      version = version + 1, maj_le = now() where id = x.id returning * into x;
  else
    select coalesce(jsonb_object_agg(t->>'id', (t->>'points')::int), '{}'::jsonb), coalesce(sum((t->>'points')::int), 0), count(*)
      into gains, total, nb from jsonb_array_elements(v_trouves) t;
    pour_dessinateur := case when nb_devineurs > 0 then round(total::numeric / nb_devineurs)::int else 0 end;
    if not solo and pour_dessinateur > 0 and x.dessinateur is not null then
      gains := gains || jsonb_build_object(x.dessinateur::text, pour_dessinateur);
    end if;
    evenement := case when solo then 'Trouvé : « ' || mot || ' » !' else 'Tout le monde a trouvé « ' || mot || ' » !' end;
    update public.gb_parties set
      trouves = v_trouves,
      joueurs = (select jsonb_agg(e || jsonb_build_object('score', (e->>'score')::int + coalesce((gains->>(e->>'id'))::int, 0)) order by o)
                 from jsonb_array_elements(x.joueurs) with ordinality a(e, o)),
      statut = 'revelation', indice = mot, prochain_indice = null, fin_phase = now() + interval '6 seconds',
      revelation = jsonb_build_object('mot', mot, 'gains', gains, 'raison', null, 'dessinateur', x.dessinateur),
      dernier_evenement = evenement, version = version + 1, maj_le = now()
    where id = x.id returning * into x;
  end if;
  insert into public.gb_messages (partie_id, tour, joueur, pseudo, texte, genre)
    values (x.id, x.tour, moi, v_pseudo, v_pseudo || ' a trouvé le mot ! (+' || points || ')', 'trouve');
  if tous then
    insert into public.gb_messages (partie_id, tour, joueur, pseudo, texte, genre)
      values (x.id, x.tour, null, null, 'Le mot était « ' || mot || ' ».', 'systeme');
  end if;
  return jsonb_build_object('ok', true, 'trouve', true, 'mot', mot, 'points', points, 'partie', to_jsonb(x));
end $function$;
