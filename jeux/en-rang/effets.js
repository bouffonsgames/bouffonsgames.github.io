export const persos = ["Soleil", "Glaçon", "Pistache", "Prune", "Azur", "Pêche", "Bonbon", "Kiwi"];
export function mascotte(i) {
  return `<span aria-hidden="true" class="mascotte m${Number(i)}">
    <i class="ombre"></i><i class="pied gauche"></i><i class="pied droit"></i>
    <i class="corps"><i class="visage">
      <i class="joue gauche"></i><i class="joue droit"></i>
      <i class="oeil gauche"></i><i class="oeil droit"></i><i class="bouche"></i>
    </i></i>
    <i class="main gauche"></i><i class="main droit"></i>
  </span>`;
}

const $ = s => document.querySelector(s);
const limite = matchMedia("(prefers-reduced-motion: reduce)");
export function feter() {
  if (limite.matches) return;
  const couleurs = ["#ff5197","#ffcf1c","#4af5d9","#fff","#905aff","#ff8658"];
  const pluie = $("#pluie");
  pluie.replaceChildren();
  for (let i=0;i<65;i++) {
    const c=document.createElement("i");
    c.style.cssText = "background:"+couleurs[i%6]+";left:"+Math.random()*100+"%;animation-delay:"+Math.random()*0.55+"s;--vent:"+(Math.random()*300-150)+"px";
    pluie.append(c);
  }
  setTimeout(()=>pluie.replaceChildren(),3400);
}

const cle = "er_son";
let audio, actif=localStorage.getItem(cle)!=="off", musique=false, minuterie;
function ouvrir() {
  try {
    audio ??= new AudioContext();
    if (audio.state==="suspended") audio.resume().catch(()=>{});
  } catch { /* La partie reste jouable sans audio. */ }
}
function note(freq, dt, longueur, v, type="sine") {
  if (!audio || document.hidden) return;
  const t=audio.currentTime+dt, osc=audio.createOscillator(), sortie=audio.createGain();
  osc.type=type;
  osc.frequency.value=freq;
  sortie.gain.setValueAtTime(0.0001,t);
  sortie.gain.exponentialRampToValueAtTime(v,t+0.012);
  sortie.gain.exponentialRampToValueAtTime(0.0001,t+longueur);
  osc.connect(sortie).connect(audio.destination);
  osc.start(t);osc.stop(t+longueur+0.02);
}
const sons = { clic:[620], monter:[440,660], descendre:[587,392], pret:[660,880],
  depart:[392,494,587], succes:[523,659,784,1046], rate:[392,330], fin:[523,659,784,659,1046] };
export function son(nom) {
  if (actif) sons[nom]?.forEach((f,i)=>note(f,i*0.075,0.22,0.055,"triangle"));
}
function boucle() {
  const motifs=[[196,294,370,494],[220,330,392,523],[165,247,330,392],[147,220,294,370]];
  let pas=0;
  minuterie=setInterval(()=>{
    if (document.hidden) return;
    const accord=motifs[Math.floor(pas/8)%4], i=pas%8;
    if (i===0 || i===5) note(accord[0]/2,0,0.65,0.026);
    if ([0,3,4,6].includes(i)) note(accord[[1,0,1,2,3,0,2,1][i]],0,0.43,0.019);
    if (i===7 && pas%16===15) note(accord[1]*2,0,0.25,0.01);
    pas++;
  },245);
}
function icones() {
  for (const [id,on,d] of [
    ["#son",actif,"M3 9h4l5-4v14l-5-4H3Z M16 9q3 3 0 6 M19 6q6 6 0 12"],
    ["#musique",musique,"M9 17V6l11-2v11 M9 17a3 2.5 0 1 1-6 0a3 2.5 0 1 1 6 0 M20 15a3 2.5 0 1 1-6 0a3 2.5 0 1 1 6 0 M9 9l11-2"]
  ]) {
    $(id).setAttribute("aria-pressed",on);
    $(id).innerHTML=`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.1"><path d="${d}"/>${on?"":'<path d="M3 3L21 21" stroke="#dc345e" stroke-width="2.5"/>'}</svg>`;
  }
}
export function ambiance() {
  document.addEventListener("pointerdown",ouvrir,{once:true});
  document.addEventListener("keydown",ouvrir,{once:true});
  $("#son").onclick=()=>{ouvrir();actif=!actif;localStorage.setItem(cle,actif?"on":"off");icones();son("clic");};
  $("#musique").onclick=()=>{ouvrir();musique=!musique;musique?boucle():clearInterval(minuterie);icones();};
  icones();
  $("#aide").onclick=()=>$("#regles").showModal();
  $("#compris").onclick=$("#regles .fermeture").onclick=()=>$("#regles").close();
  $("#mascottes").innerHTML=[3,0,1,2].map((x,i)=>`<div class="vedette" style="--delai:-${i*0.7}s">${mascotte(x)}<i class="socle"></i></div>`).join("");
  $(".paillettes").innerHTML=Array.from({length:20},(_,i)=>
    `<i style="left:${(i*39)%100}%;top:${(i*17)%90}%;--angle:${i*73}deg;--delai:-${i/3}s"></i>`).join("");
}
