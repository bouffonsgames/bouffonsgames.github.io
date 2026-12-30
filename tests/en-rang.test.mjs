// node --test tests/en-rang.test.mjs (Node 22.7+)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { themes } from "../jeux/en-rang/themes.js";
import { exemples, enonce, placer, score, entrainement, etape, peutBouger, peutEcrire } from "../jeux/en-rang/moteur.js";

import { hauteursCartes, decalagePourVoir, vitesseBord, pasDuBalayage } from "../jeux/en-rang/mobile.js";

const source = path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("200 questions complètes et uniques, index identiques au tirage SQL",()=>{
  const questions=new Set();
  const sql=source("supabase/20261216204221_en_rang_salon_notes_privees.sql");
  const taille=JSON.parse(sql.match(/select '(\{"lol":.*?\})'::jsonb/)[1]);
  assert.equal(themes.length,15);
  for (const t of themes) {
    assert.equal(taille[t.id],t.questions.length);
    t.questions.forEach(([q,b,h],i)=>{
      assert.ok(q.endsWith(" ?") && b && h && b!==h);
      assert.ok(q.length<=40,"Question trop longue pour mobile • "+q);
      assert.ok(b.length<=20 && h.length<=20,"Bornes trop longues • "+q);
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
  for(let i=0;i<exemples.length;i++){
    const d=entrainement(i);
    assert.equal(d.p.resultat,null);
    assert.equal(d.p.statut,"indices");
    assert.ok(peutEcrire(d.p,"moi"));
    d.agir("indice",{texte:"Mon indice"});
    assert.equal(peutEcrire(d.p,"moi"),false);
    for(const [index,cible] of ["a","b","c"].entries()) {
      assert.equal(etape(d.p).actif,cible);
      assert.equal(Object.keys(d.p.indices).length,index+1);
      const avant=[...d.p.ordre];
      d.agir("bouger",{cible:"moi",place:1});
      d.agir("bouger",{cible,place:0});
      d.agir("indice",{texte:"Mon 2e indice"});
      assert.equal(d.p.indices.moi,"Mon indice");
      assert.deepEqual(d.p.ordre,avant);
      d.agir("partenaire");
      const prochain=etape(d.p).actif;
      assert.notEqual(prochain,cible);
      d.agir("bouger",{cible,place:index+2});
      assert.deepEqual(d.p.ordre,avant);
      d.agir("bouger",{cible,place:0});
      assert.equal(d.p.ordre[0],cible);
      assert.equal(etape(d.p).actif,prochain);
    }
    assert.equal(d.p.statut,"placement");
    const avant=[...d.p.ordre];
    d.agir("bouger",{cible:"moi",place:0});
    assert.deepEqual(d.p.ordre,avant);
    // Déduire l’ordre des indices fictifs sans lire le tirage avant la révélation.
    const notes=Object.fromEntries(["a","b","c"].map(id=>[id,50*(exemples[i].slice(1).indexOf(d.p.indices[id]))]));
    assert.deepEqual(Object.values(notes).sort((a,b)=>a-b), [0,50,100]);
    for (const cible of ["a","b","c"].sort((x,y)=>notes[x]-notes[y])) {
      if (notes[cible]>d.note) d.agir("bouger",{cible,place:0});
    }
    for (const cible of ["a","b","c"].sort((x,y)=>notes[y]-notes[x])) {
      if (notes[cible]<d.note) d.agir("bouger",{cible,place:3});
    }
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
  for(const file of ["jeu.js","effets.js","mobile.js"]){
    for(const [,id] of source("jeux/en-rang/"+file).matchAll(/(?:\$|texte|visible|envoyer)\("#([a-z][a-z-]+)(?:"| )/g)){
      assert.ok(ids.includes(id),id);
    }
  }
  for(const f of ["index.html","js/accueil.js","js/amis.js","js/groupe.js","classement/index.html","profil/profil.js","css/accueil.css"]){
    assert.ok(source(f).includes('"en-rang"'),f);
  }
});

test("Seul l’auteur écrit, les autres classent, le pion personnel reste verrouillé",()=>{
  for (let n=3;n<=8;n++) {
    const ordre=Array.from({length:n},(_,i)=>String(i));
    const p={ordre,statut:"indices",file_indices:[...ordre],indices:{}};
    for (const [k,id] of ordre.entries()) {
      assert.deepEqual(ordre.filter(m=>peutEcrire(p,m)),[id]);
      assert.equal(etape(p).nbPlaces,k);
      for (const m of ordre) {
        const cibles=k<2?[]:ordre.slice(0,k).filter(c=>c!==m);
        assert.deepEqual(ordre.filter(c=>peutBouger(p,m,c)),cibles);
      }
      p.indices[id]="Mot";
      p.file_indices.shift();
      if (!p.file_indices.length) p.statut="placement";
      assert.equal(etape(p).nbPlaces,k+1);
      assert.equal(peutEcrire(p,id),false);
    }
    for (const m of ordre) {
      assert.deepEqual(ordre.filter(c=>peutBouger(p,m,c)),ordre.filter(c=>c!==m));
      assert.ok(!peutEcrire(p,m));
    }
    p.statut="revelation";
    for (const m of ordre) assert.ok(!ordre.some(c=>peutBouger(p,m,c)));
  }
});

test("Un essai jouable par thème et un premier tour de foot",()=>{
  assert.equal(enonce("foot:0").question,"Un attaquant à son prime ?");
  assert.deepEqual(exemples[0],["foot:0","Mitroglou","Morata","Messi"]);
  assert.deepEqual(new Set(exemples.map(([cle])=>enonce(cle).famille.id)),new Set(themes.map(t=>t.id)));
  for (const [i, [cle,...mots]] of exemples.entries()) {
    assert.equal(new Set(mots).size,3);
    assert.ok(mots.every(m=>m.length && m.length<=20));
    assert.equal(entrainement(i).p.question,cle);
  }
  assert.equal(entrainement(exemples.length).p.question,"foot:0");
  assert.doesNotMatch(themes.flatMap(t=>t.questions.map(([q])=>q)).join(" "),/préféré|meilleur (?:joueur|film|jeu)\b/i);
});

test("Le salon et le jeu n’affichent plus de limite de temps",()=>{
  const html=source("jeux/en-rang/index.html");
  assert.doesNotMatch(html,/role="timer"|id="(?:secondes|chrono|horloge)"|fin du chrono/i);
  assert.match(html,/0 à 100/);
  const jeu=source("jeux/en-rang/jeu.js");
  assert.doesNotMatch(jeu,/fin_phase|Temps écoulé|!data\?\.note|!note\b/);
});

test("Mobile · un balayage horizontal change de thème, un tap ou un défilement ne le change pas",()=>{
  for (const w of [180,240,350,460]) {
    assert.equal(pasDuBalayage(5,2,w),0);
    assert.equal(pasDuBalayage(-100,150,w),0);
    assert.equal(pasDuBalayage(-95,8,w),1);
    assert.equal(pasDuBalayage(90,-10,w),-1);
  }
});

test("Mobile · les grandes réponses disposent de la hauteur nécessaire sans étirer les autres",()=>{
  assert.deepEqual(hauteursCartes([48,48,90,48],240),[50,50,90,50]);
  assert.deepEqual(hauteursCartes([50,50,50,50,50,50,67,50],420),[50,50,50,50,51,51,67,51]);
  for(let n=3;n<=8;n++) {
    const mini=Array.from({length:n},(_,i)=>[48,60,74,51,52][i%5]);
    const total=mini.reduce((a,b)=>a+b,0);
    for(let disponible=100;disponible<950;disponible+=13){
      const h=hauteursCartes(mini,disponible);
      assert.equal(h.length,n);
      assert.ok(h.every((val,i)=>Number.isInteger(val) && val>=mini[i]));
      assert.equal(h.reduce((a,b)=>a+b,0),Math.max(total,Math.min(disponible,n*125)));
    }
  }
});

test("Mobile · suivre un joueur jusqu’au bord de l’écran avec le doigt ou les flèches",()=>{
  assert.equal(vitesseBord(180,100,360),0);
  assert.ok(vitesseBord(110,100,360)<0);
  assert.ok(vitesseBord(355,100,360)>0);
  assert.equal(vitesseBord(500,100,360),12);
  assert.equal(decalagePourVoir(400,61,320,0),141);
  assert.equal(decalagePourVoir(245,55,320,141),141);
  assert.equal(decalagePourVoir(0,51,320,141),0);
});

test("Mobile · les volets du salon partagent le même sélecteur de thèmes et le même départ",()=>{
  const html=source("jeux/en-rang/index.html");
  assert.match(html,/id="onglet-themes"[^>]*aria-controls="panneau-themes"/);
  assert.match(html,/id="onglet-joueurs"[^>]*aria-controls="equipe"/);
  assert.match(html,/id="defilement"><div id="plateau"/);
  assert.match(html,/viewport-fit=cover/);
  assert.doesNotMatch(html,/user-scalable=no|maximum-scale=1/);
  for (const id of ["lancer","themes","valider","secret","indice","solution"]) {
    assert.equal(html.split('id="'+id+'"').length,2);
  }
});
