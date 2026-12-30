// Partie classée complète (BO5) entre deux bots, avec les vraies règles : offres, rerolls, bonus du vainqueur, cartes cachées pendant les choix.
const S=require("../../jeux/ball-vs-ball/simulation.js"),G=require("./match.js"),fs=require("fs");const{PV,PA,hasard}=G;
const W=JSON.parse(fs.readFileSync(process.env.POIDS||"poids.json")),W2=process.env.POIDS2?JSON.parse(fs.readFileSync(process.env.POIDS2)):null;let AC=W;const w=k=>AC[k]||0,PO=[1,1.35,1.7],TARD=["entrainement","acier","rancune","croissance","moisson","quete","evolution","metamorphose"],TR=["pandore","transmutation","metamorphose","evolution"];
const RG={};PV.forEach((l,r)=>l.forEach(c=>RG[c]=[0,r]));PA.forEach((l,r)=>l.forEach(c=>RG[c]=[1,r]));
const niv=(c,n)=>w("b:"+c)+(n>1?w(`b:${c}+2`):0)+(n>2?w(`b:${c}+3`):0);
// valeur d'une carte pour ma bille. adv : son pouvoir s'il est connu ; pas : mes autres passifs
function valeur(c,n,moi,adv){AC=moi.w2&&W2||W;if(RG[c][0]===0)return .55*niv(c,1)+.3*niv(c,2)+.15*niv(c,3)+(adv&&adv!==c?w(`m:${c}|${adv}`)*2:0);
  let v=niv(c,n)+w(`s:${c}|${moi.c[0]}`)*PO[n-1]+(adv?w(`c:${c}|${adv}`)*PO[n-1]:0);for(let i=1;i<moi.c.length;i++)if(moi.c[i]!==c)v+=w("p:"+[c,moi.c[i]].sort().join("|"));return v}
// passifs sans effet selon le pouvoir : la même liste que bvb_sans_effet (supabase/104)
const PERM=["batte","champ","chaos","toile","epee","oeil","prisonnier"],R8=[...PERM,"parasite"],VAIN={recharge:R8,crescendo:R8,coup_de_jus:R8,deja_pret:R8,echo:PERM,intouchable:PERM,prolonge:[...PERM,"bombe","canon","tourelle","missile","roi","ange"],demesure:["ballon","parasite","eclair","ange"],moisson:["miroir","ballon","trou_noir"],
  opportuniste:["bombe","canon","tourelle","puante","miroir","ballon","epee","oeil","batte","blast","champ","trou_noir","chaos","toile","missile","ange","roi","prisonnier"]};
