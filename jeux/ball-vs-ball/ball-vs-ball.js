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
    canon: { tous: S(2), degats: 6, vitesse: 640, rayon: 8, vie: S(3.5), rebonds: 2 },
    trou_noir: { tous: S(7), duree: S(2.5), force: 1500, bonus: 4 },
  };
  const a = (b, id) => b.cartes.includes(id);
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
        if (a(b, "rebond")) b.boostFin = n + S(1);
        if (b.picsPret) {
          b.picsPret = false; b.prochain = n + REGLES.pics.tous;
          bs.pics.push({ x: mur.x, y: mur.y, place: b.place, n });
          const miens = bs.pics.filter((q) => q.place === b.place);
          if (miens.length > REGLES.pics.max) bs.pics.splice(bs.pics.indexOf(miens[0]), 1);
          ev.push({ quoi: "pic", x: mur.x, y: mur.y });
        }
      }
    }
    // 3. Pouvoirs prêts
    for (const b of bs) {
      if (!vivant(b) || n < b.prochain) continue;
      if (a(b, "pics")) { b.picsPret = true; b.prochain = Infinity; }   // posé au prochain mur
      else if (a(b, "eclair")) {
        b.prochain = n + REGLES.eclair.tous;
        const proche = (de, sauf) => bs.filter((x) => vivant(x) && x !== b && !sauf.includes(x))
          .sort((u, v) => ((u.x - de.x) ** 2 + (u.y - de.y) ** 2) - ((v.x - de.x) ** 2 + (v.y - de.y) ** 2) || u.place - v.place)[0];
        const c1 = proche(b, []);
        if (c1) {
          ev.push({ quoi: "eclair", de: [b.x, b.y], a: [c1.x, c1.y], place: b.place });
          blesser(bs, c1, REGLES.eclair.degats, "attaque", ev);
          const c2 = proche(c1, [c1]);
          if (c2) { ev.push({ quoi: "eclair", de: [c1.x, c1.y], a: [c2.x, c2.y], place: b.place }); blesser(bs, c2, REGLES.eclair.rebond, "attaque", ev); }
        }
      } else if (a(b, "canon")) {
        b.prochain = n + REGLES.canon.tous;
        const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, dx = b.vx / v, dy = b.vy / v;
        bs.balles.push({ x: b.x + dx * (b.r + 10), y: b.y + dy * (b.r + 10), vx: dx * REGLES.canon.vitesse, vy: dy * REGLES.canon.vitesse, place: b.place, rebonds: 0, fin: n + REGLES.canon.vie });
        ev.push({ quoi: "tir", place: b.place });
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
        if (dx * dx + dy * dy < (b.r + rq) ** 2) { blesser(bs, b, REGLES.canon.degats, "attaque", ev); q.fin = 0; }
      }
    }
    bs.balles = bs.balles.filter((q) => q.fin > n);
    // 5. Pics et poison
    for (const q of bs.pics) for (const b of bs) {
      if (b.place === q.place || !vivant(b)) continue;
      const dx = b.x - q.x, dy = b.y - q.y;
      if (dx * dx + dy * dy < (b.r + REGLES.pics.rayon) ** 2) {
        if (b.poisonFin <= n) b.poisonDebut = n;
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
      const bonus = (b) => (a(b, "epines") ? 3 : 0) + rage(b) + (b.attireFin > n ? REGLES.trou_noir.bonus : 0);   // Trou noir actif : +4 aux chocs
      const versW = DEGATS + bonus(u), versU = DEGATS + bonus(w);
      ev.push({ quoi: "choc", x: (u.x + w.x) / 2, y: (u.y + w.y) / 2 });
      blesser(bs, w, versW, "choc", ev); blesser(bs, u, versU, "choc", ev);
      for (const b of [u, w]) if (a(b, "vampire") && vivant(b)) { const avant = b.pv; b.pv = Math.min(b.pvmax, b.pv + 3); if (b.pv > avant) ev.push({ quoi: "soin", place: b.place, montant: b.pv - avant, x: b.x, y: b.y }); }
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
    sim = { cle, bs, n: 0, fini: false, envoye: false, textes: [], etincelles: [], eclairs: [], secousse: 0, flash: bs.map(() => 0), mort: bs.map(() => 0) };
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
    if (e.quoi === "degats") {
      s.flash[e.place] = 1;
      s.textes.push({ x: e.x + (e.type === "poison" ? 18 : 0), y: e.y - s.bs[e.place].r - 8, txt: `−${e.montant}`, couleur: e.type === "poison" ? "#3ee08f" : COULEURS[e.place].fond, vie: 0.9 });
    } else if (e.quoi === "soin") {
      s.textes.push({ x: e.x - 18, y: e.y - s.bs[e.place].r - 8, txt: `+${e.montant}`, couleur: "#3ee08f", vie: 0.8 });
    } else if (e.quoi === "choc") {
      for (let k = 0; k < 14; k++) { const ang = (k / 14) * Math.PI * 2, v = 160 + (k % 3) * 80; s.etincelles.push({ x: e.x, y: e.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vie: 0.4 }); }
      s.secousse = 6; BG.son?.(230, 0.07, "square", 0.04);
    } else if (e.quoi === "eclair") {
      s.eclairs.push({ ...e, vie: 0.3 }); BG.son?.(880, 0.06, "sawtooth", 0.03);
    } else if (e.quoi === "tir") BG.son?.(420, 0.05, "triangle", 0.03);
    else if (e.quoi === "trou") BG.son?.(110, 0.3, "sine", 0.05);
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
  const canvas = $("#bvb-canvas"), ctx = canvas.getContext("2d");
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
    if (p.statut === "placement") { sim = null; if (moi().depart) monDepart = null; majBarres(p); }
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
  let envoiChoix = false;
  function renduDraft(p) {
    const m = moi(), mes = m.cartes || [], tour = mes.length;
    const autres = p.joueurs.filter((j) => j.id !== m.id).map((j) => `<span>${pastille(j, j.place)} ${esc(j.pseudo)} · ${(j.cartes || []).length >= 3 ? "✅" : `${(j.cartes || []).length}/3`}</span>`).join("");
    jeu.poser("#bvb-draft", m.place == null ? `<p>Les joueurs choisissent leurs cartes…</p>` :
      (tour < 3
        ? `<h2>Tour ${tour + 1} / 3 · Choisis ${BVB.TYPES[tour].choix}</h2><div class="bvb-offre">${(m.offre || []).map((id) => carteHTML(id, `data-choisir="${id}"`)).join("")}</div>`
        : `<h2>✅ Tes 3 cartes sont prêtes</h2><p class="bvb-attente">En attente des autres joueurs…</p>`) +
      `<div class="bvb-mes-cartes">${[0, 1, 2].map((i) => mes[i] ? carteHTML(mes[i], "disabled") : `<div class="bvb-carte vide"><span>${BVB.TYPES[i].nom}</span></div>`).join("")}</div>` +
      `<div class="bvb-autres">${autres}</div>`);
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-choisir]"); if (!b || envoiChoix) return;
    envoiChoix = true;
    try { jeu.recevoir(await jeu.appel("choisir", { carte: b.dataset.choisir })); } catch (err) { $("#erreur-jeu").textContent = err.message; }
    envoiChoix = false;
  });
  // Bibliothèque des cartes (accueil et salon)
  function renduBiblio() {
    document.querySelectorAll("[data-bvb-biblio]").forEach((el) => {
      el.innerHTML = `<h2>Les cartes</h2><p class="bvb-biblio-aide">Avant chaque combat, chacun choisit 1 pouvoir, 1 passif et 1 amélioration (1 carte parmi 3 à chaque fois).</p>` +
        BVB.TYPES.map((ty, i) => `<h3 style="color:${ty.couleur}">${ty.nom}s</h3><div class="bvb-biblio-grille">${Object.keys(BVB.CARTES).filter((id) => BVB.CARTES[id].type === i).map((id) => carteHTML(id, "disabled")).join("")}</div>`).join("");
    });
  }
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
  function dessinerBoule(x, y, j, place, pv, flash, mort, R = RAYON) {
    const c = COULEURS[place], ech = (1 - mort * 0.6) * R / RAYON, alpha = 1 - mort;
    if (alpha <= 0) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(ech, ech);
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
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.7})`; ctx.fillRect(-RAYON, -RAYON, RAYON * 2, RAYON * 2); }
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

  function dessiner(p, t) {
    const dpr = window.devicePixelRatio || 1, cote = canvas.clientWidth || TAILLE;
    if (canvas.width !== Math.round(cote * dpr)) canvas.width = canvas.height = Math.round(cote * dpr);
    const k = canvas.width / TAILLE;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const s = p.statut === "combat" ? sim : null;
    if (s?.secousse > 0) ctx.translate((Math.random() - 0.5) * s.secousse, (Math.random() - 0.5) * s.secousse);
    const g = ctx.createLinearGradient(0, 0, 0, TAILLE);
    g.addColorStop(0, "#1d2a5c"); g.addColorStop(1, "#141d42");
    ctx.fillStyle = g; ctx.fillRect(0, 0, TAILLE, TAILLE);
    ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1;
    for (let x = 40; x < TAILLE; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, TAILLE); ctx.moveTo(0, x); ctx.lineTo(TAILLE, x); ctx.stroke(); }
    ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 6; ctx.strokeRect(3, 3, TAILLE - 6, TAILLE - 6);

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
      const n = s.bs.n || 0;
      // Pics de poison sur les murs
      for (const q of s.bs.pics || []) {
        const ang = q.x <= 0 ? 0 : q.x >= TAILLE ? Math.PI : q.y <= 0 ? Math.PI / 2 : -Math.PI / 2;
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(ang);
        ctx.fillStyle = "#3ee08f"; ctx.strokeStyle = COULEURS[q.place].fond; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(24, 0); ctx.lineTo(0, 11); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      // Trous noirs actifs
      for (const b of s.bs) if (vivant(b) && b.attireFin > n) {
        const f = (b.attireFin - n) / REGLES.trou_noir.duree;
        for (let k = 0; k < 3; k++) { ctx.strokeStyle = `rgba(155,92,255,${0.5 * f})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 18 + ((n / 3 + k * 20) % 60), 0, Math.PI * 2); ctx.stroke(); }
      }
      for (const e of s.etincelles) { ctx.fillStyle = `rgba(255,230,140,${Math.min(1, e.vie * 3)})`; ctx.beginPath(); ctx.arc(e.x, e.y, 3.5, 0, Math.PI * 2); ctx.fill(); }
      // Billes de canon
      for (const q of s.bs.balles || []) { ctx.fillStyle = COULEURS[q.place].fond; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, REGLES.canon.rayon, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      const avant = new Date(p.debut).getTime() - t;
      s.bs.forEach((b, i) => {
        if (vivant(b) && b.boostFin > n) { ctx.fillStyle = "rgba(255,200,61,.35)"; ctx.beginPath(); ctx.arc(b.x - b.vx * 0.03, b.y - b.vy * 0.03, b.r * 0.9, 0, Math.PI * 2); ctx.fill(); }
        dessinerBoule(b.x, b.y, joueurPlace(p, i), i, b.pv, s.flash[i], s.mort[i], b.r);
        if (vivant(b) && b.poisonFin > n) { ctx.fillStyle = "rgba(62,224,143,.28)"; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }
        if (avant > 0) fleche(b.x, b.y, Math.atan2(b.vy, b.vx), COULEURS[i].fond);
      });
      // Éclairs
      for (const e of s.eclairs) {
        ctx.strokeStyle = `rgba(255,240,120,${Math.min(1, e.vie * 4)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(e.de[0], e.de[1]);
        for (let k = 1; k < 6; k++) { const f = k / 6; ctx.lineTo(e.de[0] + (e.a[0] - e.de[0]) * f + ((k % 2) ? 12 : -12), e.de[1] + (e.a[1] - e.de[1]) * f + ((k % 2) ? -10 : 10)); }
        ctx.lineTo(e.a[0], e.a[1]); ctx.stroke();
      }
      ctx.textAlign = "center"; ctx.font = "900 24px 'Bricolage Grotesque', system-ui, sans-serif";
      for (const x of s.textes) { ctx.globalAlpha = Math.min(1, x.vie * 2); ctx.fillStyle = "#fff"; ctx.strokeStyle = x.couleur; ctx.lineWidth = 4; ctx.strokeText(x.txt, x.x, x.y); ctx.fillText(x.txt, x.x, x.y); }
      ctx.globalAlpha = 1;
      if (avant > 0) {
        ctx.fillStyle = "rgba(10,14,34,.35)"; ctx.fillRect(0, 0, TAILLE, TAILLE);
        ctx.fillStyle = "#fff"; ctx.font = "900 120px 'Bricolage Grotesque', system-ui, sans-serif"; ctx.textBaseline = "middle";
        ctx.fillText(String(Math.ceil(avant / 1000)), MILIEU, MILIEU); ctx.textBaseline = "alphabetic";
      }
    }
  }

  let dernier = performance.now();
  function boucle(now) {
    const dt = Math.min(0.05, (now - dernier) / 1000); dernier = now;
    const p = jeu.partie;
    if (p && p.statut === "draft") jeu.poser("#bvb-consigne", consigne(p, jeu.maintenant()));
    if (p && (p.statut === "placement" || p.statut === "combat")) {
      const t = jeu.maintenant();
      if (p.statut === "combat") {
        const s = preparerSim(p);
        avancerSim(p, t);
        for (const x of s.textes) { x.y -= 40 * dt; x.vie -= dt; }
        s.textes = s.textes.filter((x) => x.vie > 0);
        for (const e of s.etincelles) { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.92; e.vy *= 0.92; e.vie -= dt; }
        s.etincelles = s.etincelles.filter((e) => e.vie > 0);
        for (const e of s.eclairs) e.vie -= dt;
        s.eclairs = s.eclairs.filter((e) => e.vie > 0);
        s.flash = s.flash.map((f) => Math.max(0, f - dt * 4));
        s.mort = s.bs.map((b, i) => b.pv <= 0 ? Math.min(1, s.mort[i] + dt * 2) : 0);
        s.secousse = Math.max(0, s.secousse - dt * 30);
        majBarres(p, s.bs.map((b) => b.pv), s.bs.map((b) => b.pvmax));
      }
      jeu.poser("#bvb-consigne", consigne(p, t));
      dessiner(p, t);
    }
    requestAnimationFrame(boucle);
  }
  requestAnimationFrame(boucle);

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
    simuler(p) { const bs = departs(p); let n = 0; while (n < 240 * 600 && !termine(bs)) { pas(bs); n++; } return { pv: bs.map((b) => b.pv), secondes: n * PAS }; },
  };
})();
