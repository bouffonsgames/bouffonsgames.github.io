// Ball vs Ball : simulations d'équilibrage, avec exactement la même simulation que le jeu (jeux/ball-vs-ball/simulation.js).
// Lancer : node outils/bvb_simulation.mjs <commande> [options]
//   verif                         chaque carte à chaque niveau : pas d'erreur, pas de NaN, combat qui se termine, déterminisme
//   pouvoirs <rang> [N]           duels entre pouvoirs d'un même rang (0 Argent, 1 Or, 2 Prismatique), sans passif
//   passifs <rang> [N]            duels entre passifs d'un même rang, les deux billes ont le même pouvoir (tiré au hasard)
//   niveaux [N] [cartes…]         chaque carte au niveau 2 et 3 contre la même au niveau 1
//   duel A[:niv][+B[:niv]…] C… [N]   un duel précis, ex. : duel blast:2+vampire glace+carapace 2000
//   melee <N>                     parties à 4 joueurs, pouvoirs au hasard : taux de victoire par pouvoir
//   reglage pouvoirs <rang> [N] [tours]   ajuste la force de chaque pouvoir du rang (cible 50 %) ; écrit outils/bvb_reglages.json
//   reglage passifs <rang> [N] [tours]    ajuste chaque passif du rang (même pouvoir des deux côtés, cible 50 %)
//   reglage dichotomie [N] [tours] [cartes…] comme « niveaux », mais par dichotomie (plus précis pour les duels miroirs)
//   reglage niveaux [N] [tours] [cartes…] ajuste la force des niveaux 2 et 3 (cibles 60 % et 72 % contre le niveau 1)
// Les réglages de outils/bvb_reglages.json (s'il existe) sont appliqués à toutes les commandes : { "missile.force": 0.8, … }.
// Les départs sont tirés au hasard dans les zones du serveur (graine fixe), donc deux lancers donnent les mêmes chiffres.
import { createRequire } from "node:module";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const require = createRequire(import.meta.url);
const SIM = require("../jeux/ball-vs-ball/simulation.js");
const RANGS_POUVOIRS = [
  ["bombe", "ballon", "canon", "epee", "tourelle", "oeil", "puante", "parasite", "miroir", "pics"],
  ["batte", "feu", "glace", "blast", "champ", "trou_noir", "chaos", "eclair", "toile", "missile"],
  ["ange", "chrono", "roi", "samourai", "prisonnier"],
];
const RANGS_PASSIFS = [
  ["epines", "turbo", "mini", "gros_coeur", "regen", "lourde", "stabilisateur", "sang_froid", "glu", "premier_sang",
    "depart_canon", "reveil", "achevement", "tueur_geants", "opportuniste", "sursaut", "evasion", "repousseur", "mur_douillet", "deja_pret",
    "entrainement", "acier", "rancune", "collection"],
  ["vampire", "carapace", "rage", "geante", "rebond", "riposte", "critique", "recharge", "insaisissable", "bulle",
    "puissance", "trois_chocs", "coup_de_jus", "brise_armure", "retrecisseur", "neige", "elan", "pacte", "douleur", "croissance", "moisson", "quete", "aimant"],
  ["echo", "dernier_souffle", "demesure", "crescendo", "prolonge", "forme_finale", "poupee", "intouchable", "copieur"],   // Transmutation, Évolution, Métamorphose et Pandore : ce sont les cartes obtenues qu'on simule
];
const TOUS_POUVOIRS = RANGS_POUVOIRS.flat();
const DUREE = +(process.env.DUREE || 40);   // durée moyenne visée pour les duels, en secondes
const FICHIER = fileURLToPath(new URL("./bvb_reglages.json", import.meta.url));
const lireReglages = () => (existsSync(FICHIER) ? JSON.parse(readFileSync(FICHIER, "utf8")) : {});
function appliquer(regles) { for (const [chemin, v] of Object.entries(regles || {})) { if (chemin.startsWith("_")) continue; const [id, cle] = chemin.split("."); SIM.REGLES[id][cle] = v; } }
let REGLES_EN_COURS = isMainThread ? lireReglages() : workerData.regles;
appliquer(REGLES_EN_COURS);

