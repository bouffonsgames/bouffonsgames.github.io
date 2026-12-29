-- Ball vs Ball : de vrais bots pour le mode classé. Un seul cerveau, réglé par l'Elo : il note chaque carte proposée et se trompe d'autant plus que son Elo est bas.
-- Honnête : mêmes offres, mêmes rerolls, mêmes PV qu'un joueur ; il ne connaît que ce qui est public (le pouvoir adverse, à partir de la manche 2).
-- Les notes viennent de 158 000 combats simulés (voir SUIVI.md). Après un gros rééquilibrage, il faut les refaire.
create table if not exists public.bvb_bot_notes (cle text primary key, v real not null);
alter table public.bvb_bot_notes enable row level security;
revoke all on public.bvb_bot_notes from anon, authenticated;
do $notes$   -- une lettre par note, par pas de 0,07 ; b : la carte seule (et ses niveaux 2 et 3), s : passif avec un pouvoir, c : passif contre un pouvoir, p : deux passifs ensemble
declare al text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  pv text[] := array['bombe', 'ballon', 'canon', 'epee', 'tourelle', 'oeil', 'puante', 'parasite', 'miroir', 'pics', 'batte', 'feu', 'glace', 'blast', 'champ', 'trou_noir', 'chaos', 'eclair', 'toile', 'missile', 'ange', 'chrono', 'roi', 'samourai', 'prisonnier'];
  pa text[] := array['epines', 'turbo', 'mini', 'gros_coeur', 'regen', 'lourde', 'stabilisateur', 'sang_froid', 'glu', 'premier_sang', 'depart_canon', 'reveil', 'achevement', 'tueur_geants', 'opportuniste', 'sursaut', 'evasion', 'repousseur', 'mur_douillet', 'deja_pret', 'entrainement', 'acier', 'rancune', 'collection', 'transmutation', 'vampire', 'carapace', 'rage', 'geante', 'rebond', 'riposte', 'critique', 'recharge', 'insaisissable', 'bulle', 'puissance', 'trois_chocs', 'coup_de_jus', 'brise_armure', 'retrecisseur', 'neige', 'elan', 'pacte', 'douleur', 'croissance', 'moisson', 'quete', 'aimant', 'echo', 'dernier_souffle', 'demesure', 'crescendo', 'prolonge', 'forme_finale', 'poupee', 'intouchable', 'copieur', 'evolution', 'metamorphose', 'pandore'];
  t text[] := pv || pa; np int := cardinality(pv);
