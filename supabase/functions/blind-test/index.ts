// Fonction serveur du Blind Test. Elle seule choisit les morceaux, vérifie les réponses et compte les points.
// Les réponses ne sont jamais dans la table publique : elles restent dans bt_secrets jusqu'à la révélation.
import { createClient } from "npm:@supabase/supabase-js@2";

const DECOMPTE_MS = 3000;       // « 3, 2, 1 » avant l'extrait : le temps que l'audio charge chez tout le monde
const ECOUTE_SECONDES = 20;     // temps pour trouver (l'extrait Deezer dure 30 s : il continue pendant la révélation)
const REVELATION_SECONDES = 5;
const MARGE_MS = 1500;          // tolérance réseau pour une réponse envoyée juste avant la fin
const GRACE_MS = 200;           // petite marge après la fin affichée avant de passer à la suite
const MAX_JOUEURS = 12;
const MANCHES_POSSIBLES = [5, 10, 15];
const THEMES = ["rap-fr", "rap-us", "hits", "melange", "rap-fr-plus", "culture-tubes"];

// Rap FR : surtout des rappeurs actuels, avec leurs morceaux sortis depuis 2010 ;
// de temps en temps un classique d'avant (seulement ses 3 titres les plus écoutés).
const RAP_FR_ACTUEL = [
  "Ninho", "Jul", "SCH", "Niska", "Damso", "Gazo", "Booba", "Kaaris", "Nekfeu", "Orelsan", "Lacrim", "Hamza",
  "Tiakola", "Werenoi", "Leto", "Koba LaD", "Naps", "Alonzo", "Kalash Criminel", "Dinos", "GIMS", "PNL", "Lomepal",
  "Vald", "PLK", "Maes", "Heuss L'enfoiré", "Laylow", "Zola", "Josman", "Soolking", "Freeze Corleone", "Djadja & Dinaz",
  "MHD", "Bigflo & Oli", "Gradur", "Jok'air", "Guy2Bezbar", "Ziak", "Rsko", "SDM", "Timal", "Alpha Wann",
  "Hornet La Frappe", "L2B", "Bosh", "Soprano", "Sexion d'Assaut",
];
const RAP_FR_CLASSIQUES = [
  "IAM", "MC Solaar", "Diam's", "Suprême NTM", "113", "Rohff", "Oxmo Puccino", "Psy 4 de la Rime", "Sinik", "La Fouine",
];
const RAP_FR = [...RAP_FR_ACTUEL, ...RAP_FR_CLASSIQUES];
// Rap FR+ (catégorie en plus) : environ 200 rappeurs, des plus gros aux moins connus, toutes époques.
// On pioche dans leurs 5 titres les plus écoutés sur Deezer. Un nom introuvable sur Deezer est simplement ignoré.
const RAP_FR_PLUS = [...new Set([...RAP_FR, ...[
  "Rim'K", "Sofiane", "Mister You", "Médine", "Youssoupha", "Kery James", "Lino", "Sniper", "Fonky Family", "Akhenaton",
  "Disiz", "Nessbeal", "Seth Gueko", "Alkpote", "Kekra", "Kalash", "Dosseh", "Lefa", "Black M", "Abou Debeing",
  "Moha La Squale", "Larry", "Hatik", "Kofs", "Mister V", "Remy", "4Keus", "Sadek", "Lartiste", "Mac Tyer",
  "Sneazzy", "S.Pri Noir", "Nemir", "Georgio", "Lord Esperanza", "Columbine", "Caballero & JeanJass", "Roméo Elvis", "Krisy", "Shay",
  "Doria", "Le Juiice", "Chilla", "Jazzy Bazz", "Népal", "Ken Samaras", "Deen Burbigo", "Ateyaba", "Sopico", "Tif",
  "Isha", "Zamdane", "Gambi", "RnBoi", "Mauvais djo", "Nono La Grinta", "Theodora", "La Rvfleuze", "Favé", "Elams",
  "La Fève", "Khali", "Luv Resval", "Kerchak", "Zikxo", "Jolagreen23", "Merveille", "Yamê", "Bushi", "Niro",
  "Ixzo", "Landy", "Da Uzi", "Soso Maness", "Naza", "KeBlack", "Dinor rdt", "Rk", "Graya", "Bouss",
  "13 Block", "Ashe 22", "Osirus Jack", "Captaine Roshi", "Kodes", "1PLIKÉ140", "Zkr", "Fababy", "Tunisiano", "Keny Arkana",
  "Casey", "Saïan Supa Crew", "Lunatic", "Arsenik", "Passi", "Stomy Bugsy", "Doc Gynéco", "Tandem", "Alibi Montana", "Gringe",
  "Casseurs Flowters", "Suikon Blaz AD", "Lorenzo", "AM La Scampia", "Hooss", "YL", "Cinco", "Le Motif", "Bramsito", "Chily",
  "Franglish", "Infinit'", "Hayce Lemsi", "Furax Barbarossa", "Vegedream", "Zuukou mayzie", "Nahir", "Leck", "L'Algérino", "Le Rat Luciano",
  "Kamelancien", "Dry", "Barack Adama", "La Mano 1.9", "H JeuneCrack", "Hugo TSR", "Benjamin Epps", "Prince Waly", "Luidji",
  "Kaza", "Tuerie", "Kpoint", "Djazi",
  "Yanns", "Bekar", "Lyna Mahyem", "Leto", "Vacra",
  "Kanoé", "Zinée", "Jäde", "Lazer Dim 700", "Ninho", "Rowjay", "Rémy", "Chanceko",
  "Josué", "Soolking", "Damso", "Freeze Corleone", "Ziak", "Gazo", "Tiakola", "Werenoi", "Lacrim",
]])];
const ANNEE_MIN = 2010;            // morceaux des rappeurs actuels : sortis depuis 2010
const PART_CLASSIQUES = 0.08;      // environ 1 classique toutes les 12 manches
// Rap US : on le connaît moins, donc seulement les artistes les plus connus / cultes / du moment,
// et seulement leurs 3 plus gros tubes (le n°1 le plus souvent).
const RAP_US = [
  "Drake", "Eminem", "Kendrick Lamar", "Travis Scott", "Kanye West", "50 Cent", "Snoop Dogg", "Dr. Dre", "Post Malone",
  "Future", "21 Savage", "Nicki Minaj", "Cardi B", "Lil Wayne", "JAY Z", "Wiz Khalifa", "Migos", "A$AP Rocky",
  "Pop Smoke", "Juice WRLD", "XXXTENTACION", "Lil Nas X", "Coolio", "2Pac", "The Notorious B.I.G.", "J. Cole",
  "Metro Boomin", "DMX", "Lil Uzi Vert", "Playboi Carti", "Childish Gambino", "Jack Harlow", "Central Cee",
];
const RANG_MAX_US = 3;
// Hits : les sons les plus écoutés de tous les temps, en France (100) et aux USA (50), peu importe la nationalité.
// Liste fixe : chaque morceau est retrouvé sur Deezer au moment de la partie.
const HITS_FR: [string, string][] = [
  ["13 Organisé", "Bande organisée"], ["Naps", "La kiffance"], ["Damso", "Macarena"], ["Vegedream", "Ramenez la coupe à la maison"],
  ["Aya Nakamura", "Djadja"], ["Aya Nakamura", "Pookie"], ["Aya Nakamura", "Copines"], ["Aya Nakamura", "Comment ça"],
  ["Indila", "Dernière danse"], ["Indila", "Tourner dans le vide"], ["Stromae", "Alors on danse"], ["Stromae", "Papaoutai"],
  ["Stromae", "Formidable"], ["Stromae", "Tous les mêmes"], ["Stromae", "Santé"], ["Stromae", "L'enfer"],
  ["Maître Gims", "Bella"], ["Maître Gims", "Sapés comme jamais"], ["Maître Gims", "J'me tire"], ["GIMS", "Est-ce que tu m'aimes ?"],
  ["Naestro", "Bella ciao"], ["Dadju", "Reine"], ["Dadju", "Jaloux"], ["Tayc", "N'y pense plus"], ["Tayc", "Le temps"],
  ["Angèle", "Balance ton quoi"], ["Angèle", "Tout oublier"], ["Angèle", "Bruxelles je t'aime"], ["Soprano", "Cosmo"],
  ["Soprano", "En feu"], ["Kendji Girac", "Andalouse"], ["Kendji Girac", "Color Gitano"], ["Vianney", "Je m'en vais"],
  ["Louane", "Jour 1"], ["Louane", "Avenir"], ["Christophe Maé", "Il est où le bonheur"], ["Zaz", "Je veux"],
  ["Black M", "Sur ma route"], ["Sexion d'Assaut", "Avant qu'elle parte"], ["Sexion d'Assaut", "Désolé"], ["PNL", "Au DD"],
  ["PNL", "Deux frères"], ["Ninho", "Lettre à une femme"], ["Ninho", "Jefe"], ["Niska", "Réseaux"], ["Niska", "Méchant"],
  ["Booba", "DKR"], ["SCH", "Mannschaft"], ["Nekfeu", "On verra"], ["Orelsan", "La terre est ronde"], ["Orelsan", "Basique"],
  ["Bigflo & Oli", "Dommage"], ["Lomepal", "Trop beau"], ["Heuss L'enfoiré", "Moulaga"], ["Jul", "Tchikita"],
  ["Jul", "On m'appelle l'ovni"], ["Gazo", "Die"], ["Tiakola", "Meuda"], ["Gazo", "Notre Dame"], ["SDM", "Bolide allemand"],
  ["Werenoi", "Solitaire"], ["Werenoi", "Chelsea"], ["Naps", "Best life"], ["Amir", "J'ai cherché"], ["Slimane", "Viens on s'aime"],
  ["Vitaa", "Ça va ça vient"], ["Clara Luciani", "La grenade"], ["Juliette Armanet", "Le dernier jour du disco"],
  ["Pierre Garnier", "Ceux qu'on était"], ["Santa", "Popcorn salé"], ["Zaho de Sagazan", "La symphonie des éclairs"],
  ["Patrick Watson", "Je te laisserai des mots"], ["Daft Punk", "Get Lucky"], ["David Guetta", "Titanium"], ["DJ Snake", "Taki Taki"],
  ["Ofenbach", "Be Mine"], ["Marwa Loud", "Bad boy"], ["Lartiste", "Chocolat"], ["KeBlack", "Bazardée"], ["Naza", "Joli bébé"],
  ["MHD", "Afro Trap Part. 3"], ["Damso", "Feu de bois"], ["Hatik", "Angela"], ["Kaaris", "Zoo"], ["Soolking", "Dalida"],
  ["Soolking", "Liberté"], ["L'Algérino", "Les menottes"], ["Céline Dion", "Pour que tu m'aimes encore"],
  ["Johnny Hallyday", "Allumer le feu"], ["Joe Dassin", "Les Champs-Élysées"], ["Michel Sardou", "Les lacs du Connemara"],
  ["Indochine", "J'ai demandé à la lune"], ["Mylène Farmer", "Désenchantée"], ["Téléphone", "Un autre monde"], ["Jain", "Makeba"],
  ["Claudio Capéo", "Un homme debout"], ["M. Pokora", "Si on disait"], ["Magic System", "Magic in the Air"], ["Yamê", "Bécane"],
  ["Theodora", "Kongolese sous BBL"],
];
const HITS_US: [string, string][] = [
  ["The Weeknd", "Blinding Lights"], ["Ed Sheeran", "Shape of You"], ["Post Malone", "Sunflower"], ["Drake", "One Dance"],
  ["Lewis Capaldi", "Someone You Loved"], ["Tones and I", "Dance Monkey"], ["The Neighbourhood", "Sweater Weather"],
  ["The Weeknd", "Starboy"], ["Harry Styles", "As It Was"], ["Glass Animals", "Heat Waves"], ["Billie Eilish", "bad guy"],
  ["Lady Gaga", "Die With A Smile"], ["Post Malone", "rockstar"], ["Post Malone", "Circles"], ["Imagine Dragons", "Believer"],
  ["Coldplay", "Yellow"], ["Eminem", "Without Me"], ["Eminem", "Lose Yourself"], ["Eminem", "Mockingbird"], ["Travis Scott", "SICKO MODE"],
  ["Bruno Mars", "Locked Out of Heaven"], ["Bruno Mars", "Just the Way You Are"], ["Mark Ronson", "Uptown Funk"],
  ["Dua Lipa", "Levitating"], ["Dua Lipa", "Don't Start Now"], ["Olivia Rodrigo", "drivers license"], ["Miley Cyrus", "Flowers"],
  ["Taylor Swift", "Shake It Off"], ["Taylor Swift", "Anti-Hero"], ["Taylor Swift", "Cruel Summer"], ["Justin Bieber", "Love Yourself"],
  ["The Kid LAROI", "STAY"], ["Juice WRLD", "Lucid Dreams"], ["XXXTENTACION", "SAD!"], ["Lil Nas X", "Old Town Road"],
  ["Kendrick Lamar", "HUMBLE."], ["Kendrick Lamar", "Not Like Us"], ["SZA", "Kill Bill"], ["Sabrina Carpenter", "Espresso"],
  ["Benson Boone", "Beautiful Things"], ["Hozier", "Take Me To Church"], ["Arctic Monkeys", "Do I Wanna Know?"],
  ["Doja Cat", "Say So"], ["Rihanna", "Diamonds"], ["Ariana Grande", "7 rings"], ["Shawn Mendes", "Señorita"],
  ["The Chainsmokers", "Closer"], ["Billie Eilish", "BIRDS OF A FEATHER"], ["Queen", "Bohemian Rhapsody"], ["Michael Jackson", "Billie Jean"],
];
// Culture Tubes : les grands tubes de la variété française, d'hier et d'aujourd'hui (dans l'esprit de la playlist Spotify).
const CULTURE_TUBES: [string, string][] = [
  ["Jean-Jacques Goldman", "Je te donne"], ["Jean-Jacques Goldman", "Envole-moi"], ["Jean-Jacques Goldman", "Quand la musique est bonne"],
  ["Jean-Jacques Goldman", "Encore un matin"], ["Jean-Jacques Goldman", "Puisque tu pars"], ["Jean-Jacques Goldman", "Là-bas"],
  ["Jean-Jacques Goldman", "Né en 17 à Leidenstadt"], ["Johnny Hallyday", "L'envie"], ["Johnny Hallyday", "Que je t'aime"],
  ["Johnny Hallyday", "Allumer le feu"], ["Johnny Hallyday", "Quelque chose de Tennessee"], ["Johnny Hallyday", "Requiem pour un fou"],
  ["Mylène Farmer", "Désenchantée"], ["Mylène Farmer", "Libertine"], ["Mylène Farmer", "Sans contrefaçon"],
  ["Mylène Farmer", "Pourvu qu'elles soient douces"], ["Francis Cabrel", "Je l'aime à mourir"], ["Francis Cabrel", "Petite Marie"],
  ["Francis Cabrel", "Je t'aimais, je t'aime, je t'aimerai"], ["Francis Cabrel", "La corrida"], ["Céline Dion", "Pour que tu m'aimes encore"],
  ["Céline Dion", "J'irai où tu iras"], ["Céline Dion", "S'il suffisait d'aimer"], ["Céline Dion", "On ne change pas"],
  ["Julien Doré", "Paris-Seychelles"], ["Julien Doré", "Coco Câline"], ["Julien Doré", "Le lac"], ["Michel Sardou", "Les lacs du Connemara"],
  ["Michel Sardou", "Je vais t'aimer"], ["Michel Sardou", "En chantant"], ["Michel Sardou", "La maladie d'amour"],
  ["France Gall", "Ella, elle l'a"], ["France Gall", "Résiste"], ["France Gall", "Il jouait du piano debout"], ["Michel Berger", "La groupie du pianiste"],
  ["Daniel Balavoine", "L'Aziza"], ["Daniel Balavoine", "Le chanteur"], ["Daniel Balavoine", "SOS d'un terrien en détresse"],
  ["Daniel Balavoine", "Tous les cris les S.O.S."], ["Renaud", "Mistral gagnant"], ["Renaud", "Laisse béton"], ["Renaud", "Morgane de toi"],
  ["Indochine", "L'aventurier"], ["Indochine", "J'ai demandé à la lune"], ["Indochine", "3e sexe"], ["Téléphone", "Un autre monde"],
  ["Téléphone", "Cendrillon"], ["Calogero", "En apesanteur"], ["Calogero", "Si seulement je pouvais lui manquer"],
  ["Christophe Maé", "Il est où le bonheur"], ["Christophe Maé", "On s'attache"], ["Louane", "Avenir"], ["Louane", "Jour 1"],
  ["Kendji Girac", "Andalouse"], ["Kendji Girac", "Color Gitano"], ["Vianney", "Je m'en vais"], ["Vianney", "Pas là"], ["Zaz", "Je veux"],
  ["Stromae", "Alors on danse"], ["Stromae", "Papaoutai"], ["Stromae", "Formidable"], ["Angèle", "Balance ton quoi"],
  ["Claude François", "Alexandrie Alexandra"], ["Claude François", "Comme d'habitude"], ["Claude François", "Cette année-là"],
  ["Joe Dassin", "Les Champs-Élysées"], ["Joe Dassin", "L'été indien"], ["Joe Dassin", "Et si tu n'existais pas"], ["Joe Dassin", "Salut les amoureux"],
  ["Patrick Bruel", "Casser la voix"], ["Patrick Bruel", "Place des grands hommes"], ["Pascal Obispo", "Lucie"], ["Pascal Obispo", "Fan"],
  ["Florent Pagny", "Savoir aimer"], ["Florent Pagny", "Ma liberté de penser"], ["Garou", "Seul"], ["Lara Fabian", "Je t'aime"],
  ["Alain Souchon", "Foule sentimentale"], ["Alain Souchon", "J'ai dix ans"], ["Laurent Voulzy", "Rockollection"],
  ["Les Rita Mitsouko", "Marcia Baila"], ["Les Rita Mitsouko", "Andy"], ["Niagara", "L'amour à la plage"], ["Desireless", "Voyage, voyage"],
  ["Patricia Kaas", "Mademoiselle chante le blues"], ["Zazie", "Zen"], ["Zazie", "Je suis un homme"], ["Hélène Ségara", "Il y a trop de gens qui t'aiment"],
  ["Christophe", "Aline"], ["Gérard Lenorman", "La ballade des gens heureux"], ["Nino Ferrer", "Le Sud"], ["Michel Delpech", "Pour un flirt"],
  ["Dalida", "Gigi l'amoroso"], ["Charles Aznavour", "La bohème"], ["Charles Aznavour", "Emmenez-moi"], ["Édith Piaf", "La vie en rose"],
  ["Édith Piaf", "Non, je ne regrette rien"], ["Jacques Brel", "Ne me quitte pas"], ["Louise Attaque", "J't'emmène au vent"],
  ["Noir Désir", "Le vent nous portera"], ["Manau", "La tribu de Dana"], ["Tryo", "L'hymne de nos campagnes"], ["Mickey 3D", "Respire"],
  ["Raphaël", "Caravane"], ["Amel Bent", "Ma philosophie"], ["Jenifer", "Au soleil"], ["Claudio Capéo", "Un homme debout"], ["Amir", "J'ai cherché"],
  ["Grégoire", "Toi + Moi"], ["Cœur de pirate", "Comme des enfants"], ["Juliette Armanet", "Le dernier jour du disco"], ["Clara Luciani", "La grenade"],
  ["Indila", "Dernière danse"], ["Slimane", "Viens on s'aime"], ["Pierre Bachelet", "Elle est d'ailleurs"], ["Jean Ferrat", "La montagne"],
  ["Henri Salvador", "Jardin d'hiver"], ["Gilbert Montagné", "On va s'aimer"], ["Images", "Les démons de minuit"], ["Gold", "Capitaine abandonné"],
  ["Jeanne Mas", "En rouge et noir"], ["Étienne Daho", "Week-end à Rome"], ["Alain Bashung", "Osez Joséphine"],
  ["Jacques Dutronc", "Il est cinq heures, Paris s'éveille"], ["Michel Polnareff", "On ira tous au paradis"], ["Michel Polnareff", "Lettre à France"],
  ["Véronique Sanson", "Amoureuse"], ["Patrick Hernandez", "Born to Be Alive"],
];
const VERSIONS_EXCLUES = /\b(live|remix|karaok|acoustic|acoustique|instrumental|cover|sped up|slowed|version)\b/i;
// Titres impossibles à deviner, jamais proposés.
const TITRES_EXCLUS = /^\s*(intro|outro|interlude|skit|prelude|prélude|prologue|epilogue|épilogue|bonus|instrumental)\b/i;
// Morceaux retirés à la demande des joueurs : [artiste, titre]. Ils ne sortent plus jamais.
const MORCEAUX_BANNIS: [string, string][] = [
  ["Ziak", "Monsieur Loyal"],
];
const estBanni = (t: any) => MORCEAUX_BANNIS.some(([artiste, titre]) =>
  normaliser(String(t?.title_short || t?.title || "")).includes(normaliser(titre))
  && [t?.artist?.name, ...(t?.contributors ?? []).map((c: any) => c.name)].some((n) => n && normaliser(String(n)) === normaliser(artiste)));
