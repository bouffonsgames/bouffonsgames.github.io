import { installerMobile, vitesseBord, decalagePourVoir, hauteursCartes } from "./mobile.js?v=poche-1";
import { themes } from "./themes.js?v=podium-1";
import { exemples, placer, score, enonce, entrainement, etape, peutEcrire, peutBouger } from "./moteur.js?v=podium-1";
import { ambiance, mascotte, persos, son, feter } from "./effets.js?v=podium-1";

const $ = s => document.querySelector(s);
const texte = (s,t) => { const el=typeof s==="string"?$(s):s; if (el.textContent!==String(t)) el.textContent=t; };
const visible = (s,oui) => $(s).hidden=!oui;
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const libelle = question => question.replace(/ \?$/, "\u202f?");
const vertical = matchMedia("(max-width: 700px), (max-width: 1000px) and (max-height: 500px)");
const piste = $("#plateau"), fenetrePiste = $("#defilement");
const pions = new Map();
let jeu, essai=null, tour=0, tourVu="", etapeVue="", dernierSalon="", dernierResultat="";
let note=null, masque=false, lecture=false, dateEssai=0, erreurTimer, dernierMessage="", derniereValidation="";
let reponseEssai, selection=null, drag=null, mouvement=null, destination=null;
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

// Une seule planche d’illustrations pour les 15 thèmes et le trophée du bilan.
const icones = ["foot","lol","anime","rap","cine","food","gaming","series","son","sport","potes","voyage","web","ecole","chaos","trophee"];
function picto(id) {
  const i = icones.indexOf(id);
  return `<i aria-hidden="true" class="picto" style="--col:${i % 4};--ligne:${Math.floor(i / 4)}"></i>`;
}

// Le thème visible dans le carrousel est aussi celui de la prochaine manche d’essai.
function exempleAccueil(pas = 0) {
  tour = (tour + pas + exemples.length) % exemples.length;
  const [id,bas,,haut] = exemples[tour];
  const { question, famille } = enonce(id);
  $("#demo-question").innerHTML = picto(famille.id) + " " + esc(libelle(question));
  $("#demo-haut").innerHTML = "<span>100</span> " + esc(haut);
  $("#demo-bas").innerHTML = esc(bas) + " <span>0</span>";
  $("#essai").title = "Essayer en solo · " + famille.nom;
  if (pas) {
    son("clic");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      $("#apercu").animate([{opacity:0,translate:(pas*12)+"px 0"},{opacity:1,translate:"0 0"}],{duration:210,easing:"ease-out"});
    }
  }
}
$("#precedent").onclick = () => exempleAccueil(-1);
$("#suivant").onclick = () => exempleAccueil(1);
exempleAccueil();
const panneauSalon=installerMobile(vertical,exempleAccueil,()=>partie()?.code);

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
  if (essai) exempleAccueil(1);
  essai=entrainement(tour);
  document.querySelectorAll(".vue").forEach(v=>v.classList.toggle("active",v.id==="vue-jeu"));
  document.body.dataset.vue="jeu";
  rendre(essai.p);
}
$("#essai").onclick=commencerEssai;
$("#sortir-essai").onclick=()=>{
  clearTimeout(reponseEssai);
  if (drag) annulerGlisse();
  essai=null; tourVu=""; etapeVue=""; dernierResultat="";
  document.body.dataset.vue="accueil";
  $("#vue-jeu").classList.remove("active");$("#vue-accueil").classList.add("active");
  $("#essai").focus({preventScroll:true});
  window.scrollTo({top:0,behavior:"instant"});
};

// Prévisualisation locale, indépendante du prochain tirage du serveur.
let echantillon = [], numeroExemple = 0;
function exempleSalon() {
  const [q] = echantillon[numeroExemple];
  $("#exemple-info").innerHTML = `<b>${echantillon.length} questions</b><span>${esc(libelle(q))}</span>`;
}
$("#autre-exemple").onclick = () => {
  numeroExemple = (numeroExemple + 1) % echantillon.length;
  son("clic");
  exempleSalon();
};