begin
  delete from public.bvb_bot_notes;
  insert into public.bvb_bot_notes select k, (strpos(al, l) - 33) * 0.07 from (
    select 'b:' || t[i] || n.s as k, substr(n.x, i, 1) as l from generate_series(1, cardinality(t)) i, (values
      ('', 'edeejgiifjcheiaadhdcmjklmhfaghZbbZfeehgdgdZgceecfgjjmhhilgjmhkglknnjifieXeigjeikkgZhg'),
      ('+2', 'suyztxsyxwyz232z210240726jiijhfgjjjghikfkihjhllkjgjljijjjjlgkjgiihjnkpmuhojkjiqjjkhkg'),
      ('+3', 'olpvwuttrusxtx0oqtyrnouqwiidjdrkigilkiijihhhhpkmlgijmjimikjgnkhjjfhkhoruhqliglhiijhlg')) n(s, x)
    union all select n.s || ':' || pa[a] || '|' || pv[b], substr(n.x, (a - 1) * np + b, 1) from generate_series(1, cardinality(pa)) a, generate_series(1, np) b, (values
      ('s', 'jjhhgeeggeghgfghgghgeggffXmggdfkljfhddhikibgfcgfkgblfjdWoinkkcZjRdododajejighgiggehifeehfjeghghgfdjgjiejfffgghffhfggghigfgegghigeicgjigfgeehgdghghegeigiegfeggheiehfhcgehefikgghghjgggjihgfehgdieefdghefZhfojoiddZsffcjegbbdgdhgjfgfggieeegjgffjfgfggifghhekceefjjiifeZekllgidefclgghhfggffdgighgeghfhghhghhhhfifheheffiffjfhifghdeifffeghhehehffegfifihhiifhgdhdddcetfkflhdfdgcfecpfsbfihiggfgfffgefgghehiggfkgbkfgefghmfjedfhjifgcegcjhfijeogdfhdhgffgfgedgjhgcfghegfgghigiegfedieihcghhhhqfehehcfffjfhdgdgfglifedfhhhghhegfheffhgifgggghehgjhhghfeghcgfeklffhgegfhfiihhfhfgdfgghfgfhffhhcghhhhhgggfffeidgekgfghfhghhggggggggggggggggggggggggggcjgijehhgfhffghgggihgfeggfefghgigfgghfhhghhieigfhggiegifgiffgghfgehikfggehhcfdhfpbjjfgiidnlbdcdhghjeVvejddjlmiiacffmmchbafbkhghgffghggfifggiifgfgigfehhjihhgbchdhcfiihgijhhfgfiqkmaXZjZcdalsjXfboansmgbaggfeigfgffhidhhehhhgihffifcegeihhkhiiiegfgigeidhggfeehhiihbdfghgjakiffifjekcteheeegmhgfdfcvdfhecgckcogrbZYicccblniYpZoWmkmcgdgfigjhfegegeehihfgkgffgihffgghgghihegegghhhjhdhdifchfhfkcijhhghfkidffggggggieehhgfhghffhghghifhhgehgheijfgehfchfffiehiighdiigefgefhhiiighdggehhjcjigfgfjfifjfefeggggihhgffigffhfXffiljiYdekfenUferhfYqnkdrggehgdpgffcfdugfiichaddOxYmWjbuwdpabXtmkWYTeeVnpolnbXbbzcabSreanbuathndZbfdfghhfhifhgffhgghiigfehjjaZgcvgZidilpZvdfZbXYxidhtetZXXeYeaYlyfWeZsYtqlkbYdpadbbhofian2ncnbbcXhhfaeZmdgeidhighgdfmkhhheefcjighgigfjkghghdehggfggfdgjfkbnXmViejoZlenXoXiYmohikYgihfffeghfgfjhfhehghhgghfdffggfefigfhefjgigggifegihhheeghggdfilechfjckhiiefggggggggggggggggggggggggg'),
      ('c', 'degifhfjgihhhggfgheheeeihnZkgnkgedbihfgfcdiclhhjedhglevgieeYkiceXhicTpfercdgihggefiggfghgfhhggghehgfhehighfggihhhghefhighgeZghdghenkefgkghffefbicffiehfieifghgcgfgidhkgcdfdwfcegeeebeovckfohfgdgbebfiedghqeZhadhjkbffifchgjjdimececfghhgfehheigffihhhhgghgmahgjjidbhdhfiehfgeohigdcehfgehffgghgffgggigfggihhfffgehfififhhfhgfhjfhegggebgigieigfffghifgjhghehigebgeghfkhhggeffhhffcgijihfgggghghggfgffgfihhghggfhiehekkffeefjghfhfhakgfifdhmfefhhehfkegffciegeggffigehihhgggggiffhfffgheelbhjeefghhhghiggggdifgefefgiehehggififfggggiigghghfeghihggggfggggegikgghfefeegggghhfhfghhhheggfgggfgffhgcggghhfhggfehjfhifghgfhggggggggggggggggggggggggggfggieighggghhjhdhihfgihZhgghhfgfgggigehgeigggghggggdhhhegifhjfeiggekjfidegjhgehchgghidfhihdhhifgghig3aicnlgcdbhhdhcgcicnfdnZbfegfgghiggdhhghfghjgidggicggffhhfhgeihihfgjhgheeijfdgegffgdffifihdhjjgihjgiigiihibcfefdgighjhihgghfhkgfhefeejhgehiihikaghidbifgfgfdefgghiigefhhgfgiiiggegihhhjhigiehhggghgdedfeedeggeffhefgiijigighefdjieffggghiejdeiieghihigeehhghhgfhhhgggiggfhhgheiedggheghdihheheiiigcfiiiiehfedahhihhjfkhgjggdgjhgefehigZhejfigejeighgggihfigfiheigfhhhgfffhfhhfiggdhffhihghhbihggffhhghfifghggghefbefhdfgfhggghgeghigkgjjkhhihhhiighiggghmgfhebfcee_UjdubjTRofjjlRSdldljhqXbfZegkegkjjhgdkhfikjdediddfgfhhfefiehfgihgjhheghffgdefhheffhgfhfhedhhhihgglicbffgeegdhihgkhfgklhgcmgidddhghggkhhhehhgiikggdfdficfhhjgdefghcijggmghgfgfffmegifhkhhgfffgigeiedfdihghgihfggfhhedkfehhiflaekgefhfiggfggihggiffhgegeiggdgefgeggigfiehfghihheffiffhhfhggfdhhhehgfhghhffghhggggggggggggggggggggggggg')) n(s, x)
    union all select 'p:' || case when o then pa[a] || '|' || pa[b] else pa[b] || '|' || pa[a] end, substr('ffhgeggfhgheghfhfgfehgfgfffgggfggfhgeghefhhgghggfeghggfghfggffgfgggfgfggggffgihfhdgffgffhfghhfghggfhghfhffhfgfggffhfhfghggfgefgggefgghfhfhgfffggegggighfgfghegfeggggfgffeghfhfgfdffgfgghffigffgighggghfhgfgfggghfhhihhgihfighigehggghfghggighhhgeghggeggghghhhgghiiigiiiggghigihhkiigggggggggggggggggggggggggggffhgfhgfhgghegffgifgfgfhgffgfdggffgeggeghghfhfghgffgfghefgfffghdfggegghgggffdgfhffffggghffgfghfijhegfghfhhfdfghggggggffhggefihegeggfhffhfefgefghgfgggggegggfghfggfggggfffffghfgefghgggfhfegggfefgdgfhfggehgfggfhgffghfgggggfhggghfghfghggfffhhhffhgfghhggggeefgggghfhhggggigfhfffehhfihhifgdgfgfffggggfhgffhgfghggfhfgggihifgfgfeffiggghhhgfegheghhehegifhefghfgfgfhghffgfffefgghfghgihfggfgfgghggfgehgigfgfggggfggggfhfihgfggghgggghhhgggfeffihgefgefggefhfegggggggffggfhfhgdghhfhhhgfhfefgffecggfgggfffgeedeggghhfegfghhgfefggggfefeggghgghffffgggffheeiggfghfhffffefhfgffffgfgfffeffhghgidhhgghghhfghghhgfhffgggihfffeheffhfehgfggefghggggiifgghhggfgfefgfgefeffhhfhhiiiiiihfghhihgifihigghihhjghfgihigggfjhgghhjiiiiihlhiihijhighgggihifhihihijghghhghghjjkighhihhjhhhhhjhijghjhggifijigijgiijhhhhhiihhfggeeggggihfggggggggiifgefghehgdgdfihhgddggihmggfeeghgfhgfgggghfgfhhhfgdggggefhhggggggffggikighgegggiggghfghfggfgjgiiggggggfhhhgfgfgggggihgiihgeeefhhghgigfhgghfggihghfgggheghghgegfghfeefhihifffegfheggfggfgffggfigihghfgfgfgefehfeffhdhedffigiedggfgfghfhgfffegfggeghiiigfgghhhggighgfgegfggfhhjhffghgffffgghfigffghgihghhhhhgghhhejggifehhgghdfifghjiggfgffhfffggghgghegfegheghhhfgfeefhgegffghfghfegghhgifgifhggfffghfihgggefggfhgghgiggggfggfefggiffgfffejghhgfggghfgeghegffgfeggefhgfhfgfhgggghggghgfhggfffhfgfhijjfgggfffghihhhfhggghgghigghhggfggfgiffghgfgfgghgjihhfheefgghghfghggfggfggffgfggeffgghhghhhggfffggigggfffhgfgfghhiihffgghgfgghggggggggggggggggggggggggggggggggggggggggggggggggggggggggggg', (a - 1) * (a - 2) / 2 + b, 1)
      from generate_series(2, cardinality(pa)) a, generate_series(1, cardinality(pa) - 1) b, (values (true), (false)) z(o) where b < a) q where l <> 'g';