const PARTIES_SANS_REPETITION = 3;   // un morceau sorti ne peut pas ressortir dans les 3 parties suivantes

// Morceaux sortis dans les 3 dernières parties de Blind Test du site, quels que soient les joueurs, le salon et la date.
// Chaque lancement est noté dans bt_lancements (un salon qui fait « Rejouer » compte une partie de plus).
let dejaJoues = new Set<string>();
async function chargerDejaJoues(_hote: string) {
  const { data } = await admin.from("bt_lancements").select("pistes").order("id", { ascending: false }).limit(PARTIES_SANS_REPETITION);
  return new Set<string>((data ?? []).flatMap((l: any) => (l.pistes ?? []).map(String)));
}
async function noterLancement(partieId: string, pistes: Piste[]) {
  await admin.from("bt_lancements").insert({ partie_id: partieId, pistes: pistes.map((p) => p.id) });
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

type Joueur = { id: string; pseudo: string; score: number };
type Piste = { id: string; titre: string; artiste: string; artistes: string[]; pochette: string; lien: string; extrait: string };

class ErreurJeu extends Error {}
const refuser = (message: string): never => { throw new ErreurJeu(message); };
// Chaque réponse donne l'heure du serveur : les pages s'en servent pour caler leur minuteur.
const reponse = (corps: any) => new Response(JSON.stringify({ ...corps, maintenant: Date.now() }), { headers: { ...CORS, "Content-Type": "application/json" } });
const melanger = <T>(t: T[]) => { const c = [...t]; for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } return c; };
const dans = (ms: number) => new Date(Date.now() + ms).toISOString();

