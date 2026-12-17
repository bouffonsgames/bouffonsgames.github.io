import { themes } from "./themes.js";
import { placer, score, enonce, entrainement } from "./moteur.js";
import { ambiance, mascotte, persos, son, feter } from "./effets.js";

const $ = s => document.querySelector(s);
const texte = (s,t) => { const el=typeof s==="string"?$(s):s; if (el.textContent!==String(t)) el.textContent=t; };
const visible = (s,oui) => $(s).hidden=!oui;
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const vertical = matchMedia("(max-width: 700px)");
const piste = $("#plateau");
const pions = new Map();
let jeu, essai=null, tour=0, tourVu="", etapeVue="", dernierSalon="", dernierResultat="";
let note=null, masque=false, lecture=false, dateEssai=0, erreurTimer, dernierMessage="", derniereValidation="";
let drag=null, mouvement=null, destination=null;
const partie = () => essai?.p || jeu?.partie;
const moi = () => essai ? "moi" : jeu?.moi?.id;
const nom = (p,id) => p.joueurs.find(j=>j.id===id)?.pseudo||"?";
const cle = p => [p.serie,p.manche].join(":");
const enCours = p => ["indices","placement"].includes(p?.statut);
const zoneErreur = () => partie()?.statut==="salon"?"#erreur-salon":"#erreur-jeu";
function erreur(m) {
  const cible = zoneErreur();
  texte(cible,m); clearTimeout(erreurTimer);
  erreurTimer=setTimeout(()=>texte(cible,""),3600);
}

ambiance();

async function action(nomAction, options={}) {
  const p=partie();
  if (!p) return false;
  try {
    if (essai) {
      if (nomAction==="suite") { commencerEssai(); return true; }
      rendre(essai.agir(nomAction,options));
    } else {
      const rep=await jeu.appel(nomAction,{...options,serie:p.serie,manche:p.manche,statut:p.statut});
      if (jeu.partie?.id===p.id && rep?.id===p.id) jeu.recevoir(rep);
    }
    return true;
  } catch (e) { erreur(e.message); return false; }
}

function commencerEssai() {
  if (jeu?.partie) return;
  essai=entrainement(tour++);
  document.querySelectorAll(".vue").forEach(v=>v.classList.toggle("active",v.id==="vue-jeu"));
  document.body.dataset.vue="jeu";
  rendre(essai.p);
}
$("#essai").onclick=commencerEssai;
$("#sortir-essai").onclick=()=>{
  essai=null; tourVu=""; etapeVue="";
  document.body.dataset.vue="accueil";
  $("#vue-jeu").classList.remove("active");$("#vue-accueil").classList.add("active");
  $("#essai").focus();
};