const inc=(c,l)=>(VAIN[c]||[]).some(p=>l.includes(p))||(c==="geante"&&l.includes("mini"))||(c==="mini"&&l.includes("geante"));
// bot : { sens (1 bon, -1 mauvais), flou (écart type des erreurs), reroll, contre }
const gum=R=>-Math.log(-Math.log(R()*.999998+1e-6));
function choisir(R,b,l){let m=-1e18,k=null;for(const[c,v]of l){const x=b.hasard?R():b.s!==undefined?b.s*v+gum(R):(b.sens??1)*v+(b.flou||0)*gum(R);if(x>m){m=x;k=c}}return k}
function jouer(graine,A,B,opt={}){const R=hasard(graine),rang=()=>{const x=R();return x<.4?0:x<.8?1:2},bots=[A,B],J=[0,1].map(p=>({w2:[A,B][p].w2,c:[],n:[],cu:{},forme:null,s:0,perdu:0}));
  const offre=(t,r,pris)=>{const o=[],T=t?PA:PV,mel=l=>l.map(x=>[R(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);for(const c of[...mel(T[r]),...(r!==1?mel(T[1]):[])]){if(o.length>=3)break;if(o.includes(c)||pris.includes(c)||inc(c,[...o,...pris]))continue;o.push(c)}return o};
  const prendre=(p,t,r,interdits,rerolls,adv)=>{const b=bots[p],j=J[p];let o=offre(t,r,[...j.c,...interdits]);
    for(let k=0;k<rerolls&&(b.reroll||b.s!==undefined);k++){const T=(t?PA:PV)[r].filter(c=>!j.c.includes(c)&&!interdits.includes(c)&&!inc(c,j.c)),vs=T.map(c=>valeur(c,1,j,adv)),m=vs.reduce((a,x)=>a+x,0)/vs.length,e=Math.sqrt(vs.reduce((a,x)=>a+(x-m)**2,0)/vs.length);
      const bonne=Math.max(...o.map(c=>valeur(c,1,j,adv)))<m+.75*e;if(b.s!==undefined?(b.s<=0?R()<.3:R()<Math.max(.3,Math.min(1,b.s/3))&&bonne):b.hasard?R()<.3:R()<(b.reroll===true?1:b.reroll)&&bonne)o=offre(t,r,[...j.c,...o,...interdits]);else break}
    const c=choisir(R,b,o.map(c=>[c,valeur(c,1,j,adv)]));j.c.push(c);j.n.push(1)};
  const ameliorer=(p,passif,adv)=>{const j=J[p],l=j.c.map((c,i)=>[i,c]).filter(([i])=>j.n[i]<3&&(!passif||i));if(!l.length)return;const g=l.map(([i,c])=>[i,i?valeur(c,j.n[i]+1,j,adv)-valeur(c,j.n[i],j,adv):niv(c,j.n[i]+1)-niv(c,j.n[i])]);j.n[choisir(R,bots[p],g)]++};
  const r1=[rang(),rang(),rang()];for(let t=0;t<3;t++)for(const p of[0,1])prendre(p,t?1:0,r1[t],[],1,null);
  let g=-1,durees=[];for(let m=1;m<=5&&J[0].s<3&&J[1].s<3;){
    if(m>1&&g>=0){const connu=[J[1].c[0],J[0].c[0]];const av=J.map(j=>j.perduManche);if(m===2||m===4){const r=rang();for(const p of[0,1])prendre(p,1,r,m>2?TARD:[],p===g?1:2,(bots[p].contre===false||bots[p].s<1)?null:connu[p])}else for(const p of[0,1])ameliorer(p,false,(bots[p].contre===false||bots[p].s<1)?null:connu[p]);
      ameliorer(g,true,(bots[g].contre===false||bots[g].s<1)?null:connu[g])}
    for(const j of J){if(j.tr===m)continue;j.tr=m;j.c.forEach((c,i)=>{if(c==="transmutation"){const l=PA[1].filter(x=>!j.c.includes(x)&&!inc(x,j.c));j.c[i]=l[Math.floor(R()*l.length)]}});
      const deux=x=>{const l=PA[2].filter(c=>!j.c.includes(c)&&!TR.includes(c)&&!x.includes(c));return l[Math.floor(R()*l.length)]};
      if(j.c.includes("pandore"))j.c.forEach((c,i)=>{if(i&&(c==="pandore"||!PA[2].includes(c))){const v=deux([]);if(v)j.c[i]=v}});
      const e=j.c.indexOf("evolution");if(e>0)for(let k=j.n[e];k>0;k--){const l=j.n.map((n,i)=>i&&i!==e&&n<3?i:-1).filter(i=>i>0);if(!l.length)break;j.n[l[Math.floor(R()*l.length)]]++}
      if(j.c.includes("metamorphose"))j.forme=deux(["copieur",j.forme])}
    const depart=p=>{const b=bots[p];if(b.placer)return b.placer(R,p,J,S);const a=R()*Math.PI*2;return{x:p*320+48+R()*224,y:48+R()*544,dx:Math.cos(a),dy:Math.sin(a)}};
    const joueurs=J.map((j,p)=>({place:p,cartes:[...j.c],niveaux:[...j.n],cumuls:{...j.cu},forme:j.forme,depart:depart(p)}));
    const bs=S.creer({joueurs});let n=0;while(n<240*120&&!S.termine(bs)){S.pas(bs);n++}durees.push(n/240);
    g=S.vivant(bs[0])?(S.vivant(bs[1])?-1:0):S.vivant(bs[1])?1:-1;if(opt.note)opt.note({i:graine,m,g,c:J.map(j=>j.c.map((c,i)=>c+j.n[i]))});if(g<0)continue;J[g].s++;const cp=S.compte(bs);
    J.forEach((j,p)=>{for(const c of j.c){if(c==="entrainement"||c==="croissance")j.cu[c]=(j.cu[c]||0)+1;else if(c==="rancune")j.cu[c]=(j.cu[c]||0)+(g!==p?1:0);else if(cp[p][c])j.cu[c]=(j.cu[c]||0)+cp[p][c]}});m++}
  return{g:J[0].s>J[1].s?0:1,s:[J[0].s,J[1].s],J,durees}}
module.exports={jouer,valeur,niv,RG,W};
