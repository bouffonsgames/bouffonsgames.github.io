// Qui est le plus ? — l'IA de l'arbitre (Google Gemini).
// Seul l'arbitre de la partie peut poser une question ; la question et la réponse sont enregistrées dans ptb_chat
// (genres « question » et « ia »), que la base ne montre qu'à l'arbitre.
// Secret requis : GEMINI_API_KEY (clé gratuite créée sur aistudio.google.com/apikey).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const reponse = (corps: unknown) => new Response(JSON.stringify(corps), { headers: { ...CORS, "Content-Type": "application/json" } });

const THEMES: Record<string, string> = { mix: "mélange", anime: "anime", heros: "super-héros", jeux: "jeux vidéo", animation: "dessins animés", films: "films & séries" };

const CONSIGNES = `Tu es l'IA de l'arbitre dans « Qui est le plus ? », un jeu entre potes. Chaque joueur a un perso secret (anime, jeux vidéo, films, séries, super-héros…) et affirme « Je suis le plus … » ; l'arbitre donne le point à celui pour qui c'est le plus vrai. L'arbitre te pose une question quand il a un doute.

Comment répondre :
- En français, ton de pote, direct et sûr de toi.
- 1 ou 2 phrases courtes, 35 mots maximum. Pas de liste, pas de markdown, pas d'intro du genre « Bonne question », pas de morale, pas d'avertissement.
- Si on te demande de choisir ou de trancher, tranche TOUJOURS : nomme d'abord le gagnant, puis une raison courte et concrète (une scène, un fait, une stat, sa réputation chez les fans).
- Les questions peuvent être absurdes, subjectives ou jouer sur les mèmes, les théories et les blagues de fans. Exemple : « le plus gay » entre deux persos hétéros canoniquement = celui qui a le plus de vibes, de ships, de mèmes ou de moments ambigus. Joue le jeu avec humour en t'appuyant sur ce que dit la communauté ; ne refuse jamais pour ça et ne rappelle pas que c'est « canoniquement hétéro » sauf si on te le demande.
- Si tu n'es vraiment pas sûr d'un fait, dis-le en trois mots puis donne quand même ta meilleure réponse.
- Tu connais les persos secrets de la manche (ci-dessous). Seul l'arbitre lit tes réponses : tu peux les citer.`;