// Salon
function salon(p) {
  essai=null;
  const hote=p.hote===moi(), r=p.reglages, selection=r.themes;
  if (enAttente) $("#lancer").disabled=true;
  const idSalon=JSON.stringify([p.id,p.joueurs,r,hote]);
  if (idSalon===dernierSalon) return;
  dernierSalon=idSalon;
  $("#salon-joueurs").innerHTML=p.joueurs.map(j=>`<div class="membre" data-joueur="${j.id}">${mascotte(j.perso)}
    <span class="nom-joueur">${esc(j.pseudo)}</span><small>${j.id===moi()?"Toi":""}${j.id===p.hote?(j.id===moi()?" · Hôte":"Hôte"):""}</small></div>`).join("");
  $("#choix-perso").innerHTML=persos.map((s,i)=>{
    const occupant=p.joueurs.find(j=>j.perso===i);
    return `<button title="${s}" aria-label="${s}" aria-pressed="${occupant?.id===moi()}" data-perso="${i}" ${occupant?"disabled":""}>${mascotte(i)}</button>`;
  }).join("");
  $("#mix").disabled=!hote; $("#mix").setAttribute("aria-pressed",!selection.length);
  texte("#aide-themes",hote?"Choisis un ou plusieurs thèmes.":"L’hôte choisit les thèmes et le rythme.");
  $("#themes").innerHTML=themes.map(t=>`<button data-theme-id="${t.id}" aria-pressed="${selection.includes(t.id)}" ${hote?"":"disabled"}><span>${t.icone}</span>${t.nom}</button>`).join("");
  const q=themes.find(t=>t.id===selection.at(-1))||themes[0];
  const nb=themes.filter(t=>!selection.length || selection.includes(t.id)).reduce((s,t)=>s+t.questions.length,0);
  $("#exemple").innerHTML=`<b>${nb} questions</b><span>${q.questions[0][0]}</span>`;
  for (const [k,v] of [["manches",[1,3,5,7]],["secondes",[60,90,120]]]) {
    $("#"+k).innerHTML=v.map(n=>`<button aria-pressed="${r[k]===n}" data-cle="${k}" data-valeur="${n}" ${hote?"":"disabled"}>${n}${k==="secondes"?" s":""}</button>`).join("");
  }
  $("#serre").disabled=!hote; $("#serre").setAttribute("aria-pressed",r.serre); texte("#serre",r.serre?"Oui":"Non");
}
// Respecter les sélections rapides et ne lancer qu'une fois le dernier réglage confirmé.
let fileReglages=Promise.resolve(), enAttente=0;
$("#vue-salon").addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b || b.disabled) return;
  const d=b.dataset, id=partie()?.id;
  if (d.perso) { son("clic"); action("perso",{perso:Number(d.perso)});return; }
  if (!d.themeId && !d.cle && b.id!=="mix" && b.id!=="serre") return;
  son("clic"); enAttente++; $("#lancer").disabled=true;
  fileReglages=fileReglages.then(async()=>{
    const p=partie();
    if (p?.id!==id || p.statut!=="salon") return;
    const r=p.reglages;
    let o;
    if (d.themeId) o={themes:r.themes.includes(d.themeId)?r.themes.filter(t=>t!==d.themeId):[...r.themes,d.themeId]};
    if (d.cle) o={[d.cle]:Number(d.valeur)};
    if (b.id==="mix") o={themes:[]};
    if (b.id==="serre") o={serre:!r.serre};
    await action("configurer",o);
  }).finally(()=>{
    enAttente--;
    if (!enAttente && partie()?.statut==="salon") jeu.rendu();
  });
});

// Les tirages ne passent jamais par le canal partagé. Écarter une réponse réseau arrivée après la manche.
async function lireNote(p) {
  if (lecture || !enCours(p) || note!=null || Date.now()<dateEssai) return;
  if (essai) { note=essai.note; montrerNote(); return; }
  lecture=true;
  const k=cle(p);
  try {
    const {data,error}=await BG.sb.rpc("en_rang_moi",{p_id:p.id});
    if (error || !data?.note) throw Error("Reconnexion…");
    if (k===tourVu && cle(data)===k && enCours(partie())) { note=data.note; montrerNote(); }
  } catch { if(tourVu===k) {dateEssai=Date.now()+1400;texte("#note","…");} }
  finally { lecture=false; }
}
function montrerNote() {
  texte("#note",masque?"••":note??"…");
  $("#secret").setAttribute("aria-label",masque?"Afficher ma note":"Masquer ma note");
  $("#texte").disabled=$("#envoyer").disabled=!note;
}
$("#secret").onclick=()=>{masque=!masque;montrerNote();};

