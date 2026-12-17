// Bestioles : sons courts et musique d'ambiance discrète, générés à la volée (Web Audio, aucun fichier à charger).
// Réglages séparés pour la musique et les effets, mémorisés sur l'appareil. Rien ne joue avant un premier geste.

const CLE = "bs_son";
let ctx = null, maitreSfx = null, maitreMusique = null, musique = null;
const reglages = (() => {
  try { return { sfx: 0.7, musique: 0.35, muet: false, ...JSON.parse(localStorage.getItem(CLE) || "{}") }; }
  catch { return { sfx: 0.7, musique: 0.35, muet: false }; }
})();
function sauver() { try { localStorage.setItem(CLE, JSON.stringify(reglages)); } catch {} }

function demarrer() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  maitreSfx = ctx.createGain(); maitreSfx.connect(ctx.destination);
  maitreMusique = ctx.createGain(); maitreMusique.connect(ctx.destination);
  appliquer();
  return ctx;
}
function appliquer() {
  if (!ctx) return;
  const t = ctx.currentTime;
  maitreSfx.gain.setTargetAtTime(reglages.muet ? 0 : reglages.sfx * 0.5, t, 0.05);
  maitreMusique.gain.setTargetAtTime(reglages.muet ? 0 : reglages.musique * 0.18, t, 0.2);
}
// Le navigateur n'autorise le son qu'après un geste de l'utilisateur
["pointerdown", "keydown"].forEach((ev) => window.addEventListener(ev, () => demarrer(), { once: false, passive: true }));

export function reglage() { return { ...reglages }; }
export function regler(r) { Object.assign(reglages, r); sauver(); appliquer(); if (reglages.muet || reglages.musique === 0) arreterMusique(); }

// ------------------------------------------------------------------ Effets
function note(freq, duree, { type = "triangle", vol = 0.3, glisse = 0, attaque = 0.005, retard = 0, filtre = 0 } = {}) {
  if (!ctx || reglages.muet || reglages.sfx === 0) return;
  const t = ctx.currentTime + retard;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glisse) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * glisse), t + duree);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attaque); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  let n = o;
  if (filtre) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filtre; o.connect(f); n = f; }
  n.connect(g); g.connect(maitreSfx); o.start(t); o.stop(t + duree + 0.02);
}
function bruit(duree, { vol = 0.25, filtre = 1800, type = "lowpass", retard = 0 } = {}) {
  if (!ctx || reglages.muet || reglages.sfx === 0) return;
  const t = ctx.currentTime + retard;
  const len = Math.floor(ctx.sampleRate * duree), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = filtre;
  const g = ctx.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(maitreSfx); s.start(t);
}
const SONS = {
  clic: () => note(660, 0.06, { type: "sine", vol: 0.12 }),
  choix: () => { note(520, 0.07, { type: "sine", vol: 0.15 }); note(780, 0.09, { type: "sine", vol: 0.12, retard: 0.05 }); },
  pret: () => [523, 659, 784].forEach((f, i) => note(f, 0.14, { type: "triangle", vol: 0.16, retard: i * 0.06 })),
  tic: () => note(1200, 0.04, { type: "square", vol: 0.05, filtre: 3000 }),
  greffe: () => { bruit(0.25, { vol: 0.2, filtre: 900 }); note(220, 0.3, { type: "sine", vol: 0.2, glisse: 2.2 }); },
  fusion: () => { [392, 523, 659, 880].forEach((f, i) => note(f, 0.22, { type: "triangle", vol: 0.15, retard: i * 0.07 })); bruit(0.4, { vol: 0.12, filtre: 4000, type: "highpass", retard: 0.2 }); },
  combo: () => [523, 784, 1046, 1318].forEach((f, i) => note(f, 0.3, { type: "sine", vol: 0.14, retard: i * 0.09 })),
  versus: () => { note(110, 0.6, { type: "sawtooth", vol: 0.12, filtre: 600, glisse: 0.6 }); bruit(0.5, { vol: 0.2, filtre: 500 }); },
  coup: () => { bruit(0.08, { vol: 0.35, filtre: 1400 }); note(160, 0.1, { type: "sine", vol: 0.25, glisse: 0.5 }); },
  crit: () => { bruit(0.14, { vol: 0.45, filtre: 2600 }); note(90, 0.22, { type: "square", vol: 0.16, glisse: 0.5, filtre: 900 }); note(1400, 0.12, { type: "triangle", vol: 0.1, retard: 0.03 }); },
  esquive: () => bruit(0.18, { vol: 0.18, filtre: 3500, type: "highpass" }),
  poison: () => { note(300, 0.18, { type: "sine", vol: 0.12, glisse: 0.6 }); note(240, 0.15, { type: "sine", vol: 0.08, retard: 0.08, glisse: 0.6 }); },
  soin: () => [660, 880].forEach((f, i) => note(f, 0.16, { type: "sine", vol: 0.1, retard: i * 0.06 })),
  etourdi: () => [880, 1100, 880, 1100].forEach((f, i) => note(f, 0.08, { type: "sine", vol: 0.08, retard: i * 0.07 })),
  renvoi: () => note(1000, 0.08, { type: "square", vol: 0.06, glisse: 0.5, filtre: 2500 }),
  ko: () => { note(330, 0.5, { type: "triangle", vol: 0.2, glisse: 0.3 }); bruit(0.3, { vol: 0.2, filtre: 600, retard: 0.1 }); },
  victoire: () => [523, 659, 784, 1046].forEach((f, i) => note(f, 0.28, { type: "triangle", vol: 0.16, retard: i * 0.1 })),
  defaite: () => [392, 330, 262].forEach((f, i) => note(f, 0.3, { type: "triangle", vol: 0.14, retard: i * 0.14 })),
  elimine: () => { note(196, 0.9, { type: "sawtooth", vol: 0.1, glisse: 0.4, filtre: 700 }); },
  sacre: () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => note(f, 0.4, { type: "triangle", vol: 0.14, retard: i * 0.09 })),
  erreur: () => note(180, 0.18, { type: "square", vol: 0.08, filtre: 1200 }),
};
export function jouer(nom) { try { demarrer(); SONS[nom]?.(); } catch {} }

// ------------------------------------------------------------------ Musique d'ambiance (boucle douce de basse et d'accords)
export function lancerMusique() {
  if (musique || reglages.muet || reglages.musique === 0 || !demarrer()) return;
  const accords = [[110, 165, 220], [98, 147, 196], [87, 131, 175], [98, 147, 196]];
  let i = 0;
  const jouerAccord = () => {
    if (!ctx || !musique) return;
    const t = ctx.currentTime;
    for (const f of accords[i % accords.length]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = "sawtooth"; o.frequency.value = f; fl.type = "lowpass"; fl.frequency.value = 420;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.9);
      o.connect(fl); fl.connect(g); g.connect(maitreMusique); o.start(t); o.stop(t + 4);
    }
    // petite cloche de temps en temps
    if (i % 2 === 0) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = accords[i % accords.length][2] * 4;
      g.gain.setValueAtTime(0.0001, t + 2); g.gain.exponentialRampToValueAtTime(0.08, t + 2.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
      o.connect(g); g.connect(maitreMusique); o.start(t + 2); o.stop(t + 3.5);
    }
    i++;
  };
  musique = setInterval(jouerAccord, 4000);
  jouerAccord();
}
export function arreterMusique() { if (musique) clearInterval(musique); musique = null; }