// Salon
function salon(p) {
  essai=null;
  const hote=p.hote===moi(), r=p.reglages, selection=r.themes;
  if (enAttente) $("#lancer").disabled=true;
  const idSalon=JSON.stringify([p.id,p.joueurs,r,hote]);
  if (idSalon===dernierSalon) return;
  if(!dernierSalon) {
    panneauSalon("joueurs");
    $(".changer").open=vertical.matches && window.innerHeight>=715 && p.joueurs.length<=4;
    $("#equipe").scrollTop=$("#panneau-themes").scrollTop=0;
  }
  dernierSalon=idSalon;
  const nbThemes=selection.length || themes.length;
  texte("#nb-joueurs",p.joueurs.length);
  texte("#nb-themes",nbThemes);
  texte("#resume-choix",nbThemes+" thème"+(nbThemes>1?"s":"")+" · "+r.manches+" manche"+(r.manches>1?"s":""));
  $("#salon-joueurs").classList.toggle("petit-groupe",p.joueurs.length<=4);
  $("#salon-joueurs").innerHTML=p.joueurs.map(j=>`<div class="membre" data-joueur="${j.id}">${mascotte(j.perso)}
    <span class="nom-joueur">${esc(j.pseudo)}</span><small>${j.id===moi()?"Toi":""}${j.id===p.hote?(j.id===moi()?" · Hôte":"Hôte"):""}</small></div>`).join("");
  $("#choix-perso").innerHTML=persos.map((s,i)=>{
    const occupant=p.joueurs.find(j=>j.perso===i);
    return `<button title="${s}" aria-label="${s}" aria-pressed="${occupant?.id===moi()}" data-perso="${i}" ${occupant?"disabled":""}>${mascotte(i)}</button>`;
  }).join("");
  $("#mix").disabled=!hote; $("#mix").setAttribute("aria-pressed",!selection.length);
  texte("#aide-themes",hote?"Choisis un ou plusieurs thèmes.":"L’hôte choisit les thèmes et le nombre de manches.");
  $("#themes").innerHTML=themes.map(t=>`<button data-theme-id="${t.id}" aria-pressed="${selection.includes(t.id)}" ${hote?"":"disabled"}>${picto(t.id)}${esc(t.nom)}</button>`).join("");
  const categories=themes.filter(t=>!selection.length || selection.includes(t.id));
  // Alterner les thèmes lorsqu’on en a choisi plusieurs.
  const apercus=Array.from({length:Math.max(...categories.map(t=>t.questions.length))},
    (_,n)=>categories.map(t=>t.questions[n]).filter(Boolean)).flat();
  if (echantillon.length!==apercus.length || apercus.some((q,i)=>q!==echantillon[i])) numeroExemple=0;
  echantillon=apercus;
  exempleSalon();
  $("#manches").innerHTML=[1,3,5,7].map(n=>`<button aria-pressed="${r.manches===n}" data-cle="manches" data-valeur="${n}" ${hote?"":"disabled"}>${n}</button>`).join("");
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
    if (error || data?.note==null) throw Error("Reconnexion…");
    if (k===tourVu && cle(data)===k && enCours(partie())) { note=data.note; montrerNote(); }
  } catch { if(tourVu===k) {dateEssai=Date.now()+1400;texte("#note","…");} }
  finally { lecture=false; }
}
function montrerNote() {
  texte("#note",masque?"••":note??"…");
  $("#secret").setAttribute("aria-label",masque?"Afficher ma note":(note==null?"Chargement de la note":`Ma note, ${note} sur 100. Masquer ma note`));
  $("#secret").setAttribute("aria-pressed",masque);
  $("#texte").disabled=$("#envoyer").disabled=note==null || !peutEcrire(partie(),moi());
}
$("#secret").onclick=()=>{masque=!masque;montrerNote();};

