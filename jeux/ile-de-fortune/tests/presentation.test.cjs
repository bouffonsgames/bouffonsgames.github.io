const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const contexte = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../presentation.js"), "utf8"), contexte);
const {loyerAffiche, rythmeTrajet} = contexte;
const catalogue = fs.readFileSync(path.join(__dirname, "../../../supabase/35_ile_de_fortune.sql"), "utf8");
const {cases} = JSON.parse(catalogue.split("$data$")[1]);

test("Le loyer change avec le groupe, les bâtiments et l’hypothèque", () => {
  const biens = {1:{proprio:"a", niveau:0}, 3:{proprio:"b", niveau:0}};
  const loyer = () => loyerAffiche(cases[3], cases, biens);
  assert.equal(loyer(),"4 M");
  biens[1].proprio="b";
  assert.equal(loyer(),"8 M");
  biens[3].niveau=1;
  assert.equal(loyer(),"20 M");
  biens[3].niveau=5;
  assert.equal(loyer(),"450 M");
  biens[3].hypotheque=true;
  assert.equal(loyer(),"0 M");
  delete biens[3];
  assert.equal(loyer(),"");
});

test("Les gares et compagnies comptent les autres titres du même propriétaire", () => {
  for (const [type,loyers] of [["gare",["25 M","50 M","100 M","200 M"]],["compagnie",["Dés ×4","Dés ×10"]]]) {
    const groupe=cases.filter(x=>x.type===type);
    const biens={};
    assert.equal(groupe.length,loyers.length);
    groupe.forEach((c,i)=>{
      biens[c.id]={proprio:"a"};
      assert.equal(loyerAffiche(groupe[0],cases,biens),loyers[i]);
    });
  }
});

test("Le freinage s’applique aux trois dernières cases vers la prison uniquement", () => {
  const horaires=(cible,pas)=>Array.from(rythmeTrajet({pas,cible,attente:1400}));
  assert.deepEqual(horaires(30,4),[1400,1635,1950,2390,3000]);
  assert.deepEqual(horaires(30,2),[1400,1840,2450]);
  assert.deepEqual(horaires(10,4),[1400,1635,1870,2105,2340]);
  assert.deepEqual(horaires(10,0),[1400]);
  assert.ok(horaires(5,35).at(-1) <= 1400+35*145+1101);
});
