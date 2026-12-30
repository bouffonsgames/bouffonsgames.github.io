import {plan,ouvrages,tirs,manche,tempete,debut,piece,cases,revenu,localiser,interdit,cibleValide,prevoir,jouer,robot} from "./moteur.js?v=1";
import {salon,nouveauCode,codeValide} from "./duel.js?v=1";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const svg=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const lib=(s,t)=>$(s).textContent=t;
const couleurs=["Azur","Corail"];
const noms={bot:["Toi","Pistache"],local:couleurs,net:couleurs};
const moins=matchMedia("(prefers-reduced-motion: reduce)");
let p,mode,local=0,reseau=null,parti=false,serie=0,choix="vent",k=null,tir=false;
let occupe=false,attente=false,message="",alerte="",timerAlerte,charge,animCharge,sonActif=true,contexte;
const camp=()=>p.camps[p.actif],adverse=()=>p.camps[1-p.actif];
const monTour=()=>mode==="local"||local===p.actif;
const peutJouer=()=>p&&p.gagnant===null&&monTour()&&!occupe&&!attente&&!parti;
const nom=j=>mode==="net"?(j===local?"Toi":"Adversaire"):noms[mode][j];
const icone=t=>'<i aria-hidden="true" class="pic '+t+'">'+(t==="vent"?'<i class="mat"></i><i class="rotor"><i></i><i></i><i></i></i>':t==="bulle"?"":t==="foudre"?svg("energie"):"")+'</i>';
const image=(t)=>icone(t==="salve"?"fusee":t);
const cout=t=>plan[t].prix!=null?svg("metal")+plan[t].prix:plan[t].energie?svg("energie")+plan[t].energie:"Gratuit";
const temps=ms=>new Promise(r=>setTimeout(r,ms));
function info(texte) {
  alerte=texte;clearTimeout(timerAlerte);bandeau();
  timerAlerte=setTimeout(()=>{alerte="";if(p)bandeau()},2600);
}

// Bruitages de ressort, de tir et de choc. Aucun son n'est lancé avant un geste.
function son(type){
  if(!sonActif||!contexte||document.hidden)return;
  const c=contexte, now=c.currentTime, gain=c.createGain(), fort=type==="tir"||type==="impact";
  const longueur=fort ? .35 : .115;
  gain.connect(c.destination);
  gain.gain.setValueAtTime(fort ? .21 : .07,now);gain.gain.exponentialRampToValueAtTime(.001,now+longueur);
  if(fort){
    const bruit=c.createBuffer(1,Math.floor(c.sampleRate*longueur),c.sampleRate),d=bruit.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const source=c.createBufferSource(),filtre=c.createBiquadFilter();source.buffer=bruit;
    filtre.type="lowpass";filtre.frequency.value=type==="tir"?1150:520;
    source.connect(filtre).connect(gain);source.start();
  }
  const o=c.createOscillator();o.type="sine";o.frequency.value=fort?170:type==="pose"?265:630;
  o.frequency.exponentialRampToValueAtTime(fort?30:type==="pose"?550:390,now+longueur);
  o.connect(gain);o.start();o.stop(now+longueur);
}
document.addEventListener("pointerdown",()=>{try{contexte??=new AudioContext();if(contexte.state==="suspended")contexte.resume().catch(()=>{});}catch{}},{passive:true});
$("#son").onclick=()=>{sonActif=!sonActif;$("#son").innerHTML=svg(sonActif?"speaker":"off");$("#son").setAttribute("aria-pressed",sonActif);son("clic")};
$("#aide").onclick=()=>$("#regles").showModal();
$$("[data-close]").forEach(b=>b.onclick=()=>b.closest("dialog").close());
$$("[data-menu]").forEach(b=>b.onclick=menu);
$("#retour").onclick=e=>{if(p){e.preventDefault();$("#quitter").showModal()}};
$("#fin").oncancel=e=>e.preventDefault();

