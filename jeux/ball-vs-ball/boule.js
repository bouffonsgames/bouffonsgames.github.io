// Ball vs Ball : le volume des billes (à l'essai sur Poséidon seulement, pour comparer : option « volume » de dessinerBoule). Tout est peint une fois par couleur (et une fois par photo), puis seulement posé.
// BVB.boule.corps(p)         la bille nue, à la couleur du joueur
// BVB.boule.photo(im)        la photo bombée, fondue sur les bords
// BVB.boule.dessus(p, photo) ombre, lumière de bord et reflet, par-dessus la photo
(() => {
  const BVB = (window.BVB = window.BVB || {}), T = Math.PI * 2, N = 320, D = 104, R = 48, P = new WeakMap(), CORPS = [], DESSUS = [[], []];   // N pixels pour D unités
  const TONS = [["#ff8d8a", "#fb3b45", "#e01f33", "#a90f27", "#5e0519", "#ff9aa0"], ["#8fd2ff", "#2f9dff", "#1379e0", "#0a4fa6", "#04265c", "#9ad6ff"], ["#8ff5bd", "#25d57c", "#0fae5e", "#077541", "#023c22", "#a4f7cb"], ["#ffeb9c", "#ffc526", "#eea005", "#b56c00", "#643600", "#fff0b8"]];
  const toile = (f) => { const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"); g.scale(N / D, N / D); g.translate(D / 2, D / 2); f(g); return c; };
  const rad = (g, x0, y0, r0, x1, y1, r1, l) => { const q = g.createRadialGradient(x0, y0, r0, x1, y1, r1); l.forEach(([o, c]) => q.addColorStop(o, c)); return q; };
  const a = (h, al) => `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join()},${al})`;
  const rond = (g, f, r = R) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, T); g.fill(); };
  const corps = (p) => (CORPS[p % 4] ||= toile((g) => { const c = TONS[p % 4]; rond(g, rad(g, -15, -18, 2, -5, -6, R * 1.22, [[0, c[0]], [0.3, c[1]], [0.62, c[2]], [1, c[3]]])); }));
  function photo(im) {   // anneaux concentriques : le centre est un peu grossi, les bords se tassent, comme une image collée sur une boule
    let c = P.get(im); if (c) return c; const m = Math.min(im.naturalWidth || im.width, im.naturalHeight || im.height), W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, r = R - 2;
    c = toile((g) => {
      g.imageSmoothingQuality = "high";
      for (let i = 60; i > 0; i--) { const u = i / 60, s = Math.asin(u * 0.94) / Math.asin(0.94) / u, e = 2 * r / m / s; g.save(); g.beginPath(); g.arc(0, 0, r * u, 0, T); g.clip(); g.drawImage(im, -W * e / 2, -H * e / 2, W * e, H * e); g.restore(); }
      g.globalCompositeOperation = "destination-in"; rond(g, rad(g, 0, 0, 0, 0, 0, R, [[0, "#000"], [0.79, "#000"], [0.875, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0)"]]));
    }); P.set(im, c); return c;
  }
  const dessus = (p, ph) => (DESSUS[ph ? 1 : 0][p % 4] ||= toile((g) => {
    const c = TONS[p % 4]; g.beginPath(); g.arc(0, 0, R, 0, T); g.clip();
    rond(g, rad(g, -13, -16, R * 0.62, -13, -16, R * 1.5, ph ? [[0, a(c[3], 0)], [0.42, a(c[3], 0.06)], [0.74, a(c[4], 0.42)], [1, a(c[4], 0.74)]] : [[0, a(c[4], 0)], [0.45, a(c[4], 0.16)], [0.8, a(c[4], 0.6)], [1, a(c[4], 0.78)]]));   // ombre en bas à droite
    if (ph) { g.save(); g.translate(0, R * 0.98); g.scale(1.5, 1); rond(g, rad(g, 0, 0, 12, 0, 0, 24, [[0, a(c[3], 0.96)], [0.55, a(c[3], 0.86)], [1, a(c[3], 0)]]), 26); g.restore(); }   // la couleur du joueur remonte derrière les PV
    else rond(g, rad(g, 0, R * 0.95, 4, 0, R * 0.95, 34, [[0, a(c[4], 0.4)], [0.5, a(c[4], 0.25)], [1, a(c[4], 0)]]));
    rond(g, rad(g, 0, 0, R * 0.84, 0, 0, R, [[0, a(c[5], 0)], [0.6, a(c[5], 0.12)], [1, a(c[5], 0.62)]]));   // lumière qui revient sur le bord
    g.save(); g.translate(-17, -21); g.rotate(-0.75); g.scale(1, 0.66); rond(g, rad(g, 0, 0, 0, 0, 0, 21, [[0, `rgba(255,255,255,${ph ? 0.36 : 0.72})`], [0.35, `rgba(255,255,255,${ph ? 0.18 : 0.42})`], [1, "rgba(255,255,255,0)"]]), 21); g.restore();   // grand reflet doux
    g.save(); g.translate(-20.5, -25); g.rotate(-0.75); g.scale(1, 0.56); rond(g, rad(g, 0, 0, 3.4, 0, 0, 6.6, [[0, "rgba(255,255,255,.95)"], [1, "rgba(255,255,255,0)"]]), 7); g.restore();   // point de lumière net
  }));
  BVB.boule = { corps, photo, dessus, D };
})();
