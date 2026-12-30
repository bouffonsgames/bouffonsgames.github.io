// Le plateau est décrit depuis l'arrière de chaque île. La vue reflète le camp corail.
export const plan={
  coeur:{nom:"Cristal",pv:100},
  mine:{nom:"Mine",pv:24,prix:4,info:"+2 métal par tour."},
  vent:{nom:"Éolienne",pv:16,prix:3,info:"+3 énergie par tour."},
  mur:{nom:"Rempart",pv:30,prix:5,info:"Intercepte les tirs sur ton cristal."},
  canon:{nom:"Canon",pv:22,prix:6,info:"+6 dégâts par boulet."},
  fusee:{nom:"Missiles",pv:22,prix:7,info:"Débloque la salve explosive."},
  soin:{nom:"Réparer",prix:3,info:"Rend 20 PV, ou 10 au cristal."},
  boulet:{nom:"Boulet",energie:0,info:"Un tir renforcé par tes canons."},
  salve:{nom:"Salve",energie:6,info:"Touche aussi les cases voisines."},
  foudre:{nom:"Foudre",energie:8,info:"Ignore les remparts."},
  bulle:{nom:"Bulle",energie:4,info:"Absorbe 15 dégâts sur la prochaine attaque."}
};
export const ouvrages=["vent","mine","mur","canon","fusee","soin"];
export const tirs=["boulet","salve","foudre"];
const bloc=type=>({type,hp:plan[type].pv});
const camp=()=>({metal:7,energie:4,bulle:false,piles:[[bloc("mine")],[bloc("coeur")],[bloc("mur"),bloc("canon")]]});
export const debut=(premier=0)=>({camps:[camp(),camp()],actif:premier,tour:1,construit:false,gagnant:null});
export const piece=(c,k)=>c.piles[k%3]?.[Math.floor(k/3)];
export const cases=()=>[0,1,2,3,4,5,6,7,8];
export const localiser=(c,t)=>cases().filter(k=>piece(c,k)?.type===t);
export const revenu=c=>[2+2*localiser(c,"mine").length,1+3*localiser(c,"vent").length];
export const manche=p=>Math.ceil(p.tour/2);
export const tempete=p=>Math.max(0,manche(p)-8)*5;
export function puissance(p,t) {
  const n=localiser(p.camps[p.actif],"canon").length;
  return (t==="boulet"?14+n*6:t==="salve"?28:27)+tempete(p);
}
export function interdit(p,t){
  const c=p.camps[p.actif],d=plan[t];
  if(p.gagnant!==null) return "Duel terminé.";
  if(ouvrages.includes(t)){
    if(p.construit) return "Tu as déjà construit ce tour.";
    if(c.metal<d.prix) return "Il te manque "+(d.prix-c.metal)+" de métal.";
    if(t==="soin"){
      if(c.piles.flat().every(b=>b.hp===plan[b.type].pv))return "Tout est en bon état.";
    }else{
      if(c.piles.every(a=>a.length===3))return "Plus de place sur ton île.";
      if(t==="fusee" && localiser(c,t).length)return "Tu as déjà un lance-missiles.";
    }
  }else if(tirs.includes(t)||t==="bulle"){
    if(t==="salve"&&!localiser(c,"fusee").length)return "Construis d’abord un lance-missiles.";
    if(t==="bulle"&&c.bulle)return "Ta bulle est déjà active.";
    if(c.energie<d.energie)return "Il te manque "+(d.energie-c.energie)+" d’énergie.";
  }else return "Action inconnue.";
  return "";
}

export function cibleValide(p,t,k) {
  if(!Number.isInteger(k)||k<0||k>8||interdit(p,t))return false;
  const c=p.camps[p.actif];
  if(t==="bulle")return k===1;
  if(tirs.includes(t))return !!piece(p.camps[1-p.actif],k);
  if(t==="soin"){const b=piece(c,k);return !!b&&b.hp<plan[b.type].pv;}
  return c.piles[k%3].length===Math.floor(k/3);
}

