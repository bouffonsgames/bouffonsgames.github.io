// Ball vs Ball : 1 contre 1, chaque joueur est une boule avec sa photo de profil.
// 1. Placement : le rouge (gauche) et le bleu (droite) appuient dans leur zone, tirent vers l'arrière pour viser, puis lâchent.
// 2. Combat : le serveur donne une heure de départ ; chaque écran rejoue exactement la même simulation (pas fixe, mêmes nombres).
//    Chaque choc retire 5 PV aux deux boules. Le premier écran qui voit la fin l'envoie au serveur.
(() => {
  const PV_DEPART = 100, DEGATS = 5;
  const TAILLE = 640, MILIEU = TAILLE / 2;
  const RAYON = 48, VITESSE = 420, ANNEAU = 6;   // ANNEAU : épaisseur du contour de couleur
  const PAS = 1 / 240;
  const ATTENTE_CHOC = 72;   // pas de simulation (0,3 s) entre deux dégâts pour la même paire de boules
  const COULEURS = [
    { nom: "Rouge", fond: "#ff4d5e", bord: "#d6283f", zone: "rgba(255,77,94,.16)", lueur: "rgba(255,77,94,.6)" },
    { nom: "Bleu", fond: "#3fa9ff", bord: "#1677c9", zone: "rgba(63,169,255,.16)", lueur: "rgba(63,169,255,.6)" },
    { nom: "Vert", fond: "#3ee08f", bord: "#17a35e", zone: "rgba(62,224,143,.15)", lueur: "rgba(62,224,143,.6)" },
    { nom: "Jaune", fond: "#ffc83d", bord: "#d19a00", zone: "rgba(255,200,61,.15)", lueur: "rgba(255,200,61,.6)" },
  ];
  // Zones de départ (comme le serveur, bvb_zone) : 2 = moitiés, 3 = bandes verticales, 4 = carrés.
  function zone(place, n) {
    if (n === 4) { const c = place % 2, l = Math.floor(place / 2); return { x0: c * 320, x1: (c + 1) * 320, y0: l * 320, y1: (l + 1) * 320 }; }
    const w = TAILLE / (n === 3 ? 3 : 2);
    return { x0: place * w, x1: (place + 1) * w, y0: 0, y1: TAILLE };
  }
  const nbJoueurs = (p) => p.joueurs.length;
  const places = (p) => Array.from({ length: nbJoueurs(p) }, (_, i) => i);

  const jeu = BG.partieCommune({
    rpc: "ball_vs_ball", table: "bvb_parties", minJoueurs: 2, salonJoueursPerso: true,
    rendu: { salon: renduSalon, jeu: renduJeu, fin: renduFin },
    tic,
  });
  const { $, echapper: esc } = jeu;
  const moi = () => jeu.partie?.joueurs.find((j) => j.id === jeu.moi?.id) || {};
  const joueurPlace = (p, place) => p.joueurs.find((j) => j.place === place) || {};

  // ------------------------------------------------------------ Photos de profil
  const photos = {};
  function photo(j) {
    if (!j?.avatar) return null;
    if (!photos[j.avatar]) { const im = new Image(); im.decoding = "async"; im.src = j.avatar; photos[j.avatar] = im; }
    const im = photos[j.avatar];
    return im.complete && im.naturalWidth ? im : null;
  }
  const pastille = (j, place) => j?.avatar
    ? `<span class="bvb-pp" style="--c:${COULEURS[place]?.fond || "#888"}"><img src="${esc(j.avatar)}" alt=""></span>`
    : `<span class="bvb-pp" style="--c:${COULEURS[place]?.fond || "#888"}"><b>${j?.test ? "🎯" : esc((j?.pseudo || "?")[0].toUpperCase())}</b></span>`;

  // ------------------------------------------------------------ Salon
  function renduSalon(p) {
    const hote = p.hote === jeu.moi.id;
    const liste = [p.joueurs.find((j) => j.id === p.hote), ...p.joueurs.filter((j) => j.id !== p.hote)];
    const siege = (j, place) => j
      ? `<div class="bvb-siege" data-place="${place}">${pastille(j, place)}<b>${esc(j.pseudo)}</b><small>${[j.id === jeu.moi.id ? "Toi" : j.test ? "Entraînement" : "", COULEURS[place].nom].filter(Boolean).join(" · ")}</small></div>`
      : `<div class="bvb-siege vide" data-place="${place}"><span class="bvb-pp vide"><b>?</b></span><b>En attente…</b><small>Invite un ami</small></div>`;
    const sieges = liste.map((j, i) => siege(j, i));
    if (liste.length < 4) sieges.push(siege(null, liste.length));
    jeu.poser("#bvb-duel", sieges.join(`<span class="vs">VS</span>`));
    const test = p.joueurs.some((j) => j.test);
    jeu.poser("#bvb-test", !hote ? "" : (p.joueurs.length < 4 ? `<button type="button" class="bouton bvb-bouton-test" data-test="ajouter_test">🎯 Ajouter une bille test</button>` : "") +
      (test ? `<button type="button" class="bouton lien" data-test="retirer_test">Retirer les billes test</button>` : ""));
    $("#salon-info").textContent = p.joueurs.length < 2 ? "Invite des amis (jusqu'à 4 joueurs), ou entraîne-toi contre des billes test."
      : `${p.joueurs.length} joueurs${hote ? "" : " · en attente de l'hôte…"}`;
  }
  $("#bvb-test").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-test]"); if (!b) return;
    b.disabled = true; $("#erreur-salon").textContent = "";
    try { jeu.recevoir(await jeu.appel(b.dataset.test)); } catch (err) { $("#erreur-salon").textContent = err.message; }
    b.disabled = false;   // le bouton reste le même d'un ajout à l'autre : on le réactive toujours
  });

  // ------------------------------------------------------------ Simulation (identique sur tous les écrans)
  // Tout se compte en pas de simulation (240 par seconde) : mêmes nombres, mêmes calculs, même ordre partout.
  const S = (sec) => Math.round(sec * 240);
  const REGLES = {
    pics: { tous: S(4), max: 4, rayon: 12, poison: 3, duree: S(3) },
    eclair: { tous: S(4.5), degats: 5, rebond: 2 },
    canon: { tous: S(3), degats: 5, vitesse: 640, rayon: 8, vie: S(3.5), rebonds: 2 },
    trou_noir: { tous: S(7), duree: S(2.5), force: 1500, bonus: 4 },
  };
  const a = (b, id) => b.cartes.includes(id);
  const CANON_LONG = 30;   // longueur du canon qui dépasse de la boule
  function departs(p) {
    return places(p).map((place) => {
      const j = joueurPlace(p, place), d = j.depart || {}, cartes = j.cartes || [];
      const b = { place, x: +d.x, y: +d.y, cartes, r: RAYON, vitesse: VITESSE, pvmax: PV_DEPART,
        prochain: 0, picsPret: false, poisonFin: -1, poisonDebut: 0, boostFin: -1, attireFin: -1 };
      if (cartes.includes("turbo")) b.vitesse *= 1.3;
      if (cartes.includes("geante")) { b.r = Math.round(RAYON * 1.25); b.vitesse *= 0.75; }
      if (cartes.includes("mini")) { b.r = Math.round(RAYON * 0.75); b.pvmax -= 5; b.vitesse *= 1.1; }
      b.pv = b.pvmax;
      b.vx = +d.dx * b.vitesse; b.vy = +d.dy * b.vitesse;
      const pouvoir = cartes.find((c) => REGLES[c]);
      b.prochain = pouvoir ? Math.round(REGLES[pouvoir].tous / 2) : Infinity;   // premier pouvoir à mi-délai
      return b;
    });
  }
  function vitesseVoulue(b, n) { return b.vitesse * (b.boostFin > n ? 2 : 1); }
  function normaliser(b, n) { const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, cible = vitesseVoulue(b, n); b.vx = b.vx / v * cible; b.vy = b.vy / v * cible; }
  const vivant = (b) => b.pv > 0;
  // Dégâts : « choc » et « attaque » passent par la Carapace, pas le poison.
  function blesser(bs, cible, montant, type, ev) {
    if (!vivant(cible)) return;
    if (type !== "poison" && a(cible, "carapace")) montant = Math.max(1, montant - 2);
    cible.pv = Math.max(0, cible.pv - montant);
    ev.push({ quoi: "degats", place: cible.place, montant, type, x: cible.x, y: cible.y });
    if (cible.pv === 0) ev.push({ quoi: "mort", place: cible.place, x: cible.x, y: cible.y });
  }
  const rage = (b) => a(b, "rage") ? Math.min(5, Math.floor((b.pvmax - b.pv) / 12)) : 0;

  // Un pas de simulation ; renvoie les événements (chocs, dégâts, éclairs…) pour les effets visuels.
  function pas(bs) {
    const n = bs.n = (bs.n || 0) + 1, ev = [];
    bs.dernierChoc ||= {}; bs.pics ||= []; bs.balles ||= [];
    // 1. Trous noirs actifs : les autres boules sont tirées vers leur propriétaire (la vitesse reste la même, seule la direction tourne).
    for (const t of bs) if (vivant(t) && t.attireFin > n) for (const b of bs) {
      if (b === t || !vivant(b)) continue;
      const dx = t.x - b.x, dy = t.y - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      b.vx += dx / d * REGLES.trou_noir.force * PAS; b.vy += dy / d * REGLES.trou_noir.force * PAS;
    }
    // 2. Déplacement et murs
    for (const b of bs) {
      if (!vivant(b)) continue;
      normaliser(b, n);
      b.x += b.vx * PAS; b.y += b.vy * PAS;
      let mur = null;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); mur = { x: 0, y: b.y }; }
      if (b.x > TAILLE - b.r) { b.x = TAILLE - b.r; b.vx = -Math.abs(b.vx); mur = { x: TAILLE, y: b.y }; }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); mur = { x: b.x, y: 0 }; }
      if (b.y > TAILLE - b.r) { b.y = TAILLE - b.r; b.vy = -Math.abs(b.vy); mur = { x: b.x, y: TAILLE }; }
      if (mur) {
        ev.push({ quoi: "mur", place: b.place, x: mur.x, y: mur.y, boost: a(b, "rebond") });
        if (a(b, "rebond")) b.boostFin = n + S(0.25);
        if (b.picsPret) {
          b.picsPret = false; b.prochain = n + REGLES.pics.tous;
          bs.pics.push({ x: mur.x, y: mur.y, place: b.place, n });
          const miens = bs.pics.filter((q) => q.place === b.place);
          if (miens.length > REGLES.pics.max) bs.pics.splice(bs.pics.indexOf(miens[0]), 1);
          ev.push({ quoi: "pic", x: mur.x, y: mur.y, place: b.place });
        }
      }
    }
    // 3. Pouvoirs prêts
    for (const b of bs) {
      if (!vivant(b) || n < b.prochain) continue;
      const proche = (de, sauf) => bs.filter((x) => vivant(x) && x !== b && !sauf.includes(x))
        .sort((u, v) => ((u.x - de.x) ** 2 + (u.y - de.y) ** 2) - ((v.x - de.x) ** 2 + (v.y - de.y) ** 2) || u.place - v.place)[0];
      if (a(b, "pics")) { b.picsPret = true; b.prochain = Infinity; }   // posé au prochain mur
      else if (a(b, "eclair")) {
        b.prochain = n + REGLES.eclair.tous;
        const c1 = proche(b, []);
        if (c1) {
          ev.push({ quoi: "eclair", dp: b.place, ap: c1.place, place: b.place });
          blesser(bs, c1, REGLES.eclair.degats, "attaque", ev);
          const c2 = proche(c1, [c1]);
          if (c2) { ev.push({ quoi: "eclair", dp: c1.place, ap: c2.place, place: b.place }); blesser(bs, c2, REGLES.eclair.rebond, "attaque", ev); }
        }
      } else if (a(b, "canon")) {
        b.prochain = n + REGLES.canon.tous;
        // Le canon vise l'adversaire le plus proche ; le boulet sort du bout du canon.
        const c = proche(b, []), ex = c ? c.x - b.x : b.vx, ey = c ? c.y - b.y : b.vy, d = Math.sqrt(ex * ex + ey * ey) || 1, dx = ex / d, dy = ey / d;
        const bout = b.r + CANON_LONG;
        bs.balles.push({ x: b.x + dx * bout, y: b.y + dy * bout, vx: dx * REGLES.canon.vitesse, vy: dy * REGLES.canon.vitesse, place: b.place, rebonds: 0, fin: n + REGLES.canon.vie });
        ev.push({ quoi: "tir", place: b.place, x: b.x + dx * bout, y: b.y + dy * bout, dx, dy });
      } else if (a(b, "trou_noir")) {
        b.prochain = n + REGLES.trou_noir.tous; b.attireFin = n + REGLES.trou_noir.duree;
        ev.push({ quoi: "trou", place: b.place });
      } else b.prochain = Infinity;
    }
    // 4. Billes de canon
    for (const q of bs.balles) {
      q.x += q.vx * PAS; q.y += q.vy * PAS;
      const rq = REGLES.canon.rayon;
      if (q.x < rq || q.x > TAILLE - rq) { q.vx = -q.vx; q.x = Math.max(rq, Math.min(TAILLE - rq, q.x)); q.rebonds++; }
      if (q.y < rq || q.y > TAILLE - rq) { q.vy = -q.vy; q.y = Math.max(rq, Math.min(TAILLE - rq, q.y)); q.rebonds++; }
      if (q.rebonds > REGLES.canon.rebonds) q.fin = 0;
      for (const b of bs) {
        if (q.fin === 0 || b.place === q.place || !vivant(b)) continue;
        const dx = b.x - q.x, dy = b.y - q.y;
        if (dx * dx + dy * dy < (b.r + rq) ** 2) { ev.push({ quoi: "boom", x: q.x, y: q.y, place: q.place }); blesser(bs, b, REGLES.canon.degats, "attaque", ev); q.fin = 0; q.touche = true; }
      }
    }
    for (const q of bs.balles) if (q.fin <= n && !q.touche) ev.push({ quoi: "pschit", x: q.x, y: q.y });
    bs.balles = bs.balles.filter((q) => q.fin > n);
    // 5. Pics et poison
    for (const q of bs.pics) for (const b of bs) {
      if (b.place === q.place || !vivant(b)) continue;
      const dx = b.x - q.x, dy = b.y - q.y;
      if (dx * dx + dy * dy < (b.r + REGLES.pics.rayon) ** 2) {
        if (b.poisonFin <= n) { b.poisonDebut = n; ev.push({ quoi: "empoisonne", place: b.place, x: b.x, y: b.y }); }
        b.poisonFin = n + REGLES.pics.duree;
      }
    }
    for (const b of bs) if (vivant(b) && b.poisonFin > n && (n - b.poisonDebut) % 240 === 239) blesser(bs, b, REGLES.pics.poison, "poison", ev);
    // 6. Chocs entre boules (toujours dans le même ordre)
    for (let i = 0; i < bs.length; i++) for (let k = i + 1; k < bs.length; k++) {
      const u = bs[i], w = bs[k];
      if (!vivant(u) || !vivant(w)) continue;
      const dx = w.x - u.x, dy = w.y - u.y, d = Math.sqrt(dx * dx + dy * dy), somme = u.r + w.r;
      if (d >= somme || d === 0) continue;
      const nx = dx / d, ny = dy / d, recouvre = somme - d;
      u.x -= nx * recouvre / 2; u.y -= ny * recouvre / 2; w.x += nx * recouvre / 2; w.y += ny * recouvre / 2;
      const vu = u.vx * nx + u.vy * ny, vw = w.vx * nx + w.vy * ny;
      if (vu - vw <= 0) continue;
      u.vx += (vw - vu) * nx; u.vy += (vw - vu) * ny; w.vx += (vu - vw) * nx; w.vy += (vu - vw) * ny;
      normaliser(u, n); normaliser(w, n);
      // Deux boules coincées contre un mur rebondissent très vite l'une sur l'autre : pas de dégâts deux fois en moins de 0,3 s.
      const cle = i * 4 + k;
      if (n - (bs.dernierChoc[cle] ?? -1e9) < ATTENTE_CHOC) continue;
      bs.dernierChoc[cle] = n;
      const bonus = (b) => (a(b, "epines") ? 3 : 0) + rage(b) + (b.attireFin > n ? REGLES.trou_noir.bonus : 0) + (b.boostFin > n ? 1 : 0);   // Rebond explosif lancé : +1   // Trou noir actif : +4 aux chocs
      const versW = DEGATS + bonus(u), versU = DEGATS + bonus(w);
      ev.push({ quoi: "choc", x: u.x + nx * u.r, y: u.y + ny * u.r, nx, ny, p1: u.place, p2: w.place, force: Math.max(versW, versU) });
      blesser(bs, w, versW, "choc", ev); blesser(bs, u, versU, "choc", ev);
      for (const b of [u, w]) if (a(b, "vampire") && vivant(b)) { const avant = b.pv; b.pv = Math.min(b.pvmax, b.pv + 3); if (b.pv > avant) { const o = b === u ? w : u; ev.push({ quoi: "soin", place: b.place, montant: b.pv - avant, x: b.x, y: b.y, de: [o.x, o.y] }); } }
    }
    return ev;
  }
  const termine = (bs) => bs.filter(vivant).length <= 1;

  // État affiché du combat en cours (rejoué depuis le départ si on arrive en retard).
  let sim = null;
  function preparerSim(p) {
    const cle = `${p.id}:${p.numero}`;
    if (sim?.cle === cle) return sim;
    const bs = departs(p);
    sim = { cle, bs, n: 0, fini: false, envoye: false, fx: BVB.effets(), secousse: 0, flashEcran: 0, compte: null, fete: false,
      flash: bs.map(() => 0), mort: bs.map(() => 0), traces: bs.map(() => []), ecrase: bs.map(() => ({ f: 0, a: 0 })), rot: bs.map(() => 0), elec: bs.map(() => 0), bouclier: bs.map(() => 0) };
    return sim;
  }
  function avancerSim(p, maintenant) {
    const s = preparerSim(p);
    const cible = Math.floor(Math.max(0, maintenant - new Date(p.debut).getTime()) / 1000 / PAS);
    while (s.n < cible && !s.fini) {
      const ev = pas(s.bs); s.n++;
      if (ev.length && cible - s.n < 60) ev.forEach((e) => effet(s, e));   // arrivé en retard : pas d'effets pour ce qui est déjà passé
      if (ev.length && termine(s.bs)) { s.fini = true; finir(s); }
    }
  }
  function effet(s, e) {
    const fx = s.fx, C = (i) => COULEURS[i].fond, b = s.bs[e.place], son = s.muet ? () => {} : BVB.son;
    switch (e.quoi) {
      case "degats": {
        s.flash[e.place] = 1;
        const gros = e.montant >= 9, poison = e.type === "poison";
        fx.texte(e.x, e.y - b.r - 16, `−${e.montant}`, poison ? "#58ff9e" : gros ? "#ffd23d" : "#ffffff", { taille: gros ? 36 : poison ? 22 : 28 });
        if (poison) { son("poison", 1, 60); for (let k = 0; k < 6; k++) fx.bulle(e.x + (Math.random() - 0.5) * b.r, e.y + (Math.random() - 0.5) * b.r, "#58ff9e"); }
        else if (a(b, "carapace")) s.bouclier[e.place] = 1;
        break;
      }
      case "soin": fx.texte(e.x + b.r * 0.9, e.y - b.r * 0.4, `+${e.montant}`, "#ff7890", { taille: 19, vy: -35, vie: 0.8 }); if (e.de) fx.soin(e.de, e.place, e.x, e.y); son("soin", 1, 80); break;
      case "choc": {
        const f = e.force;
        fx.choc(e.x, e.y, e.nx, e.ny, C(e.p1), C(e.p2), f);
        s.secousse = Math.max(s.secousse, 4 + f * 0.8);
        const ang = Math.atan2(e.ny, e.nx);
        s.ecrase[e.p1] = { f: 1, a: ang }; s.ecrase[e.p2] = { f: 1, a: ang };
        son("choc", Math.min(1.6, 0.6 + f / 12));
        break;
      }
      case "mur": if (e.boost) { fx.rebond(e.x, e.y); son("rebond", 1, 50); } else { fx.poussiere(e.x, e.y); son("mur", 1, 70); } break;
      case "eclair": fx.eclair(e.dp, e.ap, "#6fd0ff"); s.elec[e.ap] = 0.5; s.flashEcran = Math.max(s.flashEcran, 0.14); s.secousse = Math.max(s.secousse, 6); son("eclair", 1, 40); break;
      case "tir": fx.tir(e.x, e.y, e.dx, e.dy, C(e.place)); if (s.recul) { s.recul[e.place] = 1; s.canonAng[e.place] = Math.atan2(e.dy, e.dx); } son("tir"); break;
      case "boom": fx.explosion(e.x, e.y, 0.8); s.secousse = Math.max(s.secousse, 9); son("boom", 0.8); break;
      case "pschit": fx.pschit(e.x, e.y); son("pschit", 1, 50); break;
      case "pic": fx.pic(e.x, e.y, C(e.place)); son("pic"); break;
      case "empoisonne": fx.empoisonne(e.x, e.y); son("empoisonne", 1, 100); break;
      case "trou": fx.ouvertureTrou(b.x, b.y); s.secousse = Math.max(s.secousse, 5); son("trou"); break;
      case "mort": fx.mort(e.x, e.y, C(e.place), b.r); s.secousse = 22; s.flashEcran = 0.75; son("mort"); break;
    }
  }
  // Effets continus, à chaque image : traînées, flammes, bulles de poison, spirales du trou noir, mèches des bombes…
  const borne01 = (v) => Math.max(0, Math.min(1, v));
  function progres(b, n) {   // chargement du pouvoir, de 0 à 1 (null = pas de pouvoir)
    if (a(b, "pics")) return b.picsPret ? 1 : borne01(1 - (b.prochain - n) / REGLES.pics.tous);
    const r = a(b, "eclair") ? REGLES.eclair : a(b, "canon") ? REGLES.canon : a(b, "trou_noir") ? REGLES.trou_noir : null;
    return r ? borne01(1 - (b.prochain - n) / r.tous) : null;
  }
  function emettre(s, dt) {
    const fx = s.fx, R = Math.random, n = s.bs.n || 0;
    s.canonAng ||= s.bs.map(() => 0); s.recul ||= s.bs.map(() => 0);
    s.bs.forEach((b, i) => {
      s.recul[i] = Math.max(0, s.recul[i] - dt * 5);
      if (!a(b, "canon") || !vivant(b)) return;
      const c = s.bs.filter((x) => x !== b && vivant(x)).sort((u, v) => ((u.x - b.x) ** 2 + (u.y - b.y) ** 2) - ((v.x - b.x) ** 2 + (v.y - b.y) ** 2))[0];
      if (c) s.canonAng[i] = tourner(s.canonAng[i], Math.atan2(c.y - b.y, c.x - b.x), dt * 10);
    });
    s.bs.forEach((b, i) => {
      const tr = s.traces[i];
      if (vivant(b)) { tr.push([b.x, b.y]); if (tr.length > 12) tr.shift(); } else if (tr.length) tr.shift();
      s.ecrase[i].f = Math.max(0, s.ecrase[i].f - dt * 6);
      s.bouclier[i] = Math.max(0, s.bouclier[i] - dt * 3);
      if (!vivant(b)) return;
      const v = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v;
      s.rot[i] += dt * 0.6;   // rotation lente des épines (même vitesse que dans le menu)
      if (b.poisonFin > n && R() < 30 * dt) fx.bulle(b.x + (R() - 0.5) * b.r * 1.4, b.y + (R() - 0.3) * b.r, "#58ff9e");
      const rg = rage(b);
      if (rg > 0 && R() < (4 + rg * 4) * dt) { const an = R() * 6.28; fx.feu(b.x + Math.cos(an) * b.r * 0.9, b.y + Math.sin(an) * b.r * 0.9, -ux * 55 + (R() - 0.5) * 35, -uy * 55 - 45, 0.4, 7 + rg * 1.8, ["#ffe066", "#ff7a2e", "#ff2e2e", "#6a0010"]); }
      emettrePassifs(fx, b, dt, s.muet ? performance.now() / 1000 % 600 : (jeu.maintenant() % 600000) / 1000);
      if (a(b, "turbo") && R() < 45 * dt) fx.feu(b.x - ux * b.r * 0.9, b.y - uy * b.r * 0.9, -ux * 140 + (R() - 0.5) * 60, -uy * 140 + (R() - 0.5) * 60, 0.3, 11, ["#ffffff", "#9fe8ff", "#3fa9ff", "#2a3cff"]);
      if (b.boostFin > n && R() < 60 * dt) fx.trait(b.x + (R() - 0.5) * b.r * 1.4, b.y + (R() - 0.5) * b.r * 1.4, -ux * 600, -uy * 600, 0.18, 2.5, "#ffe066");
      if (b.attireFin > n && R() < 80 * dt) fx.spirale(i, R() * 6.28, 150 + R() * 140, 2.5, ["#b07bff", "#ff6ad5", "#7a5cff", "#ffffff"][Math.floor(R() * 4)]);
      if (s.elec[i] > 0) {
        s.elec[i] -= dt;
        if (R() < 30 * dt) { const a1 = R() * 6.28, a2 = a1 + 1 + R() * 2; fx.eclair([b.x + Math.cos(a1) * b.r, b.y + Math.sin(a1) * b.r], [b.x + Math.cos(a2) * b.r * 1.15, b.y + Math.sin(a2) * b.r * 1.15], "#6fd0ff", 0.1); }
      }
      if (a(b, "eclair")) {   // l'éclair se charge : petits arcs autour de la boule
        const pr = progres(b, n);
        if (pr > 0.75 && R() < (pr - 0.75) * 90 * dt) { const a1 = R() * 6.28; fx.eclair([b.x + Math.cos(a1) * b.r * 0.9, b.y + Math.sin(a1) * b.r * 0.9], [b.x + Math.cos(a1 + 0.9) * (b.r + 16), b.y + Math.sin(a1 + 0.9) * (b.r + 16)], "#9fe0ff", 0.08); }
      }
    });
    for (const q of s.bs.balles || []) {   // mèche de la bombe
      const v = Math.hypot(q.vx, q.vy) || 1, ux = q.vx / v, uy = q.vy / v, mx = q.x - ux * 16, my = q.y - uy * 16;
      fx.feu(mx, my, -ux * 40 + (R() - 0.5) * 70, -uy * 40 + (R() - 0.5) * 70, 0.22, 6);
      if (R() < 0.6) fx.point(mx, my, (R() - 0.5) * 220, (R() - 0.5) * 220, 0.25, 1.6, "#ffd27a");
      if (R() < 0.35) fx.fumee(mx, my, (R() - 0.5) * 20, (R() - 0.5) * 20, 0.5, 5, 150);
    }
    for (const q of s.bs.pics || []) if (R() < 2.5 * dt) {   // le poison goutte des pics
      const [nx, ny] = q.x <= 0 ? [1, 0] : q.x >= TAILLE ? [-1, 0] : q.y <= 0 ? [0, 1] : [0, -1];
      fx.point(q.x + nx * 26 + ny * (R() - 0.5) * 20, q.y + ny * 26 + nx * (R() - 0.5) * 20, nx * 25, ny * 25, 0.9, 2.5, "#58ff9e");
    }
    // Compte à rebours, GO, puis la fête à la fin
    s.flashEcran = Math.max(0, s.flashEcran - dt * 2.5);
  }
  function finir(s) {
    if (s.envoye || moi().place == null) return;
    s.envoye = true;
    const pv = s.bs.map((b) => b.pv), vivants = s.bs.filter(vivant);
    const gagnant = vivants.length === 1 ? vivants[0].place : -1;   // 0 vivant = égalité
    // Laisse le temps de voir le dernier choc avant l'écran de fin.
    setTimeout(async () => {
      try { jeu.recevoir(await jeu.appel("fin", { gagnant, pv, duree: Math.round(s.n * PAS) })); } catch { /* un autre écran l'a déjà envoyé */ }
    }, 1600);
  }

  // ------------------------------------------------------------ Placement (appuyer, tirer vers l'arrière, lâcher)
  const canvasJeu = $("#bvb-canvas"), ctxJeu = canvasJeu.getContext("2d");
  let canvas = canvasJeu, ctx = ctxJeu;   // la démo du draft dessine sur sa propre toile avec les mêmes fonctions
  let visee = null;      // { x, y, tx, ty } pendant l'appui
  let monDepart = null;  // départ envoyé (en attendant la réponse)
  const zoneDe = (place) => { const z = zone(place, nbJoueurs(jeu.partie)); return { x0: z.x0 + RAYON, x1: z.x1 - RAYON, y0: z.y0 + RAYON, y1: z.y1 - RAYON }; };
  function pointCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * TAILLE, y: (e.clientY - r.top) / r.height * TAILLE };
  }
  const borne = (v, a, b) => Math.max(a, Math.min(b, v));
  function peutViser() { const p = jeu.partie, m = moi(); return p?.statut === "placement" && m.place != null && !m.depart && !monDepart; }
  let alerte = "";
  canvas.addEventListener("pointerdown", (e) => {
    if (!peutViser()) return;
    const pt = pointCanvas(e), z = zoneDe(moi().place);
    if (pt.x < z.x0 - RAYON || pt.x > z.x1 + RAYON || pt.y < z.y0 - RAYON || pt.y > z.y1 + RAYON) { alerte = "Appuie dans ta zone !"; return; }
    alerte = "";
    canvas.setPointerCapture(e.pointerId);
    visee = { x: borne(pt.x, z.x0, z.x1), y: borne(pt.y, z.y0, z.y1), tx: pt.x, ty: pt.y };
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => { if (!visee) return; const pt = pointCanvas(e); visee.tx = pt.x; visee.ty = pt.y; });
  async function lacher() {
    if (!visee) return;
    const v = visee; visee = null;
    const dx = v.x - v.tx, dy = v.y - v.ty;
    if (Math.sqrt(dx * dx + dy * dy) < 24) { alerte = "Garde le doigt appuyé et tire vers l'arrière pour viser."; return; }
    monDepart = { x: v.x, y: v.y, a: Math.atan2(dy, dx) };
    try { jeu.recevoir(await jeu.appel("placer", monDepart)); }
    catch (err) { monDepart = null; $("#erreur-jeu").textContent = err.message; }
  }
  canvas.addEventListener("pointerup", lacher);
  canvas.addEventListener("pointercancel", () => { visee = null; });

  // ------------------------------------------------------------ Rendu
  const petitesCartes = (ids = []) => ids.length ? `<span class="bvb-mini-cartes">${ids.map((id) => { const c = BVB.CARTES[id]; return c ? `<i title="${esc(c.nom)} : ${esc(c.desc)}">${c.emoji}</i>` : ""; }).join("")}</span>` : "";
  function majBarres(p, pv, pvmax) {
    const el = jeu.poser("#bvb-barres", places(p).map((place) => {
      const j = joueurPlace(p, place), v = pv ? pv[place] : PV_DEPART;
      return `<div class="bvb-barre${v <= 0 ? " ko" : ""}" data-b="${place}">${pastille(j, place)}<div class="bvb-barre-infos"><b>${esc(j.pseudo || "?")}${j.id === jeu.moi.id ? " (toi)" : ""}</b>` +
        `<div class="bvb-jauge"><i style="width:${Math.min(100, v / (pvmax?.[place] || PV_DEPART) * 100)}%"></i></div>${petitesCartes(j.cartes)}</div><span>${v}</span></div>`;
    }).join(""));
    if (el) el.dataset.n = nbJoueurs(p);
  }
  function renduJeu(p) {
    const draft = p.statut === "draft";
    $("#bvb-draft").hidden = !draft;
    document.querySelector(".bvb-arene").hidden = draft;
    if (draft) renduDraft(p);
    if (draft || p.statut === "placement") {   // nouvelle manche (ou revanche) : barres remises à neuf
      sim = null;
      const pv = places(p).map((place) => PV_DEPART + ((joueurPlace(p, place).cartes || []).includes("mini") ? -5 : 0));
      majBarres(p, pv, pv);
    }
    if (p.statut === "placement" && moi().depart) monDepart = null;
    if (p.statut !== "placement") { visee = null; monDepart = null; }
    if (p.statut === "combat") preparerSim(p);
    $("#erreur-jeu").textContent = "";
  }
  // ------------------------------------------------------------ Draft : 3 tours, 1 carte parmi 3 à chaque tour
  const carteHTML = (id, attrs = "") => {
    const c = BVB.CARTES[id]; if (!c) return "";
    const ty = BVB.TYPES[c.type];
    return `<button type="button" class="bvb-carte" style="--t:${ty.couleur}" ${attrs}><span class="bvb-carte-emoji">${c.emoji}</span>` +
      `<span class="bvb-carte-type">${ty.nom}</span><b>${esc(c.nom)}</b><span class="bvb-carte-desc">${esc(c.desc)}</span></button>`;
  };
  let envoiChoix = false, dernierTour = null, selection = null, survol = null;
  function renduDraft(p) {
    const m = moi(), mes = m.cartes || [], tour = mes.length;
    if (m.place != null && tour !== dernierTour) { dernierTour = tour; selection = survol = null; if (tour < 3) BVB.son("carte"); }
    const autres = p.joueurs.filter((j) => j.id !== m.id).map((j) => `<span>${pastille(j, j.place)} ${esc(j.pseudo)} · ${(j.cartes || []).length >= 3 ? "✅" : `${(j.cartes || []).length}/3`}</span>`).join("");
    const zone = $("#bvb-draft");
    if (!zone.querySelector("#bvb-draft-haut")) zone.innerHTML = `<div id="bvb-draft-haut"></div>` +
      `<figure class="bvb-apercu"><canvas id="bvb-apercu" width="300" height="300"></canvas><figcaption id="bvb-apercu-titre"></figcaption></figure>` +
      `<div id="bvb-draft-autres" class="bvb-autres"></div>`;
    jeu.poser("#bvb-draft-haut", m.place == null ? `<p>Les joueurs choisissent leurs cartes…</p>` : tour < 3
      ? `<h2>Tour ${tour + 1} / 3 · Choisis ${BVB.TYPES[tour].choix}</h2><div class="bvb-offre">${(m.offre || []).map((id) => carteHTML(id, `data-choisir="${id}"`)).join("")}</div>` +
        `<p class="bvb-draft-aide">Clique sur une carte pour voir ta bille avec, puis valide.</p><button type="button" class="bouton plein" id="bvb-valider" hidden>Valider</button>`
      : `<h2>✅ Tes 3 cartes sont prêtes</h2><p class="bvb-attente">En attente des autres joueurs…</p>`);
    jeu.poser("#bvb-draft-autres", autres);
    majSelection();
  }
  // Carte sélectionnée : surlignée, bouton « Valider », et la bille de l'aperçu la porte.
  function majSelection() {
    document.querySelectorAll(".bvb-offre [data-choisir]").forEach((b) => b.classList.toggle("choisie", b.dataset.choisir === selection));
    const v = $("#bvb-valider"), c = selection && BVB.CARTES[selection];
    if (v) { v.hidden = !c; if (c) v.textContent = `Valider ${c.emoji} ${c.nom}`; }
    const tt = $("#bvb-apercu-titre"), vu = (survol || selection) && BVB.CARTES[survol || selection];
    const mes = (moi().cartes || []).map((id) => BVB.CARTES[id]).filter(Boolean);
    if (tt) tt.textContent = [...mes.map((c) => `${c.emoji} ${c.nom}`), vu && !mes.includes(vu) ? `${vu.emoji} ${vu.nom} (aperçu)` : ""].filter(Boolean).join("  ·  ");
  }
  async function valider(id) {
    if (!id || envoiChoix) return;
    envoiChoix = true; BVB.son("choix");
    try { jeu.recevoir(await jeu.appel("choisir", { carte: id })); } catch (err) { $("#erreur-jeu").textContent = err.message; }
    envoiChoix = false;
  }
  document.addEventListener("mouseover", (e) => {
    const b = e.target.closest?.(".bvb-offre [data-choisir]"), id = b ? b.dataset.choisir : null;
    if (id !== survol) { survol = id; majSelection(); }
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("#bvb-valider")) return valider(selection);
    const b = e.target.closest("[data-choisir]"); if (!b) return;
    if (selection === b.dataset.choisir) return valider(selection);   // 2ᵉ clic sur la même carte = valider
    selection = b.dataset.choisir; BVB.son("choix"); majSelection();
  });
  // Bibliothèque des cartes (accueil et salon)
  function renduBiblio() {
    document.querySelectorAll("[data-bvb-biblio]").forEach((el) => {
      el.innerHTML = `<h2>Les cartes</h2><p class="bvb-biblio-aide">Avant chaque combat, chacun choisit 1 pouvoir, 1 passif et 1 amélioration (1 carte parmi 3 à chaque fois).</p>` +
        BVB.TYPES.map((ty, i) => `<h3 style="color:${ty.couleur}">${ty.nom}s</h3><div class="bvb-biblio-grille">${Object.keys(BVB.CARTES).filter((id) => BVB.CARTES[id].type === i).map((id) => carteHTML(id, `data-apercu="${id}" title="Voir en combat"`)).join("")}</div>`).join("");
    });
  }
  // Bibliothèque : clic sur une carte = petite fenêtre avec un vrai combat de démonstration en boucle.
  let demoCarte = null;
  function ouvrirApercu(id) {
    const c = BVB.CARTES[id]; if (!c) return;
    let m = $("#bvb-modale");
    if (!m) {
      m = document.createElement("div"); m.id = "bvb-modale"; m.className = "bvb-modale"; m.hidden = true;
      m.innerHTML = `<div class="bvb-modale-boite" role="dialog" aria-modal="true"><button type="button" class="bvb-modale-fermer" aria-label="Fermer">×</button>` +
        `<canvas id="bvb-modale-canvas" width="420" height="420"></canvas><div id="bvb-modale-carte"></div></div>`;
      document.body.appendChild(m);
      m.addEventListener("click", (e) => { if (e.target === m || e.target.closest(".bvb-modale-fermer")) fermerApercu(); });
    }
    const ty = BVB.TYPES[c.type];
    $("#bvb-modale-carte").innerHTML = `<span class="bvb-modale-type" style="color:${ty.couleur}">${ty.nom}</span><h3>${c.emoji} ${esc(c.nom)}</h3><p>${esc(c.desc)}</p>`;
    m.hidden = false;
    demoCarte = creerDemoCarte(id);
  }
  function fermerApercu() { const m = $("#bvb-modale"); if (m) m.hidden = true; demoCarte = null; }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-apercu]"); if (b) ouvrirApercu(b.dataset.apercu); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && demoCarte) fermerApercu(); });
  renduBiblio();

  function consigne(p, t) {
    if (p.statut === "draft") {
      const reste = Math.max(0, Math.ceil((new Date(p.fin_phase).getTime() - t) / 1000));
      return `Draft des cartes <span class="bvb-secondes${reste <= 5 ? " urgent" : ""}">${reste} s</span>`;
    }
    const m = moi();
    if (p.statut === "placement") {
      const reste = Math.max(0, Math.ceil((new Date(p.fin_phase).getTime() - t) / 1000));
      const attente = p.joueurs.filter((j) => j.id !== m.id && !j.depart).map((j) => esc(j.pseudo));
      const n = nbJoueurs(p);
      const nomZone = n === 4 ? ["en haut à gauche", "en haut à droite", "en bas à gauche", "en bas à droite"][m.place] : n === 3 ? ["à gauche", "au milieu", "à droite"][m.place] : ["à gauche", "à droite"][m.place];
      const txt = m.place == null ? "Les joueurs choisissent leur départ…"
        : m.depart || monDepart ? `✅ Prêt ! ${attente.length ? `En attente de ${attente.join(", ")}…` : ""}`
        : alerte ? `<b>${esc(alerte)}</b>`
        : `Appuie dans <b style="color:${COULEURS[m.place].fond}">ta zone ${COULEURS[m.place].nom.toLowerCase()} (${nomZone})</b>, garde appuyé et tire vers l'arrière pour viser, puis lâche.`;
      return `${txt} <span class="bvb-secondes${reste <= 5 ? " urgent" : ""}">${reste} s</span>`;
    }
    if (p.statut === "combat") {
      const avant = new Date(p.debut).getTime() - t;
      return avant > 0 ? "Prêts…" : "Combat !";
    }
    return "";
  }

  const rayonDe = (cartes = []) => cartes.includes("geante") ? Math.round(RAYON * 1.25) : cartes.includes("mini") ? Math.round(RAYON * 0.75) : RAYON;
  function dessinerBoule(x, y, j, place, pv, flash, mort, R = RAYON, ecr = null) {
    const c = COULEURS[place], ech = (1 + mort * 0.5) * R / RAYON, alpha = 1 - mort;
    if (alpha <= 0) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(ech, ech);
    if (ecr?.f > 0) { const f = Math.sin(ecr.f * Math.PI) * ecr.f; ctx.rotate(ecr.a); ctx.scale(1 - 0.2 * f, 1 + 0.14 * f); ctx.rotate(-ecr.a); }
    ctx.shadowColor = c.lueur; ctx.shadowBlur = 24;
    ctx.fillStyle = c.bord; ctx.beginPath(); ctx.arc(0, 0, RAYON, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    const im = photo(j);
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, RAYON - ANNEAU, 0, Math.PI * 2); ctx.clip();
    if (im) {
      const r = Math.max((RAYON * 2) / im.naturalWidth, (RAYON * 2) / im.naturalHeight);
      ctx.drawImage(im, -im.naturalWidth * r / 2, -im.naturalHeight * r / 2, im.naturalWidth * r, im.naturalHeight * r);
    } else {
      const g = ctx.createRadialGradient(-RAYON * 0.35, -RAYON * 0.4, RAYON * 0.1, 0, 0, RAYON);
      g.addColorStop(0, "#fff"); g.addColorStop(0.2, c.fond); g.addColorStop(1, c.bord);
      ctx.fillStyle = g; ctx.fillRect(-RAYON, -RAYON, RAYON * 2, RAYON * 2);
      ctx.fillStyle = "#fff"; ctx.font = "900 34px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(j?.test ? "🎯" : (j?.pseudo || "?")[0].toUpperCase(), 0, 2);
    }
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.45})`; ctx.fillRect(-RAYON, -RAYON, RAYON * 2, RAYON * 2); }
    ctx.restore();
    if (pv != null) {   // PV dans un petit onglet qui remonte de l'anneau, en bas de la boule (rien ne dépasse du cercle)
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, RAYON, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = c.bord; ctx.beginPath(); ctx.roundRect(-22, RAYON - ANNEAU - 14, 44, 30, [9, 9, 0, 0]); ctx.fill();
      ctx.restore();
      // Chiffre centré pile entre le haut de l'onglet et le bas de la boule (centrage sur le dessin réel des chiffres).
      ctx.fillStyle = "#fff"; ctx.font = "900 17px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      const m = ctx.measureText(String(pv)), milieu = ((RAYON - ANNEAU - 14) + RAYON) / 2;
      ctx.fillText(String(pv), 0, milieu + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    }
    ctx.restore();
  }
  function fleche(x, y, ang, couleur) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = couleur; ctx.fillStyle = couleur; ctx.lineWidth = 6; ctx.setLineDash([10, 9]);
    ctx.beginPath(); ctx.moveTo(RAYON + 6, 0); ctx.lineTo(RAYON + 110, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(RAYON + 128, 0); ctx.lineTo(RAYON + 104, -14); ctx.lineTo(RAYON + 104, 14); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  const fondCache = {};
  function fondArene(px) {   // décor de l'arène, dessiné une seule fois (un peu plus grand pour les secousses)
    if (fondCache[px]) return fondCache[px];
    const c = document.createElement("canvas"), k = px / TAILLE; c.width = c.height = Math.round((TAILLE + 24) * k);
    const g = c.getContext("2d"); g.scale(k, k); g.translate(12, 12);
    const d = g.createLinearGradient(0, 0, 0, TAILLE); d.addColorStop(0, "#1b2758"); d.addColorStop(1, "#10173a");
    g.fillStyle = d; g.fillRect(-12, -12, TAILLE + 24, TAILLE + 24);
    const l = g.createRadialGradient(MILIEU, MILIEU * 0.8, 40, MILIEU, MILIEU, TAILLE * 0.75); l.addColorStop(0, "rgba(90,120,255,.16)"); l.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = l; g.fillRect(0, 0, TAILLE, TAILLE);
    g.strokeStyle = "rgba(140,170,255,.07)"; g.lineWidth = 1;
    for (let x = 40; x < TAILLE; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, TAILLE); g.moveTo(0, x); g.lineTo(TAILLE, x); g.stroke(); }
    const v = g.createRadialGradient(MILIEU, MILIEU, TAILLE * 0.35, MILIEU, MILIEU, TAILLE * 0.75); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,10,.45)");
    g.fillStyle = v; g.fillRect(-12, -12, TAILLE + 24, TAILLE + 24);
    g.strokeStyle = "rgba(120,160,255,.35)"; g.lineWidth = 3; g.strokeRect(1.5, 1.5, TAILLE - 3, TAILLE - 3);
    g.strokeStyle = "rgba(120,160,255,.12)"; g.lineWidth = 10; g.strokeRect(5, 5, TAILLE - 10, TAILLE - 10);
    fondCache[px] = c;
    return c;
  }
  function dessiner(p, t, sDemo = null) {
    const dpr = window.devicePixelRatio || 1, cote = canvas.clientWidth || TAILLE;
    if (canvas.width !== Math.round(cote * dpr)) canvas.width = canvas.height = Math.round(cote * dpr);
    const k = canvas.width / TAILLE;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const s = sDemo || (p.statut === "combat" ? sim : null);
    if (sDemo?.zoom) {   // aperçu zoomé : caméra zoomée qui suit ta bille (sans sortir de l'arène)
      const z = 1.55, b = s.bs[s.p.joueurs[0].place], demi = TAILLE / 2 / z;
      const cx = borne(b.x, demi, TAILLE - demi), cy = borne(b.y, demi, TAILLE - demi);
      s.cam ||= { x: cx, y: cy }; s.cam.x += (cx - s.cam.x) * 0.1; s.cam.y += (cy - s.cam.y) * 0.1;
      ctx.translate(MILIEU, MILIEU); ctx.scale(z, z); ctx.translate(-s.cam.x, -s.cam.y);
    }
    if (s?.secousse > 0.3) { const sc = Math.min(12, s.secousse); ctx.translate((Math.random() - 0.5) * sc, (Math.random() - 0.5) * sc); }
    ctx.drawImage(fondArene(canvas.width), -12, -12, TAILLE + 24, TAILLE + 24);

    const m = moi();
    if (p.statut === "placement") {
      // Les deux zones de départ, séparées au milieu.
      const n = nbJoueurs(p);
      places(p).forEach((place) => {
        const z = zone(place, n), cx = (z.x0 + z.x1) / 2, cy = (z.y0 + z.y1) / 2;
        ctx.fillStyle = COULEURS[place].zone; ctx.fillRect(z.x0 + 3, z.y0 + 3, z.x1 - z.x0 - 6, z.y1 - z.y0 - 6);
        if (m.place === place && !m.depart && !monDepart) {
          ctx.strokeStyle = COULEURS[place].fond; ctx.lineWidth = 4; ctx.setLineDash([14, 10]);
          ctx.strokeRect(z.x0 + 10, z.y0 + 10, z.x1 - z.x0 - 20, z.y1 - z.y0 - 20); ctx.setLineDash([]);
        }
        ctx.fillStyle = "rgba(255,255,255,.65)"; ctx.font = "800 17px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textAlign = "center";
        ctx.fillText(`${joueurPlace(p, place).pseudo || "?"}`, cx, z.y0 + 36);
        const j = joueurPlace(p, place);
        if (place !== m.place && j.depart) { ctx.fillStyle = "#fff"; ctx.font = "800 22px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.fillText("✅ Prêt", cx, cy); }
      });
      // Séparations entre les zones
      ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 4; ctx.setLineDash([16, 12]); ctx.beginPath();
      if (n === 4) { ctx.moveTo(MILIEU, 10); ctx.lineTo(MILIEU, TAILLE - 10); ctx.moveTo(10, MILIEU); ctx.lineTo(TAILLE - 10, MILIEU); }
      else for (let i = 1; i < n; i++) { const x = TAILLE * i / n; ctx.moveTo(x, 10); ctx.lineTo(x, TAILLE - 10); }
      ctx.stroke(); ctx.setLineDash([]);
      // Ma boule : pendant la visée, ou une fois choisie. Celle de l'adversaire reste secrète jusqu'au combat.
      const d = visee ? { x: visee.x, y: visee.y, a: Math.atan2(visee.y - visee.ty, visee.x - visee.tx), tire: Math.hypot(visee.x - visee.tx, visee.y - visee.ty) }
        : (m.depart || monDepart) ? { ...(m.depart || monDepart), tire: 99 } : null;
      if (d && m.place != null) {
        if (visee) { ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(visee.x, visee.y); ctx.lineTo(visee.tx, visee.ty); ctx.stroke(); }
        if (d.tire >= 24) fleche(+d.x, +d.y, +d.a, COULEURS[m.place].fond);
        dessinerBoule(+d.x, +d.y, m, m.place, null, 0, 0, rayonDe(m.cartes));
      }
    } else if (s) {
      const n = s.bs.n || 0, temps = (t % 600000) / 1000, pos = posDe(s);   // petit nombre : les angles énormes cassent le dessin des arcs
      s.fx.dessinerFumee(ctx);
      for (const q of s.bs.pics || []) dessinerPic(q, n, temps);
      for (const b of s.bs) if (vivant(b) && b.attireFin > n) dessinerTrou(s, b, n, temps);
      s.bs.forEach((b, i) => dessinerTrace(s.traces[i], b, COULEURS[i].fond, b.boostFin > n));
      for (const q of s.bs.balles || []) dessinerBombe(q, temps);
      const avant = new Date(p.debut).getTime() - t;
      s.bs.forEach((b, i) => {
        if (vivant(b)) derriere(s, b, i, n, temps);
        dessinerBoule(b.x, b.y, joueurPlace(p, i), i, b.pv, s.flash[i], s.mort[i], b.r, s.ecrase[i]);
        if (vivant(b)) devant(s, b, i, n, temps);
        if (avant > 0) fleche(b.x, b.y, Math.atan2(b.vy, b.vx), COULEURS[i].fond);
      });
      s.fx.dessiner(ctx, pos);
      s.fx.dessinerTextes(ctx);
      if (s.flashEcran > 0) { ctx.fillStyle = `rgba(255,255,255,${s.flashEcran * 0.45})`; ctx.fillRect(0, 0, TAILLE, TAILLE); }
      if (avant > 0 || avant > -700) {
        const go = avant <= 0, frac = go ? -avant / 700 : (avant % 1000) / 1000;
        if (!go) { ctx.fillStyle = "rgba(10,14,34,.35)"; ctx.fillRect(0, 0, TAILLE, TAILLE); }
        const ech = go ? 1 + frac * 0.6 : 1 + 0.9 * Math.pow(frac, 8), txt = go ? "GO !" : String(Math.ceil(avant / 1000));
        ctx.save(); ctx.globalAlpha = go ? 1 - frac : 1; ctx.translate(MILIEU, MILIEU); ctx.scale(ech, ech);
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.font = "900 120px 'Bricolage Grotesque', system-ui, sans-serif";
        ctx.lineWidth = 14; ctx.strokeStyle = "rgba(10,10,30,.8)"; ctx.strokeText(txt, 0, 0);
        ctx.fillStyle = go ? "#ffd23d" : "#fff"; ctx.fillText(txt, 0, 0); ctx.restore();
      }
    }
  }

  // --- Dessins des pouvoirs
  const ease = (e) => { const c = 1.7, x = e - 1; return 1 + (c + 1) * x * x * x + c * x * x; };   // petit dépassement à l'arrivée
  function dessinerPic(q, n, temps) {
    const ang = q.x <= 0 ? 0 : q.x >= TAILLE ? Math.PI : q.y <= 0 ? Math.PI / 2 : -Math.PI / 2, gr = ease(Math.min(1, (n - q.n) * PAS / 0.3));
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(ang); ctx.scale(gr, gr);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.45 + 0.2 * Math.sin(temps * 5 + q.n);
    ctx.drawImage(BVB.halo("#3ee08f"), -30, -50, 100, 100);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    for (const [dy, L, w] of [[-14, 24, 8], [14, 24, 8], [0, 38, 11]]) {
      const g = ctx.createLinearGradient(0, 0, L, 0); g.addColorStop(0, "#0b6b3a"); g.addColorStop(0.6, "#3ee08f"); g.addColorStop(1, "#e4fff0");
      ctx.fillStyle = g; ctx.strokeStyle = COULEURS[q.place].fond; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, dy - w); ctx.lineTo(L, dy * 1.3); ctx.lineTo(0, dy + w); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(2, dy - w * 0.4); ctx.lineTo(L * 0.85, dy * 1.3); ctx.stroke();
    }
    ctx.fillStyle = COULEURS[q.place].bord; ctx.beginPath(); ctx.roundRect(-5, -24, 8, 48, 3); ctx.fill();
    ctx.restore();
  }
  function dessinerTrou(s, b, n, temps) {
    const reste = (b.attireFin - n) * PAS, ecoule = REGLES.trou_noir.duree * PAS - reste, k = Math.min(1, ecoule / 0.3, reste / 0.3), R = b.r;
    ctx.save();
    // liens vers les boules aspirées
    ctx.setLineDash([6, 10]); ctx.lineDashOffset = -temps * 90; ctx.lineWidth = 3;
    for (const o of s.bs) if (o !== b && vivant(o)) { ctx.strokeStyle = `rgba(176,123,255,${0.35 * k})`; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.quadraticCurveTo((o.x + b.x) / 2 + (o.y - b.y) * 0.25, (o.y + b.y) / 2 - (o.x - b.x) * 0.25, b.x, b.y); ctx.stroke(); }
    ctx.setLineDash([]);
    // halo sombre
    const ext = R + 95 * k, g = ctx.createRadialGradient(b.x, b.y, R * 0.8, b.x, b.y, ext);
    g.addColorStop(0, "rgba(4,0,14,.95)"); g.addColorStop(0.55, "rgba(30,6,60,.55)"); g.addColorStop(1, "rgba(30,6,60,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, ext, 0, 6.283); ctx.fill();
    // disque qui tourne
    ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const r = R + (12 + i * 12) * k, deb = temps * (4.2 - i * 0.45) + i * 1.7;
      ctx.strokeStyle = i % 2 ? `rgba(255,106,213,${0.55 * k})` : `rgba(160,110,255,${0.7 * k})`; ctx.lineWidth = 4 - i * 0.4;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, deb, deb + 1.4 + (i % 3) * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x, b.y, r, deb + Math.PI, deb + Math.PI + 0.9); ctx.stroke();
    }
    ctx.strokeStyle = `rgba(255,255,255,${0.8 * k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, R + 5, 0, 6.283); ctx.stroke();
    ctx.restore();
  }
  function dessinerTrace(tr, b, couleur, boost) {
    if (tr.length < 2) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    for (let k = 1; k < tr.length; k++) {
      const f = k / tr.length;
      ctx.strokeStyle = BVB.rgba(boost ? "#ffd23d" : couleur, (boost ? 0.22 : 0.1) * f); ctx.lineWidth = b.r * 1.7 * f;
      ctx.beginPath(); ctx.moveTo(tr[k - 1][0], tr[k - 1][1]); ctx.lineTo(tr[k][0], tr[k][1]); ctx.stroke();
    }
    ctx.restore();
  }
  function dessinerBombe(q, temps) {
    const R = REGLES.canon.rayon + 5, c = COULEURS[q.place], ang = Math.atan2(-q.vy, -q.vx);
    ctx.save(); ctx.translate(q.x, q.y);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.75; ctx.drawImage(BVB.halo(c.fond), -R * 3.2, -R * 3.2, R * 6.4, R * 6.4);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 1, 0, 0, R); g.addColorStop(0, "#8a8fae"); g.addColorStop(0.4, "#2a2d40"); g.addColorStop(1, "#08090f");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill(); ctx.strokeStyle = c.fond; ctx.lineWidth = 2.5; ctx.stroke();
    const mx = Math.cos(ang) * (R + 6), my = Math.sin(ang) * (R + 6);
    ctx.strokeStyle = "#c9a26b"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(Math.cos(ang) * R, Math.sin(ang) * R); ctx.lineTo(mx, my); ctx.stroke();
    ctx.globalCompositeOperation = "lighter"; const t = 8 + Math.random() * 5; ctx.drawImage(BVB.halo("#ffd27a"), mx - t, my - t, t * 2, t * 2);
    ctx.restore();
  }
  const COULEUR_POUVOIR = { pics: "#3ee08f", eclair: "#6fd0ff", canon: "#ffb347", trou_noir: "#b07bff" };
  // Pics de poison : 3 cristaux verts qui tournent autour de la boule (combat et menu).
  function cristauxPics(b, temps) {
    const e = b.r / 70;
    for (let k = 0; k < 3; k++) {
      const an = temps * 0.42 + k * 2.094, x = b.x + Math.cos(an) * (b.r + 4 * e), y = b.y + Math.sin(an) * (b.r + 4 * e);
      ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.scale(e, e);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5; ctx.drawImage(BVB.halo("#3ee08f"), -10, -30, 60, 60); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      const g = ctx.createLinearGradient(0, 0, 30, 0); g.addColorStop(0, "#0b6b3a"); g.addColorStop(0.6, "#3ee08f"); g.addColorStop(1, "#e4fff0");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(30, 0); ctx.lineTo(0, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  // Particules permanentes des cartes, identiques en combat et dans le menu.
  function emettrePassifs(fx, b, dt, temps) {
    const R = Math.random;
    if (a(b, "pics") && R() < 3 * dt) {   // le poison goutte du bout des cristaux
      const an = temps * 0.42 + Math.floor(R() * 3) * 2.094, d = b.r * 1.45;
      fx.point(b.x + Math.cos(an) * d, b.y + Math.sin(an) * d, Math.cos(an) * 25, Math.sin(an) * 25, 0.8, 2.5 * b.r / 70 + 0.8, "#58ff9e");
    }
    if (a(b, "vampire") && R() < 6 * dt) {   // Vampire : des gouttes de sang tombent doucement de la boule
      const an = 0.35 + R() * 2.45;
      fx.point(b.x + Math.cos(an) * b.r * 0.92, b.y + Math.sin(an) * b.r * 0.92, (R() - 0.5) * 12, 20, 1.1, 2 + b.r / 32, "#e0213f", { gravite: 220, frein: 0.99, retrecit: false, coeur: "#ff4a66" });
    }
  }
  function derriere(s, b, i, n, temps) {
    if (a(b, "pics") && vivant(b)) cristauxPics(b, temps);
    const rg = rage(b);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const pulse = 0.5 + 0.5 * Math.sin(temps * 3);
    if (rg > 0) { const t = b.r * (1.7 + rg * 0.08) * (1 + 0.05 * Math.sin(temps * 12)); ctx.globalAlpha = 0.22 + rg * 0.06; ctx.drawImage(BVB.halo("#ff3b2e"), b.x - t, b.y - t, t * 2, t * 2); }
    if (a(b, "carapace")) { const t = b.r * 1.7; ctx.globalAlpha = 0.14 + 0.12 * pulse; ctx.drawImage(BVB.halo("#6ef0dc"), b.x - t, b.y - t, t * 2, t * 2); }
    if (b.poisonFin > n) { const t = b.r * 1.8; ctx.globalAlpha = 0.4 + 0.15 * Math.sin(temps * 8); ctx.drawImage(BVB.halo("#3ee08f"), b.x - t, b.y - t, t * 2, t * 2); }
    if (s.elec[i] > 0) { const t = b.r * 2; ctx.globalAlpha = Math.min(1, s.elec[i] * 2); ctx.drawImage(BVB.halo("#6fd0ff"), b.x - t, b.y - t, t * 2, t * 2); }
    ctx.restore();
    if (a(b, "epines")) {   // couronne d'épines qui tourne avec la boule
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(s.rot[i]);
      for (let k = 0; k < 12; k++) {
        ctx.rotate(Math.PI / 6);
        ctx.fillStyle = "rgba(240,240,248,.9)"; ctx.strokeStyle = COULEURS[i].bord; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(b.r - 3, -5); ctx.lineTo(b.r + 8.5, 0); ctx.lineTo(b.r - 3, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }
  // Tourne un angle vers un autre par le plus court chemin.
  function tourner(de, vers, f) { let d = vers - de; d = Math.atan2(Math.sin(d), Math.cos(d)); return de + d * Math.min(1, f); }
  function dessinerCanon(b, ang, recul, place) {
    if (BVB.styleCanon) return CANONS[BVB.styleCanon](b, ang, recul, place);
    const c = COULEURS[place], L = CANON_LONG, rc = recul > 0 ? Math.sin(recul * Math.PI) * 8 : 0;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
    const x0 = b.r - 6 - rc, x1 = b.r + L - rc;
    // fût de canon : plus large au pied qu'à la bouche, métal sombre avec reflet
    const g = ctx.createLinearGradient(0, -13, 0, 13); g.addColorStop(0, "#b8bdd8"); g.addColorStop(0.3, "#4a4f6c"); g.addColorStop(0.75, "#1c1f33"); g.addColorStop(1, "#0d0e1a");
    ctx.fillStyle = g; ctx.strokeStyle = "#07080f"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, -13); ctx.lineTo(x1 - 6, -9); ctx.lineTo(x1 - 6, 9); ctx.lineTo(x0, 13); ctx.closePath(); ctx.fill(); ctx.stroke();
    // anneaux de renfort
    ctx.fillStyle = "#2b2f48";
    for (const f of [0.35, 0.65]) { const x = x0 + (x1 - x0) * f, h = 13 - 4 * f + 1.5; ctx.beginPath(); ctx.roundRect(x - 2.5, -h, 5, h * 2, 2); ctx.fill(); ctx.stroke(); }
    // bouche à la couleur du joueur
    ctx.fillStyle = c.fond; ctx.beginPath(); ctx.roundRect(x1 - 8, -12, 10, 24, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#04050a"; ctx.beginPath(); ctx.ellipse(x1 + 1, 0, 3, 7, 0, 0, 6.283); ctx.fill();
    // pivot sur le bord de la boule
    ctx.fillStyle = c.bord; ctx.beginPath(); ctx.arc(b.r - 6, 0, 14, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#c9cde4"; ctx.beginPath(); ctx.arc(b.r - 6, 0, 4.5, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  // Variantes de design du canon (essai : BVB.styleCanon = 1 à 5)
  const metal = (y0, y1, clair, sombre) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, clair); g.addColorStop(0.35, sombre); g.addColorStop(1, "#08090f"); return g; };
  const CANONS = {
    1(b, ang, recul, place) {   // Tourelle néon : socle rond + double canon fin, bouts lumineux
      const c = COULEURS[place], rc = Math.sin(Math.min(1, recul) * Math.PI) * 6, x0 = b.r - 4 - rc, x1 = b.r + 32 - rc;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.strokeStyle = "#07080f"; ctx.lineWidth = 1.8;
      for (const y of [-6, 6]) { ctx.fillStyle = metal(y - 3.5, y + 3.5, "#e6e9ff", "#5a6080"); ctx.beginPath(); ctx.roundRect(x0, y - 3.5, x1 - x0, 7, 3); ctx.fill(); ctx.stroke(); }
      ctx.globalCompositeOperation = "lighter"; for (const y of [-6, 6]) ctx.drawImage(BVB.halo(c.fond), x1 - 9, y - 9, 18, 18); ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = c.fond; for (const y of [-6, 6]) { ctx.beginPath(); ctx.arc(x1, y, 2.5, 0, 6.283); ctx.fill(); }
      const g = ctx.createRadialGradient(b.r - 9, -5, 2, b.r - 6, 0, 15); g.addColorStop(0, "#ffffff"); g.addColorStop(0.3, c.fond); g.addColorStop(1, c.bord);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.r - 6, 0, 15, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.restore();
    },
    2(b, ang, recul, place) {   // Canon pirate : fonte noire, bouche évasée, affût en bois
      const rc = Math.sin(Math.min(1, recul) * Math.PI) * 8, x0 = b.r - 8 - rc, x1 = b.r + 30 - rc;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.strokeStyle = "#050507"; ctx.lineWidth = 2;
      ctx.fillStyle = "#8a5a2b"; ctx.beginPath(); ctx.roundRect(b.r - 16, -15, 22, 30, 4); ctx.fill(); ctx.stroke();   // affût
      ctx.fillStyle = "#5e3a17"; ctx.beginPath(); ctx.arc(b.r - 6, 0, 7, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = metal(-12, 12, "#6b6f80", "#22242e");
      ctx.beginPath(); ctx.moveTo(x0, -11); ctx.quadraticCurveTo(x0 - 7, 0, x0, 11); ctx.lineTo(x1 - 8, 7); ctx.lineTo(x1, 11); ctx.lineTo(x1, -11); ctx.lineTo(x1 - 8, -7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#3a3d4a"; ctx.beginPath(); ctx.roundRect(x0 + 10, -10, 4, 20, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#020203"; ctx.beginPath(); ctx.ellipse(x1 + 0.5, 0, 3, 8, 0, 0, 6.283); ctx.fill();
      ctx.restore();
    },
    3(b, ang, recul, place) {   // Bazooka : gros tube, bande de danger, viseur
      const c = COULEURS[place], rc = Math.sin(Math.min(1, recul) * Math.PI) * 9, x0 = b.r - 14 - rc, x1 = b.r + 30 - rc;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.strokeStyle = "#07080f"; ctx.lineWidth = 2;
      ctx.fillStyle = "#3b3f2a"; ctx.beginPath(); ctx.roundRect(x0 + 12, -19, 12, 8, 2); ctx.fill(); ctx.stroke();   // viseur
      ctx.fillStyle = "#9fe8ff"; ctx.fillRect(x0 + 21, -17.5, 2.5, 5);
      ctx.fillStyle = metal(-11, 11, "#a3ad77", "#4b5530"); ctx.beginPath(); ctx.roundRect(x0, -11, x1 - x0, 22, 6); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.rect(x1 - 14, -11, 8, 22); ctx.clip();
      for (let k = -14; k < 14; k += 6) { ctx.fillStyle = (k / 6) % 2 ? "#ffd23d" : "#16161c"; ctx.beginPath(); ctx.moveTo(x1 - 14, k); ctx.lineTo(x1 - 6, k + 4); ctx.lineTo(x1 - 6, k + 7); ctx.lineTo(x1 - 14, k + 3); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = c.fond; ctx.beginPath(); ctx.roundRect(x1 - 4, -12.5, 6, 25, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#04050a"; ctx.beginPath(); ctx.ellipse(x1 + 1.5, 0, 3, 8.5, 0, 0, 6.283); ctx.fill();
      ctx.restore();
    },
    4(b, ang, recul, place) {   // Canon jouet : arrondi, brillant, couleur du joueur, bouche dorée
      const c = COULEURS[place], rc = Math.sin(Math.min(1, recul) * Math.PI) * 7, x0 = b.r - 8 - rc, x1 = b.r + 28 - rc, f = 1 + Math.sin(Math.min(1, recul) * Math.PI) * 0.15;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.strokeStyle = "rgba(10,10,30,.7)"; ctx.lineWidth = 2.5;
      const g = ctx.createLinearGradient(0, -13, 0, 13); g.addColorStop(0, "#ffffff"); g.addColorStop(0.25, c.fond); g.addColorStop(1, c.bord);
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x0, -12 * f, x1 - x0, 24 * f, 12); ctx.fill(); ctx.stroke();
      const o = ctx.createLinearGradient(0, -15, 0, 15); o.addColorStop(0, "#fff6c8"); o.addColorStop(0.4, "#ffc83d"); o.addColorStop(1, "#b07800");
      ctx.fillStyle = o; ctx.beginPath(); ctx.roundRect(x1 - 6, -15 * f, 11, 30 * f, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#1a1030"; ctx.beginPath(); ctx.ellipse(x1 + 2, 0, 3, 8 * f, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.roundRect(x0 + 6, -9 * f, (x1 - x0) * 0.55, 3.5, 2); ctx.fill();
      ctx.restore();
    },
    5(b, ang, recul, place) {   // Mini-tank : dôme blindé posé sur la boule + long canon fin
      const c = COULEURS[place], rc = Math.sin(Math.min(1, recul) * Math.PI) * 7, x1 = b.r + 36 - rc;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.strokeStyle = "#07080f"; ctx.lineWidth = 1.8;
      ctx.fillStyle = metal(-4.5, 4.5, "#c9cde4", "#4a4f6c"); ctx.beginPath(); ctx.roundRect(b.r - 6 - rc, -4.5, x1 - b.r + 6, 9, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#2b2f48"; ctx.beginPath(); ctx.roundRect(x1 - 9, -6.5, 10, 13, 2); ctx.fill(); ctx.stroke();
      const g = ctx.createLinearGradient(0, -18, 0, 18); g.addColorStop(0, "#d5d9ee"); g.addColorStop(0.35, "#6a7090"); g.addColorStop(1, "#22253a");
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(b.r - 10, 0, 13, 18, 0, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.fond; ctx.beginPath(); ctx.arc(b.r - 3, 0, 3.5, 0, 6.283); ctx.fill();
      ctx.restore();
    },
  };
  function devant(s, b, i, n, temps) {
    if (a(b, "canon") && vivant(b) && s.canonAng) dessinerCanon(b, s.canonAng[i], s.recul[i], i);
    ctx.save();
    if (b.poisonFin > n) {
      ctx.fillStyle = `rgba(62,224,143,${0.34 + 0.12 * Math.sin(temps * 8)})`; ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 2, 0, 6.283); ctx.fill();
      ctx.strokeStyle = "#58ff9e"; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); ctx.lineDashOffset = -temps * 30; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 4, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "20px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("☠️", b.x + b.r * 0.72, b.y - b.r * 0.72);
    }
    if (a(b, "carapace")) {   // bouclier hexagonal, qui brille doucement et s'allume quand il encaisse
      const f = Math.max(s.bouclier[i], 0.4 + 0.25 * (0.5 + 0.5 * Math.sin(temps * 3)));
      ctx.strokeStyle = `rgba(110,240,220,${0.32 + 0.5 * f})`; ctx.lineWidth = 2.2 + f * 2;
      ctx.beginPath(); for (let k = 0; k <= 6; k++) { const an = k * Math.PI / 3 + Math.PI / 6, r = b.r + 6 + f * 4; ctx[k ? "lineTo" : "moveTo"](b.x + Math.cos(an) * r, b.y + Math.sin(an) * r); } ctx.stroke();
      if (f > 0) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = f * 0.35; const t = b.r * 1.9; ctx.drawImage(BVB.halo("#6ef0dc"), b.x - t, b.y - t, t * 2, t * 2); }
    }
    ctx.restore();
    // Jauge de chargement du pouvoir autour de la boule
    const id = b.cartes.find((c) => COULEUR_POUVOIR[c]), pr = id ? progres(b, n) : null;
    if (pr != null) {
      const col = COULEUR_POUVOIR[id], r = b.r + (a(b, "carapace") ? 12 : 8);
      ctx.save(); ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.globalAlpha = pr >= 1 ? 0.6 + 0.4 * Math.sin(temps * 12) : 0.9;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, -Math.PI / 2, -Math.PI / 2 + pr * 6.283); ctx.stroke();
      ctx.restore();
    }
  }

  // Vitrine du draft : ta bille en grand, immobile, avec l'effet de chaque carte (celles choisies + celle regardée).
  const VT = 380, VC = VT / 2;   // la vitrine a ses propres unités : 320 × 320, bille au centre
  let vitrine = null;
  function majVitrine(dt) {
    const cv = $("#bvb-apercu"), m = moi();
    if (!cv || m.place == null || !cv.offsetParent) return;
    const mes = (m.cartes || []).slice(0, 3), vu = survol || selection;
    const cartes = vu && mes.length < 3 && !mes.includes(vu) ? [...mes, vu] : mes, cle = `${m.id}:${cartes.join(",")}`;
    const pl = m.place;
    if (!vitrine || vitrine.cle !== cle) vitrine = { cle, t: 0, n: 0, fx: BVB.effets(), bombes: [], minuteurs: {},
      elec: [0, 0, 0, 0], rot: [0, 0, 0, 0], bouclier: [0, 0, 0, 0], flash: 0 };
    const v = vitrine, fx = v.fx, R = Math.round(rayonDe(cartes) * 1.45), cx = VC, cy = VC, R0 = Math.random;
    v.t += dt; v.n = Math.floor(v.t / PAS);
    const a1 = (id) => cartes.includes(id);
    const chaque = (cle2, sec, f) => { v.minuteurs[cle2] ??= sec * 0.35; v.minuteurs[cle2] -= dt; if (v.minuteurs[cle2] <= 0) { v.minuteurs[cle2] = sec; f(); } };
    const bord = (ang, d = 0) => [cx + Math.cos(ang) * (R + d), cy + Math.sin(ang) * (R + d)];
    // Fausse boule pour réutiliser les dessins du combat (Rage visible : on fait comme si elle avait perdu des PV).
    const tous = a1("eclair") ? REGLES.eclair.tous : a1("canon") ? REGLES.canon.tous : a1("trou_noir") ? REGLES.trou_noir.tous : REGLES.pics.tous;
    const b = { x: cx, y: cy, r: R, cartes, pv: 45, pvmax: 100, vx: 1, vy: -0.4, poisonFin: -1, picsPret: false,
      prochain: v.n + (tous - (v.n % tous)), attireFin: a1("trou_noir") ? v.n + REGLES.trou_noir.duree / 2 : -1, boostFin: -1 };
    v.rot[pl] += dt * 0.6;
    // --- effets qui tournent en boucle
    if (a1("trou_noir") && R0() < 70 * dt) fx.spirale(0, R0() * 6.28, R + 60 + R0() * 70, 2.5, ["#b07bff", "#ff6ad5", "#7a5cff", "#ffffff"][Math.floor(R0() * 4)]);
    if (a1("eclair")) {
      if (R0() < 14 * dt) { const a = R0() * 6.28; fx.eclair(bord(a, -4), bord(a + 0.7, 14), "#9fe0ff", 0.09); }
      chaque("eclair", 1.8, () => { const a = R0() * 6.28; fx.eclair(bord(a), [cx + Math.cos(a) * 180, cy + Math.sin(a) * 180], "#6fd0ff", 0.3); v.flash = 0.5; });
    }
    v.canonAng ??= [0, 0, 0, 0]; v.recul ??= [0, 0, 0, 0]; v.vise ??= -0.6;
    v.recul[pl] = Math.max(0, v.recul[pl] - dt * 5);
    v.canonAng[pl] = tourner(v.canonAng[pl], v.vise, dt * 6);
    if (a1("canon")) chaque("canon", 1.5, () => {
      const a = v.canonAng[pl], [x, y] = bord(a, CANON_LONG);
      v.bombes.push({ x, y, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, place: pl });
      fx.tir(x, y, Math.cos(a), Math.sin(a), COULEURS[pl].fond); v.recul[pl] = 1;
      v.vise = a + 1.3 + R0() * 2.2;   // vise une autre direction pour le prochain tir
    });
    for (const q of v.bombes) {
      q.x += q.vx * dt; q.y += q.vy * dt;
      const ux = q.vx / 230, uy = q.vy / 230; fx.feu(q.x - ux * 14, q.y - uy * 14, -ux * 40, -uy * 40, 0.2, 5);
      if (Math.hypot(q.x - cx, q.y - cy) > 165) { fx.explosion(q.x, q.y, 0.45); q.fin = true; }
    }
    v.bombes = v.bombes.filter((q) => !q.fin);
    emettrePassifs(fx, b, dt, performance.now() / 1000 % 600);
    if (a1("carapace")) chaque("carapace", 2.2, () => { v.bouclier[pl] = 1; });
    v.bouclier[pl] = Math.max(0, v.bouclier[pl] - dt * 2.5);
    if (a1("rage")) { const rg = rage(b); if (R0() < (4 + rg * 4) * dt) { const a = R0() * 6.28; fx.feu(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9, (R0() - 0.5) * 35, -45, 0.4, 7 + rg * 1.8, ["#ffe066", "#ff7a2e", "#ff2e2e", "#6a0010"]); } }   // mêmes flammes qu'en combat
    if (a1("turbo") && R0() < 40 * dt) { const a = Math.PI * 0.8 + (R0() - 0.5) * 0.5; const [x, y] = bord(a, -6); fx.feu(x, y, Math.cos(a) * 120, Math.sin(a) * 120, 0.32, 12, ["#ffffff", "#9fe8ff", "#3fa9ff", "#2a3cff"]); }
    if (a1("rebond")) chaque("rebond", 1.7, () => { fx.anneau(cx, cy, R, R + 50, 0.4, 4, "#ffc83d"); for (let k = 0; k < 10; k++) { const a = R0() * 6.28; const [x, y] = bord(a, 2); fx.trait(x, y, Math.cos(a) * 300, Math.sin(a) * 300, 0.25, 2.5, "#ffe066"); } });
    fx.maj(dt, () => [cx, cy, R]);
    v.flash = Math.max(0, v.flash - dt * 3);
    // --- dessin (fond transparent)
    const dpr = window.devicePixelRatio || 1, cote = cv.clientWidth || 280;
    if (cv.width !== Math.round(cote * dpr)) cv.width = cv.height = Math.round(cote * dpr);
    const c2 = cv.getContext("2d"), k = cv.width / VT;
    canvas = cv; ctx = c2;
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(k, 0, 0, k, 0, 0);
      const temps = performance.now() / 1000 % 600, s = { bs: [b], elec: v.elec, rot: v.rot, bouclier: v.bouclier, canonAng: v.canonAng, recul: v.recul };
      fx.dessinerFumee(ctx);
      if (a1("trou_noir")) dessinerTrou(s, b, v.n, temps);
      for (const q of v.bombes) dessinerBombe(q, temps);
      derriere(s, b, pl, v.n, temps);
      if (a1("turbo") || a1("rebond")) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35; const t2 = R * 1.6; ctx.drawImage(BVB.halo(a1("rebond") ? "#ffd23d" : "#3fa9ff"), cx - t2, cy - t2, t2 * 2, t2 * 2); ctx.restore(); }
      dessinerBoule(cx, cy, m, pl, null, v.flash * 0.4, 0, R);
      devant(s, b, pl, v.n, temps);
      fx.dessiner(ctx, () => [cx, cy, R]);
    } finally { canvas = canvasJeu; ctx = ctxJeu; }
  }
  function creerDemoCarte(id) {
    const j = jeu.partie ? moi() : {}, me = { ...(jeu.moi || {}), ...j };
    const p = { statut: "combat", debut: new Date(0).toISOString(), joueurs: [
      { id: me.id || "toi", pseudo: me.pseudo || "Toi", avatar: me.avatar, place: 0, cartes: [id], depart: { x: 170, y: 430, dx: 0.8, dy: -0.6 } },
      { id: "c1", pseudo: "Cible", test: true, place: 1, cartes: [], depart: { x: 470, y: 200, dx: -0.55, dy: 0.83 } },
      { id: "c2", pseudo: "Cible", test: true, place: 2, cartes: [], depart: { x: 480, y: 500, dx: -0.7, dy: -0.7 } },
    ] };
    const bs = departs(p);
    for (const b of bs) if (b.prochain !== Infinity) b.prochain = Math.min(b.prochain, S(0.6));   // le pouvoir part vite pour qu'on le voie
    if (id === "rage") bs[0].pv = 40;   // la Rage ne se voit que quand on a perdu des PV
    return { id, p, bs, n: 0, t: 0, fini: false, muet: true, fx: BVB.effets(), secousse: 0, flashEcran: 0,
      flash: bs.map(() => 0), mort: bs.map(() => 0), traces: bs.map(() => []), ecrase: bs.map(() => ({ f: 0, a: 0 })), rot: bs.map(() => 0), elec: bs.map(() => 0), bouclier: bs.map(() => 0) };
  }
  function majDemoCarte(dt) {
    const cv = $("#bvb-modale-canvas");
    if (!demoCarte || !cv) return;
    if (demoCarte.t > 10) demoCarte = creerDemoCarte(demoCarte.id);   // rejoue en boucle
    const s = demoCarte;
    s.t += dt;
    const cible = Math.floor(s.t / PAS);
    while (s.n < cible) {
      const ev = pas(s.bs); s.n++;
      ev.forEach((e) => { if (e.quoi !== "mort") effet(s, e); });
      s.bs.forEach((b, i) => { if (b.pv < (i === 0 && s.id === "rage" ? 15 : 30)) b.pv = i === 0 && s.id === "rage" ? 40 : 100; });   // personne ne meurt dans la démo
    }
    emettre(s, dt);
    s.fx.maj(dt, posDe(s));
    s.flash = s.flash.map((f) => Math.max(0, f - dt * 4));
    s.secousse = Math.max(0, s.secousse * Math.pow(0.004, dt) - dt * 4) * 0.6;
    canvas = cv; ctx = cv.getContext("2d");
    try { dessiner(s.p, performance.now(), s); } finally { canvas = canvasJeu; ctx = ctxJeu; }
  }
  const posDe = (s) => (place) => { const b = s.bs[place]; return b ? [b.x, b.y, b.r] : null; };
  let dernier = performance.now();
  function boucle(now) {
    const dt = Math.min(0.05, (now - dernier) / 1000); dernier = now;
    majDemoCarte(dt);
    const p = jeu.partie;
    if (p && p.statut === "draft") { jeu.poser("#bvb-consigne", consigne(p, jeu.maintenant())); majVitrine(dt); } else vitrine = null;
    if (p && (p.statut === "placement" || p.statut === "combat")) {
      const t = jeu.maintenant();
      if (p.statut === "combat") {
        const s = preparerSim(p);
        avancerSim(p, t);
        emettre(s, dt);
        s.fx.maj(dt, posDe(s));
        s.flash = s.flash.map((f) => Math.max(0, f - dt * 4));
        s.mort = s.bs.map((b, i) => b.pv <= 0 ? Math.min(1, s.mort[i] + dt * 5) : 0);
        s.secousse = Math.max(0, s.secousse * Math.pow(0.004, dt) - dt * 4);
        // Compte à rebours : un bip par seconde, puis « GO ! »
        const avant = new Date(p.debut).getTime() - t, c = avant > 0 ? Math.ceil(avant / 1000) : 0;
        if (s.compte !== null && c !== s.compte) {
          if (c > 0) BVB.son("bip");
          else { BVB.son("go"); s.fx.anneau(MILIEU, MILIEU, 20, 420, 0.6, 10, "#ffffff"); s.flashEcran = 0.35; }
        }
        if (s.compte === null && avant < -800) s.compte = 0; else s.compte = c;
        if (s.fini && !s.fete) {   // fin du combat : confettis pour le gagnant
          s.fete = true;
          const vivants = s.bs.filter(vivant), g = vivants.length === 1 ? vivants[0] : null, mp = moi().place;
          setTimeout(() => {
            if (g) for (let k = 0; k < 90; k++) s.fx.confetti(g.x, g.y);
            BVB.son(mp == null || (g && g.place === mp) ? "victoire" : "defaite");
          }, 450);
        }
        majBarres(p, s.bs.map((b) => b.pv), s.bs.map((b) => b.pvmax));
      }
      jeu.poser("#bvb-consigne", consigne(p, t));
      dessiner(p, t);
    }
    requestAnimationFrame(boucle);
  }
  requestAnimationFrame(boucle);

  // Barre de son : bouton pour couper, curseur pour le volume (retenus d'une visite à l'autre)
  const boutonSon = $("#bvb-son"), curseur = $("#bvb-volume");
  const majBoutonSon = () => {
    const on = BVB.sonActif(), v = BVB.volume();
    boutonSon.textContent = !on ? "🔇" : v < 0.4 ? "🔈" : v < 0.75 ? "🔉" : "🔊";
    boutonSon.title = on ? "Couper le son" : "Remettre le son";
    curseur.value = on ? Math.round(v * 100) : 0;
    curseur.style.setProperty("--v", `${curseur.value}%`);
  };
  boutonSon?.addEventListener("click", () => {
    if (!BVB.sonActif() && BVB.volume() === 0) BVB.reglerVolume(0.6); else BVB.basculerSon();
    majBoutonSon(); BVB.son("choc", 0.8);
  });
  curseur?.addEventListener("input", () => { BVB.reglerVolume(curseur.value / 100); majBoutonSon(); });
  curseur?.addEventListener("change", () => BVB.son("choc", 0.8));   // petit son pour entendre le niveau
  if (boutonSon && curseur) majBoutonSon();

  function tic() { /* l'affichage se fait dans la boucle d'animation */ }

  // ------------------------------------------------------------ Fin
  function renduFin(p) {
    const m = moi(), g = p.joueurs.find((j) => j.id === p.gagnant), pv = p.resultat?.pv || [];
    $("#fin-titre").textContent = !g ? "Égalité !" : g.id === jeu.moi.id ? "Victoire ! 🏆" : `${g.pseudo} gagne !`;
    $("#fin-detail").textContent = !g ? "Les dernières boules tombent en même temps." : `Il lui reste ${pv[g.place] ?? "?"} PV.`;
    jeu.poser("#fin-duel", places(p).map((place) => {
      const j = joueurPlace(p, place);
      return `<div class="bvb-siege${j.id === p.gagnant ? " gagnant" : ""}" data-place="${place}">${pastille(j, place)}<b>${esc(j.pseudo || "?")}</b><small>${pv[place] ?? 0} PV</small>${petitesCartes(j.cartes)}</div>`;
    }).join(`<span class="vs">VS</span>`));
    $("#rejouer").style.display = p.hote === jeu.moi.id && m.place != null ? "" : "none";
  }

  // Tests hors ligne : BG.ballVsBall.apercu(joueur, partie) ; BG.ballVsBall.simuler(partie) = résultat du combat.
  BG.ballVsBall = {
    apercu(joueur, partie) { jeu.moi = joueur; jeu.recevoir(partie); },
    // Liste des événements d'un combat (pour les captures d'écran de test) et position des boules à un instant donné.
    evenements(p, sec = 30) { const bs = departs(p), out = []; for (let n = 1; n <= sec * 240 && !termine(bs); n++) for (const e of pas(bs)) out.push({ t: n * PAS, ...e }); return out; },
    etat(p, sec) { const bs = departs(p); for (let n = 1; n <= sec * 240 && !termine(bs); n++) pas(bs); return bs.map((b) => ({ x: b.x, y: b.y, pv: b.pv, r: b.r })); },
    sim: () => sim,
    simuler(p) { const bs = departs(p); let n = 0; while (n < 240 * 600 && !termine(bs)) { pas(bs); n++; } return { pv: bs.map((b) => b.pv), secondes: n * PAS }; },
  };
})();