function demarrer(m,l=0,premier=0){
  serie++;mode=m;local=l;p=debut(premier);
  occupe=attente=parti=false;message=alerte="";arreterCharge();
  $$("dialog[open]").forEach(d=>d.close());
  $("#effets").replaceChildren();
  $("#accueil").hidden=true;$("#jeu").hidden=$("#statut").hidden=false;
  document.body.classList.add("partie");
  $("#retour").setAttribute("aria-label","Quitter la partie");
  lib("#mode",m==="net"?"En ligne":m==="bot"?"Solo":"Duel local");
  tourSuivant();
}
function menu(){
  serie++;arreterCharge();p=null;mode=null;alerte=message="";
  fermerReseau();$$("dialog[open]").forEach(d=>d.close());
  $("#accueil").hidden=false;$("#jeu").hidden=$("#statut").hidden=true;
  document.body.classList.remove("partie");$("#retour").removeAttribute("aria-label");
}
$("#solo").onclick=()=>demarrer("bot");
$("#local").onclick=()=>demarrer("local");
$("#rejouer").onclick=()=>{
  if(parti){menu();accueilDuel();return;}
  if(mode==="net"){$("#rejouer").disabled=true;lib("#rejouer","En attente de ton ami…");reseau.encore();}
  else demarrer(mode,0,mode==="local"?(p.gagnant===1?0:1):0);
};
function tourSuivant(){
  tir=false;choix="vent";k=null;alerte="";
  if(p.gagnant!==null){afficher();finir();return;}
  if(monTour()){
    const premier=ouvrages.find(t=>!interdit(p,t));
    if(premier)choix=premier;
    else{tir=true;choix="boulet";k=1;}
  }
  afficher();
  if(mode==="bot"&&!monTour())automate(serie);
}
function finir(){
  const g=p.gagnant;
  const vainqueur=mode==="local"?couleurs[g]+" gagne !":g===local?"Victoire !":"Défaite…";
  $("#medaille").innerHTML=icone("coeur");
  lib("#titreFin",vainqueur);
  lib("#score","Cristal "+couleurs[1-g]+" détruit au tour "+manche(p)+". "+piece(p.camps[g],1).hp+" PV restants côté "+couleurs[g]+".");
  $("#rejouer").disabled=false;lib("#rejouer",mode==="net"?"Demander la revanche":"Rejouer");
  if(!$("#fin").open)$("#fin").showModal();
}
async function automate(s){
  for(let i=0;i<3;i++){
    await temps(i===0?1050:850);
    if(serie!==s||!p||monTour()||p.gagnant!==null)return;
    const a=robot(p);
    if(tirs.includes(a.t)){
      choix=a.t;k=a.k;tir=true;afficher();await temps(680);
      if(serie!==s)return;
    }
    await transition(p,jouer(p,a),s);
  }
}
function envoyer(bonus=0){
  if(!peutJouer()||!cibleValide(p,choix,k))return;
  const action={j:p.actif,t:choix,k,bonus};
  if(mode==="net"){
    attente=true;
    if(!reseau.jouer(action)){attente=false;info("Connexion en cours…");}
    return;
  }
  transition(p,jouer(p,action),serie);
}

