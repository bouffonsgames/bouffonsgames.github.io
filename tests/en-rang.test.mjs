// node --test tests/en-rang.test.mjs (Node 22.7+)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { themes } from "../jeux/en-rang/themes.js";
import { enonce, placer, score, entrainement } from "../jeux/en-rang/moteur.js";

const source = path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("200 questions complètes et uniques, index identiques au tirage SQL",()=>{
  const questions=new Set();
  const sql=source("supabase/20261216204221_en_rang_salon_notes_privees.sql");
  const taille=JSON.parse(sql.match(/select '(\{"lol":.*?\})'::jsonb/)[1]);
  assert.equal(themes.length,15);
  for (const t of themes) {
    assert.equal(taille[t.id],t.questions.length);
    t.questions.forEach(([q,b,h],i)=>{
      assert.ok(q.endsWith("?") && b && h && b!==h);
      assert.equal(enonce(t.id+":"+i).question,q);
      assert.equal(questions.has(q),false);
      questions.add(q);
    });
  }
  assert.equal(questions.size,200);
});

test("Tous les dépôts de 3 à 8 joueurs conservent l'ordre relatif des autres",()=>{
  for (let n=3;n<=8;n++) {
    const tous=Array.from({length:n},(_,i)=>String(i));
    for (const id of tous) for (let i=0;i<n;i++) {
      const o=placer(tous,id,i);
      assert.equal(o[i],id);
      assert.equal(o.length,n);
      assert.deepEqual(o.filter(x=>x!==id),tous.filter(x=>x!==id));
    }
    assert.deepEqual(placer(tous,"inconnu",1),tous);
    assert.deepEqual(placer(tous,"0",-1),tous);
    assert.deepEqual(placer(tous,"0",n),tous);
  }
});

test("Essais sans réseau, sans notes partagées avant validation",()=>{
  for(let i=0;i<4;i++){
    const d=entrainement(i);
    assert.equal(d.p.resultat,null);
    assert.equal(d.p.statut,"indices");
    d.agir("indice",{texte:"Mon indice"});
    assert.equal(d.p.statut,"placement");
    d.agir("bouger",{place:[1,2,0,3][i]});
    assert.equal(d.p.resultat,null);
    const p=d.agir("pret",{});
    assert.equal(p.statut,"revelation");
    assert.equal(p.resultat.justes.length,4);
    assert.equal(p.resultat.notes.moi,d.note);
    assert.equal(score(p).gagne,true);
  }
});

test("Objectif collectif arrondi au nombre de places supérieur",()=>{
  for(const manches of [1,3,5,7]) for(let n=3;n<=8;n++){
    const p={joueurs:Array(n),reglages:{manches},bilan:[]};
    for(let i=0;i<=n*manches;i++){
      p.bilan=[{justes:Array(i)}];
      assert.equal(score(p).gagne,i*5>=3*n*manches);
    }
  }
});

test("Les identifiants sont uniques et les contrôles du jeu existent",()=>{
  const page=source("jeux/en-rang/index.html");
  const ids=[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const file of ["jeu.js","effets.js"]){
    for(const [,id] of source("jeux/en-rang/"+file).matchAll(/(?:\$|texte|visible|envoyer)\("#([a-z][a-z-]+)(?:"| )/g)){
      assert.ok(ids.includes(id),id);
    }
  }
  for(const f of ["index.html","js/accueil.js","js/amis.js","js/groupe.js","classement/index.html","profil/profil.js","css/accueil.css"]){
    assert.ok(source(f).includes('"en-rang"'),f);
  }
});
