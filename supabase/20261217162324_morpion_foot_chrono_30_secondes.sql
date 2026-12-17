-- Morpion Foot. Une échéance commune par tour, contrôlée sous le verrou du match.
set local lock_timeout = '4s';
alter table public.mf_parties add column if not exists fin_phase timestamptz;
update public.mf_parties set fin_phase=clock_timestamp()+interval '30 seconds', version=version+1
where statut='jeu' and fin_phase is null;

CREATE OR REPLACE FUNCTION public.morpion_foot(action text, p_code text DEFAULT NULL::text, options jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  moi uuid := auth.uid();
  pseudo text;
  p public.mf_parties;
  foot public.mf_footballeurs;
  code_vise text := upper(btrim(coalesce(p_code, '')));
  cellule int;
  combinaison int[];
  valeur int;
  valide boolean;
  noms jsonb;
  critere_ligne text;
  essai int;
begin
  select j.pseudo into pseudo from public.joueurs j where j.id = moi;
  if moi is null or pseudo is null then raise exception 'Connecte-toi pour jouer en ligne.'; end if;
  if action = 'creer' then
    for essai in 1..12 loop
      code_vise := '';
      for k in 1..4 loop code_vise := code_vise || substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1); end loop;
      begin
        insert into public.mf_parties (code, hote, joueurs, dernier_evenement)
        values (code_vise, moi, jsonb_build_array(jsonb_build_object('id', moi, 'pseudo', pseudo)), 'En attente du deuxième joueur.')
        returning * into p;
        return to_jsonb(p);
      exception when unique_violation then null;
      end;
    end loop;
    raise exception 'Impossible de créer un salon. Réessaie.';
  end if;

  select * into p from public.mf_parties where code = code_vise for update;
  if not found then raise exception 'Aucun match avec ce code.'; end if;

  if action = 'rejoindre' then
    if p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text)) then
      -- La reconnexion recale l'horloge du client sans repousser la fin du tour.
      return to_jsonb(p) || jsonb_build_object('maj_le', clock_timestamp());
    end if;
    if p.statut <> 'salon' then raise exception 'Le match a déjà commencé.'; end if;
    if jsonb_array_length(p.joueurs) >= 2 then raise exception 'Ce match a déjà ses deux joueurs.'; end if;
    p.joueurs := p.joueurs || jsonb_build_object('id', moi, 'pseudo', pseudo);
    p.dernier_evenement := pseudo || ' a rejoint le match.';
  else
    if not (p.joueurs @> jsonb_build_array(jsonb_build_object('id', moi::text))) then
      raise exception 'Tu ne participes pas à ce match.';
    end if;
    if action = 'etat' then return to_jsonb(p); end if;
    -- Après verrouillage, toute réponse arrivée hors délai vaut un tour passé.
    -- Chaque participant peut signaler la fin. Un deuxième appel lit le tour suivant.
    if action in ('temps', 'jouer', 'passer') and p.statut = 'jeu'
       and p.fin_phase is not null and clock_timestamp() >= p.fin_phase then
      p.coups := p.coups + 1;
      p.passes := p.passes + 1;
      p.historique := jsonb_build_array(jsonb_build_object(
        'type','temps','equipe',p.tour,'valide',false,'tour',p.coups)) || p.historique;
      p.dernier_evenement := 'Temps écoulé pour ' || (p.joueurs->p.tour->>'pseudo') || '.';
      p.tour := 1 - p.tour;
      if p.passes >= 2 then
        p.statut := 'finie';
        p.dernier_evenement := 'Match nul, deux tours passés de suite.';
      end if;
    elsif action = 'temps' then
      return to_jsonb(p) || jsonb_build_object('maj_le', clock_timestamp());
    elsif action = 'quitter' then
      if p.statut = 'jeu' then raise exception 'Termine le match avant de quitter.'; end if;
      select coalesce(jsonb_agg(j order by o), '[]'::jsonb) into noms
      from jsonb_array_elements(p.joueurs) with ordinality t(j,o) where j->>'id' <> moi::text;
      if jsonb_array_length(noms) = 0 then delete from public.mf_parties where id = p.id; return '{}'::jsonb; end if;
      p.joueurs := noms;
      p.hote := (noms->0->>'id')::uuid;
      p.statut := 'salon'; p.scores := '{0,0}'; p.numero := 0;
      p.dernier_evenement := 'En attente du deuxième joueur.';
    elsif action = 'configurer' then
      if moi <> p.hote then raise exception 'Seul l''hôte choisit le mode.'; end if;
      if p.statut <> 'salon' then raise exception 'Le match a déjà commencé.'; end if;
      if coalesce(options->>'variante','') not in ('classique','mix') then raise exception 'Mode inconnu.'; end if;
      p.reglages := jsonb_build_object('variante', options->>'variante', 'unique', true);
      p.dernier_evenement := 'Le mode du match a été mis à jour.';
    elsif action in ('lancer', 'rejouer') then
      if moi <> p.hote then raise exception 'Seul l''hôte lance le match.'; end if;
      if jsonb_array_length(p.joueurs) <> 2 then raise exception 'Il faut exactement deux joueurs.'; end if;
      if (action = 'lancer' and p.statut <> 'salon') or (action = 'rejouer' and p.statut <> 'finie') then
        raise exception 'Un match est déjà en cours.';
      end if;
      select g.id,
        array(select c from unnest(g.clubs) c order by random()),
        array(select n from unnest(g.pays) n order by random() limit 3)
      into p.grille, p.clubs, p.pays
      from public.mf_grilles g where g.id <> coalesce(p.grille, -1)
        and g.mode = coalesce(p.reglages->>'variante','classique') order by random() limit 1;
      if p.grille is null then raise exception 'Aucune grille disponible.'; end if;
      p.statut := 'jeu'; p.cases := '[null,null,null,null,null,null,null,null,null]'::jsonb;
      p.tour := p.numero % 2; p.numero := p.numero + 1;
      p.coups := 0; p.passes := 0; p.gagnant := null; p.ligne := '{}'; p.historique := '[]'::jsonb;
      p.dernier_evenement := 'Le match commence !';
    elsif action in ('jouer', 'passer') then
      if p.statut <> 'jeu' then raise exception 'Le match est terminé.'; end if;
      if (options->>'version')::int is distinct from p.version then return to_jsonb(p) || jsonb_build_object('maj_le', clock_timestamp()); end if;
      if p.joueurs->p.tour->>'id' <> moi::text then raise exception 'Attends ton tour.'; end if;
      p.coups := p.coups + 1;
      if action = 'passer' then
        p.passes := p.passes + 1;
        p.historique := jsonb_build_array(jsonb_build_object('type','passer','equipe',p.tour,'valide',false,'tour',p.coups)) || p.historique;
        p.dernier_evenement := pseudo || ' passe son tour.';
        if p.passes >= 2 then p.statut := 'finie'; p.dernier_evenement := 'Match nul, deux tours passés de suite.'; end if;
      else
        cellule := (options->>'case')::int;
        if cellule is null or cellule not between 0 and 8 then raise exception 'Choisis une case de la grille.'; end if;
        if p.cases->cellule <> 'null'::jsonb then raise exception 'Cette case est déjà prise.'; end if;
        select * into foot from public.mf_footballeurs where id = options->>'joueur';
        if not found then raise exception 'Ce joueur n''est pas encore dans le répertoire. Essaie un autre nom.'; end if;
        if coalesce((p.reglages->>'unique')::boolean,false)
           and exists (select 1 from jsonb_array_elements(p.cases) c where c->>'id'=foot.id) then
          raise exception 'Ce joueur a déjà sa case. Choisis un autre nom.';
        end if;
        critere_ligne := p.pays[1 + cellule / 3];
        valide := p.clubs[1 + cellule % 3] = any(foot.clubs) and (
          foot.pays = critere_ligne or critere_ligne = any(foot.criteres)
          or (critere_ligne like 'club:%' and substring(critere_ligne from 6) = any(foot.clubs)));
        p.historique := jsonb_build_array(jsonb_build_object('type','jouer','equipe',p.tour,
          'joueur',foot.id,'nom',foot.nom,'case',cellule,'valide',valide,'tour',p.coups)) || p.historique;
        p.passes := 0;
        if valide then
          p.cases := jsonb_set(p.cases, array[cellule::text], jsonb_build_object('equipe', p.tour, 'id', foot.id, 'nom', foot.nom));
          p.dernier_evenement := pseudo || ' prend une case avec ' || foot.nom || '.';
          foreach combinaison slice 1 in array array[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]] loop
            if (p.cases->(combinaison[1])->>'equipe')::int = p.tour
               and (p.cases->(combinaison[2])->>'equipe')::int = p.tour
               and (p.cases->(combinaison[3])->>'equipe')::int = p.tour then
              p.statut := 'finie'; p.gagnant := p.tour; p.ligne := combinaison;
              p.scores[p.tour + 1] := p.scores[p.tour + 1] + 1;
              p.dernier_evenement := pseudo || ' aligne trois cases !';
              exit;
            end if;
          end loop;
          if p.statut = 'jeu' and not exists (select 1 from jsonb_array_elements(p.cases) c where c = 'null'::jsonb) then
            p.statut := 'finie'; p.dernier_evenement := 'Match nul, la grille est complète.';
          end if;
        else
          p.dernier_evenement := pseudo || ' propose ' || foot.nom || ' : les deux critères ne sont pas remplis. Tour suivant.';
        end if;
      end if;
      if p.statut = 'jeu' or action = 'passer' then p.tour := 1 - p.tour; end if;
    else
      raise exception 'Action inconnue.';
    end if;
  end if;

  select coalesce(jsonb_agg(e order by n),'[]'::jsonb) into p.historique
  from jsonb_array_elements(p.historique) with ordinality t(e,n) where n <= 20;
  p.maj_le := clock_timestamp();
  update public.mf_parties set
    fin_phase=case when p.statut='jeu' then p.maj_le + interval '30 seconds' end,
    hote=p.hote, statut=p.statut, joueurs=p.joueurs, grille=p.grille, clubs=p.clubs, pays=p.pays,
    cases=p.cases, tour=p.tour, coups=p.coups, passes=p.passes, gagnant=p.gagnant,
    ligne=p.ligne, scores=p.scores, numero=p.numero, dernier_evenement=p.dernier_evenement,
    reglages=p.reglages, historique=p.historique,
    version=p.version+1, maj_le=p.maj_le
  where id=p.id returning * into p;
  return to_jsonb(p);
end $function$;