const caseEl=(j,i)=>$('.ile[data-j="'+j+'"] [data-case="'+i+'"]');
const origine=(j,t)=>localiser(p.camps[j],t==="salve"?"fusee":"canon").at(-1)??1;
function milieu(el){
  const cadre=$("#terrain").getBoundingClientRect(),r=el.getBoundingClientRect();
  return {x:r.x+r.width/2-cadre.x,y:r.y+r.height/2-cadre.y};
}
function arc(j,t,i){
  const a=milieu(caseEl(j,origine(j,t))),b=milieu(caseEl(1-j,i));
  const sommet=Math.max(-Math.min(a.y,b.y)*.65,Math.min(a.y,b.y)-$("#terrain").clientHeight*.66);
  const x=(a.x+b.x)/2;
  return {a,b,sommet,x,d:"M"+a.x+" "+a.y+"Q"+x+" "+sommet+" "+b.x+" "+b.y};
}
function visee(){
  const on=p&&p.gagnant===null&&tir&&tirs.includes(choix)&&k!==null&&cibleValide(p,choix,k);
  $("#visee").style.display=on?"":"none";
  if(on){
    const i=prevoir(p,choix,k).vise;
    const l=arc(p.actif,choix,i);
    $$("#visee path").forEach(el=>el.setAttribute("d",choix==="foudre"?"M"+l.b.x+" 0V"+l.b.y:l.d));
  }
}
new ResizeObserver(visee).observe($("#terrain"));
function flottant(cl,x,y){
  const el=document.createElement("span");el.className=cl;
  el.style.left=x+"px";el.style.top=y+"px";$("#effets").append(el);return el;
}
function saut(el,style,duree=460){
  if(moins.matches){el.remove();return;}
  el.animate(style,{duration:duree,easing:"ease-out"}).finished.then(()=>el.remove()).catch(()=>el.remove());
}
function eclat(pos,txt){
  if(!moins.matches)for(let i=0;i<16;i++){
    const a=i/16*Math.PI*2,r=25+Math.random()*57;
    const el=flottant("braise",pos.x,pos.y);
    saut(el,[{transform:"scale(1.3)"},{transform:"translate("+Math.cos(a)*r+"px,"+(Math.sin(a)*r+23)+"px) scale(.1)",opacity:0}],420+Math.random()*260);
  }
  const nb=flottant("degats",pos.x,pos.y);nb.textContent=txt;
  if(moins.matches){setTimeout(()=>nb.remove(),600);return;}
  saut(nb,[{transform:"translate(-50%,0) scale(.8)"},{transform:"translate(-50%,-34px) scale(1.25)",offset:.2},{transform:"translate(-50%,-64px)",opacity:0}],1200);
}
async function missile(e,s){
  const l=arc(e.j,e.t,e.vise);
  $("#visee").style.display="none";son("tir");
  if(moins.matches){await temps(100);return;}
  if(e.t==="foudre"){
    const f=flottant("eclair",l.b.x,0);f.style.height=l.b.y+"px";
    saut(f,[{opacity:0},{opacity:1,offset:.12},{opacity:.64},{opacity:1},{opacity:0}],420);
    await temps(230);return;
  }
  const canon=caseEl(e.j,origine(e.j,e.t)).querySelector(".pic");
  canon.animate([{translate:"0"},{translate:(e.j===0?-8:8)+"px 3px"},{translate:"0"}],220);
  const objet=flottant("projectile",0,0);
  const debut=performance.now(),dur=650;
  return new Promise(ok=>{
    let last=0;
    function frame(ms){
      if(serie!==s){objet.remove();ok();return;}
      const t=Math.max(0,Math.min(1,(ms-debut)/dur)),u=1-t;
      const x=u*l.a.x+t*l.b.x,y=u*u*l.a.y+2*u*t*l.sommet+t*t*l.b.y;
      objet.style.transform="translate("+x+"px,"+y+"px)";
      if(ms-last>26){last=ms;saut(flottant("fumee",x,y),[{opacity:.87},{opacity:0,transform:"scale(1.9) translateY(-9px)"}],340);}
      if(t<1)requestAnimationFrame(frame);else{objet.remove();ok();}
    }requestAnimationFrame(frame);
  });
}
async function transition(ancien,res,s){
  if(!res||s!==serie)return;
  occupe=true;attente=false;arreterCharge();
  const e=res.effet,attaque=tirs.includes(e.t);
  if(attaque){
    lib("#bandeau",(e.bonus?"Tir parfait":nom(e.j))+" · "+plan[e.t].nom+" !");
    await missile(e,s);
    if(serie!==s)return;
    son("impact");
    for(const hit of e.impacts){
      const el=caseEl(1-e.j,hit.k);
      if(el)eclat(milieu(el),"−"+hit.degats);
    }
    if(!moins.matches){
      $$(".ile")[1-e.j].animate([{translate:"0"},{translate:"-6px 3px"},{translate:"5px -2px"},{translate:"0"}],235);
      for(const i of cases())if(piece(ancien.camps[1-e.j],i)&&!piece(res.etat.camps[1-e.j],i)){
        const pos=milieu(caseEl(1-e.j,i)),chute=flottant("chute",pos.x,pos.y);
        chute.innerHTML=icone(piece(ancien.camps[1-e.j],i).type);
        saut(chute,[{transform:"translate(-50%,-50%)"},{transform:"translate(-48%,-90%) rotate(18deg)",offset:.25},{transform:"translate(-58%,160%) rotate(95deg)",opacity:0}],750);
      }
    }
  }else son("pose");
  p=res.etat;
  if(!attaque&&monTour()){tir=true;choix="boulet";k=1;}
  else if(attaque){k=null;tir=false;}
  afficher();
  if(attaque){
    const nomCible=plan[piece(ancien.camps[1-e.j],e.vise).type].nom;
    const r=e.chutes>1?e.chutes+" bâtiments détruits !":e.chutes?"Bâtiment détruit !":nomCible+" −"+e.degats+" PV";
    lib("#bandeau",r+(e.bloque?" · Bulle absorbée":""));
    await temps(moins.matches?260:730);
  }else{
    const cible=caseEl(e.j,e.k);
    if(!moins.matches)cible.animate([{scale:".7"},{scale:"1.11"},{scale:"1"}],320);
    if(e.soin)eclat(milieu(cible),"+"+e.soin);
    if(!monTour())lib("#bandeau",nom(e.j)+" · "+plan[e.t].nom);
    await temps(180);
  }
  if(serie!==s)return;
  occupe=false;
  if(attaque)tourSuivant();
  else afficher();
}

