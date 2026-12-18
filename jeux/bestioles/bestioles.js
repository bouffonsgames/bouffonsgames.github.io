// Bestioles (en maintenance) : interface. Le serveur (public.bestioles) décide de tout : propositions, greffes,
// postures, combats, PV, éliminations. Cet écran affiche l'état reçu et rejoue le journal des duels au même rythme
// pour tout le monde (horloge du serveur), sans jamais rien tirer au hasard lui-même.
import { bestiole, humeur, piece, teinte, areneDe, decor, ARENES, EFFETS, ico, COULEURS_COMBOS } from "./dessin.js?v=design-1";
import * as R from "./regles.js?v=design-1";
import { jouer, lancerMusique, arreterMusique, reglage, regler } from "./son.js?v=design-1";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pluriel = (n, mot, motP = mot + "s") => `${n} ${n > 1 ? motP : mot}`;
const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const BG = window.BG;

let cfg = null, moi = null, partie = null;
let canal = null, presence = null, sondage = null, tempsReelOk = false, ticSondage = 0;
let enLigne = new Set();
let tempsEnvoye = null, essaisTemps = 0;
const DECALAGE_CLIENT = 1200 + Math.random() * 1000;
let decalage = 0, meilleur = Infinity;
const maintenant = () => Date.now() + decalage;

// ================================================================== Serveur
async function appel(action, options = {}, code = partie?.code) {
  if (!moi) { BG.ouvrirPseudo?.(); throw new Error("Choisis d'abord ton pseudo."); }
  const t0 = Date.now();
  const { data, error } = await BG.sb.rpc("bestioles", { action, p_code: code ?? null, options });
  const t1 = Date.now();
  if (error) throw new Error(messageErreur(error));
  // Recalage de l'horloge sur celle du serveur (on garde la mesure faite avec l'aller-retour le plus court)
  if (data?.maintenant && t1 - t0 < meilleur) { meilleur = t1 - t0; decalage = new Date(data.maintenant).getTime() - (t0 + t1) / 2; }
  if (data) delete data.maintenant;
  return data;
}
function messageErreur(e) {
  const m = e?.message || "";
  if (/fetch|network|Failed/i.test(m)) return "Connexion au serveur impossible. Vérifie ta connexion et réessaie.";
  return m || "Une erreur est survenue. Réessaie.";
}
function recevoir(n) {
  if (!n || !n.id) return;
  if (partie && n.id === partie.id && n.version <= partie.version) return;   // déjà connu (sondage, temps réel et réponse en double)
  const avant = partie;
  partie = n;
  if (!avant || avant.id !== n.id || avant.manche !== n.manche || avant.statut !== n.statut || avant.numero !== n.numero) changementDePhase(avant, n);
  rendu();
}
function suivre(p) {
  arreter();
  recevoir(p);
  history.replaceState(null, "", "?code=" + p.code);
  canal = BG.direct("partie:" + p.id, { bs_parties: (e) => { if (e.eventType === "DELETE") return quitterVue("La partie a été fermée."); recevoir(e.new); } })
    .subscribe((etat) => { tempsReelOk = etat === "SUBSCRIBED"; });
  // Présence : qui est connecté en ce moment (point vert dans le salon et la liste des joueurs)
  try {
    presence = BG.sb.channel("bs-presence:" + p.id, { config: { presence: { key: moi.id } } });
    presence.on("presence", { event: "sync" }, () => { enLigne = new Set(Object.keys(presence.presenceState())); rendu(); })
      .subscribe((etat) => { if (etat === "SUBSCRIBED") presence.track({ a: 1 }).catch(() => {}); });
  } catch { presence = null; }
  sondage = setInterval(async () => {
    if (!partie || document.hidden) return;
    if (tempsReelOk && ++ticSondage % 3) return;
    const { data, error } = await BG.sb.from("bs_parties").select("*").eq("id", partie.id).maybeSingle();
    if (error) return;
    if (data) recevoir(data); else quitterVue("La partie a été fermée.");
  }, 4000);
}
function arreter() {
  if (canal) BG.sb.removeChannel(canal);
  if (presence) BG.sb.removeChannel(presence);
  if (sondage) clearInterval(sondage);
  canal = presence = sondage = null; enLigne = new Set();
}
function quitterVue(message) {
  arreter(); partie = null; arreterMusique();
  history.replaceState(null, "", location.pathname);
  montrer("accueil");
  if (message) toast(message);
}

// ================================================================== Outils d'affichage
const VUES = ["accueil", "salon", "greffe", "combat", "fin"];
function montrer(nom) {
  VUES.forEach((v) => { const el = $("#vue-" + v); if (el) el.classList.toggle("active", v === nom); });
  $("#barre-jeu").hidden = !["greffe", "combat"].includes(nom);
  document.documentElement.dataset.bsVue = nom;
}
const indexDe = (id) => partie.joueurs.findIndex((j) => j.id === id);
const moiJ = () => partie.joueurs.find((j) => j.id === moi.id);
const couleurDe = (k) => teinte(k);
const avatar = (j, k) => `<span class="bs-avatar" style="--c:${couleurDe(k)}">${j.bot ? icone("robot") : echapper((j.pseudo || "?")[0].toUpperCase())}</span>`;

function toast(texte, type = "info", duree = 3600) {
  const zone = $("#bs-toasts");
  const el = document.createElement("div");
  el.className = "bs-toast " + type;
  el.setAttribute("role", type === "erreur" ? "alert" : "status");
  el.innerHTML = texte;
  zone.appendChild(el);
  setTimeout(() => { el.classList.add("sort"); setTimeout(() => el.remove(), 400); }, duree);
}

const ICONES = {
  robot: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none"><rect x="3" y="5" width="10" height="8" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M8 2.5V5M6 9h.01M10 9h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  couronne: `<svg viewBox="0 0 16 16" width="13" height="13"><path d="M2 12h12L13 5l-3 3-2-4-2 4-3-3z" fill="currentColor"/></svg>`,
  agressif: `<svg viewBox="0 0 24 24" width="26" height="26" fill="none"><path d="M5 19 19 5M14 5h5v5M5 14l5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  prudent: `<svg viewBox="0 0 24 24" width="26" height="26" fill="none"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`,
  ruse: `<svg viewBox="0 0 24 24" width="26" height="26" fill="none"><path d="M4 12c3-5 13-5 16 0-3 5-13 5-16 0Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/></svg>`,
  son: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none"><path d="M3 8v4h3l4 3V5L6 8H3Z" fill="currentColor"/><path d="M13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  muet: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none"><path d="M3 8v4h3l4 3V5L6 8H3Z" fill="currentColor"/><path d="m13 8 4 4m0-4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  aide: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none"><circle cx="10" cy="10" r="7.5" stroke="currentColor" stroke-width="1.6"/><path d="M8 8a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2v.5M10 14h.01" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  poison: `<svg viewBox="0 0 16 16" width="13" height="13"><path d="M8 2s4 4.5 4 7.5a4 4 0 0 1-8 0C4 6.5 8 2 8 2Z" fill="currentColor"/></svg>`,
  etourdi: `<svg viewBox="0 0 16 16" width="13" height="13"><path d="m8 1.5 1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 10.8l-3.7 2 .8-4.1L2 5.8l4.2-.5z" fill="currentColor"/></svg>`,
  vitesse: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none"><path d="M2 5h7M1 8h9M2 11h7M11 4l4 4-4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  esquive: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none"><path d="M3 13c0-5 4-9 10-10-1 6-5 10-10 10Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
  defense: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none"><path d="M8 2 3 4v4c0 3 2 5 5 6 3-1 5-3 5-6V4z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m5.5 5.5 5 5" stroke="currentColor" stroke-width="1.7"/></svg>`,
};
// Icônes en couleur de la famille commune (art/icones.js) pour les statistiques, statuts, postures et emplacements
const ICONES_ART = new Set(["poison", "etourdi", "vitesse", "esquive", "defense", "agressif", "prudent", "ruse", "couronne"]);
const icone = (n, taille) => (ICONES_ART.has(n) ? ico(n, taille || (["agressif", "prudent", "ruse"].includes(n) ? 30 : 15)) : ICONES[n] || "");
const EMP_ICO = { tete: "tete", bras: "bras", dos: "dos", pattes: "pattes", queue: "queue" };