// Petit hasard pour les départs (pas celui de la simulation).
function hasard(graine) { let x = graine >>> 0; return () => { x = (x + 0x6D2B79F5) >>> 0; let z = x; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; }; }
function zone(place, n) {   // comme bvb_zone côté serveur
  if (n === 4) return { x0: (place % 2) * 320 + 48, x1: (place % 2 + 1) * 320 - 48, y0: Math.floor(place / 2) * 320 + 48, y1: (Math.floor(place / 2) + 1) * 320 - 48 };
  if (n === 3) return { x0: place * 640 / 3 + 48, x1: (place + 1) * 640 / 3 - 48, y0: 48, y1: 592 };
  return { x0: place * 320 + 48, x1: (place + 1) * 320 - 48, y0: 48, y1: 592 };
}
function partie(equipements, R) {
  const n = equipements.length;
  return { joueurs: equipements.map((e, place) => {
    const z = zone(place, n), an = R() * Math.PI * 2;
    return { place, cartes: e.cartes, niveaux: e.niveaux, depart: { x: +(z.x0 + R() * (z.x1 - z.x0)).toFixed(1), y: +(z.y0 + R() * (z.y1 - z.y0)).toFixed(1), dx: +Math.cos(an).toFixed(6), dy: +Math.sin(an).toFixed(6) } };
  }) };
}
// "blast:2+vampire" → { cartes: ["blast", "vampire"], niveaux: [2, 1] }
function equipement(txt) {
  if (!txt || txt === "-") return { cartes: [], niveaux: [] };
  const l = txt.split("+").map((x) => x.split(":"));
  return { cartes: l.map((x) => x[0]), niveaux: l.map((x) => +(x[1] || 1)) };
}

// ------------------------------------------------------------------ Calcul en parallèle
function travail(taches) {   // taches : [{ eq: [équipement…], graine }] → résultats
  return taches.map(({ eq, graine }) => {
    const R = hasard(graine), r = SIM.simuler(partie(eq, R), 120);
    return { g: r.gagnant, s: r.secondes };
  });
}
if (!isMainThread) { parentPort.postMessage(travail(workerData.taches)); }
async function enParallele(taches) {
  const nb = Math.max(1, Math.min(os.cpus().length, 8)), part = Math.ceil(taches.length / nb), fichier = fileURLToPath(import.meta.url);
  const morceaux = Array.from({ length: nb }, (_, i) => taches.slice(i * part, (i + 1) * part)).filter((m) => m.length);
  const res = await Promise.all(morceaux.map((m) => new Promise((ok, ko) => { const w = new Worker(fichier, { workerData: { taches: m, regles: REGLES_EN_COURS } }); w.on("message", ok); w.on("error", ko); })));
  return res.flat();
}
// Un duel A contre B, N combats (on alterne les côtés pour ne pas favoriser une zone).
function tachesDuel(A, B, N, graine) {
  const t = [];
  for (let i = 0; i < N; i++) t.push({ eq: i % 2 ? [B, A] : [A, B], graine: graine + i * 7919, inverse: i % 2 === 1 });
  return t;
}
function bilan(taches, res) {
  let gA = 0, gB = 0, eg = 0, duree = 0;
  res.forEach((r, i) => { duree += r.s; const inv = taches[i].inverse; if (r.g === -1) eg++; else if ((r.g === 0) !== inv) gA++; else gB++; });
  const N = res.length;
  return { A: gA / N, B: gB / N, egalites: eg / N, duree: duree / N };
}
const pct = (x) => `${(x * 100).toFixed(1).padStart(5)} %`;

