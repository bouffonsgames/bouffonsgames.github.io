// Fonction serveur du jeu Plus ou moins. Elle seule connaît les chiffres, vérifie les réponses et compte les points.
// Une partie = 10 questions, 1 point par bonne réponse, le meilleur score gagne.
// Les chiffres restent dans pm_secrets jusqu'à la révélation de chaque question.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as D from "./donnees.ts";
import type { Element, Famille } from "./donnees.ts";

const DECOMPTE_MS = 1200;        // petit temps pour lire les deux cartes avant que le chrono parte
const QUESTION_SECONDES = 10;
const REVELATION_SECONDES = 4;
const MARGE_MS = 1200;           // tolérance réseau pour une réponse envoyée juste avant la fin
const GRACE_MS = 200;
const MAX_JOUEURS = 12;
const NB_QUESTIONS = 10;
const ECHELLE_REF = Math.log(10); // un thème dont les chiffres vont de 1 à 10 (ou plus) garde les écarts de base
const DEEZER = "https://api.deezer.com";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

type Joueur = { id: string; pseudo: string; score: number; gagne?: boolean };
type Carte = { nom: string; image?: string; forme?: "pochette" | "photo" | "drapeau" | "affiche" | "portrait"; portrait?: boolean; film?: [string, number]; emoji?: string; detail?: string; valeur: number; affichage: string; album?: [string, string]; son?: [string, string]; wiki?: string; drapeau?: string };
type Question = { theme: string; texte: string; unite: Famille["unite"]; source?: string; a: Carte; b: Carte; bonne: "a" | "b" };

class ErreurJeu extends Error {}
const refuser = (message: string): never => { throw new ErreurJeu(message); };
const reponse = (corps: any) => new Response(JSON.stringify({ ...corps, maintenant: Date.now() }), { headers: { ...CORS, "Content-Type": "application/json" } });
const melanger = <T>(t: T[]) => { const c = [...t]; for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } return c; };
const auHasard = <T>(t: T[]) => t[Math.floor(Math.random() * t.length)];
const dans = (ms: number) => new Date(Date.now() + ms).toISOString();

// ---------------------------------------------------------------- Questions