// Petite barre de PV de partie
function barrePartie(pv) {
  const max = cfg?.pv_partie || 15, v = Math.max(0, pv ?? max);
  return `<span class="bs-pvp${v / max <= 0.34 ? " bas" : ""}" title="${v} PV de partie sur ${max}"><i style="width:${v / max * 100}%"></i></span><b class="bs-pvp-n">${v}<small>/${max}</small></b>`;
}

// ================================================================== Rendu principal
function rendu() {
  if (!partie) return montrer("accueil");
  if (!partie.joueurs.some((j) => j.id === moi.id)) return quitterVue("Tu ne fais plus partie de cette partie.");
  renduBarre();
  if (partie.statut === "salon") return renduSalon();
  if (partie.statut === "greffe") return renduGreffe();
  if (partie.statut === "combat") return renduCombat();
  renduFin();
}

// Indicateur permanent de la phase
function renduBarre() {
  if (!["greffe", "combat"].includes(partie.statut)) return;
  const j = moiJ();
  BG.texte("#barre-manche", `Manche ${partie.manche}`);
  BG.texte("#barre-phase", partie.statut === "greffe" ? "Greffe" : "Combat");
  $("#barre-jeu").dataset.phase = partie.statut;
  $("#barre-vie").innerHTML = j.vivant ? `<span class="bs-barre-etiquette">PV de partie</span>${barrePartie(j.pv)}` : `<span class="bs-elimine-tag">Éliminé · spectateur</span>`;
  const enJeu = partie.joueurs.filter((x) => x.vivant).length;
  BG.texte("#barre-vivants", `${pluriel(enJeu, "bestiole")} en vie`);
}

// ---------------------------------------------------------------- Salon
function renduSalon() {
  montrer("salon");
  const hote = partie.hote === moi.id, n = partie.joueurs.length;
  BG.texte("#salon-code", partie.code);
  BG.texte("#salon-compte", `${n}/8`);
  $("#salon-joueurs").innerHTML = partie.joueurs.map((j, k) => {
    const co = j.bot || enLigne.has(j.id) || j.id === moi.id;
    return `<li class="bs-joueur${j.bot ? " robot" : ""}" style="--c:${couleurDe(k)}"><span class="bs-mini-bestiole">${bestiole(j.morceaux || {}, couleurDe(k), { taille: 58, anime: false, sansOmbre: true, humeur: k % 3 ? "neutre" : "joie" })}</span>` +
      `<span class="bs-joueur-nom"><b ${j.bot ? "" : `data-joueur="${j.id}"`}>${echapper(j.pseudo)}</b>` +
      `<small>${j.bot ? "Robot" : j.id === partie.hote ? "Hôte" : "Joueur"}${j.id === moi.id ? " · toi" : ""}</small></span>` +
      `<span class="bs-puce-etat ${j.bot ? "robot" : co ? "pret" : "attente"}">${j.bot ? "Robot" : co ? "Connecté" : "En attente"}</span>` +
      (j.id === partie.hote ? `<span class="bs-hote" title="Hôte">${icone("couronne")}</span>` : "") +
      (j.bot && hote ? `<button type="button" class="bs-retirer" data-robot="${j.id}" aria-label="Retirer ${echapper(j.pseudo)}">×</button>` : "") + `</li>`;
  }).join("");
  $("#ajouter-robot").hidden = !hote || n >= 8;
  BG.amis?.blocInviter($("#inviter-amis"), partie.code, "bestioles", partie.joueurs.filter((j) => !j.bot));   // les robots ne sont pas des comptes
  const bouton = $("#lancer");
  bouton.hidden = !hote;
  bouton.disabled = n < 1 || n > 8;
  BG.texte("#salon-info", !hote ? "En attente de l'hôte, qui va lancer la partie." : n === 1 ? "Seul : tu affronteras des bestioles sauvages. Ajoute des robots ou invite des amis." : `Prêt à lancer avec ${pluriel(n, "joueur")}.`);
}

