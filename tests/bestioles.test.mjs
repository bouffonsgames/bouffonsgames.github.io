// Tests des règles côté interface (jeux/bestioles/regles.js) : elles doivent donner exactement les mêmes
// résultats que le serveur. Les cas de référence (tests/bestioles-cas.json) ont été produits par les fonctions SQL
// bs_prive.stats, bs_prive.combos, bs_prive.offres, bs_prive.appliquer et bs_prive.choix_valide.
// Lancer : node --test tests/bestioles.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as R from "../jeux/bestioles/regles.js";

const { config: cfg, cas } = JSON.parse(readFileSync(new URL("./bestioles-cas.json", import.meta.url)));

test("caractéristiques identiques au serveur", () => {
  for (const c of cas) {
    const s = R.stats(cfg, c.m);
    for (const k of ["pv", "atq", "frappes", "def", "crit", "regen"]) assert.equal(s[k], +c.stats[k], `${k} pour ${JSON.stringify(c.m)}`);
  }
});
test("combos identiques au serveur", () => {
  for (const c of cas) assert.deepEqual(R.combos(cfg, c.m), c.combos, JSON.stringify(c.m));
});
test("application des greffes identique au serveur", () => {
  for (const c of cas) {
    const r = R.appliquer(c.m, c.offres, c.choix);
    assert.deepEqual(r.morceaux, c.resultat.morceaux);
    assert.deepEqual(r.nouveaux, c.resultat.nouveaux);
  }
});
test("validation des choix identique au serveur", () => {
  for (const c of cas) {
    assert.equal(R.choixValide(c.offres, c.choix), c.valide);
    if (c.invalide.every((x) => x != null)) assert.equal(R.choixValide(c.offres, c.invalide), c.invalide_ok);
  }
});
test("propositions : jamais de remplacement ni de niveau au-delà de 3", () => {
  for (const c of cas) {
    for (const o of c.offres.liste) {
      const actuel = c.m[o.e];
      if (actuel) { assert.equal(o.id, actuel.id); assert.equal(o.niv, actuel.niv + 1); assert.ok(o.niv <= 3); }
      else assert.equal(o.niv, 1);
    }
    const tout = R.appliquer(c.m, c.offres, c.offres.liste.map((o) => o.e)).morceaux;
    for (const [e, p] of Object.entries(c.m)) { assert.equal(tout[e].id, p.id); assert.ok(tout[e].niv >= p.niv && tout[e].niv <= 3); }
  }
});
test("descriptions avec les vrais chiffres", () => {
  for (const id of Object.keys(cfg.pieces)) for (const n of [1, 2, 3]) {
    const d = R.description(cfg, id, n);
    assert.ok(d.length > 10 && !/undefined|NaN/.test(d), `${id} ${n} : ${d}`);
  }
  for (const k of Object.keys(cfg.combos)) for (const v of [1, 2, 3]) assert.ok(!/undefined|NaN/.test(R.descriptionCombo(cfg, k, v)));
  assert.match(R.description(cfg, "sabots", 2), new RegExp(`\\+${cfg.pieces.sabots.niv[1].plus} dégâts`));
  // cartes courtes : une phrase de 12 mots au plus, 3 repères chiffrés au plus
  for (const id of Object.keys(cfg.pieces)) for (const n of [1, 2, 3]) {
    const mots = R.description(cfg, id, n).split(/\s+/).filter((w) => /\p{L}|\d/u.test(w)).length;
    assert.ok(mots <= 12, `${id} ${n} : ${mots} mots`);
    const r = R.reperes(cfg, id, n);
    assert.ok(r.length >= 1 && r.length <= 3 && r.every((x) => !/undefined|NaN/.test(x.t)), `${id} ${n}`);
  }
});
test("pénalités", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => R.perte(cfg, m, 2)), [2, 2, 3, 3, 4, 4, 5, 5, 6]);
  assert.equal(R.perte(cfg, 1, 1), 2);
  assert.equal(R.perte(cfg, 1, 8), 2);
  assert.ok(R.perte(cfg, 4, 8) > R.perte(cfg, 4, 2));
});
test("le dessin produit un SVG pour toutes les pièces, tous les niveaux et toutes les expressions", async () => {
  const D = await import("../jeux/bestioles/dessin.js");
  for (const id of Object.keys(cfg.pieces)) for (const n of [1, 2, 3]) {
    const svg = D.piece(id, n);
    assert.match(svg, /^<svg[^>]*viewBox="[-0-9 ]+"/);
    assert.ok(!/undefined|NaN/.test(svg), `${id} ${n}`);
  }
  // les 3 niveaux d'une pièce sont bien des dessins différents
  for (const id of Object.keys(cfg.pieces)) {
    const formes = [1, 2, 3].map((n) => D.piece(id, n).replace(/bs[0-9a-z]+-/g, ""));
    assert.equal(new Set(formes).size, 3, id);
  }
  assert.deepEqual(D.EXPRESSIONS, ["neutre", "determine", "joie", "surprise", "douleur", "peur", "victoire", "ko"]);
  for (const h of D.EXPRESSIONS) {
    const svg = D.bestiole({}, "#FF8A3D", { humeur: h });
    assert.match(svg, new RegExp(`data-humeur="${h}"`));
    assert.match(svg, new RegExp(`class="bs-h bs-h-${h}">`), `expression ${h} visible`);
  }
  for (const a of D.ARENES) assert.match(D.decor(a), /<svg/);
  for (const k of Object.keys(D.EFFETS)) assert.match(D.EFFETS[k](), /<svg/, k);
  for (const k of D.ICONES) assert.ok(!/undefined|NaN/.test(D.ico(k, 20)), k);
});
test("les pièces gardent leur matière : jamais la couleur du joueur", async () => {
  const D = await import("../jeux/bestioles/dessin.js");
  const c = "#123456";
  for (const id of Object.keys(cfg.pieces)) for (const n of [1, 2, 3]) {
    const svg = D.bestiole({ [D.EMPLACEMENT[id]]: { id, niv: n } }, c, { anime: false });
    const groupes = svg.match(/<g class="bs-p [^"]*" data-e="[a-z]+">/g) || [];
    assert.ok(groupes.length >= 1, `${id} ${n} dessinée`);
    // la couleur du joueur n'apparaît que dans les dégradés du corps (defs), jamais en dur dans une pièce
    const apresDefs = svg.slice(svg.indexOf("</defs>"));
    assert.ok(!apresDefs.toLowerCase().includes("123456"), `${id} ${n}`);
  }
  // une créature complète avec 5 pièces de niveau 3 : toutes les couches présentes, sans valeur cassée
  const complet = D.bestiole({ arme: { id: "pince", niv: 3 }, armure: { id: "cornes", niv: 3 }, pouvoir: { id: "ailes", niv: 3 } }, c);
  assert.equal(new Set((complet.match(/data-e="[a-z]+"/g) || [])).size, 3);
  assert.ok(!/undefined|NaN/.test(complet));
});