function construire(p) {
  pions.clear(); piste.replaceChildren();
  piste.style.setProperty("--n",p.ordre.length);
  piste.dataset.taille=p.ordre.length;
  for (const j of p.joueurs) {
    const b=document.createElement("button");
    b.className="pion"+(j.id===moi()?" soi":""); b.type="button"; b.dataset.id=j.id;
    b.innerHTML=`<span class="numero"></span><span class="indice"></span>
      <span class="figurine">${mascotte(j.perso)}<i class="socle"></i><span class="place"></span></span>
      <span class="identite"><b>${esc(j.pseudo)}</b>${j.id===moi() && !essai?'<small>TOI</small>':""}<i></i></span>
      <span class="bulle" hidden></span>`;
    pions.set(j.id,b); piste.append(b);
  }
}
function placerPions(ordre) {
  ordre.forEach((id,i)=>{
    const b=pions.get(id);
    b.style.setProperty("--rang",i); texte(b.querySelector(".place"),i+1);
    b.setAttribute("aria-posinset",i+1);b.setAttribute("aria-setsize",ordre.length);
  });
  const a=ordre.indexOf(moi());
  $("#avant").disabled=a<=0;$("#apres").disabled=a>=ordre.length-1;
}
// Une indication éphémère au passage sur une autre place. Une seule écriture à la fin du geste.
let attenteApercu, dernierApercu=0;
function signaler(place) {
  if (essai) return;
  clearTimeout(attenteApercu);
  attenteApercu=setTimeout(async()=>{
    const p=partie();
    if (!drag || !enCours(p) || essai) return;
    dernierApercu=Date.now();
    try { await BG.sb.rpc("en_rang_apercu",{p_id:p.id,p_version:p.version,p_place:place}); }
    catch { /* Aucun impact sur le dépôt final. */ }
  },Math.max(85,240-(Date.now()-dernierApercu)));
}
function apercu({new:d}) {
  const p=partie();
  if (!enCours(p) || essai || mouvement || drag || d.id===moi() || d.version!==p.version ||
      !Number.isInteger(d.place) || d.place<0 || d.place>=p.ordre.length || !pions.has(d.id)) return;
  const b=pions.get(d.id);
  if (b.dernierSurvol && b.dernierSurvol>=d.date) return;
  b.dernierSurvol=d.date;
  b.style.setProperty("--vise",d.place);
  b.classList.toggle("survol",p.ordre[d.place]!==d.id);
  clearTimeout(b.retour); b.retour=setTimeout(()=>b.classList.remove("survol"),1300);
}
function rendrePions(p) {
  const fin=p.statut==="revelation";
  piste.classList.toggle("revele",fin);
  p.ordre.forEach((id,i)=>{
    const b=pions.get(id), indice=p.indices[id];
    b.classList.remove("survol");
    b.classList.toggle("pret",p.prets.includes(id));
    b.classList.toggle("attente",!indice && !fin);
    b.disabled=fin;
    texte(b.querySelector(".indice"),indice||(fin?"Sans indice":"…"));
    b.setAttribute("aria-label",`Place ${i+1}, ${nom(p,id)}, ${indice||"sans indice"}${fin?", "+p.resultat.notes[id]+" sur 100":", aller à cette place"}`);
    if (fin) {
      const correct=p.resultat.justes.includes(id);
      b.classList.toggle("juste",correct);
      b.style.setProperty("--temps",i*0.18+"s");
      texte(b.querySelector(".numero"),p.resultat.notes[id]+(correct?" ✓":" ×"));
    }
  });
  if ((!drag && !mouvement) || fin) placerPions(p.ordre);
  texte("#ordre-lecteur","Du plus haut au plus bas : "+p.ordre.map(id=>nom(p,id)).join(", "));
}