// ------------------------------------------------------------------ Commandes
const [cmd, ...args] = isMainThread ? process.argv.slice(2) : [];
async function principal() {
  if (cmd === "verif") return verif();
  if (cmd === "pouvoirs" || cmd === "passifs") return tournoi(cmd, +(args[0] ?? 0), +(args[1] ?? 400), +(args[2] ?? 1));
  if (cmd === "niveaux") return niveaux(+(args[0] ?? 300), args.slice(1));
  if (cmd === "duel") {
    const N = /^\d+$/.test(args[args.length - 1] || "") ? +args.pop() : 1000;
    const A = equipement(args[0]), B = equipement(args[1]), t = tachesDuel(A, B, N, 12345), b = bilan(t, await enParallele(t));
    return console.log(`${args[0]} : ${pct(b.A)}   ${args[1]} : ${pct(b.B)}   égalités ${pct(b.egalites)}   durée moyenne ${b.duree.toFixed(1)} s`);
  }
  if (cmd === "melee") return melee(+(args[0] ?? 2000), +(args[1] ?? 4));
  if (cmd === "reglage" && args[0] === "pouvoirs") return reglagePouvoirs(+(args[1] ?? 0), +(args[2] ?? 80), +(args[3] ?? 6));
  if (cmd === "reglage" && args[0] === "passifs") return reglagePassifs(+(args[1] ?? 0), +(args[2] ?? 60), +(args[3] ?? 6));
  if (cmd === "reglage" && args[0] === "dichotomie") return dichotomieNiveaux(+(args[1] ?? 160), +(args[2] ?? 7), args.slice(3));
  if (cmd === "reglage" && args[0] === "niveaux") return reglageNiveaux(+(args[1] ?? 200), +(args[2] ?? 5), args.slice(3));
  console.log("Commandes : verif | pouvoirs <rang> [N] | passifs <rang> [N] | niveaux [N] [cartes…] | duel A B [N] | melee [N] [joueurs]");
}
function verif() {
  const cartes = [...TOUS_POUVOIRS, ...RANGS_PASSIFS.flat()];
  let ok = 0, ko = 0;
  for (const c of cartes) for (const niv of [1, 2, 3]) {
    const estPouvoir = TOUS_POUVOIRS.includes(c);
    const A = estPouvoir ? { cartes: [c, "turbo"], niveaux: [niv, 1] } : { cartes: ["blast", c], niveaux: [1, niv] };
    const B = { cartes: ["canon", "epines"], niveaux: [1, 1] };
    const C = { cartes: ["missile", "vampire"], niveaux: [1, 1] };
    for (const eq of [[A, B], [A, B, C, { cartes: [c === "chrono" ? "roi" : "chrono"], niveaux: [3] }]]) {
      try {
        const p = partie(eq, hasard(99 + niv)), r1 = SIM.simuler(p, 120), r2 = SIM.simuler(p, 120);
        const nan = r1.pv.some((x) => Number.isNaN(x));
        const meme = JSON.stringify(r1.pv) === JSON.stringify(r2.pv) && r1.secondes === r2.secondes;
        if (nan || !meme) { ko++; console.log(`✗ ${c} niv ${niv} (${eq.length} joueurs) : ${nan ? "NaN " : ""}${meme ? "" : "pas déterministe"}`); }
        else ok++;
      } catch (e) { ko++; console.log(`✗ ${c} niv ${niv} (${eq.length} joueurs) : ${e.stack.split("\n").slice(0, 3).join(" | ")}`); }
    }
  }
  console.log(`${ok} combats OK, ${ko} en échec`);
  // Chaque événement de la simulation doit être reçu par l'affichage (sinon une animation disparaît sans aucune erreur).
  const lire = (f) => readFileSync(fileURLToPath(new URL(`../jeux/ball-vs-ball/${f}`, import.meta.url)), "utf8"), aff = lire("ball-vs-ball.js"), VOULUS = new Set(["oeilCoupe"]);   // sans effet, voulu
  const perdus = [...new Set([...lire("simulation.js").matchAll(/quoi: "(\w+)"/g)].map((m) => m[1]))].filter((q) => !VOULUS.has(q) && !aff.includes(`case "${q}"`));
  if (perdus.length) { console.log(`ATTENTION, événements sans affichage : ${perdus.join(", ")}`); process.exitCode = 1; }
}
async function tournoi(quoi, rang, N, niv) {
  const liste = quoi === "pouvoirs" ? RANGS_POUVOIRS[rang] : RANGS_PASSIFS[rang];
  const victoires = Object.fromEntries(liste.map((c) => [c, { g: 0, n: 0, d: 0 }])), taches = [];
  let graine = 1000;
  for (let i = 0; i < liste.length; i++) for (let k = i + 1; k < liste.length; k++) {
    for (let j = 0; j < N; j++) {
      graine += 7919;
      const R = hasard(graine), pouvoir = TOUS_POUVOIRS[Math.floor(R() * TOUS_POUVOIRS.length)];
      const A = quoi === "pouvoirs" ? { cartes: [liste[i]], niveaux: [niv] } : { cartes: [pouvoir, liste[i]], niveaux: [1, niv] };
      const B = quoi === "pouvoirs" ? { cartes: [liste[k]], niveaux: [niv] } : { cartes: [pouvoir, liste[k]], niveaux: [1, niv] };
      taches.push({ eq: j % 2 ? [B, A] : [A, B], graine, inverse: j % 2 === 1, a: liste[i], b: liste[k] });
    }
  }
  const res = await enParallele(taches);
  const paires = {};
  res.forEach((r, i) => {
    const t = taches[i], gA = r.g === -1 ? 0.5 : ((r.g === 0) !== t.inverse ? 1 : 0);
    victoires[t.a].g += gA; victoires[t.b].g += 1 - gA; victoires[t.a].n++; victoires[t.b].n++; victoires[t.a].d += r.s; victoires[t.b].d += r.s;
    const cle = `${t.a}|${t.b}`; (paires[cle] ||= [0, 0])[0] += gA; paires[cle][1]++;
  });
  console.log(`${quoi} rang ${rang}${niv > 1 ? ` niveau ${niv}` : ""} : ${N} combats par paire (égalité = ½)`);
  for (const [c, v] of Object.entries(victoires).sort((x, y) => y[1].g / y[1].n - x[1].g / x[1].n)) {
    const pire = Object.entries(paires).filter(([k]) => k.split("|").includes(c)).map(([k, [g, n]]) => { const [x, y] = k.split("|"); return [x === c ? y : x, x === c ? g / n : 1 - g / n]; }).sort((p, q) => p[1] - q[1]);
    console.log(`${c.padEnd(16)} ${pct(v.g / v.n)}   durée ${(v.d / v.n).toFixed(1)} s   pire : ${pire[0][0]} ${pct(pire[0][1])}   meilleur : ${pire[pire.length - 1][0]} ${pct(pire[pire.length - 1][1])}`);
  }
}
async function niveaux(N, cartes) {
  const liste = cartes.length ? cartes : [...TOUS_POUVOIRS, ...RANGS_PASSIFS.flat()];
  const taches = [];
  let graine = 5000;
  for (const c of liste) for (const niv of [2, 3]) for (let j = 0; j < N; j++) {
    graine += 7919;
    const R = hasard(graine), estPouvoir = TOUS_POUVOIRS.includes(c), pouvoir = TOUS_POUVOIRS[Math.floor(R() * TOUS_POUVOIRS.length)];
    const A = estPouvoir ? { cartes: [c], niveaux: [niv] } : { cartes: [pouvoir, c], niveaux: [1, niv] };
    const B = estPouvoir ? { cartes: [c], niveaux: [1] } : { cartes: [pouvoir, c], niveaux: [1, 1] };
    taches.push({ eq: j % 2 ? [B, A] : [A, B], graine, inverse: j % 2 === 1, c, niv });
  }
  const res = await enParallele(taches), t = {};
  res.forEach((r, i) => { const x = taches[i], g = r.g === -1 ? 0.5 : ((r.g === 0) !== x.inverse ? 1 : 0); const k = `${x.c}|${x.niv}`; (t[k] ||= [0, 0])[0] += g; t[k][1]++; });
  console.log(`Niveaux contre le niveau 1 (${N} combats chacun ; objectif ≈ 60 % au niveau 2, 70-75 % au niveau 3)`);
  for (const c of liste) console.log(`${c.padEnd(16)} niv 2 : ${pct(t[`${c}|2`][0] / t[`${c}|2`][1])}   niv 3 : ${pct(t[`${c}|3`][0] / t[`${c}|3`][1])}`);
}
async function melee(N, nbJ) {
  const taches = [];
  for (let i = 0; i < N; i++) {
    const R = hasard(777 + i * 104729), eq = [];
    for (let k = 0; k < nbJ; k++) eq.push({ cartes: [TOUS_POUVOIRS[Math.floor(R() * TOUS_POUVOIRS.length)]], niveaux: [1] });
    taches.push({ eq, graine: 31 + i * 7919 });
  }
  const res = await enParallele(taches), v = {};
  res.forEach((r, i) => { for (const [k, e] of taches[i].eq.entries()) { const c = e.cartes[0]; v[c] ||= [0, 0]; v[c][1]++; if (r.g === k) v[c][0]++; } });
  const eg = res.filter((r) => r.g === -1).length / N, d = res.reduce((s, r) => s + r.s, 0) / N;
  console.log(`Mêlée à ${nbJ} : ${N} parties, égalités ${pct(eg)}, durée moyenne ${d.toFixed(1)} s (une chance « juste » = ${pct(1 / nbJ)})`);
  for (const [c, [g, n]] of Object.entries(v).sort((x, y) => y[1][0] / y[1][1] - x[1][0] / x[1][1])) console.log(`${c.padEnd(14)} ${pct(g / n)}  (${n} parties)`);
}

