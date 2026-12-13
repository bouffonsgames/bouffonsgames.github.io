-- Créer / rejoindre une partie sans passer par les fonctions Edge (qui mettent 1 à 6 s à démarrer quand elles dorment).
-- Jeux concernés : Roland Gamos et Casting (chaine), Undercover, Blind Test, Gribouille, Plus ou moins.
-- Même résultat que les fonctions Edge : { partie, maintenant }.
create or replace function public.partie_rapide(p_jeu text, p_action text, p_code text default null,
  p_mode text default null, p_jeux text[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  moi uuid := auth.uid();
  v_pseudo text;
  t text; t_secrets text; max_j int; joueur jsonb; p jsonb; v_id uuid; essai int; v_code text;
begin
  select pseudo into v_pseudo from joueurs where id = moi;
  if moi is null or v_pseudo is null then return jsonb_build_object('erreur', 'Choisis d''abord un pseudo.'); end if;
  case p_jeu
    when 'chaine' then t := 'rg_parties'; t_secrets := null; max_j := 8;
    when 'undercover' then t := 'uc_parties'; t_secrets := 'uc_secrets'; max_j := 12;
    when 'blind-test' then t := 'bt_parties'; t_secrets := 'bt_secrets'; max_j := 12;
    when 'gribouille' then t := 'gb_parties'; t_secrets := 'gb_secrets'; max_j := 12;
    when 'plus-ou-moins' then t := 'pm_parties'; t_secrets := 'pm_secrets'; max_j := 12;
    else return jsonb_build_object('erreur', 'Jeu inconnu.');
  end case;
  joueur := case when p_jeu in ('chaine', 'undercover') then jsonb_build_object('id', moi, 'pseudo', v_pseudo, 'elimine', false)
                 else jsonb_build_object('id', moi, 'pseudo', v_pseudo, 'score', 0) end;

  if p_action = 'creer' then
    if p_jeu = 'chaine' and coalesce(p_mode, 'rap') not in ('rap', 'cinema', 'films') then return jsonb_build_object('erreur', 'Jeu inconnu.'); end if;
    for essai in 1..6 loop
      v_code := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4));
      begin
        if p_jeu = 'chaine' then
          execute format('insert into %I (jeu, code, hote, joueurs, dernier_evenement) values ($1, $2, $3, $4, $5) returning to_jsonb(%I.*)', t, t)
            into p using coalesce(p_mode, 'rap'), v_code, moi, jsonb_build_array(joueur), v_pseudo || ' a créé la partie.';
        else
          execute format('insert into %I (code, hote, joueurs, dernier_evenement) values ($1, $2, $3, $4) returning to_jsonb(%I.*)', t, t)
            into p using v_code, moi, jsonb_build_array(joueur), v_pseudo || ' a créé la partie.';
          execute format('insert into %I (partie_id) values ($1)', t_secrets) using (p->>'id')::uuid;
        end if;
        return jsonb_build_object('partie', p, 'maintenant', floor(extract(epoch from clock_timestamp()) * 1000));
      exception when unique_violation then null;
      end;
    end loop;
    return jsonb_build_object('erreur', 'Impossible de créer la partie.');

  elsif p_action = 'rejoindre' then
    v_code := upper(btrim(coalesce(p_code, '')));
    execute format('select to_jsonb(x.*) from %I x where code = $1 for update', t) into p using v_code;
    if p is null then return jsonb_build_object('erreur', 'Aucune partie avec ce code.'); end if;
    if p_jeu = 'chaine' and p_jeux is not null and array_length(p_jeux, 1) > 0 and not (p->>'jeu' = any (p_jeux)) then
      return jsonb_build_object('erreur', 'Ce code est celui d''un autre jeu.');
    end if;
    if p->'joueurs' @> jsonb_build_array(jsonb_build_object('id', moi::text)) then
      return jsonb_build_object('partie', p, 'maintenant', floor(extract(epoch from clock_timestamp()) * 1000));
    end if;
    if p_jeu = 'gribouille' then
      if p->>'statut' = 'finie' then return jsonb_build_object('erreur', 'Cette partie est terminée.'); end if;
    elsif p->>'statut' <> 'salon' then return jsonb_build_object('erreur', 'La partie a déjà commencé.');
    end if;
    if jsonb_array_length(p->'joueurs') >= max_j then return jsonb_build_object('erreur', 'La partie est pleine.'); end if;
    v_id := (p->>'id')::uuid;
    execute format('update %I set joueurs = joueurs || $1, version = version + 1, maj_le = now(), dernier_evenement = $2 where id = $3 returning to_jsonb(%I.*)', t, t)
      into p using jsonb_build_array(joueur), v_pseudo || ' a rejoint.', v_id;
    -- Gribouille : on peut arriver en cours de partie, on le dit dans le tchat.
    if p_jeu = 'gribouille' and p->>'statut' <> 'salon' then
      insert into gb_messages (partie_id, tour, joueur, pseudo, texte, genre) values (v_id, (p->>'tour')::int, null, null, v_pseudo || ' a rejoint la partie.', 'systeme');
    end if;
    return jsonb_build_object('partie', p, 'maintenant', floor(extract(epoch from clock_timestamp()) * 1000));
  end if;
  return jsonb_build_object('erreur', 'Action inconnue.');
end $$;
revoke all on function public.partie_rapide(text, text, text, text, text[]) from public, anon;
grant execute on function public.partie_rapide(text, text, text, text, text[]) to authenticated;