function rendre(p) {
  if (!p || p.statut==="salon" || p.statut==="finie") return;
  dernierSalon="";
  const nouvelle=cle(p)!==tourVu, fin=p.statut==="revelation";
  const {famille,question,bas,haut}=enonce(p.question);
  if (nouvelle) {
    tourVu=cle(p); note=null; masque=false; dateEssai=0; drag=mouvement=destination=null; dernierMessage="";
    $("#texte").value=""; $("#message").value=""; $("#chat").hidden=true;
    $("#ouvrir-chat i").hidden=true; texte("#erreur-jeu",""); montrerNote();
    construire(p); son("depart");
    texte("#famille",famille.icone+"  "+famille.nom);
    texte("#question",question);
    $("#haut").innerHTML="<b>100</b> "+haut;$("#bas").innerHTML=bas+" <b>1</b>";
    if (!document.querySelector("dialog[open]")) window.scrollTo({top:0,behavior:"instant"});
  }
  if (essai) $("#vue-jeu").dataset.statut=p.statut;
  if (etapeVue!==p.statut) {
    if (p.statut==="placement") son("pret");
    etapeVue=p.statut;
  }
  visible("#sortir-essai",!!essai);
  texte("#manche",essai?"Entraînement":`Manche ${p.manche} / ${p.reglages.manches}`);
  const {points,total}=score(p);
  texte("#score",essai?"":`${points} / ${total} pts`);
  texte("#phase",fin?"Résultat":p.statut==="indices"?"Indices":"Placement");
  if (essai) texte("#chrono","");
  if (!fin) lireNote(p);
  rendrePions(p);
  const aRepondu=!!p.indices[moi()], ok=p.prets.includes(moi());
  visible("#commandes",!fin);visible("#solution",fin);
  visible("#indice",!aRepondu); visible("#deplacer",aRepondu);
  visible("#ouvrir-chat",!essai);
  if (fin) {
    drag=null;piste.classList.remove("glisse");
    const nb=p.resultat.justes.length, parfait=nb===p.joueurs.length;
    texte("#verdict",parfait?"Ordre parfait !":`${nb} / ${p.ordre.length} à la bonne place`);
    texte("#correction",parfait?"Tout le monde marque un point !":"Bon ordre · "+p.resultat.solution.map(id=>nom(p,id)).join(" › "));
    texte("#suite",essai?"Autre essai":p.manche===p.reglages.manches?"Voir le bilan":"Manche suivante");
    visible("#suite",p.hote===moi());
    if (dernierResultat!==tourVu) {
      dernierResultat=tourVu;
      const k=tourVu;
      setTimeout(()=>{if (k===tourVu && partie()?.statut==="revelation"){ son(parfait?"succes":"rate"); if (parfait) feter(); }},p.ordre.length*180+200);
    }
    texte("#consigne",p.hote===moi()?"":"La suite démarre automatiquement.");
  } else {
    const recus=Object.keys(p.indices).length;
    const attend=p.statut==="indices";
    $("#valider").disabled=attend||!!mouvement;
    $("#valider").classList.toggle("deja",ok);
    texte("#valider",attend?`Indices · ${recus}/${p.ordre.length}`:(ok?"Validé ✓":"Je valide")+(essai?"":` · ${p.prets.length}/${p.ordre.length}`));
    const aBouge=derniereValidation && !ok && derniereValidation!==p.ordre.join() && !nouvelle;
    derniereValidation=ok?p.ordre.join():"";
    texte("#consigne",!aRepondu?"Écris un exemple qui correspond à ta note.":aBouge?"L’ordre a changé. Valide de nouveau.":ok?"Position validée ! En attente des autres…":vertical.matches?"Glisse ton personnage ou touche une place.":"Glisse ton personnage, clique sur une place ou utilise les flèches.");
    if (!essai) discussion(p);
  }
}
function tic(p,t) {
  if (essai) return;
  if (enCours(p) && !note) lireNote(p);
  const s=Math.max(0,Math.ceil((Date.parse(p.fin_phase)-t)/1000));
  texte("#chrono",s+" s");
  $("#horloge").classList.toggle("urgent",s<=8);
}

function fin(p) {
  if (dernierResultat==="fin"+p.serie) return;
  dernierResultat="fin"+p.serie; dernierSalon="";
  const {points,total,gagne,objectif}=score(p);
  texte("#titre-fin",gagne?"Victoire collective !":"Encore un effort !");
  texte("#total",`${points} places correctes sur ${total} · Objectif ${objectif}`);
  $("#celebration").innerHTML=p.joueurs.map(j=>mascotte(j.perso)).join("");
  $("#bilan").innerHTML=p.bilan.map((m,i)=>{
    const t=enonce(m.question).famille;
    return `<div><span>${t.icone} ${i+1} · ${t.nom}</span><b>${m.justes.length} / ${p.joueurs.length}</b></div>`;
  }).join("");
  texte("#suite-fin",p.hote===moi()?"":"L’hôte peut relancer une partie.");
  if (gagne) { son("fin"); feter(); }
}