// ------------------------------------------------------------------ Réglage automatique
async function scoresRang(liste, N, graine0) {   // taux de victoire de chaque pouvoir contre les autres du rang
  const taches = [];
  let graine = graine0;
  for (let i = 0; i < liste.length; i++) for (let k = i + 1; k < liste.length; k++) for (let j = 0; j < N; j++) {
    graine += 7919;
    const A = { cartes: [liste[i]], niveaux: [1] }, B = { cartes: [liste[k]], niveaux: [1] };
    taches.push({ eq: j % 2 ? [B, A] : [A, B], graine, inverse: j % 2 === 1, a: liste[i], b: liste[k] });
  }
  const res = await enParallele(taches), v = Object.fromEntries(liste.map((c) => [c, [0, 0, 0]]));
  res.forEach((r, i) => { const t = taches[i], g = r.g === -1 ? 0.5 : ((r.g === 0) !== t.inverse ? 1 : 0); v[t.a][0] += g; v[t.b][0] += 1 - g; v[t.a][1]++; v[t.b][1]++; v[t.a][2] += r.s; v[t.b][2] += r.s; });
  return v;
}
async function reglagePouvoirs(rang, N, tours) {
  const liste = RANGS_POUVOIRS[rang];
  for (let it = 0; it < tours; it++) {
    const v = await scoresRang(liste, N, 900000 + it * 31337), k = 1.3 / (1 + it * 0.35);
    console.log(`— tour ${it + 1} (rang ${rang})`);
    for (const c of liste) {
      const w = v[c][0] / v[c][1], f = REGLES_EN_COURS[`${c}.force`] ?? 1;
      const nf = Math.max(0.15, Math.min(4, f * Math.exp(Math.max(-0.45, Math.min(0.45, k * (0.5 - w))))));
      console.log(`${c.padEnd(13)} ${pct(w)}  durée ${(v[c][2] / v[c][1]).toFixed(1)} s  force ${f.toFixed(3)} → ${nf.toFixed(3)}`);
      if (it < tours - 1) REGLES_EN_COURS[`${c}.force`] = nf;
    }
    // Durée moyenne visée : DUREE s (toutes les forces du rang montent ou baissent ensemble).
    const duree = liste.reduce((t, c) => t + v[c][2] / v[c][1], 0) / liste.length, g = Math.pow(duree / DUREE, 0.8);
    console.log(`durée moyenne ${duree.toFixed(1)} s → toutes les forces × ${g.toFixed(3)}`);
    for (const c of liste) REGLES_EN_COURS[`${c}.force`] = +Math.max(0.1, Math.min(6, (REGLES_EN_COURS[`${c}.force`] ?? 1) * (it < tours - 1 ? g : 1))).toFixed(3);
    appliquer(REGLES_EN_COURS);
    writeFileSync(FICHIER, JSON.stringify(REGLES_EN_COURS, null, 1));
  }
}
async function reglageNiveaux(N, tours, cartes) {
  const liste = cartes.length ? cartes : TOUS_POUVOIRS;
  for (let it = 0; it < tours; it++) {
    const taches = [];
    let graine = 700000 + it * 104729;
    for (const c of liste) for (const niv of [2, 3]) for (let j = 0; j < N; j++) {
      graine += 7919;
      const A = { cartes: [c], niveaux: [niv] }, B = { cartes: [c], niveaux: [1] };
      taches.push({ eq: j % 2 ? [B, A] : [A, B], graine, inverse: j % 2 === 1, c, niv });
    }
    const res = await enParallele(taches), t = {};
    res.forEach((r, i) => { const x = taches[i], g = r.g === -1 ? 0.5 : ((r.g === 0) !== x.inverse ? 1 : 0); const cle = `${x.c}|${x.niv}`; (t[cle] ||= [0, 0])[0] += g; t[cle][1]++; });
    const k = 1.2 / (1 + it * 0.35);
    console.log(`— tour ${it + 1} (niveaux)`);
    for (const c of liste) {
      const fn = (REGLES_EN_COURS[`${c}.forceNiv`] || [1, 1, 1]).slice();
      const w2 = t[`${c}|2`][0] / t[`${c}|2`][1], w3 = t[`${c}|3`][0] / t[`${c}|3`][1];
      const n2 = Math.max(0.1, Math.min(3, fn[1] * Math.exp(Math.max(-0.5, Math.min(0.5, k * (0.6 - w2)))))), n3 = Math.max(0.1, Math.min(3, fn[2] * Math.exp(Math.max(-0.5, Math.min(0.5, k * (0.72 - w3))))));
      console.log(`${c.padEnd(13)} niv 2 : ${pct(w2)} (force ${fn[1].toFixed(2)} → ${n2.toFixed(2)})   niv 3 : ${pct(w3)} (force ${fn[2].toFixed(2)} → ${n3.toFixed(2)})`);
      if (it < tours - 1) REGLES_EN_COURS[`${c}.forceNiv`] = [1, +n2.toFixed(3), +n3.toFixed(3)];
    }
    appliquer(REGLES_EN_COURS);
    writeFileSync(FICHIER, JSON.stringify(REGLES_EN_COURS, null, 1));
  }
}