// ---------------------------------------------------------------- Greffe
let selection = { emplacements: [], posture: null };
let survol = null;   // emplacement survolé (aperçu)
let monChoixCharge = null;
function renduGreffe() {
  montrer("greffe");
  const j = moiJ(), k = indexDe(moi.id);
  const vivant = !!j.vivant, pret = !!j.pret || !vivant;
  const offres = j.offres || { liste: [], requis: 0 };
  const choisis = pret && monChoixCharge ? monChoixCharge.emplacements : selection.emplacements;
  const posture = pret && monChoixCharge ? monChoixCharge.posture : selection.posture;

  // --- Zone 1 : ma bestiole (aperçu avec les choix en cours, ou avec la carte survolée)
  let essai = [...choisis];
  if (!pret && survol && essai.length < offres.requis && (!essai.includes(survol) || offres.liste.length === 1)) essai.push(survol);
  const apercu = vivant ? R.appliquer(j.morceaux, offres, essai) : { morceaux: j.morceaux, nouveaux: [] };
  const cle = JSON.stringify([apercu.morceaux, k, j.vivant]);
  const zone = $("#ma-bestiole");
  if (zone.dataset.cle !== cle) {
    zone.dataset.cle = cle;
    zone.innerHTML = bestiole(apercu.morceaux, couleurDe(k), { taille: 260, humeur: vivant ? "neutre" : "ko", surbrillance: apercu.nouveaux.map((x) => x.e), titre: "Ta bestiole" });
  }
  humeur($("svg", zone), !vivant ? "ko" : pret ? "determine" : offres.requis && choisis.length >= offres.requis ? "joie" : survol ? "surprise" : "neutre");
  $("#ma-bestiole-titre").innerHTML = `<b>${echapper(j.pseudo)}</b>` + (essai.length ? `<span class="bs-apercu-tag">Aperçu après greffe</span>` : "");
  $("#mes-emplacements").innerHTML = R.EMPLACEMENTS.map((e) => {
    const m = apercu.morceaux[e], neuf = apercu.nouveaux.find((x) => x.e === e);
    return `<li class="${m ? "plein n" + m.niv : "vide"}${neuf ? " neuf" : ""}"><span class="bs-emp-nom">${ico(EMP_ICO[e], 16)}${R.NOMS_EMPLACEMENTS[e]}</span>` +
      (m ? `<span class="bs-emp-piece">${echapper(R.nomPiece(m.id, m.niv))}</span>${niveaux(m.niv)}` : `<span class="bs-emp-piece vide">Vide</span>`) + `</li>`;
  }).join("");
  const s = R.stats(cfg, apercu.morceaux), s0 = R.stats(cfg, j.morceaux);
  const ligne = (i, nom, v, v0, suffixe = "") => `<div><dt>${ico(i, 16)}${nom}</dt><dd>${v}${suffixe}${v !== v0 ? `<em class="${v > v0 ? "plus" : "moins"}">${v > v0 ? "+" : ""}${Math.round((v - v0) * 10) / 10}</em>` : ""}</dd></div>`;
  $("#mes-stats").innerHTML = ligne("pv", "PV", s.pv, s0.pv) + ligne("attaque", "Attaque", s.atq, s0.atq) + ligne("defense", "Défense", s.def, s0.def) + ligne("vitesse", "Vitesse", s.vit, s0.vit) +
    ligne("esquive", "Esquive", s.esq, s0.esq, " %") + ligne("critique", "Critique", s.crit, s0.crit, " %") + (s.regen ? ligne("regen", "Régénération", s.regen, s0.regen) : "");
  $("#ma-vie").innerHTML = `<span class="bs-barre-etiquette">PV de partie</span>${barrePartie(j.pv)}`;
  $("#mes-combos").innerHTML = s.combos.length ? s.combos.map((c) => comboPuce(c.k, c.v, "", R.descriptionCombo(cfg, c.k, c.v))).join("") : `<span class="bs-aide">Aucun combo pour l'instant.</span>`;

  // --- Zone 2 : cartes
  const requis = offres.requis;
  const centre = $("#greffe-centre");
  centre.classList.toggle("verrouille", pret);
  if (!vivant) {
    $("#greffe-consigne").innerHTML = `<b>Ta bestiole est éliminée.</b> Tu regardes la suite de la partie.`;
    $("#offres").innerHTML = ""; $("#ma-selection").innerHTML = ""; $("#bloc-postures").hidden = true; $("#valider").hidden = true;
    BG.texte("#greffe-compteur", "");
  } else {
    $("#bloc-postures").hidden = false; $("#valider").hidden = pret;
    BG.texte("#greffe-compteur", requis ? `${Math.min(choisis.length, requis)}/${requis}` : "");
    $("#greffe-consigne").innerHTML = pret ? `<b>Choix verrouillés.</b> Ils seront appliqués à la fin du chrono, en même temps que ceux des autres.`
      : requis === 0 ? `<b>Ta bestiole est complète</b> : toutes ses pièces sont au niveau 3. Choisis seulement ta posture.`
      : requis === 1 ? `<b>Choisis 1 amélioration.</b> Il ne reste qu'un seul niveau possible.`
      : offres.liste.length === 1 ? `<b>Un seul emplacement peut encore évoluer</b> : prends-le deux fois pour gagner deux niveaux.`
      : `<b>Choisis 2 améliorations</b> sur deux emplacements différents. Elles s'appliqueront toutes les deux à la fin de la phase.`;
    const html = offres.liste.map((o) => carte(o, j, choisis, pret, offres)).join("");
    renduSelection(offres, choisis, j, pret);
    const cleCartes = JSON.stringify([offres, choisis, pret]);
    if ($("#offres").dataset.cle !== cleCartes) { $("#offres").dataset.cle = cleCartes; $("#offres").innerHTML = html; }
  }
  // Postures
  $$("#postures [data-posture]").forEach((b) => {
    const choisie = posture === b.dataset.posture;
    b.classList.toggle("choisie", choisie); b.setAttribute("aria-pressed", choisie); b.disabled = pret;
  });
  const v = $("#valider");
  const valide = R.choixValide(offres, selection.emplacements) && !!selection.posture;
  v.disabled = !valide || envoi;
  const manque = requis - selection.emplacements.length;
  BG.texte(v, envoi ? "Envoi…" : manque > 0 ? `Choisis encore ${pluriel(manque, "amélioration")}` : !selection.posture ? "Choisis ta posture" : "Valider mes choix");

  // Prêts
  const vivants = partie.joueurs.filter((x) => x.vivant), prets = vivants.filter((x) => x.pret).length;
  BG.texte("#greffe-prets", `${prets} sur ${vivants.length} prêt${prets > 1 ? "s" : ""}`);

  // --- Zone 3 : les autres
  $("#autres").innerHTML = partie.joueurs.map((x, i) => x.id === moi.id ? "" :
    `<li class="bs-autre${x.vivant ? "" : " elimine"}"><span class="bs-autre-dessin">${bestiole(x.morceaux, couleurDe(i), { taille: 72, anime: false, sansOmbre: true, humeur: x.vivant ? "neutre" : "ko" })}</span>` +
    `<span class="bs-autre-info"><b ${x.bot ? "" : `data-joueur="${x.id}"`}>${echapper(x.pseudo)}</b>${x.vivant ? barrePartie(x.pv) : `<small>Éliminé à la manche ${x.elimine}</small>`}</span>` +
    `<span class="bs-etat ${!x.vivant ? "elimine" : x.pret ? "pret" : "reflechit"}">${!x.vivant ? ico("elimine", 14) + "Éliminé" : x.pret ? ico("pret", 14) + "Prêt" : "Réfléchit"}</span></li>`).join("") ||
    `<li class="bs-aide">Tu joues seul : ton adversaire sera une bestiole sauvage.</li>`;
}
const niveaux = (n) => `<span class="bs-niv" aria-label="Niveau ${n}">${[1, 2, 3].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span>`;
function comboPuce(k, v, classe = "", titre = "") {
  return `<span class="bs-combo-puce ${classe}" style="--cc:${COULEURS_COMBOS[k] || "#FFC23A"}"${titre ? ` title="${echapper(titre)}"` : ""}>${ico(k, classe ? 15 : 18)}${R.COMBOS[k]}${v ? ` <i>${R.ROMAINS[v]}</i>` : ""}</span>`;
}
// Panneau « Ta sélection » : les deux choix de la manche, dans l'ordre (1/2 puis 2/2)
function renduSelection(offres, choisis, j, pret) {
  const requis = offres.requis;
  const z = $("#ma-selection");
  if (!requis) { z.innerHTML = ""; return; }
  const cases = [];
  for (let i = 0; i < requis; i++) {
    const e = choisis[i], o = e && offres.liste.find((x) => x.e === e);
    if (!o) { cases.push(`<div class="bs-choix vide"><span class="bs-choix-rang">${i + 1}/${requis}</span><span class="bs-choix-texte">${i === 0 ? "Premier choix" : "Deuxième choix"}</span></div>`); continue; }
    const double = choisis.filter((x) => x === e).length === 2 && i === 1;
    const niv = double ? Math.min(3, o.niv + 1) : o.niv;
    cases.push(`<div class="bs-choix n${niv}"><span class="bs-choix-rang">${i + 1}/${requis}</span><span class="bs-choix-illu">${piece(o.id, niv, { taille: 64 })}</span>` +
      `<span class="bs-choix-texte"><b>${echapper(R.nomPiece(o.id, niv))}</b><small>${ico(EMP_ICO[o.e], 13)}${R.NOMS_EMPLACEMENTS[o.e]} · ${o.type === "fusion" || double ? `fusion niv. ${niv}` : "nouvelle pièce"}</small></span></div>`);
  }
  const html = `<span class="bs-selection-titre">Ta sélection${pret ? " · verrouillée" : ""}</span><div class="bs-selection-cases">${cases.join("")}</div>`;
  if (z.dataset.h !== html) { z.dataset.h = html; z.innerHTML = html; }
}
function carte(o, j, choisis, pret, offres) {
  const nb = choisis.filter((e) => e === o.e).length;
  const actuel = j.morceaux?.[o.e];
  const niv = o.niv + (nb === 2 ? 1 : 0) - 0;
  const futur = R.appliquer(j.morceaux, offres, [o.e]).morceaux;
  const gagnes = R.combosGagnes(cfg, j.morceaux, futur);
  const ordre = choisis.indexOf(o.e);
  return `<button type="button" class="bs-carte n${o.niv}${nb ? " choisie" : ""}${o.type === "fusion" ? " fusion" : ""}" data-e="${o.e}" ${pret ? "disabled" : ""} aria-pressed="${nb > 0}" style="--n:${o.niv}">` +
    (nb ? `<span class="bs-carte-ordre" aria-hidden="true"><svg viewBox="0 0 16 16" width="13" height="13"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>${nb === 2 ? "×2" : ordre + 1}</span>` : "") +
    `<span class="bs-carte-haut"><span class="bs-carte-emp">${ico(EMP_ICO[o.e], 15)}${R.NOMS_EMPLACEMENTS[o.e]}</span><span class="bs-carte-type">${o.type === "fusion" ? `Fusion · niv. ${o.niv}` : "Nouvelle pièce"}</span></span>` +
    `<span class="bs-carte-illu">${piece(o.id, nb === 2 ? Math.min(3, niv) : o.niv, { taille: 150, couleur: "#6A6378" })}<span class="bs-carte-niv">Niv. ${o.niv}</span></span>` +
    `<span class="bs-carte-nom">${echapper(R.nomPiece(o.id, o.niv))}</span>` +
    `<span class="bs-carte-pouvoir">${R.PIECES[o.id].pouvoir} ${niveaux(o.niv)}</span>` +
    `<span class="bs-carte-desc">${echapper(R.description(cfg, o.id, o.niv))}</span>` +
    (o.type === "fusion" && actuel ? `<span class="bs-carte-avant">Avant : ${echapper(R.description(cfg, o.id, actuel.niv))}</span>` : "") +
    (gagnes.length ? `<span class="bs-carte-combos">${gagnes.map((c) => comboPuce(c.k, c.v, "petit")).join("")}</span>` : "") +
    `</button>`;
}
let envoi = false;
function choisirCarte(e) {
  const j = moiJ(), offres = j.offres;
  if (!offres || j.pret || !j.vivant) return;
  const s = selection.emplacements;
  if (offres.liste.length === 1) {
    // Un seul emplacement : on l'ajoute jusqu'au nombre requis, puis un nouveau clic remet à zéro
    selection.emplacements = s.length >= offres.requis ? [] : [...s, e];
  } else if (s.includes(e)) {
    selection.emplacements = s.filter((x) => x !== e);
  } else if (s.length >= offres.requis) {
    jouer("erreur");
    toast("Tu as déjà choisi 2 améliorations. Retire-en une pour changer.", "info", 2600);
    return;
  } else selection.emplacements = [...s, e];
  jouer("choix");
  renduGreffe();
}

