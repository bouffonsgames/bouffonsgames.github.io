// Personnalisation : thème du site, pseudo coloré, cadre de photo, skins de jeu (bombe, dés).
// Choisie dans la page profil, enregistrée dans joueurs.cosmetiques, visible par les autres joueurs.
// À charger juste après compte.js, sur toutes les pages.
//
// Pour un jeu :
//   BG.perso.skin(idJoueur, "bombe")   -> identifiant du skin choisi par ce joueur (ou "classique")
//   BG.perso.charger([ids])            -> va chercher les choix de ces joueurs (promesse)
//   BG.perso.htmlDe(valeur, skin)      -> un dé en HTML (1 à 6) avec le skin demandé (pour le Monopoly)
//   BG.perso.styleBombe(skin)          -> variables CSS de la bombe (couleurs du corps, de la mèche…)
// Les éléments [data-joueur="<id>"] reçoivent automatiquement photo, cadre et pseudo coloré.
(function () {
  if (!window.BG) return;

  // ---------------------------------------------------------------- Catalogue
  // prix : en pièces, pour plus tard (boutique). Pour l'instant tout est débloqué.
  const CATALOGUE = {
    theme: [
      { id: "classique", nom: "Clair", prix: 0, apercu: ["#F3F0EA", "#FF6A2B", "#8E4EC6"] },
      { id: "dark", nom: "Sombre", prix: 0, sombre: true, apercu: ["#1E1F22", "#5B5FC7", "#FF6A2B"] },
    ],
    nom: [
      { id: "classique", nom: "Normal", prix: 0 },
      { id: "or", nom: "Doré", prix: 500 },
      { id: "arc", nom: "Arc-en-ciel", prix: 800 },
      { id: "feu", nom: "Feu", prix: 400 },
      { id: "ocean", nom: "Océan", prix: 400 },
      { id: "neon", nom: "Néon", prix: 600 },
      { id: "galaxie", nom: "Galaxie", prix: 600 },
    ],
    cadre: [
      { id: "aucun", nom: "Aucun", prix: 0 },
      { id: "or", nom: "Or", prix: 400 },
      { id: "argent", nom: "Argent", prix: 250 },
      { id: "arc", nom: "Arc-en-ciel", prix: 700 },
      { id: "feu", nom: "Flammes", prix: 500 },
      { id: "glace", nom: "Glace", prix: 500 },
      { id: "neon", nom: "Néon", prix: 600 },
    ],
    bombe: [
      { id: "classique", nom: "Classique", prix: 0, c: ["#5B5670", "#26232F", "#0E0C13"], col: "#3A3646", meche: "#C9A36B" },
      { id: "or", nom: "Lingot", prix: 600, c: ["#FFF1B8", "#E0A82E", "#7A4E08"], col: "#8A5A10", meche: "#E9D3A0" },
      { id: "dynamite", nom: "Dynamite", prix: 300, c: ["#FF9A88", "#D92B2B", "#560808"], col: "#7A1010", meche: "#F2D49B" },
      { id: "glace", nom: "Glaçon", prix: 400, c: ["#F2FDFF", "#86D8F2", "#1E6D93"], col: "#3D8DB3", meche: "#BFEFFF", texte: "#0B3A52" },
      { id: "neon", nom: "Néon", prix: 500, c: ["#E7A8FF", "#8A2BE2", "#24064F"], col: "#4B1590", meche: "#FF5BC8", lueur: "#C04BFF" },
      { id: "pasteque", nom: "Pastèque", prix: 400, c: ["#9BE07F", "#2F9A3E", "#0E4A1B"], col: "#1E6A2A", meche: "#7A5230", motif: "rayures" },
      { id: "galaxie", nom: "Galaxie", prix: 700, c: ["#6C7BFF", "#25236B", "#07061C"], col: "#1A1850", meche: "#B8C2FF", motif: "etoiles" },
    ],
    des: [
      { id: "classique", nom: "Classique", prix: 0, fond: "#FFFFFF", point: "#111114", bord: "#D9D9DF" },
      { id: "casino", nom: "Casino", prix: 300, fond: "#D7263D", point: "#FFFFFF", bord: "#8E1022", brillant: true },
      { id: "onyx", nom: "Onyx", prix: 400, fond: "#16161B", point: "#F5C542", bord: "#000000" },
      { id: "or", nom: "Or", prix: 600, fond: "linear-gradient(140deg,#FFF1B8,#E0A82E 55%,#B07A12)", point: "#4A3200", bord: "#9A6A0E" },
      { id: "glace", nom: "Glace", prix: 400, fond: "linear-gradient(140deg,#F4FDFF,#A6E3F5)", point: "#0B3A52", bord: "#6CC3E0", brillant: true },
      { id: "neon", nom: "Néon", prix: 500, fond: "#1B0B33", point: "#FF5BC8", bord: "#8A2BE2", lueur: true },
    ],
  };
  const DEFAUT = { theme: "classique", nom: "classique", cadre: "aucun", bombe: "classique", des: "classique" };
  const trouver = (cat, id) => CATALOGUE[cat]?.find((x) => x.id === id) || CATALOGUE[cat]?.find((x) => x.id === DEFAUT[cat]);

  // ---------------------------------------------------------------- Mes choix
  const mesChoix = () => {
    const c = { ...DEFAUT, ...(BG.joueur?.cosmetiques || {}) };
    c.theme = ALIAS[c.theme] || (c.theme === "dark" ? "dark" : "classique");
    return c;
  };

  // Polices propres à certains thèmes (chargées seulement pour eux).
  // Anciens thèmes (retirés) : les sombres deviennent « Sombre », les clairs reviennent au mode clair.
  const ALIAS = { minuit: "dark", neon: "dark", arcade: "dark", foret: "dark", volcan: "dark" };

  function appliquerTheme(id) {
    id = ALIAS[id] || id;
    const th = id && id !== "classique" ? CATALOGUE.theme.find((x) => x.id === id) : null;
    const html = document.documentElement;
    if (th) html.dataset.theme = th.id; else delete html.dataset.theme;
    if (th?.sombre) html.dataset.sombre = ""; else delete html.dataset.sombre;
    try { th ? localStorage.setItem("bg_theme", th.id) : localStorage.removeItem("bg_theme"); } catch {}
    if (th?.sombre) genererSombre();
  }

  // ---------------------------------------------------------------- Thèmes sombres
  // Plutôt que d'inverser la page (images grisâtres, couleurs bizarres), on relit chaque règle de style du site et on
  // en écrit la version sombre : fond blanc -> panneau gris foncé, texte noir -> texte clair, traits clairs -> traits sombres.
  // Les blocs déjà sombres (cartes des jeux, podium, notifications…) ne bougent pas. Le résultat est gardé par page
  // pour s'afficher dès le chargement suivant, sans flash blanc.
  const ILOTS_SOMBRES = /\.(cf|cf-[a-z-]+|carte\.dispo|notif|carte-profil|ba-session|bombe|de|bandeau-salon|reprendre-partie|rp-[a-z]+|profil-haut|svg-bombe|fleche|nouveau|chiffre|grand-avatar|a-photo|cadre|ap-[a-z]+|option-apercu|gb-tableau|dessin-recu|ardoise|toile)\b|\[data-sombre\]|\[data-theme/;
  const couleur = (v) => {
    v = (v || "").trim().toLowerCase();
    if (v === "white") return [255, 255, 255, 1];
    if (v === "black") return [0, 0, 0, 1];
    let m = v.match(/^#([0-9a-f]{3,8})$/);
    if (m) {
      let h = m[1];
      if (h.length <= 4) h = [...h].map((c) => c + c).join("");
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
    if (!m) return null;
    const a = m[4] == null ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [+m[1], +m[2], +m[3], a];
  };
  const lum = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const sat = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  const avecAlpha = (base, a) => (a >= 0.999 ? base : `color-mix(in srgb, ${base} ${Math.round(a * 100)}%, transparent)`);
  const ecrire = (c) => `rgba(${c[0]},${c[1]},${c[2]},${c[3]})`;

  function fondSombre(v) {
    if (/var\(--noir\)/.test(v)) return null;   // les blocs et boutons noirs restent noirs
    const c = couleur(v); if (!c || c[3] === 0) return null;
    const L = lum(c), S = sat(c);
    if (L > 0.88 && S < 0.12) return avecAlpha(L > 0.97 ? "var(--s-surface)" : "var(--s-surface2)", c[3]);
    if (L > 0.82) return avecAlpha(`color-mix(in srgb, ${ecrire([...c.slice(0, 3), 1])} 16%, var(--s-surface))`, c[3]);   // pastel -> teinte sombre
    if (L < 0.15 && c[3] < 0.3) return `rgba(255,255,255,${Math.min(0.22, c[3] * 1.6 + 0.02).toFixed(3)})`;                 // voile noir de survol
    return null;
  }
  function texteSombre(v) {
    if (/var\(--noir\)/.test(v)) return "var(--s-texte)";
    const c = couleur(v); if (!c || c[3] < 0.3) return null;
    const L = lum(c), S = sat(c);
    if (L < 0.3 && S < 0.2) return "var(--s-texte)";
    if (L < 0.5 && S < 0.15) return "var(--s-doux)";
    if (L < 0.45) return `color-mix(in srgb, ${ecrire([...c.slice(0, 3), 1])} 55%, #fff)`;   // texte coloré foncé : éclairci
    return null;
  }
  function bordSombre(v) {
    if (/var\(--noir\)/.test(v)) return "var(--s-texte)";
    const c = couleur(v); if (!c || c[3] === 0) return null;
    if (lum(c) > 0.78 && sat(c) < 0.2) return avecAlpha("var(--s-bord)", c[3]);
    if (lum(c) < 0.15 && c[3] < 0.35) return `rgba(255,255,255,${Math.min(0.2, c[3] + 0.05).toFixed(3)})`;
    if (lum(c) < 0.2 && sat(c) < 0.2 && c[3] >= 0.5) return "var(--s-texte)";   // contour noir franc -> contour clair
    return null;
  }

  // Remplace chaque couleur écrite dans une valeur (#hex, rgb(), white…) par sa version sombre, si elle en a une.
  const remplacerCouleurs = (v, conv) => v.replace(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\bwhite\b/gi, (m) => conv(m) || m);
  const petit = (v) => { const m = /^([\d.]+)px$/.exec((v || "").trim()); return !!m && +m[1] <= 8; };
  const estEncre = (sel, st) => /::?(before|after)/.test(sel) || petit(st.getPropertyValue("height")) || petit(st.getPropertyValue("width"));

  function convertirRegles(regles) {
    let sortie = "";
    for (const r of regles) {
      if (r.cssRules && r.media) { const dedans = convertirRegles(r.cssRules); if (dedans) sortie += `@media ${r.media.mediaText}{${dedans}}`; continue; }
      if (r.cssRules && r.conditionText != null && !r.selectorText) { const dedans = convertirRegles(r.cssRules); if (dedans) sortie += `@supports ${r.conditionText}{${dedans}}`; continue; }
      if (!r.selectorText || !r.style || ILOTS_SOMBRES.test(r.selectorText)) continue;
      const st = r.style, decl = [];
      const imp = (p) => (st.getPropertyPriority(p) ? " !important" : "");
      const fondBrut = st.getPropertyValue("background-color") || (/^(#|rgb|white|black|var\(--noir\))/.test(st.getPropertyValue("background").trim()) ? st.getPropertyValue("background") : "");
      let fond = fondBrut ? fondSombre(fondBrut) : null;
      // « Encre » : petit trait, tiret ou point noir (soulignement des lettres, séparateurs…) -> clair, sinon noir sur noir.
      if (!fond && fondBrut && estEncre(r.selectorText, st)) { const c = couleur(fondBrut); if (/var\(--noir\)/.test(fondBrut) || (c && lum(c) < 0.25 && sat(c) < 0.2 && c[3] > 0.5)) fond = "var(--s-texte)"; }
      if (fond) decl.push(`background-color:${fond}${imp("background-color")}`);
      // Fonds en dégradé ou en mélange (color-mix) : on fonce leurs couleurs claires une par une (blanc -> surface sombre…).
      let degradeFonce = false;
      for (const p of ["background", "background-image"]) {
        const v = st.getPropertyValue(p);
        if (!v || /url\(/.test(v) || !/gradient|color-mix/.test(v)) continue;
        const n = remplacerCouleurs(v, (x) => { const c = couleur(x); return c && sat(c) < 0.15 ? fondSombre(x) : null; });   // seulement blancs et gris clairs : un dégradé doré reste doré
        if (n !== v) { decl.push(`${p}:${n}${imp(p)}`); degradeFonce = true; }
      }
      // Texte : seulement si la règle n'a pas son propre fond coloré (pastilles, badges…), sinon il reste lisible tel quel.
      const fondColore = !degradeFonce && ((fondBrut && !fond) || /gradient|url\(/.test(st.getPropertyValue("background") + st.getPropertyValue("background-image")));
      const t = st.getPropertyValue("color");
      if (t && !fondColore) {
        const n = /color-mix/.test(t) ? remplacerCouleurs(t, (x) => texteSombre(x) && texteSombre(x).replace(/^var\(--s-texte\)$/, "#fff")) : texteSombre(t);
        if (n && n !== t) decl.push(`color:${n}${imp("color")}`);
      }
      for (const p of ["fill", "stroke", "outline-color", "caret-color", "text-decoration-color"]) {
        const v = st.getPropertyValue(p);
        if (v && !fondColore) { const n = texteSombre(v); if (n) decl.push(`${p}:${n}${imp(p)}`); }
      }
      for (const cote of ["top", "right", "bottom", "left"]) {
        const p = `border-${cote}-color`, v = st.getPropertyValue(p);
        if (v) { const n = bordSombre(v); if (n) decl.push(`${p}:${n}${imp(p)}`); }
      }
      if (!decl.length) continue;
      const sel = r.selectorText.split(/,(?![^(]*\))/).map((x) => x.trim().replace(/^(html|:root)/, "&")).join(",");
      sortie += `${sel}{${decl.join(";")}}`;
    }
    return sortie;
  }

  function genererSombre() {
    if (!document.documentElement.hasAttribute("data-sombre")) return;
    let css = "";
    for (const feuille of document.styleSheets) {
      if (feuille.ownerNode?.id === "bg-sombre") continue;
      if (/undercover\.css|chaud-bouillant\.css|bestioles\.css|bestioles\/tokens\.css/.test(feuille.href || "")) continue;   // déjà pensé en sombre (ambiance nuit)
      let regles; try { regles = feuille.cssRules; } catch { continue; }   // feuilles d'un autre site (polices)
      css += convertirRegles(regles);
    }
    css = `html[data-sombre]{${css}}`;
    let el = document.getElementById("bg-sombre");
    if (!el) { el = document.createElement("style"); el.id = "bg-sombre"; document.head.appendChild(el); }
    if (el.textContent !== css) el.textContent = css;
    try { localStorage.setItem("bg_sombre_css:" + location.pathname, css); } catch {}
  }
  // Styles ajoutés après coup par les scripts (podium…) : on refait la conversion une fois la page chargée.
  addEventListener("load", () => setTimeout(genererSombre, 0));

  async function choisir(cat, id) {
    if (!BG.joueur) throw new Error("non_connecte");
    const valeur = id === DEFAUT[cat] ? null : id;
    const avant = BG.joueur.cosmetiques || {};
    const apres = { ...avant }; if (valeur) apres[cat] = valeur; else delete apres[cat];
    BG.majJoueur({ ...BG.joueur, cosmetiques: apres });   // tout de suite à l'écran
    if (cat === "theme") appliquerTheme(id);
    cache.set(BG.joueur.id, { ...(cache.get(BG.joueur.id) || {}), cosmetiques: apres, avatar: BG.joueur.avatar, t: Date.now() });
    decorerTout();
    const { data, error } = await BG.sb.rpc("changer_cosmetiques", { p: { [cat]: valeur } });
    if (error) {
      BG.majJoueur({ ...BG.joueur, cosmetiques: avant });
      if (cat === "theme") appliquerTheme(avant.theme);
      decorerTout();
      throw error;
    }
    BG.joueur.cosmetiques = data;
    return data;
  }

  // ---------------------------------------------------------------- Les autres joueurs
  const cache = new Map();          // id -> { avatar, cosmetiques, t }
  const attente = new Set();
  let minuterie = null;
  const FRAIS_MS = 2 * 60 * 1000;

  function charger(ids) {
    const manquants = [...new Set(ids)].filter((id) => id && /^[0-9a-f-]{36}$/i.test(id) && !(cache.get(id)?.t > Date.now() - FRAIS_MS));
    if (!manquants.length) return Promise.resolve();
    manquants.forEach((id) => cache.set(id, { ...(cache.get(id) || {}), t: Date.now() }));   // pas deux fois la même requête
    return BG.sb.from("joueurs").select("id, avatar, cosmetiques").in("id", manquants).then(({ data }) => {
      for (const j of data || []) cache.set(j.id, { avatar: j.avatar, cosmetiques: j.cosmetiques || {}, t: Date.now() });
      decorerTout();
      document.dispatchEvent(new CustomEvent("bg:perso"));
    });
  }
  const infos = (id) => (BG.joueur && id === BG.joueur.id ? { avatar: BG.joueur.avatar, cosmetiques: BG.joueur.cosmetiques || {} } : cache.get(id));
  const skin = (id, cat) => trouver(cat, infos(id)?.cosmetiques?.[cat])?.id || DEFAUT[cat];

  // ---------------------------------------------------------------- Décoration automatique
  const CLASSES_NOM = CATALOGUE.nom.map((x) => "nom-" + x.id);
  const CLASSES_CADRE = CATALOGUE.cadre.map((x) => "cadre-" + x.id);
  function poserNom(el, style) {
    if (!el) return;
    CLASSES_NOM.forEach((c) => el.classList.remove(c));
    if (style && style !== "classique") el.classList.add("nom-colore", "nom-" + style); else el.classList.remove("nom-colore");
  }
  function poserCadre(el, style) {
    if (!el) return;
    CLASSES_CADRE.forEach((c) => el.classList.remove(c));
    if (style && style !== "aucun") el.classList.add("cadre", "cadre-" + style); else el.classList.remove("cadre");
  }

  // Le pseudo est souvent un simple texte à côté de la pastille : on l'entoure d'un <span class="nom-j">.
  const PAS_NOM = ".initiale, .avatar, .cf-avatar, .cf-pastille, .avatar-siege, .tete-hab, small, em, .moi, .rang, .hote, .tag-absent, .etat, .marques, .voix, .role-hab, .role-maitre, .indice-du-candidat";
  function zoneNom(el) {
    const deja = el.querySelector(".nom-j");
    if (deja) return deja;
    const cible = el.querySelector(".nom-siege, .nom-joueur") ;
    if (cible) return cible;
    const marche = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => {
        if (!n.textContent.trim()) return NodeFilter.FILTER_SKIP;
        const exclu = n.parentElement.closest(PAS_NOM);
        return exclu && exclu !== el && el.contains(exclu) ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_ACCEPT;
      },
    });
    const texte = marche.nextNode();
    if (!texte) return null;
    const s = document.createElement("span");
    s.className = "nom-j";
    texte.replaceWith(s);
    s.appendChild(texte);
    return s;
  }
  const zoneAvatar = (el) => el.querySelector(".initiale, .avatar, .cf-avatar, .cf-pastille, .avatar-siege, .tete-hab");

  function decorer(el) {
    const id = el.dataset.joueur;
    const i = infos(id);
    if (!i) return;
    const c = i.cosmetiques || {};
    const av = zoneAvatar(el);
    if (av) {
      if (i.avatar && !av.classList.contains("a-photo") && av.textContent.trim().length <= 2 && !/💀/.test(av.textContent)) {
        const st = BG.stylePhoto(i.avatar);
        if (st) { av.classList.add("a-photo"); av.style.backgroundImage = st.slice("background-image:".length); }
      }
      poserCadre(av, c.cadre);
    }
    poserNom(zoneNom(el), c.nom);
  }

  function decorerTout(racine = document) {
    const els = racine.querySelectorAll("[data-joueur]");
    const ids = [];
    els.forEach((el) => {
      if (el.matches(".contester") || !el.dataset.joueur) return;
      ids.push(el.dataset.joueur);
      decorer(el);
    });
    if (ids.length) charger(ids);
    decorerMoi();
  }

  // Mon badge en haut à droite + mes propres éléments marqués [data-moi-perso].
  function decorerMoi() {
    const c = mesChoix();
    const badge = document.getElementById("badge-joueur");
    if (badge && BG.joueur) {
      poserNom(badge.querySelector(".pseudo"), c.nom);
      poserCadre(badge.querySelector(".initiale"), c.cadre);
    }
  }

  // Les pages se redessinent souvent : on redécore ce qui vient d'apparaître (une fois par image).
  let aFaire = false;
  const observateur = new MutationObserver((muts) => {
    if (aFaire) return;
    // Les chronos changent du texte 10 fois par seconde : on ne regarde que les nouveaux éléments qui concernent un joueur.
    const utile = muts.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 &&
      (n.hasAttribute("data-joueur") || n.querySelector("[data-joueur]") || m.target.closest?.("[data-joueur]"))));
    if (!utile) return;
    aFaire = true;
    requestAnimationFrame(() => { aFaire = false; decorerTout(); });
  });

  // ---------------------------------------------------------------- Skins de jeu
  function styleBombe(id) {
    const s = trouver("bombe", id);
    return `--bb-1:${s.c[0]};--bb-2:${s.c[1]};--bb-3:${s.c[2]};--bb-col:${s.col};--bb-meche:${s.meche};--bb-texte:${s.texte || "#fff"};--bb-lueur:${s.lueur || "transparent"}`;
  }
  function svgBombe(id, uid = "p" + Math.random().toString(36).slice(2, 7)) {
    const s = trouver("bombe", id);
    return `<svg viewBox="0 0 200 200" aria-hidden="true" class="svg-bombe" data-motif="${s.motif || ""}">
      <defs><radialGradient id="g-${uid}" cx="38%" cy="34%" r="70%"><stop offset="0" class="bb-s1"/><stop offset=".55" class="bb-s2"/><stop offset="1" class="bb-s3"/></radialGradient>
      <clipPath id="c-${uid}"><circle cx="100" cy="112" r="74"/></clipPath></defs>
      <path class="meche" d="M128 46 C 140 28, 158 26, 166 14" fill="none" stroke-width="6" stroke-linecap="round"/>
      <rect class="collier" x="112" y="40" width="30" height="22" rx="6" transform="rotate(35 127 51)"/>
      <circle cx="100" cy="112" r="74" fill="url(#g-${uid})"/>
      ${MOTIFS(uid)}
      <ellipse cx="72" cy="80" rx="18" ry="11" fill="#fff" opacity=".16" transform="rotate(-30 72 80)"/></svg>`;
  }
  const MOTIFS = (uid) => `<g class="motif motif-rayures" clip-path="url(#c-${uid})" fill="none" stroke="#0B3F17" stroke-width="7" opacity=".55">
      <path d="M58 40 C 40 90, 44 140, 66 190"/><path d="M100 36 C 88 90, 88 140, 100 192"/><path d="M142 40 C 160 90, 156 140, 134 190"/></g>
    <g class="motif motif-etoiles" clip-path="url(#c-${uid})" fill="#fff">
      <circle cx="60" cy="120" r="2"/><circle cx="140" cy="90" r="2.4"/><circle cx="120" cy="160" r="1.6"/><circle cx="80" cy="160" r="2.2"/>
      <circle cx="150" cy="140" r="1.5"/><circle cx="100" cy="70" r="1.4"/><circle cx="48" cy="96" r="1.3"/><circle cx="112" cy="122" r="1.2"/></g>`;

  const POINTS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  function styleDe(id) {
    const s = trouver("des", id);
    return `--de-fond:${s.fond};--de-point:${s.point};--de-bord:${s.bord}`;
  }
  function htmlDe(valeur, id) {
    const s = trouver("des", id);
    const pts = POINTS[valeur] || POINTS[1];
    let cases = "";
    for (let k = 1; k <= 9; k++) cases += pts.includes(k) ? "<i></i>" : "<b></b>";
    return `<span class="de de-${s.id}${s.brillant ? " brillant" : ""}${s.lueur ? " lueur" : ""}" style="${styleDe(s.id)}" role="img" aria-label="Dé : ${valeur}">${cases}</span>`;
  }

  // ---------------------------------------------------------------- Favoris (accueil)
  async function sauverFavoris(liste) {
    if (!BG.joueur) return;
    BG.majJoueur({ ...BG.joueur, favoris: liste });
    await BG.sb.rpc("changer_favoris", { p: liste });
  }

  // ---------------------------------------------------------------- Démarrage
  BG.perso = { CATALOGUE, DEFAUT, trouver, mesChoix, choisir, charger, skin, infos, decorerTout, appliquerTheme,
    styleBombe, svgBombe, styleDe, htmlDe, sauverFavoris };

  const aJour = () => { appliquerTheme(mesChoix().theme); decorerTout(); };
  if (BG.joueur) aJour();
  document.addEventListener("bg:joueur", aJour);
  const go = () => observateur.observe(document.body, { childList: true, subtree: true });
  document.body ? go() : document.addEventListener("DOMContentLoaded", go);
})();
