-- Qui est le plus ? (point-barre) : affirmations écrites + IA de l'arbitre.
-- * Le joueur qui a la parole écrit son affirmation : elle part dans le fil de la manche (visible par toute la partie)
--   et s'affiche en grand dans le bandeau (colonne « affirmation » de la partie, vidée au tour suivant).
-- * L'arbitre peut poser des questions à l'IA (fonction qui-est-le-plus-ia) : questions et réponses
--   ne sont visibles QUE par l'arbitre (elles peuvent citer les persos secrets).

create table if not exists public.ptb_chat (
  id bigint generated always as identity primary key,
  partie_id uuid not null references public.ptb_parties(id) on delete cascade,
  numero int not null,
  manche int not null,
  joueur uuid,
  pseudo text not null default '',
  genre text not null check (genre in ('affirmation', 'question', 'ia')),
  texte text not null check (char_length(texte) between 1 and 600),
  cree_le timestamptz not null default now()
);
create index if not exists ptb_chat_partie on public.ptb_chat (partie_id, numero, manche, id);
alter table public.ptb_chat enable row level security;
alter table public.ptb_chat replica identity full;
alter publication supabase_realtime add table public.ptb_chat;
revoke insert, update, delete on public.ptb_chat from anon, authenticated;

create policy "Fil de ma partie" on public.ptb_chat for select to authenticated using (
  exists (select 1 from public.ptb_parties p where p.id = ptb_chat.partie_id and (
    (ptb_chat.genre = 'affirmation' and (p.arbitre = auth.uid() or exists (select 1 from jsonb_array_elements(p.joueurs) j where j->>'id' = auth.uid()::text)))
    or (ptb_chat.genre <> 'affirmation' and p.arbitre = auth.uid()))));

create or replace function public.point_barre_ecrire(p_code text, p_texte text)
returns void language plpgsql security definer set search_path = '' as $$
declare moi uuid := auth.uid(); p public.ptb_parties; t text;
begin
  select * into p from public.ptb_parties where code = upper(btrim(coalesce(p_code, ''))) and statut = 'jeu' order by maj_le desc limit 1 for update;
  if not found then raise exception 'Partie introuvable.'; end if;
  if p.phase <> 'manche' then raise exception 'La manche est terminée.'; end if;
  if p.courant is distinct from moi then raise exception 'Ce n''est pas ton tour.'; end if;
  t := left(btrim(regexp_replace(coalesce(p_texte, ''), '\s+', ' ', 'g')), 200);
  if t = '' then return; end if;
  if (select count(*) from public.ptb_chat where partie_id = p.id and joueur = moi and cree_le > now() - interval '5 seconds') >= 4 then
    raise exception 'Doucement !';
  end if;
  insert into public.ptb_chat (partie_id, numero, manche, joueur, pseudo, genre, texte)
    values (p.id, p.numero, p.manche, moi, coalesce(ptb_prive.pseudo(p, moi), ''), 'affirmation', t);
  update public.ptb_parties set affirmation = t, version = version + 1, maj_le = now() where id = p.id;
end $$;
revoke execute on function public.point_barre_ecrire(text, text) from public, anon;
grant execute on function public.point_barre_ecrire(text, text) to authenticated;

-- L'affirmation affichée en grand est vidée au tour suivant et à chaque nouvelle manche
do $$
declare d text;
begin
  d := pg_get_functiondef('ptb_prive.tour_suivant(public.ptb_parties)'::regprocedure);
  if position('p.tour := p.tour + 1;' in d) = 0 then raise exception 'tour_suivant : motif introuvable'; end if;
  if position('p.affirmation := null;' in d) = 0 then
    execute replace(d, 'p.tour := p.tour + 1;', 'p.tour := p.tour + 1; p.affirmation := null;');
  end if;
  d := pg_get_functiondef('ptb_prive.nouvelle_manche(public.ptb_parties)'::regprocedure);
  if position('p.tour := 0;' in d) = 0 then raise exception 'nouvelle_manche : motif introuvable'; end if;
  if position('p.affirmation := null;' in d) = 0 then
    execute replace(d, 'p.tour := 0;', 'p.tour := 0; p.affirmation := null;');
  end if;
end $$;

-- Contexte envoyé à l'IA (réservé à la fonction serveur) : persos de la manche, affirmations, dernières questions.
create or replace function public.ptb_ia_contexte(p_code text, p_arbitre uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.ptb_parties; s ptb_prive.secrets; n_recent int; n_total int;
begin
  select * into p from public.ptb_parties where code = upper(btrim(coalesce(p_code, ''))) and statut = 'jeu' order by maj_le desc limit 1;
  if not found then return jsonb_build_object('erreur', 'Partie introuvable.'); end if;
  if p.arbitre is distinct from p_arbitre then return jsonb_build_object('erreur', 'Seul l''arbitre peut demander à l''IA.'); end if;
  select count(*) filter (where cree_le > now() - interval '4 seconds'), count(*) into n_recent, n_total
    from public.ptb_chat where partie_id = p.id and genre = 'question';
  if n_recent > 0 then return jsonb_build_object('erreur', 'Une question à la fois !'); end if;
  if n_total >= 60 then return jsonb_build_object('erreur', 'Plus de questions pour cette partie.'); end if;
  select * into s from ptb_prive.secrets where partie_id = p.id;
  return jsonb_build_object(
    'partie_id', p.id, 'numero', p.numero, 'manche', p.manche, 'theme', p.reglages->>'theme',
    'arbitre', ptb_prive.pseudo(p, p.arbitre),
    'courant', ptb_prive.pseudo(p, p.courant),
    'persos', coalesce((select jsonb_agg(jsonb_build_object('joueur', ptb_prive.pseudo(p, (x #>> '{}')::uuid),
        'perso', s.attribution->(x #>> '{}')->>'nom', 'univers', s.attribution->(x #>> '{}')->>'univers') order by o)
      from jsonb_array_elements(p.ordre) with ordinality t(x, o)), '[]'::jsonb),
    'fil', coalesce((select jsonb_agg(jsonb_build_object('genre', c.genre, 'pseudo', c.pseudo, 'texte', c.texte) order by c.id)
      from (select * from public.ptb_chat where partie_id = p.id and numero = p.numero and manche = p.manche order by id desc limit 16) c), '[]'::jsonb));
end $$;
revoke execute on function public.ptb_ia_contexte(text, uuid) from public, anon, authenticated;
grant execute on function public.ptb_ia_contexte(text, uuid) to service_role;