// ---------------------------------------------------------------- Combat
let combat = null;   // { cle, duel (index regardé), joues (index du dernier événement affiché par duel), fini }
let humeurs = [null, null];   // minuteurs de retour à l'expression neutre
const LIBELLES = {
  charge: "Charge", taureau: "Taureau", guepe: "Guêpe", predateur: "Prédateur", impact: "Impact", premonition: "Prémonition",
  venin: "Venin", etreinte: "Étreinte", adherence: "Adhérence", ecrasement: "Écrasement",
};
const SPECTACULAIRES = new Set(["guepe", "taureau", "predateur"]);
function nomCote(d, cote) { const k = cote === 0 ? d.a : d.b; return k < 0 ? "Bestiole sauvage" : partie.joueurs[k]?.pseudo || "?"; }
function morceauxCote(d, cote) { const k = cote === 0 ? d.a : d.b; return k < 0 ? d.sauvage : partie.joueurs[k]?.morceaux; }
const debutDuel = () => new Date(partie.debut).getTime();

function renduCombat() {
  montrer("combat");
  const cle = `${partie.id}:${partie.numero}:${partie.manche}`;
  if (!combat || combat.cle !== cle) {
    const iMoi = indexDe(moi.id);
    let mien = partie.duels.findIndex((d) => d.a === iMoi || d.b === iMoi);
    combat = { cle, duel: mien >= 0 ? mien : 0, mien, joues: partie.duels.map(() => -1), fini: partie.duels.map(() => false), intro: false };
    $("#arene-decor").innerHTML = decor(areneDe(partie.manche));
    BG.texte("#arene-nom", areneDe(partie.manche).nom);
    preparerDuel();
    renduAutresDuels();
    // Greffes de cette manche (animation d'arrivée des pièces) et choix automatiques
    const j = moiJ();
    if (j.vivant && j.nouveaux?.length) {
      const fusions = j.nouveaux.filter((x) => x.type === "fusion");
      toast(`${j.auto ? "<b>Temps écoulé</b> : améliorations choisies au hasard. " : ""}Greffe : ${j.nouveaux.map((x) => `${echapper(R.nomPiece(x.id, x.niv))}${x.type === "fusion" ? " (fusion)" : ""}`).join(", ")}`, j.auto ? "alerte" : "info", 4200);
      jouer(fusions.length ? "fusion" : "greffe");
    }
  }
}
function preparerDuel() {
  const d = partie.duels[combat.duel];
  const iMoi = indexDe(moi.id);
  const el = $("#duel");
  if (!d) { el.innerHTML = `<p class="bs-aide">Aucun duel cette manche.</p>`; return; }
  // Le joueur regardé est toujours à gauche
  combat.g = d.b === iMoi ? 1 : 0;
  const cote = (ecran) => (ecran === 0 ? combat.g : 1 - combat.g);
  const concerne = d.a === iMoi || d.b === iMoi;
  $("#duel-titre").innerHTML = concerne ? "Ton duel" : `Duel : ${echapper(nomCote(d, 0))} contre ${echapper(nomCote(d, 1))}`;
  for (const ecran of [0, 1]) {
    const reel = cote(ecran), k = reel === 0 ? d.a : d.b;
    const f = $(`#c${ecran}`);
    f.className = "bs-combattant" + (ecran === 1 ? " droite" : "");
    // Repartir d'une bestiole « propre » : sans ça, l'état K.O. / vaincu / empoisonné du duel précédent
    // (même emplacement à l'écran) restait affiché sur le nouvel adversaire (bestiole grise et transparente)
    $(".bs-c-corps", f).className = "bs-c-corps";
    clearTimeout(humeurs[ecran]);
    $(".bs-c-nom", f).innerHTML = `${echapper(nomCote(d, reel))}${k === iMoi ? " <small>toi</small>" : ""}`;
    const neuves = k === iMoi ? (moiJ().nouveaux || []).map((x) => x.e) : [];
    $(".bs-c-dessin", f).innerHTML = bestiole(morceauxCote(d, reel), couleurDe(k), { taille: 250, humeur: "determine", titre: nomCote(d, reel), surbrillance: neuves });
    $(".bs-c-bulles", f).innerHTML = "";
    if (neuves.length && !reduit()) setTimeout(() => effet(ecran, "greffe", 900), 150);
    $(".bs-c-statuts", f).innerHTML = ""; $(".bs-c-statuts", f).dataset.h = "";
    const p = d.postures[reel], gagne = d.posture_gagne?.[reel];
    $(".bs-c-posture", f).innerHTML = `<span class="bs-posture-puce ${p}${gagne ? " gagne" : ""}">${icone(p)}${R.POSTURES[p]?.nom || ""}${gagne ? ` <b>${cfg.posture_plus ? `+${cfg.posture_plus} dégât${(cfg.posture_tous || 1) > 1 ? " / 2 att." : ""}` : `+${Math.round(cfg.posture_bonus * 100)} %`}</b>` : ""}</span>`;
    $(".bs-c-combos", f).innerHTML = (d.combos?.[reel] || []).map((c) => comboPuce(c.k, c.v, "petit")).join("");
  }
  majBarres(d, d.pvmax, null);
  $("#resultat").className = "bs-resultat"; $("#resultat").innerHTML = "";
  $("#journal").innerHTML = ""; $("#journal").dataset.n = "-1"; BG.texte("#journal-tour", "");
  combat.joues[combat.duel] = -1;
  combat.intro = false;
  $("#duel").classList.remove("intro");
}
function majBarres(d, pv, st) {
  for (const ecran of [0, 1]) {
    const reel = ecran === 0 ? combat.g : 1 - combat.g;
    const f = $(`#c${ecran}`), max = d.pvmax[reel], v = Math.max(0, pv[reel]);
    const barre = $(".bs-c-pv", f);
    $("i", barre).style.width = (v / max * 100) + "%";
    barre.classList.toggle("bas", v / max < 0.3);
    BG.texte($("span", barre), `${v} / ${max}`);
    if (st) { const h = statuts(st[reel]), z = $(".bs-c-statuts", f); if (z.dataset.h !== h) { z.dataset.h = h; z.innerHTML = h; } }
  }
}
function statuts(s) {
  if (!s) return "";
  const [pd, pt, et, vm, vt, em, et2, dr, am] = s;
  const r = [];
  if (pt > 0) r.push(`<span class="bs-statut poison" title="Empoisonné : ${pd} dégâts par tour">${icone("poison")}${pd}<small>×${pt}</small></span>`);
  if (et) r.push(`<span class="bs-statut etourdi" title="Étourdi : perd son prochain tour">${icone("etourdi")}Étourdi</span>`);
  if (vm > 0) r.push(`<span class="bs-statut lent" title="Vitesse réduite">${ico("lent", 15)}Vit. −${vm}<small>${Math.max(1, vt - 1)} t</small></span>`);
  if (em > 0) r.push(`<span class="bs-statut colle" title="Esquive réduite">${ico("colle", 15)}Esq. −${em}<small>${Math.max(1, et2 - 1)} t</small></span>`);
  if (am > 0) r.push(`<span class="bs-statut faible" title="Attaque réduite">${ico("faible", 15)}Att. −${am}<small>${Math.max(1, et2 - 1)} t</small></span>`);
  if (dr > 0) r.push(`<span class="bs-statut ecrase" title="Défense réduite jusqu'à la fin du duel">${ico("ecrase", 15)}Déf. −${dr}</span>`);
  return r.join("");
}
function bulle(ecran, texte, classe, delai = 0, y = 0) {
  const zone = $(`#c${ecran} .bs-c-bulles`);
  const b = document.createElement("span");
  b.className = "bs-bulle " + classe; b.innerHTML = texte;
  b.style.setProperty("--x", (Math.random() * 40 - 20).toFixed(0) + "px");
  if (y) b.style.setProperty("--y", y + "px");
  if (delai) b.style.animationDelay = delai + "ms";
  zone.appendChild(b);
  setTimeout(() => b.remove(), 1300 + delai);
}
function animer(ecran, classe) {
  const el = $(`#c${ecran} .bs-c-corps`);
  el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe);
}
function expression(ecran, h, duree = 600) {
  const svg = $(`#c${ecran} .bs-c-dessin svg`);
  humeur(svg, h);
  clearTimeout(humeurs[ecran]);
  if (duree) humeurs[ecran] = setTimeout(() => humeur(svg, "determine"), duree);
}
// Effet visuel posé sur une bestiole (impact, critique, esquive, soin, poison, étourdi, renvoi, greffe)
function effet(ecran, nom, duree = 650) {
  if (!EFFETS[nom]) return;
  const zone = $(`#c${ecran} .bs-c-bulles`);
  const el = document.createElement("span");
  el.className = "bs-vfx " + nom; el.innerHTML = EFFETS[nom]();
  el.style.animationDuration = duree + "ms";
  zone.appendChild(el);
  setTimeout(() => el.remove(), duree + 60);
}
function eclat(texte, classe) {
  const el = $("#eclat");
  el.className = "bs-eclat " + classe; el.innerHTML = texte;
  void el.offsetWidth; el.classList.add("visible");
}
function jouerEvenement(d, e, anime) {
  const ecranDe = (q) => (q === combat.g ? 0 : 1);
  if (anime) {
    if (e.k === "coup") {
      const a = ecranDe(e.q), c = 1 - a;
      animer(a, "attaque"); animer(c, e.x.crit ? "touche-fort" : "touche");
      expression(c, "douleur", 520); expression(a, "determine", 0);
      effet(c, e.x.crit ? "critique" : "impact", e.x.crit ? 760 : 560);
      bulle(c, `−${e.d}`, e.x.crit ? "crit" : "degat");
      if (e.x.crit) bulle(c, "Critique !", "info crit-txt", 80);
      const pouvoirs = (e.x.p || []).filter((p) => LIBELLES[p]);
      let rang = 0;
      for (const p of pouvoirs) {
        if (SPECTACULAIRES.has(p)) eclat(`Combo ${LIBELLES[p]}`, "combo " + p);
        else bulle(a, LIBELLES[p], "pouvoir " + p, 120 + rang * 240, rang++ * 26);
      }
      if (e.x.v > 0) bulle(a, `+${e.x.v}`, "soin", 160);
      if ((e.x.p || []).includes("venin")) $(`#c${c} .bs-c-corps`).classList.add("empoisonne");
      jouer(e.x.crit ? "crit" : "coup");
    } else if (e.k === "esquive") {
      const a = ecranDe(e.q), c = 1 - a;
      animer(a, "attaque"); animer(c, "esquive"); expression(c, "surprise", 500); effet(c, "esquive", 520);
      bulle(c, "Esquive", "info"); jouer("esquive");
    } else if (e.k === "poison") {
      const c = ecranDe(e.q); animer(c, "touche"); bulle(c, `−${e.d}`, "poison"); effet(c, "poison", 700); expression(c, "douleur", 420); jouer("poison");
    } else if (e.k === "regen") {
      const c = ecranDe(e.q); bulle(c, `+${e.d}`, "soin"); animer(c, "soigne"); effet(c, "soin", 800); expression(c, "joie", 600); jouer("soin");
    } else if (e.k === "etourdi") {
      const c = ecranDe(e.q); bulle(c, "Tour perdu", "info etourdi"); expression(c, "peur", 700); animer(c, "etourdi"); effet(c, "etourdi", 900); jouer("etourdi");
    } else if (e.k === "etourdit") {
      const c = 1 - ecranDe(e.q); bulle(c, "Étourdi !", "info etourdi"); jouer("etourdi");
    } else if (e.k === "renvoi") {
      const proprio = ecranDe(e.q), a = 1 - proprio;
      bulle(a, `−${e.d}`, "renvoi"); bulle(proprio, "Réflexion", "pouvoir reflexion"); animer(a, "touche"); effet(proprio, "renvoi", 600); expression(a, "douleur", 420); jouer("renvoi");
    }
  }
  majBarres(d, e.pv, e.st);
  // Fin du poison : on retire la teinte verte
  for (const ecran of [0, 1]) { const reel = ecran === 0 ? combat.g : 1 - combat.g; if (!(e.st?.[reel]?.[1] > 0)) $(`#c${ecran} .bs-c-corps`).classList.remove("empoisonne"); }
}
function finDuel(d, anime) {
  const iMoi = indexDe(moi.id);
  const gEcran = d.gagnant === combat.g ? 0 : 1, pEcran = 1 - gEcran;
  const ko = d.pv[d.gagnant === 0 ? 1 : 0] <= 0;
  $(`#c${pEcran} .bs-c-corps`).classList.add(ko ? "ko" : "vaincu");
  $(`#c${gEcran} .bs-c-corps`).classList.add("vainqueur");
  expression(pEcran, ko ? "ko" : "douleur", 0); expression(gEcran, "victoire", 0);
  if (ko && anime) effet(pEcran, "ko", 1400);
  ajouterJournal(`<b>${echapper(nomCote(d, d.gagnant))}</b> gagne le duel${ko ? " par K.O." : " aux PV restants"}.`, "fin");
  const kG = d.gagnant === 0 ? d.a : d.b, concerne = d.a === iMoi || d.b === iMoi;
  const r = $("#resultat");
  const raison = ko ? "" : `<small>Fin au tour ${d.tours} : victoire aux PV restants.</small>`;
  if (concerne) {
    const gagne = kG === iMoi;
    r.className = "bs-resultat visible " + (gagne ? "gagne" : "perdu");
    r.innerHTML = gagne ? `<b>Victoire</b><span>Tes PV de partie sont intacts.</span>${raison}`
      : `<b>Défaite</b><span>Tu perds <strong>${d.perte} PV de partie</strong> (les PV de combat, eux, repartent au maximum à chaque duel).</span>${raison}`;
    if (anime) jouer(gagne ? "victoire" : "defaite");
  } else {
    r.className = "bs-resultat visible";
    r.innerHTML = `<b>${echapper(kG < 0 ? "La bestiole sauvage" : partie.joueurs[kG]?.pseudo)} gagne</b>${raison}`;
    if (anime) jouer("ko");
  }
}
function renduAutresDuels() {
  $("#autres-duels").innerHTML = partie.duels.map((d, i) =>
    `<li><button type="button" class="bs-mini-duel${i === combat.duel ? " regarde" : ""}" data-duel="${i}">` +
    `<span class="bs-mini-noms"><b>${echapper(nomCote(d, 0))}</b><i>contre</i><b>${echapper(nomCote(d, 1))}</b></span>` +
    `<span class="bs-mini-pv"><i data-cote="0"></i><i data-cote="1"></i></span><em class="bs-mini-etat">En cours</em></button></li>`).join("");
}
function majAutresDuels(t) {
  partie.duels.forEach((d, i) => {
    const el = $(`.bs-mini-duel[data-duel="${i}"]`);
    if (!el) return;
    const ecoule = (t - debutDuel()) / (d.f || 1);
    let pv = d.pvmax;
    for (const e of d.journal) { if (e.at <= ecoule) pv = e.pv; else break; }
    const fini = ecoule >= d.duree;
    if (fini) pv = d.pv;
    $$(".bs-mini-pv i", el).forEach((b, c) => { b.style.width = Math.max(0, pv[c]) / d.pvmax[c] * 100 + "%"; });
    BG.texte($(".bs-mini-etat", el), t < debutDuel() ? "Prêts" : fini ? `${nomCote(d, d.gagnant)} gagne` : "En cours");
    el.classList.toggle("fini", fini);
  });
}
// Journal du combat : une ligne lisible par événement du duel regardé (le plus récent en haut)
const LIGNES_MAX = 40;
function texteEvenement(d, e) {
  const n = (q) => `<b>${echapper(nomCote(d, q))}</b>`;
  const pouvoirs = (e.x?.p || []).filter((p) => LIBELLES[p]).map((p) => LIBELLES[p]);
  const extra = pouvoirs.length ? ` <span class="bs-j-pouvoir">${pouvoirs.join(" · ")}</span>` : "";
  switch (e.k) {
    case "coup": return [`${n(e.q)} frappe ${n(1 - e.q)} : <strong>−${e.d}</strong>${e.x.crit ? " <em>critique</em>" : ""}${e.x.v > 0 ? ` <span class="bs-j-soin">+${e.x.v}</span>` : ""}${extra}`, e.x.crit ? "crit" : "coup"];
    case "esquive": return [`${n(1 - e.q)} esquive l'attaque de ${n(e.q)}`, "esquive"];
    case "poison": return [`${n(e.q)} subit le poison : <strong>−${e.d}</strong>`, "poison"];
    case "regen": return [`${n(e.q)} se régénère : <span class="bs-j-soin">+${e.d}</span>`, "soin"];
    case "etourdi": return [`${n(e.q)} est étourdi et perd son tour`, "etourdi"];
    case "etourdit": return [`${n(e.q)} étourdit ${n(1 - e.q)}`, "etourdi"];
    case "renvoi": return [`${n(e.q)} renvoie <strong>${e.d}</strong> dégât${e.d > 1 ? "s" : ""} à ${n(1 - e.q)}`, "renvoi"];
    default: return [null, ""];
  }
}
const ICO_JOURNAL = { coup: "attaque", crit: "critique", esquive: "esquive", poison: "poison", soin: "soin", etourdi: "etourdi", renvoi: "renvoi", fin: "couronne" };
function ajouterJournal(html, type) {
  const ol = $("#journal");
  const enHaut = ol.scrollTop < 40;   // si le joueur relit des lignes plus anciennes, on ne le déplace pas
  const li = document.createElement("li");
  li.className = "bs-j " + type;
  li.innerHTML = `<span class="bs-j-ico">${ico(ICO_JOURNAL[type] || "attaque", 18)}</span><span class="bs-j-texte">${html}</span>`;
  ol.prepend(li);
  while (ol.children.length > LIGNES_MAX) ol.lastChild.remove();
  if (enHaut) ol.scrollTop = 0;
}
function majJournal(d, jusqua) {
  const ol = $("#journal");
  const deja = +(ol.dataset.n ?? -1);
  if (jusqua <= deja) return;
  const debut = jusqua - deja > LIGNES_MAX ? jusqua - LIGNES_MAX : deja + 1;
  for (let i = debut; i <= jusqua; i++) { const [t, type] = texteEvenement(d, d.journal[i]); if (t) ajouterJournal(t, type); }
  ol.dataset.n = jusqua;
  const coups = d.journal.slice(0, jusqua + 1).filter((e) => e.k === "coup" || e.k === "esquive").length;
  BG.texte("#journal-tour", coups ? `${pluriel(coups, "attaque")}` : "");
}