function bandeau(){
  const tour=monTour()?(mode==="local"?"Camp "+couleurs[p.actif]:"À toi"):(mode==="bot"?"Pistache joue…":"Ton ami joue…");
  const suite=monTour()?(choix==="bulle"?"Active ta protection":tir?"Vise un bâtiment adverse":k!==null?(choix==="soin"?"Confirme la réparation":"Confirme la construction"):choix==="soin"?"Choisis un bâtiment abîmé":"Touche un + sur ton île"):"";
  lib("#bandeau",message||alerte||[tour,suite].filter(Boolean).join(" · "));
}
function jauge(c,j){
  const [m,e]=revenu(c),pv=piece(c,1).hp;
  return '<div class="jauge '+(j?"corail":"azur")+(j===p.actif?" actif":"")+'"><div class="nom"><b>'+nom(j)+'</b><strong>'+pv+' <small>PV</small></strong></div><div class="hp"><i style="width:'+pv+'%"></i></div><div class="ressources">'+svg("metal")+c.metal+' <small>+'+m+'</small>'+svg("energie")+c.energie+' <small>+'+e+'</small></div></div>';
}
function grille(j){
  const c=p.camps[j],ile=$$(".ile")[j],visiteur=j!==p.actif;
  const impact=visiteur&&tir&&k!=null&&tirs.includes(choix)&&cibleValide(p,choix,k)?prevoir(p,choix,k):null;
  ile.dataset.j=j;ile.classList.toggle("protege",c.bulle);
  ile.querySelector(".grille").innerHTML=cases().map(i=>{
    const col=i%3,ligne=Math.floor(i/3),b=piece(c,i);
    const possible=visiteur===tir&&choix!=="bulle"&&peutJouer()&&cibleValide(p,choix,i);
    const place=!b&&possible;
    if(!b&&!place)return "";
    const cible=impact?.vise===i,marque=(!visiteur&&!tir&&i===k&&possible);
    let cl="case"+(place?" libre":"")+(possible?" possible":"")+(cible?" cible":"")+(marque?" pose":"");
    const id=place||marque&&choix!=="soin"?choix:b.type;
    const descriptif=b?plan[b.type].nom+", "+b.hp+" PV":"Emplacement "+(col+1)+", étage "+(ligne+1);
    const ratio=b?Math.round(b.hp/plan[b.type].pv*100):0;
    const miniature=b&&ratio<100?'<span class="vie"><i style="width:'+ratio+'%"></i></span>':"";
    const dessin=place&&!marque?'<span class="plus">+</span>':icone(id);
    return '<button class="'+cl+'" data-case="'+i+'" style="grid-column:'+(j?3-col:col+1)+';grid-row:'+(3-ligne)+'" aria-label="'+couleurs[j]+' · '+descriptif+'" title="'+descriptif+'"'+(possible?'':' disabled')+'>'+dessin+miniature+(cible?svg("target"):"")+'</button>';
  }).join("");
}
function conseil(){
  const c=camp();
  if(p.gagnant!==null)return "Cristal détruit !";
  if(!monTour())return mode==="bot"?"Pistache prépare son coup…":"À ton ami de jouer. Surveille ton cristal !";
  if(choix==="bulle")return "Ta bulle absorbe 15 dégâts. Tu peux encore tirer après.";
  if(tir&&k!=null&&cibleValide(p,choix,k)){
    const hit=prevoir(p,choix,k),but=piece(adverse(),hit.vise);
    const dessus=adverse().piles[hit.vise%3].length-1-Math.floor(hit.vise/3);
    if(hit.degats>=but.hp&&but.type==="coeur")return "Un tir et c’est gagné. À toi de jouer !";
    if(hit.bloque)return "La bulle adverse amortit ton tir de 15 dégâts.";
    if(choix==="foudre")return "La foudre passe même à travers les remparts !";
    if(choix==="salve")return "Ta salve frappe aussi les voisins de la cible.";
    if(dessus>0&&hit.degats>=but.hp)return "Bien visé ! Toute la pile au-dessus va tomber.";
    if(hit.intercepte)return "Le rempart protège son cristal. Fais-le sauter !";
    if(dessus>0)return "Tout ce qui repose sur ta cible tombera avec elle.";
    if(!localiser(c,"canon").length)return "Ton cristal peut tirer même sans canon !";
    return "Maintiens le tir et relâche dans le vert pour frapper plus fort.";
  }
  if(manche(p)===1&&k===null&&choix==="vent")return "Détruis le cristal adverse avant de perdre le tien !";
  if(choix==="soin")return "Répare un bâtiment abîmé ou rends 10 PV à ton cristal.";
  if(choix==="fusee")return "Le lance-missiles débloque la salve pour 6 d’énergie.";
  if(choix==="canon")return "Chaque canon donne 6 dégâts de plus à tes boulets.";
  if(choix==="mine")return "Produis plus de métal pour construire à chaque tour.";
  if(choix==="mur")return "Un rempart bloque les boulets destinés à ton cristal.";
  if(tempete(p))return "La tempête se lève ! Les tirs gagnent "+tempete(p)+" dégâts ce tour.";
  if(c.energie>=8&&localiser(adverse(),"mur").length)return "Tu as assez d’énergie pour contourner le rempart avec la foudre !";
  if(!localiser(c,"mur").length)return "Ton cristal est à découvert. Pense à construire un rempart.";
  return "Avec 8 d’énergie, la foudre traverse les remparts !";
}
function afficher(){
  lib("#conseil",conseil());
  lib("#tour","Tour "+manche(p)+(tempete(p)?" · +"+tempete(p):""));
  document.body.dataset.camp=String(p.actif);
  $("#jauges").innerHTML=p.camps.map(jauge).join("");
  grille(0);grille(1);bandeau();
  const c=camp();
  lib("#reserve",monTour()?(mode==="local"?couleurs[p.actif]:"Ton tour"):nom(p.actif));
  $("#atelier").setAttribute("aria-pressed",!tir);
  $("#attaque").setAttribute("aria-pressed",tir);
  $("#atelier").disabled=p.construit||!peutJouer();
  $("#attaque").disabled=!peutJouer();
  lib("#atelier",p.construit?"Construit ✓":"Construire");
  const choixPossibles=tir?[...tirs,"bulle"]:ouvrages;
  $("#actions").classList.toggle("armes",tir);
  $("#actions").innerHTML=choixPossibles.map(t=>{
    const non=interdit(p,t);
    return '<button data-type="'+t+'" aria-pressed="'+(choix===t)+'" '+(non?'class="bloque" ':"")+(!peutJouer()?"disabled ":"")+'title="'+(non||plan[t].info)+'">'+image(t)+'<b>'+plan[t].nom+'</b><small>'+cout(t)+'</small></button>';
  }).join("");
  const ok=peutJouer()&&cibleValide(p,choix,k);
  const bout=$("#confirmer");
  bout.disabled=!ok;
  let detail=plan[choix].info,nomAction=plan[choix].nom;
  let label=tir?"Tirer":choix==="soin"?"Réparer":"Construire";
  if(choix==="bulle")label="Activer";
  if(tir&&k!=null&&tirs.includes(choix)&&cibleValide(p,choix,k)){
    const hit=prevoir(p,choix,k),but=piece(adverse(),hit.vise);
    nomAction=(hit.intercepte?"Rempart interposé":plan[but.type].nom)+" · "+but.hp+" PV";
    detail="−"+hit.degats+" PV"+(choix==="salve"?" + zone":"")+(hit.bloque?" · Bulle":"")+(hit.degats>=but.hp?" · Destruction":" · Maintiens pour +6");
  }else if(choix==="soin"&&ok){
    const cible=piece(c,k);
    detail=plan[cible.type].nom+" · "+cible.hp+" / "+plan[cible.type].pv+" PV";
  }
  if(!monTour()){nomAction=mode==="bot"?"Au tour de Pistache":"Ton ami joue";detail="Observe sa stratégie !";label="Patiente…";}
  $("#indication").innerHTML="<strong>"+nomAction+"</strong><span>"+detail+"</span>";
  bout.innerHTML=(tir&&choix!=="bulle"?svg("target"):"")+label+'<i class="charge"><i></i></i>';
  visee();
}

