// Fonction serveur du jeu Undercover. Elle seule distribue les mots et applique les règles.
// Les mots secrets ne sont jamais dans la table publique : chacun lit le sien dans uc_mots.
import { createClient } from "npm:@supabase/supabase-js@2";
import { tirerPaire } from "./paires.ts";

const INDICE_SECONDES = 40;
const VOTE_SECONDES = 60;
const DEVINE_SECONDES = 30;
const CHOIX_SECONDES = 20;
const MAX_TOURS = 3;        // tours d'indices maximum avant le vote
const EXCLUSION_SECONDES = 20;
const INACTIF_MAX = 2;      // actions ratées d'affilée (indice, vote ou choix) avant un vote d'exclusion
const MARGE_MS = 2500;
const GRACE_MS = 1000;      // on attend 1 s après la fin affichée avant de passer la main
const MAX_JOUEURS = 12;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

type Role = "civil" | "undercover" | "mrwhite";
type Joueur = { id: string; pseudo: string; elimine: boolean; role?: Role | null };

class ErreurJeu extends Error {}
const refuser = (message: string): never => { throw new ErreurJeu(message); };
// Chaque réponse donne l'heure du serveur : les pages s'en servent pour caler leur minuteur.
const reponse = (corps: any) => new Response(JSON.stringify({ ...corps, maintenant: Date.now() }), { headers: { ...CORS, "Content-Type": "application/json" } });
const normaliser = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const dansSecondes = (s: number) => new Date(Date.now() + s * 1000).toISOString();
const melanger = <T>(t: T[]) => { const c = [...t]; for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } return c; };
const NOMS_ROLE: Record<Role, string> = { civil: "Civil", undercover: "Undercover", mrwhite: "Mr White" };
const C_ETAIT: Record<Role, string> = { civil: "C'était un civil…", undercover: "C'était un Undercover !", mrwhite: "C'était Mr White !" };
const DUREES: Record<string, number> = { indices: 40, choix: 20, vote: 60, devine: 30 };
// Annonce affichée en grand chez tout le monde (numérotée pour ne la montrer qu'une fois).
const annonce = (p: any, a: Record<string, unknown>) => ({ annonce: { n: (p.annonce?.n ?? 0) + 1, ...a } });

// ---------------------------------------------------------------- Lecture / écriture

async function charger(id: string) {
  const { data } = await admin.from("uc_parties").select("*").eq("id", id).maybeSingle();
  if (!data) refuser("Partie introuvable.");
  return data;
}
async function secrets(id: string) {
  const { data } = await admin.from("uc_secrets").select("*").eq("partie_id", id).maybeSingle();
  return data;
}

// Applique un changement en relisant la partie si quelqu'un a joué en même temps.
async function modifier(id: string, calcul: (p: any) => Promise<Record<string, unknown> | null>) {
  for (let essai = 0; essai < 4; essai++) {
    const p = await charger(id);
    const changements = await calcul(p);
    if (!changements) return p;
    const { data } = await admin.from("uc_parties")
      .update({ ...changements, version: p.version + 1, maj_le: new Date().toISOString() })
      .eq("id", id).eq("version", p.version).select().maybeSingle();
    if (data) return data;
  }
  refuser("La partie vient de bouger, réessaie.");
}

// ---------------------------------------------------------------- Règles

const vivants = (joueurs: Joueur[]) => joueurs.filter((j) => !j.elimine);

function prochainSansIndice(p: any, depuis: number): number | null {
  const st = p.sous_tour ?? 1;
  const ontParle = new Set(p.indices.filter((i: any) => i.manche === p.manche && (i.tour ?? 1) === st).map((i: any) => i.joueur));
  for (let k = 1; k <= p.joueurs.length; k++) {
    const i = (depuis + k) % p.joueurs.length;
    if (!p.joueurs[i].elimine && !ontParle.has(p.joueurs[i].id)) return i;
  }
  return null;
}

function premierVivantDepuis(joueurs: Joueur[], i: number) {
  for (let k = 0; k < joueurs.length; k++) { const j = (i + k) % joueurs.length; if (!joueurs[j].elimine) return j; }
  return 0;
}