// ---------------------------------------------------------------- Deezer

async function deezer(chemin: string, delai = 6000) {
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), delai);
  try {
    const r = await fetch("https://api.deezer.com" + chemin, { signal: controle.signal });
    const json = await r.json();
    if (json?.error) throw new Error(json.error.message || "erreur Deezer");
    return json;
  } finally { clearTimeout(minuteur); }
}

function versPiste(t: any): Piste | null {
  if (!t?.preview || !t?.title || !t?.artist?.name) return null;
  const principal = String(t.artist.name);
  const invites = (t.contributors ?? []).map((c: any) => String(c.name)).filter((n: string) => n && n !== principal);
  return {
    id: String(t.id),
    titre: String(t.title_short || t.title),
    artiste: invites.length ? `${principal} feat. ${invites.join(", ")}` : principal,
    artistes: [principal, ...invites],
    pochette: t.album?.cover_big || t.album?.cover_medium || "",
    lien: t.link || "",
    extrait: t.preview,
  };
}

// Les adresses d'extrait Deezer expirent : on en redemande une fraîche si elle va bientôt expirer.
function expireBientot(url: string) {
  const m = /exp=(\d+)/.exec(url);
  return !!m && Number(m[1]) * 1000 < Date.now() + 120_000;
}
async function extraitFrais(p: Piste) {
  if (!expireBientot(p.extrait)) return p.extrait;
  // Normalement déjà rafraîchi en avance (voir rafraichirSuivants) ; sinon on ne bloque pas la partie plus de 2,5 s.
  try { return (await deezer(`/track/${p.id}`, 2500)).preview || p.extrait; } catch { return p.extrait; }
}

