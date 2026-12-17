import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chargerRepertoire} from '../repertoire.js';
import {DUREE_TOUR,tempsRestant,actualiserTour,LIGNES,nouvellePartie,jouer,passer,chercherJoueurs,normaliser,correspond,remplitCritere} from '../moteur.js';

const root=path.dirname(fileURLToPath(new URL('../catalogue.json',import.meta.url)));
const catalogue=await chargerRepertoire(JSON.parse(fs.readFileSync(path.join(root,'catalogue.json'),'utf8')),async fichier=>JSON.parse(fs.readFileSync(path.join(root,fichier),'utf8')));
const joueurs=[{id:'a',pseudo:'Vert'},{id:'b',pseudo:'Bleu'}];
const factice={grilles:[{id:1,clubs:['a','b','c'],pays:['fr','fr','fr'],mode:'mix'},{id:2,clubs:['a','b','c'],pays:['fr','fr','fr'],mode:'mix'}]};
const foot=i=>({id:'j'+i,nom:'Footballeur '+i,pays:'fr',clubs:['a','b','c'],criteres:[]});

test('les huit alignements gagnent, pour les deux équipes, une seule fois',()=>{
 for(const ligne of LIGNES)for(const equipe of [0,1]){
  let p=nouvellePartie(factice,joueurs);p.tour=equipe;
  for(let k=0;k<3;k++){p=jouer(p,ligne[k],foot(k));if(k<2)p=passer(p);}
  assert.equal(p.statut,'finie');assert.equal(p.gagnant,equipe);assert.deepEqual(p.ligne,ligne);
  assert.equal(p.scores[equipe],1);assert.equal(p.scores[1-equipe],0);
  assert.throws(()=>jouer(p,8,foot(9)));assert.throws(()=>passer(p));
 }
});
test('une erreur passe la main, sans modifier la case ni l’état précédent',()=>{
 const p=nouvellePartie(factice,joueurs),avant=structuredClone(p);
 const q=jouer(p,0,{...foot(0),pays:'de'});
 assert.deepEqual(p,avant);assert.equal(q.tour,1);assert.equal(q.cases[0],null);
 assert.equal(q.historique[0].valide,false);assert.equal(q.coups,1);
});
test('une case prise, un doublon ou un indice invalide ne consomment pas de tour',()=>{
 const p=jouer(nouvellePartie(factice,joueurs),0,foot(0)),avant=structuredClone(p);
 for(const action of [()=>jouer(p,0,foot(1)),()=>jouer(p,1,foot(0)),()=>jouer(p,-1,foot(1)),()=>jouer(p,9,foot(1)),()=>jouer(p,1,null)])assert.throws(action);
 assert.deepEqual(p,avant);
 const ancien={...p,reglages:{unique:false}};assert.equal(jouer(ancien,1,foot(0)).cases[1].id,'j0');
});
test('deux passes consécutives font match nul, la revanche alterne le départ et conserve les scores',()=>{
 let p=passer(passer(nouvellePartie(factice,joueurs)));assert.equal(p.statut,'finie');assert.equal(p.gagnant,null);
 p.scores=[2,1];const q=nouvellePartie(factice,joueurs,p);
 assert.deepEqual(q.scores,[2,1]);assert.equal(q.numero,2);assert.equal(q.tour,1);
 assert.notEqual(q.grille,p.grille);assert.equal(q.historique.length,0);assert(q.cases.every(c=>c===null));
});
test('les critères sélection, club, entraîneur, championnat et C1 se croisent avec le club de colonne',()=>{
 const j=catalogue.joueurs.find(j=>j.id==='thiago-alcantara');
 for(const c of ['es','club:barca','coach:guardiola','coach:klopp','competition:pl','palmares:ucl'])assert(remplitCritere(j,c),c);
 assert(!remplitCritere(j,'fr'));assert(!remplitCritere(j,'coach:zidane'));
 assert(correspond(j,{clubs:['liverpool'],pays:['coach:guardiola']},0));
 assert(!correspond(j,{clubs:['om'],pays:['coach:guardiola']},0));
});
test('la recherche comprend accents, alias, ligatures et une faute de frappe',()=>{
 assert.equal(normaliser('Ødegaard – œuvre'),'odegaard oeuvre');
 for(const [q,id]of [['mbappe','kylian-mbappe'],['thiagp','thiago-alcantara'],['Zidane','zinedine-zidane']])assert(chercherJoueurs(catalogue.joueurs,q).some(j=>j.id===id),q);
 assert.deepEqual(chercherJoueurs(catalogue.joueurs,'x'),[]);
});
test('les championnats comptent aussi les carrières hors des seize clubs proposés',()=>{
 for(const [id,c]of [['kevin-de-bruyne','competition:seriea'],['olivier-giroud','competition:ligue1'],['n-golo-kante','competition:ligue1'],['patrick-kluivert','competition:pl'],['diego-maradona','competition:seriea'],['jude-bellingham','palmares:ucl']])assert(remplitCritere(catalogue.joueurs.find(j=>j.id===id),c),id);
});
function solvable(lists){
 lists=[...lists].sort((a,b)=>a.length-b.length);const pris=new Set();
 function visite(i){if(i===lists.length)return true;for(const j of lists[i])if(!pris.has(j.id)){pris.add(j.id);if(visite(i+1))return true;pris.delete(j.id);}return false;}
 return visite(0);
}
test('chaque tirage peut remplir ses neuf cases avec neuf joueurs différents',()=>{
 for(const g of catalogue.grilles){
  const lignes=g.pays.map(r=>g.clubs.map(c=>catalogue.joueurs.filter(j=>correspond(j,{clubs:[c],pays:[r]},0))));
  for(let a=0;a<lignes.length-2;a++)for(let b=a+1;b<lignes.length-1;b++)for(let c=b+1;c<lignes.length;c++)assert(solvable([...lignes[a],...lignes[b],...lignes[c]]),'Grille '+g.id);
 }
});
test('les médias référencés existent et les identifiants sont uniques',()=>{
 for(const collection of [catalogue.joueurs,catalogue.criteres,catalogue.clubs,catalogue.grilles])assert.equal(new Set(collection.map(j=>j.id)).size,collection.length);
 for(const c of [...catalogue.joueurs,...catalogue.criteres,...catalogue.clubs,...catalogue.pays])if(c.photo||c.image){const fichier=c.photo||c.image;if(fichier.startsWith('https://'))assert(['thumb.wikimedia.org','upload.wikimedia.org','img.a.transfermarkt.technology','flagcdn.com'].includes(new URL(fichier).hostname),c.id);else assert(fs.existsSync(path.join(root,fichier)),c.id);}
 assert(catalogue.grilles.some(g=>g.mode==='mix'));assert(catalogue.grilles.some(g=>g.mode==='classique'));
});
test('le répertoire dépasse 10 000 joueurs et couvre les exemples Atlético / Espagne',()=>{
 assert(catalogue.joueurs.length>=10000);
 for(const nom of ['Koke','Marcos Llorente']){const j=catalogue.joueurs.find(j=>j.nom===nom&&j.pays==='es');assert(j,nom);assert(correspond(j,{clubs:['atletico'],pays:['es']},0),nom);}
 const marcos=catalogue.joueurs.find(j=>j.nom==='Marcos Llorente');assert(correspond(marcos,{clubs:['real'],pays:['coach:zidane']},0));
 assert(chercherJoueurs(catalogue.joueurs,'ko',16).some(j=>j.nom==='Koke'));
 assert(chercherJoueurs(catalogue.joueurs,'llo',16).some(j=>j.nom==='Marcos Llorente'));
});
test('les anciennes carrières et homonymes restent distincts',()=>{
 const pele=catalogue.joueurs.find(j=>j.nom==='Pelé'&&j.naissance==='1940');assert(pele);assert.equal(pele.pays,'br');
 const jota=catalogue.joueurs.find(j=>j.id==='diogo-jota');assert(!jota.clubs.includes('atletico'));
 const vanDerVaart=catalogue.joueurs.find(j=>j.nom==='Rafael van der Vaart');assert(vanDerVaart.clubs.includes('real'));
 assert(catalogue.joueurs.some(j=>j.nom==='Carles Puyol'&&j.criteres.includes('coach:guardiola')));
});
test('un fichier manquant ou un total incohérent bloque un chargement incomplet',async()=>{
 const source={joueurs:[],repertoire:{version:'test',total:1,fichiers:['repertoire/joueurs-01.json']}};
 await assert.rejects(()=>chargerRepertoire(source,async()=>[]));
 await assert.rejects(()=>chargerRepertoire(source,async()=>{throw Error('Indisponible');}));
});

