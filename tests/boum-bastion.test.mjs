// Lancer avec node tests/boum-bastion.test.mjs (Node 22.7+).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  debut, piece, cibleValide, revenu, prevoir, jouer, puissance, tempete, robot
} from "../jeux/boum-bastion/moteur.js";
import { nouveauCode, codeValide } from "../jeux/boum-bastion/duel.js";

function coup(p,t,k=1,bonus=0){
  const res=jouer(p,{j:p.actif,t,k,bonus});
  assert.ok(res,"Coup attendu : "+t+" "+k);
  return res.etat;
}

test("Construction sur appui, ressources immédiates et production au tour suivant",()=>{
  const p=debut();
  assert.equal(cibleValide(p,"vent",6),false);
  assert.equal(cibleValide(p,"vent",1),false);
  const a=coup(p,"vent",3);
  assert.equal(a.camps[0].metal,4);
  assert.equal(p.camps[0].metal,7);
  assert.deepEqual(revenu(a.camps[0]),[4,4]);
  assert.equal(cibleValide(a,"mine",4),false);
  const b=coup(a,"boulet");
  assert.equal(b.actif,1);
  assert.equal(b.construit,false);
  const c=coup(b,"boulet");
  assert.deepEqual([c.camps[0].metal,c.camps[0].energie],[8,8]);
  assert.deepEqual(revenu(coup(c,"mine",4).camps[0]),[6,4]);
});

test("Rejet des actions hors tour, hors plateau, sans ressources ou non prévues",()=>{
  const p=debut();
  for(const a of [null,{}, {j:1,t:"boulet",k:1}, {j:0,t:"vent",k:3,bonus:6},
    {j:0,t:"boulet",k:1,bonus:50}, {j:0,t:"foudre",k:1}, {j:0,t:"soin",k:1},
    {j:0,t:"coeur",k:3}, {j:0,t:"toString",k:1}, {j:0,t:"inconnu",k:1}]){
    assert.equal(jouer(p,a),null);
  }
  for(const k of [-1,1.3,9,"1",null,undefined,NaN])assert.equal(cibleValide(p,"boulet",k),false);
  assert.deepEqual(p,debut());
});

test("Un tir chargé fait tomber le canon avec son rempart et épargne le cristal",()=>{
  const p=coup(debut(),"canon",4);
  assert.equal(puissance(p,"boulet"),26);
  assert.equal(prevoir(p,"boulet",1).vise,2);
  const res=jouer(p,{j:0,t:"boulet",k:1,bonus:6});
  assert.equal(res.effet.chutes,2);
  assert.equal(piece(res.etat.camps[1],1).hp,100);
  assert.equal(piece(res.etat.camps[1],5),undefined);
  assert.equal(puissance(res.etat,"boulet"),14);
  assert.ok(cibleValide(res.etat,"vent",2));
});

test("La foudre traverse les remparts, la bulle protège un seul tir",()=>{
  const p=debut(1);
  p.camps[0].energie=8;
  const a=coup(p,"bulle");
  assert.equal(a.camps[1].energie,0);
  assert.equal(a.actif,1);
  assert.equal(cibleValide(a,"bulle",1),false);
  const b=coup(a,"boulet");
  const c=coup(b,"foudre");
  assert.equal(piece(c.camps[1],1).hp,88);
  assert.equal(piece(c.camps[1],2).hp,30);
  assert.equal(c.camps[1].bulle,false);
  assert.equal(c.camps[0].energie,1);
  assert.equal(prevoir(coup(c,"boulet"),"foudre",1).degats,27);
});

test("Lance-missiles obligatoire, dégâts de zone limités aux voisins exposés",()=>{
  const p=debut();
  p.camps[0].energie=7;
  assert.equal(cibleValide(p,"salve",1),false);
  const a=coup(p,"fusee",4);
  assert.deepEqual(prevoir(a,"salve",1).impacts,[{k:2,degats:28},{k:5,degats:14}]);
  const b=coup(a,"salve");
  assert.equal(piece(b.camps[1],1).hp,100);
  assert.equal(piece(b.camps[1],5).hp,8);
  assert.equal(b.camps[0].energie,1);
});