end $notes$;

create or replace function public.bvb_bot_n(k text) returns double precision language sql stable set search_path to '' as $f$ select coalesce((select v from public.bvb_bot_notes where cle = k), 0)::float8 $f$;
create or replace function public.bvb_bot_niv(c text, n int) returns double precision language sql stable set search_path to '' as $f$
  select public.bvb_bot_n('b:' || c) + case when n > 1 then public.bvb_bot_n('b:' || c || '+2') else 0 end + case when n > 2 then public.bvb_bot_n('b:' || c || '+3') else 0 end $f$;
-- Note d'une carte pour cette bille. adv : le pouvoir adverse, s'il est connu.
create or replace function public.bvb_bot_note(c text, n int, cartes jsonb, adv text) returns double precision language sql stable set search_path to '' as $f$
  select case when c = any (public.bvb_cartes_type(0)) then 0.55 * public.bvb_bot_niv(c, 1) + 0.3 * public.bvb_bot_niv(c, 2) + 0.15 * public.bvb_bot_niv(c, 3)
    else public.bvb_bot_niv(c, n) + (public.bvb_bot_n('s:' || c || '|' || (cartes->>0)) + case when adv is null then 0 else public.bvb_bot_n('c:' || c || '|' || adv) end) * (array[1, 1.35, 1.7])[n]
      + coalesce((select sum(public.bvb_bot_n('p:' || c || '|' || x)) from jsonb_array_elements_text(cartes) with ordinality as y(x, o) where o > 1 and x <> c), 0) end $f$;