// Pendant la révélation (5 s), on renouvelle en arrière-plan les adresses d'extrait des prochains morceaux
// qui vont expirer : le passage au morceau suivant n'attend plus Deezer.
const DIX_MINUTES = 10 * 60_000;
const expireAvant = (url: string, ms: number) => { const m = /exp=(\d+)/.exec(url); return !!m && Number(m[1]) * 1000 < Date.now() + ms; };
async function rafraichirSuivants(partieId: string, mancheActuelle: number) {
  try {
    const pistes = await pistesDe(partieId);
    const a_faire = pistes.map((p, i) => ({ p, i })).filter(({ p, i }) => i >= mancheActuelle && i <= mancheActuelle + 1 && expireAvant(p.extrait, DIX_MINUTES));
    if (!a_faire.length) return;
    const frais = await Promise.allSettled(a_faire.map(({ p }) => deezer(`/track/${p.id}`, 5000)));
    let change = false;
    frais.forEach((r, k) => {
      const url = r.status === "fulfilled" ? r.value?.preview : null;
      if (url) { pistes[a_faire[k].i] = { ...pistes[a_faire[k].i], extrait: url }; change = true; }
    });
    if (change) await admin.from("bt_secrets").update({ pistes }).eq("partie_id", partieId);
  } catch { /* au pire, extraitFrais s'en chargera au moment voulu */ }
}
function enArrierePlan(promesse: Promise<unknown>) {
  // @ts-ignore EdgeRuntime existe dans les fonctions Supabase
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(promesse); else promesse.catch(() => {});
}

// Tire `combien` artistes au hasard dans la liste ; ceux qui ne sont pas encore dans la base sont cherchés sur Deezer.
async function idsTires(noms: string[], combien: number) {
  const tires = melanger(noms).slice(0, combien);
  const connus = new Map<string, string>();
  const { data } = await admin.from("chaine_elements").select("id, nom, popularite").eq("jeu", "rap").in("nom", tires)
    .order("popularite", { ascending: true });
  for (const e of data ?? []) if (/^\d+$/.test(String(e.id))) connus.set(e.nom, String(e.id));
  const manquants = tires.filter((n) => !connus.has(n));
  const trouves = await Promise.allSettled(manquants.map((n) => deezer(`/search/artist?q=${encodeURIComponent(n)}&limit=1`)));
  trouves.forEach((r, i) => {
    const a = r.status === "fulfilled" ? r.value.data?.[0] : null;
    if (a && normaliser(String(a.name)) === normaliser(manquants[i])) connus.set(manquants[i], String(a.id));
  });
  return tires.map((n) => connus.get(n)).filter(Boolean) as string[];
}

async function idsArtistes(noms: string[]) {
  const { data } = await admin.from("chaine_elements").select("id, nom, popularite").eq("jeu", "rap").in("nom", noms);
  const parNom = new Map<string, any>();
  for (const e of data ?? []) if (!parNom.has(e.nom) || (e.popularite ?? 0) > (parNom.get(e.nom).popularite ?? 0)) parNom.set(e.nom, e);
  return [...parNom.values()].map((e) => String(e.id)).filter((id) => /^\d+$/.test(id));
}