// Rap : les fans Deezer, déjà en base pour les jeux en chaîne (mis à jour quand les artistes sont joués).
function fans(n: number) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(".", ",").replace(",0", "")} M fans`;
  return `${Math.round(n / 1000)} k fans`;
}
async function familleRap(): Promise<Famille> {
  // La base du Roland Gamos contient aussi des chanteurs, DJ et groupes (venus des feats) : on ne garde que les rappeurs.
  const { data } = await admin.from("chaine_elements").select("nom, popularite, image").eq("jeu", "rap")
    .gte("popularite", 300_000).not("image", "is", null).order("popularite", { ascending: false }).limit(800);
  const vus = new Set<string>();
  const elements: Element[] = [];
  for (const e of data ?? []) {
    if (vus.has(e.nom) || !D.RAPPEURS.has(simple(e.nom))) continue;
    vus.add(e.nom);
    elements.push({ nom: e.nom, valeur: Number(e.popularite), affichage: fans(Number(e.popularite)), image: e.image } as any);
  }
  return { theme: "rap", question: "Qui a le plus de fans sur Deezer ?", unite: "nombre", elements };
}

// Étendue d'un thème (en log) : les tailles vont de 1,47 m à 2,24 m, les fortunes de 0,25 à 224 Md$.
// Un écart de 27 % est énorme pour une taille mais minuscule pour une fortune : on resserre les écarts des thèmes peu étendus.
const etendues = new Map<Famille, number>();
function facteurEchelle(f: Famille) {
  if (!etendues.has(f)) {
    const v = f.elements.map((e) => e.valeur).filter((x) => x > 0);
    etendues.set(f, v.length > 1 ? Math.log(Math.max(...v) / Math.min(...v)) : ECHELLE_REF);
  }
  return Math.min(1, etendues.get(f)! / ECHELLE_REF);
}

// Les deux chiffres doivent être assez proches pour qu'il y ait du doute, mais assez éloignés pour que la réponse soit sûre.
// Plus on avance dans les 10 questions, plus c'est serré. « relache » sert de secours quand un thème n'a plus de paire.
function fourchette(f: Famille, x: Element, y: Element, rang: number, relache: boolean): [number, number] {
  const etape = relache ? 3 : rang < 3 ? 0 : rang < 6 ? 1 : 2;
  if (f.unite === "date") return ([[365, 1825], [120, 900], [20, 365], [20, 2555]] as [number, number][])[etape];   // en jours
  if (f.unite === "annee") return ([[2, 6], [1, 4], [1, 2], [1, 8]] as [number, number][])[etape];
  if (f.bandes) {
    let [min, max] = f.bandes[etape];
    if (x.approx || y.approx) { min = Math.max(min, 1.5); max = Math.max(max, 2.4); }
    return [min, max];
  }
  let [min, max] = ([[1.15, 1.6], [1.08, 1.35], [1.02, 1.2], [1.02, 2]] as [number, number][])[etape];
  const k = facteurEchelle(f);
  min = Math.exp(Math.log(min) * k); max = Math.exp(Math.log(max) * k);
  if (f.rapportMin) {
    min = Math.max(min, f.rapportMin);
    const marge = k < 1 ? 1.05 : 1.4;   // thème resserré : on garde une fourchette étroite au-dessus du minimum
    if (max < min * marge) max = min * marge;
  }
  if (x.approx || y.approx) { min = Math.max(min, 1.5); max = Math.max(max, 2.4); }   // chiffres estimés : il faut un écart net
  return [min, max];
}
function ecartSuffisant(f: Famille, x: Element, y: Element, rang: number, relache = false) {
  if (x.valeur === y.valeur) return false;
  const [min, max] = fourchette(f, x, y, rang, relache);
  if (f.unite === "date") { const jours = Math.abs(x.valeur - y.valeur) / 86_400_000; return jours >= min && jours <= max; }
  if (f.unite === "annee") { const ans = Math.abs(x.valeur - y.valeur); return ans >= min && ans <= max; }
  const grand = Math.max(x.valeur, y.valeur), petit = Math.min(x.valeur, y.valeur);
  if (petit <= 0) return f.piegeZero !== undefined && grand <= f.piegeZero;   // « aucun » contre un petit chiffre : question piège
  const rapport = grand / petit;
  return rapport >= min && rapport <= max;
}

// Les familles de questions, rangées par thème (13 thèmes avec le rap).
function familles(rap: Famille | null): Record<string, Famille[]> {
  const toutes = Object.values(D).filter((v): v is Famille => typeof v === "object" && v !== null && Array.isArray((v as any).elements));
  const parTheme: Record<string, Famille[]> = {};
  for (const f of toutes) (parTheme[f.theme] ??= []).push(f);
  if (rap && rap.elements.length >= 4) parTheme.rap = [rap];
  return parTheme;
}

const carte = (e: Element): Carte => ({ nom: e.nom, image: e.image, emoji: e.emoji, detail: e.detail, valeur: e.valeur, affichage: e.affichage, album: e.album, son: e.son,
  wiki: e.image ? undefined : D.IMAGES_WIKI[e.nom] ?? D.PERSONNES[e.nom], portrait: !e.image && !!D.PERSONNES[e.nom], drapeau: e.image ? undefined : D.DRAPEAUX[e.nom], film: e.image ? undefined : D.FILMS_TMDB[e.nom] });

// Questions posées dans la dernière partie de chaque joueur du salon : elles ne ressortent pas dans la suivante.
// Une « question » = une famille + un élément (ex. « Qui est le plus grand ? » + Omar Sy).
const cleQuestion = (texte: string, nom: string) => texte + "|" + nom;
async function questionsRecentes(joueurs: Joueur[]): Promise<Set<string>> {
  const ids = new Set<string>();
  await Promise.all(joueurs.map(async (j) => {
    const { data } = await admin.from("pm_parties").select("id").contains("joueurs", [{ id: j.id }]).gt("numero", 0)
      .order("maj_le", { ascending: false }).limit(1);
    for (const p of data ?? []) ids.add(p.id);
  }));
  if (!ids.size) return new Set();
  const { data } = await admin.from("pm_secrets").select("questions").in("partie_id", [...ids]);
  const cles = new Set<string>();
  for (const s of data ?? []) for (const q of (s.questions ?? []) as Question[]) { cles.add(cleQuestion(q.texte, q.a.nom)); cles.add(cleQuestion(q.texte, q.b.nom)); }
  return cles;
}

function genererQuestions(rap: Famille | null, recentes: Set<string> = new Set()): Question[] {
  const parTheme = familles(rap);
  // 10 thèmes différents par partie (on en a 13), dans un ordre au hasard.
  const ordre = melanger(Object.keys(parTheme));
  const questions: Question[] = [];
  const vus = new Set<string>();       // un même nom ne revient pas dans la partie
  for (let rang = 0; rang < NB_QUESTIONS && ordre.length; rang++) {
    let trouvee: Question | null = null;
    for (let i = 0; i < ordre.length && !trouvee; i++) {
      const t = ordre[i];
      for (let essai = 0; essai < 300 && !trouvee; essai++) {
        const f = auHasard(parTheme[t]);
        const [x, y] = melanger(f.elements).slice(0, 2);
        if (!x || !y) continue;
        const relache = essai > 200;   // plus rien de neuf : on accepte un écart plus petit
        if (!relache && (vus.has(x.nom) || vus.has(y.nom))) continue;
        if (!relache && (recentes.has(cleQuestion(f.question, x.nom)) || recentes.has(cleQuestion(f.question, y.nom)))) continue;
        if (!ecartSuffisant(f, x, y, rang, relache)) continue;
        const aGagne = f.unite === "nombre" ? x.valeur > y.valeur : x.valeur < y.valeur;   // date / année : le plus ancien gagne
        trouvee = { theme: t, texte: f.question, unite: f.unite, source: f.source, a: carte(x), b: carte(y), bonne: aGagne ? "a" : "b" };
      }
      if (trouvee) ordre.splice(i, 1);
    }
    if (!trouvee) break;
    questions.push(trouvee);
    vus.add(trouvee.a.nom); vus.add(trouvee.b.nom);
  }
  return questions;
}

// Pochettes Deezer pour les albums et les sons (cherchées au lancement, gardées en mémoire tant que la fonction tourne).
const pochettesVues = new Map<string, string | null>();
async function deezer(chemin: string) {
  const r = await fetch(DEEZER + chemin, { signal: AbortSignal.timeout(3000) });
  return r.ok ? await r.json() : null;
}
const simple = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
async function pochette(c: Carte): Promise<string | null> {
  const cible = c.album ?? c.son;
  if (!cible) return null;
  const cle = (c.album ? "album:" : "son:") + cible.join("|");
  if (pochettesVues.has(cle)) return pochettesVues.get(cle)!;
  const [artiste, titre] = cible;
  let image: string | null = null;
  try {
    const q = encodeURIComponent(`artist:"${artiste}" ${c.album ? "album" : "track"}:"${titre}"`);
    const chemin = c.album ? "/search/album" : "/search";
    let res = await deezer(`${chemin}?q=${q}`);
    if (!res?.data?.length) res = await deezer(`${chemin}?q=${encodeURIComponent(artiste + " " + titre)}`);
    const bonArtiste = (d: any) => simple(d.artist?.name ?? "").includes(simple(artiste).slice(0, 6)) || simple(artiste).includes(simple(d.artist?.name ?? "-"));
    const trouve = (res?.data ?? []).find(bonArtiste) ?? null;
    image = trouve ? (c.album ? trouve.cover_xl ?? trouve.cover_big : trouve.album?.cover_xl ?? trouve.album?.cover_big) ?? null : null;
  } catch { image = null; }
  pochettesVues.set(cle, image);
  return image;
}
// Photos d'objets, de lieux et de personnalités : photo principale de la page Wikipédia (fichiers libres de Wikimedia Commons), gardée en cache dans pm_images.
const WIKI = "https://fr.wikipedia.org/w/api.php";
const ENTETES_WIKI = { "User-Agent": "BouffonsGames/1.0 (https://bouffonsgames.github.io/)", "Api-User-Agent": "BouffonsGames/1.0" };
const RECHERCHER_DE_NOUVEAU_MS = 3 * 86_400_000;   // une page sans photo est retentée après 3 jours

async function wikiPhotos(titres: string[]): Promise<Record<string, string | null>> {
  const resultat: Record<string, string | null> = {};
  for (let i = 0; i < titres.length; i += 40) {
    const lot = titres.slice(i, i + 40);
    const url = `${WIKI}?action=query&format=json&formatversion=2&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=800&titles=${encodeURIComponent(lot.join("|"))}`;
    const r = await fetch(url, { headers: ENTETES_WIKI, signal: AbortSignal.timeout(5000) }).then((x) => x.ok ? x.json() : null).catch(() => null);
    const vers = new Map<string, string>();
    for (const n of r?.query?.normalized ?? []) vers.set(n.from, n.to);
    for (const n of r?.query?.redirects ?? []) vers.set(n.from, n.to);
    const photos = new Map<string, string>();
    for (const page of r?.query?.pages ?? []) if (page.thumbnail?.source) photos.set(page.title, page.thumbnail.source);
    for (const t of lot) {
      let final = t;
      for (let k = 0; k < 3 && vers.has(final); k++) final = vers.get(final)!;
      resultat[t] = photos.get(final) ?? null;
    }
  }
  // Pas trouvé avec le titre exact : on tente la recherche Wikipédia.
  await Promise.all(Object.keys(resultat).filter((t) => !resultat[t]).map(async (t) => {
    const url = `${WIKI}?action=query&format=json&formatversion=2&generator=search&gsrlimit=1&gsrsearch=${encodeURIComponent(t)}&prop=pageimages&piprop=thumbnail&pithumbsize=800`;
    const r = await fetch(url, { headers: ENTETES_WIKI, signal: AbortSignal.timeout(5000) }).then((x) => x.ok ? x.json() : null).catch(() => null);
    resultat[t] = r?.query?.pages?.[0]?.thumbnail?.source ?? null;
  }));
  return resultat;
}

// Donne la photo de chaque titre : d'abord le cache, puis Wikipédia pour ce qui manque.
async function photosWiki(titres: string[]): Promise<Record<string, string | null>> {
  const uniques = [...new Set(titres)];
  const photos: Record<string, string | null> = {};
  if (!uniques.length) return photos;
  const { data } = await admin.from("pm_images").select("cle, url, maj_le").in("cle", uniques.map((t) => "wiki:" + t));
  const aChercher: string[] = [];
  for (const t of uniques) {
    const ligne = data?.find((d) => d.cle === "wiki:" + t);
    if (ligne && (ligne.url || Date.now() - new Date(ligne.maj_le).getTime() < RECHERCHER_DE_NOUVEAU_MS)) photos[t] = ligne.url;
    else aChercher.push(t);
  }
  if (aChercher.length) {
    const trouves = await wikiPhotos(aChercher);
    Object.assign(photos, trouves);
    await admin.from("pm_images").upsert(aChercher.map((t) => ({ cle: "wiki:" + t, url: trouves[t] ?? null, maj_le: new Date().toISOString() })));
  }
  return photos;
}

// Remplit petit à petit le cache avec les photos jamais cherchées, sans ralentir la partie.
async function prechaufferPhotos() {
  const tous = [...new Set([...Object.values(D.IMAGES_WIKI), ...Object.values(D.PERSONNES)])];
  const { data } = await admin.from("pm_images").select("cle").like("cle", "wiki:%");
  const connus = new Set((data ?? []).map((d) => d.cle.slice(5)));
  const manquants = tous.filter((t) => !connus.has(t)).slice(0, 40);
  if (manquants.length) await photosWiki(manquants);
  // Affiches de films : on remplit le cache d'avance, pour que les questions de films s'affichent tout de suite.
  if (TMDB_CLE) {
    const { data: films } = await admin.from("pm_images").select("cle").like("cle", "tmdb:%");
    const dejaFaits = new Set((films ?? []).map((d) => d.cle));
    const aFaire = Object.values(D.FILMS_TMDB).filter((f) => !dejaFaits.has(`tmdb:${f[0]}|${f[1]}`)).slice(0, 20);
    await Promise.all(aFaire.map((f) => affiche(f).catch(() => null)));
  }
}

// Affiches de films : TMDB (clé dans le secret TMDB_CLE), gardées en cache dans pm_images. Sans clé, les films gardent leur emoji.
const TMDB_CLE = Deno.env.get("TMDB_CLE") ?? "";
async function affiche(film: [string, number]): Promise<string | null> {
  if (!TMDB_CLE) return null;
  const cle = `tmdb:${film[0]}|${film[1]}`;
  const { data } = await admin.from("pm_images").select("url, maj_le").eq("cle", cle).maybeSingle();
  if (data && (data.url || Date.now() - new Date(data.maj_le).getTime() < RECHERCHER_DE_NOUVEAU_MS)) return data.url;
  let url: string | null = null;
  try {
    const q = `query=${encodeURIComponent(film[0])}&primary_release_year=${film[1]}&language=fr-FR`;
    const auth = TMDB_CLE.startsWith("eyJ") ? { headers: { Authorization: `Bearer ${TMDB_CLE}` } } : {};
    const cleUrl = TMDB_CLE.startsWith("eyJ") ? "" : `&api_key=${TMDB_CLE}`;
    const r = await fetch(`https://api.themoviedb.org/3/search/movie?${q}${cleUrl}`, { ...auth, signal: AbortSignal.timeout(4000) });
    const res = r.ok ? await r.json() : null;
    const chemin = res?.results?.find((m: any) => m.poster_path)?.poster_path;
    url = chemin ? `https://image.tmdb.org/t/p/w500${chemin}` : null;
    if (!r.ok) return null;   // clé refusée ou TMDB en panne : on ne garde rien en cache
  } catch { return null; }
  await admin.from("pm_images").upsert({ cle, url, maj_le: new Date().toISOString() });
  return url;
}