// Les socles sont alignés sur PC. En colonne, chaque carte reçoit sa propre hauteur.
// Le geste de glissement réutilise ces mesures, sans mesurer le texte à chaque mouvement.
let ordreAffiche=[], casesMobiles=[];
const hauteurs=new Map();
function repartir(ordre) {
  let top=0;
  casesMobiles=ordre.map(id=>{
    const h=hauteurs.get(id), b=pions.get(id);
    b.style.setProperty("--debut",top+"px");
    const ligne={id,top,h};
    top+=h;
    return ligne;
  });
}
const tailleIndices = new ResizeObserver(() => {
  if (!piste.offsetWidth || !ordreAffiche.length) return;
  if (!vertical.matches) {
    const bulles = [...piste.querySelectorAll(".indice")];
    piste.style.setProperty("--espace",Math.max(0,...bulles.map(b=>6-b.offsetTop))+"px");
    return;
  }
  const dispo=fenetrePiste.clientHeight;
  const mini=ordreAffiche.map(id=>{
    const b=pions.get(id);
    return Math.max(46,b.querySelector(".indice").offsetHeight + b.querySelector(".identite").offsetHeight + 15);
  });
  const mesures=hauteursCartes(mini,dispo);
  const total=mesures.reduce((a,b)=>a+b,0);
  ordreAffiche.forEach((id,i)=>{
    hauteurs.set(id,mesures[i]);
    pions.get(id).style.setProperty("--hauteur",mesures[i]+"px");
  });
  piste.style.setProperty("--total",total+"px");
  fenetrePiste.classList.toggle("deborde",total>dispo);
  repartir(ordreAffiche);
});

function cadrer(place) {
  if(!vertical.matches || drag) return;
  const ligne=casesMobiles[place];
  if(!ligne || !fenetrePiste.clientHeight) return;
  const top=decalagePourVoir(ligne.top,ligne.h,fenetrePiste.clientHeight,fenetrePiste.scrollTop);
  if(Math.abs(top-fenetrePiste.scrollTop)>.5) fenetrePiste.scrollTop=top;
}