// Un morceau connu de chaque artiste : on pioche parmi ses `rangMax` titres les plus écoutés (le n°1 plus souvent).
async function morceauxDesArtistes(ids: string[], combien: number, rangMax = 8) {
  const choisis = melanger(ids).slice(0, combien);
  const listes = await Promise.allSettled(choisis.map((id) => deezer(`/artist/${id}/top?limit=12`)));
  const pistes: any[] = [];
  listes.forEach((l, i) => {
    if (l.status !== "fulfilled") return;
    const jouables = (l.value.data ?? []).filter((t: any) => t.preview && String(t.artist?.id) === choisis[i]
      && !TITRES_EXCLUS.test(String(t.title_short || t.title || "")) && !estBanni(t));
    // On évite les morceaux sortis récemment ; si l'artiste n'a plus rien de neuf, on les reprend quand même.
    const neufs = jouables.filter((t: any) => !dejaJoues.has(String(t.id)));
    const candidats = neufs.length ? neufs : jouables;
    if (!candidats.length) return;
    const biais = rangMax <= 3 ? 2.2 : 1.6;   // top 3 : le n°1 sort environ une fois sur deux
    const rang = Math.min(candidats.length - 1, Math.floor(Math.pow(Math.random(), biais) * Math.min(rangMax, candidats.length)));
    pistes.push(candidats[rang]);
  });
  return pistes;
}

// Détail complet des morceaux (artistes invités, date de sortie, pochette en grand, extrait tout neuf).
async function detailler(bruts: any[]) {
  const details = await Promise.allSettled(bruts.map((t) => deezer(`/track/${t.id}`)));
  return details.map((d, i) => (d.status === "fulfilled" ? d.value : bruts[i]));
}
const anneeDe = (t: any) => Number(String(t?.release_date || t?.album?.release_date || "").slice(0, 4)) || 0;

// Rap FR : morceaux récents des rappeurs actuels + parfois un grand classique.
async function morceauxRapFr(combien: number) {
  let classiques = 0;
  for (let i = 0; i < combien; i++) if (Math.random() < PART_CLASSIQUES) classiques++;
  const [actuels, anciens] = await Promise.all([
    idsArtistes(RAP_FR_ACTUEL).then((ids) => morceauxDesArtistes(ids, combien - classiques + 3)),
    classiques ? idsArtistes(RAP_FR_CLASSIQUES).then((ids) => morceauxDesArtistes(ids, classiques + 1, 3)) : Promise.resolve([]),
  ]);
  const [actuelsDetail, anciensDetail] = await Promise.all([detailler(actuels), detailler(anciens)]);
  // Une date inconnue (0) est gardée : mieux vaut un morceau de trop qu'une manche vide.
  const recents = actuelsDetail.filter((t) => anneeDe(t) === 0 || anneeDe(t) >= ANNEE_MIN);
  return melanger([...anciensDetail.slice(0, classiques), ...recents]).slice(0, combien);
}

// Rap FR+ : un des 5 titres les plus écoutés de rappeurs tirés dans la grande liste (introuvables ignorés).
async function morceauxRapFrPlus(combien: number) {
  const ids = await idsTires(RAP_FR_PLUS, Math.ceil(combien * 1.6));
  return detailler(await morceauxDesArtistes(ids, combien, 5));
}

// Rap US : un des 3 plus gros tubes d'artistes très connus.
async function morceauxRapUs(combien: number) {
  return detailler(await morceauxDesArtistes(await idsTires(RAP_US, combien), combien, RANG_MAX_US));
}

// Retrouve un morceau de la liste sur Deezer : la version originale, avec un extrait, du bon artiste.
async function chercherHit([artiste, titre]: [string, string]) {
  const a = normaliser(artiste), ti = normaliser(titre);
  const bon = (t: any) => t?.preview && !VERSIONS_EXCLUES.test(String(t.title || "")) && !estBanni(t)
    && normaliser(String(t.title_short || t.title || "")).includes(ti)
    && [t.artist?.name, ...(t.contributors ?? []).map((c: any) => c.name)].some((n) => n && (normaliser(String(n)).includes(a) || a.includes(normaliser(String(n)))));
  const precise = await deezer(`/search?q=${encodeURIComponent(`artist:"${artiste}" track:"${titre}"`)}&limit=10`).catch(() => null);
  let t = (precise?.data ?? []).find(bon);
  if (!t) t = ((await deezer(`/search?q=${encodeURIComponent(`${artiste} ${titre}`)}&limit=10`).catch(() => null))?.data ?? []).find(bon);
  return t ?? null;
}

// Hits : on pioche dans les 150 sons (100 France, 50 USA), sans reprendre ceux des 2 dernières parties.
async function morceauxHits(combien: number) {
  const ordre = melanger([...HITS_FR, ...HITS_US]);
  const pistes: any[] = [];
  const vus = new Set<string>();
  for (let i = 0; i < ordre.length && pistes.length < combien; i += 8) {
    const trouves = await Promise.all(ordre.slice(i, i + 8).map((h) => chercherHit(h).catch(() => null)));
    for (const t of trouves) {
      if (!t || vus.has(String(t.id)) || dejaJoues.has(String(t.id))) continue;
      vus.add(String(t.id)); pistes.push(t);
      if (pistes.length >= combien) break;
    }
  }
  return pistes;
}

// Culture Tubes : on pioche dans la liste de variété française, sans reprendre les morceaux des dernières parties.
async function morceauxDeListe(liste: [string, string][], combien: number) {
  const ordre = melanger(liste);
  const pistes: any[] = [];
  const vus = new Set<string>();
  for (let i = 0; i < ordre.length && pistes.length < combien; i += 8) {
    const trouves = await Promise.all(ordre.slice(i, i + 8).map((h) => chercherHit(h).catch(() => null)));
    for (const t of trouves) {
      if (!t || vus.has(String(t.id)) || dejaJoues.has(String(t.id))) continue;
      vus.add(String(t.id)); pistes.push(t);
      if (pistes.length >= combien) break;
    }
  }
  return pistes;
}

async function choisirPistes(theme: string, manches: number, hote: string): Promise<Piste[]> {
  const voulu = manches + 3;   // quelques morceaux en réserve si l'un d'eux n'a pas d'extrait
  dejaJoues = await chargerDejaJoues(hote).catch(() => new Set<string>());
  let complets: any[] = [];
  if (theme === "rap-fr") complets = await morceauxRapFr(voulu);
  else if (theme === "rap-us") complets = await morceauxRapUs(voulu);
  else if (theme === "hits") complets = await detailler(await morceauxHits(voulu));
  else if (theme === "rap-fr-plus") complets = await morceauxRapFrPlus(voulu);
  else if (theme === "culture-tubes") complets = await detailler(await morceauxDeListe(CULTURE_TUBES, voulu));
  else {
    const tiers = Math.ceil(voulu / 3);
    const [fr, us, hits] = await Promise.all([
      morceauxRapFr(tiers + 1),
      morceauxRapUs(tiers),
      morceauxHits(tiers).then(detailler).catch(() => []),
    ]);
    complets = melanger([...fr, ...us, ...hits]);
  }
  const vus = new Set<string>();
  const pistes: Piste[] = [];
  for (const t of complets) {
    if (estBanni(t)) continue;
    const p = versPiste(t);
    const cle = p && normaliser(nettoyerTitre(p.titre));
    if (!p || vus.has(cle!)) continue;
    vus.add(cle!); pistes.push(p);
  }
  return pistes.slice(0, manches);
}

