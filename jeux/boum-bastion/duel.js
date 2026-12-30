// Salons éphémères, sans données de compte ni enregistrement de score.
// L'hôte arbitre chaque coup. L'autre écran rejoue les mêmes actions déterministes.
import {debut,jouer} from "./moteur.js?v=1";
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const codeValide=s=>typeof s==="string"&&s.length===8&&[...s].every(l=>alphabet.includes(l));
export const nouveauCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),i=>alphabet[i%32]).join("");
function script(src){
  return new Promise((ok,ko)=>{
    const el=document.createElement("script");el.src=src;el.onload=ok;el.onerror=()=>ko(Error("Connexion impossible."));document.head.append(el);
  });
}
let client;
async function ouvrir(){
  if(!client){
    await Promise.all([window.BG_CONFIG||script("../../js/config.js?v=mobile-1"), window.supabase||script("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js")]);
    if(!window.supabase||!window.BG_CONFIG)throw Error("Réseau indisponible.");
    const {supabaseUrl,supabaseCle}=window.BG_CONFIG;
    client??=window.supabase.createClient(supabaseUrl,supabaseCle,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"boum-bastion-duel"}});
  }
  return client;
}

export function salon(code,hote,callbacks){
  let canal,ferme=false,ok=false,autre=null,dernier=Date.now(),periode=0,pret=false,revanche=false,fin=false;
  let match=0,partie=debut(),journal=[],enAttente=null;
  const id=crypto.randomUUID();
  const local=hote?0:1;
  function envoyer(type,donnees={}){
    if(canal&&ok&&!ferme)canal.send({type:"broadcast",event:"duel",payload:{id,type,match,vers:autre,...donnees}}).catch(()=>{});
  }
  const synchro=()=>envoyer("etat",{journal,pret});
  function etat(t){if(!ferme)callbacks.message(t)}
  function recevoir({payload:m}){
    if(!m||typeof m.id!=="string"||ferme||m.id===id||m.vers&&m.vers!==id||fin)return;
    if(hote&&m.type==="bonjour"&&autre&&m.id!==autre){envoyer("plein",{vers:m.id});return;}
    if(autre&&m.id!==autre)return;
    if(!hote&&m.type==="plein"&&!autre){etat("Ce duel est déjà complet.");return;}
    if(!autre){
      if(hote?m.type!=="bonjour":m.type!=="etat"||m.vers!==id)return;
      autre=m.id;
      if(hote){callbacks.debut(0,0);synchro();}
    }
    dernier=Date.now();
    if(m.type==="quitte"){fin=true;callbacks.parti();return;}
    if(hote){
      if(m.type==="coup"&&m.index===journal.length&&m.match===match&&m.action?.j===1){
        appliquer(m.action);
      }
      if(m.type==="encore"&&m.match===match&&partie.gagnant!==null){revanche=true;relancer();}
      if(m.type!=="vu"||m.index!==journal.length||m.match!==match)synchro();
    }else if(m.type==="etat"){
      if(!Number.isInteger(m.match)||m.match<match||m.match>match+1||!Array.isArray(m.journal)||m.journal.length>240)return;
      if(!periode||m.match!==match){
        match=m.match;partie=debut(match%2);journal=[];enAttente=null;pret=false;periode=1;
        callbacks.debut(1,match%2);
      }
      if(m.journal.length<journal.length)return;
      for(let i=journal.length;i<m.journal.length;i++){
        const a=m.journal[i];
        if(!appliquer(a))return;
        enAttente=null;
      }
    }
    if(!enAttente)etat("");
  }
  function appliquer(a){
    const res=jouer(partie,a);
    if(!res)return false;
    const avant=partie;
    partie=res.etat;journal.push({j:a.j,k:a.k,t:a.t,bonus:a.bonus||0});
    callbacks.coup(avant,res);
    return true;
  }
  function relancer(){
    if(!pret||!revanche||!hote)return;
    match++;journal=[];pret=revanche=false;partie=debut(match%2);
    callbacks.debut(0,match%2);synchro();
  }
  function envoyerCoup(){envoyer("coup",{index:journal.length,action:enAttente})}
  function battre(){
    if(ferme||fin)return;
    const attente=Date.now()-dernier;
    if(!ok){if(attente>10000)etat("Connexion indisponible. Réessaie dans un instant.");return;}
    if(!autre){
      if(!hote)envoyer("bonjour");
      etat(hote?"En attente de ton adversaire…":attente>11000?"Aucun hôte en ligne. Vérifie le code.":"Recherche du duel…");
      return;
    }
    if(hote)synchro();
    else if(enAttente)envoyerCoup();
    else if(pret)envoyer("encore");
    else envoyer("vu",{index:journal.length});
    if(attente>8000)etat("Adversaire déconnecté · en attente…");
  }
  const timer=setInterval(battre,1750);
  ouvrir().then(sb=>{
    if(ferme)return;
    canal=sb.channel("bb-v1-"+code,{config:{broadcast:{self:false}}});
    canal.on("broadcast",{event:"duel"},recevoir).subscribe(status=>{
      if(ferme)return;
      ok=status==="SUBSCRIBED";
      if(ok){callbacks.pret();battre();}
      else etat("Connexion interrompue. Nouvelle tentative…");
    });
  }).catch(()=>{etat("Impossible de joindre le serveur. Le mode local reste disponible.");});
  return {
    jouer(a){
      if(!autre||enAttente||a.j!==local||!ok||fin||!jouer(partie,a))return false;
      if(hote){appliquer(a);synchro();}
      else{enAttente=a;envoyerCoup();}
      return true;
    },
    encore(){pret=true;if(hote)relancer();else envoyer("encore");},
    fermer(){
      if(ferme)return;
      if(autre)envoyer("quitte");
      ferme=true;clearInterval(timer);
      if(canal)setTimeout(()=>client.removeChannel(canal),160);
    }
  };
}
