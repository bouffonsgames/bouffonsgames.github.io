// Import ponctuel : préremplit chaine_elements avec les acteurs, films et rappeurs connus.
// Protégé par un jeton (en-tête x-jeton) rangé dans la table privée config_privee, avec une date d'expiration.
import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const QLEVER = "https://qlever.cs.uni-freiburg.de/api/wikidata";
const normaliser = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const photo = (url?: string) => url ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(decodeURIComponent(url.split("/").pop()!))}?width=300` : "";
const PREFIXES = `PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#> PREFIX schema: <http://schema.org/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>`;

async function sparql(requete: string) {
  const r = await fetch(QLEVER + "?query=" + encodeURIComponent(PREFIXES + requete), { headers: { Accept: "application/sparql-results+json" } });
  if (!r.ok) throw new Error("QLever " + r.status + " " + (await r.text()).slice(0, 200));
  return (await r.json()).results.bindings as any[];
}

// Les libellés : français, sinon anglais, sinon « multilingue ».
const LIBELLES = `
  OPTIONAL { ?x rdfs:label ?fr FILTER(LANG(?fr) = "fr") }
  OPTIONAL { ?x rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?x rdfs:label ?mul FILTER(LANG(?mul) = "mul") }
  OPTIONAL { ?x schema:description ?desc FILTER(LANG(?desc) = "fr") }
  OPTIONAL { ?x schema:description ?descEn FILTER(LANG(?descEn) = "en") }
  OPTIONAL { ?x wdt:P18 ?img }`;

function versLignes(jeu: string, lignes: any[]) {
  const parId = new Map<string, any>();
  for (const b of lignes) {
    const id = b.x.value.split("/").pop();
    const nom = b.fr?.value || b.en?.value || b.mul?.value;
    if (!nom || parId.has(id)) continue;
    parId.set(id, {
      jeu, id, nom, nom_norm: normaliser(nom), image: photo(b.img?.value),
      detail: b.desc?.value || b.descEn?.value || "", popularite: Number(b.sl.value), maj_le: new Date().toISOString(),
    });
  }
  return [...parId.values()];
}

async function enregistrer(lignes: any[]) {
  for (let i = 0; i < lignes.length; i += 500) {
    const { error } = await admin.from("chaine_elements").upsert(lignes.slice(i, i + 500), { onConflict: "jeu,id" });
    if (error) throw new Error(error.message);
  }
  return lignes.length;
}

async function acteurs(min: number) {
  const b = await sparql(`SELECT ?x ?sl ?fr ?en ?mul ?desc ?descEn ?img WHERE {
    VALUES ?occ { wd:Q33999 wd:Q10800557 wd:Q10798782 wd:Q245068 }
    ?x wdt:P106 ?occ . ?x wdt:P31 wd:Q5 . ?x wikibase:sitelinks ?sl . FILTER(?sl >= ${min}) ${LIBELLES} }`);
  return enregistrer(versLignes("cinema", b));
}

async function films(min: number) {
  const b = await sparql(`SELECT ?x ?sl ?fr ?en ?mul ?desc ?descEn ?img WHERE {
    VALUES ?type { wd:Q11424 wd:Q202866 wd:Q24869 wd:Q5398426 wd:Q506240 wd:Q581714 }
    ?x wdt:P31 ?type . FILTER EXISTS { ?x wdt:P161 ?quelquun } ?x wikibase:sitelinks ?sl . FILTER(?sl >= ${min}) ${LIBELLES} }`);
  return enregistrer(versLignes("films", b));
}

// Rap : on part de rappeurs connus et on ajoute leurs artistes similaires sur Deezer.
const GRAINES = [
  "Booba", "Ninho", "Jul", "SCH", "Niska", "Damso", "Gazo", "Kaaris", "Rohff", "Soprano", "Nekfeu", "Orelsan", "Lacrim",
  "Hamza", "Tiakola", "Werenoi", "Leto", "Koba LaD", "Naps", "Alonzo", "Kalash Criminel", "Dinos", "Gims", "PNL", "Freeze Corleone",
  "Laylow", "Lomepal", "Vald", "Josman", "Zola", "Plk", "Sofiane", "Rim'K", "La Fouine", "Sexion d'Assaut", "IAM", "MC Solaar",
  "Kery James", "Youssoupha", "Hatik", "Heuss L'enfoiré", "Maes", "Dadju", "Aya Nakamura", "Rsko", "Zeu", "Bushi", "Jolagreen23",
  "Drake", "Travis Scott", "Kendrick Lamar", "Eminem", "Kanye West", "Future", "21 Savage", "Lil Wayne",
];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function deezer(chemin: string) {
  const r = await fetch("https://api.deezer.com" + chemin);
  const j = await r.json();
  if (j?.error) throw new Error(j.error.message);
  return j;
}
async function rap() {
  const artistes = new Map<string, any>();
  const garder = (a: any) => artistes.set(String(a.id), {
    jeu: "rap", id: String(a.id), nom: a.name, nom_norm: normaliser(a.name), image: a.picture_medium || "",
    detail: `${Number(a.nb_fan || 0).toLocaleString("fr-FR")} fans`, popularite: Number(a.nb_fan || 0), maj_le: new Date().toISOString(),
  });
  for (const nom of GRAINES) {
    try {
      const s = await deezer(`/search/artist?q=${encodeURIComponent(nom)}&limit=1`);
      const a = s.data?.[0]; if (!a) continue;
      garder(a);
      const lies = await deezer(`/artist/${a.id}/related?limit=50`);
      (lies.data ?? []).forEach(garder);
    } catch { /* on continue */ }
    await pause(250);
  }
  return enregistrer([...artistes.values()]);
}