-- Une carte parmi l'offre, avec ses rerolls.
create or replace function public.bvb_bot_carte(t int, r int, cartes jsonb, offre jsonb, interdits jsonb, rerolls int, s double precision, adv text) returns text language plpgsql set search_path to '' as $f$
declare o jsonb := coalesce(offre, '[]'::jsonb); seuil float8; c text; k int; veut boolean;
begin
  if jsonb_array_length(o) = 0 then o := public.bvb_offre(t, r, cartes || interdits); end if;
  select avg(v) + 0.75 * coalesce(stddev_pop(v), 0) into seuil from (select public.bvb_bot_note(x, 1, cartes, adv) v from unnest(public.bvb_cartes_rang(t, r)) x where not (cartes || interdits) ? x and not public.bvb_incompatible(x, cartes)) z;
  for k in 1..coalesce(rerolls, 0) loop
    veut := case when s <= 0 then random() < 0.3 else random() < greatest(0.3, least(1, s / 3)) and (select max(public.bvb_bot_note(x, 1, cartes, adv)) from jsonb_array_elements_text(o) x) < seuil end;
    exit when not coalesce(veut, false);
    if jsonb_array_length(public.bvb_offre(t, r, cartes || o || interdits)) = 0 then exit; end if;
    o := public.bvb_offre(t, r, cartes || o || interdits);
  end loop;
  select x into c from jsonb_array_elements_text(o) x order by s * public.bvb_bot_note(x, 1, cartes, adv) - ln(-ln(random() * 0.999998 + 0.000001)) desc limit 1;
  return c;