async function ajouterImages(questions: Question[]) {
  const cartes = questions.flatMap((q) => [q.a, q.b]);
  const [photos] = await Promise.all([
    photosWiki(cartes.filter((c) => c.wiki).map((c) => c.wiki!)).catch(() => ({} as Record<string, string | null>)),
    Promise.all(cartes.map(async (c) => {
      if (c.film) { const image = await affiche(c.film).catch(() => null); if (image) { c.image = image; c.forme = "affiche"; } return; }
      if (!c.album && !c.son) return;
      const image = await pochette(c);
      if (image) { c.image = image; c.forme = "pochette"; }
    })),
  ]);
  for (const c of cartes) {
    if (c.drapeau) { c.image = `https://flagcdn.com/w320/${c.drapeau}.png`; c.forme = "drapeau"; }
    else if (c.wiki && photos[c.wiki]) { c.image = photos[c.wiki]!; c.forme = c.portrait ? "portrait" : "photo"; }
    delete c.portrait;
    delete c.album; delete c.son; delete c.wiki; delete c.drapeau; delete c.film;
  }
}

// Ce que tout le monde voit pendant la question : sans les chiffres.
const sansChiffres = (q: Question) => ({
  theme: q.theme, texte: q.texte, source: q.source,
  a: { nom: q.a.nom, image: q.a.image, forme: q.a.forme, emoji: q.a.emoji, detail: q.a.detail },
  b: { nom: q.b.nom, image: q.b.image, forme: q.b.forme, emoji: q.b.emoji, detail: q.b.detail },
});

