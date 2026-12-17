import {DUREE_TOUR,tempsRestant,actualiserTour,normaliser,chercherJoueurs,preparerRecherche,nouvellePartie,jouer,passer,correspond,remplitCritere} from "./moteur.js?v=chrono-30-1";
import {chargerRepertoire} from "./repertoire.js?v=repertoire-1";
const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dialog=$("#dialog-joueur"),champ=$("#champ-joueur"),dialogCritere=$("#dialog-critere");
let catalogue,jeu,partieLocale=null,envoi=false,configEnCours=false,demandeCreation=false;
let celluleChoisie=null,versionChoisie=null,selection=null,propositions=[],indexSuggestion=-1,varianteChoisie="mix",solutions=false;
let matchAffiche=null,renduCle=null,dernierEtat=null,poseAnimee=null,toastTimer=null,finAnimee=null,sonActif=false;
const clubs=new Map(),criteres=new Map(),joueurs=new Map();
const etat=()=>partieLocale||jeu?.partie;
const monTour=p=>!!partieLocale||p.joueurs[p.tour]?.id===jeu?.moi?.id;
const types={club:"CLUB",pays:"NATIONALITÉ",coach:"ENTRAÎNÉ PAR",competition:"A JOUÉ EN",palmares:"PALMARÈS"};
try{varianteChoisie=localStorage.getItem("bg_mf_variante")==="classique"?"classique":"mix";sonActif=localStorage.getItem("bg_mf_sons")==="on";}catch{}
function poser(sel,html){const e=typeof sel==="string"?$(sel):sel;if(e&&e.dataset.rendu!==html){e.innerHTML=html;e.dataset.rendu=html;}return e;}
function visuel(c){return '<span class="visuel-critere '+esc(c.type)+(c.image?'':' image-indisponible')+'">'+(c.image?'<img src="'+esc(c.image)+'" alt="" decoding="async">':'<span>'+esc(c.court?.slice(0,3)||"?")+'</span>')+'</span>';}
function critere(id){return criteres.get(id)||{id,nom:id,court:id,type:"club",image:null,aide:"Un passage en équipe première est nécessaire."};}
function photo(j,classe="",lazy=true){return j?.photo?'<img class="'+classe+'" src="'+esc(j.photo)+'" alt="" decoding="async"'+(lazy?' loading="lazy"':'')+'>':"";}
function entete(c,ligne=false,demo=false){const tag=demo?"div":"button";return '<'+tag+' class="critere-entete'+(ligne?' critere-ligne':'')+'"'+(!demo?' type="button" data-critere="'+esc(c.id)+'" aria-label="'+esc(c.nom+". "+c.aide)+'"':'')+'>'+visuel(c)+'<span class="type-critere">'+types[c.type]+'</span><span class="nom-critere">'+esc(c.court||c.nom)+'</span></'+tag+'>';}
function symbole(equipe){return '<svg class="forme-equipe" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" aria-hidden="true" focusable="false">'+(equipe?'<circle cx="32" cy="32" r="21"/>':'<path d="M14 14 50 50M50 14 14 50"/>')+'</svg>';}
function contenuCase(prise){const j=joueurs.get(prise.id);return '<span class="silhouette-foot" aria-hidden="true"></span>'+photo(j,"photo-footballeur")+'<span class="marque-equipe" aria-hidden="true">'+symbole(prise.equipe)+'</span><span class="nom-footballeur">'+esc(prise.nom)+'</span>';}
function grilleHTML(p,demo=false){
 const active=p.statut==="jeu"&&monTour(p)&&!envoi&&!horsDelai(p);let html='<div class="coin-grille" aria-hidden="true"><b>↘</b><span>FAIS LE LIEN</span></div>';
 for(const id of p.clubs)html+=entete(critere(id),false,demo);
 for(let row=0;row<3;row++){
  const c=critere(p.pays[row]);html+=entete(c,true,demo);
  for(let col=0;col<3;col++){const i=row*3+col,prise=p.cases[i],tag=demo?"div":"button";
   const nom=critere(p.clubs[col]).nom+" × "+c.nom;
   const classes="case-foot"+(prise?" prise":"")+(!active&&!prise&&!demo?" attente":"")+(p.ligne?.includes(i)?" gagnante":"")+(poseAnimee?.cle===renduCle&&poseAnimee.i===i&&!demo?" nouvelle-pose":"");
   let content=prise?contenuCase(prise):'<span class="plus" aria-hidden="true">+</span><span class="invitation-case" aria-hidden="true">À toi de jouer</span>';
   if(!prise&&solutions&&p.statut==="finie"&&!demo){const ids=catalogue.joueurs.filter(j=>correspond(j,p,i)&&(!p.reglages?.unique||!p.cases.some(x=>x?.id===j.id)));content='<span class="solution-case">'+ids.slice(0,2).map(j=>'<span>'+esc(j.nom)+'</span>').join("")+(ids.length>2?'<small>et '+(ids.length-2)+' autres</small>':'')+(!ids.length?'<small>Tous les noms possibles ont déjà été utilisés.</small>':'')+'</span>';}
   html+='<'+tag+' class="'+classes+'"'+(demo?"":' type="button" data-case="'+i+'" data-ligne="'+row+'" data-colonne="'+col+'" aria-label="'+esc(nom+(prise?" : "+prise.nom+", "+(prise.equipe?"rond":"croix"):" : case libre"))+'"'+(!prise&&!active?' disabled':""))+(prise?' data-equipe="'+prise.equipe+'"':"")+'>'+content+'</'+tag+'>';
  }
 }return html;
}
function rendreDemo(){
 const p={statut:"finie",clubs:["real","barca","psg"],pays:["fr","br","ar"],cases:Array(9).fill(null),ligne:[0,1,2]};
 const ids=["zinedine-zidane","thierry-henry","kylian-mbappe","vinicius-junior",null,"neymar",null,"lionel-messi",null];
 ids.forEach((id,i)=>{if(id){const j=joueurs.get(id);p.cases[i]={id,nom:j.nom,equipe:i<3?0:1};}});
 poser("#demo-grille",grilleHTML(p,true));
}
const bandeTour=$(".bande-tour"), chronos=[...document.querySelectorAll(".chrono-tour")];
const maintenant=()=>partieLocale?Date.now():jeu.maintenant();
const horsDelai=p=>p.statut==="jeu" && p.fin_phase && tempsRestant(p,maintenant())===0;
let derniereSeconde=null;
function afficherChrono(p,t){
 const actif=p.statut==="jeu" && !!p.fin_phase;
 const reste=actif?tempsRestant(p,t):0;
 const secondes=actif?Math.ceil(reste/1000):null;
 if(actif)bandeTour.style.setProperty("--temps",reste/DUREE_TOUR);
 if(secondes===derniereSeconde)return;
 derniereSeconde=secondes;
 const urgent=actif && secondes<=5;
 bandeTour.classList.toggle("en-cours",actif);
 bandeTour.classList.toggle("urgent",urgent);
 for(const chrono of chronos){
  chrono.hidden=!actif;
  chrono.classList.toggle("urgent",urgent);
  if(actif)chrono.lastElementChild.textContent=secondes+" s";
 }
 if(actif && !reste){
  // La décision et la mise à jour des deux écrans appartiennent au serveur.
  $("#passer").disabled=true;
  $("#valider-joueur").disabled=true;
  if(dialog.open)dialog.close();
  if(dialogCritere.open)dialogCritere.close();
  document.querySelectorAll("#grille .case-foot:not(.prise)").forEach(b=>b.disabled=true);
 }
}
function ticLocal(){
 if(partieLocale?.statut!=="jeu")return;
 const t=Date.now(), suivant=actualiserTour(partieLocale,t);
 if(suivant!==partieLocale){
  partieLocale=suivant;
  rendrePartie(suivant);
 }else afficherChrono(partieLocale,t);
}
setInterval(ticLocal,150);
function synchroniser(){
 if(partieLocale)ticLocal();
 else if(jeu?.partie?.statut==="jeu")afficherChrono(jeu.partie,jeu.maintenant());
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)synchroniser();});
window.addEventListener("pageshow",synchroniser);
function rendrePartie(p){
 if(!p||!catalogue)return;
 jeu.montrer("jeu");
 const match=p.id+":"+p.numero,cle=match+":"+p.version,nouveau=cle!==renduCle,avant=dernierEtat;
 if(matchAffiche!==match){matchAffiche=match;solutions=false;poseAnimee=null;window.scrollTo({top:0,behavior:"instant"});}
 if(nouveau&&avant&&avant.match===match){const i=p.cases.findIndex((c,i)=>c&&!avant.cases[i]);if(i>=0)poseAnimee={cle,i};}
 renduCle=cle;
 const fini=p.statut==="finie",active=!fini&&monTour(p)&&!envoi&&!horsDelai(p);
 if(dialogCritere.open&&nouveau)dialogCritere.close();
 if(dialog.open&&(fini||versionChoisie!==p.version||(!monTour(p)&&!$("#recherche-joueur").hidden)))dialog.close();
 $("#mode-partie").textContent=(partieLocale?"DUEL SUR LE MÊME ÉCRAN":"DUEL EN LIGNE")+" · "+(p.reglages?.variante==="mix"?"MIX FOOT":"CLASSIQUE");
 $("#code-match").textContent=p.code?"SALON "+p.code:"MANCHE "+p.numero;
 $("#grille").setAttribute("aria-label","Grille de morpion, "+p.pays.map(id=>critere(id).nom).join(", ")+" en lignes et clubs en colonnes");
 $("#grille").dataset.joueur=p.tour;
 $("#tour").textContent=fini?(p.gagnant===null?"Coup de sifflet final.":p.joueurs[p.gagnant].pseudo+" a trouvé l’alignement !"):active?(partieLocale?p.joueurs[p.tour].pseudo+", à toi de jouer.":"À toi de jouer. Choisis une case."):envoi?"L’arbitre vérifie ta réponse…":"Au tour de "+p.joueurs[p.tour].pseudo+".";
 $(".terrain").dataset.tour=p.tour;
 $("#compteur-cases").textContent=p.cases.filter(Boolean).length+" / 9 CASES";
 const scores=p.joueurs.map((j,i)=>'<div class="equipe equipe-'+i+(!fini&&p.tour===i?' active':'')+'"><span class="symbole" aria-label="'+(i?"Ronds":"Croix")+'">'+symbole(i)+'</span><span class="identite"><span class="pseudo">'+esc(j.pseudo)+'</span><small>'+(!partieLocale&&j.id===jeu.moi?.id?"Toi · ":"")+(i?"Les ronds":"Les croix")+'</small></span><strong class="score" aria-label="'+(p.scores[i]||0)+' victoire(s)">'+(p.scores[i]||0)+'</strong></div>');
 poser("#tableau-score",scores[0]+'<div class="score-centre"><strong>VS</strong><small>Manche '+p.numero+'</small></div>'+scores[1]);
 poser("#grille",grilleHTML(p));
 $("#evenement").textContent=p.dernier_evenement||"";
 $("#passer").hidden=fini;$("#passer").disabled=!active;
 $("#passer").textContent=p.passes===1?"Passer et finir sur un nul":partieLocale?"Passer le tour":"Passer mon tour";
 $("#revanche").hidden=!fini||(!partieLocale&&p.hote!==jeu.moi?.id);$("#revanche").disabled=envoi;
 $("#voir-solutions").hidden=!fini;$("#voir-solutions").textContent=solutions?"Masquer les réponses":"Voir les réponses possibles";
 $("#sortir-local").hidden=!partieLocale;$("#retour-en-ligne").hidden=!!partieLocale||!fini;
 $("#resultat-match").hidden=!fini;
 if(fini){$("#resultat-icone").textContent=p.gagnant===null?"=":"★";$("#resultat-titre").textContent=p.gagnant===null?"Match nul. La revanche ?":p.joueurs[p.gagnant].pseudo+" remporte la manche !";$("#resultat-detail").textContent=p.gagnant===null?"Vous vous êtes neutralisés. Une nouvelle grille vous attend.":p.hote!==jeu.moi?.id&&!partieLocale?"L’hôte peut lancer la revanche.":"Trois alignés. Bien joué ! On remet ça ?";}
 afficherChrono(p,maintenant());
 rendreHistorique(p);
 if(nouveau&&avant&&avant.match===match&&p.historique?.[0]?.tour!==avant.dernierTour){const h=p.historique?.[0];if(h?.type==="temps"){afficherToast(fini?"Temps écoulé. Match nul !":"Temps écoulé pour "+p.joueurs[h.equipe].pseudo+".",true);son("rate");}if(h?.type==="jouer"){afficherToast(h.valide?"Bien vu ! "+h.nom+" prend la case.":"Ce nom ne remplit pas les deux critères. La main passe.",!h.valide);son(h.valide?"juste":"rate");}}
 if(fini&&p.gagnant!==null&&finAnimee!==match){finAnimee=match;confettis();son("victoire");}
 requestAnimationFrame(placerLigne);
 dernierEtat={match,cases:p.cases.map(c=>c?.id||null),dernierTour:p.historique?.[0]?.tour};
 if(partieLocale)sauverLocal();
}
function titreCoup(c){return c.type==="temps"?"Temps écoulé":c.type==="passer"?"Tour passé":c.nom;}
function rendreHistorique(p){
 const h=p.historique||[];$("#nombre-coups").textContent=p.coups||0;
 poser("#historique-coups",h.length?h.slice(0,7).map(c=>'<div class="ligne-coup'+(!c.valide?' rate':'')+'" data-equipe="'+c.equipe+'"><span class="mini-marque">'+symbole(c.equipe)+'</span><span class="texte-coup"><b>'+esc(titreCoup(c))+'</b><small>'+esc(p.joueurs[c.equipe]?.pseudo)+" · Tour "+c.tour+'</small></span><span class="statut-coup" aria-label="'+(c.valide?"Bonne réponse":"Tour passé ou réponse incorrecte")+'">'+(c.valide?"✓":c.type==="jouer"?"×":"↷")+'</span></div>').join(""):'<p class="historique-vide">Les premières actions apparaîtront ici.</p>');
 const c=h[0];
 if(!c){poser("#dernier-coup",'<div class="aucun-coup"><span aria-hidden="true">⚽</span><h2>Le match est lancé.</h2><p>Qui va ouvrir le score ?</p></div>');return;}
 const j=joueurs.get(c.joueur),nom=p.joueurs[c.equipe]?.pseudo||"Un joueur";
 let message=c.type!=="jouer"?(p.statut==="finie"?"Deux tours passés de suite. Match nul.":"La main passe à l’adversaire."):c.valide?"La case appartient maintenant à "+nom+".":"Ce joueur ne relie pas les deux critères.";
 if(c.type==="jouer"&&!c.valide&&j){const club=clubs.get(p.clubs[c.case%3]),r=critere(p.pays[Math.floor(c.case/3)]);message=!j.clubs.includes(club.id)?"Pas de passage en équipe première à "+club.nom+".":!remplitCritere(j,r.id)?"Le critère « "+r.nom+" » n’est pas rempli.":message;}
 poser("#dernier-coup",'<div class="retour-coup'+(!c.valide?' rate':'')+'">'+(j?'<div class="avatar-coup">'+photo(j,"",false)+'</div>':'<div class="avatar-coup"></div>')+'<div><span class="qui-joue">'+esc(nom)+'</span><h2>'+esc(titreCoup(c))+'</h2><span class="etat-coup">'+(c.type==="temps"?"30 SECONDES ÉCOULÉES":c.type==="passer"?"ON PASSE LA MAIN":c.valide?"CASE VALIDÉE ✓":"HORS JEU ×")+'</span></div><p class="message-coup">'+esc(message)+'</p></div>');
}
function placerLigne(){
 const p=etat(),svg=$("#ligne-victoire"),line=svg.querySelector("line");
 if(!p?.ligne?.length){svg.classList.remove("visible");return;}
 const a=$("#grille [data-case='"+p.ligne[0]+"']"),b=$("#grille [data-case='"+p.ligne[2]+"']");if(!a||!b)return;
 const r=$(".cadre-grille").getBoundingClientRect(),ar=a.getBoundingClientRect(),br=b.getBoundingClientRect();
 svg.setAttribute("viewBox","0 0 "+r.width+" "+r.height);line.setAttribute("x1",ar.left-r.left+ar.width/2);line.setAttribute("y1",ar.top-r.top+ar.height/2);line.setAttribute("x2",br.left-r.left+br.width/2);line.setAttribute("y2",br.top-r.top+br.height/2);svg.dataset.equipe=p.gagnant;svg.classList.add("visible");
}
function afficherToast(texte,rate=false){clearTimeout(toastTimer);$("#toast").textContent=texte;$("#toast").classList.toggle("rate",rate);$("#toast").hidden=false;toastTimer=setTimeout(()=>{$("#toast").hidden=true;},3800);}
function confettis(){if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;const colors=["#e2f78b","#acd8ff","#fff2b0","#90d5a5"];$("#confettis").innerHTML=Array.from({length:28},(_,i)=>'<i class="confetti" style="left:'+(8+(i*29%85))+'%;top:'+(12+(i*13%25))+'%;background:'+colors[i%4]+';--dx:'+((i%2?-1:1)*(35+i*5))+'px;--dy:'+(150+i*9)+'px;--rot:'+(i*47)+'deg;animation-delay:'+(i%6*.04)+'s"></i>').join("");setTimeout(()=>{$("#confettis").replaceChildren();},2200);}
function son(type){if(!sonActif)return;try{const f=type==="juste"?[523,784]:type==="rate"?[190]:[523,659,784,1046];f.forEach((n,i)=>setTimeout(()=>window.BG?.son?.(n,type==="victoire"?.18:.1,"triangle",.035),i*90));}catch{}}
function afficherSon(){$("#sons").setAttribute("aria-pressed",String(sonActif));$("#sons").setAttribute("aria-label",sonActif?"Couper les sons":"Activer les sons");}
$("#sons").addEventListener("click",()=>{sonActif=!sonActif;afficherSon();try{localStorage.setItem("bg_mf_sons",sonActif?"on":"off");}catch{}if(sonActif)son("juste");});afficherSon();
function majModes(){
 document.querySelectorAll(".modes-choix [data-variante]").forEach(b=>{b.classList.toggle("selectionne",b.dataset.variante===varianteChoisie);b.setAttribute("aria-pressed",String(b.dataset.variante===varianteChoisie));});
}
$(".modes-choix").addEventListener("click",e=>{const b=e.target.closest("[data-variante]");if(!b)return;varianteChoisie=b.dataset.variante;try{localStorage.setItem("bg_mf_variante",varianteChoisie);}catch{}majModes();});majModes();
$("#creer").addEventListener("click",()=>{demandeCreation=true;},{capture:true});
function rendreSalon(p){
 const h=p.hote===jeu.moi?.id,r=p.reglages||{variante:"classique"};
 $("#salon-info").textContent=p.joueurs.length<2?"En attente de ton adversaire…":h?"Les deux joueurs sont prêts.":"L’hôte va lancer le match.";
 $("#lancer").disabled=p.joueurs.length!==2||configEnCours;
 poser("#reglages-variante",["classique","mix"].map(v=>'<button type="button" data-config-variante="'+v+'" class="mode-bouton'+(r.variante===v?' selectionne':'')+'" aria-pressed="'+(r.variante===v)+'"'+(!h||configEnCours?' disabled':'')+'><span>'+(v==="mix"?"Mix Foot":"Classique")+'</span><small>'+(v==="mix"?"Clubs, sélections, coachs et compétitions":"Les clubs contre les sélections nationales")+'</small></button>').join(""));
 $("#reglages-info").textContent=configEnCours?"Mise à jour des réglages…":h?"Tu peux changer de mode avant le coup d’envoi.":"L’hôte choisit les critères de la grille.";
 if(demandeCreation&&h){demandeCreation=false;queueMicrotask(()=>configurer(varianteChoisie));}
}
async function configurer(variante){if(configEnCours||!jeu.partie||jeu.partie.statut!=="salon")return;configEnCours=true;rendreSalon(jeu.partie);$("#erreur-salon").textContent="";try{jeu.recevoir(await jeu.appel("configurer",{variante,unique:true}));}catch(e){$("#erreur-salon").textContent=e.message;}finally{configEnCours=false;jeu.rendu();}}
$("#reglages-variante").addEventListener("click",e=>{const b=e.target.closest("[data-config-variante]");if(b&&!b.disabled)configurer(b.dataset.configVariante);});
function dejaJoue(j,p=etat()){return p?.reglages?.unique!==false&&p?.cases.some(c=>c?.id===j.id);}
function afficherSuggestions(){
 selection=null;indexSuggestion=-1;champ.removeAttribute("aria-activedescendant");$("#selection-joueur").hidden=true;
 propositions=chercherJoueurs(catalogue.joueurs,champ.value,16);
 const zone=$("#suggestions");zone.hidden=!propositions.length;champ.setAttribute("aria-expanded",String(!zone.hidden));
 zone.innerHTML=propositions.map((j,i)=>'<button class="suggestion-foot'+(dejaJoue(j)?' deja-joue':'')+'" id="suggestion-'+i+'" type="button" role="option" aria-selected="false" tabindex="-1" data-suggestion="'+i+'"'+(dejaJoue(j)?' disabled':"")+'><span class="avatar-suggestion">'+photo(j)+'</span><span class="suggestion-nom">'+esc(j.nom)+(propositions.some(autre=>autre.id!==j.id&&normaliser(autre.nom)===normaliser(j.nom))?'<small> · '+esc(j.naissance||critere(j.pays).nom)+'</small>':'')+'</span>'+(dejaJoue(j)?'<small>Déjà joué</small>':'<span class="fleche" aria-hidden="true">↗</span>')+'</button>').join("");
 $("#aide-recherche").textContent=normaliser(champ.value).length<2?"Tape au moins deux lettres.":propositions.length?"Choisis ton joueur dans la liste.":"Aucun joueur trouvé. Essaie son nom de famille.";
 $("#erreur-reponse").textContent="";$("#valider-joueur").disabled=!normaliser(champ.value).length||envoi;
}
function choisirSuggestion(i){
 const j=propositions[i];if(!j||dejaJoue(j))return;selection=j;champ.value=j.nom;$("#suggestions").hidden=true;champ.setAttribute("aria-expanded","false");champ.removeAttribute("aria-activedescendant");
 poser("#selection-joueur",photo(j,"",false)+'<div><strong>'+esc(j.nom)+'</strong><small>À toi de valider ton intuition.</small></div>');
 $("#selection-joueur").hidden=false;$("#aide-recherche").textContent="Prêt à prendre cette case ?";$("#valider-joueur").disabled=false;$("#valider-joueur").focus({preventScroll:true});
}
function ouvrirCase(i){
 const p=etat();if(!p||envoi)return;
 const prise=p.cases[i];if(!prise&&(p.statut!=="jeu"||!monTour(p)||horsDelai(p)))return;
 celluleChoisie=i;versionChoisie=p.version;selection=null;propositions=[];indexSuggestion=-1;champ.value="";
 const a=critere(p.clubs[i%3]),b=critere(p.pays[Math.floor(i/3)]);
 poser("#criteres-dialog",[a,b].map((c,k)=>(k?'<span class="croisement" aria-hidden="true">×</span>':"")+'<div class="critere-dialog">'+visuel(c)+'<span class="texte-critere"><small>'+types[c.type]+'</small><b>'+esc(c.court||c.nom)+'</b></span></div>').join(""));
 $("#critere-case").textContent=a.nom+" × "+b.nom;$("#titre-case").textContent=prise?"Bien vu.":"Qui prends-tu ?";$("#dialog-genre").textContent=prise?"LA FICHE DU JOUEUR":"LE JOUEUR QUI FAIT LE LIEN";
 $("#recherche-joueur").hidden=!!prise;$("#fiche-joueur").hidden=!prise;
 if(prise){const j=joueurs.get(prise.id);poser("#fiche-joueur",photo(j,"portrait-fiche",false)+'<div class="nom-fiche">'+esc(prise.nom)+'</div><p>Cette case a été prise par <strong>'+esc(p.joueurs[prise.equipe].pseudo)+'</strong>.</p><div class="clubs-fiche">'+(j?.clubs||[]).map(id=>'<span title="'+esc(clubs.get(id)?.nom)+'"><img src="'+esc(clubs.get(id)?.image)+'" alt="'+esc(clubs.get(id)?.nom)+'"></span>').join("")+'</div><p>Ses clubs présents dans le jeu.</p>');}
 else{$("#erreur-reponse").textContent="";$("#suggestions").hidden=true;$("#selection-joueur").hidden=true;$("#aide-recherche").textContent="Tape au moins deux lettres.";champ.setAttribute("aria-expanded","false");champ.removeAttribute("aria-activedescendant");$("#valider-joueur").disabled=true;}
 dialog.showModal();if(!prise)champ.focus();
}
dialog.addEventListener("close",()=>{const b=$("#grille [data-case='"+celluleChoisie+"']");if(b&&!b.disabled)b.focus({preventScroll:true});});
$("#fermer-case").addEventListener("click",()=>dialog.close());
dialog.addEventListener("click",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
$("#grille").addEventListener("click",e=>{const tile=e.target.closest("[data-case]"),c=e.target.closest("[data-critere]");if(tile&&!tile.disabled)ouvrirCase(Number(tile.dataset.case));if(c)ouvrirCritere(c.dataset.critere);});
function ouvrirCritere(id){const c=critere(id);poser("#image-critere",visuel(c));$("#type-critere").textContent=types[c.type];$("#titre-critere").textContent=c.nom;$("#detail-critere").textContent=c.aide;dialogCritere.showModal();}
$("#fermer-critere").addEventListener("click",()=>dialogCritere.close());$("#compris").addEventListener("click",()=>dialogCritere.close());
let caseSurvolee=null;
function survol(i){if(caseSurvolee===i)return;caseSurvolee=i;const p=etat();$("#grille").querySelectorAll(".survole").forEach(e=>e.classList.remove("survole"));if(i===null||!p){$("#apercu-case").innerHTML='<span aria-hidden="true">↖</span> Choisis une case et fais le lien.';return;}const r=Math.floor(i/3),c=i%3;$("#grille").querySelector('[data-critere="'+p.clubs[c]+'"]')?.classList.add("survole");$("#grille").querySelector('[data-critere="'+p.pays[r]+'"]')?.classList.add("survole");$("#apercu-case").innerHTML='<b>'+esc(critere(p.clubs[c]).nom)+'</b> <span aria-hidden="true">×</span> <b>'+esc(critere(p.pays[r]).nom)+'</b>';}
$("#grille").addEventListener("pointerover",e=>{const t=e.target.closest("[data-case]");if(t)survol(Number(t.dataset.case));});$("#grille").addEventListener("pointerleave",()=>survol(null));$("#grille").addEventListener("focusin",e=>{const t=e.target.closest("[data-case]");if(t)survol(Number(t.dataset.case));});
champ.addEventListener("input",afficherSuggestions);
$("#suggestions").addEventListener("click",e=>{const b=e.target.closest("[data-suggestion]");if(b&&!b.disabled)choisirSuggestion(Number(b.dataset.suggestion));});
champ.addEventListener("keydown",e=>{
 if(["ArrowDown","ArrowUp"].includes(e.key)&&propositions.length&&!$("#suggestions").hidden){e.preventDefault();const step=e.key==="ArrowDown"?1:-1;for(let n=0;n<propositions.length;n++){indexSuggestion=indexSuggestion<0?(step===1?0:propositions.length-1):(indexSuggestion+step+propositions.length)%propositions.length;if(!dejaJoue(propositions[indexSuggestion]))break;}
  if(dejaJoue(propositions[indexSuggestion]))return;$("#suggestions").querySelectorAll("[role=option]").forEach((el,i)=>el.setAttribute("aria-selected",String(i===indexSuggestion)));champ.setAttribute("aria-activedescendant","suggestion-"+indexSuggestion);$("#suggestion-"+indexSuggestion)?.scrollIntoView({block:"nearest"});
 }
 if(e.key==="Enter"&&indexSuggestion>=0&&!$("#suggestions").hidden){e.preventDefault();choisirSuggestion(indexSuggestion);}
 if(e.key==="Escape"&&!$("#suggestions").hidden){e.preventDefault();e.stopPropagation();$("#suggestions").hidden=true;champ.setAttribute("aria-expanded","false");}
});
$("#form-joueur").addEventListener("submit",e=>{e.preventDefault();if(!selection){const q=normaliser(champ.value),exacts=catalogue.joueurs.filter(j=>normaliser(j.nom)===q||normaliser(j.alias)===q),other=exacts.length?exacts:catalogue.joueurs.filter(j=>q.length>=3&&normaliser(j.nom).endsWith(" "+q));if(other.length===1)selection=other[0];}if(!selection){$("#erreur-reponse").textContent="Choisis un joueur dans la liste.";return;}if(dejaJoue(selection)){$("#erreur-reponse").textContent="Ce joueur a déjà sa case. Choisis un autre nom.";return;}actionMatch("jouer",{case:celluleChoisie,joueur:selection.id});});
async function actionMatch(action,options={}){
 const p=etat();if(!p||envoi)return;
 if(horsDelai(p)){synchroniser();return;}
 envoi=true;$("#erreur-jeu").textContent="";$("#valider-joueur").disabled=true;
 champ.disabled=true;rendrePartie(p);
 try{
  if(partieLocale){if(action==="jouer"){if(versionChoisie!==p.version)throw Error("La grille a changé. Choisis à nouveau ta case.");partieLocale=jouer(p,options.case,joueurs.get(options.joueur));}if(action==="passer")partieLocale=passer(p);if(action==="rejouer"){partieLocale=nouvellePartie(catalogue,p.joueurs,p);solutions=false;finAnimee=null;}if(dialog.open)dialog.close();rendrePartie(partieLocale);}
  else{const response=await jeu.appel(action,{...options,version:action==="jouer"?versionChoisie:p.version});if(dialog.open)dialog.close();jeu.recevoir(response);}
 }catch(e){$(dialog.open?"#erreur-reponse":"#erreur-jeu").textContent=e.message||"Connexion interrompue. Réessaie.";}
 finally{envoi=false;champ.disabled=false;$("#valider-joueur").disabled=false;if(etat())rendrePartie(etat());}
}
$("#passer").addEventListener("click",()=>actionMatch("passer"));$("#revanche").addEventListener("click",()=>actionMatch("rejouer"));
$("#voir-solutions").addEventListener("click",()=>{if(etat()?.statut!=="finie")return;solutions=!solutions;rendrePartie(etat());});
$("#meme-ecran").addEventListener("click",()=>{const f=$("#form-local");f.hidden=!f.hidden;$("#meme-ecran").setAttribute("aria-expanded",String(!f.hidden));if(!f.hidden)$("#nom-croix").focus({preventScroll:true});});
$("#form-local").addEventListener("submit",e=>{e.preventDefault();if(!catalogue||!jeu)return;const noms=[$("#nom-croix").value,$("#nom-rond").value].map((s,i)=>({id:"local-"+i,pseudo:s.trim()||"Joueur "+(i+1)}));partieLocale=nouvellePartie(catalogue,noms,null,{variante:varianteChoisie,unique:true});dernierEtat=null;finAnimee=null;rendrePartie(partieLocale);});
$("#sortir-local").addEventListener("click",()=>{if(dialog.open)dialog.close();sauverLocal();partieLocale=null;dernierEtat=null;matchAffiche=null;jeu.montrer("accueil");verifierSauvegarde();});
function sauverLocal(){if(!partieLocale)return;try{sessionStorage.setItem("bg_mf_local_v2",JSON.stringify(partieLocale));}catch{}}
function lireLocal(){try{const p=JSON.parse(sessionStorage.getItem("bg_mf_local_v2"));if(p&&["jeu","finie"].includes(p.statut)&&p.cases?.length===9&&p.joueurs?.length===2&&p.clubs?.every(c=>clubs.has(c))&&p.pays?.every(c=>criteres.has(c))&&p.cases.every(c=>!c||joueurs.has(c.id)))return p;}catch{}return null;}
function verifierSauvegarde(){$("#reprendre-local").hidden=!lireLocal();}
$("#reprendre-local").addEventListener("click",()=>{const p=lireLocal();if(p){partieLocale=actualiserTour(p);dernierEtat=null;matchAffiche=null;rendrePartie(p);}});
document.addEventListener("error",e=>{if(e.target instanceof HTMLImageElement){e.target.hidden=true;e.target.parentElement?.classList.add("image-indisponible");}},true);
window.addEventListener("resize",()=>requestAnimationFrame(placerLigne));
new ResizeObserver(()=>requestAnimationFrame(placerLigne)).observe($("#grille"));
document.addEventListener("bg:joueur",()=>{if(partieLocale)queueMicrotask(()=>rendrePartie(partieLocale));});
async function demarrer(){
 try{
  const response=await fetch(new URL("catalogue.json?v=repertoire-1",import.meta.url));if(!response.ok)throw Error("Le répertoire ne charge pas. Recharge la page.");
  catalogue=await chargerRepertoire(await response.json());preparerRecherche(catalogue.joueurs);catalogue.clubs.forEach(c=>{clubs.set(c.id,c);criteres.set(c.id,{...c,type:"club",court:({psg:"PSG",real:"Real Madrid",barca:"Barça",arsenal:"Arsenal",chelsea:"Chelsea",liverpool:"Liverpool",city:"Man. City",united:"Man. United",bayern:"Bayern",juve:"Juventus",inter:"Inter",milan:"AC Milan",atletico:"Atlético",monaco:"Monaco",lyon:"Lyon",om:"Marseille"})[c.id]||c.court,aide:"A joué au moins un match officiel en équipe première à "+c.nom+"."});});
  catalogue.criteres.forEach(c=>criteres.set(c.id,c));catalogue.joueurs.forEach(j=>joueurs.set(j.id,j));
  $("#taille-catalogue").textContent=catalogue.joueurs.length+" footballeurs dans le répertoire.";$("#nombre-grilles").textContent=new Intl.NumberFormat("fr-FR").format(catalogue.grilles.length);
  rendreDemo();
  if(window.BG?.partieCommune){jeu=BG.partieCommune({rpc:"morpion_foot",table:"mf_parties",minJoueurs:2,graceMs:0,tic:afficherChrono,rendu:{salon:rendreSalon,jeu:rendrePartie,fin:rendrePartie}});}
  else{jeu={moi:null,montrer(n){document.querySelectorAll(".vue").forEach(v=>v.classList.toggle("active",v.id==="vue-"+n));document.body.dataset.vue=n;}};$("#erreur-accueil").textContent="La connexion en ligne est indisponible. Le mode sur le même écran reste accessible.";$("#creer").disabled=$("#rejoindre").disabled=true;}
  $("#lancer-local").disabled=$("#meme-ecran").disabled=false;if(window.BG?.partieCommune)$("#creer").disabled=$("#rejoindre").disabled=false;
  if(window.BG?.joueur?.pseudo)$("#nom-croix").value=BG.joueur.pseudo;verifierSauvegarde();
  if(new URLSearchParams(location.search).has("code")&&!window.BG?.joueur)window.BG?.ouvrirPseudo?.();
 }catch(e){$("#erreur-accueil").textContent=e.message||"Le jeu n’a pas pu charger. Recharge la page.";}
}
demarrer();