// Prévisualiser le nouvel ordre localement sous le doigt. Seul le dépôt est enregistré.
// Sérialiser les dépôts rapides : la dernière destination l'emporte toujours.
async function deplacer(place) {
  const p=partie(); if (!enCours(p) || place<0 || place>=p.ordre.length) return;
  const ancien=p.ordre.indexOf(moi());
  if (place===ancien && !mouvement) { placerPions(p.ordre);return; }
  son(place<ancien?"monter":"descendre");
  destination=place; placerPions(placer(p.ordre,moi(),place));
  if (mouvement) return;
  $("#valider").disabled=true;
  const k=cle(p);
  mouvement=k;
  while (mouvement===k && destination!==null && enCours(partie())) {
    const cible=destination; destination=null;
    const avant=partie().statut;
    await action("bouger",{place:cible});
    if (mouvement===k && avant==="indices" && partie()?.statut==="placement" && destination===null && partie().ordre.indexOf(moi())!==cible) destination=cible;
  }
  if(mouvement===k) {
    mouvement=destination=null;
    if (partie()) rendre(partie());
  }
}
function casePointee(e) {
  const r=piste.getBoundingClientRect(), n=partie().ordre.length;
  const f=vertical.matches?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width;
  return Math.max(0,Math.min(n-1,Math.floor(f*n)));
}
piste.addEventListener("pointerdown",e=>{
  if (!enCours(partie()) || e.button!==0 || !e.isPrimary || !e.target.closest(".pion.soi")) return;
  for (const pion of pions.values()) pion.classList.remove("survol");
  const b=e.target.closest(".pion");
  b.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,b,place:partie().ordre.indexOf(moi()),debut:false};
});
piste.addEventListener("pointermove",e=>{
  if (!drag || drag.id!==e.pointerId) return;
  const delta=vertical.matches?e.clientY-drag.y:e.clientX-drag.x;
  if (!drag.debut && Math.abs(delta)<5) return;
  drag.debut=true;piste.classList.add("glisse");
  suivreDoigt(e);
  drag.yActuel=e.clientY;
  if (vertical.matches && !drag.animation) drag.animation=requestAnimationFrame(defiler);
});
function defiler() {
  if (!drag || !enCours(partie()) || !vertical.matches) return;
  drag.animation=null;
  const y=drag.yActuel, r=piste.getBoundingClientRect();
  const bas=Math.min(window.innerHeight,$("#commandes").getBoundingClientRect().top);
  const delta=y<49 && r.top<0 ? -9 : y>bas-34 && r.bottom>bas ? 9 : 0;
  if (!delta) return;
  const avant=window.scrollY;
  window.scrollBy({top:delta,behavior:"instant"});
  if (avant===window.scrollY) return;
  suivreDoigt({clientY:y});
  drag.animation=requestAnimationFrame(defiler);
}
function suivreDoigt(e) {
  const place=casePointee(e);
  if (place!==drag.place) {
    signaler(place);son("clic");drag.place=place;placerPions(placer(partie().ordre,moi(),place));
  }
  const r=piste.getBoundingClientRect();const n=partie().ordre.length;
  const d=vertical.matches?e.clientY-r.top-r.height/(2*n):e.clientX-r.left-r.width/(2*n);
  const max=(vertical.matches?r.height:r.width)*(1-1/n);
  drag.b.style.setProperty("--suivi",Math.max(0,Math.min(max,d))+"px");
}
function lacher(e) {
  if (!drag || e.pointerId!==drag.id) return;
  cancelAnimationFrame(drag.animation);
  clearTimeout(attenteApercu);
  const {b,place,debut}=drag; drag=null;
  piste.classList.remove("glisse");b.style.removeProperty("--suivi");
  if (e.type==="pointerup" && debut) deplacer(place);
  else if(partie()) placerPions(partie().ordre);
}
for (const evenement of ["pointerup","pointercancel","lostpointercapture"]) piste.addEventListener(evenement,lacher);
piste.addEventListener("click",e=>{
  const id=e.target.closest(".pion")?.dataset.id;
  if(id && id!==moi()) deplacer(partie().ordre.indexOf(id));
});
function pas(d) {
  const p=partie(); if (enCours(p)) deplacer((destination??Number(pions.get(moi()).style.getPropertyValue("--rang")))+d);
}
$("#avant").onclick=()=>pas(-1); $("#apres").onclick=()=>pas(1);
function fleches(){$("#texte").placeholder=vertical.matches?"Ton indice…":"Ton indice, sans donner ta note…";texte("#avant",vertical.matches?"↑":"←");texte("#apres",vertical.matches?"↓":"→");if(enCours(partie())) rendre(partie());}
fleches();vertical.addEventListener("change",fleches);
document.addEventListener("keydown",e=>{
  if (e.key==="Escape") $("#chat").hidden=true;
  if (!enCours(partie()) || e.target.closest("input,textarea,dialog,[contenteditable]") || $("dialog[open]") || e.altKey || e.ctrlKey || e.metaKey) return;
  if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) {
    e.preventDefault();pas(["ArrowLeft","ArrowUp"].includes(e.key)?-1:1);
  }
  if (/^[1-8]$/.test(e.key)) deplacer(Number(e.key)-1);
});
function envoyer(form,champ,type) {
  $(form).onsubmit=async e=>{
    e.preventDefault();
    const input=$(champ), val=input.value.trim(), bouton=$(form+" button");
    if (!val || bouton.disabled) return;
    if (/^[^\p{L}]*\d[^\p{L}]*$/u.test(val) || /\d\s*(?:\/|sur)\s*100/i.test(val)) {erreur("Garde ta note secrète ! Donne un exemple.");return;}
    input.blur();bouton.disabled=true;
    const succes=await action(type,{texte:val});
    if (succes && (type==="message" || partie()?.indices?.[moi()])) {input.value=""; son("clic");}
    else if (succes && enCours(partie())) erreur("Le chrono a changé. Renvoie ton indice.");
    bouton.disabled=false;
  };
}
envoyer("#indice","#texte","indice");envoyer("#dire","#message","message");
$("#valider").onclick=async()=>{
  const p=partie(); if (mouvement || p.statut!=="placement") return;
  const valide=!p.prets.includes(moi());
  $("#valider").disabled=true;
  if(valide) son("pret");
  await action("pret",{valide,ordre:p.ordre});
  if (partie()?.statut==="placement") $("#valider").disabled=false;
};
$("#suite").onclick=async()=>{
  $("#suite").disabled=true;await action("suite");$("#suite").disabled=false;
};

