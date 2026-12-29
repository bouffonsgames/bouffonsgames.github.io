import { themes } from "./themes.js?v=podium-1";

export function enonce(cle) {
  const [id, n] = cle.split(":");
  const famille = themes.find(t => t.id === id);
  const [question, bas, haut] = famille.questions[Number(n)];
  return { famille, question, bas, haut };
}

export function placer(ordre, id, index) {
  if (!ordre.includes(id) || index < 0 || index >= ordre.length || !Number.isInteger(index)) return ordre;
  const copie = ordre.filter(x => x !== id);
  copie.splice(index, 0, id);
  return copie;
}

// La file conserve les joueurs en attente, même quand les autres déplacent l’auteur.
export function etape(p) {
  const file = p.file_indices;
  const actif = p.statut === "indices" ? file?.[0] : null;
  const position = actif ? p.ordre.length - file.length : p.ordre.length;
  const nbPlaces = actif ? Object.keys(p.indices).length : p.ordre.length;
  return { actif, position, nbPlaces };
}

export function peutEcrire(p, moi) {
  return p?.statut === "indices" && !p.indices[moi] &&
    (p.file_indices == null || etape(p).actif === moi);
}

export function peutBouger(p, moi, cible) {
  if (!p || !moi || !cible || moi === cible || !p.ordre.includes(cible) || !p.ordre.includes(moi)) return false;
  const { actif, nbPlaces } = etape(p);
  return p.statut === "placement" || (!!actif && nbPlaces>1 && !!p.indices[cible]);
}

export function score(p) {
  const points = p.bilan.reduce((s, m) => s + m.justes.length, 0);
  const total = p.reglages.manches * p.joueurs.length;
  const objectif = Math.ceil(total * 0.6);
  return { points, total, objectif, gagne: points >= objectif };
}

// Repères illustratifs pour l’accueil et les coéquipiers fictifs. Jamais de réponse imposée en ligne.
// [clé de la question, exemple à 0, exemple au milieu, exemple à 100]
export const exemples = [
  ["foot:0", "Mitroglou", "Morata", "Messi"],
  ["food:0", "Rien", "Subway", "Burger King"],
  ["anime:0", "Un figurant", "Un ninja", "Un dieu"],
  ["rap:0", "Moi en freestyle", "Un pote qui rappe", "Booba"],
  ["lol:0", "Yuumi", "Garen", "Kassadin"],
  ["cine:0", "Un téléfilm de Noël", "Une comédie", "Interstellar"],
  ["gaming:0", "Le solitaire", "Un quiz", "Mario Kart"],
  ["potes:0", "Un déménagement", "Un bowling", "Un parc privatisé"],
  ["sport:0", "Moi au city", "Un pro de Pro B", "Jordan"],
  ["series:0", "Plus belle la vie", "Lupin", "Breaking Bad"],
  ["son:0", "Mon réveil", "Un son à la radio", "Danza Kuduro"],
  ["web:0", "Réglages", "La galerie", "TikTok"],
  ["voyage:0", "Une ville fantôme", "Lille", "Barcelone"],
  ["ecole:0", "Maths", "Histoire", "EPS"],
  ["chaos:0", "Parler aux cailloux", "Voir dans le noir", "Se téléporter"],
];

// Les rôles tournent afin que les réponses n’arrivent pas toujours dans le bon ordre.
export function entrainement(tour) {
  const [question, ...indices] = exemples[tour % exemples.length];
  const note = [72, 32, 96, 6][tour % 4];
  const trio = [[1,2,0],[2,0,1],[0,2,1],[1,0,2]][tour % 4];
  const [a,b,c] = trio.map(i => [0,50,100][i]);
  const notes = { moi: note, a, b, c };
  const p = {
    id: "local", serie: "essai-" + tour, hote: "moi", manche: 1, question,
    joueurs: ["Toi", "Lou", "Sam", "Noé"].map((pseudo, perso) => ({ pseudo, perso: [0,4,1,2][perso], id: ["moi", "a", "b", "c"][perso] })),
    ordre: ["moi","a","b","c"], file_indices: ["moi","a","b","c"],
    statut: "indices", indices: {},
    messages: [], prets: [], bilan: [], reglages: { manches: 1 }, resultat: null,
  };
  function repondre(texte) {
    const id = p.file_indices.shift();
    p.indices[id] = texte;
    if (!p.file_indices.length) {
      p.statut = "placement";
      p.prets = ["a","b","c"];
    }
  }
  return {
    note, p,
    agir(action, o={}) {
      const { actif, nbPlaces } = etape(p);
      if (action === "indice" && peutEcrire(p,"moi") && o.texte?.trim()) repondre(o.texte.trim());
      if (action === "partenaire" && actif && actif !== "moi") repondre(indices[trio[3 - p.file_indices.length]]);
      if (action === "bouger" && peutBouger(p,"moi",o.cible) && o.place < nbPlaces) {
        p.ordre = placer(p.ordre, o.cible, o.place);
      }
      if (action === "pret" && p.statut === "placement") {
        const solution = [...p.ordre].sort((a,b) => notes[b] - notes[a]);
        const justes = p.ordre.filter((id,i) => id === solution[i]);
        p.statut = "revelation";
        p.resultat = { notes, solution, justes };
        p.bilan = [{ question, justes }];
        p.prets = [];
      }
      return p;
    }
  };
}