function nouvelleManche(p: any, joueurs: Joueur[], evenement: string) {
  const manche = p.manche + 1;
  return {
    statut: "indices", manche, joueurs, ont_vote: [], sous_tour: 1, choix: {},
    tour: premierVivantDepuis(joueurs, (manche - 1) % joueurs.length),
    fin_phase: dansSecondes(INDICE_SECONDES), dernier_evenement: evenement,
  };
}

// Qui a gagné ? null si la partie continue.
function verdict(joueurs: Joueur[], roles: Record<string, Role>): string | null {
  const v = vivants(joueurs);
  const civils = v.filter((j) => roles[j.id] === "civil").length;
  const imposteurs = v.length - civils;
  if (imposteurs === 0) return "civils";
  if (civils <= 1) return "imposteurs";
  return null;
}

function finir(joueurs: Joueur[], s: any, vainqueur: string, evenement: string) {
  return {
    statut: "finie", vainqueur, fin_phase: null, ont_vote: [],
    joueurs: joueurs.map((j) => ({ ...j, role: s.roles[j.id] })),
    revelation: { mot_civil: s.mot_civil, mot_undercover: s.mot_undercover, roles: s.roles },
    dernier_evenement: evenement,
  };
}

const TEXTE_VAINQUEUR: Record<string, string> = {
  civils: "Les civils gagnent !", imposteurs: "Les imposteurs gagnent !", mrwhite: "Mr White gagne !",
};

// Après une élimination (ou un vote nul) : fin de partie ou nouvelle manche.
function suite(p: any, joueurs: Joueur[], s: any, evenement: string) {
  const v = verdict(joueurs, s.roles);
  if (v) return finir(joueurs, s, v, `${evenement} ${TEXTE_VAINQUEUR[v]}`);
  return nouvelleManche(p, joueurs, evenement);
}

