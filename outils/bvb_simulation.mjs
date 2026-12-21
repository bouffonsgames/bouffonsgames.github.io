// Ball vs Ball : simulations d'équilibrage, avec exactement la même simulation que le jeu (jeux/ball-vs-ball/simulation.js).
// Lancer : node outils/bvb_simulation.mjs <commande> [options]
//   verif                         chaque carte à chaque niveau : pas d'erreur, pas de NaN, combat qui se termine, déterminisme
//   pouvoirs <rang> [N]           duels entre pouvoirs d'un même rang (0 Argent, 1 Or, 2 Prismatique), sans passif
//   passifs <rang> [N]            duels entre passifs d'un même rang, les deux billes ont le même pouvoir (tiré au hasard)
//   niveaux [N] [cartes…]         chaque carte au niveau 2 et 3 contre la même au niveau 1
//   duel A[:niv][+B[:niv]…] C… [N]   un duel précis, ex. : duel blast:2+vampire glace+carapace 2000
//   melee <N>                     parties à 4 joueurs, pouvoirs au hasard : taux de victoire par pouvoir
// Les départs sont tirés au hasard dans les zones du serveur (graine fixe), donc deux lancers donnent les mêmes chiffres.
import { createRequire } from "node:module";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import os from "node:os";

const require = createRequire(import.meta.url);
const SIM = require("../jeux/ball-vs-ball/simulation.js");
const RANGS_POUVOIRS = [
  ["pics", "trou_noir", "parasite", "missile", "taureau", "feu", "bombe", "puante", "ballon", "onde"],
  ["eclair", "canon", "champ", "toile", "tourelle", "blast", "glace", "miroir", "teleporteur", "oeil"],
  ["ange", "chrono", "roi", "samourai", "poseidon"],
];
const RANGS_PASSIFS = [
  ["epines", "turbo", "mini", "gros_coeur", "regen", "lourde", "stabilisateur", "sang_froid", "glu", "premier_sang"],
  ["vampire", "carapace", "rage", "geante", "rebond", "riposte", "critique", "recharge", "explosion", "insaisissable"],
  ["echo", "dernier_souffle", "demesure", "crescendo", "bulle"],
];
const TOUS_POUVOIRS = RANGS_POUVOIRS.flat();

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
if (!isMainThread) { parentPort.postMessage(travail(workerData)); }
async function enParallele(taches) {
  const nb = Math.max(1, Math.min(os.cpus().length, 8)), part = Math.ceil(taches.length / nb), fichier = fileURLToPath(import.meta.url);
  const morceaux = Array.from({ length: nb }, (_, i) => taches.slice(i * part, (i + 1) * part)).filter((m) => m.length);
  const res = await Promise.all(morceaux.map((m) => new Promise((ok, ko) => { const w = new Worker(fichier, { workerData: m }); w.on("message", ok); w.on("error", ko); })));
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
if (isMainThread) await principal();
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