test('les identités fusionnent les anciens noms sans confondre les homonymes',()=>{
 const tm=catalogue.joueurs.filter(p=>p.tm).map(p=>p.tm);assert.equal(new Set(tm).size,tm.length);
 for(const [id,tmId]of [['alisson-becker',105470],['dani-carvajal',138927],['julio-cesar',22412],['jose-gimenez',250845],['john-obi-mikel',30739]]){
  const j=catalogue.joueurs.find(p=>p.id===id);assert.equal(j.tm,tmId);assert(!catalogue.joueurs.some(p=>p.id==='tm-'+tmId));
 }
 assert.equal(catalogue.joueurs.filter(p=>p.nom==='Hugo Lloris').length,1);
 for(const p of catalogue.joueurs)if(/^[a-z]{2}$/.test(p.pays))assert.equal(new Intl.Locale('und-'+p.pays.toUpperCase()).region,p.pays.toUpperCase(),p.pays);
 const vitinhaOM=catalogue.joueurs.find(p=>p.id==='tm-586853');assert(vitinhaOM.clubs.includes('om'));assert(!vitinhaOM.clubs.includes('psg'));
});

test("30 secondes dès le coup d’envoi, sans réinitialisation à la reprise",()=>{
 const t=1_800_000_000_000,p=nouvellePartie(factice,joueurs,null,{},t);
 assert.equal(DUREE_TOUR,30000);
 assert.equal(tempsRestant(p,t),30000);
 const sauve=JSON.parse(JSON.stringify(p));
 assert.equal(actualiserTour(sauve,t+29999),sauve);
 assert.equal(tempsRestant(sauve,t+29999),1);
 const q=actualiserTour(sauve,t+30000);
 assert.equal(q.tour,1);assert.equal(q.passes,1);assert.equal(q.coups,1);
 assert.equal(q.historique[0].type,"temps");
 assert.equal(tempsRestant(q,t+30000),30000);
 assert.equal(actualiserTour(q,t+30000),q);
 assert.deepEqual(p.cases,q.cases);assert.deepEqual(p.scores,q.scores);
 assert.equal(tempsRestant(actualiserTour({...p,fin_phase:undefined},t),t),30000);
});
test("la limite est stricte et chaque nouveau tour dispose de ses propres 30 secondes",()=>{
 const t=1_800_000_000_000,p=nouvellePartie(factice,joueurs,null,{},t);
 const tard=jouer(p,0,foot(1),t+30000);
 assert.equal(tard.cases[0],null);assert.equal(tard.historique[0].type,"temps");
 const juste=jouer(p,0,foot(1),t+29999);
 assert.equal(juste.cases[0].equipe,0);assert.equal(tempsRestant(juste,t+29999),30000);
 const rate=jouer(tard,1,{...foot(2),pays:"de"},t+40000);
 assert.equal(rate.passes,0);assert.equal(rate.tour,0);assert.equal(tempsRestant(rate,t+40000),30000);
 const passe=passer(rate,t+43000);
 assert.equal(passe.historique[0].type,"passer");assert.equal(tempsRestant(passe,t+43000),30000);
 const nul=actualiserTour(passe,t+73000);
 assert.equal(nul.statut,"finie");assert.equal(nul.fin_phase,null);
 assert.equal(actualiserTour(nul,t+96000),nul);
 const revanche=nouvellePartie(factice,joueurs,nul,{},t+100000);
 assert.equal(tempsRestant(revanche,t+100000),30000);assert.equal(revanche.passes,0);
});
test("deux expirations font nul et une victoire arrête le chrono",()=>{
 const t=1_800_000_000_000;
 let p=nouvellePartie(factice,joueurs,null,{},t);
 const nul=actualiserTour(actualiserTour(p,t+30000),t+60000);
 assert.equal(nul.statut,"finie");assert.equal(nul.coups,2);assert.equal(nul.gagnant,null);
 assert.equal(tempsRestant(nul,t+60000),0);
 for(let i=0;i<3;i++){p=jouer(p,i,foot(i),t+2000*i);if(i<2)p=passer(p,t+2000*i+1000);}
 assert.equal(p.gagnant,0);assert.equal(p.fin_phase,null);assert.equal(actualiserTour(p,t+60000),p);
});