// Lecture du duel regardé à l'instant t (même horloge que le serveur)
function lireCombat(t) {
  const d = partie.duels[combat.duel];
  if (!d) return;
  const debut = debutDuel(), f = d.f || 1;
  const intro = cfg.durees_ms.intro;
  if (t < debut) {
    if (!combat.intro && debut - t <= intro) {
      combat.intro = true;
      $("#duel").classList.add("intro");
      if (!reduit()) jouer("versus");
    }
    BG.texte("#combat-etat", "Préparez-vous…");
    if (!$("#journal").children.length) $("#journal").innerHTML = `<li class="bs-j vide">Le duel va commencer.</li>`;
    return;
  }
  $("#duel").classList.remove("intro");
  $(".bs-j.vide")?.remove();
  const ecoule = (t - debut) / f;
  const deja = combat.joues[combat.duel];
  let dernier = deja;
  while (dernier + 1 < d.journal.length && d.journal[dernier + 1].at <= ecoule) dernier++;
  if (dernier > deja) {
    // Trop de retard (onglet en arrière-plan, actualisation) : on rattrape sans animer
    const rattrapage = dernier - deja > 2;
    for (let i = deja + 1; i <= dernier; i++) jouerEvenement(d, d.journal[i], !rattrapage || i === dernier);
    combat.joues[combat.duel] = dernier;
    majJournal(d, dernier);
  }
  const fini = ecoule >= d.duree;
  BG.texte("#combat-etat", fini ? "Duel terminé" : "Combat !");
  if (fini && !combat.fini[combat.duel]) { combat.fini[combat.duel] = true; finDuel(d, ecoule - d.duree < 1500); }
}