function construire(p) {
  tailleIndices.disconnect();
  hauteurs.clear(); ordreAffiche=[]; casesMobiles=[];
  piste.style.removeProperty("--total");
  tailleIndices.observe(fenetrePiste);
  fenetrePiste.scrollTop=0;
  piste.style.removeProperty("--espace");
  pions.clear(); piste.replaceChildren();
  piste.style.setProperty("--n",p.ordre.length);
  $("#echelle").style.setProperty("--n",p.ordre.length);
  piste.dataset.taille=p.ordre.length;
  for (const j of p.joueurs) {
    const b=document.createElement("button");
    b.className="pion"+(j.id===moi()?" soi":""); b.type="button"; b.dataset.id=j.id;
    b.innerHTML=`<span class="numero"></span><span class="indice"></span>
      <span class="figurine">${mascotte(j.perso)}<i class="socle"></i><span class="place"></span></span>
      <span class="identite"><b>${esc(j.pseudo)}</b>${j.id===moi() && !essai?'<small>TOI</small>':""}<i></i></span>
      <span class="prise mobile" aria-hidden="true"></span><span class="bulle" hidden></span>`;
    pions.set(j.id,b); piste.append(b);
    tailleIndices.observe(b.querySelector(".indice"));
    tailleIndices.observe(b.querySelector(".identite"));
  }
}
function placerPions(ordre) {
  ordreAffiche=[...ordre];
  if(vertical.matches && ordre.every(id=>hauteurs.has(id))) repartir(ordre);
  const {nbPlaces}=etape(partie());
  ordre.forEach((id,i)=>{
    const b=pions.get(id);
    b.style.setProperty("--rang",i); texte(b.querySelector(".place"),i<nbPlaces?i+1:"–");
    b.setAttribute("aria-posinset",i+1);b.setAttribute("aria-setsize",ordre.length);
  });
  const a=ordre.indexOf(selection);
  texte("#cible",a>=0?nom(partie(),selection):"");
  $("#avant").disabled=a<=0;$("#apres").disabled=a<0 || a>=nbPlaces-1;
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
    try { await jeu.appel("viser",{serie:p.serie,manche:p.manche,statut:p.statut,version:p.version,cible:drag.cible,place}); }
    catch { /* Aucun impact sur le dépôt final. */ }
  },Math.max(85,240-(Date.now()-dernierApercu)));
}
function apercu({new:d}) {
  const p=partie();
  if (!enCours(p) || essai || mouvement || drag || !d || d.auteur===moi() || !peutBouger(p,d.auteur,d.id) || d.version!==p.version ||
      !Number.isInteger(d.place) || d.place<0 || d.place>=etape(p).nbPlaces || !pions.has(d.id)) return;
  const b=pions.get(d.id);
  if (b.dernierSurvol && b.dernierSurvol>=d.date) return;
  b.dernierSurvol=d.date;
  b.style.setProperty("--vise",d.place);
  if (vertical.matches && casesMobiles[d.place]) b.style.setProperty("--vise-y",casesMobiles[d.place].top+"px");
  b.classList.toggle("survol",p.ordre[d.place]!==d.id);
  clearTimeout(b.retour); b.retour=setTimeout(()=>b.classList.remove("survol"),1300);
}
function rendrePions(p) {
  const fin=p.statut==="revelation";
  const {actif,nbPlaces}=etape(p);
  piste.classList.toggle("revele",fin);
  p.ordre.forEach((id,i)=>{
    const b=pions.get(id), indice=p.indices[id];
    b.classList.remove("survol");
    b.querySelector(".indice").classList.toggle("longue",indice?.length>17);
    b.classList.toggle("pret",p.prets.includes(id));
    b.classList.toggle("attente",!indice && !fin);
    const mobile=peutBouger(p,moi(),id), aVenir=id!==actif && p.file_indices?.includes(id);
    b.classList.toggle("en-file",!!aVenir);
    b.classList.toggle("courant",actif===id);
    b.classList.toggle("deplacable",mobile);
    b.classList.toggle("choisi",mobile && selection===id);
    b.disabled=!mobile;
    if (mobile) b.setAttribute("aria-pressed",String(selection===id));
    else b.removeAttribute("aria-pressed");
    texte(b.querySelector(".indice"),indice||(id===actif?(id===moi()?"À toi !":"Écrit…"):aVenir || (!fin && !p.file_indices)?"…":"Sans indice"));
    const mention=fin?p.resultat.notes[id]+" sur 100":id===moi()?"toi, seuls les autres te classent":mobile?"déplacer":id===actif?"écrit":"";
    b.setAttribute("aria-label",[(i<nbPlaces?"Place "+(i+1):"En attente"),nom(p,id),indice,mention].filter(Boolean).join(", "));
    if (fin) {
      const correct=p.resultat.justes.includes(id);
      b.classList.toggle("juste",correct);
      b.style.setProperty("--temps",i*0.18+"s");
      texte(b.querySelector(".numero"),p.resultat.notes[id]+(correct?" ✓":" ×"));
    }
  });
  if ((!drag && !mouvement) || fin) placerPions(p.ordre);
  texte("#ordre-lecteur",nbPlaces?"Du plus haut au plus bas, "+p.ordre.slice(0,nbPlaces).map(id=>nom(p,id)).join(", "):"");
}