async function resoudreVote(p: any) {
  const s = await secrets(p.id);
  const compte: Record<string, number> = {};
  for (const [cle, cible] of Object.entries(s.votes ?? {}) as [string, string][]) {
    if (cle.startsWith(`${p.manche}:`)) compte[cible] = (compte[cible] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(compte));
  const enTete = Object.keys(compte).filter((id) => compte[id] === max);
  const publicVote = p.reglages?.vote === "public";
  const votantsDe = (id: string) => Object.entries(s.votes ?? {})
    .filter(([cle, cible]) => cle.startsWith(`${p.manche}:`) && cible === id).map(([cle]) => cle.slice(cle.indexOf(":") + 1));
  const resultat = p.joueurs.filter((j: Joueur) => compte[j.id]).map((j: Joueur) =>
    ({ id: j.id, pseudo: j.pseudo, voix: compte[j.id], ...(publicVote ? { votants: votantsDe(j.id) } : {}) }))
    .sort((a: any, b: any) => b.voix - a.voix);
  const detail = publicVote ? { detail: resultat.map((r: any) => ({ id: r.id, pseudo: r.pseudo, votants: r.votants })) } : {};

  if (max === 0 || enTete.length > 1) {
    return {
      ...nouvelleManche(p, p.joueurs, max === 0 ? "Personne n'a voté : on refait un tour d'indices." : "Égalité : personne n'est éliminé, on refait un tour d'indices."),
      dernier_vote: { resultat, elimine: null },
      ...annonce(p, max === 0
        ? { type: "neutre", titre: "Personne n'a voté", texte: "Personne n'est éliminé. Nouvelle manche !" }
        : { type: "neutre", ...detail, titre: "Égalité !", texte: `${enTete.map((id) => p.joueurs.find((j: Joueur) => j.id === id)?.pseudo).join(" et ")} à ${max} voix : personne n'est éliminé.` }),
    };
  }
  const joueurs: Joueur[] = structuredClone(p.joueurs);
  const elimine = joueurs.find((j) => j.id === enTete[0])!;
  elimine.elimine = true;
  elimine.role = s.roles[elimine.id];
  const vote = { resultat, elimine: { pseudo: elimine.pseudo, role: elimine.role } };
  const voix = `${max} voix`;
  if (elimine.role === "mrwhite") {
    return {
      joueurs, statut: "devine", tour: joueurs.indexOf(elimine), fin_phase: dansSecondes(DEVINE_SECONDES), dernier_vote: vote,
      dernier_evenement: `${elimine.pseudo} était Mr White ! Il a ${DEVINE_SECONDES} secondes pour deviner le mot des civils.`,
      ...annonce(p, { type: "elimine", ...detail, pseudo: elimine.pseudo, role: "mrwhite", titre: `${elimine.pseudo} est éliminé`, voix,
        texte: `C'était Mr White ! Il a ${DEVINE_SECONDES} secondes pour deviner le mot des civils.` }),
    };
  }
  const res: any = suite(p, joueurs, s, `${elimine.pseudo} est éliminé : il était ${NOMS_ROLE[elimine.role!]}.`);
  return {
    ...res, dernier_vote: vote,
    ...annonce(p, { type: "elimine", ...detail, pseudo: elimine.pseudo, role: elimine.role, titre: `${elimine.pseudo} est éliminé`, voix,
      texte: C_ETAIT[elimine.role!], fin: res.statut === "finie" ? TEXTE_VAINQUEUR[res.vainqueur] : undefined }),
  };
}

const versVote = (evenement: string) =>
  ({ statut: "vote", ont_vote: [], choix: {}, fin_phase: dansSecondes(VOTE_SECONDES), dernier_evenement: `${evenement} Place au vote !` });

// Passe à l'indice suivant. Quand tout le monde a parlé : choix (voter ou refaire un tour), ou vote direct au 3e tour.
function apresIndice(p: any, indices: any[], evenement: string) {
  const maj = { ...p, indices };
  const suivant = prochainSansIndice(maj, p.tour);
  if (suivant === null) {
    if ((p.sous_tour ?? 1) >= MAX_TOURS) {
      return { indices, ...versVote(`${evenement} ${MAX_TOURS} tours d'indices :`), ...annonce(p, { type: "info", titre: "Place au vote !", texte: `${MAX_TOURS} tours d'indices, c'est le maximum.` }) };
    }
    return {
      indices, statut: "choix", choix: {}, fin_phase: dansSecondes(CHOIX_SECONDES),
      dernier_evenement: `${evenement} Fin du tour ${p.sous_tour ?? 1} : on vote ou on refait un tour d'indices ?`,
    };
  }
  return { indices, tour: suivant, fin_phase: dansSecondes(INDICE_SECONDES), dernier_evenement: evenement };
}

// Décompte des choix : un nouveau tour seulement si une majorité stricte le demande, sinon on vote.
function resoudreChoix(p: any, choix: Record<string, string>) {
  const valeurs = Object.values(choix);
  const encore = valeurs.filter((c) => c === "encore").length;
  const voter = valeurs.length - encore;
  if (encore > voter) {
    const sousTour = (p.sous_tour ?? 1) + 1;
    return {
      statut: "indices", sous_tour: sousTour, choix: {}, tour: premierVivantDepuis(p.joueurs, (p.manche - 1) % p.joueurs.length),
      fin_phase: dansSecondes(INDICE_SECONDES), dernier_evenement: `${encore} contre ${voter} : tour d'indices n°${sousTour} !`,
      ...annonce(p, { type: "info", titre: `Encore un tour d'indices !`, texte: `${encore} contre ${voter} · tour ${sousTour}/${MAX_TOURS}` }),
    };
  }
  return {
    ...versVote(valeurs.length ? `${voter} contre ${encore} :` : "Personne n'a choisi :"),
    ...annonce(p, { type: "info", titre: "Place au vote !", texte: valeurs.length ? `${voter} contre ${encore} pour voter maintenant` : "Personne n'a choisi : on vote." }),
  };
}

// ---------------------------------------------------------------- Joueurs inactifs
// Chaque indice, vote ou choix raté d'affilée compte 1. À INACTIF_MAX, les autres votent pour l'exclure (ou non).

// Après une phase résolue par le temps : si quelqu'un est inactif, on met la partie en pause pour le vote d'exclusion.
function avecInactifs(x: any, res: any, inactifs: Record<string, number>) {
  res = { ...res, inactifs };
  if (res.statut === "finie") return res;
  const joueurs: Joueur[] = res.joueurs ?? x.joueurs;
  const cible = joueurs.find((j) => !j.elimine && (inactifs[j.id] ?? 0) >= INACTIF_MAX);
  if (!cible) return res;
  const retour = { statut: res.statut ?? x.statut, tour: res.tour ?? x.tour };
  return {
    ...res, statut: "exclusion", fin_phase: dansSecondes(EXCLUSION_SECONDES),
    exclusion: { cible: cible.id, pseudo: cible.pseudo, oui: [], non: [], retour },
    dernier_evenement: `${cible.pseudo} ne joue plus : on vote pour l'exclure ?`,
    // L'annonce de la décision qui vient d'être prise reste prioritaire ; sinon on annonce le vote d'exclusion.
    ...(res.annonce ? {} : annonce(x, { type: "alerte", titre: `${cible.pseudo} est inactif`, texte: "Vote pour l'exclure de la partie ou le garder." })),
  };
}

// Fin du vote d'exclusion : exclu à la majorité des votes exprimés, sinon la partie reprend où elle en était.
async function resoudreExclusion(x: any, present = false) {
  const ex = x.exclusion;
  const inactifs = { ...(x.inactifs ?? {}), [ex.cible]: 0 };
  if (!present && ex.oui.length > ex.non.length) {
    const s = await secrets(x.id);
    const joueurs: Joueur[] = structuredClone(x.joueurs);
    const c = joueurs.find((j) => j.id === ex.cible)!;
    c.elimine = true; c.role = s.roles[c.id]; (c as any).exclu = true;
    const res: any = suite(x, joueurs, s, `${c.pseudo} est exclu pour inactivité : il était ${NOMS_ROLE[c.role!]}.`);
    return {
      ...res, exclusion: null, inactifs,
      ...annonce(x, { type: "elimine", pseudo: c.pseudo, role: c.role, titre: `${c.pseudo} est exclu`, voix: `${ex.oui.length} contre ${ex.non.length}`,
        texte: `Exclu pour inactivité. ${C_ETAIT[c.role!]}`, fin: res.statut === "finie" ? TEXTE_VAINQUEUR[res.vainqueur] : undefined }),
    };
  }
  const titre = present ? `${ex.pseudo} est de retour !` : `${ex.pseudo} reste dans la partie`;
  return {
    statut: ex.retour.statut, tour: ex.retour.tour, fin_phase: dansSecondes(DUREES[ex.retour.statut] ?? 40), exclusion: null, inactifs,
    dernier_evenement: titre,
    ...annonce(x, { type: "neutre", titre, texte: present ? "La partie reprend." : `${ex.oui.length} pour l'exclure, ${ex.non.length} contre.` }),
  };
}

// ---------------------------------------------------------------- Actions

async function traiter(action: string, corps: any, moi: Joueur) {
  switch (action) {
    case "creer": {
      for (let essai = 0; essai < 5; essai++) {
        const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)]).join("");
        const { data, error } = await admin.from("uc_parties")
          .insert({ code, hote: moi.id, joueurs: [moi], dernier_evenement: `${moi.pseudo} a créé la partie.` }).select().single();
        if (!error) { await admin.from("uc_secrets").insert({ partie_id: data.id }); return { partie: data }; }
      }
      refuser("Impossible de créer la partie.");
    }

    case "rejoindre": {
      const code = String(corps.code ?? "").trim().toUpperCase();
      const { data: p } = await admin.from("uc_parties").select("id").eq("code", code).maybeSingle();
      if (!p) refuser("Aucune partie avec ce code.");
      return {
        partie: await modifier(p.id, async (x) => {
          if (x.joueurs.some((j: Joueur) => j.id === moi.id)) return null;
          if (x.statut !== "salon") refuser("La partie a déjà commencé.");
          if (x.joueurs.length >= MAX_JOUEURS) refuser("La partie est pleine.");
          return { joueurs: [...x.joueurs, moi], dernier_evenement: `${moi.pseudo} a rejoint.` };
        }),
      };
    }

    case "quitter": {
      const p = await charger(corps.id);
      if (p.statut !== "salon") refuser("On ne quitte pas une partie en cours.");
      const reste = p.joueurs.filter((j: Joueur) => j.id !== moi.id);
      if (!reste.length) { await admin.from("uc_parties").delete().eq("id", p.id); return { ok: true }; }
      await modifier(p.id, async (x) => {
        const joueurs = x.joueurs.filter((j: Joueur) => j.id !== moi.id);
        return { joueurs, hote: x.hote === moi.id ? joueurs[0].id : x.hote, dernier_evenement: `${moi.pseudo} est parti.` };
      });
      return { ok: true };
    }

    case "reglages": {
      return {
        partie: await modifier(corps.id, async (x) => {
          if (x.hote !== moi.id) refuser("Seul l'hôte change les réglages.");
          if (x.statut !== "salon") refuser("La partie a déjà commencé.");
          const undercovers = Math.min(3, Math.max(1, Number(corps.undercovers ?? x.reglages.undercovers) || 1));
          const vote = (corps.vote ?? x.reglages.vote) === "public" ? "public" : "anonyme";
          return { reglages: { undercovers, mrWhite: !!(corps.mrWhite ?? x.reglages.mrWhite), vote } };
        }),
      };
    }

    case "lancer": {
      const s = await secrets(corps.id);
      let distribution: any = null;
      const partie = await modifier(corps.id, async (x) => {
        if (x.hote !== moi.id) refuser("Seul l'hôte peut lancer.");
        if (x.statut !== "salon") refuser("La partie est déjà lancée.");
        const n = x.joueurs.length;
        const imposteurs = x.reglages.undercovers + (x.reglages.mrWhite ? 1 : 0);
        if (n < 3) refuser("Il faut au moins 3 joueurs.");
        if (n - imposteurs < 2 || n - imposteurs <= imposteurs) refuser("Trop d'imposteurs pour ce nombre de joueurs : baisse les réglages.");

        const { motA, motB, paires } = tirerPaire(s?.paires_jouees ?? []);

        // Rôles au hasard, ordre de parole au hasard ; Mr White ne parle jamais en premier.
        const melange = melanger<Joueur>(x.joueurs);
        const roles: Record<string, Role> = {};
        melange.forEach((j, i) => {
          roles[j.id] = i < x.reglages.undercovers ? "undercover" : i === x.reglages.undercovers && x.reglages.mrWhite ? "mrwhite" : "civil";
        });
        const ordre = melanger<Joueur>(x.joueurs).map((j) => ({ id: j.id, pseudo: j.pseudo, elimine: false, role: null }));
        if (roles[ordre[0].id] === "mrwhite") ordre.push(ordre.shift()!);

        distribution = { roles, motA, motB, paires, ordre };
        return {
          statut: "indices", joueurs: ordre, manche: 1, tour: 0, sous_tour: 1, choix: {}, indices: [], ont_vote: [], dernier_vote: null,
          inactifs: {}, exclusion: null,
          vainqueur: null, revelation: null, numero: x.numero + 1, fin_phase: dansSecondes(INDICE_SECONDES),
          dernier_evenement: `C'est parti ! ${ordre[0].pseudo} donne le premier indice.`,
        };
      });
      const { roles, motA, motB, paires, ordre } = distribution;
      await admin.from("uc_secrets").update({ mot_civil: motA, mot_undercover: motB, roles, votes: {}, paires_jouees: paires }).eq("partie_id", corps.id);
      await admin.from("uc_mots").delete().eq("partie_id", corps.id);
      await admin.from("uc_mots").insert(ordre.map((j: Joueur) => ({
        partie_id: corps.id, joueur_id: j.id, manche_distrib: partie.numero,
        mot: roles[j.id] === "civil" ? motA : roles[j.id] === "undercover" ? motB : null,
        mr_white: roles[j.id] === "mrwhite",
      })));
      return { partie };
    }

    case "indice": {
      const texte = String(corps.texte ?? "").trim().replace(/\s+/g, " ");
      if (!texte) refuser("Écris un indice.");
      if (texte.length > 40) refuser("40 caractères maximum.");
      const { data: monMot } = await admin.from("uc_mots").select("mot").eq("partie_id", corps.id).eq("joueur_id", moi.id).maybeSingle();
      if (monMot?.mot && normaliser(texte).includes(normaliser(monMot.mot))) refuser("Tu ne peux pas dire ton mot !");
      return {
        partie: await modifier(corps.id, async (x) => {
          if (x.statut !== "indices") refuser("Ce n'est pas le moment des indices.");
          if (x.joueurs[x.tour]?.id !== moi.id) refuser("Ce n'est pas ton tour.");
          if (Date.now() > new Date(x.fin_phase).getTime() + MARGE_MS) refuser("Trop tard !");
          const indices = [...x.indices, { manche: x.manche, tour: x.sous_tour ?? 1, joueur: moi.id, pseudo: moi.pseudo, texte }];
          return { ...apresIndice(x, indices, `${moi.pseudo} : « ${texte} ».`), inactifs: { ...(x.inactifs ?? {}), [moi.id]: 0 } };
        }),
      };
    }

    case "voter": {
      const p = await charger(corps.id);
      if (p.statut !== "vote") refuser("Ce n'est pas le moment de voter.");
      const votant = p.joueurs.find((j: Joueur) => j.id === moi.id);
      if (!votant || votant.elimine) refuser("Seuls les joueurs encore en jeu votent.");
      const cible = p.joueurs.find((j: Joueur) => j.id === corps.cible);
      if (!cible || cible.elimine) refuser("Choisis un joueur encore en jeu.");
      if (cible.id === moi.id) refuser("Tu ne peux pas voter contre toi-même.");
      const { data: votes } = await admin.rpc("uc_voter_manche", { p_partie: p.id, p_cle: `${p.manche}:${moi.id}`, p_cible: cible.id });
      if (!votes) refuser("Tu as déjà voté.");
      return {
        partie: await modifier(p.id, async (x) => {
          if (x.statut !== "vote") return null;
          const ontVote = [...new Set<string>([...x.ont_vote, moi.id])];
          const inactifs = { ...(x.inactifs ?? {}), [moi.id]: 0 };
          if (vivants(x.joueurs).every((j) => ontVote.includes(j.id))) return { ...(await resoudreVote(x)), ont_vote: ontVote, inactifs };
          // Vote public : on montre en direct qui vote contre qui (rangé dans « choix », vide pendant le vote).
          const visibles = x.reglages?.vote === "public" ? { choix: { ...(x.choix ?? {}), [moi.id]: cible.id } } : {};
          return { ont_vote: ontVote, inactifs, ...visibles, dernier_evenement: `${moi.pseudo} a voté.` };
        }),
      };
    }

    case "choisir": {
      const valeur = corps.choix === "encore" ? "encore" : "voter";
      return {
        partie: await modifier(corps.id, async (x) => {
          if (x.statut !== "choix") refuser("Ce n'est pas le moment de choisir.");
          const moiEnJeu = x.joueurs.find((j: Joueur) => j.id === moi.id);
          if (!moiEnJeu || moiEnJeu.elimine) refuser("Seuls les joueurs encore en jeu choisissent.");
          const choix = { ...(x.choix ?? {}), [moi.id]: valeur };
          const inactifs = { ...(x.inactifs ?? {}), [moi.id]: 0 };
          if (vivants(x.joueurs).every((j) => choix[j.id])) return { ...resoudreChoix(x, choix), inactifs };
          return { choix, inactifs, dernier_evenement: `${moi.pseudo} a choisi.` };
        }),
      };
    }

    // Vote d'exclusion d'un joueur inactif (oui / non), ou « Je suis là ! » du joueur visé.
    case "exclure": {
      return {
        partie: await modifier(corps.id, async (x) => {
          if (x.statut !== "exclusion" || !x.exclusion) refuser("Pas de vote d'exclusion en cours.");
          const ex = x.exclusion;
          if (moi.id === ex.cible) return await resoudreExclusion(x, true);
          const moiEnJeu = x.joueurs.find((j: Joueur) => j.id === moi.id);
          if (!moiEnJeu || moiEnJeu.elimine) refuser("Seuls les joueurs encore en jeu votent.");
          if (ex.oui.includes(moi.id) || ex.non.includes(moi.id)) refuser("Tu as déjà voté.");
          const maj = { ...ex, oui: corps.choix === "oui" ? [...ex.oui, moi.id] : ex.oui, non: corps.choix === "oui" ? ex.non : [...ex.non, moi.id] };
          const inactifs = { ...(x.inactifs ?? {}), [moi.id]: 0 };
          const votants = vivants(x.joueurs).filter((j) => j.id !== ex.cible);
          if (votants.every((j) => maj.oui.includes(j.id) || maj.non.includes(j.id))) return await resoudreExclusion({ ...x, exclusion: maj, inactifs });
          return { exclusion: maj, inactifs, dernier_evenement: `${moi.pseudo} a voté.` };
        }),
      };
    }

    case "deviner": {
      const s = await secrets(corps.id);
      return {
        partie: await modifier(corps.id, async (x) => {
          if (x.statut !== "devine") refuser("Pas de devinette en cours.");
          if (x.joueurs[x.tour]?.id !== moi.id) refuser("Ce n'est pas à toi de deviner.");
          const essai = String(corps.mot ?? "").trim();
          if (normaliser(essai) === normaliser(s.mot_civil)) {
            return { ...finir(x.joueurs, s, "mrwhite", `${moi.pseudo} a trouvé le mot « ${s.mot_civil} » : Mr White gagne !`),
              ...annonce(x, { type: "mrwhite", titre: "Mr White a trouvé !", texte: `Le mot des civils était « ${s.mot_civil} ».`, fin: TEXTE_VAINQUEUR.mrwhite }) };
          }
          const res: any = suite(x, x.joueurs, s, `${moi.pseudo} a proposé « ${essai} » : raté !`);
          return { ...res, ...annonce(x, { type: "neutre", titre: "Raté !", texte: `${moi.pseudo} a proposé « ${essai} ».`, fin: res.statut === "finie" ? TEXTE_VAINQUEUR[res.vainqueur] : undefined }) };
        }),
      };
    }

    case "temps": {
      return {
        partie: await modifier(corps.id, async (x) => {
          if (!["indices", "choix", "vote", "devine", "exclusion"].includes(x.statut) || Date.now() < new Date(x.fin_phase).getTime() + GRACE_MS) return null;
          if (x.statut === "exclusion") return await resoudreExclusion(x);
          const inactifs: Record<string, number> = { ...(x.inactifs ?? {}) };
          const rate = (id: string) => { inactifs[id] = (inactifs[id] ?? 0) + 1; };
          if (x.statut === "indices") {
            const j = x.joueurs[x.tour];
            rate(j.id);
            const indices = [...x.indices, { manche: x.manche, tour: x.sous_tour ?? 1, joueur: j.id, pseudo: j.pseudo, texte: "… (pas d'indice)" }];
            return avecInactifs(x, apresIndice(x, indices, `${j.pseudo} n'a rien dit à temps.`), inactifs);
          }
          if (x.statut === "choix") {
            vivants(x.joueurs).filter((j) => !(x.choix ?? {})[j.id]).forEach((j) => rate(j.id));
            return avecInactifs(x, resoudreChoix(x, x.choix ?? {}), inactifs);
          }
          if (x.statut === "vote") {
            vivants(x.joueurs).filter((j) => !x.ont_vote.includes(j.id)).forEach((j) => rate(j.id));
            return avecInactifs(x, await resoudreVote(x), inactifs);
          }
          const s = await secrets(x.id);
          const res: any = suite(x, x.joueurs, s, `${x.joueurs[x.tour].pseudo} n'a pas deviné à temps.`);
          return { ...res, ...annonce(x, { type: "neutre", titre: "Temps écoulé !", texte: "Mr White n'a pas deviné le mot.", fin: res.statut === "finie" ? TEXTE_VAINQUEUR[res.vainqueur] : undefined }) };
        }),
      };
    }

    case "rejouer": {
      const partie = await modifier(corps.id, async (x) => {
        if (x.hote !== moi.id) refuser("Seul l'hôte peut relancer.");
        if (x.statut !== "finie") refuser("La partie n'est pas finie.");
        return {
          statut: "salon", manche: 0, tour: 0, sous_tour: 1, choix: {}, indices: [], inactifs: {}, exclusion: null, ont_vote: [], dernier_vote: null, vainqueur: null,
          revelation: null, fin_phase: null, joueurs: x.joueurs.map((j: Joueur) => ({ id: j.id, pseudo: j.pseudo, elimine: false, role: null })),
          dernier_evenement: "Nouvelle manche : en attente de l'hôte.",
        };
      });
      await admin.from("uc_mots").delete().eq("partie_id", corps.id);
      return { partie };
    }
  }
  refuser("Action inconnue.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: { user } } = await admin.auth.getUser(jeton);
    if (!user) return reponse({ erreur: "Connecte-toi d'abord." });
    const { data: profil } = await admin.from("joueurs").select("id, pseudo").eq("id", user.id).maybeSingle();
    if (!profil) return reponse({ erreur: "Choisis d'abord un pseudo." });
    const corps = await req.json().catch(() => ({}));
    const resultat = await traiter(String(corps.action ?? ""), corps, { id: profil.id, pseudo: profil.pseudo, elimine: false });
    return reponse({ ok: true, ...resultat });
  } catch (e) {
    if (e instanceof ErreurJeu) return reponse({ erreur: e.message });
    console.error(e);
    return reponse({ erreur: "Erreur serveur, réessaie." });
  }
});