// Images manquantes : image principale de la page Wikipédia (affiche pour un film, portrait pour un acteur).
async function json(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": "BouffonsGames/1.0 (https://github.com/bouffonsgames/bouffonsgames.github.io)" } });
  return r.json();
}
async function imagesWikipedia(langue: string, titres: string[]) {
  const trouvees: Record<string, string> = {};
  for (let i = 0; i < titres.length; i += 50) {
    const lot = titres.slice(i, i + 50);
    const r = await json(`https://${langue}.wikipedia.org/w/api.php?format=json&action=query&prop=pageimages&piprop=thumbnail` +
      `&pithumbsize=300&pilicense=any&redirects=1&titles=${encodeURIComponent(lot.join("|"))}`);
    // Les titres peuvent être normalisés ou redirigés : on remonte au titre demandé.
    const versDemande: Record<string, string> = {};
    for (const n of [...(r.query?.normalized ?? []), ...(r.query?.redirects ?? [])]) versDemande[n.to] = versDemande[n.from] ?? n.from;
    for (const page of Object.values(r.query?.pages ?? {}) as any[]) {
      if (page.thumbnail?.source) trouvees[versDemande[page.title] ?? page.title] = page.thumbnail.source;
    }
  }
  return trouvees;
}
async function images(jeu: string, decalage: number, taille: number) {
  const { data: lignes } = await admin.from("chaine_elements").select("id").eq("jeu", jeu).eq("image", "")
    .order("popularite", { ascending: false }).range(decalage, decalage + taille - 1);
  const ids: string[] = (lignes ?? []).map((l: any) => l.id);
  const titreEn: Record<string, string> = {}, titreFr: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const r = await json(`https://www.wikidata.org/w/api.php?format=json&action=wbgetentities&props=sitelinks&sitefilter=enwiki|frwiki&ids=${ids.slice(i, i + 50).join("|")}`);
    for (const [id, e] of Object.entries(r.entities ?? {}) as [string, any][]) {
      if (e.sitelinks?.enwiki) titreEn[id] = e.sitelinks.enwiki.title;
      if (e.sitelinks?.frwiki) titreFr[id] = e.sitelinks.frwiki.title;
    }
  }
  const en = await imagesWikipedia("en", Object.values(titreEn));
  const resteFr = ids.filter((id) => !en[titreEn[id]] && titreFr[id]);
  const fr = await imagesWikipedia("fr", resteFr.map((id) => titreFr[id]));
  const maj: Record<string, string> = {};
  for (const id of ids) { const url = en[titreEn[id]] ?? fr[titreFr[id]]; if (url) maj[id] = url; }
  const { data: n } = await admin.rpc("maj_images", { p_jeu: jeu, p_images: maj });
  return { traites: ids.length, trouvees: Object.keys(maj).length, enregistrees: n };
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "x-jeton, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const { data: jeton } = await admin.from("config_privee").select("valeur, expire_le").eq("cle", "jeton_amorce").maybeSingle();
  const valide = jeton && (!jeton.expire_le || new Date(jeton.expire_le) > new Date());
  if (!valide || req.headers.get("x-jeton") !== jeton.valeur) return new Response("non", { status: 403, headers: CORS });
  const { quoi, min, jeu, decalage, taille } = await req.json().catch(() => ({}));
  if (quoi === "images") {
    const r = await images(String(jeu), Number(decalage) || 0, Math.min(1000, Number(taille) || 400));
    return new Response(JSON.stringify({ ok: true, ...r }), { headers: { ...CORS, "Content-Type": "application/json" } });
  }
  try {
    const n = quoi === "acteurs" ? await acteurs(Number(min) || 15)
      : quoi === "films" ? await films(Number(min) || 15)
      : quoi === "rap" ? await rap() : 0;
    return new Response(JSON.stringify({ ok: true, quoi, enregistres: n }), { headers: { ...CORS, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ erreur: String(e) }), { status: 500, headers: { ...CORS, "Content-Type": "application/json" } });
  }
});