// ---------------------------------------------------------------- Fin
function renduFin() {
  montrer("fin");
  const iMoi = indexDe(moi.id);
  // Classement : survivant d'abord, puis manche d'élimination (la plus tardive d'abord), puis victoires
  const ordre = partie.joueurs.map((j, k) => ({ j, k })).sort((a, b) =>
    (b.j.vivant - a.j.vivant) || ((b.j.elimine || 999) - (a.j.elimine || 999)) || ((b.j.stats?.victoires || 0) - (a.j.stats?.victoires || 0)));
  const seul = partie.joueurs.length === 1;
  const premier = ordre[0];
  const cle = `${partie.id}:${partie.numero}:fin`;
  if ($("#vue-fin").dataset.cle !== cle) {
    $("#vue-fin").dataset.cle = cle;
    if (!seul && premier.j.vivant) jouer(premier.k === iMoi ? "sacre" : "victoire");
  }
  const victoire = !seul && premier.j.vivant && premier.k === iMoi;
  $("#fin-banniere").hidden = !victoire;
  BG.texte("#fin-titre", victoire ? "Tu gagnes la partie" : seul ? `Tu as tenu ${pluriel(partie.manche, "manche")}` : premier.j.vivant ? `${premier.j.pseudo} gagne la partie` : "Fin de partie");
  BG.texte("#fin-sous-titre", seul ? `${pluriel(premier.j.stats?.victoires || 0, "duel gagné", "duels gagnés")} contre les bestioles sauvages.` : `${pluriel(partie.manche, "manche")} de combat.`);
  // Podium
  const places = seul ? [ordre[0]] : ordre.slice(0, 3);
  const ordrePodium = places.length === 3 ? [places[1], places[0], places[2]] : places.length === 2 ? [places[1], places[0]] : places;
  $("#podium").innerHTML = ordrePodium.map((p) => {
    const rang = ordre.indexOf(p) + 1;
    return `<div class="bs-marche r${rang}"><div class="bs-marche-dessin">${bestiole(p.j.morceaux, couleurDe(p.k), { taille: rang === 1 ? 210 : 150, humeur: rang === 1 && p.j.vivant ? "victoire" : rang === 1 ? "neutre" : "ko" })}</div>` +
      `<b ${p.j.bot ? "" : `data-joueur="${p.j.id}"`}>${rang === 1 && p.j.vivant ? ico("couronne", 18) : ""}${echapper(p.j.pseudo)}</b><span class="bs-marche-socle">${rang}</span></div>`;
  }).join("");
  $("#fin-classement").innerHTML = ordre.map(({ j, k }, r) => {
    const s = j.stats || {};
    return `<li class="${k === iMoi ? "moi" : ""}"><span class="bs-rang">${r + 1}</span>${avatar(j, k)}<span class="bs-cl-nom"><b ${j.bot ? "" : `data-joueur="${j.id}"`}>${echapper(j.pseudo)}</b>` +
      `<small>${j.vivant ? (seul ? "Toujours debout" : "Survivant") : `Éliminé à la manche ${j.elimine}`}</small></span>` +
      `<span class="bs-cl-stat"><b>${s.victoires || 0}</b><small>victoires</small></span><span class="bs-cl-stat"><b>${s.defaites || 0}</b><small>défaites</small></span></li>`;
  }).join("");
  // Mon résumé
  const j = moiJ(), s = j.stats || {};
  const pieces = Object.values(j.morceaux || {});
  $("#fin-resume").innerHTML = `<div class="bs-resume-dessin">${bestiole(j.morceaux, couleurDe(iMoi), { taille: 180, humeur: j.vivant ? "victoire" : "ko" })}</div>` +
    `<dl class="bs-resume-chiffres">` +
    [["Manches jouées", j.elimine || partie.manche], ["Duels gagnés", s.victoires || 0], ["Duels perdus", s.defaites || 0], ["Dégâts infligés", s.degats || 0],
     ["Pièces obtenues", s.pieces || pieces.length], ["Fusions", s.fusions || 0], ["Combos activés", (s.combos || []).length]]
      .map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("") + `</dl>` +
    `<div class="bs-resume-pieces">${pieces.map((m) => `<span class="bs-piece-puce n${m.niv}">${echapper(R.nomPiece(m.id, m.niv))}</span>`).join("")}${(s.combos || []).map((c) => comboPuce(c, 0, "petit")).join("")}</div>`;
  $("#rejouer").hidden = partie.hote !== moi.id;
  BG.texte("#fin-attente", partie.hote === moi.id ? "" : "L'hôte peut relancer une partie avec les mêmes joueurs.");
}

