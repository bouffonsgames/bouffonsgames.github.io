// Ball vs Ball : le Chronomancien, un vieil horloger qui pose des cadrans au sol. Affichage seulement ; règles dans simulation.js (REGLES.chrono, majCadrans, majMinuit).
// Niveau 1 : haut-de-forme à montre ; niveau 2 : une clé de remontoir en plus ; niveau 3 : une grande roue dentée derrière la bille.
// Images dans sprites/chrono/ : chapeau, clé et roue de Gemini (outils/bvb_chrono_gemini.py), le reste peint par outils/bvb_chrono_pieces.py ; rien n'est alloué pendant le rendu.
// BVB.chrono.cadran(ctx, q, b, tour, remonte, disparait)   un cadran au sol (sous les billes) ; durées en pas de simulation
// BVB.chrono.derriere(ctx, b, etat, niv, temps, remonte)   clé et roue, derrière la bille ; etat = BVB.chrono.etat()
// BVB.chrono.aura(ctx, b, rayon, temps, niv)              plus dense à chaque niveau : la zone de temps ralenti autour de lui, au sol ; peinte une seule fois par couleur, puis seulement tournée
// BVB.chrono.chapeau(ctx, b, temps)                        le chapeau, sur la bille
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, DOSSIER = "sprites/chrono/", VERSION = 3;
  const lis = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), pas = (sec) => sec * 240;
  const I = { chapeau: [], cadran: [], cle: [], engrenage: null, grande: null, petite: null }; let reste = 15, lance = false;
  const image = (nom, f) => { const i = new Image(); i.onload = () => { f(i); reste--; }; i.src = `${DOSSIER}${nom}.webp?v=${VERSION}`; };
  function pret() {
    if (!lance) { lance = true; for (let p = 0; p < 4; p++) for (const n of ["chapeau", "cadran", "cle"]) image(n + p, (i) => { I[n][p] = i; }); for (const n of ["engrenage", "grande", "petite"]) image(n, (i) => { I[n] = i; }); }
    return !reste;
  }
  const COUL = ["#ff6a74", "#6fb8ff", "#5fe39a", "#ffd465"], PART = ["rgba(255,110,120,.3)", "rgba(100,180,255,.3)", "rgba(90,230,150,.3)", "rgba(255,205,80,.3)"], FIN = ["rgba(255,110,120,.55)", "rgba(100,180,255,.55)", "rgba(90,230,150,.55)", "rgba(255,205,80,.55)"];
  function cadran(ctx, q, b, tour, remonte, disparait) {
    if (!pret()) return;
    const p = q.place % 4, a = q.vie / 240, m = b.minuit; let u = 0, al = 1, e = q.r / 100 * (lis(a / 0.16) + 0.12 * Math.exp(-a * 9) * Math.sin(a * 22));   // il se pose avec un petit rebond
    if (q.etat === "tourne") u = Math.min(1, q.t / tour);
    else if (q.etat === "remonte") u = 1 - lis(q.t / remonte);   // l'aiguille repart en arrière
    else if (m && !m.sonne) u = 1 - lis((b.t - m.debut - pas(0.45)) / pas(0.6));
    else if (q.etat === "reste") al = 0.72;
    if (q.etat === "fini") { const f = lis(q.t / disparait); al = 1 - f; e *= 1 + 0.1 * f; }
    if (q.sonne != null) { const d = (q.vie - q.sonne) / 240; e *= 1 + 0.07 * Math.exp(-d * 7) * Math.cos(d * 40); }
    if (e <= 0.01) return;
    if (q.sonne != null) {   // l'onde du DONG, au sol : elle ne passe jamais devant une photo ni des PV
      const d = (q.vie - q.sonne) / 240 / 0.38; if (d < 1) { const o = 1 - (1 - d) * (1 - d), g = ctx.globalAlpha; ctx.strokeStyle = COUL[p]; ctx.globalAlpha = g * (1 - d); ctx.lineWidth = 16 * (1 - d) + 2; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (1 + 0.32 * o), 0, T); ctx.stroke(); ctx.globalAlpha = g; }
    }
    if (al <= 0.01) return;
    ctx.save(); ctx.globalAlpha *= al; ctx.translate(q.x, q.y); ctx.scale(e, e); ctx.imageSmoothingQuality = "high"; ctx.drawImage(I.cadran[p], -108, -108, 216, 216);
    if (u > 0.002 && u < 1) { ctx.fillStyle = u > 0.72 && q.etat === "tourne" ? FIN[p] : PART[p]; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 85.5, -T / 4, -T / 4 + u * T); ctx.closePath(); ctx.fill(); }   // le temps déjà passé
    ctx.rotate(-T / 4); ctx.drawImage(I.petite, -12, -13, 74, 26); ctx.rotate(u * T); ctx.drawImage(I.grande, -20, -13, 104, 26); ctx.restore();
  }
  const AURAS = [];   // rayon 100 dans un carré de 216
  function peindreAura(p, fort) {
    const V = 5, c = document.createElement("canvas"); c.width = c.height = 216 * V; const g = c.getContext("2d"), hex = COUL[p]; g.setTransform(V, 0, 0, V, 108 * V, 108 * V);
    const d = g.createRadialGradient(0, 0, 30, 0, 0, 100); d.addColorStop(0, hex + "00"); d.addColorStop(.62, hex + (["14", "30", "44"][fort])); d.addColorStop(1, hex + (["46", "78", "9c"][fort])); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 100, 0, T); g.fill();
    g.strokeStyle = hex + "b0"; g.lineWidth = fort ? 3 : 1.8; g.beginPath(); g.arc(0, 0, 98.5, 0, T); g.stroke(); for (let i = 0; i < fort; i++) { g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, 80 - 14 * i, 0, T); g.stroke(); } g.lineCap = "round";   // les graduations d'une montre
    for (let i = 0; i < 60; i++) { const gros = i % 5 === 0, a = i * T / 60, r = gros ? 86 : 92; g.strokeStyle = gros ? "rgba(255,248,226,.8)" : hex + "80"; g.lineWidth = gros ? 2.4 : 1.2; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * 95, Math.sin(a) * 95); g.stroke(); }
    return c;
  }
  function aura(ctx, b, rayon, temps, niv) {
    const p = b.place % 4, i = p + 4 * (niv - 1), k = rayon / 100, z = 108 * k * (1 + 0.012 * Math.sin(temps * 2.2)); ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(-Math.floor(temps) * T / 60 - lis((temps % 1) / 0.18) * T / 60);   // elle avance d'un cran par seconde, comme une trotteuse
    ctx.imageSmoothingQuality = "high"; ctx.drawImage((AURAS[i] ||= peindreAura(p, niv - 1)), -z, -z, 2 * z, 2 * z); ctx.restore();
  }
  function derriere(ctx, b, et, niv, temps, remonte) {
    if (niv < 2 || !pret()) return;
    const dt = Math.min(0.05, Math.max(0, temps - et.t)); et.t = temps; et.v += ((remonte ? -13 : 1.6) - et.v) * Math.min(1, dt * 10); et.a = (et.a + et.v * dt) % T;   // la clé tourne doucement, et à toute vitesse à l'envers quand le temps remonte
    const k = b.r / 48; ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); ctx.imageSmoothingQuality = "high";
    if (niv === 3) { et.r = (et.r + (remonte ? -2.4 : 0.35) * dt) % T; ctx.save(); ctx.rotate(et.r); ctx.scale(0.92, 0.92); ctx.drawImage(I.engrenage, -76, -76, 152, 152); ctx.restore(); }
    const c = Math.cos(et.a), h = (c < 0 ? -1 : 1) * Math.max(0.16, Math.abs(c)); ctx.rotate(0.12); ctx.translate(niv === 3 ? 52 : 44, 0); ctx.scale(0.82, 0.82 * h); ctx.drawImage(I.cle[b.place % 4], -6, -28, 56, 56); ctx.restore();
  }
  function chapeau(ctx, b, temps) {
    if (!pret()) return; const k = b.r / 48, v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1; ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k); ctx.imageSmoothingQuality = "high";
    ctx.rotate(0.15 + b.vx / v * 0.05 + 0.015 * Math.sin(temps * 2.4)); ctx.translate(0, 0.5 * Math.sin(temps * 3.1)); BVB.marbre.piece(ctx, I.chapeau[b.place % 4], -50 * 0.86, -100 * 0.86 - 6, 100 * 0.86, 78 * 0.86); ctx.restore();
  }
  BVB.chrono = { pret, cadran, aura, derriere, chapeau, etat: () => ({ a: 0.6, v: 1.6, r: 0, t: 0 }) };
})();