function rendre(p) {
  if (!p || p.statut==="salon" || p.statut==="finie") return;
  dernierSalon="";
  const nouvelle=cle(p)!==tourVu, fin=p.statut==="revelation";
  const {famille,question,bas,haut}=enonce(p.question);
  if (nouvelle) {
    if (drag) annulerGlisse();
    tourVu=cle(p); note=null; masque=false; dateEssai=0; drag=mouvement=destination=null; dernierMessage="";
    $("#texte").value=""; $("#message").value=""; $("#chat").hidden=true;
    $("#ouvrir-chat i").hidden=true; texte("#erreur-jeu",""); montrerNote();
    construire(p); son("depart");
    $("#famille").innerHTML=picto(famille.id)+" <span>"+esc(famille.nom)+"</span>";
    texte("#question",libelle(question));
    $("#haut").innerHTML="<b>100</b> "+esc(haut);$("#bas").innerHTML=esc(bas)+" <b>0</b>";
    if (!document.querySelector("dialog[open]")) window.scrollTo({top:0,behavior:"instant"});
  }
  if (essai) $("#vue-jeu").dataset.statut=p.statut;
  const {actif,position,nbPlaces}=etape(p);
  const final=p.statut==="placement", saisie=peutEcrire(p,moi());
  const etapeActuelle=[tourVu,p.statut,actif].join(":");
  const changement=etapeVue!==etapeActuelle;
  if (changement) {
    // Une réponse ne coupe ni un déplacement en cours ni le texte du joueur suivant.
    if (drag && !peutBouger(p,moi(),drag.cible)) annulerGlisse();
    if (fin || nouvelle) mouvement=destination=null;
    if (!peutBouger(p,moi(),selection) || (!drag && !mouvement && !final)) {
      selection=p.ordre.slice(0,nbPlaces).reverse().find(id=>peutBouger(p,moi(),id))||null;
    }
    etapeVue=etapeActuelle;
    if (!nouvelle && (final || saisie)) son("pret");
    else if (!nouvelle && !fin) son("clic");
    if (!saisie) { $("#texte").blur(); $("#texte").value=""; }
    if (!final) $("#chat").hidden=true;
    montrerNote();
    clearTimeout(reponseEssai);
    if (essai && actif && !saisie) {
      reponseEssai=setTimeout(()=>{
        if (essai && etapeVue===etapeActuelle) action("partenaire");
      },nbPlaces===1?700:1050);
    }
  }
  visible("#sortir-essai",!!essai);
  texte("#manche",essai?"Solo":`Manche ${p.manche} / ${p.reglages.manches}`);
  const {points,total}=score(p);
  texte("#score",essai?"":`${points} / ${total} pts`);
  texte("#phase",fin?"Résultat":final?"Classement":actif?"Indice "+(position+1)+"/"+p.ordre.length:"Indices");
  if (!fin) lireNote(p);
  rendrePions(p);
  if (vertical.matches && changement) {
    // Une arrivée ou une validation distante ne doit pas faire perdre la ligne qu’on lit.
    requestAnimationFrame(()=>{
      if (etapeVue!==etapeActuelle || !partie() || drag) return;
      if(fin || nouvelle || final) fenetrePiste.scrollTop=0;
      else if(actif) cadrer(partie().ordre.indexOf(actif));
    });
  }
  const ok=p.prets.includes(moi()), manipulation=peutBouger(p,moi(),selection);
  visible("#commandes",!fin);visible("#solution",fin);
  visible("#indice",saisie);visible("#deplacer",!fin && !saisie);
  visible("#deplacer .fleches",manipulation);
  visible("#attente",!fin && !saisie && !final);
  visible("#valider",final);
  visible("#cible",final && manipulation);
  visible("#ouvrir-chat",final && !essai);
  if (fin) {
    drag=null;piste.classList.remove("glisse");
    const nb=p.resultat.justes.length, parfait=nb===p.joueurs.length;
    texte("#verdict",parfait?"Ordre parfait !":`${nb} / ${p.ordre.length} à la bonne place`);
    texte("#correction",parfait?"Tout le monde marque un point !":"Bon ordre · "+p.resultat.solution.map(id=>nom(p,id)).join(" › "));
    texte("#suite",essai?"Thème suivant":p.manche===p.reglages.manches?"Voir le bilan":"Manche suivante");
    visible("#suite",p.hote===moi());
    if (dernierResultat!==tourVu) {
      dernierResultat=tourVu;
      const k=tourVu;
      setTimeout(()=>{if (k===tourVu && partie()?.statut==="revelation"){ son(parfait?"succes":"rate"); if (parfait) feter(); }},p.ordre.length*180+200);
    }
    texte("#consigne",p.hote===moi()?"":"L’hôte choisit quand continuer.");
  } else {
    $("#valider").disabled=!manipulation || !!mouvement || !!drag;
    $("#valider").classList.toggle("deja",ok);
    texte("#valider",(ok?"Validé ✓":"Je valide")+(essai?"":" · "+p.prets.length+"/"+p.ordre.length));
    const aBouge=derniereValidation && !ok && derniereValidation!==p.ordre.join() && !nouvelle;
    derniereValidation=ok?p.ordre.join():"";
    let consigne;
    if (saisie) consigne=vertical.matches?"Donne un indice qui colle à ta note.":"À toi de jouer ! Donne un exemple qui colle à ta note.";
    else if (final) {
      consigne=aBouge?"L’ordre a changé. Valide de nouveau.":ok?"Validé ! En attente des autres…":
        vertical.matches?"Glisse les cartes ou utilise les flèches.":"Glisse les autres du 100 vers le 0, puis valide.";
      if (!essai) discussion(p);
    } else {
      texte("#attente",actif?nom(p,actif)+" écrit…":"En attente des autres…");
      consigne=manipulation?(vertical.matches?"Tu peux déjà classer les indices.":"Tu peux déjà classer les réponses avec les flèches ou en les faisant glisser."):
        p.file_indices?.[1]===moi()?"Tu écris juste après. Prépare ton indice !":
        nbPlaces===1?"Le classement commence au deuxième indice.":"Chacun son tour. Seuls les autres te classent.";
    }
    texte("#consigne",consigne);
  }
}
// Relire uniquement la note privée en cas de coupure du réseau.
function tic(p) {
  if (!essai && enCours(p) && note==null) lireNote(p);
}