// ================================================================== Changements de phase (sons, élimination, remise à zéro)
function changementDePhase(avant, n) {
  if (n.statut === "greffe") {
    selection = { emplacements: [], posture: null }; survol = null; monChoixCharge = null; envoi = false;
    const j = n.joueurs.find((x) => x.id === moi.id);
    if (j?.pret && j.vivant) chargerMonChoix();
    if (avant?.statut === "combat") {
      // Élimination à la fin des combats ?
      if (j && !j.vivant && j.elimine === avant.manche) {
        $("#elimination").hidden = false; jouer("elimine");
      }
    }
    if (n.manche === 1) lancerMusique();
  }
  if (n.statut === "combat") combat = null;
  if (n.statut !== "greffe" && n.statut !== "combat") $("#elimination").hidden = true;
  if (n.statut === "finie" && avant && avant.statut !== "finie") {
    const j = n.joueurs.find((x) => x.id === moi.id);
    if (j && !j.vivant && j.elimine === avant.manche && n.joueurs.length > 1) jouer("elimine");
  }
}
async function chargerMonChoix() {
  try {
    const { data } = await BG.sb.rpc("bestioles_mon_choix", { p_code: partie.code });
    if (data?.emplacements) { monChoixCharge = data; rendu(); }
  } catch {}
}

// ================================================================== Horloge : chrono, lecture du combat, phase suivante
let dernierTic = -1;
function horloge() {
  const p = partie;
  if (!p || !["greffe", "combat"].includes(p.statut) || !p.fin_phase) return;
  const t = maintenant(), fin = new Date(p.fin_phase).getTime();
  if (p.statut === "greffe") {
    const reste = Math.max(0, Math.ceil((fin - t) / 1000));
    const c = $("#barre-chrono");
    BG.texte(c, reste + " s");
    c.classList.toggle("urgent", reste <= 10);
    c.style.setProperty("--p", Math.max(0, Math.min(1, (fin - t) / (cfg.greffe_secondes * 1000))));
    const j = moiJ();
    if (reste <= 5 && reste > 0 && reste !== dernierTic && j?.vivant && !j.pret) { dernierTic = reste; jouer("tic"); }
  } else if (combat) {
    BG.texte("#barre-chrono", "");
    lireCombat(t);
    majAutresDuels(t);
  }
  const cle = `${p.id}:${p.statut}:${p.manche}:${p.version}`;
  if (t > fin + 400 + (p.hote === moi?.id ? 0 : DECALAGE_CLIENT) && tempsEnvoye !== cle) {
    tempsEnvoye = cle;
    appel("temps").then((r) => {
      essaisTemps = 0;
      if (r?.version === p.version) setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, 700);
      recevoir(r);
    }).catch(() => setTimeout(() => { if (tempsEnvoye === cle) tempsEnvoye = null; }, Math.min(8000, 2000 * 2 ** essaisTemps++)));
  }
}

// ================================================================== Accueil, guide et réglages
const ETAPES = [
  ["Ta bestiole", "Tout le monde part de la même petite bestiole ronde. Au fil des manches, tu lui greffes des pièces sur 5 emplacements : tête, bras, dos, jambes et queue."],
  ["La greffe", "À chaque manche, choisis 2 améliorations sur deux emplacements différents. Emplacement vide : nouvelle pièce au niveau 1. Emplacement occupé : la même pièce fusionne et monte d'un niveau (3 au maximum). On ne remplace jamais une pièce."],
  ["Les pouvoirs", "Chaque pièce donne un pouvoir : charge des cornes, venin du dard, régénération du lézard, esquive des ailes… Plus le niveau est haut, plus il est fort."],
  ["Les combos", "Certaines paires de pièces débloquent un combo : Guêpe (ailes + dard), Taureau (cornes + sabots), Tortue (carapace + lézard)… Sa version dépend du plus petit niveau des deux pièces."],
  ["La posture", "Choisis aussi une posture secrète : Agressif bat Rusé, Rusé bat Prudent, Prudent bat Agressif. La posture gagnante frappe plus fort pendant tout le duel."],
  ["Le combat", "Les bestioles s'affrontent en duel automatique, deux par deux (une bestiole sauvage complète si vous êtes en nombre impair). Les PV de combat repartent au maximum à chaque duel."],
  ["La partie", "Chaque défaite coûte des PV de partie (15 au départ), un peu plus à chaque manche. À 0, ta bestiole est éliminée. La dernière debout gagne."],
];
let etape = 0;
function ouvrirGuide(n = 0) {
  etape = n;
  const f = $("#guide");
  f.hidden = false;
  majGuide();
  $("#guide-suivant").focus();
}
function majGuide() {
  const [titre, texte] = ETAPES[etape];
  BG.texte("#guide-titre", titre);
  BG.texte("#guide-texte", texte);
  BG.texte("#guide-etape", `${etape + 1} / ${ETAPES.length}`);
  $("#guide-points").innerHTML = ETAPES.map((_, i) => `<i class="${i === etape ? "on" : ""}"></i>`).join("");
  $("#guide-precedent").disabled = etape === 0;
  BG.texte("#guide-suivant", etape === ETAPES.length - 1 ? "C'est parti" : "Suivant");
  const exemples = [
    [{}, "neutre"], [{ tete: { id: "cornes", niv: 1 }, bras: { id: "pince", niv: 2 } }, "joie"], [{ queue: { id: "dard", niv: 3 }, dos: { id: "ailes", niv: 2 } }, "neutre"],
    [{ tete: { id: "cornes", niv: 2 }, pattes: { id: "sabots", niv: 2 }, dos: { id: "carapace", niv: 1 } }, "victoire"], [{ tete: { id: "oeil", niv: 2 }, bras: { id: "griffes", niv: 1 } }, "surprise"],
    [{ bras: { id: "tentacule", niv: 2 }, pattes: { id: "ventouses", niv: 2 }, queue: { id: "massue", niv: 1 } }, "douleur"],
    [{ tete: { id: "cornes", niv: 3 }, bras: { id: "pince", niv: 3 }, dos: { id: "epines", niv: 3 }, pattes: { id: "lievre", niv: 3 }, queue: { id: "lezard", niv: 3 } }, "victoire"],
  ];
  $("#guide-dessin").innerHTML = bestiole(exemples[etape][0], teinte(etape), { taille: 200, humeur: exemples[etape][1] });
}
function fermerGuide() { $("#guide").hidden = true; try { localStorage.setItem("bs_guide_vu", "1"); } catch {} }

function majSon() {
  const r = reglage();
  $$("[data-son]").forEach((b) => { b.innerHTML = icone(r.muet ? "muet" : "son"); b.setAttribute("aria-label", r.muet ? "Réactiver le son" : "Couper le son"); });
  $("#vol-musique").value = r.musique; $("#vol-sfx").value = r.sfx; $("#son-muet").checked = r.muet;
}

