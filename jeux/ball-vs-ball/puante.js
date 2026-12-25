// Ball vs Ball : la Balle puante. Une petite cheminée d'usine boulonnée à l'arrière de la bille crache la traînée de poison. Affichage seulement ; règles dans simulation.js (REGLES.puante, majPuante).
// Le poison du hublot sert de jauge : il se vide pendant que la fumée sort, puis remonte jusqu'au prochain jet. Il reste à l'horizontale quand la bille tourne.
// Cheminée découpée dans l'image de Gemini par outils/bvb_puante_pieces.py ; bouffées de fumée peintes par le même script. Rien n'est alloué pendant le rendu.
// BVB.puante.cheminee(ctx, b, angle, niveau, temps, souffle)   derrière la bille ; angle : vers où sort la fumée ; niveau : poison dans le hublot, de 0 à 1
// BVB.puante.nuages(ctx, liste, temps)                         la fumée, sous les billes
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, DOSSIER = "sprites/puante/", VERSION = 1, TAILLE = 1.15, I = {}; let reste = 7, lance = false;
  const lis = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), TOURS = [], BOUFFEES = [];
  function pret() {
    if (!lance) { lance = true; for (const n of ["tour0", "tour1", "tour2", "tour3", "vitre", "bouffee0", "bouffee1"]) { const i = I[n] = new Image(); i.onload = () => { reste--; }; i.src = `${DOSSIER}${n}.webp?v=${VERSION}`; } TOURS.push(I.tour0, I.tour1, I.tour2, I.tour3); BOUFFEES.push(I.bouffee0, I.bouffee1); }
    return !reste;
  }
  // contour du hublot, repère : centre de la bille, rayon 48, cheminée vers le haut
  const V = [-5.07, -57, 5.07, -57, 6.84, -55.27, 6.84, -51.15, 5.07, -49.4, -5.07, -49.4, -6.84, -51.15, -6.84, -55.27];
  const vague = (i, y, temps, v) => y + Math.sin(i * 0.55 + temps * 5) * v;
  function cheminee(ctx, b, an, niveau, temps, souffle) {
    if (!pret()) return;
    const k = b.r / 48, th = an + Math.PI / 2, sg = Math.cos(th) + Math.sin(th) < 0 ? -1 : 1, tr = souffle ? Math.sin(temps * 62) * 0.7 : 0;   // sg : la lumière reste du côté gauche ; tr : elle tremble en crachant
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(th); ctx.scale(k * sg, k); ctx.translate(0, -46 - tr); ctx.scale(TAILLE * (souffle ? 1 + 0.02 * Math.sin(temps * 31) : 1), TAILLE); ctx.translate(0, 46);
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(TOURS[b.place % 4], -33, -88, 66, 59);
    ctx.save(); ctx.beginPath(); for (let i = 0; i < 16; i += 2) i ? ctx.lineTo(V[i], V[i + 1]) : ctx.moveTo(V[i], V[i + 1]); ctx.closePath(); ctx.clip(); ctx.translate(0, -53.2); ctx.scale(sg, 1); ctx.rotate(-th);
    const h = Math.min(6.9, 3.8 * Math.abs(Math.cos(th)) + 6.84 * Math.abs(Math.sin(th))), y = h - 2 * h * (0.04 + 1.02 * niveau), v = souffle ? 0.8 : 0.35;
    ctx.fillStyle = "#4fbd2e"; ctx.beginPath(); ctx.moveTo(-9, 10); for (let i = -9; i <= 9; i++) ctx.lineTo(i, vague(i, y, temps, v)); ctx.lineTo(9, 10); ctx.fill();
    ctx.fillStyle = "#a4ee62"; ctx.beginPath(); for (let i = -9; i <= 9; i++) ctx.lineTo(i, vague(i, y, temps, v)); for (let i = 9; i >= -9; i--) ctx.lineTo(i, vague(i, y, temps, v) + 1.1); ctx.fill();
    for (let i = 0; i < 5; i++) { const f = (temps * (souffle ? 1.6 : 0.5) + i * 0.37) % 1, by = h + (y - h) * f; if (by > y + 1.2) { ctx.beginPath(); ctx.arc((i - 2) * 2.5, by, 0.45 + (i % 3) * 0.22, 0, T); ctx.fill(); } }
    ctx.restore(); ctx.drawImage(I.vitre, -33, -88, 66, 59); ctx.restore();
  }
  function nuages(ctx, liste, temps) {   // chaque bouffée grossit en sortant, dérive un peu et s'efface
    if (!pret()) return; ctx.save(); ctx.beginPath(); ctx.rect(-4, -4, 648, 648); ctx.clip(); ctx.imageSmoothingQuality = "medium";
    for (const q of liste) {
      const a = (q.vie - q.reste) / 240, g = q.id * 2.4, d = 17 * Math.min(1, a), w = q.r * (2.3 + 0.9 * (q.id * 0.618 % 1)) * (0.34 + 0.66 * (1 - Math.pow(1 - Math.min(1, a / 0.7), 3))) * (1 + 0.04 * Math.sin(temps * 3 + q.id));
      ctx.save(); ctx.globalAlpha = 0.5 * lis(a / 0.08) * lis(q.reste / 216); ctx.translate(q.x + Math.sin(g) * d, q.y + Math.cos(g) * d - a * 5); ctx.rotate(Math.sin(g) * 0.5 + a * 0.12 * (q.id % 2 ? 1 : -1)); ctx.drawImage(BOUFFEES[q.id % 2], -w / 2, -w / 2, w, w); ctx.restore();
    }
    ctx.restore();
  }
  BVB.puante = { pret, cheminee, nuages };
})();