function idDuJeton(jeton: string): string | null {
  try {
    const c = JSON.parse(atob(jeton.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (!c?.sub || c.role !== "authenticated" || (c.exp && c.exp * 1000 < Date.now())) return null;
    return String(c.sub);
  } catch { return null; }
}

// Essais successifs : Gemini 3.5 Flash (meilleur), puis Flash-Lite (plus rapide), puis le dernier Flash.
// (Les modèles 2.5 ne sont plus ouverts aux nouveaux comptes ; la recherche Google n'est pas gratuite sur les 3.x.)
type Essai = { modele: string; niveau?: string; delai: number };
const ESSAIS: Essai[] = [
  { modele: "gemini-3.5-flash", niveau: "low", delai: 11000 },
  { modele: "gemini-3.5-flash-lite", niveau: "minimal", delai: 8000 },
  { modele: "gemini-3.5-flash-lite", delai: 8000 },
  { modele: "gemini-flash-latest", delai: 10000 },
];

function nettoyer(t: string): string {
  return t.replace(/\*\*?|__|`|^#+\s*/gm, "").replace(/\[\d+(,\s*\d+)*\]/g, "").replace(/\s+/g, " ").trim().slice(0, 500);
}

async function demanderGemini(cle: string, texte: string): Promise<string> {
  const debut = Date.now();
  let derniere = "";
  for (const e of ESSAIS) {
    const reste = 30000 - (Date.now() - debut);
    if (reste < 3000) break;
    const corps: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: CONSIGNES }] },
      contents: [{ role: "user", parts: [{ text: texte }] }],
      generationConfig: { temperature: 0.8, maxOutputTokens: 2000, ...(e.niveau ? { thinkingConfig: { thinkingLevel: e.niveau } } : {}) },
      safetySettings: ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"]
        .map((category) => ({ category, threshold: "BLOCK_ONLY_HIGH" })),
    };
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${e.modele}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": cle },
        body: JSON.stringify(corps),
        signal: AbortSignal.timeout(Math.min(e.delai, reste)),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) {
        derniere = `${e.modele}${e.niveau ? "/" + e.niveau : ""} ${r.status} ${d?.error?.message ?? ""}`.slice(0, 300);
        console.warn(derniere);
        if (r.status === 400 && /API key/i.test(d?.error?.message ?? "")) throw new Error("cle");
        continue;
      }
      const parts = d?.candidates?.[0]?.content?.parts ?? [];
      const sortie = nettoyer(parts.filter((p: any) => !p.thought && typeof p.text === "string").map((p: any) => p.text).join(" "));
      if (sortie) return sortie;
      derniere = `${e.modele} vide (${d?.candidates?.[0]?.finishReason ?? d?.promptFeedback?.blockReason ?? "?"})`;
      console.warn(derniere);
    } catch (err) {
      if ((err as Error).message === "cle") throw err;
      derniere = `${e.modele} ${(err as Error).name}`;
      console.warn(derniere);
    }
  }
  throw new Error(derniere || "aucune réponse");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const moi = idDuJeton((req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, ""));
    if (!moi) return reponse({ erreur: "Connecte-toi d'abord." });
    const corps = await req.json().catch(() => ({}));
    const question = String(corps.question ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!question) return reponse({ erreur: "Écris ta question." });

    const { data: ctx, error } = await admin.rpc("ptb_ia_contexte", { p_code: String(corps.code ?? ""), p_arbitre: moi });
    if (error) { console.error(error); return reponse({ erreur: "Erreur serveur, réessaie." }); }
    if (ctx?.erreur) return reponse({ erreur: ctx.erreur });

    const cle = Deno.env.get("GEMINI_API_KEY");
    if (!cle) return reponse({ erreur: "L'IA n'est pas encore branchée (clé Gemini manquante)." });

    const ligne = { partie_id: ctx.partie_id, numero: ctx.numero, manche: ctx.manche, joueur: moi, pseudo: ctx.arbitre ?? "" };
    const { data: q } = await admin.from("ptb_chat").insert({ ...ligne, genre: "question", texte: question }).select().single();

    const persos = (ctx.persos ?? []).map((p: any) => `- ${p.joueur} : ${p.perso} (${p.univers})`).join("\n");
    const fil = (ctx.fil ?? []).map((m: any) => m.genre === "affirmation" ? `${m.pseudo} : « ${m.texte} »` : m.genre === "question" ? `Arbitre (à toi) : ${m.texte}` : `Toi : ${m.texte}`).join("\n");
    const texte = `Thème : ${THEMES[ctx.theme] ?? "mélange"} · manche ${ctx.manche}.\nPersos secrets de la manche :\n${persos || "(aucun)"}\n` +
      (ctx.courant ? `C'est au tour de ${ctx.courant}.\n` : "") +
      (fil ? `Fil de la manche (du plus ancien au plus récent) :\n${fil}\n` : "") +
      `\nQuestion de l'arbitre : ${question}`;

    let sortie: string;
    try { sortie = await demanderGemini(cle, texte); }
    catch (err) {
      if (q) await admin.from("ptb_chat").delete().eq("id", q.id);
      return reponse({ erreur: (err as Error).message === "cle" ? "La clé Gemini est invalide." : "L'IA ne répond pas, réessaie dans un instant." });
    }
    const { data: r } = await admin.from("ptb_chat").insert({ ...ligne, joueur: null, pseudo: "IA", genre: "ia", texte: sortie }).select().single();
    return reponse({ ok: true, messages: [q, r].filter(Boolean) });
  } catch (e) {
    console.error(e);
    return reponse({ erreur: "Erreur serveur, réessaie." });
  }
});