// ================================================================== Événements
function relier() {
  const action = (sel, zone, f) => $(sel).addEventListener("click", async (e) => {
    e.preventDefault();
    const b = e.currentTarget; b.disabled = true; $(zone).textContent = "";
    try { await f(); } catch (err) { $(zone).textContent = err.message; jouer("erreur"); } finally { b.disabled = false; if (partie) rendu(); }
  });
  action("#creer", "#erreur-accueil", async () => suivre(await appel("creer", {}, null)));
  action("#lancer", "#erreur-salon", async () => recevoir(await appel("lancer")));
  action("#quitter", "#erreur-salon", async () => { await appel("quitter"); quitterVue(); });
  action("#rejouer", "#erreur-fin", async () => recevoir(await appel("rejouer")));
  action("#ajouter-robot", "#erreur-salon", async () => recevoir(await appel("robot")));
  $("#quitter-fin").addEventListener("click", async () => { try { await appel("quitter"); } catch {} quitterVue(); });
  $("#salon-joueurs").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-robot]"); if (!b) return;
    b.disabled = true;
    try { recevoir(await appel("retirer_robot", { id: b.dataset.robot })); } catch (err) { $("#erreur-salon").textContent = err.message; b.disabled = false; }
  });
  $("#form-rejoindre").addEventListener("submit", async (e) => {
    e.preventDefault(); $("#erreur-accueil").textContent = "";
    const code = $("#champ-code").value;
    if (!/^[A-Z]{4}$/.test(code)) { $("#erreur-accueil").textContent = "Le code doit contenir 4 lettres."; return; }
    const b = $("#bouton-rejoindre"); b.disabled = true;
    try { suivre(await appel("rejoindre", {}, code)); } catch (err) { $("#erreur-accueil").textContent = err.message; jouer("erreur"); } finally { b.disabled = false; }
  });
  $("#champ-code").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); });
  const copier = async (texte, bouton, ok) => {
    const avant = bouton.textContent;
    try { await navigator.clipboard.writeText(texte); bouton.textContent = ok; toast(ok, "succes", 1800); }
    catch { bouton.textContent = texte; }
    setTimeout(() => { bouton.textContent = avant; }, 2000);
  };
  $("#copier-code").addEventListener("click", (e) => copier(partie.code, e.currentTarget, "Code copié"));
  $("#copier-lien").addEventListener("click", (e) => copier(location.origin + location.pathname + "?code=" + partie.code, e.currentTarget, "Lien copié"));

  // Greffe
  $("#offres").addEventListener("click", (e) => { const b = e.target.closest("[data-e]"); if (b && !b.disabled) choisirCarte(b.dataset.e); });
  $("#offres").addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const b = e.target.closest("[data-e]"); const n = b && !b.disabled ? b.dataset.e : null;
    if (n !== survol) { survol = n; renduGreffe(); }
  });
  $("#offres").addEventListener("pointerleave", () => { if (survol) { survol = null; renduGreffe(); } });
  $("#postures").addEventListener("click", (e) => {
    const b = e.target.closest("[data-posture]"); if (!b || b.disabled) return;
    selection.posture = b.dataset.posture; jouer("choix"); renduGreffe();
  });
  $("#valider").addEventListener("click", async () => {
    const j = moiJ();
    if (!R.choixValide(j.offres, selection.emplacements) || !selection.posture || envoi) return;
    envoi = true; $("#erreur-greffe").textContent = ""; renduGreffe();
    try {
      const r = await appel("valider", { emplacements: selection.emplacements, posture: selection.posture });
      monChoixCharge = { ...selection };
      jouer("pret");
      recevoir(r);
    } catch (err) { $("#erreur-greffe").textContent = err.message; jouer("erreur"); }
    finally { envoi = false; if (partie?.statut === "greffe") renduGreffe(); }
  });

  // Combat : choisir le duel regardé
  $("#autres-duels").addEventListener("click", (e) => {
    const b = e.target.closest("[data-duel]"); if (!b || !combat) return;
    combat.duel = +b.dataset.duel;
    preparerDuel(); renduAutresDuels(); majAutresDuels(maintenant());
  });
  $("#fermer-elimination").addEventListener("click", () => { $("#elimination").hidden = true; });

  // Guide et réglages
  $$("[data-guide]").forEach((b) => b.addEventListener("click", () => ouvrirGuide(0)));
  $("#guide-precedent").addEventListener("click", () => { if (etape > 0) { etape--; majGuide(); } });
  $("#guide-suivant").addEventListener("click", () => { if (etape < ETAPES.length - 1) { etape++; majGuide(); } else fermerGuide(); });
  $("#guide-fermer").addEventListener("click", fermerGuide);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("#guide").hidden) fermerGuide();
    if (!$("#reglages").hidden) $("#reglages").hidden = true;
    if (!$("#elimination").hidden) $("#elimination").hidden = true;
  });
  $$("[data-son]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const r = $("#reglages"); r.hidden = !r.hidden;
    const rect = b.getBoundingClientRect();
    r.style.top = Math.round(rect.bottom + 8 + scrollY) + "px";
    r.style.left = Math.round(Math.max(12, Math.min(innerWidth - 272, rect.right - 260))) + "px";
  }));
  document.addEventListener("click", (e) => { if (!$("#reglages").hidden && !e.target.closest("#reglages")) $("#reglages").hidden = true; });
  $("#vol-musique").addEventListener("input", (e) => { regler({ musique: +e.target.value }); if (+e.target.value > 0 && partie && partie.statut !== "salon") lancerMusique(); });
  $("#vol-sfx").addEventListener("input", (e) => { regler({ sfx: +e.target.value }); jouer("clic"); });
  $("#son-muet").addEventListener("change", (e) => { regler({ muet: e.target.checked }); majSon(); if (!e.target.checked && partie && ["greffe", "combat"].includes(partie.statut)) lancerMusique(); });
}

// ================================================================== Démarrage
async function chargerRegles() {
  for (let essai = 0; essai < 4; essai++) {
    const { data, error } = await BG.sb.rpc("bestioles_regles");
    if (!error && data) return data;
    await new Promise((r) => setTimeout(r, 800 * (essai + 1)));
  }
  throw new Error("Impossible de charger les règles du jeu. Recharge la page.");
}
async function demarrer(joueur) {
  if (!joueur || moi) return;
  moi = joueur;
  try { cfg = await chargerRegles(); } catch (e) { $("#erreur-accueil").textContent = e.message; return; }
  const code = new URLSearchParams(location.search).get("code");
  if (!code) { montrer("accueil"); if (!localStorage.getItem("bs_guide_vu")) ouvrirGuide(0); return; }
  try { suivre(await appel("rejoindre", {}, code.toUpperCase())); }
  catch (err) { montrer("accueil"); $("#erreur-accueil").textContent = err.message; }
}
function initialiser() {
  $(".bs-accueil-arene").innerHTML = decor(ARENES[0]);
  $("#accueil-dessin").innerHTML = bestiole({ tete: { id: "cornes", niv: 2 }, bras: { id: "pince", niv: 2 }, dos: { id: "ailes", niv: 2 }, pattes: { id: "sabots", niv: 1 }, queue: { id: "dard", niv: 3 } }, teinte(0), { taille: 300, humeur: "determine", titre: "Une bestiole" });
  $("#accueil-dessin-2").innerHTML = bestiole({ tete: { id: "crocs", niv: 2 }, bras: { id: "tentacule", niv: 2 }, dos: { id: "epines", niv: 2 }, pattes: { id: "lievre", niv: 1 }, queue: { id: "lezard", niv: 2 } }, teinte(1), { taille: 220, humeur: "joie" });
  $$("button.bs-rond[data-guide]").forEach((b) => { b.innerHTML = icone("aide"); });
  $$("#postures [data-posture]").forEach((b) => { $(".bs-pi", b).innerHTML = icone(b.dataset.posture); });
  relier();
  majSon();
  montrer("accueil");
  setInterval(horloge, 100);
  document.addEventListener("bg:joueur", (e) => demarrer(e.detail));
  BG.pret.then(() => demarrer(BG.joueur));
}
initialiser();
BG.bestioles = { dessin: bestiole };