// ---------------------------------------------------------------- Lecture / écriture

async function charger(id: string) {
  const { data } = await admin.from("pm_parties").select("*").eq("id", id).maybeSingle();
  if (!data) refuser("Partie introuvable.");
  return data;
}
async function secrets(id: string) {
  const { data } = await admin.from("pm_secrets").select("*").eq("partie_id", id).maybeSingle();
  return data ?? { questions: [], choix: {} };
}

async function modifier(id: string, calcul: (p: any) => Promise<Record<string, unknown> | null>) {
  for (let essai = 0; essai < 6; essai++) {
    const p = await charger(id);
    const changements = await calcul(p);
    if (!changements) return p;
    const { data } = await admin.from("pm_parties")
      .update({ ...changements, version: p.version + 1, maj_le: new Date().toISOString() })
      .eq("id", id).eq("version", p.version).select().maybeSingle();
    if (data) return data;
  }
  refuser("La partie vient de bouger, réessaie.");
}

// ---------------------------------------------------------------- Déroulé

function question(questions: Question[], numero: number) {
  const debut = Date.now() + DECOMPTE_MS;
  return {
    statut: "question", numero_q: numero, question: sansChiffres(questions[numero - 1]), ont_repondu: [], revelation: null,
    debut: new Date(debut).toISOString(), fin_phase: new Date(debut + QUESTION_SECONDES * 1000).toISOString(),
    dernier_evenement: `Question ${numero}`,
  };
}

