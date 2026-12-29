// Ball vs Ball, partie classée : le serveur refait le combat et annonce lui-même le vainqueur (supabase/102).
// La simulation est celle du site (jeux/ball-vs-ball/simulation.js), relue toutes les minutes : aucun redéploiement après un équilibrage.
// verify_jwt=false : le compte est vérifié ici par auth.getUser. GET : simple contrôle de santé, aucune donnée.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SITE = "https://bouffonsgames.github.io";
const EN_TETES = { "Content-Type": "application/json", "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "authorization,x-client-info,apikey,content-type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Cache-Control": "no-store" };
const repondre = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: EN_TETES });
// deno-lint-ignore no-explicit-any
let sim: any = null, lueLe = 0;
async function simulation() {
  if (sim && Date.now() - lueLe < 60000) return sim;
  try {
    const r = await fetch(`${SITE}/jeux/ball-vs-ball/simulation.js?v=${Math.floor(Date.now() / 60000)}`);
    if (!r.ok) throw new Error("simulation " + r.status);
    // deno-lint-ignore no-explicit-any
    const m: any = { exports: {} };
    new Function("module", "window", await r.text())(m, undefined);
    if (typeof m.exports.creer !== "function") throw new Error("simulation illisible");
    sim = m.exports; lueLe = Date.now();
  } catch (e) { if (!sim) throw e; }
  return sim;
}
// deno-lint-ignore no-explicit-any
function combat(S: any, p: any) {
  const bs = S.creer(p); let n = 0;
  while (n < 240 * 290 && !S.termine(bs)) { S.pas(bs); n++; }
  const vivants = bs.filter(S.vivant);
  // deno-lint-ignore no-explicit-any
  return { ms: n * S.PAS * 1000, resultat: { gagnant: vivants.length === 1 ? vivants[0].place : -1, pv: bs.map((b: any) => Math.ceil(Math.max(0, b.pv))), duree: Math.round(n * S.PAS), classement: S.classement(bs), cumuls: S.compte(bs) } };
}
const ESSAI = { joueurs: [{ place: 0, cartes: ["bombe", "vampire"], niveaux: [2, 1], depart: { x: 150, y: 300, dx: .6, dy: .8 } }, { place: 1, cartes: ["samourai", "rage"], niveaux: [2, 1], depart: { x: 500, y: 320, dx: -.6, dy: .8 } }] };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: EN_TETES });
  try {
    if (req.method === "GET") {
      const { data, error } = await admin.rpc("bvb_verifier_lire", { p_code: "----", p_joueur: "00000000-0000-4000-8000-000000000000" });
      return repondre({ base: !error && data === null, essai: combat(await simulation(), ESSAI) });
    }
    if (req.method !== "POST") return repondre({ erreur: "Méthode inconnue." }, 405);
    const { data: { user } } = await admin.auth.getUser((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
    if (!user) return repondre({ erreur: "Connecte-toi d'abord." }, 401);
    const { code } = await req.json();
    if (typeof code !== "string" || !/^[A-Z]{4}$/.test(code)) return repondre({ erreur: "Partie invalide." }, 400);
    const { data: p, error } = await admin.rpc("bvb_verifier_lire", { p_code: code, p_joueur: user.id });
    if (error) throw new Error(error.message);
    if (!p) return repondre({ erreur: "Tu ne joues pas dans cette partie." }, 403);
    if (p.fait) return repondre({ partie: p.fait });
    const { ms, resultat } = combat(await simulation(), p);
    const reste = new Date(p.debut).getTime() + ms - 500 - Date.now();   // le combat n'est pas fini à l'écran : on ne dit rien
    if (reste > 0) return repondre({ attendre: Math.ceil(reste) });
    const { data: partie, error: e2 } = await admin.rpc("bvb_verifier_rendre", { p_partie: p.id, p_numero: p.numero, p_joueur: user.id, p_resultat: resultat });
    if (e2) throw new Error(e2.message);
    return repondre({ partie });
  } catch (e) {
    console.error("bvb-verifier", e instanceof Error ? e.message : e);
    return repondre({ erreur: "Le serveur n'a pas pu vérifier le combat." }, 500);
  }
});
