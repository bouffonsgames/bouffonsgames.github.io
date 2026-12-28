// Ball vs Ball : sons (tous fabriqués par le navigateur, aucun fichier) et effets visuels (particules, éclairs, explosions).
// Rien ici ne touche à la simulation : les effets sont seulement dessinés, chaque écran peut donc avoir les siens.
(() => {
  const BVB = window.BVB || (window.BVB = {});

  // ================================================================ SONS
  const CLE = "bvb-son";
  let actif = true;
  try { actif = localStorage.getItem(CLE) !== "0"; } catch { /* stockage indisponible */ }
  let volume = 0.8;   // de 0 à 1, réglé par la barre de son
  try { const v = parseFloat(localStorage.getItem("bvb-volume")); if (v >= 0 && v <= 1) volume = v; } catch { /* rien */ }
  let ac = null, maitre = null, bruitBuf = null, reverb = null;
  const gainVoulu = () => 0.75 * volume * volume;   // courbe douce : la moitié de la barre = son vraiment moyen

  function audio() {
    if (!actif) return null;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
      maitre = ac.createGain(); maitre.gain.value = gainVoulu();
      maitre.connect(comp); comp.connect(ac.destination);
      // Bruit blanc réutilisé par tous les sons.
      bruitBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = bruitBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // Petite réverbération (écho de salle) pour les gros sons.
      const ir = ac.createBuffer(2, ac.sampleRate * 1.2, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3); }
      reverb = ac.createConvolver(); reverb.buffer = ir;
      const rg = ac.createGain(); rg.gain.value = 0.25; reverb.connect(rg); rg.connect(maitre);
    }
    if (ac.state === "suspended") ac.resume().catch(() => {});
    return ac;
  }
  // Les navigateurs n'autorisent le son qu'après un geste : on le réveille au premier appui.
  for (const ev of ["pointerdown", "keydown", "touchstart"]) addEventListener(ev, () => { if (actif) audio(); }, { passive: true });

  function enveloppe(g, t, a, vol, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function osc(type, f0, f1, t, a, d, vol, echo = false) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    enveloppe(g, t, a, vol, d);
    o.connect(g); g.connect(maitre); if (echo) g.connect(reverb);
    o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  function bruit(t, a, d, vol, type = "lowpass", f0 = 2000, f1 = f0, q = 1, echo = false) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = bruitBuf; s.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    enveloppe(g, t, a, vol, d);
    s.connect(f); f.connect(g); g.connect(maitre); if (echo) g.connect(reverb);
    s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.05);
  }
  const hasard = (a, b) => a + Math.random() * (b - a);

  const SONS = {
    // Choc entre deux boules : un « tonk » grave + un claquement. Plus c'est fort, plus c'est gros.
    choc(f = 1) {
      const t = ac.currentTime, p = hasard(0.85, 1.15);
      osc("sine", 190 * p, 48, t, 0.002, 0.2, 0.9 * f);
      osc("triangle", 520 * p, 140, t, 0.001, 0.07, 0.35 * f);
      bruit(t, 0.001, 0.08, 0.6 * f, "bandpass", 3000, 700, 0.9);
    },
    mur() {
      const t = ac.currentTime;
      bruit(t, 0.001, 0.035, 0.16, "bandpass", hasard(1600, 2400), 900, 2);
      osc("sine", hasard(240, 300), 120, t, 0.001, 0.05, 0.12);
    },
    rebond() {   // mur avec Rebond explosif : « boing » qui monte
      const t = ac.currentTime;
      osc("square", 220, 880, t, 0.002, 0.14, 0.12);
      bruit(t, 0.001, 0.12, 0.25, "bandpass", 1200, 4000, 3);
    },
    eclair() {
      const t = ac.currentTime;
      osc("sawtooth", 2400, 90, t, 0.001, 0.28, 0.2);
      osc("square", 110, 55, t, 0.002, 0.32, 0.12);
      for (let i = 0; i < 9; i++) bruit(t + i * 0.022 + Math.random() * 0.02, 0.001, 0.025, 0.55, "highpass", 2500, 2500, 0.7);
      bruit(t, 0.004, 0.4, 0.3, "bandpass", 6000, 1200, 1.4, true);
    },
    aile() {   // battement d'ailes : souffle doux
      const t = ac.currentTime;
      bruit(t, 0.02, 0.18, 0.22, "bandpass", 700, 1600, 1.2);
      bruit(t + 0.1, 0.02, 0.15, 0.16, "bandpass", 900, 1800, 1.2);
    },
    feu() {   // « fwoosh »
      const t = ac.currentTime;
      bruit(t, 0.02, 0.45, 0.5, "lowpass", 600, 2600, 0.8, true);
      osc("sine", 110, 70, t, 0.02, 0.35, 0.2);
    },
    toile() {   // « fwip » du fil
      const t = ac.currentTime;
      osc("sine", 1800, 500, t, 0.001, 0.09, 0.12);
      bruit(t, 0.001, 0.07, 0.18, "highpass", 3500, 3500, 1);
    },
    pose() {   // objet posé : « clonk » métallique
      const t = ac.currentTime;
      osc("triangle", 420, 300, t, 0.001, 0.12, 0.22);
      osc("sine", 1250, 1150, t, 0.001, 0.2, 0.08, true);
      bruit(t, 0.001, 0.05, 0.25, "bandpass", 2500, 1500, 2);
    },
    pew() {   // tir de tourelle
      const t = ac.currentTime;
      osc("square", 1300, 380, t, 0.001, 0.09, 0.1);
      bruit(t, 0.001, 0.04, 0.15, "highpass", 4000, 4000, 1);
    },
    missile() {   // départ de missile : souffle qui monte
      const t = ac.currentTime;
      bruit(t, 0.02, 0.5, 0.4, "bandpass", 400, 3000, 2.5, true);
      osc("sawtooth", 140, 260, t, 0.02, 0.35, 0.08);
    },
    laser() {   // rayon laser : charge puis bourdonnement
      const t = ac.currentTime;
      osc("sawtooth", 200, 1600, t, 0.12, 0.05, 0.08);
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(95, t + 0.15); f.type = "lowpass"; f.frequency.value = 1400;
      g.gain.setValueAtTime(0.0001, t + 0.15); g.gain.exponentialRampToValueAtTime(0.16, t + 0.2); g.gain.setValueAtTime(0.16, t + 2.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.7);
      o.connect(f); f.connect(g); g.connect(maitre); o.start(t + 0.15); o.stop(t + 2.8);
      osc("sine", 1900, 1700, t + 0.15, 0.05, 2.4, 0.05);
    },
    taureau() {   // grognement + sabots
      const t = ac.currentTime;
      osc("sawtooth", 95, 60, t, 0.03, 0.4, 0.22);
      bruit(t, 0.02, 0.35, 0.3, "lowpass", 500, 200, 1);
      for (let i = 0; i < 3; i++) osc("sine", 180, 90, t + 0.12 + i * 0.09, 0.001, 0.06, 0.18);
    },
    subite() {   // mort subite : une sirène grave qui monte, puis un gros coup
      const t = ac.currentTime;
      osc("sawtooth", 110, 220, t, 0.05, 0.5, 0.22, true); osc("sawtooth", 111.5, 223, t, 0.05, 0.5, 0.18, true);
      osc("sawtooth", 147, 294, t + 0.5, 0.04, 0.55, 0.22, true); osc("sawtooth", 149, 297, t + 0.5, 0.04, 0.55, 0.18, true);
      osc("sine", 90, 30, t + 1.02, 0.003, 0.6, 0.8); bruit(t + 1.02, 0.002, 0.5, 0.5, "lowpass", 1600, 60, 0.8, true);
    },
    battement(f = 1) {   // le cœur de la mort subite : deux coups sourds
      const t = ac.currentTime;
      osc("sine", 74, 40, t, 0.004, 0.13, 0.55 * f); osc("sine", 62, 34, t + 0.15, 0.004, 0.16, 0.42 * f);
    },
    gel() {   // ça gèle : cristal
      const t = ac.currentTime;
      [2100, 2650, 3150].forEach((f, i) => osc("sine", f, f * 0.98, t + i * 0.03, 0.002, 0.4, 0.07, true));
      bruit(t, 0.002, 0.25, 0.2, "highpass", 6000, 3000, 1);
    },
    degel() {   // la glace se brise
      const t = ac.currentTime;
      for (let i = 0; i < 6; i++) osc("triangle", hasard(1800, 3800), hasard(900, 1500), t + i * 0.025, 0.001, 0.12, 0.09, true);
      bruit(t, 0.001, 0.3, 0.45, "highpass", 3000, 1500, 0.8);
    },
    parasite() {   // « splotch »
      const t = ac.currentTime;
      osc("sine", 320, 120, t, 0.002, 0.12, 0.25);
      bruit(t, 0.002, 0.1, 0.25, "lowpass", 1200, 300, 2);
    },
    angeCharge() {   // l'énergie se concentre : chœur qui monte
      const t = ac.currentTime;
      [523, 659, 784].forEach((f, i) => osc("sine", f, f * 1.5, t + i * 0.04, 0.3, 0.6, 0.07, true));
      bruit(t, 0.6, 0.3, 0.15, "bandpass", 1500, 6000, 3, true);
    },
    angeTir() {   // gros rayon doré
      const t = ac.currentTime;
      osc("sawtooth", 140, 90, t, 0.01, 0.8, 0.2, true);
      osc("square", 1046, 1046, t, 0.01, 0.6, 0.06, true);
      bruit(t, 0.005, 0.8, 0.45, "lowpass", 5000, 600, 0.8, true);
    },
    zap() {   // champ de force qui touche : petit grésillement électrique
      const t = ac.currentTime;
      osc("sawtooth", 900, 300, t, 0.001, 0.09, 0.09);
      bruit(t, 0.001, 0.07, 0.25, "bandpass", 4500, 2000, 1.5);
    },
    charge() {   // l'éclair va partir
      const t = ac.currentTime;
      osc("sawtooth", 200, 1400, t, 0.3, 0.05, 0.05);
    },
    tir() {
      const t = ac.currentTime;
      osc("square", 180, 45, t, 0.002, 0.14, 0.28);
      bruit(t, 0.001, 0.14, 0.55, "lowpass", 4000, 250, 1);
    },
    boom(f = 1) {
      const t = ac.currentTime;
      bruit(t, 0.003, 0.75 * f, 0.95 * f, "lowpass", 2200, 50, 0.8, true);
      osc("sine", 95, 28, t, 0.003, 0.55 * f, 0.85 * f);
      bruit(t, 0.001, 0.05, 0.6 * f, "highpass", 2500, 2500, 0.5);
    },
    pschit() { const t = ac.currentTime; bruit(t, 0.005, 0.18, 0.25, "bandpass", 1500, 400, 1.2); },
    pic() {   // pic planté : « shing » métallique
      const t = ac.currentTime;
      osc("triangle", 1500, 2100, t, 0.002, 0.2, 0.17, true);
      osc("sine", 3150, 2800, t, 0.002, 0.3, 0.07, true);
      bruit(t, 0.002, 0.09, 0.22, "highpass", 5000, 5000, 1);
    },
    empoisonne() {   // grésillement acide
      const t = ac.currentTime;
      bruit(t, 0.01, 0.45, 0.3, "bandpass", 3800, 1100, 3);
      osc("sine", 240, 110, t, 0.01, 0.35, 0.15);
    },
    poison() {   // bulles
      const t = ac.currentTime;
      for (let i = 0; i < 3; i++) osc("sine", hasard(280, 420) + i * 120, hasard(900, 1300) + i * 200, t + i * 0.055, 0.004, 0.06, 0.16);
    },
    soin() {
      const t = ac.currentTime;
      [880, 1175, 1568].forEach((f, i) => osc("sine", f, f, t + i * 0.05, 0.004, 0.25, 0.11, true));
    },
    trou() {   // le trou noir s'ouvre : grave qui descend + souffle qui monte
      const t = ac.currentTime;
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(38, t + 2.4);
      f.type = "lowpass"; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(200, t + 2.4);
      enveloppe(g, t, 0.08, 0.22, 2.3); o.connect(f); f.connect(g); g.connect(maitre); g.connect(reverb); o.start(t); o.stop(t + 2.5);
      osc("sine", 62, 30, t, 0.15, 2.3, 0.4);
      bruit(t, 0.8, 1.6, 0.28, "bandpass", 250, 2600, 5, true);
      osc("sine", 1200, 140, t, 0.01, 0.5, 0.08, true);
    },
    mort() {
      SONS.boom(1.5);
      const t = ac.currentTime;
      osc("sawtooth", 700, 55, t, 0.004, 0.9, 0.16, true);
      osc("square", 350, 40, t + 0.04, 0.004, 0.8, 0.09);
    },
    clic(u = 0) {   // bombe : clic sec, un peu plus aigu et plus fort quand l'explosion approche (u : 0 → 1)
      const t = ac.currentTime;
      bruit(t, 0.0005, 0.018, 0.5 + 0.25 * u, "bandpass", 3600 + 1200 * u, 2600, 3);
      osc("square", 1500 + 900 * u, 1100 + 700 * u, t, 0.0005, 0.022, 0.1 + 0.05 * u);
      osc("sine", 320, 180, t, 0.0005, 0.02, 0.18);
    },
    bip() { const t = ac.currentTime; osc("square", 660, 660, t, 0.002, 0.13, 0.13); osc("sine", 1320, 1320, t, 0.002, 0.1, 0.06); },
    go() {
      const t = ac.currentTime;
      osc("square", 990, 990, t, 0.002, 0.35, 0.13, true); osc("square", 1485, 1485, t, 0.002, 0.35, 0.08, true);
      bruit(t, 0.01, 0.4, 0.2, "bandpass", 800, 5000, 2, true);
    },
    victoire() {
      const t = ac.currentTime;
      [523, 659, 784, 1047].forEach((f, i) => { const d = i === 3 ? 0.6 : 0.16; osc("square", f, f, t + i * 0.11, 0.005, d, 0.1, true); osc("triangle", f * 2, f * 2, t + i * 0.11, 0.005, d, 0.06, true); });
    },
    defaite() { const t = ac.currentTime; [392, 330, 262].forEach((f, i) => osc("triangle", f, f * 0.97, t + i * 0.16, 0.005, i === 2 ? 0.6 : 0.18, 0.13, true)); },
    rangArgent() { const t = ac.currentTime; [784, 988, 1175].forEach((f, i) => osc("triangle", f, f, t + i * 0.07, 0.004, 0.3, 0.1, true)); bruit(t, 0.03, 0.3, 0.12, "bandpass", 2000, 6000, 2); },
    rangOr() { const t = ac.currentTime; [659, 831, 988, 1319].forEach((f, i) => { osc("square", f, f, t + i * 0.08, 0.004, 0.32, 0.07, true); osc("sine", f * 2, f * 2, t + i * 0.08, 0.004, 0.4, 0.05, true); }); bruit(t, 0.05, 0.6, 0.2, "bandpass", 1500, 8000, 2, true); },
    rangPrisma() { const t = ac.currentTime; [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { osc("sine", f, f, t + i * 0.07, 0.004, 0.5, 0.08, true); osc("triangle", f * 1.5, f * 1.5, t + i * 0.07, 0.004, 0.4, 0.04, true); }); bruit(t, 0.1, 1, 0.22, "bandpass", 1200, 9000, 3, true); },
    // --- Chapitre 1 : sons des nouvelles cartes
    crit() { const t = ac.currentTime; osc("square", 880, 1760, t, 0.002, 0.12, 0.12); bruit(t, 0.001, 0.1, 0.4, "highpass", 3000, 3000, 1); osc("sine", 160, 60, t, 0.002, 0.18, 0.5); },
    puante() { const t = ac.currentTime; bruit(t, 0.08, 0.6, 0.22, "lowpass", 400, 900, 2); for (let i = 0; i < 4; i++) osc("sine", hasard(90, 140), hasard(60, 80), t + i * 0.09, 0.01, 0.12, 0.12); },
    pfffrrt() {   // le ballon se vide
      const t = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(70, t + 1.6);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 28; lg.gain.value = 40; lfo.connect(lg); lg.connect(o.frequency);
      f.type = "bandpass"; f.frequency.value = 700; f.Q.value = 1.2; enveloppe(g, t, 0.02, 0.18, 1.6);
      o.connect(f); f.connect(g); g.connect(maitre); o.start(t); o.stop(t + 1.7); lfo.start(t); lfo.stop(t + 1.7);
      bruit(t, 0.02, 1.5, 0.25, "highpass", 2500, 1200, 1);
    },
    pop(f = 1) { const t = ac.currentTime; bruit(t, 0.001, 0.06 * f, 0.6 * f, "bandpass", 1800, 600, 1.5); osc("sine", 420 * f, 120, t, 0.001, 0.08, 0.4 * Math.min(1, f)); },
    onde() { const t = ac.currentTime; osc("sine", 70, 35, t, 0.005, 0.5, 0.8); bruit(t, 0.005, 0.45, 0.5, "lowpass", 1400, 120, 1, true); osc("triangle", 300, 900, t, 0.002, 0.2, 0.1); },
    miroir(f = 1) { const t = ac.currentTime; [2400, 3200].forEach((x, i) => osc("sine", x, x * 1.02, t + i * 0.02, 0.002, 0.35, 0.07 * f, true)); },
    vwoosh(f = 1) { const t = ac.currentTime; bruit(t, 0.06, 0.3, 0.45 * f, "bandpass", 300, 3500, 3, true); osc("sine", 600, 1800, t, 0.05, 0.25, 0.08 * f); },
    bourdon(f = 1) { const t = ac.currentTime; osc("sawtooth", 180 * f, 220 * f, t, 0.01, 0.16, 0.05); osc("sine", 360 * f, 440 * f, t, 0.01, 0.16, 0.05); },
    chrono() { const t = ac.currentTime; osc("sine", 1600, 200, t, 0.01, 0.9, 0.12, true); bruit(t, 0.05, 0.8, 0.2, "bandpass", 3000, 400, 2, true); },
    dong() { const t = ac.currentTime; for (const [f, d, v] of [[196, 1.6, 0.2], [392, 1.1, 0.12], [466, 0.9, 0.08], [588, 0.7, 0.07], [784, 0.5, 0.05]]) osc("sine", f, f * 0.995, t, 0.004, d, v); bruit(t, 0.002, 0.05, 0.25, "bandpass", 900, 500, 1.5); },
    tictac() { const t = ac.currentTime, aigu = Math.random() < 0.5; osc("square", aigu ? 2200 : 1700, aigu ? 2200 : 1700, t, 0.001, 0.025, 0.07); bruit(t, 0.001, 0.02, 0.2, "highpass", 4000, 4000, 1); },
    rembobine() { const t = ac.currentTime; osc("sawtooth", 300, 1400, t, 0.01, 0.4, 0.08); bruit(t, 0.01, 0.4, 0.2, "bandpass", 800, 4000, 3); },
    garde(f = 1) { const t = ac.currentTime; osc("triangle", 900, 700, t, 0.001, 0.12, 0.15 * f, true); bruit(t, 0.001, 0.05, 0.3 * f, "bandpass", 3500, 2000, 3); },
    katana(f = 1) { const t = ac.currentTime; bruit(t, 0.005, 0.16 * f, 0.4 * Math.min(1.4, f), "highpass", 5000, 2200, 1.4); osc("sine", 2600, 1900, t, 0.002, 0.18, 0.05, true); },
    vent(f = 1) { const t = ac.currentTime; bruit(t, 0.3, 1.6 * f, 0.3, "bandpass", 300, 1200, 2.5, true); bruit(t + 0.4, 0.3, 1.2 * f, 0.2, "bandpass", 600, 300, 2.5, true); },
    vague(f = 1) { const t = ac.currentTime; bruit(t, 0.35, 1.3, 0.55 * f, "lowpass", 500, 2600, 0.8, true); bruit(t + 0.3, 0.05, 0.9, 0.35 * f, "highpass", 2500, 900, 0.7); osc("sine", 80, 50, t, 0.3, 1, 0.3 * f); },
    esquive() { const t = ac.currentTime; bruit(t, 0.01, 0.15, 0.3, "bandpass", 1200, 4500, 3); },
    bulle() { const t = ac.currentTime; for (let i = 0; i < 6; i++) osc("triangle", hasard(1800, 3600), hasard(900, 1600), t + i * 0.02, 0.001, 0.1, 0.07, true); bruit(t, 0.001, 0.2, 0.35, "highpass", 3500, 1500, 0.8); },
    bulleForme() { const t = ac.currentTime; osc("sine", 500, 1500, t, 0.05, 0.25, 0.08, true); },
    souffle() { const t = ac.currentTime; [523, 784, 1047, 1568].forEach((f, i) => osc("sine", f, f, t + i * 0.06, 0.005, 0.6, 0.08, true)); bruit(t, 0.05, 0.8, 0.2, "bandpass", 2000, 8000, 2, true); },
    glu() { const t = ac.currentTime; osc("sine", 220, 90, t, 0.01, 0.2, 0.2); bruit(t, 0.01, 0.15, 0.2, "lowpass", 800, 300, 3); },
    carte() { const t = ac.currentTime; bruit(t, 0.03, 0.2, 0.18, "bandpass", 500, 3500, 2); },
    choix() { const t = ac.currentTime; osc("sine", 520, 1250, t, 0.002, 0.09, 0.22); osc("triangle", 1250, 1250, t + 0.07, 0.002, 0.15, 0.08, true); },
  };
  const derniers = {};
  // BVB.son("choc", force, ecartMinimumEnMs)
  BVB.son = (nom, force, ecart = 0) => {
    if (!actif || !SONS[nom]) return;
    const a = audio();
    if (!a || a.state !== "running") return;
    const now = performance.now();
    if (ecart && now - (derniers[nom] || 0) < ecart) return;
    derniers[nom] = now;
    try { SONS[nom](force); } catch { /* son raté : pas grave */ }
  };
  BVB.volume = () => volume;
  BVB.reglerVolume = (v) => {
    volume = Math.max(0, Math.min(1, v));
    try { localStorage.setItem("bvb-volume", String(volume)); } catch { /* rien */ }
    if (maitre) maitre.gain.setTargetAtTime(gainVoulu(), ac.currentTime, 0.02);
    if (volume > 0 && !actif) BVB.basculerSon();
  };
  BVB.sonActif = () => actif && volume > 0;
  BVB.basculerSon = () => {
    actif = !actif;
    try { localStorage.setItem(CLE, actif ? "1" : "0"); } catch { /* rien */ }
    if (actif) audio(); else ac?.suspend();
    return actif;
  };

  // ================================================================ EFFETS VISUELS
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgba = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
  // Halo flou pré-dessiné (beaucoup plus rapide que shadowBlur).
  const halos = {};
  function halo(hex) {
    if (halos[hex]) return halos[hex];
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, rgba(hex, 1)); r.addColorStop(0.25, rgba(hex, 0.55)); r.addColorStop(0.6, rgba(hex, 0.14)); r.addColorStop(1, rgba(hex, 0));
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return (halos[hex] = c);
  }
  BVB.halo = halo; BVB.rgba = rgba;

  // Éclair : ligne brisée (déplacement du point du milieu) + petites branches.
  function cheminEclair(x1, y1, x2, y2, amp, prof) {
    let pts = [[x1, y1], [x2, y2]];
    for (let it = 0; it < prof; it++, amp *= 0.55) {
      const n = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, o = (Math.random() - 0.5) * amp;
        n.push([(ax + bx) / 2 - dy / L * o, (ay + by) / 2 + dx / L * o], pts[i + 1]);
      }
      pts = n;
    }
    return pts;
  }
  function eclairComplet(x1, y1, x2, y2) {
    const L = Math.hypot(x2 - x1, y2 - y1), principal = cheminEclair(x1, y1, x2, y2, Math.min(140, L * 0.35), 6), lignes = [{ pts: principal, w: 1 }];
    const nb = 2 + Math.floor(Math.random() * 3);
    for (let b = 0; b < nb; b++) {
      const i = 4 + Math.floor(Math.random() * (principal.length - 8)), [sx, sy] = principal[i];
      const ang = Math.atan2(y2 - y1, x2 - x1) + (Math.random() < 0.5 ? -1 : 1) * hasard(0.4, 0.9), l = hasard(30, 90);
      lignes.push({ pts: cheminEclair(sx, sy, sx + Math.cos(ang) * l, sy + Math.sin(ang) * l, l * 0.5, 4), w: 0.5 });
    }
    return lignes;
  }
  function tracer(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); }

  const MAX = 1100;
  BVB.effets = function () {
    const ps = [];        // particules
    const eclairs = [];   // { de, a (n° de boule ou [x,y]), vie, lignes, refait }
    const textes = [];
    const DETAIL = new Set(["point", "trait", "feu", "fumee", "eclat", "bulle", "spirale"]);
    const ajout = (p) => { if (ps.length < MAX && (fx.densite >= 1 || !DETAIL.has(p.k) || Math.random() < fx.densite)) ps.push(p); };
    const fx = {
      ps, eclairs, textes,
      densite: 1,   // part des petites particules gardées : 1 pour un gros coup, moins pour le reste (voir « effet » dans ball-vs-ball.js)
      // --- primitives
      point(x, y, vx, vy, vie, taille, couleur, o = {}) { ajout({ k: "point", x, y, vx, vy, vie, max: vie, taille, couleur, frein: o.frein ?? 0.9, gravite: o.gravite ?? 0, add: o.add ?? true, retrecit: o.retrecit ?? true, coeur: o.coeur }); },
      trait(x, y, vx, vy, vie, larg, couleur) { ajout({ k: "trait", x, y, vx, vy, vie, max: vie, larg, couleur, frein: 0.88 }); },
      anneau(x, y, r0, r1, vie, larg, couleur, add = true) { ajout({ k: "anneau", x, y, r0, r1, vie, max: vie, larg, couleur, add }); },
      lueur(x, y, taille, vie, couleur) { ajout({ k: "lueur", x, y, taille, vie, max: vie, couleur }); },
      feu(x, y, vx, vy, vie, taille, chaud = ["#ffffff", "#ffe066", "#ff9a3c", "#ff4d2e"]) { ajout({ k: "feu", x, y, vx, vy, vie, max: vie, taille, chaud, frein: 0.9 }); },
      fumee(x, y, vx, vy, vie, taille, gris = 70) { ajout({ k: "fumee", x, y, vx, vy, vie, max: vie, taille, gris, frein: 0.93 }); },
      eclat(x, y, vx, vy, vie, taille, couleur) { ajout({ k: "eclat", x, y, vx, vy, vie, max: vie, taille, couleur, rot: Math.random() * 6, vr: hasard(-12, 12), frein: 0.94 }); },
      goutte(x, y, vx, vy, cible, couleur) { ajout({ k: "goutte", x, y, vx, vy, vie: 1.2, max: 1.2, cible, couleur, taille: hasard(2.4, 3.8), doux: true }); },
      spirale(centre, ang, rayon, vie, couleur, sens = 1) { ajout({ k: "spirale", sens, centre, ang, rayon, r0: rayon, vie, max: vie, couleur, taille: hasard(2, 4.5) }); },
      croix(x, y, couleur) { ajout({ k: "croix", x, y, vx: hasard(-6, 6), vy: hasard(-45, -30), vie: hasard(0.7, 1), max: 1, taille: hasard(3.5, 5), couleur, frein: 0.99 }); },
      bulle(x, y, couleur) { ajout({ k: "bulle", x, y, vx: hasard(-15, 15), vy: hasard(-60, -25), vie: hasard(0.5, 0.9), max: 0.9, taille: hasard(2.5, 6), couleur, frein: 0.98 }); },
      plume(x, y, e = 1) { ajout({ k: "plume", x, y, vx: hasard(-20, 20), vy: hasard(10, 30), vie: hasard(1.6, 2.4), max: 2.4, rot: Math.random() * 6, vr: hasard(-2, 2), taille: 9 * e, frein: 0.99, phase: Math.random() * 6 }); },
      confetti(x, y) { const c = ["#ff4d5e", "#3fa9ff", "#3ee08f", "#ffc83d", "#b07bff", "#fff"][Math.floor(Math.random() * 6)]; ajout({ k: "confetti", x, y, vx: hasard(-260, 260), vy: hasard(-520, -180), vie: hasard(1.6, 2.6), max: 2.6, couleur: c, rot: Math.random() * 6, vr: hasard(-10, 10), taille: hasard(6, 11), frein: 0.985 }); },
      texte(x, y, txt, couleur, o = {}) {
        // les textes n'ont pas de bordure : si la place est prise, le nouveau se décale sur le côté, puis au-dessus
        const h = (o.taille ?? 26) * 0.95, l = txt.length * h * 0.6 + 6; let px = x, py = y;
        for (let i = 0; i < 9; i++) {
          px = x + (i % 3 === 0 ? hasard(-6, 6) : i % 3 === 1 ? l : -l); py = y - Math.floor(i / 3) * h;
          if (!textes.some((t) => t.vie > 0.15 && Math.abs(t.x - px) < (l + t.txt.length * t.taille * 0.57) / 2 && Math.abs(t.y - py) < (h + t.taille * 0.95) / 2)) break;
        }
        textes.push({ x: px, y: py, txt, couleur, vie: o.vie ?? 0.95, max: o.vie ?? 0.95, taille: o.taille ?? 26, vy: o.vy ?? -70 });
      },
      eclair(de, a, couleur, vie = 0.38) { eclairs.push({ de, a, couleur, vie, max: vie, lignes: null, refait: 0, petit: vie < 0.2 }); },

      // --- effets complets
      choc(x, y, nx, ny, c1, c2, force) {
        fx.lueur(x, y, 110 + force * 6, 0.18, "#ffffff");
        fx.anneau(x, y, 6, 50 + force * 4, 0.3, 5, "#ffffff");
        fx.anneau(x, y, 4, 34 + force * 3, 0.38, 3, c1);
        const nb = 14 + force;
        for (let k = 0; k < nb; k++) {
          // les étincelles partent surtout sur le côté du choc (perpendiculaire)
          const cote = k % 2 ? 1 : -1, ang = Math.atan2(nx, -ny) + (cote < 0 ? Math.PI : 0) + hasard(-0.9, 0.9), v = hasard(250, 650);
          fx.trait(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.18, 0.4), hasard(2, 3.5), k % 3 === 0 ? "#ffffff" : k % 3 === 1 ? c1 : c2);
        }
        for (let k = 0; k < 6; k++) { const ang = Math.random() * 6.28, v = hasard(40, 140); fx.point(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.3, 0.6), hasard(3, 6), "#ffe9a8"); }
      },
      explosion(x, y, f = 1) {
        fx.lueur(x, y, 220 * f, 0.25, "#fff3c4");
        fx.anneau(x, y, 10, 110 * f, 0.4, 7, "#ffd27a");
        fx.anneau(x, y, 6, 70 * f, 0.5, 3, "#ffffff");
        for (let k = 0; k < 22 * f; k++) { const ang = Math.random() * 6.28, v = hasard(40, 260) * f; fx.feu(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.35, 0.75), hasard(14, 30) * f); }
        for (let k = 0; k < 10 * f; k++) { const ang = Math.random() * 6.28, v = hasard(20, 110); fx.fumee(x, y, Math.cos(ang) * v, Math.sin(ang) * v - 30, hasard(0.8, 1.4), hasard(16, 30) * f); }
        for (let k = 0; k < 14 * f; k++) { const ang = Math.random() * 6.28, v = hasard(300, 700); fx.trait(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.2, 0.45), 2.5, "#ffcf6a"); }
      },
      pschit(x, y) { for (let k = 0; k < 8; k++) { const ang = Math.random() * 6.28; fx.fumee(x, y, Math.cos(ang) * 50, Math.sin(ang) * 50, 0.6, 10, 120); } fx.anneau(x, y, 3, 22, 0.25, 2, "#ffffff"); },
      mort(x, y, couleur, r) {
        fx.lueur(x, y, 380, 0.4, "#ffffff");
        fx.lueur(x, y, 260, 0.7, couleur);
        fx.anneau(x, y, r, r + 200, 0.6, 10, couleur);

        for (let k = 0; k < 34; k++) { const ang = Math.random() * 6.28, v = hasard(150, 560); fx.eclat(x + Math.cos(ang) * r * 0.5, y + Math.sin(ang) * r * 0.5, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.7, 1.3), hasard(6, 14), couleur); }
        for (let k = 0; k < 24; k++) { const ang = Math.random() * 6.28, v = hasard(60, 300); fx.feu(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.4, 0.9), hasard(18, 36)); }
        for (let k = 0; k < 14; k++) { const ang = Math.random() * 6.28, v = hasard(20, 120); fx.fumee(x, y, Math.cos(ang) * v, Math.sin(ang) * v - 20, hasard(1, 1.8), hasard(22, 40)); }
      },
      soin(de, cible, x, y) {   // gouttes de sang aspirées par le vampire
        for (let k = 0; k < 6; k++) { const ang = Math.random() * 6.28, v = hasard(90, 190); fx.goutte(de[0], de[1], Math.cos(ang) * v, Math.sin(ang) * v, cible, k % 2 ? "#ff3355" : "#c0102c"); }
        fx.anneau(x, y, 8, 40, 0.35, 2, "#ff3355");
      },
      pic(x, y, couleur) {
        fx.lueur(x, y, 90, 0.3, "#3ee08f");
        for (let k = 0; k < 12; k++) { const ang = Math.random() * 6.28, v = hasard(80, 260); fx.point(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.3, 0.6), hasard(2, 4), k % 2 ? "#7dffb8" : couleur); }
      },
      empoisonne(x, y) {
        fx.anneau(x, y, 20, 80, 0.4, 4, "#3ee08f");
        for (let k = 0; k < 14; k++) { const ang = Math.random() * 6.28, v = hasard(60, 200); fx.point(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.4, 0.8), hasard(3, 6), "#58ff9e", { gravite: 200 }); }
      },
      tir(x, y, dx, dy, couleur) {
        fx.lueur(x, y, 70, 0.15, "#ffe7a0");
        for (let k = 0; k < 8; k++) { const ang = Math.atan2(dy, dx) + hasard(-0.5, 0.5), v = hasard(150, 380); fx.feu(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.15, 0.3), hasard(6, 12)); }
        fx.anneau(x, y, 4, 26, 0.2, 3, couleur);
      },
      rebond(x, y) {
        fx.anneau(x, y, 6, 60, 0.3, 4, "#ffc83d");
        for (let k = 0; k < 8; k++) { const ang = Math.random() * 6.28, v = hasard(150, 350); fx.trait(x, y, Math.cos(ang) * v, Math.sin(ang) * v, 0.25, 2, "#ffe066"); }
      },
      plumes(x, y) {   // plumes blanches qui volent
        fx.lueur(x, y, 60, 0.18, "#ffffff");
        for (let k = 0; k < 8; k++) { const ang = Math.random() * 6.28, v = hasard(60, 200); fx.eclat(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.6, 1), hasard(4, 7), "#f4f8ff"); }
      },
      flammes(x, y) {
        for (let k = 0; k < 10; k++) { const ang = Math.random() * 6.28, v = hasard(40, 160); fx.feu(x, y, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.3, 0.55), hasard(10, 18)); }
      },
      givre(x, y, r) {   // la boule se fait geler
        fx.lueur(x, y, r * 3, 0.3, "#bfeaff");
        fx.anneau(x, y, r, r + 30, 0.4, 4, "#bfeaff");
        for (let k = 0; k < 14; k++) { const ang = Math.random() * 6.28, v = hasard(60, 220); fx.point(x + Math.cos(ang) * r, y + Math.sin(ang) * r, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.4, 0.8), hasard(2, 3.5), "#dff6ff"); }
      },
      verre(x, y, r) {   // la glace éclate en morceaux
        fx.lueur(x, y, r * 3.5, 0.25, "#ffffff");
        for (let k = 0; k < 22; k++) { const ang = Math.random() * 6.28, v = hasard(150, 480); fx.eclat(x + Math.cos(ang) * r * 0.6, y + Math.sin(ang) * r * 0.6, Math.cos(ang) * v, Math.sin(ang) * v, hasard(0.5, 1), hasard(5, 10), k % 3 ? "#bfeaff" : "#ffffff"); }
      },
      poussiere(x, y) { for (let k = 0; k < 3; k++) fx.point(x, y, hasard(-60, 60), hasard(-60, 60), 0.3, hasard(1.5, 3), "#b9c6ff"); },

      // --- mise à jour
      maj(dt, pos) {
        for (const p of ps) {
          p.vie -= dt;
          if (p.k === "spirale") {
            const c = pos(p.centre); if (!c) { p.vie = 0; continue; }
            p.ang += p.sens * dt * (2.4 + 240 / Math.max(20, p.rayon)); p.rayon -= dt * (70 + 9000 / Math.max(30, p.rayon));
            p.x = c[0] + Math.cos(p.ang) * p.rayon; p.y = c[1] + Math.sin(p.ang) * p.rayon;
            if (p.rayon < c[2] * 0.6) p.vie = 0;
            continue;
          }
          if (p.k === "goutte") {
            const c = pos(p.cible);
            if (c) { const dx = c[0] - p.x, dy = c[1] - p.y, d = Math.hypot(dx, dy) || 1, att = 1 - p.vie / p.max; p.vx += dx / d * 2600 * att * dt; p.vy += dy / d * 2600 * att * dt; if (d < c[2] * 0.7) p.vie = 0; }
            p.vx *= Math.pow(0.04, dt); p.vy *= Math.pow(0.04, dt);
          }
          if (p.frein != null) { const f = Math.pow(p.frein, dt * 60); p.vx *= f; p.vy *= f; }
          if (p.gravite) p.vy += p.gravite * dt;
          if (p.k === "confetti") p.vy += 600 * dt;
          if (p.k === "fumee") p.vy -= 20 * dt;
          if (p.vr) p.rot += p.vr * dt;
          if (p.vx != null) { p.x += p.vx * dt; p.y += p.vy * dt; }
        }
        for (let i = ps.length - 1; i >= 0; i--) if (ps[i].vie <= 0) ps.splice(i, 1);
        for (const e of eclairs) { e.vie -= dt; e.refait -= dt; }
        for (let i = eclairs.length - 1; i >= 0; i--) if (eclairs[i].vie <= 0) eclairs.splice(i, 1);
        for (const x of textes) { x.vie -= dt; x.y += x.vy * dt; x.vy *= Math.pow(0.05, dt); }
        for (let i = textes.length - 1; i >= 0; i--) if (textes[i].vie <= 0) textes.splice(i, 1);
      },

      // --- dessin
      dessinerFumee(ctx) {
        for (const p of ps) if (p.k === "fumee") {
          const f = p.vie / p.max, r = p.taille * (1.8 - f);
          ctx.fillStyle = `rgba(${p.gris},${p.gris},${p.gris + 15},${0.35 * f})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.283); ctx.fill();
        }
      },
      dessiner(ctx, pos) {
        // Éclats et confettis : couleurs normales.
        for (const p of ps) {
          if (p.k === "plume") {   // plume qui tombe en se balançant
            const f = Math.min(1, p.vie / p.max * 2), bal = Math.sin(p.vie * 3 + p.phase);
            ctx.save(); ctx.globalAlpha = f; ctx.translate(p.x + bal * 6, p.y); ctx.rotate(p.rot + bal * 0.5);
            ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#1a1c2c"; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.ellipse(0, 0, p.taille * 0.42, p.taille, 0, 0, 6.283); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, -p.taille); ctx.lineTo(0, p.taille * 1.25); ctx.stroke();
            ctx.restore();
          }
          if (p.k === "croix") {   // petite croix verte qui monte (Régénération)
            const f = Math.min(1, p.vie / p.max * 2), t = p.taille;
            ctx.save(); ctx.globalAlpha = f; ctx.fillStyle = p.couleur; ctx.strokeStyle = "rgba(10,40,20,.7)"; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.rect(p.x - t * 0.35, p.y - t, t * 0.7, t * 2); ctx.rect(p.x - t, p.y - t * 0.35, t * 2, t * 0.7); ctx.fill(); ctx.restore();
          }
          if (p.k === "eclat" || p.k === "confetti") {
            const f = Math.min(1, p.vie / p.max * 2.5);
            ctx.save(); ctx.globalAlpha = f; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.couleur;
            if (p.k === "eclat") { ctx.beginPath(); ctx.moveTo(-p.taille, -p.taille * 0.4); ctx.lineTo(p.taille, 0); ctx.lineTo(-p.taille * 0.3, p.taille * 0.6); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1.5; ctx.stroke(); }
            else ctx.fillRect(-p.taille / 2, -p.taille / 4, p.taille, p.taille / 2);
            ctx.restore();
          }
        }
        // Tout ce qui brille : en mode « addition de lumière ».
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        for (const p of ps) {
          const f = Math.max(0, p.vie / p.max);
          if (p.k === "point" || p.k === "spirale" || p.k === "goutte" || p.k === "bulle") {
            const t = (p.k === "point" && p.retrecit === false ? 1 : 0.35 + 0.65 * f) * p.taille;
            const h = halo(p.couleur); ctx.globalAlpha = Math.min(1, f * 1.6) * (p.doux ? 0.85 : 1);
            ctx.drawImage(h, p.x - t * 3, p.y - t * 3, t * 6, t * 6);
            ctx.fillStyle = p.coeur || (p.k === "goutte" ? p.couleur : "#fff"); ctx.beginPath(); ctx.arc(p.x, p.y, t * 0.55, 0, 6.283); ctx.fill();
          } else if (p.k === "trait") {
            ctx.globalAlpha = Math.min(1, f * 2); ctx.strokeStyle = p.couleur; ctx.lineWidth = p.larg; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
          } else if (p.k === "anneau") {
            const e = 1 - f, r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - e, 3));
            ctx.globalAlpha = f; ctx.strokeStyle = p.couleur; ctx.lineWidth = p.larg * (0.4 + f);
            ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.1, r), 0, 6.283); ctx.stroke();
          } else if (p.k === "lueur") {
            ctx.globalAlpha = f * f; const t = p.taille * (0.6 + 0.4 * (1 - f));
            ctx.drawImage(halo(p.couleur), p.x - t, p.y - t, t * 2, t * 2);
          } else if (p.k === "feu") {
            const idx = Math.min(p.chaud.length - 1, Math.floor((1 - f) * p.chaud.length)), t = p.taille * (0.5 + (1 - f) * 0.8);
            ctx.globalAlpha = Math.min(1, f * 1.5) * 0.85; ctx.drawImage(halo(p.chaud[idx]), p.x - t, p.y - t, t * 2, t * 2);
          }
        }
        // Éclairs : halo large + trait coloré + cœur blanc ; la forme change toutes les 40 ms.
        for (const e of eclairs) {
          const A = typeof e.de === "number" ? pos(e.de) : e.de, B = typeof e.a === "number" ? pos(e.a) : e.a;
          if (!A || !B) continue;
          if (!e.lignes || e.refait <= 0) { e.lignes = e.petit ? [{ pts: cheminEclair(A[0], A[1], B[0], B[1], 22, 4), w: 0.45 }] : eclairComplet(A[0], A[1], B[0], B[1]); e.refait = 0.04; }
          const f = e.vie / e.max, scint = 0.6 + Math.random() * 0.4;
          ctx.lineCap = "round"; ctx.lineJoin = "round";
          for (const l of e.lignes) {
            ctx.globalAlpha = f * scint;
            ctx.strokeStyle = rgba(e.couleur, 0.25); ctx.lineWidth = 18 * l.w; tracer(ctx, l.pts);
            ctx.strokeStyle = rgba(e.couleur, 0.8); ctx.lineWidth = 7 * l.w; tracer(ctx, l.pts);
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5 * l.w; tracer(ctx, l.pts);
          }
          if (e.petit) continue;
          ctx.globalAlpha = f; const t = 70;
          ctx.drawImage(halo(e.couleur), B[0] - t, B[1] - t, t * 2, t * 2);
          ctx.drawImage(halo("#ffffff"), A[0] - t * 0.6, A[1] - t * 0.6, t * 1.2, t * 1.2);
        }
        ctx.restore();
      },
      dessinerTextes(ctx) {
        ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (const x of textes) {
          const age = x.max - x.vie, pop = age < 0.12 ? 1.7 - age / 0.12 * 0.7 : 1, f = Math.min(1, x.vie * 3);
          ctx.globalAlpha = f; ctx.font = `900 ${Math.round(x.taille * pop * (1 + 0.7 * ((BVB.grand || 1) - 1)))}px 'Bricolage Grotesque', system-ui, sans-serif`;
          // pas de bordure : le texte seul, avec une ombre légère dessous pour rester lisible sur les zones claires
          ctx.globalAlpha = f * 0.32; ctx.fillStyle = "#070b22"; ctx.fillText(x.txt, x.x + 0.6, x.y + 1.8);
          ctx.globalAlpha = f; ctx.fillStyle = x.couleur; ctx.fillText(x.txt, x.x, x.y);
        }
        ctx.restore();
      },
    };
    return fx;
  };
})();
