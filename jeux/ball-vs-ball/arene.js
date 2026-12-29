// Ball vs Ball : rendu de l'arène, par thèmes de map (affichage seulement).
// La simulation garde seule la physique : terrain carré (640, 736 ou 832 selon le nombre de joueurs), murs aux bords. Ici on ne fait que dessiner.
// Le mur d'un thème (son « cadre ») est dessiné AUTOUR du terrain : une bille rebondit au pied du mur, comme avant.
//
// BVB.mapThemes[id]   un thème = palette + cadre (épaisseur du mur hors terrain, en unités) + couches statiques
//                     (code, ou image de décor pour une map hybride) + réaction des murs aux rebonds.
// BVB.arenaRenderer.creer({ taille, marge, theme, camps }) → arène :
//   arene.cadre                    épaisseur du mur autour du terrain : la vue fait taille + 2 × cadre
//   arene.fond(ctx, canvas, n)     couche statique, pré-rendue hors écran ; refaite seulement si la taille du canvas
//                                  ou le nombre de joueurs change (4 entrées au plus)
//   arene.tampon()                 tampon fixe d'impacts, un par combat affiché (alloué une fois)
//   arene.impact(tp, x, y, couleur, force)   une bille touche un mur (événement « mur » de la simulation)
//   arene.dessinerImpacts(ctx, tp) flash et onde sur le segment de mur touché (aucune allocation par image)
//   arene.dessus(ctx, canvas)      calque de mur par-dessus les effets, si le thème en a un
//   arene.choisir(id)              change de thème (vide le cache)
// Map hybride : déclarer images: { nom: "maps/xxx.png" } dans le thème et une couche qui dessine A.images.nom ;
// le cache est refait tout seul quand l'image arrive.
(() => {
  const BVB = (window.BVB = window.BVB || {});
  const TAU = Math.PI * 2;
  const horloge = () => (BVB.horloge ? BVB.horloge() : performance.now());   // BVB.horloge : temps ralenti de l'entraînement
  const themes = {};
  // Map en image : déclarer dans le thème  decor: { image: "maps/arena_final.png", dessus: "maps/arena_walls_overlay.png" (facultatif),
  //   jouable: { x, y, w, h } (facultatif : le terrain dans l'image, en pixels, si elle n'est pas calée comme l'export), lumieres: false (facultatif) }.
  //   image peut aussi être une fonction (taille) => chemin : une image par taille de terrain (640, 736, 832), sans rien étirer.
  // Tant que l'image n'est pas chargée (ou si elle manque), la map dessinée en code reste affichée. La physique ne lit jamais l'image.
  // Une seule image sert à toutes les tailles de terrain : le sol est agrandi, le mur garde son épaisseur, donc les bords tombent toujours juste.
  function theme(id, def) { themes[id] = { id, cadre: 0, ...def }; return themes[id]; }

  // ------------------------------------------------------------------ outils (pré-rendu uniquement)
  function alea(graine) { let a = graine >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); }
  // Octogone : carré du terrain agrandi de d, coins coupés de c.
  function octo(T, d, c) { const a = -d, b = T + d; return [a + c, a, b - c, a, b, a + c, b, b - c, b - c, b, a + c, b, a, b - c, a, a + c]; }
  function rr(g, x, y, l, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, l, h, r); else g.rect(x, y, l, h); }
  let tuileGrain = null;
  function grain() {   // une tuile 128 × 128 de bruit fin, répétée : béton propre, sans motif visible
    if (tuileGrain) return tuileGrain;
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), im = g.createImageData(128, 128), r = alea(7);
    for (let i = 0; i < im.data.length; i += 4) { const v = r() < 0.5 ? 0 : 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = Math.round(r() * 255); }
    g.putImageData(im, 0, 0);
    return (tuileGrain = c);
  }
  // Ligne d'un pixel réel, alignée sur la grille de l'écran (nette à toutes les tailles).
  function net(A, v) { return (Math.round((v + A.o) * A.k) + 0.5) / A.k - A.o; }
  function ligneH(g, A, x0, x1, y) { const yy = net(A, y); g.moveTo(x0, yy); g.lineTo(x1, yy); }
  function ligneV(g, A, x, y0, y1) { const xx = net(A, x); g.moveTo(xx, y0); g.lineTo(xx, y1); }
  // Couleur du camp qui possède un point du terrain (pour les accents du mur).
  function campEn(A, x, y) { for (const c of A.camps) if (x >= c.zone.x0 && x < c.zone.x1 && y >= c.zone.y0 && y < c.zone.y1) return c.couleur; return null; }

  // ------------------------------------------------------------------ couches réutilisables
  const couches = {
    // Dehors : dalles plus sombres derrière le mur (on ne les voit qu'aux coins et pendant les secousses).
    dehors(g, A) {
      const { T, p } = A, o = A.o;
      g.fillStyle = p.dehors; g.fillRect(-o, -o, T + 2 * o, T + 2 * o);
      g.strokeStyle = p.dehorsJoint; g.lineWidth = 1; g.beginPath();
      for (let v = -80; v <= T + 80; v += 80) { g.moveTo(v, -o); g.lineTo(v, T + o); g.moveTo(-o, v); g.lineTo(T + o, v); }
      g.stroke();
    },
    // Sol : béton clair désaturé, dalles de ton à peine différent, taches très douces et grain fin.
    sol(g, A) {
      const { T, p } = A;
      g.save(); g.beginPath(); g.rect(0, 0, T, T); g.clip();
      const d = g.createLinearGradient(0, 0, 0, T); d.addColorStop(0, p.solHaut); d.addColorStop(1, p.solBas);
      g.fillStyle = d; g.fillRect(0, 0, T, T);
      const r = alea(11);
      for (let y = 0; y < T; y += p.dalle) for (let x = 0; x < T; x += p.dalle) {
        const v = r() - 0.5; g.fillStyle = v > 0 ? `rgba(255,255,255,${(v * 0.09).toFixed(3)})` : `rgba(40,48,56,${(-v * 0.07).toFixed(3)})`;
        g.fillRect(x, y, p.dalle, p.dalle);
      }
      for (let i = 0; i < 40; i++) {
        const x = r() * T, y = r() * T, ra = 30 + r() * 110, cl = r() < 0.5, gr = g.createRadialGradient(x, y, 0, x, y, ra);
        gr.addColorStop(0, cl ? p.tache : "rgba(60,68,76,.03)"); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr; g.fillRect(x - ra, y - ra, ra * 2, ra * 2);
      }
      const l = g.createRadialGradient(T * 0.42, T * 0.3, 20, T / 2, T / 2, T * 0.75);   // lumière douce, coins un peu plus sombres
      l.addColorStop(0, "rgba(255,255,255,.07)"); l.addColorStop(0.6, "rgba(0,0,0,0)"); l.addColorStop(1, "rgba(30,36,44,.12)");
      g.fillStyle = l; g.fillRect(0, 0, T, T);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = p.grain; g.fillStyle = g.createPattern(grain(), "repeat"); g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.restore();
    },
    // Sous-grille fine + grille principale nette (lignes d'un pixel réel).
    grille(g, A) {
      const { T, p } = A;
      g.save(); g.beginPath(); g.rect(0, 0, T, T); g.clip(); g.lineWidth = 1 / A.k;
      g.strokeStyle = p.sousGrille; g.beginPath();
      for (let v = p.sous; v < T; v += p.sous) if (v % p.pas) { ligneV(g, A, v, 0, T); ligneH(g, A, 0, T, v); }
      g.stroke();
      g.strokeStyle = p.grille; g.beginPath();
      for (let v = p.pas; v < T; v += p.pas) { ligneV(g, A, v, 0, T); ligneH(g, A, 0, T, v); }
      g.stroke();
      g.restore();
    },
    // Repères de mesure : cadre intérieur gradué, cadre en pointillés, équerres, axes des camps et cible concentrique.
    reperes(g, A) {
      const { T, M, p } = A, R = p.anneaux, Rmax = R[0];
      g.save(); g.beginPath(); g.rect(0, 0, T, T); g.clip();
      // cadre de mesure, à 14 du mur, avec ses chiffres de distance (en cases de sous-grille depuis le centre)
      const i0 = 14;
      g.lineWidth = 1 / A.k; g.strokeStyle = p.trait; g.beginPath();
      ligneH(g, A, i0, T - i0, i0); ligneH(g, A, i0, T - i0, T - i0); ligneV(g, A, i0, i0, T - i0); ligneV(g, A, T - i0, i0, T - i0);
      for (const [a0, a1] of [[44, 140], [T - 140, T - 44]]) {   // petites règles près des coins
        ligneH(g, A, a0, a1, i0 + 8); ligneV(g, A, a0, i0 + 5, i0 + 11); ligneV(g, A, a1, i0 + 5, i0 + 11);
        ligneH(g, A, a0, a1, T - i0 - 8); ligneV(g, A, a0, T - i0 - 11, T - i0 - 5); ligneV(g, A, a1, T - i0 - 11, T - i0 - 5);
        ligneV(g, A, i0 + 8, a0, a1); ligneH(g, A, i0 + 5, i0 + 11, a0); ligneH(g, A, i0 + 5, i0 + 11, a1);
        ligneV(g, A, T - i0 - 8, a0, a1); ligneH(g, A, T - i0 - 11, T - i0 - 5, a0); ligneH(g, A, T - i0 - 11, T - i0 - 5, a1);
      }
      g.stroke();
      if (A.k * 8 >= 5.5) {   // les chiffres : seulement s'ils restent lisibles à cette taille
        g.fillStyle = p.chiffre; g.font = "600 8px system-ui, -apple-system, 'Segoe UI', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        for (const d of [80, 160]) {
          const t = String(d / p.sous);
          for (const s of [-1, 1]) { g.fillText(t, M + s * d, i0 + 9); g.fillText(t, M + s * d, T - i0 - 9); }
          g.fillText(t, i0 + 11, M - d); g.fillText(t, T - i0 - 11, M - d); g.fillText(t, i0 + 11, M + d); g.fillText(t, T - i0 - 11, M + d);
        }
        g.fillText("0", i0 + 11, M); g.fillText("0", T - i0 - 11, M);
      }
      // grandes équerres dans les coins du terrain
      g.lineWidth = 2.4; g.strokeStyle = p.equerre; g.lineCap = "square"; g.beginPath();
      const e = 26, l = 20;
      for (const [x, y, sx, sy] of [[e, e, 1, 1], [T - e, e, -1, 1], [e, T - e, 1, -1], [T - e, T - e, -1, -1]]) { g.moveTo(x, y + sy * l); g.lineTo(x, y); g.lineTo(x + sx * l, y); }
      g.stroke();
      // cadre en pointillés autour de la zone centrale, avec équerres doublées
      const q = p.zoneCentrale;
      g.lineWidth = 1.3; g.strokeStyle = p.pointilles; g.setLineDash([7, 6]); g.lineCap = "butt";
      g.strokeRect(q, q, T - 2 * q, T - 2 * q); g.setLineDash([]);
      g.lineWidth = 2.6; g.strokeStyle = p.equerre; g.beginPath();
      for (const [x, y, sx, sy] of [[q, q, 1, 1], [T - q, q, -1, 1], [q, T - q, 1, -1], [T - q, T - q, -1, -1]]) {
        g.moveTo(x, y + sy * 14); g.lineTo(x, y); g.lineTo(x + sx * 14, y);
      }
      g.stroke();
      g.lineWidth = 1.2; g.beginPath();
      for (const [x, y, sx, sy] of [[q - 7, q - 7, 1, 1], [T - q + 7, q - 7, -1, 1], [q - 7, T - q + 7, 1, -1], [T - q + 7, T - q + 7, -1, -1]]) {
        g.moveTo(x, y + sy * 9); g.lineTo(x, y); g.lineTo(x + sx * 9, y);
      }
      g.stroke();
      // axes centraux : la moitié de chaque camp en couleur (discrète), graduations tous les 32
      const [cA, cB] = p.axes, g0 = Rmax + 2;
      g.lineWidth = Math.max(1, 1.3 * A.k) / A.k;
      g.strokeStyle = cA; g.beginPath(); ligneH(g, A, 0, M - g0, M); ligneV(g, A, M, 0, M - g0); g.stroke();
      g.strokeStyle = cB; g.beginPath(); ligneH(g, A, M + g0, T, M); ligneV(g, A, M, M + g0, T); g.stroke();
      g.lineWidth = 1 / A.k;
      for (const [c, s] of [[cA, -1], [cB, 1]]) {
        g.strokeStyle = c; g.beginPath();
        for (let d = 32 * Math.ceil(g0 / 32); d < M - 16; d += 32) { g.moveTo(M + s * d, M - 3.5); g.lineTo(M + s * d, M + 3.5); g.moveTo(M - 3.5, M + s * d); g.lineTo(M + 3.5, M + s * d); }
        g.stroke();
      }
      // cible : anneaux concentriques, réticule et quatre repères en diagonale
      g.strokeStyle = p.cible; g.lineWidth = 1.3;
      for (const ra of R) { g.beginPath(); g.arc(M, M, ra, 0, TAU); g.stroke(); }
      g.lineWidth = 1 / A.k; g.beginPath(); ligneH(g, A, M - Rmax, M + Rmax, M); ligneV(g, A, M, M - Rmax, M + Rmax); g.stroke();
      g.lineWidth = 1.3; g.beginPath();
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); g.moveTo(M + c * (Rmax + 6), M + s * (Rmax + 6)); g.lineTo(M + c * (Rmax + 16), M + s * (Rmax + 16)); }
      g.stroke();
      g.restore();
    },
    // Ombre des murs sur le sol (le terrain est au fond d'une chambre).
    ombreMurs(g, A) {
      const { T } = A, o = 18;
      for (let i = 0; i < 4; i++) {
        const gr = i === 0 ? g.createLinearGradient(0, 0, 0, o) : i === 1 ? g.createLinearGradient(0, T, 0, T - o) : i === 2 ? g.createLinearGradient(0, 0, o, 0) : g.createLinearGradient(T, 0, T - o, 0);
        gr.addColorStop(0, i === 0 ? "rgba(20,26,32,.30)" : "rgba(20,26,32,.2)"); gr.addColorStop(1, "rgba(20,26,32,0)");
        g.fillStyle = gr; if (i < 2) g.fillRect(0, i ? T - o : 0, T, o); else g.fillRect(i === 2 ? 0 : T - o, 0, o, T);
      }
    },
    // Le mur de confinement : rebord plat, faces biseautées qui descendent vers le sol, joints, plaques, fentes,
    // rayures de sécurité et accents lumineux des camps (leur lueur reste dans le mur, jamais sur le terrain).
    mur(g, A) {
      const { T, M, p } = A, C = A.C, H = p.rebord, F = C - H, ci = p.chanfrein;   // F : profondeur du biseau
      const ext = octo(T, C, p.coinExterieur), int = octo(T, F, ci);
      // rebord (dessus du mur) : l'anneau entre le bord extérieur et le haut du biseau
      g.save(); g.beginPath(); g.moveTo(ext[0], ext[1]); for (let i = 2; i < 16; i += 2) g.lineTo(ext[i], ext[i + 1]); g.closePath();
      g.moveTo(int[0], int[1]); for (let i = 2; i < 16; i += 2) g.lineTo(int[i], int[i + 1]); g.closePath(); g.clip("evenodd");
      poly(g, ext); g.fillStyle = p.rebordBord; g.fill();
      poly(g, octo(T, C - 1.2, p.coinExterieur - 0.5));
      const dr = g.createLinearGradient(-C, -C, T + C, T + C); dr.addColorStop(0, p.rebordClair); dr.addColorStop(1, p.rebordSombre);
      g.fillStyle = dr; g.fill();
      g.lineWidth = 0.8; g.strokeStyle = "rgba(255,255,255,.35)"; poly(g, octo(T, C - 1.8, p.coinExterieur - 0.7)); g.stroke();
      g.restore();
      // faces biseautées : une par mur, plus une petite facette à chaque coin
      const a = -F, b = T + F, faces = [
        [[a + ci, a, b - ci, a, T, 0, 0, 0], p.faceHaut, [0, a, 0, 0]], [[b, a + ci, b, b - ci, T, T, T, 0], p.faceDroite, [b, 0, T, 0]],
        [[b - ci, b, a + ci, b, 0, T, T, T], p.faceBas, [0, b, 0, T]], [[a, b - ci, a, a + ci, 0, 0, 0, T], p.faceGauche, [a, 0, 0, 0]],
      ];
      for (const [pts, [c0, c1], [x0, y0, x1, y1]] of faces) {
        const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
        poly(g, pts); g.fillStyle = gr; g.fill();
      }
      for (const pts of [[b - ci, a, b, a + ci, T, 0], [b, b - ci, b - ci, b, T, T], [a + ci, b, a, b - ci, 0, T], [a, a + ci, a + ci, a, 0, 0]]) { poly(g, pts); g.fillStyle = p.facetteCoin; g.fill(); }
      // arêtes : bord du rebord et lignes de coin
      g.lineWidth = 1; g.strokeStyle = p.arete; poly(g, int); g.stroke();
      g.lineWidth = 0.8; g.strokeStyle = p.joint; g.beginPath();
      for (const [x, y, u, v] of [[a + ci, a, 0, 0], [b - ci, a, T, 0], [b, a + ci, T, 0], [b, b - ci, T, T], [b - ci, b, T, T], [a + ci, b, 0, T], [a, b - ci, 0, T], [a, a + ci, 0, 0]]) { g.moveTo(x, y); g.lineTo(u, v); }
      g.stroke();
      // joints des panneaux (sur le rebord et le biseau), tous les quarts de mur
      for (let v = p.panneau; v < T; v += p.panneau) {
        g.lineWidth = 1; g.strokeStyle = p.joint; g.beginPath();
        g.moveTo(v - 1, -C + 1); g.lineTo(v - 1, 0); g.moveTo(v - 1, T); g.lineTo(v - 1, T + C - 1); g.moveTo(-C + 1, v - 1); g.lineTo(0, v - 1); g.moveTo(T, v - 1); g.lineTo(T + C - 1, v - 1);
        g.stroke();
        g.strokeStyle = "rgba(255,255,255,.28)"; g.beginPath();
        g.moveTo(v, -C + 1); g.lineTo(v, 0); g.moveTo(v, T); g.lineTo(v, T + C - 1); g.moveTo(-C + 1, v); g.lineTo(0, v); g.moveTo(T, v); g.lineTo(T + C - 1, v);
        g.stroke();
      }
      // fentes : petites encoches sombres sur le rebord, de part et d'autre des joints
      g.fillStyle = p.fente;
      const yR = -C + H / 2;
      for (let v = p.panneau; v < T; v += p.panneau) for (const s of [-1, 1]) {
        const x = v + s * 7;
        rr(g, x - 1.1, yR - 3.5, 2.2, 7, 1); g.fill(); rr(g, x - 1.1, T - yR - 3.5, 2.2, 7, 1); g.fill();
        rr(g, yR - 3.5, x - 1.1, 7, 2.2, 1); g.fill(); rr(g, T - yR - 3.5, x - 1.1, 7, 2.2, 1); g.fill();
      }
      // rayures de sécurité près des coins
      g.save(); g.strokeStyle = p.rayures; g.lineWidth = 1.2; g.beginPath();
      for (const [x0, y0] of [[24, yR], [T - 56, yR], [24, T - yR], [T - 56, T - yR]]) for (let i = 0; i < 8; i++) { const x = x0 + i * 4; g.moveTo(x, y0 + 2.5); g.lineTo(x + 2.5, y0 - 2.5); }
      for (const [x0, y0] of [[yR, 24], [yR, T - 56], [T - yR, 24], [T - yR, T - 56]]) for (let i = 0; i < 8; i++) { const y = y0 + i * 4; g.moveTo(x0 - 2.5, y); g.lineTo(x0 + 2.5, y + 2.5); }
      g.stroke(); g.restore();
      // plaques centrales (milieu de chaque mur), légèrement en relief
      const plaque = (x, y, l, h) => {
        g.fillStyle = "rgba(20,26,32,.25)"; rr(g, x - l / 2 + 0.6, y - h / 2 + 1, l, h, 2.5); g.fill();
        const gp = g.createLinearGradient(x, y - h / 2, x, y + h / 2); gp.addColorStop(0, p.plaqueClair); gp.addColorStop(1, p.plaqueSombre);
        g.fillStyle = gp; rr(g, x - l / 2, y - h / 2, l, h, 2.5); g.fill(); g.lineWidth = 0.8; g.strokeStyle = p.joint; g.stroke();
      };
      plaque(M, -F + 1, 112, 7); plaque(M, T + F - 1, 112, 7); plaque(-F + 1, M, 7, 112); plaque(T + F - 1, M, 7, 112);
      g.fillStyle = p.fente;
      for (const s of [-1, 1]) { rr(g, M + s * 38 - 6, -F - 0.6, 12, 2.2, 1); g.fill(); rr(g, M + s * 38 - 6, T + F - 1.6, 12, 2.2, 1); g.fill(); rr(g, -F - 0.6, M + s * 38 - 6, 2.2, 12, 1); g.fill(); rr(g, T + F - 1.6, M + s * 38 - 6, 2.2, 12, 1); g.fill(); }
      // rainure au pied du mur, avec de petites agrafes
      g.lineWidth = 2.6; g.strokeStyle = p.rainure; g.strokeRect(-1.3, -1.3, T + 2.6, T + 2.6);
      g.lineWidth = 0.8; g.strokeStyle = "rgba(255,255,255,.3)"; g.strokeRect(-3.4, -3.4, T + 6.8, T + 6.8);
      g.fillStyle = p.agrafe;
      for (let v = p.panneau / 2; v < T; v += p.panneau) { g.fillRect(v - 4, -2.4, 8, 1.6); g.fillRect(v - 4, T + 0.8, 8, 1.6); g.fillRect(-2.4, v - 4, 1.6, 8); g.fillRect(T + 0.8, v - 4, 1.6, 8); }
      // étiquette, sur le rebord du haut (seulement si elle reste lisible)
      if (p.etiquette && A.k * 6.5 >= 5) {
        g.fillStyle = p.texte; g.font = "700 6.5px system-ui, -apple-system, 'Segoe UI', sans-serif"; g.textAlign = "right"; g.textBaseline = "middle";
        g.fillText(p.etiquette, T - 196, yR + 0.5);
      }
    },
    // Lumières des camps, dans le mur. À part, car elles dépendent du nombre de joueurs : elles se posent aussi sur une map en image.
    lumieres(g, A) {
      const { T, M, p } = A, C = A.C, H = p.rebord, F = C - H, yR = -C + H / 2;
      // accents des camps : barres lumineuses encastrées (sur le rebord et sur le biseau), près des coins
      const yB = -F / 2;
      const barres = [
        [60, yR, 44, 0, 60, 1], [T - 104, yR, 44, 0, T - 60, 1], [60, T - yR, 44, 0, 60, T - 1], [T - 104, T - yR, 44, 0, T - 60, T - 1],
        [70, yB, 50, 0, 60, 1], [T - 120, yB, 50, 0, T - 60, 1], [70, T - yB, 50, 0, 60, T - 1], [T - 120, T - yB, 50, 0, T - 60, T - 1],
        [yR, 60, 44, 1, 1, 60], [yR, T - 104, 44, 1, 1, T - 60], [T - yR, 60, 44, 1, T - 1, 60], [T - yR, T - 104, 44, 1, T - 1, T - 60],
        [yB, 70, 50, 1, 1, 60], [yB, T - 120, 50, 1, 1, T - 60], [T - yB, 70, 50, 1, T - 1, 60], [T - yB, T - 120, 50, 1, T - 1, T - 60],
      ];
      if (A.n === 3) barres.push([M - 22, yR, 44, 0, M, 1], [M - 22, T - yR, 44, 0, M, T - 1]);   // camp du milieu à 3 joueurs
      g.save(); g.beginPath(); g.rect(-A.o, -A.o, T + 2 * A.o, T + 2 * A.o); g.rect(0, 0, T, T); g.clip("evenodd");   // rien ne déborde sur le terrain
      for (const [x, y, l, vert, px, py] of barres) {
        const c = campEn(A, px, py); if (!c) continue;
        const w = vert ? 3.2 : l, h = vert ? l : 3.2, x0 = vert ? x - 1.6 : x, y0 = vert ? y : y - 1.6;
        g.fillStyle = p.logement; rr(g, x0 - 1.4, y0 - 1.4, w + 2.8, h + 2.8, 2.4); g.fill();
        if (BVB.halo) { g.globalAlpha = 0.55; g.globalCompositeOperation = "lighter"; g.drawImage(BVB.halo(c), x0 - 8, y0 - 8, w + 16, h + 16); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; }
        g.fillStyle = c; rr(g, x0, y0, w, h, 1.6); g.fill();
        g.fillStyle = "rgba(255,255,255,.55)"; rr(g, x0 + (vert ? 0.9 : 3), y0 + (vert ? 3 : 0.9), vert ? 1.2 : w - 6, vert ? h - 6 : 1.2, 0.6); g.fill();
      }
      g.restore();
    },
  };

  // ------------------------------------------------------------------ Map 1 : chambre d'essai, secteur 01
  const SENS = [-1, 1];
  theme("test_clair", {   // version béton clair, gardée en réserve
    nom: "Map 1 · Chambre d'essai (claire)",
    cadre: 32,
    palette: {
      dehors: "#7d848a", dehorsJoint: "rgba(40,46,52,.35)",
      solHaut: "#b4b9be", solBas: "#a9aeb3", dalle: 160, grain: 0.035, tache: "rgba(255,255,255,.045)",
      sous: 16, pas: 80, sousGrille: "rgba(70,80,90,.13)", grille: "rgba(60,70,80,.3)",
      trait: "rgba(60,68,78,.38)", chiffre: "rgba(52,60,70,.62)", equerre: "rgba(56,64,74,.58)", pointilles: "rgba(56,64,74,.5)", zoneCentrale: 128,
      axes: ["rgba(214,58,74,.62)", "rgba(46,118,214,.62)"], anneaux: [56, 41, 23, 9], cible: "rgba(56,64,74,.62)",
      rebord: 12, chanfrein: 12, coinExterieur: 20, panneau: 160, rebordBord: "#5e656c", rebordClair: "#d6dadd", rebordSombre: "#b2b7bc",
      faceHaut: ["#a2a8ae", "#8d9399"], faceBas: ["#c8ccd0", "#bcc1c5"], faceGauche: ["#b6bbc0", "#a7adb2"], faceDroite: ["#a4aab0", "#959ba1"], facetteCoin: "#9ea4aa",
      arete: "rgba(255,255,255,.55)", joint: "rgba(60,68,76,.55)", fente: "#4e555c", rayures: "rgba(60,68,76,.5)", rainure: "#4a5158", agrafe: "rgba(200,206,212,.8)",
      plaqueClair: "#c9cdd1", plaqueSombre: "#a9aeb3", logement: "#4b5258",
      texte: "rgba(56,64,72,.7)", etiquette: "CHAMBRE D'ESSAI // SECTEUR 01",
      texteSol: "rgba(40,48,58,.72)", texteSolFort: "#2a323b", separation: "rgba(40,48,58,.45)", visee: "rgba(40,48,58,.4)",
      impact: "#ffffff",
    },
    couches: [couches.dehors, couches.sol, couches.grille, couches.reperes, couches.ombreMurs, couches.mur, couches.lumieres],
    // Rebond : flash court sur le segment de mur touché (teinté par la bille) et deux fines ondes qui filent le long du mur.
    // Tout reste dans le mur, hors du terrain : rien ne passe sur les billes ni sur leurs hitboxes.
    impact(ctx, im, age, halo) {
      const F = this.cadre - this.palette.rebord, f = im.f, tx = -im.ny, ty = im.nx;   // (tx, ty) : le long du mur
      const bx = im.x - im.nx * F * 0.5, by = im.y - im.ny * F * 0.5;   // milieu du biseau
      const gx = im.x - im.nx * 1.5, gy = im.y - im.ny * 1.5;           // la rainure
      // sur un mur clair, la couleur se pose normalement (en additif elle virerait au blanc) ; seul le cœur s'additionne
      if (age < 0.2) {
        const u = 1 - age / 0.2, L = 120;
        ctx.globalAlpha = u * u * 0.7 * f;
        if (im.nx) ctx.drawImage(halo(im.c), bx - F * 0.5, by - L / 2, F, L); else ctx.drawImage(halo(im.c), bx - L / 2, by - F * 0.5, L, F);
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = u * f; ctx.fillStyle = this.palette.impact;
        const lc = 18 + 50 * u;   // la rainure s'allume
        if (im.nx) ctx.fillRect(gx - 1, gy - lc / 2, 2, lc); else ctx.fillRect(gx - lc / 2, gy - 1, lc, 2);
      }
      const u = age / 0.4;
      if (u < 1) {
        const d = 10 + 150 * u, l = 16 * (1 - u) + 4;
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.9 * (1 - u) * f; ctx.fillStyle = im.c;
        for (const s of SENS) {
          const cx = gx + tx * d * s, cy = gy + ty * d * s;
          if (im.nx) ctx.fillRect(cx - 1.2, cy - l / 2, 2.4, l); else ctx.fillRect(cx - l / 2, cy - 1.2, l, 2.4);
        }
      }
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    },
  });

  // Version affichée : la même chambre en bleu nuit (les effets en lumière additive y gardent leurs couleurs).
  theme("test", { ...themes.test_clair, nom: "Map 1 · Chambre d'essai", palette: { ...themes.test_clair.palette,
    dehors: "#0a0f26", dehorsJoint: "rgba(120,150,230,.12)",
    solHaut: "#1d295c", solBas: "#121a42", grain: 0.03,
    sousGrille: "rgba(140,170,255,.055)", grille: "rgba(140,170,255,.15)",
    trait: "rgba(160,185,255,.24)", chiffre: "rgba(180,200,255,.5)", equerre: "rgba(170,192,255,.42)", pointilles: "rgba(160,185,255,.32)",
    axes: ["rgba(255,88,106,.55)", "rgba(80,165,255,.6)"], cible: "rgba(165,190,255,.38)",
    rebordBord: "#0b1130", rebordClair: "#3d4c8a", rebordSombre: "#27336a",
    faceHaut: ["#1c2652", "#141c40"], faceBas: ["#33417c", "#2a366c"], faceGauche: ["#2a366b", "#212b59"], faceDroite: ["#202a58", "#19224a"], facetteCoin: "#222d5e",
    arete: "rgba(150,178,255,.42)", joint: "rgba(6,10,30,.7)", fente: "#0c1230", rayures: "rgba(150,178,255,.35)", rainure: "#080d24", agrafe: "rgba(130,155,225,.6)",
    plaqueClair: "#465596", plaqueSombre: "#2d3a74", logement: "#0a0f28",
    texte: "rgba(185,203,255,.65)",
    texteSol: "rgba(225,233,255,.75)", texteSolFort: "#ffffff", separation: "rgba(200,215,255,.45)", visee: "rgba(220,230,255,.4)",
    tache: "rgba(110,145,255,.04)",
  } });

  // Map du jeu (choisie le 29 décembre) : l'image « Ardoise ». La palette sert aux textes posés sur le sol et à la map en code, dans les mêmes tons, montrée le temps que l'image arrive.
  theme("ardoise", { ...themes.test, nom: "Ardoise",
    decor: { image: "maps/ardoise.webp", jouable: { x: 101, y: 101, w: 1846, h: 1846 } },
    palette: { ...themes.test.palette,
      dehors: "#0f1318", dehorsJoint: "rgba(159,182,216,.1)", solHaut: "#1e2631", solBas: "#171c25",
      sousGrille: "rgba(159,182,216,.06)", grille: "rgba(159,182,216,.15)", trait: "rgba(159,182,216,.24)", chiffre: "rgba(180,200,228,.5)", equerre: "rgba(159,182,216,.45)", pointilles: "rgba(159,182,216,.35)",
      axes: ["rgba(159,182,216,.4)", "rgba(159,182,216,.4)"], cible: "rgba(159,182,216,.42)", tache: "rgba(120,150,190,.04)",
      rebordBord: "#12161d", rebordClair: "#66779a", rebordSombre: "#465469", faceHaut: ["#2c3543", "#212833"], faceBas: ["#4a586e", "#3e4a5d"], faceGauche: ["#3e4a5d", "#323c4c"], faceDroite: ["#323c4c", "#28303d"], facetteCoin: "#364153",
      arete: "rgba(190,210,240,.42)", joint: "rgba(8,11,16,.7)", fente: "#12161d", rayures: "rgba(190,210,240,.3)", rainure: "#0c0f14", agrafe: "rgba(159,182,216,.5)", plaqueClair: "#66779a", plaqueSombre: "#465469", logement: "#10141a" } });

  // Temple de jade (29 décembre) : dessin maison repeint par Gemini. Pour l'instant, seulement au choix dans la simulation. Pas de lumières de camps (demandé).
  theme("temple", { ...themes.ardoise, nom: "Temple de jade",
    decor: { image: (taille) => `maps/temple-${taille}.webp`, lumieres: false },
    palette: { ...themes.ardoise.palette, dehors: "#0c1a20", solHaut: "#1b3a44", solBas: "#132b35",
      rebordBord: "#0c2524", rebordClair: "#3a8a78", rebordSombre: "#235f55", faceHaut: ["#1d4f49", "#163d3a"], faceBas: ["#2c6f64", "#235a52"], faceGauche: ["#286458", "#1f5049"], faceDroite: ["#1f5049", "#183f3b"], facetteCoin: "#22574f",
      plaqueClair: "#c8433a", plaqueSombre: "#8a2028", texteSol: "rgba(232,244,238,.8)" } });

  // Désert (29 décembre) : dessin de Gemini choisi par l'utilisateur, remis par outils/bvb_map_desert.py sur le plan commun à toutes les maps
  // (bord de 32, même pièce aux 4 coins, un ornement au milieu de chaque côté, un motif rond au centre). Seulement au choix dans la simulation.
  theme("desert", { ...themes.ardoise, nom: "Désert",
    decor: { image: (taille) => `maps/desert-${taille}.webp?v=2`, lumieres: false },
    palette: { ...themes.ardoise.palette, dehors: "#4a3320", solHaut: "#a98650", solBas: "#8f6e40",
      rebordBord: "#5a3d22", rebordClair: "#e0b873", rebordSombre: "#b98f52", faceHaut: ["#8a6238", "#74502c"], faceBas: ["#c79a5a", "#ab8049"], faceGauche: ["#a87d46", "#8f6838"], faceDroite: ["#a87d46", "#8f6838"], facetteCoin: "#9a7040",
      plaqueClair: "#e8c587", plaqueSombre: "#a87d46", texteSol: "rgba(255,248,232,.9)" } });

  // ------------------------------------------------------------------ le renderer
  function creer({ taille = 640, marge = 12, theme: id = "test", camps = () => [] } = {}) {
    let th = themes[id] || themes.test;
    const cache = new Map(), images = {}, IMPACTS = 12, DUREE = 0.45;

    function chargerImages() {
      const D = th.decor, liste = { ...th.images }; if (D?.image) liste.decor = typeof D.image === "function" ? D.image(taille) : D.image; if (D?.dessus) liste.dessus = D.dessus;
      for (const [nom, src] of Object.entries(liste)) {
        if (images[nom] !== undefined) continue;
        images[nom] = null;
        const im = new Image(); im.onload = () => { images[nom] = im; calque = null; cache.clear(); }; im.src = src;
      }
    }
    // Pose une image de map par morceaux, calés au pixel près sur le terrain : les coins (mur + decor.coin unités de sol) gardent leur taille,
    // le milieu s'étire avec le terrain. sol = false : le mur seulement.
    function poserImage(g, im, k, o, sol) {
      const C = th.cadre, L = im.naturalWidth || im.width, H = im.naturalHeight || im.height, q = C / ((typeof th.decor.image === "function" ? taille : 640) + 2 * C), b = th.decor.coin ?? 20;
      const j = th.decor.jouable || { x: L * q, y: H * q, w: L * (1 - 2 * q), h: H * (1 - 2 * q) }, bx = j.w * b / 640, by = j.h * b / 640;
      const sx = [0, j.x, j.x + bx, j.x + j.w - bx, j.x + j.w, L], sy = [0, j.y, j.y + by, j.y + j.h - by, j.y + j.h, H];
      const d = [o - C, o, o + b, o + taille - b, o + taille, o + taille + C].map((v) => Math.round(v * k)), dedans = (i) => i > 0 && i < 4;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
        if (!sol && dedans(x) && dedans(y)) continue;
        g.drawImage(im, sx[x], sy[y], sx[x + 1] - sx[x], sy[y + 1] - sy[y], d[x], d[y], d[x + 1] - d[x], d[y + 1] - d[y]);
      }
      g.restore();
    }
    function construire(px, n) {
      const C = th.cadre, vue = taille + 2 * C, k = px / vue, o = C + marge;   // o : du bord du cache au coin du terrain
      const c = document.createElement("canvas"); c.width = c.height = Math.round((taille + 2 * o) * k);
      const g = c.getContext("2d");
      const A = { T: taille, M: taille / 2, k, o, C, marge, n, p: th.palette, camps: camps(n), images };
      g.setTransform(k, 0, 0, k, o * k, o * k);
      const couche = (f) => { g.save(); f(g, A); g.restore(); };
      if (images.decor) { couche(couches.dehors); poserImage(g, images.decor, k, o, true); if (th.decor.lumieres !== false) couche(couches.lumieres); }
      else for (const f of th.couches) couche(f);
      return c;
    }
    function fond(ctx, canvas, n = 2) {
      const px = canvas.width, cle = px * 8 + n;
      let c = cache.get(cle);
      if (!c) {
        chargerImages();
        if (cache.size >= 4) cache.delete(cache.keys().next().value);
        c = construire(px, n); cache.set(cle, c);
      }
      const o = th.cadre + marge;
      ctx.drawImage(c, -o, -o, taille + 2 * o, taille + 2 * o);
    }
    // Calque de mur par-dessus les effets (facultatif). Il ne couvre jamais le terrain : les billes et les PV restent visibles.
    let calque = null, calquePx = 0;
    function dessus(ctx, canvas) {
      if (!images.dessus) return;
      const C = th.cadre, vue = taille + 2 * C;
      if (!calque || calquePx !== canvas.width) { calque = document.createElement("canvas"); calque.width = calque.height = calquePx = canvas.width; poserImage(calque.getContext("2d"), images.dessus, calquePx / vue, C, false); }
      ctx.drawImage(calque, -C, -C, vue, vue);
    }
    function tampon() { return { tete: 0, liste: Array.from({ length: IMPACTS }, () => ({ t0: -1e9, x: 0, y: 0, nx: 0, ny: 0, c: "#ffffff", f: 1 })) }; }
    function impact(tp, x, y, couleur = "#ffffff", force = 1) {
      if (!tp) return;
      const im = tp.liste[tp.tete]; tp.tete = (tp.tete + 1) % IMPACTS;
      im.t0 = horloge(); im.x = x; im.y = y; im.c = couleur; im.f = force;
      im.nx = x <= 0.5 ? 1 : x >= taille - 0.5 ? -1 : 0; im.ny = im.nx ? 0 : y <= 0.5 ? 1 : y >= taille - 0.5 ? -1 : 0;
      if (!im.nx && !im.ny) im.t0 = -1e9;   // pas sur un mur : rien à montrer
    }
    function dessinerImpacts(ctx, tp) {
      const halo = BVB.halo;
      if (!th.impact || !tp || !halo) return;
      const t = horloge();
      ctx.save();
      for (let i = 0; i < IMPACTS; i++) { const im = tp.liste[i], age = (t - im.t0) / 1000; if (age >= 0 && age < DUREE) th.impact(ctx, im, age, halo); }
      ctx.restore();
    }
    function choisir(id2) { if (themes[id2]) { th = themes[id2]; for (const nom in images) delete images[nom]; calque = null; cache.clear(); } }
    return { fond, dessus, tampon, impact, dessinerImpacts, choisir, get theme() { return th; }, get cadre() { return th.cadre; }, vider: () => cache.clear() };
  }

  BVB.mapThemes = themes;
  BVB.arenaRenderer = { creer, theme, couches };
})();