// Discussion limitée à la manche et aux participants.
$("#ouvrir-chat").onclick=()=>{ $("#chat").hidden=!$("#chat").hidden;$("#ouvrir-chat i").hidden=true;$("#messages").scrollTop=9999; };
$("#chat .fermeture").onclick=()=>$("#chat").hidden=true;
$("#reactions").innerHTML=["😂","🔥","👀","👍","Je monte","Je descends"].map(x=>`<button>${x}</button>`).join("");
$("#reactions").onclick=e=>{ if(e.target.matches("button")) {action("message",{texte:e.target.textContent});$("#chat").hidden=true;} };
function discussion(p) {
  const last=p.messages.at(-1);
  if (!last) {texte("#messages","Pas encore de message.");return;}
  if (dernierMessage===last.date) return;
  dernierMessage=last.date;
  $("#messages").innerHTML=p.messages.map(m=>`<div><b>${esc(nom(p,m.id))}</b> ${esc(m.texte)}</div>`).join("");
  $("#messages").scrollTop=9999;
  if (last.id!==moi() && $("#chat").hidden) $("#ouvrir-chat i").hidden=false;
  if (Math.abs(jeu.maintenant()-Date.parse(last.date))<6000) {
    const el=pions.get(last.id)?.querySelector(".bulle");
    if(el){texte(el,last.texte);el.hidden=false;clearTimeout(el.effacer);el.effacer=setTimeout(()=>el.hidden=true,3200);}
  }
}

if (window.BG?.sb && BG.partieCommune) {
  jeu=BG.partieCommune({
    rpc:"en_rang", table:"er_parties", sujetPrive:"en-rang", direct:{er_apercu:apercu}, minJoueurs:3, salonJoueursPerso:true,
    graceMs:120, rendu:{salon,jeu:rendre,fin},tic,
    avantRendu(p){essai=null;if (p.statut==="salon") tourVu="";}
  });
  if (new URLSearchParams(location.search).has("code")) BG.pret.then(()=>{if(!BG.joueur) BG.ouvrirPseudo();});
} else {
  const horsLigne=e=>{e.preventDefault();texte("#erreur-accueil","Le réseau est indisponible. Réessaie ou joue la manche d’essai.");};
  $("#creer").onclick=$("#form-rejoindre").onsubmit=horsLigne;
}