function fin(p) {
  if (dernierResultat==="fin"+p.serie) return;
  dernierResultat="fin"+p.serie; dernierSalon="";
  if(vertical.matches) window.scrollTo({top:0,behavior:"instant"});
  const {points,total,gagne,objectif}=score(p);
  $("#titre-fin").innerHTML=gagne?picto("trophee")+" Victoire collective !":"Encore un effort !";
  texte("#total",`${points} ${points>1?"places correctes":"place correcte"} sur ${total} · Objectif ${objectif}`);
  $("#celebration").innerHTML=p.joueurs.map(j=>mascotte(j.perso)).join("");
  $("#bilan").innerHTML=p.bilan.map((m,i)=>{
    const {famille,question}=enonce(m.question);
    return `<div><span>${picto(famille.id)} ${i+1} · ${esc(libelle(question))}</span><b>${m.justes.length} / ${p.joueurs.length}</b></div>`;
  }).join("");
  texte("#suite-fin",p.hote===moi()?"":"L’hôte peut relancer une partie.");
  if (gagne) { son("fin"); feter(); }
}

// Prévisualiser le nouvel ordre localement sous le doigt. Seul le dépôt est enregistré.
// Sérialiser les dépôts rapides : la dernière destination l'emporte toujours.
async function deplacer(place,cible=selection) {
  const p=partie();
  if (!peutBouger(p,moi(),cible) || !Number.isInteger(place) || place<0 || place>=etape(p).nbPlaces) return;
  const ancien=p.ordre.indexOf(cible);
  if (place===ancien && !mouvement) { placerPions(p.ordre);return; }
  son(place<ancien?"monter":"descendre");
  destination={place,cible}; placerPions(placer(p.ordre,cible,place));
  cadrer(place);
  if (mouvement) return;
  $("#valider").disabled=true;
  const k=tourVu;
  mouvement=k;
  while (mouvement===k && destination && peutBouger(partie(),moi(),destination.cible)) {
    const depot=destination; destination=null;
    await action("bouger",depot);
  }
  if(mouvement===k) {
    mouvement=destination=null;
    if (partie()) rendre(partie());
  }
}
function choisir(id) {
  if (!peutBouger(partie(),moi(),id)) return;
  selection=id;
  for (const [cid,b] of pions) {
    b.classList.toggle("choisi",id===cid);
    if (!b.disabled) b.setAttribute("aria-pressed",String(id===cid));
  }
  if (!mouvement) placerPions(partie().ordre);
}
function casePointee(e) {
  const r=piste.getBoundingClientRect(), n=partie().ordre.length;
  const derniere=etape(partie()).nbPlaces-1;
  if(vertical.matches && drag.lignes.length) {
    const index=drag.lignes.findIndex(c=>e.clientY-r.top<c.top+c.h);
    return index<0?derniere:Math.min(index,derniere);
  }
  const f=(e.clientX-r.left)/r.width;
  return Math.max(0,Math.min(derniere,Math.floor(f*n)));
}
piste.addEventListener("pointerdown",e=>{
  const b=e.target.closest(".pion"), cible=b?.dataset.id;
  if (drag || e.button!==0 || !e.isPrimary || !peutBouger(partie(),moi(),cible)) return;
  // S’il faut faire défiler la liste, le texte reste disponible pour le défilement natif.
  if (e.pointerType==="touch" && vertical.matches && fenetrePiste.classList.contains("deborde") &&
      !e.target.closest(".prise,.figurine")) return;
  for (const pion of pions.values()) pion.classList.remove("survol");
  choisir(cible);
  b.setPointerCapture(e.pointerId);
  $("#valider").disabled=true;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,b,cible,place:partie().ordre.indexOf(cible),
        lignes:casesMobiles,ancre:e.clientY-b.getBoundingClientRect().top,debut:false};
});
piste.addEventListener("pointermove",e=>{
  if (!drag || drag.id!==e.pointerId) return;
  const delta=vertical.matches?e.clientY-drag.y:e.clientX-drag.x;
  if (!drag.debut && Math.abs(delta)<5) return;
  drag.debut=true;drag.b.classList.add("traine");piste.classList.add("glisse");
  suivreDoigt(e);
  drag.yActuel=e.clientY;
  if (vertical.matches && !drag.animation) drag.animation=requestAnimationFrame(defiler);
});
function defiler() {
  if (!drag || !enCours(partie()) || !vertical.matches) return;
  drag.animation=null;
  const y=drag.yActuel, r=fenetrePiste.getBoundingClientRect();
  const delta=vitesseBord(y,r.top,r.bottom);
  if (!delta) return;
  const avant=fenetrePiste.scrollTop;
  fenetrePiste.scrollTop+=delta;
  if (avant===fenetrePiste.scrollTop) return;
  suivreDoigt({clientY:y});
  drag.animation=requestAnimationFrame(defiler);
}
function suivreDoigt(e) {
  const place=casePointee(e);
  if (place!==drag.place) {
    signaler(place);son("clic");drag.place=place;placerPions(placer(partie().ordre,drag.cible,place));
  }
  const r=piste.getBoundingClientRect();const n=partie().ordre.length;
  const d=vertical.matches?e.clientY-r.top-drag.ancre:e.clientX-r.left-r.width/(2*n);
  const nb=etape(partie()).nbPlaces;
  const max=vertical.matches?casesMobiles.slice(0,nb).reduce((sum,c)=>sum+c.h,0)-(hauteurs.get(drag.cible)||0):r.width*(nb-1)/n;
  drag.b.style.setProperty("--suivi",Math.max(0,Math.min(max,d))+"px");
}
function annulerGlisse() {
  cancelAnimationFrame(drag.animation);
  clearTimeout(attenteApercu);
  const {b}=drag; drag=null;
  piste.classList.remove("glisse"); b.classList.remove("traine"); b.style.removeProperty("--suivi");
}
function lacher(e) {
  if (!drag || e.pointerId!==drag.id) return;
  const {place,cible,debut}=drag;
  annulerGlisse();
  $("#valider").disabled=!!mouvement;
  if (e.type==="pointerup" && debut) deplacer(place,cible);
  else if(partie() && !mouvement) placerPions(partie().ordre);
}
for (const evenement of ["pointerup","pointercancel","lostpointercapture"]) piste.addEventListener(evenement,lacher);
piste.addEventListener("click",e=>{
  if (!e.detail || (vertical.matches && fenetrePiste.classList.contains("deborde"))) choisir(e.target.closest(".pion")?.dataset.id);
});
function pas(d) {
  if (!drag && peutBouger(partie(),moi(),selection)) deplacer(Number(pions.get(selection).style.getPropertyValue("--rang"))+d);
}
$("#avant").onclick=()=>pas(-1); $("#apres").onclick=()=>pas(1);
function fleches(){if (drag) annulerGlisse();piste.style.removeProperty("--espace");$("#texte").placeholder=vertical.matches?"Ton indice…":"Ton indice, sans donner ta note…";texte("#avant",vertical.matches?"↑":"←");texte("#apres",vertical.matches?"↓":"→");if(enCours(partie())) rendre(partie());}
fleches();vertical.addEventListener("change",fleches);
document.addEventListener("keydown",e=>{
  if (e.key==="Escape") $("#chat").hidden=true;
  if (!enCours(partie()) || e.target.closest("input,textarea,dialog,[contenteditable]") || $("dialog[open]") || e.altKey || e.ctrlKey || e.metaKey) return;
  if (drag || !peutBouger(partie(),moi(),selection)) return;
  if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) {
    e.preventDefault();pas(["ArrowLeft","ArrowUp"].includes(e.key)?-1:1);
  }
  if (/^[1-8]$/.test(e.key)) deplacer(Number(e.key)-1);
});
function envoyer(form,champ,type) {
  $(form).onsubmit=async e=>{
    e.preventDefault();
    const input=$(champ), val=input.value.trim(), bouton=$(form+" button");
    if (!val || bouton.disabled || (type==="indice"?!peutEcrire(partie(),moi()):partie()?.statut!=="placement")) return;
    if (/^[^\p{L}]*\d[^\p{L}]*$/u.test(val) || /\d\s*(?:\/|sur)\s*100/i.test(val)) {erreur("Garde ta note secrète ! Donne un exemple.");return;}
    input.blur();bouton.disabled=true;
    const succes=await action(type,{texte:val});
    if (succes && (type==="message" || partie()?.indices?.[moi()])) {input.value=""; son("clic");}
    else if (succes && enCours(partie())) erreur("La partie a changé. Vérifie ton tour.");
    bouton.disabled=type==="indice" && !peutEcrire(partie(),moi());
  };
}
envoyer("#indice","#texte","indice");envoyer("#dire","#message","message");
$("#valider").onclick=async()=>{
  const p=partie();
  if (mouvement || drag || p?.statut!=="placement") return;
  const valide=!p.prets.includes(moi());
  $("#valider").disabled=true;
  if (valide) son("pret");
  await action("pret",{valide,ordre:p.ordre});
  if (partie()?.statut==="placement" && !mouvement && !drag) $("#valider").disabled=false;
};
$("#suite").onclick=async()=>{
  $("#suite").disabled=true;await action("suite");$("#suite").disabled=false;
};

// Discussion limitée à la manche et aux participants.
$("#ouvrir-chat").onclick=()=>{ $("#chat").hidden=!$("#chat").hidden;$("#ouvrir-chat i").hidden=true;$("#messages").scrollTop=9999; };
$("#chat .fermeture").onclick=()=>$("#chat").hidden=true;
$("#reactions").innerHTML=["😂","🔥","👀","👍","Plus haut","Plus bas"].map(x=>`<button>${x}</button>`).join("");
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
    rendu:{salon,jeu:rendre,fin},tic,
    avantRendu(p,avant){essai=null;if (p.statut==="salon") {tourVu="";if(avant?.id!==p.id) dernierSalon="";}}
  });
  if (new URLSearchParams(location.search).has("code")) BG.pret.then(()=>{if(!BG.joueur) BG.ouvrirPseudo();});
} else {
  const horsLigne=e=>{e.preventDefault();texte("#erreur-accueil","Le réseau est indisponible. Réessaie ou joue la manche d’essai.");};
  $("#creer").onclick=$("#form-rejoindre").onsubmit=horsLigne;
}
