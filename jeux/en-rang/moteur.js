import { themes } from "./themes.js";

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

export function score(p) {
  const points = p.bilan.reduce((s, m) => s + m.justes.length, 0);
  const total = p.reglages.manches * p.joueurs.length;
  const objectif = Math.ceil(total * 0.6);
  return { points, total, objectif, gagne: points >= objectif };
}

// Petit tutoriel autonome. Les trois partenaires sont fictifs, les résultats ne sont pas publiés.
const exemples = [
  ["foot:0", ["Le gardien remplaçant", "Le meilleur buteur de L2", "Le Ballon d’or"]],
  ["cine:0", ["Un diapo de vacances", "Un film de course", "Une odyssée spatiale en 3D"]],
  ["food:0", ["Du dentifrice", "Des champignons", "De la burrata fraîche"]],
  ["potes:0", ["J’ai oublié l’heure", "Le bus est passé en avance", "J’ai aidé un voisin blessé"]],
];
export function entrainement(tour) {
  const [question, indices] = exemples[tour % exemples.length];
  const note = [72, 32, 96, 6][tour % 4];
  const notes = { moi: note, a: 12, b: 53, c: 90 };
  const p = {
    id: "local", serie: "essai-" + tour, hote: "moi", manche: 1, question,
    joueurs: ["Toi", "Lou", "Sam", "Noé"].map((pseudo, perso) => ({ pseudo, perso, id: ["moi", "a", "b", "c"][perso] })),
    ordre: placer(["c", "b", "a", "moi"], "moi", [3,0,2,1][tour % 4]),
    statut: "indices", indices: { a: indices[0], b: indices[1], c: indices[2] },
    messages: [], prets: [], bilan: [], reglages: { manches: 1 }, resultat: null,
  };
  return {
    note, p,
    agir(action, o) {
      if (action === "indice") {
        p.indices.moi = o.texte;
        p.statut = "placement";
        p.prets = ["a","b","c"];
      }
      if (action === "bouger") p.ordre = placer(p.ordre, "moi", o.place);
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
