// Bestioles : aperçu animé d'une pièce sur l'écran de greffe.
// Ta bestiole (avec la pièce survolée ou choisie) fait le pouvoir en boucle sur un mannequin d'entraînement,
// avec les vrais chiffres de la configuration. Purement visuel : aucun appel au serveur.
import { bestiole, humeur, EFFETS } from "./dessin.js?v=v4-1";
import { mannequin } from "./art/mannequin.js?v=v4-1";
import * as R from "./regles.js?v=v4-1";

export function creerApercu(racine, lireConfig) {
  racine.innerHTML = `<div class="bs-ap" data-mode="repos">
    <div class="bs-ap-acteur moi"><div class="bs-ap-corps"></div><div class="bs-ap-bulles" aria-hidden="true"></div></div>
    <div class="bs-ap-acteur cible"><div class="bs-ap-corps">${mannequin(118)}</div><div class="bs-ap-bulles" aria-hidden="true"></div></div>
  </div>`;
  const boite = racine.firstElementChild;
  const moi = boite.querySelector(".moi"), cible = boite.querySelector(".cible");
  let generation = 0, cle = "";

  const corps = (qui) => (qui === "moi" ? moi : cible).querySelector(".bs-ap-corps");
  const animer = (qui, classe) => { const el = corps(qui); el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); };
  const bulle = (qui, texte, classe) => {
    const z = (qui === "moi" ? moi : cible).querySelector(".bs-ap-bulles");
    const b = document.createElement("span");
    b.className = "bs-bulle " + classe; b.textContent = texte;
    z.appendChild(b); setTimeout(() => b.remove(), 1250);
  };
  const effet = (qui, nom) => {
    if (!EFFETS[nom]) return;
    const z = (qui === "moi" ? moi : cible).querySelector(".bs-ap-bulles");
    const el = document.createElement("span");
    el.className = "bs-vfx " + nom; el.innerHTML = EFFETS[nom]();
    z.appendChild(el); setTimeout(() => el.remove(), 760);
  };
  const visage = (h) => humeur(moi.querySelector("svg"), h);

  // Petites briques de scénario : [délai avant l'étape (ms), action]
  let fxArme = "impact";
  const coup = (d, opt = {}) => [
    [opt.vite ? 160 : 520, () => { animer("moi", "attaque"); visage("determine"); if (opt.pouvoir) bulle("moi", opt.pouvoir, "pouvoir"); }],
    [150, () => { animer("cible", opt.fort ? "touche-fort" : "touche"); bulle("cible", `−${d}`, opt.fort ? "crit" : "degat"); effet("cible", opt.fx || fxArme); if (opt.fort) effet("cible", "critique"); }],
  ];
  const recoit = (d, opt = {}) => [
    [560, () => { animer("cible", "attaque"); }],
    [150, () => {
      if (opt.esquive) { animer("moi", "esquive"); visage("surprise"); effet("moi", "esquive"); bulle("moi", "Esquive", "pouvoir"); return; }
      animer("moi", "touche"); visage("douleur"); bulle("moi", `−${d}`, "degat");
      if (opt.bouclier) { effet("moi", "bouclier"); bulle("moi", opt.bouclier, "pouvoir"); } else effet("moi", "impact");
    }],
  ];

  function scenario(id, niv, morceaux) {
    const v = (k) => R.val(lireConfig(), id, niv, k);
    const s = R.stats(lireConfig(), morceaux), atq = s.atq, base = lireConfig().base.atq;
    const nb = (n) => Math.max(1, Math.min(4, n || 1));
    fxArme = EFFETS[morceaux?.arme?.id] ? morceaux.arme.id : "impact";
    let e = [];
    switch (id) {
      case "pince":
        for (let i = 1; i < nb(v("tous")); i++) e.push(...coup(atq));
        e.push(...coup(atq, { pouvoir: "Étreinte" }), [260, () => { animer("cible", "etourdi"); effet("cible", "etourdi"); bulle("cible", "Tour perdu", "info etourdi"); }]);
        break;
      case "griffes":
        e.push([520, () => { animer("moi", "attaque"); visage("determine"); }]);
        for (let i = 0; i < nb(v("frappes")); i++) e.push([i ? 190 : 150, () => { animer("cible", "touche"); bulle("cible", `−${atq}`, "degat"); effet("cible", "griffes"); }]);
        break;
      case "dard":
        e.push(...coup(atq, { pouvoir: "Venin" }), [200, () => effet("cible", "poison")]);
        for (let i = 0; i < 2; i++) e.push([720, () => { animer("cible", "touche"); bulle("cible", `−${v("poison")}`, "poison"); effet("cible", "poison"); }]);
        break;
      case "massue":
        for (let i = 1; i < lireConfig().pieces.massue.tous; i++) e.push(...coup(atq));
        e.push(...coup(atq + v("plus"), { fort: true, pouvoir: "Coup écrasant", fx: "massue" }));
        break;
      case "crocs":
        for (let i = 0; i < 2; i++) e.push(...coup(atq), [240, () => { animer("moi", "soigne"); visage("joie"); effet("moi", "soin"); bulle("moi", `+${Math.max(1, Math.round(atq * v("vol") / 100))}`, "soin"); }]);
        break;
      case "carapace":
        for (let i = 0; i < 2; i++) e.push(...recoit(Math.max(1, base - v("red")), { bouclier: `−${v("red")} bloqué${v("red") > 1 ? "s" : ""}` }));
        break;
      case "epines":
        for (let i = 0; i < 2; i++) e.push(...recoit(base), [220, () => { effet("moi", "renvoi"); animer("cible", "touche"); bulle("cible", `−${v("renvoi")}`, "renvoi"); }]);
        break;
      case "ecailles":
        e.push(...recoit(base));
        for (let i = 0; i < 2; i++) e.push([700, () => { animer("moi", "soigne"); visage("joie"); effet("moi", "soin"); bulle("moi", `+${v("regen")}`, "soin"); }]);
        break;
      case "cornes":
        e.push([500, () => { animer("moi", "soigne"); visage("determine"); effet("moi", "bouclier"); bulle("moi", `+${v("pv")} PV`, "soin"); }]);
        e.push(...recoit(base));
        if (v("anti_etourdi")) e.push([400, () => bulle("moi", "Jamais étourdi", "info")]);
        break;
      case "ailes":
        for (let i = 1; i < nb(v("tous")); i++) e.push(...recoit(base));
        e.push(...recoit(0, { esquive: true }));
        if (v("riposte")) e.push([260, () => { animer("moi", "attaque"); bulle("moi", "Riposte", "pouvoir"); }], [150, () => { animer("cible", "touche"); bulle("cible", `−${v("riposte")}`, "degat"); effet("cible", "impact"); }]);
        break;
      case "oeil":
        for (let i = 1; i < nb(v("tous")); i++) e.push(...coup(atq));
        e.push([520, () => { effet("moi", "critique"); bulle("moi", "Prémonition", "pouvoir premonition"); }], ...coup(Math.round(atq * v("mult")), { fort: true }));
        break;
      case "lievre":
        e.push(...coup(atq), ...coup(atq, { vite: true, pouvoir: "Bond" }));
        break;
      case "sabots":
        e.push([500, () => bulle("moi", "Charge", "pouvoir")], ...coup(atq + v("plus"), { fort: true }));
        if (v("etourdit")) e.push([260, () => { animer("cible", "etourdi"); effet("cible", "etourdi"); bulle("cible", "Tour perdu", "info etourdi"); }]);
        break;
    }
    return e;
  }

  function jouer(g, etapes, i = 0) {
    if (g !== generation) return;
    if (i >= etapes.length) { setTimeout(() => { if (g === generation) { visage("neutre"); jouer(g, etapes, 0); } }, 1100); return; }
    const [delai, action] = etapes[i];
    setTimeout(() => { if (g !== generation) return; action(); jouer(g, etapes, i + 1); }, delai);
  }

  return {
    // morceaux : la bestiole telle qu'elle serait avec la carte ; piece : {id, niv, e} montrée en action (ou null)
    montrer(morceaux, couleur, piece, options = {}) {
      const nouvelleCle = JSON.stringify([morceaux, couleur, piece, options.humeur, options.surbrillance]);
      if (nouvelleCle === cle) return;
      cle = nouvelleCle; generation++;
      boite.dataset.mode = piece ? "demo" : "repos";
      corps("moi").innerHTML = bestiole(morceaux, couleur, { taille: piece ? 200 : 250, humeur: options.humeur || "neutre", surbrillance: options.surbrillance || [], titre: options.titre || "" });
      moi.querySelector(".bs-ap-bulles").innerHTML = ""; cible.querySelector(".bs-ap-bulles").innerHTML = "";
      if (piece && !options.fixe) jouer(generation, scenario(piece.id, piece.niv, morceaux));
    },
    humeur(h) { visage(h); },
    arreter() { generation++; cle = ""; },
  };
}