test("Réparation plafonnée et utilisable une seule fois",()=>{
  const p=coup(debut(),"boulet");
  assert.equal(piece(p.camps[1],2).hp,10);
  const q=coup(p,"soin",2);
  assert.equal(piece(q.camps[1],2).hp,30);
  assert.equal(cibleValide(q,"soin",2),false);
  const r=debut();
  piece(r.camps[0],1).hp=98;
  assert.equal(piece(coup(r,"soin").camps[0],1).hp,100);
});

test("Tempête à partir du neuvième tour et arrêt immédiat après la victoire",()=>{
  const p=debut();
  p.tour=16;
  assert.equal(tempete(p),0);
  p.tour=17;
  assert.equal(tempete(p),5);
  p.camps[0].energie=10;
  piece(p.camps[1],1).hp=32;
  const fin=coup(p,"foudre");
  assert.equal(fin.gagnant,0);
  assert.equal(piece(fin.camps[1],1).hp,0);
  assert.equal(jouer(fin,{j:0,t:"boulet",k:1}),null);
});

test("Le bot à court d’énergie ne se bloque pas en essayant de se protéger",()=>{
  const p=debut(1);
  p.construit=true;
  p.camps[1].energie=3;
  piece(p.camps[1],1).hp=20;
  const a=robot(p,()=>0);
  assert.equal(a.t,"boulet");
  assert.equal(jouer(p,a).etat.actif,0);
});

test("Cent duels complets, trois actions maximum par joueur et rejeu identique",()=>{
  let seed=1209;
  const hasard=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let n=0;n<100;n++){
    let p=debut(n%2), coups=[],nb=0;
    while(p.gagnant===null&&coups.length<240){
      const a=robot(p,hasard),res=jouer(p,a);
      assert.ok(res);
      assert.ok(++nb<=3);
      if(res.etat.actif!==p.actif)nb=0;
      coups.push(a);
      p=res.etat;
    }
    assert.notEqual(p.gagnant,null);
    const replay=coups.reduce((q,a)=>jouer(q,JSON.parse(JSON.stringify(a))).etat,debut(n%2));
    assert.deepEqual(p,replay);
  }
});

test("Codes de duel et présence du jeu dans le catalogue",()=>{
  for(let i=0;i<100;i++)assert.ok(codeValide(nouveauCode()));
  for(const c of ["","AAAAAAAAA","12345678","I0000000",null])assert.equal(codeValide(c),false);
  const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const accueil=source("index.html");
  assert.equal(accueil.match(/data-jeu="boum-bastion"/g)?.length,1);
  assert.match(accueil,/"boum-bastion":\s*\{ nom: "Dernier Rempart"/);
  assert.ok(accueil.includes('href="jeux/dernier-rempart/"'));
  const html=source("jeux/dernier-rempart/index.html");
  assert.ok(html.includes('<title>Dernier Rempart · Bouffons Games</title>'));
  assert.ok(html.includes('aria-label="Dernier Rempart"'));
  assert.ok(html.includes('<span>DERNIER</span><strong>REMPART</strong>'));
  const anciennePage=source("jeux/boum-bastion/index.html");
  assert.match(anciennePage,/\.\.\/dernier-rempart\//);
  assert.match(anciennePage,/location\.hash/);
  assert.match(source("jeux/boum-bastion/jeu.js"),/share\(\{title:"Dernier Rempart"/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const [,id] of source("jeux/boum-bastion/jeu.js").matchAll(/\$\("#([a-zA-Z]+)"\)/g)){
    assert.ok(ids.includes(id),id+" absent du jeu");
  }
});