// Fin de la question : 1 point par bonne réponse, puis révélation.
function reveler(x: any, s: any) {
  const q: Question = s.questions[x.numero_q - 1];
  // Réponses rangées par « numéro de question:joueur » : une réponse tardive ne peut pas compter pour la suivante.
  const choix: Record<string, string> = {};
  for (const j of x.joueurs) { const c = s.choix?.[`${x.numero_q}:${j.id}`]; if (c) choix[j.id] = c; }
  const bons: string[] = [];
  const joueurs: Joueur[] = x.joueurs.map((j: Joueur) => {
    if (choix[j.id] !== q.bonne) return j;
    bons.push(j.id);
    return { ...j, score: j.score + 1 };
  });
  const gagnant = q.bonne === "a" ? q.a : q.b;
  const historique = [...x.historique, {
    numero: x.numero_q, texte: q.texte, bonne: q.bonne, bons,
    a: { nom: q.a.nom, affichage: q.a.affichage, emoji: q.a.emoji, image: q.a.image },
    b: { nom: q.b.nom, affichage: q.b.affichage, emoji: q.b.emoji, image: q.b.image },
  }].slice(-40);
  const nb = x.joueurs.length;
  return {
    statut: "revelation", joueurs, historique, fin_phase: dans(REVELATION_SECONDES * 1000),
    revelation: { a: q.a.affichage, b: q.b.affichage, valeur_a: q.a.valeur, valeur_b: q.b.valeur, unite: q.unite, bonne: q.bonne, choix },
    dernier_evenement: nb === 1 ? (bons.length ? "Bien vu ! +1" : "Raté…") :
      bons.length === 0 ? `Personne n'a trouvé : c'était ${gagnant.nom}.` : `${bons.length} sur ${nb} ont trouvé : ${gagnant.nom}.`,
  };
}