// Comment rendre un passif plus ou moins fort (f = 1 : valeurs d'origine de simulation.js).
const BASE = JSON.parse(JSON.stringify(SIM.REGLES));
const tab = (x, g) => (Array.isArray(x) ? x.map(g) : g(x));
const ECHELLES = {
  epines: (f) => ({ "epines.bonus": tab(BASE.epines.bonus, (x) => x * f) }),
  turbo: (f) => ({ "turbo.vitesse": tab(BASE.turbo.vitesse, (x) => 1 + (x - 1) * f) }),
  mini: (f) => ({ "mini.vitesse": tab(BASE.mini.vitesse, (x) => 1 + (x - 1) * f) }),
  gros_coeur: (f) => ({ "gros_coeur.pv": tab(BASE.gros_coeur.pv, (x) => Math.round(x * f)) }),
  regen: (f) => ({ "regen.pvs": tab(BASE.regen.pvs, (x) => x * f) }),
  lourde: (f) => ({ "lourde.pousse": tab(BASE.lourde.pousse, (x) => x * f) }),
  sang_froid: (f) => ({ "sang_froid.facteur": tab(BASE.sang_froid.facteur, (x) => Math.max(0.05, 1 - (1 - x) * f)) }),
  glu: (f) => ({ "glu.ralenti": tab(BASE.glu.ralenti, (x) => Math.max(0.3, 1 - (1 - x) * f)), "glu.duree": tab(BASE.glu.duree, (x) => x * Math.sqrt(f)) }),
  premier_sang: (f) => ({ "premier_sang.bonus": tab(BASE.premier_sang.bonus, (x) => x * f) }),
  vampire: (f) => ({ "vampire.soin": tab(BASE.vampire.soin, (x) => x * f) }),
  carapace: (f) => ({ "carapace.reduction": tab(BASE.carapace.reduction, (x) => Math.min(0.8, x * f)) }),
  rage: (f) => ({ "rage.bonus": tab(BASE.rage.bonus, (x) => x * f) }),
  geante: (f) => ({ "geante.vitesse": tab(BASE.geante.vitesse, (x) => Math.min(1.1, 1 - (1 - x) / f)) }),
  rebond: (f) => ({ "rebond.duree": tab(BASE.rebond.duree, (x) => x * f) }),
  riposte: (f) => ({ "riposte.part": tab(BASE.riposte.part, (x) => x * f) }),
  critique: (f) => ({ "critique.chance": tab(BASE.critique.chance, (x) => Math.min(0.6, x * f)) }),
  recharge: (f) => ({ "recharge.facteur": tab(BASE.recharge.facteur, (x) => Math.max(0.2, 1 - (1 - x) * f)) }),
  explosion: (f) => ({ "explosion.degats": tab(BASE.explosion.degats, (x) => x * f) }),
  insaisissable: (f) => ({ "insaisissable.chance": tab(BASE.insaisissable.chance, (x) => Math.min(0.6, x * f)) }),
  dernier_souffle: (f) => ({ "dernier_souffle.duree": tab(BASE.dernier_souffle.duree, (x) => x * f) }),
  demesure: (f) => ({ "demesure.taille": tab(BASE.demesure.taille, (x) => 1 + (x - 1) * f), "demesure.degats": tab(BASE.demesure.degats, (x) => x * f) }),
  crescendo: (f) => ({ "crescendo.pas": tab(BASE.crescendo.pas, (x) => x * f) }),
  prolonge: (f) => ({ "prolonge.facteur": tab(BASE.prolonge.facteur, (x) => 1 + (x - 1) * f) }),
  bulle: (f) => ({ "bulle.periode": tab(BASE.bulle.periode, (x) => x / f) }),
};
async function reglagePassifs(rang, N, tours) {
  const liste = RANGS_PASSIFS[rang], facteurs = REGLES_EN_COURS["_passifs"] || {};
  for (let it = 0; it < tours; it++) {
    for (const c of liste) if (ECHELLES[c]) Object.assign(REGLES_EN_COURS, ECHELLES[c](facteurs[c] ?? 1));
    appliquer(REGLES_EN_COURS);
    const taches = [];
    let graine = 400000 + it * 7777;
    for (let i = 0; i < liste.length; i++) for (let k = i + 1; k < liste.length; k++) for (let j = 0; j < N; j++) {
      graine += 7919;
      const R = hasard(graine), pouvoir = TOUS_POUVOIRS[Math.floor(R() * TOUS_POUVOIRS.length)];
      const A = { cartes: [pouvoir, liste[i]], niveaux: [1, 1] }, B = { cartes: [pouvoir, liste[k]], niveaux: [1, 1] };
      taches.push({ eq: j % 2 ? [B, A] : [A, B], graine, inverse: j % 2 === 1, a: liste[i], b: liste[k] });
    }
    const res = await enParallele(taches), v = Object.fromEntries(liste.map((c) => [c, [0, 0]]));
    res.forEach((r, i) => { const t = taches[i], g = r.g === -1 ? 0.5 : ((r.g === 0) !== t.inverse ? 1 : 0); v[t.a][0] += g; v[t.b][0] += 1 - g; v[t.a][1]++; v[t.b][1]++; });
    const k = 1.6 / (1 + it * 0.35);
    console.log(`— tour ${it + 1} (passifs, rang ${rang})`);
    for (const c of liste) {
      const w = v[c][0] / v[c][1], f = facteurs[c] ?? 1, nf = ECHELLES[c] ? Math.max(0.1, Math.min(5, f * Math.exp(Math.max(-0.5, Math.min(0.5, k * (0.5 - w)))))) : f;
      console.log(`${c.padEnd(16)} ${pct(w)}  facteur ${f.toFixed(2)} → ${nf.toFixed(2)}${ECHELLES[c] ? "" : " (pas réglable)"}`);
      if (it < tours - 1) facteurs[c] = +nf.toFixed(3);
    }
    REGLES_EN_COURS["_passifs"] = facteurs;
    writeFileSync(FICHIER, JSON.stringify(REGLES_EN_COURS, null, 1));
  }
}