function choisir(t){
  if(!peutJouer())return;
  const non=interdit(p,t);
  if(non){info(non);return;}
  alerte="";choix=t;tir=!ouvrages.includes(t);
  k=tir?1:null;son("clic");afficher();
}
$("#atelier").onclick=()=>choisir(ouvrages.find(t=>!interdit(p,t))||"vent");
$("#attaque").onclick=()=>choisir("boulet");
$("#actions").onclick=e=>{
  const b=e.target.closest("[data-type]");
  if(b)choisir(b.dataset.type);
};
$$(".grille").forEach(g=>g.onclick=e=>{
  const b=e.target.closest(".possible");if(!b||!peutJouer())return;
  son("clic");alerte="";k=Number(b.dataset.case);afficher();
});
function arreterCharge(){
  cancelAnimationFrame(animCharge);charge=null;$("#confirmer").classList.remove("en-charge");
}
const jaugeTir=ms=>1-Math.abs(1-(ms%1600)/800);
$("#confirmer").onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!peutJouer()||!tirs.includes(choix)||charge)return;
  const btn=e.currentTarget;
  charge={id:e.pointerId,debut:performance.now()};
  btn.setPointerCapture(e.pointerId);
  function frame(){
    if(!charge)return;
    const temps=performance.now()-charge.debut;
    if(temps>120){
      btn.classList.add("en-charge");
      btn.style.setProperty("--charge",100*jaugeTir(temps)+"%");
      lib("#bandeau","Relâche dans le vert pour +6 dégâts !");
    }
    animCharge=requestAnimationFrame(frame);
  }frame();
};
$("#confirmer").onpointerup=e=>{
  if(charge?.id!==e.pointerId)return;
  const v=jaugeTir(performance.now()-charge.debut),r=e.currentTarget.getBoundingClientRect();
  arreterCharge();
  if(e.clientX>=r.left-14&&e.clientX<=r.right+14&&e.clientY>=r.top-15&&e.clientY<=r.bottom+15)envoyer(v>=.67&&v<=.89?6:0);
  else bandeau();
};
$("#confirmer").onpointercancel=$("#confirmer").onlostpointercapture=()=>{if(charge){arreterCharge();bandeau();}};
$("#confirmer").oncontextmenu=e=>e.preventDefault();
$("#confirmer").onclick=e=>{if(!tirs.includes(choix)||e.detail===0)envoyer();};
window.addEventListener("blur",()=>{if(charge){arreterCharge();bandeau();}});