// Après la révélation : question suivante, ou fin après la 10e. Le meilleur score gagne (égalité possible).
function suite(x: any, s: any) {
  const joueurs: Joueur[] = x.joueurs;
  if (x.numero_q < s.questions.length) return question(s.questions, x.numero_q + 1);
  const multi = joueurs.length > 1;
  const meilleur = Math.max(...joueurs.map((j) => j.score));
  const gagnants = joueurs.filter((j) => j.score === meilleur);
  const final = joueurs.map((j) => ({ ...j, gagne: multi && j.score === meilleur }));
  const sur = `${meilleur}/${s.questions.length}`;
  const evenement = !multi ? `Partie terminée : ${joueurs[0].score}/${s.questions.length}.`
    : gagnants.length === 1 ? `${gagnants[0].pseudo} gagne avec ${sur} !` : `Égalité entre ${gagnants.map((j) => j.pseudo).join(" et ")} (${sur}) !`;
  return { statut: "finie", joueurs: final, fin_phase: null, debut: null, question: null, dernier_evenement: evenement };
}

// ---------------------------------------------------------------- Actions

async function traiter(action: string, corps: any, moi: Joueur) {
  switch (action) {
    case "creer": {
      for (let essai = 0; essai < 5; essai++) {
        const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)]).join("");
        const { data, error } = await admin.from("pm_parties")
          .insert({ code, hote: moi.id, joueurs: [moi], dernier_evenement: `${moi.pseudo} a créé la partie.` }).select().single();
        if (!error) { await admin.from("pm_secrets").insert({ partie_id: data.id }); return { partie: data }; }
      }
      refuser("Impossible de créer la partie.");
    }

    case "rejoindre": {
      const code = String(corps.code ?? "").trim().toUpperCase();
      const { data: p } = await admin.from("pm_parties").select("id").eq("code", code).maybeSingle();
      if (!p) refuser("Aucune partie avec ce code.");
      return {
        partie: await modifier(p!.id, async (x) => {
          if (x.joueurs.some((j: Joueur) => j.id === moi.id)) return null;
          if (x.statut !== "salon") refuser("La partie a déjà commencé.");
          if (x.joueurs.length >= MAX_JOUEURS) refuser("La partie est pleine.");
          return { joueurs: [...x.joueurs, moi], dernier_evenement: `${moi.pseudo} a rejoint.` };
        }),
      };
    }

    case "quitter": {
      const p = await charger(corps.id);
      if (p.statut !== "salon" && p.statut !== "finie") refuser("On ne quitte pas une partie en cours.");
      const reste = p.joueurs.filter((j: Joueur) => j.id !== moi.id);
      if (!reste.length) { await admin.from("pm_parties").delete().eq("id", p.id); return { ok: true }; }
      await modifier(p.id, async (x) => {
        const joueurs = x.joueurs.filter((j: Joueur) => j.id !== moi.id);
        return { joueurs, hote: x.hote === moi.id ? joueurs[0].id : x.hote, dernier_evenement: `${moi.pseudo} est parti.` };
      });
      return { ok: true };
    }

    case "lancer": {
      const avant = await charger(corps.id);
      if (avant.hote !== moi.id) refuser("Seul l'hôte peut lancer.");
      if (avant.statut !== "salon") refuser("La partie est déjà lancée.");
      const [rap, recentes] = await Promise.all([familleRap().catch(() => null), questionsRecentes(avant.joueurs).catch(() => new Set<string>())]);
      const questions = genererQuestions(rap, recentes);
      if (questions.length < NB_QUESTIONS) refuser("Impossible de préparer les questions. Réessaie.");
      await ajouterImages(questions);
      // @ts-ignore EdgeRuntime existe dans les fonctions Supabase
      try { EdgeRuntime.waitUntil(prechaufferPhotos().catch(() => {})); } catch { /* hors Supabase */ }
      await admin.from("pm_secrets").update({ questions, choix: {} }).eq("partie_id", avant.id);
      return {
        partie: await modifier(avant.id, async (x) => {
          if (x.statut !== "salon") refuser("La partie est déjà lancée.");
          return {
            ...question(questions, 1), historique: [], numero: x.numero + 1,
            joueurs: x.joueurs.map((j: Joueur) => ({ id: j.id, pseudo: j.pseudo, score: 0, gagne: false })),
          };
        }),
      };
    }

    case "repondre": {
      const choix = corps.choix === "a" || corps.choix === "b" ? corps.choix : refuser("Choisis une des deux cartes.");
      const avant = await charger(corps.id);
      if (avant.statut !== "question") refuser("Pas de question en cours.");
      const mien = avant.joueurs.find((j: Joueur) => j.id === moi.id);
      if (!mien) refuser("Tu ne joues pas dans cette partie.");
      if (Date.now() < new Date(avant.debut).getTime() - 300) refuser("Attends le top départ !");
      if (Date.now() > new Date(avant.fin_phase).getTime() + MARGE_MS) refuser("Trop tard !");
      // Une seule réponse par question, enregistrée à part pour que personne ne la voie avant la fin.
      const { data: ok } = await admin.rpc("pm_enregistrer_choix", { p_partie: avant.id, p_cle: `${avant.numero_q}:${moi.id}`, p_choix: choix });
      if (!ok) refuser("Tu as déjà répondu.");
      const partie = await modifier(avant.id, async (x) => {
        if (x.statut !== "question" || x.numero_q !== avant.numero_q) return null;
        const ontRepondu = [...new Set<string>([...x.ont_repondu, moi.id])];
        if (x.joueurs.every((j: Joueur) => ontRepondu.includes(j.id))) return { ont_repondu: ontRepondu, ...reveler(x, await secrets(x.id)) };
        return { ont_repondu: ontRepondu };
      });
      return { partie, choix };
    }

    case "temps": {
      const avant = await charger(corps.id);
      if (!["question", "revelation"].includes(avant.statut) || Date.now() < new Date(avant.fin_phase).getTime() + GRACE_MS) return { partie: avant };
      const s = await secrets(avant.id);
      const partie = await modifier(avant.id, async (x) => {
        if (x.statut !== avant.statut || x.numero_q !== avant.numero_q || Date.now() < new Date(x.fin_phase).getTime() + GRACE_MS) return null;
        if (x.statut === "question") return reveler(x, await secrets(x.id));
        return suite(x, s);
      });
      return { partie };
    }

    case "rejouer": {
      return {
        partie: await modifier(corps.id, async (x) => {
          if (x.hote !== moi.id) refuser("Seul l'hôte peut relancer.");
          if (x.statut !== "finie") refuser("La partie n'est pas finie.");
          return {
            statut: "salon", numero_q: 0, question: null, ont_repondu: [], revelation: null, historique: [], debut: null, fin_phase: null,
            joueurs: x.joueurs.map((j: Joueur) => ({ id: j.id, pseudo: j.pseudo, score: 0 })),
            dernier_evenement: "Nouvelle partie : en attente de l'hôte.",
          };
        }),
      };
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
    const resultat = await traiter(String(corps.action ?? ""), corps, { id: profil.id, pseudo: profil.pseudo, score: 0 });
    return reponse({ ok: true, ...resultat });
  } catch (e) {
    if (e instanceof ErreurJeu) return reponse({ erreur: e.message });
    console.error(e);
    return reponse({ erreur: "Erreur serveur, réessaie." });
  }
});

export { genererQuestions, reveler, suite };
