// Parties complètes en 1 contre 1 (5 manches toujours jouées), avec les vraies règles de draft : une ligne JSON par combat.
const D=process.env.SIM||require("path").join(__dirname,"../../jeux/ball-vs-ball/simulation.js"),S=require(D);
const PV=[["bombe","ballon","canon","epee","tourelle","oeil","puante","parasite","miroir","pics"],["batte","feu","glace","blast","champ","trou_noir","chaos","eclair","toile","missile","portail","roulette"],["ange","chrono","roi","samourai","prisonnier","joker"]];
const PA=[["epines","turbo","mini","gros_coeur","regen","lourde","stabilisateur","sang_froid","glu","premier_sang","depart_canon","reveil","achevement","tueur_geants","opportuniste","sursaut","evasion","repousseur","mur_douillet","deja_pret","entrainement","acier","rancune","collection","transmutation"],
["vampire","carapace","rage","geante","rebond","riposte","critique","recharge","insaisissable","bulle","puissance","trois_chocs","coup_de_jus","brise_armure","retrecisseur","neige","elan","pacte","douleur","croissance","moisson","quete","aimant"],
["echo","dernier_souffle","demesure","crescendo","prolonge","forme_finale","poupee","intouchable","copieur","evolution","metamorphose","pandore"]];
const TARD=["entrainement","acier","rancune","croissance","moisson","quete","evolution","metamorphose"],TR=["pandore","transmutation","metamorphose","evolution"];
function hasard(g){let x=g>>>0;return()=>{x=(x+0x6D2B79F5)>>>0;let z=x;z=Math.imul(z^(z>>>15),z|1);z^=z+Math.imul(z^(z>>>7),z|61);return((z^(z>>>14))>>>0)/4294967296}}
const inc=(c,l)=>(c==="geante"&&l.includes("mini"))||(c==="mini"&&l.includes("geante"));
function partie(graine){const R=hasard(graine),pris=(l)=>l[Math.floor(R()*l.length)],rang=()=>{const x=R();return x<.4?0:x<.8?1:2};
  const passif=(r,c,interdits=[])=>pris(PA[r].filter(x=>!c.includes(x)&&!inc(x,c)&&!interdits.includes(x)));
  const rp=rang(),J=[0,1].map(()=>({c:[pris(PV[rp])],n:[1],cu:{},forme:null})),out=[];
  for(let k=0;k<2;k++){const r=rang();for(const j of J){j.c.push(passif(r,j.c));j.n.push(1)}}
  const choisis=J.map(j=>[...j.c]);let s=[0,0],bo=-1;
  for(let m=1;m<=5;m++){
    if(m===2||m===4){const r=rang();for(const j of J){j.c.push(passif(r,j.c,m>2?TARD:[]));j.n.push(1)}}
    if(m===3||m===5)for(const j of J){const l=j.n.map((n,i)=>n<3?i:-1).filter(i=>i>=0);if(l.length)j.n[pris(l)]++}
    for(const j of J){
      j.c.forEach((c,i)=>{if(c==="transmutation")j.c[i]=passif(1,j.c,TR)});
      if(j.c.includes("pandore"))j.c.forEach((c,i)=>{if(i&&(c==="pandore"||!PA[2].includes(c))){const v=passif(2,j.c,TR);if(v)j.c[i]=v}});
      const e=j.c.indexOf("evolution");if(e>0)for(let k=j.n[e];k>0;k--){const l=j.n.map((n,i)=>i&&i!==e&&n<3?i:-1).filter(i=>i>0);if(!l.length)break;j.n[pris(l)]++}
      if(j.c.includes("metamorphose"))j.forme=passif(2,j.c,[...TR,"copieur",j.forme]);
    }
    const joueurs=J.map((j,p)=>{const a=R()*Math.PI*2;return{place:p,cartes:[...j.c],niveaux:[...j.n],cumuls:{...j.cu},forme:j.forme,depart:{x:+(p*320+48+R()*224).toFixed(1),y:+(48+R()*544).toFixed(1),dx:+Math.cos(a).toFixed(6),dy:+Math.sin(a).toFixed(6)}}});
    const bs=S.creer({joueurs});let n=0;while(n<240*120&&!S.termine(bs)){S.pas(bs);n++}
    const g=S.vivant(bs[0])?(S.vivant(bs[1])?-1:0):1,cp=S.compte(bs);
    out.push({m,g,s:+(n/240).toFixed(1),c:J.map(j=>j.c.map((c,i)=>c+j.n[i])),f:J.map(j=>j.c.includes("metamorphose")?j.forme:null),pv:bs.map(b=>Math.max(0,+b.pv.toFixed(1))),d:bs.stats.map(x=>[Math.round(x.inflige),x.chocs]),cu:J.map(j=>({...j.cu})),...(m===1?{ch:choisis}:{})});
    if(g>=0&&bo<0&&++s[g]===3)bo=g;
    J.forEach((j,p)=>{for(const c of j.c){if(c==="entrainement"||c==="croissance")j.cu[c]=(j.cu[c]||0)+1;else if(c==="rancune")j.cu[c]=(j.cu[c]||0)+(g!==p?1:0);else if(cp[p][c])j.cu[c]=(j.cu[c]||0)+cp[p][c]}});
  }
  out[0].bo=bo;out[0].sc=s;return out}
module.exports={partie,PV,PA,hasard};
if(require.main===module){const fs=require("fs"),[deb,nb,fichier]=process.argv.slice(2);const f=fs.openSync(fichier,"a");let t=[];for(let i=0;i<+nb;i++){t.push(...partie(+deb+i*7919).map(x=>JSON.stringify({i:+deb+i*7919,...x})));if(t.length>=250){fs.writeSync(f,t.join("\n")+"\n");t=[]}}if(t.length)fs.writeSync(f,t.join("\n")+"\n")}