// ---------------------------------------------------------------- Vérification des réponses

const normaliser = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/\$/g, "s").replace(/&/g, " et ").replace(/[^a-z0-9]+/g, " ").trim();

// « DKR (Remix) - Edit » → « DKR » ; « Tchiki Tchiki (feat. X) » → « Tchiki Tchiki »
function nettoyerTitre(t: string) {
  const propre = t.replace(/\s*[([][^)\]]*[)\]]/g, "").replace(/\s+-\s+.*$/, "").replace(/\s+(feat|ft)\.?\s.*$/i, "").trim();
  return propre || t;
}

function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  let prec = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cour = [i];
    for (let j = 1; j <= b.length; j++) cour[j] = Math.min(prec[j] + 1, cour[j - 1] + 1, prec[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prec = cour;
  }
  return prec[b.length];
}

// L'essai vaut-il la réponse ? Fautes de frappe tolérées selon la longueur ; « dkr booba » trouve les deux.
function correspond(essai: string, cible: string) {
  const e = normaliser(essai), c = normaliser(cible);
  if (!e || !c) return false;
  const es = e.replace(/ /g, ""), cs = c.replace(/ /g, "");
  if (es === cs) return true;
  const tolerance = cs.length <= 4 ? 0 : cs.length <= 6 ? 1 : cs.length <= 12 ? 2 : 3;
  if (distance(es, cs) <= tolerance) return true;
  // Réponse cachée dans un essai plus long (« ninho lettre a un femme ») : on compare chaque groupe de mots
  // de la taille de la réponse, fautes comprises. Pas au milieu d'une liste de noms tapée au hasard.
  const mots = e.split(" "), n = c.split(" ").length;
  if (mots.length > n + 8) return false;
  for (let taille = Math.max(1, n - 1); taille <= n + 1; taille++) {
    for (let i = 0; i + taille <= mots.length; i++) {
      const groupe = mots.slice(i, i + taille).join("");
      if (groupe === cs || distance(groupe, cs) <= tolerance) return true;
    }
  }
  const sansArticle = (s: string) => s.replace(/^(the|le|la|les|l) /, "");
  return sansArticle(e) === sansArticle(c) && sansArticle(c).length >= 3;
}

// Mots trop courants pour valoir le nom d'un artiste à eux seuls.
const MOTS_COURANTS = new Set(["young", "black", "green", "little", "mister", "metro", "king", "lord", "gang", "crew",
  "boys", "girl", "baby", "the", "dogg", "cent", "james", "kid", "chief", "lil", "block", "mafia", "rime", "dans", "avec"]);

// Noms d'artistes connus (base des jeux + listes des thèmes), pour repérer un artiste en trop dans une réponse.
let artistesConnus: Promise<Set<string>> | null = null;
function chargerArtistesConnus() {
  artistesConnus ??= (async () => {
    const { data } = await admin.from("chaine_elements").select("nom").eq("jeu", "rap").limit(5000);
    const noms = new Set<string>();
    for (const n of [...(data ?? []).map((e: any) => e.nom), ...RAP_FR, ...RAP_US]) {
      const c = normaliser(String(n)).replace(/ /g, "");
      if (c.length >= 3) noms.add(c);
    }
    return noms;
  })().catch(() => { artistesConnus = null; return new Set<string>(); });
  return artistesConnus;
}

// Petits mots autorisés autour de la réponse (« damso de macarena », « jul feat sch »).
const MOTS_LIENS = new Set(["feat", "ft", "featuring", "x", "et", "and", "de", "du", "des", "par", "by", "avec", "le", "la", "les", "l", "the", "a"]);

// Anti-triche : une réponse qui cite un artiste absent du morceau (« damso plk », « plk damso jul pnl ») ne vaut rien.
// Les fautes de frappe restent permises (« dams », « damsoo ») : on ne regarde que les mots en trop.
function artisteEnTrop(essai: string, piste: Piste, connus: Set<string>) {
  let reste = normaliser(essai);
  const duMorceau = new Set<string>();
  for (const n of piste.artistes) for (const morceau of [n, ...n.split(/\s*(?:&|,|\bx\b|\bet\b|\band\b)\s*/i)]) {
    const c = normaliser(morceau); if (c) duMorceau.add(c.replace(/ /g, ""));
  }
  // On retire le titre puis chaque artiste du morceau trouvés dans l'essai.
  for (const cible of [nettoyerTitre(piste.titre), ...piste.artistes.flatMap((n) => [n, ...n.split(/\s*(?:&|,|\bx\b|\bet\b|\band\b)\s*/i)])]) {
    for (let k = 0; k < 2; k++) { const avant = reste; reste = sansGroupe(reste, cible, true); if (reste === avant) break; }
  }
  const mots = reste.split(" ").filter((m) => m && !MOTS_LIENS.has(m));
  for (let taille = 1; taille <= 3; taille++) {
    for (let i = 0; i + taille <= mots.length; i++) {
      const groupe = mots.slice(i, i + taille).join("");
      if (groupe.length >= 3 && connus.has(groupe) && !duMorceau.has(groupe)) return true;
    }
  }
  return false;
}

function verifier(essai: string, piste: Piste) {
  // Pour l'artiste : n'importe quel artiste du morceau (sur un feat, un seul suffit), en entier.
  // Un duo compte comme un seul artiste : « Djadja & Dinaz » demande les deux noms (« djadja dinaz »), pas un seul.
  // Le mot distinctif d'un nom de personne suffit (« Oxmo Puccino » → « Oxmo », « Kendrick Lamar » → « Kendrick »).
  const noms = new Set<string>();
  for (const n of piste.artistes) {
    noms.add(n);
    const duo = /&|,|\bx\b|\bet\b|\band\b/i.test(n);
    const mots = normaliser(n).split(" ");
    if (!duo && mots.length > 1) for (const m of mots) if (m.length >= 4 && !MOTS_COURANTS.has(m)) noms.add(m);
  }
  const titre = nettoyerTitre(piste.titre);
  const titreOk = correspond(essai, titre) || correspond(essai, piste.titre);
  // « oxmo le jour ou tu partira » : une fois le titre reconnu, on cherche l'artiste dans les mots restants.
  const reste = titreOk ? sansGroupe(essai, titre) : essai;
  return {
    artiste: [...noms].some((n) => correspond(essai, n) || (reste !== essai && correspond(reste, n))),
    titre: titreOk,
  };
}

