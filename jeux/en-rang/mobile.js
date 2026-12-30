// Mesures en pixels CSS. Un geste vertical reste un défilement natif.
export function pasDuBalayage(dx,dy,largeur) {
  const seuil=Math.max(26,Math.min(58,largeur*.16));
  return Math.abs(dx)>=seuil && Math.abs(dx)>Math.abs(dy)*1.35 ? -Math.sign(dx) : 0;
}

// La vitesse augmente à mesure que le doigt s'approche du bord du classement.
export function vitesseBord(y,haut,bas) {
  const zone=Math.min(48,(bas-haut)/4);
  if(zone<=0) return 0;
  const hautBas=Math.min(1,Math.max(0,(y-bas+zone)/zone))-Math.min(1,Math.max(0,(haut+zone-y)/zone));
  return Math.round(hautBas*12);
}

// Agrandir seulement les lignes qui ont réellement besoin d'une deuxième ou troisième ligne.
export function hauteursCartes(minima,disponible) {
  const hauteurs=[...minima];
  const reste=new Set(minima.keys());
  let place=Math.min(disponible,minima.length*125);
  while(reste.size) {
    const part=place/reste.size;
    const grandes=[...reste].filter(i=>minima[i]>part);
    if (!grandes.length) {
      for (const i of reste) {
        hauteurs[i]=Math.floor(place/reste.size);
        place-=hauteurs[i];
        reste.delete(i);
      }
    } else {
      for(const i of grandes) { reste.delete(i); place-=minima[i]; }
    }
  }
  return hauteurs;
}

export function decalagePourVoir(debut,hauteur,visibilite,actuel) {
  if(debut<actuel) return debut;
  return Math.max(actuel,debut+hauteur-visibilite);
}

export function installerMobile(vertical,exempleAccueil,codeSalon) {
  const $=s=>document.querySelector(s);
  const cadre=$("#apercu"), onglets=$("#vue-salon"), partage=$("#partager");
  let geste=null;
  cadre.addEventListener("pointerdown",e=>{
    if(!vertical.matches || !e.isPrimary || e.button!==0) return;
    geste={id:e.pointerId,x:e.clientX,y:e.clientY};
    cadre.setPointerCapture(e.pointerId);
  });
  cadre.addEventListener("pointermove",e=>{
    if(geste?.id!==e.pointerId) return;
    const dx=e.clientX-geste.x;
    cadre.style.translate=Math.max(-20,Math.min(20,.28*dx))+"px 0";
  });
  function relacher(e) {
    if(geste?.id!==e.pointerId) return;
    const pas=pasDuBalayage(e.clientX-geste.x,e.clientY-geste.y,cadre.clientWidth);
    cadre.style.removeProperty("translate");geste=null;
    if(e.type==="pointerup" && pas && vertical.matches) exempleAccueil(pas);
  }
  for(const type of ["pointerup","pointercancel","lostpointercapture"]) cadre.addEventListener(type,relacher);

  const panneaux={joueurs:$("#onglet-joueurs"),themes:$("#onglet-themes")};
  function panneau(actif){
    onglets.dataset.panneau=actif;
    for(const [nom,bouton] of Object.entries(panneaux)) bouton.setAttribute("aria-pressed",nom===actif);
  }
  for(const [nom,bouton] of Object.entries(panneaux)) bouton.onclick=()=>panneau(nom);
  if (typeof navigator.share==="function") {
    partage.hidden=false;
    partage.onclick=async()=>{
      const code=codeSalon();
      if(!code) return;
      const lien=new URL(location.pathname,location.origin);
      lien.searchParams.set("code",code);
      try {
        await navigator.share({title:"En rang ! · Bouffons Games",text:"Rejoins mon salon "+code+" !",url:lien.href});
      } catch(e) {
        if (e.name!=="AbortError") $("#copier-lien").click();
      }
    };
  }

  // Safari conserve parfois la hauteur de mise en page quand le clavier recouvre la page.
  // Seul le plateau s’adapte à la zone visible. Le zoom volontaire reste libre.
  const vue=window.visualViewport;
  let travail=0;
  function ajuster() {
    travail=0;
    const saisie=vertical.matches && $("#vue-jeu").classList.contains("active") &&
      document.activeElement?.matches("#texte,#message");
    const clavier=saisie && vue && vue.scale<=1.01 && window.innerHeight-vue.height>90;
    const corps=document.body;
    corps.classList.toggle("avec-clavier",!!clavier);
    if(clavier) {
      corps.style.setProperty("--zone-visible",Math.round(vue.height)+"px");
      corps.style.setProperty("--decalage-clavier",Math.round(vue.offsetTop)+"px");
    } else {
      corps.style.removeProperty("--zone-visible");
      corps.style.removeProperty("--decalage-clavier");
    }
  }
  function programmer() { if(!travail) travail=requestAnimationFrame(ajuster); }
  document.addEventListener("focusin",programmer);
  document.addEventListener("focusout",programmer);
  vue?.addEventListener("resize",programmer);
  vue?.addEventListener("scroll",programmer);
  vertical.addEventListener("change",programmer);
  return panneau;
}
