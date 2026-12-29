-- Ball vs Ball : mode classé (1 contre 1 contre un bot, en Classique BO5). Un Elo par joueur, sans rang pour l'instant.
-- N'ajoute que des colonnes avec une valeur par défaut et des fonctions neuves : les parties en cours et la fonction ball_vs_ball ne changent pas.
create table if not exists public.bvb_elo (
  joueur uuid primary key references public.joueurs(id) on delete cascade,
  elo integer not null default 1000 check (elo >= 100),
  parties integer not null default 0,
  victoires integer not null default 0,
  maj_le timestamptz not null default now()
);
alter table public.bvb_elo enable row level security;   -- aucune règle : on ne la lit et on ne l'écrit que par les fonctions
revoke all on public.bvb_elo from anon, authenticated;

alter table public.bvb_parties add column if not exists classee boolean not null default false;
alter table public.bvb_parties add column if not exists elo jsonb;   -- fin d'une partie classée : { avant, apres, gain, bot }

-- Note une partie classée : 32 points en jeu, selon l'écart avec le bot. Jamais sous 100.
create or replace function public.bvb_noter_elo(p public.bvb_parties, gagne boolean) returns jsonb
  language plpgsql security definer set search_path to '' as $function$
declare avant int; apres int; bot int;
begin
  select elo into avant from public.bvb_elo where joueur = p.hote for update;
  if avant is null then return null; end if;
  select coalesce((j->>'elo')::int, 1000) into bot from jsonb_array_elements(p.joueurs) j where coalesce((j->>'test')::boolean, false) limit 1;
  bot := coalesce(bot, 1000);
  apres := greatest(100, avant + round(32 * ((case when gagne then 1 else 0 end) - 1 / (1 + power(10::numeric, (bot - avant) / 400.0))))::int);
  update public.bvb_elo set elo = apres, parties = parties + 1, victoires = victoires + case when gagne then 1 else 0 end, maj_le = now() where joueur = p.hote;
  return jsonb_build_object('avant', avant, 'apres', apres, 'gain', apres - avant, 'bot', bot);
end $function$;

-- Partie finie, quittée ou abandonnée : l'Elo est compté une seule fois. Une partie classée quittée est perdue.
create or replace function public.bvb_suivre_classe() returns trigger
  language plpgsql security definer set search_path to '' as $function$
begin
  if tg_op = 'DELETE' then
    if old.statut not in ('finie', 'salon') then perform public.bvb_noter_elo(old, false); end if;
    return old;
  end if;
  new.rang_force := null; new.mode_test := false;
  if new.statut = 'finie' and old.statut <> 'finie' then
    new.elo := public.bvb_noter_elo(new, coalesce(new.gagnant = new.hote, false));
  elsif old.statut = 'finie' and new.statut <> 'finie' then
    new.elo := null;   -- nouvelle partie dans le même salon
  end if;
  return new;
end $function$;
drop trigger if exists bvb_classe_fin on public.bvb_parties;
create trigger bvb_classe_fin before update on public.bvb_parties for each row when (new.classee) execute function public.bvb_suivre_classe();
drop trigger if exists bvb_classe_quitte on public.bvb_parties;
create trigger bvb_classe_quitte before delete on public.bvb_parties for each row when (old.classee) execute function public.bvb_suivre_classe();

-- Appelée par la page. « etat » : mon Elo, et le code de ma partie classée en cours. « lancer » : crée la partie contre le bot, ou rend celle en cours.
create or replace function public.bvb_classe(action text default 'etat') returns jsonb
  language plpgsql security definer set search_path to '' as $function$
declare moi uuid := auth.uid(); mon_pseudo text; mon_avatar text; e public.bvb_elo; p public.bvb_parties; essai text;
begin
  select pseudo, avatar into mon_pseudo, mon_avatar from public.joueurs where id = moi;
  if moi is null or mon_pseudo is null then raise exception 'Choisis d''abord ton pseudo.'; end if;
  if not public.bvb_acces() then raise exception 'Ball vs Ball est en maintenance.' using errcode = '42501'; end if;
  if action not in ('etat', 'lancer') then raise exception 'Action inconnue.'; end if;
  if action = 'lancer' then perform pg_advisory_xact_lock(hashtextextended('bvb_classe:' || moi, 0)); end if;   -- double clic : une seule partie
  select * into p from public.bvb_parties where classee and hote = moi and statut not in ('finie', 'salon') order by maj_le desc limit 1;
  if action = 'etat' then
    select * into e from public.bvb_elo where joueur = moi;
    return jsonb_build_object('elo', coalesce(e.elo, 1000), 'parties', coalesce(e.parties, 0), 'victoires', coalesce(e.victoires, 0), 'en_cours', p.code);
  end if;
  if p.id is not null then return to_jsonb(p); end if;
  insert into public.bvb_elo (joueur) values (moi) on conflict do nothing;
  select * into e from public.bvb_elo where joueur = moi;
  loop
    essai := '';
    for i in 1..4 loop essai := essai || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
    begin
      insert into public.bvb_parties (code, hote, joueurs, mode, classee, dernier_evenement) values (essai, moi, jsonb_build_array(
          jsonb_build_object('id', moi, 'pseudo', mon_pseudo, 'avatar', mon_avatar),
          jsonb_build_object('id', '00000000-0000-4000-8000-0000000000b1', 'pseudo', 'Bot', 'test', true, 'bot', true, 'elo', 1000)), 'classique', true, 'Partie classée.');
      exit;
    exception when unique_violation then null;
    end;
  end loop;
  return public.ball_vs_ball('lancer', essai, '{"bonus": true}'::jsonb);
end $function$;
revoke all on function public.bvb_noter_elo(public.bvb_parties, boolean), public.bvb_suivre_classe(), public.bvb_classe(text) from public, anon, authenticated;
grant execute on function public.bvb_classe(text) to authenticated;