let lien="";
function fermerReseau(){
  reseau?.fermer();reseau=null;
  if(location.hash.startsWith("#duel="))history.replaceState(null,"",location.pathname+location.search);
}
function accueilDuel(){
  $("#lobby").hidden=false;$("#invite").hidden=true;$("#lien").hidden=true;
  lib("#copier","Copier le lien");lib("#etat","");$("#code").value="";
  if(!$("#reseau").open)$("#reseau").showModal();
}
$("#ami").onclick=accueilDuel;
$("#reseau").addEventListener("close",()=>{if(mode!=="net")fermerReseau()});
$("#creer").onclick=()=>connecter(nouveauCode(),true);
$("#rejoindre").onsubmit=e=>{
  e.preventDefault();const code=$("#code").value.replace(/\s/g,"").toUpperCase();
  if(!codeValide(code)){lib("#etat","Vérifie les 8 caractères du code.");return;}
  connecter(code,false);
};
$("#partager").hidden=typeof navigator.share!=="function";
$("#partager").onclick=async()=>{
  try{await navigator.share({title:"Dernier Rempart",text:"On se fait un duel sur Dernier Rempart ?",url:lien});}
  catch(e){if(e.name!=="AbortError")lib("#etat","Tu peux aussi copier le lien ci-dessus.");}
};
$("#copier").onclick=async()=>{
  try{await navigator.clipboard.writeText(lien);lib("#copier","Lien copié !");}
  catch{$("#lien").hidden=false;$("#lien").value=lien;$("#lien").select();}
};
function connecter(code,hote){
  fermerReseau();
  $("#lobby").hidden=true;$("#invite").hidden=true;lib("#etat","Connexion…");
  lien=location.origin+location.pathname+"#duel="+code;
  let queue=Promise.resolve();
  const connexion=salon(code,hote,{
    pret(){
      if(hote){$("#invite").hidden=false;lib("#identifiant",code);}
    },
    message(t){
      if(mode==="net"){if(message!==t){message=t;bandeau();}}
      else lib("#etat",t);
    },
    debut(j,premier){demarrer("net",j,premier);},
    coup(avant,res){
      const session=serie;
      attente=true;
      queue=queue.then(()=>{if(session===serie&&!parti)return transition(avant,res,session)});
    },
    parti(){
      parti=true;attente=false;arreterCharge();
      lib("#titreFin","Duel fermé");lib("#score","Ton adversaire est parti.");
      $("#medaille").replaceChildren();$("#rejouer").disabled=false;
      lib("#rejouer","Nouveau duel");
      if(!$("#fin").open)$("#fin").showModal();
    }
  });
  reseau=connexion;
}
const invitation=location.hash.match(/^#duel=([A-Z2-9]{8})$/);
if(invitation&&codeValide(invitation[1])){
  accueilDuel();$("#code").value=invitation[1];lib("#etat","Appuie sur Rejoindre pour entrer dans le duel.");
}