// Retire de l'essai le groupe de mots qui ressemble le plus à la cible.
function sansGroupe(essai: string, cible: string, strict = false) {
  const mots = normaliser(essai).split(" "), c = normaliser(cible), cs = c.replace(/ /g, ""), n = c.split(" ").length;
  if (!cs) return essai;
  const limite = strict ? (cs.length <= 4 ? 0 : cs.length <= 6 ? 1 : cs.length <= 12 ? 2 : 3) : 3;
  let meilleur: [number, number, number] | null = null;
  for (let taille = Math.max(1, n - 1); taille <= n + 1; taille++) {
    for (let i = 0; i + taille <= mots.length; i++) {
      const d = distance(mots.slice(i, i + taille).join(""), cs);
      if (!meilleur || d < meilleur[0]) meilleur = [d, i, taille];
    }
  }
  if (!meilleur || meilleur[0] > limite) return essai;
  return [...mots.slice(0, meilleur[1]), ...mots.slice(meilleur[1] + meilleur[2])].join(" ");
}

// ---------------------------------------------------------------- Lecture / écriture

async function charger(id: string) {
  const { data } = await admin.from("bt_parties").select("*").eq("id", id).maybeSingle();
  if (!data) refuser("Partie introuvable.");
  return data;
}
async function pistesDe(id: string): Promise<Piste[]> {
  const { data } = await admin.from("bt_secrets").select("pistes").eq("partie_id", id).maybeSingle();
  return data?.pistes ?? [];
}

// Applique un changement en relisant la partie si quelqu'un a joué en même temps.
async function modifier(id: string, calcul: (p: any) => Promise<Record<string, unknown> | null>) {
  for (let essai = 0; essai < 6; essai++) {
    const p = await charger(id);
    const changements = await calcul(p);
    if (!changements) return p;
    const { data } = await admin.from("bt_parties")
      .update({ ...changements, version: p.version + 1, maj_le: new Date().toISOString() })
      .eq("id", id).eq("version", p.version).select().maybeSingle();
    if (data) return data;
  }
  refuser("La partie vient de bouger, réessaie.");
}

// ---------------------------------------------------------------- Déroulé

async function manche(x: any, pistes: Piste[], numero: number) {
  const p = pistes[numero - 1];
  const debut = Date.now() + DECOMPTE_MS;
  return {
    statut: "manche", manche: numero, trouve: {}, extrait: await extraitFrais(p),
    debut: new Date(debut).toISOString(), fin_phase: new Date(debut + ECOUTE_SECONDES * 1000).toISOString(),
    dernier_evenement: `Manche ${numero} sur ${x.nb_manches}`,
  };
}

function revelation(x: any, pistes: Piste[]) {
  const p = pistes[x.manche - 1];
  const historique = [...x.historique, {
    manche: x.manche, titre: p.titre, artiste: p.artiste, pochette: p.pochette, lien: p.lien, trouve: x.trouve,
  }];
  const personne = !Object.values(x.trouve).some((t: any) => t.a != null || t.t != null);
  return {
    statut: "revelation", historique, fin_phase: dans(REVELATION_SECONDES * 1000),
    dernier_evenement: personne ? `Personne n'a trouvé « ${p.titre} » de ${p.artiste}.` : `C'était « ${p.titre} » de ${p.artiste}.`,
  };
}

function classementFinal(joueurs: Joueur[]) {
  const tries = [...joueurs].sort((a, b) => b.score - a.score);
  if (joueurs.length === 1) return `Partie terminée : ${tries[0].score} points.`;
  const meilleurs = tries.filter((j) => j.score === tries[0].score);
  return meilleurs.length > 1 ? `Égalité entre ${meilleurs.map((j) => j.pseudo).join(" et ")} !` : `${tries[0].pseudo} gagne avec ${tries[0].score} points !`;
}

// Manche finie avant l'heure quand chacun a tout trouvé ou a passé son tour.
const toutTrouve = (x: any) => x.joueurs.every((j: Joueur) => {
  const t = x.trouve[j.id];
  return t?.passe || (t?.a != null && t?.t != null);
});

// ---------------------------------------------------------------- Actions