end $f$;
create or replace function public.bvb_bot_build(j jsonb, rangs jsonb) returns jsonb language plpgsql set search_path to '' as $f$
declare cartes jsonb := coalesce(j->'cartes', '[]'::jsonb); t int; s float8 := public.bvb_bot_justesse((j->>'elo')::numeric);
begin
  while jsonb_array_length(cartes) < 3 loop
    t := jsonb_array_length(cartes);
    cartes := cartes || to_jsonb(public.bvb_bot_carte(t, (rangs->>t)::int, cartes, null, '[]'::jsonb, 1, s, null));
  end loop;
  return j || jsonb_build_object('cartes', cartes, 'niveaux', case when jsonb_array_length(coalesce(j->'niveaux', '[]'::jsonb)) = 3 then j->'niveaux' else '[1, 1, 1]'::jsonb end, 'offre', '[]'::jsonb);
end $f$;
create or replace function public.bvb_bot_choix(j jsonb, manche int, rang int) returns jsonb language plpgsql set search_path to '' as $f$
declare s float8 := public.bvb_bot_justesse((j->>'elo')::numeric); adv text := case when public.bvb_bot_justesse((j->>'elo')::numeric) >= 1 then j->>'adv' end;
  r jsonb := j; nvx jsonb; c text; i int; tour int;
begin
  for tour in 1..2 loop   -- son choix, puis le bonus s'il a gagné la manche
    if coalesce((r->>'choix_fait')::boolean, false) then return r; end if;
    nvx := public.bvb_niveaux(r);
    if public.bvb_calendrier(manche) = 'passif' and r->>'etape' is distinct from 'bonus' then
      c := public.bvb_bot_carte(1, coalesce(rang, 1), r->'cartes', r->'offre', public.bvb_interdits('classique', manche, false), coalesce((r->>'rerolls')::int, 0), s, adv);
      if c is null then r := public.bvb_apres_choix(r || '{"offre": []}'::jsonb); continue; end if;
      r := public.bvb_apres_choix(r || jsonb_build_object('cartes', (r->'cartes') || to_jsonb(c), 'niveaux', nvx || '1'::jsonb, 'offre', '[]'::jsonb, 'dernier_choix', jsonb_build_object('type', 'passif', 'carte', c, 'niveau', 1)));
    else
      select k into i from (select (o - 1)::int as k, x, (nvx->>((o - 1)::int))::int as n from jsonb_array_elements_text(r->'cartes') with ordinality as y(x, o)) z
        where n < 3 and (k > 0 or r->>'etape' is distinct from 'bonus')
        order by s * case when k = 0 then public.bvb_bot_niv(x, n + 1) - public.bvb_bot_niv(x, n) else public.bvb_bot_note(x, n + 1, r->'cartes', adv) - public.bvb_bot_note(x, n, r->'cartes', adv) end - ln(-ln(random() * 0.999998 + 0.000001)) desc limit 1;
      if i is null then return r || jsonb_build_object('choix_fait', true, 'etape', null); end if;
      r := public.bvb_apres_choix(r || jsonb_build_object('niveaux', jsonb_set(nvx, array[i::text], to_jsonb((nvx->>i)::int + 1)), 'dernier_choix', jsonb_build_object('type', 'amelioration', 'carte', r->'cartes'->>i, 'niveau', (nvx->>i)::int + 1)));
    end if;
  end loop;
  return r || jsonb_build_object('choix_fait', true, 'etape', null);
end $f$;

revoke all on function public.bvb_bot_n(text), public.bvb_bot_niv(text, int), public.bvb_bot_note(text, int, jsonb, text), public.bvb_bot_carte(int, int, jsonb, jsonb, jsonb, int, double precision, text), public.bvb_bot_build(jsonb, jsonb), public.bvb_bot_choix(jsonb, int, int) from public, anon, authenticated;