async function dichotomieNiveaux(N, tours, cartes) {
  const liste = cartes.length ? cartes : TOUS_POUVOIRS, cibles = { 2: 0.6, 3: +(process.env.CIBLE3 || 0.72) }, bornes = {};
  for (const c of liste) for (const niv of [2, 3]) bornes[`${c}|${niv}`] = [0.12, 3];
  for (let it = 0; it < tours; it++) {
    const taches = [];
    let graine = 300000 + it * 104729;
    for (const c of liste) {
      const fn = [1, Math.sqrt(bornes[`${c}|2`][0] * bornes[`${c}|2`][1]), Math.sqrt(bornes[`${c}|3`][0] * bornes[`${c}|3`][1])];
      REGLES_EN_COURS[`${c}.forceNiv`] = fn.map((x) => +x.toFixed(3));
      for (const niv of [2, 3]) for (let j = 0; j < N; j++) {
        graine += 7919;
        const A = { cartes: [c], niveaux: [niv] }, B = { cartes: [c], niveaux: [1] };
        taches.push({ eq: j % 2 ? [B, A] : [A, B], graine, inverse: j % 2 === 1, c, niv });
      }
    }
    const res = await enParallele(taches), t = {};
    res.forEach((r, i) => { const x = taches[i], g = r.g === -1 ? 0.5 : ((r.g === 0) !== x.inverse ? 1 : 0); const cle = `${x.c}|${x.niv}`; (t[cle] ||= [0, 0])[0] += g; t[cle][1]++; });
    console.log(`— tour ${it + 1} (dichotomie des niveaux)`);
    for (const c of liste) {
      const fn = REGLES_EN_COURS[`${c}.forceNiv`], txt = [];
      for (const niv of [2, 3]) {
        const cle = `${c}|${niv}`, w = t[cle][0] / t[cle][1], bo = bornes[cle];
        txt.push(`niv ${niv} : ${pct(w)} à ${fn[niv - 1].toFixed(2)}`);
        if (w > cibles[niv]) bo[1] = fn[niv - 1]; else bo[0] = fn[niv - 1];
      }
      console.log(`${c.padEnd(13)} ${txt.join("   ")}`);
    }
    writeFileSync(FICHIER, JSON.stringify(REGLES_EN_COURS, null, 1));
  }
  for (const c of liste) REGLES_EN_COURS[`${c}.forceNiv`] = [1, +Math.sqrt(bornes[`${c}|2`][0] * bornes[`${c}|2`][1]).toFixed(3), +Math.sqrt(bornes[`${c}|3`][0] * bornes[`${c}|3`][1]).toFixed(3)];
  writeFileSync(FICHIER, JSON.stringify(REGLES_EN_COURS, null, 1));
}

if (isMainThread) await principal();