async function traiter(action: string, corps: any, moi: Joueur) {
  switch (action) {
    case "creer": {
      for (let essai = 0; essai < 5; essai++) {
        const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)]).join("");
        const { data, error } = await admin.from("bt_parties")
          .insert({ code, hote: moi.id, joueurs: [moi], dernier_evenement: `${moi.pseudo} a créé la partie.` }).select().single();
        if (!error) { await admin.from("bt_secrets").insert({ partie_id: data.id }); return { partie: data }; }
      }
      refuser("Impossible de créer la partie.");
    }

    case "rejoindre": {
      const code = String(corps.code ?? "").trim().toUpperCase();
      const { data: p } = await admin.from("bt_parties").select("id").eq("code", code).maybeSingle();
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
      if (!reste.length) { await admin.from("bt_parties").delete().eq("id", p.id); return { ok: true }; }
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
          const theme = THEMES.includes(corps.theme) ? corps.theme : x.reglages.theme;
          const manches = MANCHES_POSSIBLES.includes(Number(corps.manches)) ? Number(corps.manches) : x.reglages.manches;
          return { reglages: { theme, manches } };
        }),
      };
    }

    case "lancer": {
      const avant = await charger(corps.id);
      if (avant.hote !== moi.id) refuser("Seul l'hôte peut lancer.");
      if (avant.statut !== "salon") refuser("La partie est déjà lancée.");
      let pistes: Piste[] = [];
      try { pistes = await choisirPistes(avant.reglages.theme, avant.reglages.manches, avant.hote); } catch (e) { console.error(e); }
      if (pistes.length < 3) refuser("Deezer ne répond pas pour le moment. Réessaie dans un instant.");
      await admin.from("bt_secrets").update({ pistes }).eq("partie_id", avant.id);
      await noterLancement(avant.id, pistes).catch(() => {});
      return {
        partie: await modifier(avant.id, async (x) => {
          if (x.statut !== "salon") refuser("La partie est déjà lancée.");
          const base = { ...x, nb_manches: pistes.length, historique: [] };
          return {
            ...(await manche(base, pistes, 1)),
            nb_manches: pistes.length, historique: [], numero: x.numero + 1,
            joueurs: x.joueurs.map((j: Joueur) => ({ id: j.id, pseudo: j.pseudo, score: 0 })),
          };
        }),
      };
    }

    case "proposer": {
      const essai = String(corps.texte ?? "").trim().slice(0, 80);
      if (!essai) refuser("Écris un artiste ou un titre.");
      const avant = await charger(corps.id);
      if (avant.statut !== "manche") refuser("Pas de morceau en cours.");
      if (!avant.joueurs.some((j: Joueur) => j.id === moi.id)) refuser("Tu ne joues pas dans cette partie.");
      if (Date.now() < new Date(avant.debut).getTime() - 300) refuser("Attends que la musique démarre !");
      if (Date.now() > new Date(avant.fin_phase).getTime() + MARGE_MS) refuser("Trop tard !");
      const pistes = await pistesDe(avant.id);
      const piste = pistes[avant.manche - 1];
      // Un artiste absent du morceau dans la réponse annule seulement le point de l'artiste :
      // « macarena booba » trouve le titre ; « damso plk » ne trouve rien.
      const ok = verifier(essai, piste);
      const enTrop = (ok.artiste || ok.titre) && artisteEnTrop(essai, piste, await chargerArtistesConnus());
      const triche = enTrop && ok.artiste;
      if (enTrop) ok.artiste = false;
      let gains = 0;
      const partie = await modifier(avant.id, async (x) => {
        if (x.statut !== "manche" || x.manche !== avant.manche) return null;
        const ms = Math.max(0, Date.now() - new Date(x.debut).getTime());
        const mien = { a: null, t: null, pts: 0, ...(x.trouve[moi.id] ?? {}) };
        const autres = Object.entries(x.trouve).filter(([id]) => id !== moi.id).map(([, v]) => v as any);
        gains = 0;
        // 1 point par réponse, +1 si on est le premier à l'avoir trouvée.
        if (ok.artiste && mien.a == null) { mien.a = ms; gains += 1 + (autres.some((v) => v.a != null) ? 0 : 1); }
        if (ok.titre && mien.t == null) { mien.t = ms; gains += 1 + (autres.some((v) => v.t != null) ? 0 : 1); }
        if (!gains) return null;
        mien.pts += gains;
        const trouve = { ...x.trouve, [moi.id]: mien };
        const joueurs = x.joueurs.map((j: Joueur) => (j.id === moi.id ? { ...j, score: j.score + gains } : j));
        const quoi = mien.a != null && mien.t != null ? "a tout trouvé" : ok.titre ? "a trouvé le titre" : "a trouvé l'artiste";
        const suite = { ...x, trouve, joueurs };
        if (toutTrouve(suite)) return { trouve, joueurs, ...revelation(suite, pistes) };
        return { trouve, joueurs, dernier_evenement: `${moi.pseudo} ${quoi} !` };
      });
      // Le joueur voit ce qu'il a trouvé (lui seul : la réponse reste cachée aux autres jusqu'à la révélation).
      const mien = partie.trouve?.[moi.id] ?? partie.historique?.at(-1)?.trouve?.[moi.id] ?? {};
      return {
        partie, gains,
        moi: { artiste: mien.a != null ? piste.artiste : null, titre: mien.t != null ? piste.titre : null },
        rate: !ok.artiste && !ok.titre,
        ...(triche ? { message: ok.titre ? "Titre validé, mais pas l'artiste : un seul artiste à la fois !" : "Un seul artiste à la fois : pas de liste !" } : {}),
      };
    }

    case "passer": {
      const avant = await charger(corps.id);
      if (avant.statut !== "manche") refuser("Pas de morceau en cours.");
      const pistes = await pistesDe(avant.id);
      return {
        partie: await modifier(avant.id, async (x) => {
          if (x.statut !== "manche" || x.manche !== avant.manche || !x.joueurs.some((j: Joueur) => j.id === moi.id)) return null;
          if (x.trouve[moi.id]?.passe) return null;
          const trouve = { ...x.trouve, [moi.id]: { a: null, t: null, pts: 0, ...(x.trouve[moi.id] ?? {}), passe: true } };
          const suite = { ...x, trouve };
          if (toutTrouve(suite)) return { trouve, ...revelation(suite, pistes) };
          const pour = x.joueurs.filter((j: Joueur) => { const t = trouve[j.id]; return t?.passe || (t?.a != null && t?.t != null); }).length;
          return { trouve, dernier_evenement: `${moi.pseudo} veut passer (${pour}/${x.joueurs.length}).` };
        }),
      };
    }

    case "mes-trouvailles": {
      // Après un rechargement de la page : ce que j'ai déjà trouvé dans la manche en cours.
      const x = await charger(corps.id);
      if (x.statut !== "manche") return { moi: { artiste: null, titre: null } };
      const piste = (await pistesDe(x.id))[x.manche - 1];
      const mien = x.trouve?.[moi.id] ?? {};
      return { moi: { artiste: mien.a != null ? piste.artiste : null, titre: mien.t != null ? piste.titre : null } };
    }

    case "temps": {
      const avant = await charger(corps.id);
      if (!["manche", "revelation"].includes(avant.statut) || Date.now() < new Date(avant.fin_phase).getTime() + GRACE_MS) return { partie: avant };
      const pistes = await pistesDe(avant.id);
      return {
        partie: await modifier(avant.id, async (x) => {
          if (x.statut !== avant.statut || x.manche !== avant.manche || Date.now() < new Date(x.fin_phase).getTime() + GRACE_MS) return null;
          if (x.statut === "manche") return revelation(x, pistes);
          if (x.manche < x.nb_manches) return await manche(x, pistes, x.manche + 1);
          return { statut: "finie", fin_phase: null, debut: null, extrait: null, trouve: {}, dernier_evenement: classementFinal(x.joueurs) };
        }),
      };
    }

    case "rejouer": {
      return {
        partie: await modifier(corps.id, async (x) => {
          if (x.hote !== moi.id) refuser("Seul l'hôte peut relancer.");
          if (x.statut !== "finie") refuser("La partie n'est pas finie.");
          return {
            statut: "salon", manche: 0, nb_manches: 0, trouve: {}, historique: [], extrait: null, debut: null, fin_phase: null,
            joueurs: x.joueurs.map((j: Joueur) => ({ id: j.id, pseudo: j.pseudo, score: 0 })),
            dernier_evenement: "Nouvelle partie : en attente de l'hôte.",
          };
        }),
      };
    }
  }
  refuser("Action inconnue.");
}

function idDuJeton(jeton: string): { id: string } | null {
  try {
    const charge = JSON.parse(atob(jeton.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (!charge?.sub || charge.role !== "authenticated" || (charge.exp && charge.exp * 1000 < Date.now())) return null;
    return { id: String(charge.sub) };
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    // La passerelle Supabase a déjà vérifié la signature du jeton (verify_jwt) : on lit juste l'identifiant,
    // sans refaire un aller-retour vers le serveur d'authentification à chaque coup.
    const user = idDuJeton(jeton);
    if (!user) return reponse({ erreur: "Connecte-toi d'abord." });
    const { data: profil } = await admin.from("joueurs").select("id, pseudo").eq("id", user.id).maybeSingle();
    if (!profil) return reponse({ erreur: "Choisis d'abord un pseudo." });
    const corps = await req.json().catch(() => ({}));
    const resultat: any = await traiter(String(corps.action ?? ""), corps, { id: profil.id, pseudo: profil.pseudo, score: 0 });
    if (resultat?.partie?.statut === "revelation") enArrierePlan(rafraichirSuivants(resultat.partie.id, resultat.partie.manche));
    return reponse({ ok: true, ...resultat });
  } catch (e) {
    if (e instanceof ErreurJeu) return reponse({ erreur: e.message });
    console.error(e);
    return reponse({ erreur: "Erreur serveur, réessaie." });
  }
});