// Un coup au pied d'une pile fait tomber ce qu'elle porte. Pas de dégâts cachés sur le cristal.
export function prevoir(p,t,k,bonus=0){
  const adv=p.camps[1-p.actif],murs=localiser(adv,"mur");
  const vise=k===1&&t!=="foudre"&&murs.length?murs[0]:k;
  const brut=puissance(p,t)+bonus, degats=Math.max(0,brut-(adv.bulle?15:0));
  const impacts=[{k:vise,degats}];
  if(t==="salve"){
    for(const i of cases()){
      if(!piece(adv,i)||Math.abs(i%3-vise%3)+Math.abs(Math.floor(i/3)-Math.floor(vise/3))!==1)continue;
      if(i===1&&murs.length)continue;
      impacts.push({k:i,degats:adv.bulle?0:14});
    }
  }
  return {vise,degats,impacts,intercepte:k!==vise,bloque:adv.bulle};
}

// La même fonction valide les actions du bot, de l'écran partagé et du salon en ligne.
export function jouer(p,a){
  if(!a || a.j!==p.actif || !cibleValide(p,a.t,a.k))return null;
  const {t,k}=a, bonus=a.bonus??0;
  if(![0,6].includes(bonus)|| (bonus && !tirs.includes(t)))return null;
  const q=structuredClone(p),c=q.camps[q.actif],ad=q.camps[1-q.actif],d=plan[t];
  let effet={t,k,j:p.actif};
  if(t==="bulle"){c.energie-=d.energie;c.bulle=true;}
  else if(ouvrages.includes(t)){
    c.metal-=d.prix;q.construit=true;
    if(t==="soin"){
      const b=piece(c,k);
      effet.soin=Math.min(b.type==="coeur"?10:20,plan[b.type].pv-b.hp);
      b.hp+=effet.soin;
    }else c.piles[k%3].push(bloc(t));
  }else{
    const resultat=prevoir(p,t,k,bonus);
    const avant=ad.piles.flat().length;
    ad.bulle=false;c.energie-=d.energie;
    for(const hit of resultat.impacts){
      const b=piece(ad,hit.k);
      if(!b)continue;
      b.hp=Math.max(0,b.hp-hit.degats);
      if(b.hp===0){
        if(b.type==="coeur")q.gagnant=q.actif;
        else ad.piles[hit.k%3].splice(Math.floor(hit.k/3));
      }
    }
    effet={...effet,...resultat,bonus,chutes:avant-ad.piles.flat().length};
    if(q.gagnant===null){
      q.actif=1-q.actif;q.tour++;q.construit=false;
      const [m,e]=revenu(ad);
      ad.metal=Math.min(30,ad.metal+m);ad.energie=Math.min(20,ad.energie+e);
    }
  }
  return {etat:q,effet};
}

export function robot(p,hasard=Math.random){
  const j=p.actif,c=p.camps[j],r=p.camps[1-j], coeur=piece(c,1);
  const a=(t,k)=>({t,k,j});
  const essai=(t,k)=>cibleValide(p,t,k)?a(t,k):null;
  const construire=t=>{
    const col={vent:[0,1,2],mine:[0,1,2],mur:[2,0,1],canon:[1,2,0],fusee:[1,0,2]}[t];
    for(const i of col){const cmd=essai(t,3*c.piles[i].length+i);if(cmd)return cmd;}
  };
  if(!p.construit){
    let cmd;
    if(manche(p)===1)cmd=construire("vent");
    if(!cmd && !localiser(c,"mur").length && (coeur.hp<65||hasard()<.28))cmd=construire("mur");
    if(!cmd && !localiser(c,"canon").length)cmd=construire("canon");
    if(!cmd && manche(p)<4 && localiser(c,"mine").length<2)cmd=construire("mine");
    if(!cmd && !localiser(c,"vent").length)cmd=construire("vent");
    if(!cmd && hasard()<.62)cmd=construire(hasard()<.55?"canon":"fusee");
    if(!cmd && coeur.hp<=55 && hasard()<.37)cmd=essai("soin",1);
    if(cmd)return cmd;
  }
  if(essai("bulle",1) && (c.energie>=12||coeur.hp<=40&&c.energie<8) && hasard()<.77)return a("bulle",1);
  if(essai("foudre",1) && (piece(r,1).hp<=27+tempete(p)||localiser(r,"mur").length&&hasard()<.72))return a("foudre",1);
  if(essai("salve",1))return a("salve",1);
  if(manche(p)<=5 && hasard()<.3 && piece(r,0) && r.piles[0].length>1)return a("boulet",0);
  return a("boulet",1);
}
