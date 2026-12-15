// Les positions sont exprimées en cases. Chaque angle a la largeur de 1,65 rue.
function cameraFortune(table, plateau, reduit) {
  const rad = Math.PI / 180;
  const centre = 615;
  const points = Array.from({length:40}, (_,i) => {
    const k = i % 10, x = k ? 500 - k*100 : 532.5, y = 532.5;
    return [[x,y],[-y,x],[-x,-y],[y,-x]][Math.floor(i/10)];
  });
  const largeur = 2*centre;
  let vue, cible, depart, debut, duree, raf, mode, sujet, largeurEcran, hauteur;
  const pieces = new Map();
  function point(position) {
    const i = Math.floor(position), f = position-i;
    return points[(i+40)%40].map((n,k) => n*(1-f) + points[(i+41)%40][k]*f);
  }
  function dessiner() {
    if (!vue) return;
    const [x,y,angle,inclinaison,taille,hauteurVue] = vue;
    const cos = Math.cos(angle*rad), sin = Math.sin(angle*rad);
    const profondeur = Math.max(largeurEcran*.94, hauteur*.97);
    // Caméra orthogonale aux rues en gros plan, plus haute en exploration.
    const echelle = taille/largeur;
    const t = inclinaison*rad;
    plateau.style.transform = 'translate(-50%,-50%) translateY('+hauteurVue+'px) perspective('+profondeur+'px) rotateX('+inclinaison+'deg) rotateZ('+angle+'deg) scale('+echelle+') translate('+(-x)+'px,'+(-y)+'px)';
    for (const [piece,p] of pieces) {
      const [a,b] = point(p.position);
      const u = (a-x)*echelle, v = (b-y)*echelle;
      const z = sin*u+cos*v;
      const k = profondeur / Math.max(1,profondeur-z*Math.sin(t));
      const px = (cos*u-sin*v)*k, py = hauteurVue+z*Math.cos(t)*k;
      const taillePion = Math.min(104,Math.max(23,73*echelle*k));
      piece.style.width = piece.style.height = taillePion+'px';
      piece.style.transform = 'translate('+ (px+p.ecart*taillePion*.63)+'px,'+py+'px) translate(-50%,-59%)';
      piece.style.zIndex = Math.max(1,Math.round(hauteur+py));
    }
  }
  function avancer(temps) {
    const f = Math.max(0,Math.min(1,(temps-debut)/duree));
    vue = depart.map((v,i)=>v+(cible[i]-v)*f*f*(3-2*f));
    dessiner();
    if (f<1) raf=requestAnimationFrame(avancer);
  }
  function cadrer(nouveau,position,instant=false) {
    if (!instant && nouveau===mode && sujet===position) return;
    mode=nouveau; sujet=position;
    const w=largeurEcran=table.clientWidth, h=hauteur=table.clientHeight;
    if (!w || !h) return;
    const mobile = w<h;
    const plan = mode==="plan";
    const large = mode==="ensemble" || mode==="ordre" || plan;
    const angle = large ? 0 : -90*Math.floor(position/10) + (position%10===0 ? 32 : 0);
    const rotation = vue ? angle+360*Math.round((vue[2]-angle)/360) : angle;
    const [x,y]=large ? [0,0] : point(position);
    const taille = plan ? Math.min(w*.944,h*.69) :
      large ? Math.min(w*(mobile ? .83 : .72),h*.91) :
      Math.min(w*(mobile?2.45:1.55),h*2.85);
    cible=[x,y,rotation,plan?0:large?(mobile?25:44):55,taille,
      h*(plan?-.04:large?(mobile ? -.08 : -.105):.025)];
    cancelAnimationFrame(raf);
    if (!vue || instant || reduit.matches) {vue=cible; dessiner(); return;}
    depart=vue; debut=performance.now(); duree=mode==="suivi" ? 280 : 650;
    raf=requestAnimationFrame(avancer);
  }
  new ResizeObserver(()=>{ if(mode) cadrer(mode,sujet,true); }).observe(table);
  function placer(piece,position,ecart=0) {
    pieces.set(piece,{position,ecart});
    if(!piece.isConnected) table.querySelector('.figurines').append(piece);
    dessiner();
  }
  function retirer(piece) { pieces.delete(piece); piece.remove(); }
  function nettoyer() {
    for(const piece of pieces.keys()) if(!piece.classList.contains('en-route')) retirer(piece);
  }
  return {cadrer,placer,retirer,nettoyer};
}
