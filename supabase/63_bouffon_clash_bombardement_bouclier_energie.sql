-- Bouffon Clash : coups multiples (Bombardement), bouclier qui annule la prochaine attaque, énergie « Bouff'Power » (+10 % de dégâts chacun).
do $$
declare f text; n text; m text;
begin
  f := pg_get_functiondef('public.bouffon_clash(text, text, jsonb)'::regprocedure); n := f;
  m := replace(n, $q$('soin', 'bouclier', 'renfort')$q$, $q$('soin', 'bouclier', 'renfort', 'energie')$q$); if m = n then raise exception 'remplacement 0 introuvable'; end if; n := m;
  m := replace(n, $q$        select array_agg(o - 1) into cibles from (select o from jsonb_array_elements(p.plateau->cote_cible) with ordinality t(x, o)
          where (x->>'pv')::int > 0 order by random() limit 1) z;$q$, $q$        cibles := array_fill(-1, array[greatest(1, coalesce((e->>'coups')::int, 1))]);   -- chaque coup tire sa cible$q$); if m = n then raise exception 'remplacement 1 introuvable'; end if; n := m;
  m := replace(n, $q$        raise exception 'Cible inconnue : %', cib;
      end if;$q$, $q$        raise exception 'Cible inconnue : %', cib;
      end if;
      if coalesce((e->>'coups')::int, 1) > 1 and cib <> 'aleatoire' then
        cibles := (select array_agg(x) from generate_series(1, (e->>'coups')::int) g, unnest(cibles) x);
      end if;$q$); if m = n then raise exception 'remplacement 2 introuvable'; end if; n := m;
  m := replace(n, $q$        d := p.plateau->cote_cible->t;
        continue when (d->>'pv')::int <= 0;$q$, $q$        if cib = 'aleatoire' then
          t := (select o - 1 from jsonb_array_elements(p.plateau->cote_cible) with ordinality z(x, o) where (x->>'pv')::int > 0 order by random() limit 1);
          continue when t is null;
        end if;
        d := p.plateau->cote_cible->t;
        continue when (d->>'pv')::int <= 0;$q$); if m = n then raise exception 'remplacement 3 introuvable'; end if; n := m;
  m := replace(n, $q$montant := round(public.bc_val(e->'valeur', atk) * (100 + bonus) / 100.0)::int;$q$, $q$montant := round(public.bc_val(e->'valeur', atk) * (100 + bonus) / 100.0 * (1 + 0.1 * coalesce((select (j->>'energie')::int from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = ma_place), 0)))::int;$q$); if m = n then raise exception 'remplacement 4 introuvable'; end if; n := m;
  m := replace(n, $q$bloque := least(coalesce((d->>'bouclier')::int, 0), montant);$q$, $q$bloque := case when coalesce((d->>'bouclier')::int, 0) > 0 then montant else 0 end;   -- le bouclier annule toute l'attaque$q$); if m = n then raise exception 'remplacement 5 introuvable'; end if; n := m;
  m := replace(n, $q$'bouclier', coalesce((d->>'bouclier')::int, 0) - bloque);$q$, $q$'bouclier', case when bloque > 0 then 0 else coalesce((d->>'bouclier')::int, 0) end);$q$); if m = n then raise exception 'remplacement 6 introuvable'; end if; n := m;
  m := replace(n, $q$        elsif typ = 'bouclier' then
          v := public.bc_val(e->'valeur', atk);
          d := d || jsonb_build_object('bouclier', coalesce((d->>'bouclier')::int, 0) + v);
          p := public.bc_log(p, jsonb_build_object('type', 'bouclier', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t), 'montant', v));$q$, $q$        elsif typ = 'bouclier' then
          d := d || jsonb_build_object('bouclier', 1);
          p := public.bc_log(p, jsonb_build_object('type', 'bouclier', 'src', jsonb_build_array(ma_place, k), 'cible', jsonb_build_array(cote_cible, t), 'montant', 1));
        elsif typ = 'energie' then
          v := public.bc_val(e->'valeur', atk);
          select jsonb_agg(case when (j->>'place')::int = ma_place then j || jsonb_build_object('energie', coalesce((j->>'energie')::int, 0) + v) else j end order by o)
            into p.joueurs from jsonb_array_elements(p.joueurs) with ordinality as x(j, o);
          p := public.bc_log(p, jsonb_build_object('type', 'energie', 'src', jsonb_build_array(ma_place, k), 'cote', ma_place, 'montant', v, 'total', coalesce((select (j->>'energie')::int from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = ma_place), 0)));$q$); if m = n then raise exception 'remplacement 7 introuvable'; end if; n := m;
  m := replace(n, $q$        elsif typ = 'poison' then
          v := public.bc_val(e->'valeur', atk);$q$, $q$        elsif typ = 'poison' then
          v := round(public.bc_val(e->'valeur', atk) * (1 + 0.1 * coalesce((select (j->>'energie')::int from jsonb_array_elements(p.joueurs) j where (j->>'place')::int = ma_place), 0)))::int;$q$); if m = n then raise exception 'remplacement 8 introuvable'; end if; n := m;
  m := replace(n, $q$j - 'place' - 'deck' - 'offre' - 'pret' - 'rates' - 'gagne' order by o$q$, $q$j - 'place' - 'deck' - 'offre' - 'pret' - 'rates' - 'gagne' - 'energie' order by o$q$); if m = n then raise exception 'remplacement 9 introuvable'; end if; n := m;
  m := replace(n, $q$(j - 'gagne' - 'rates') || case when o <= 2$q$, $q$(j - 'gagne' - 'rates' - 'energie') || case when o <= 2$q$); if m = n then raise exception 'remplacement 10 introuvable'; end if; n := m;
  execute n;
end $$;
