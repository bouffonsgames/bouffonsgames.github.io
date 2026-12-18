'use strict'
// Surface reflections use a compact procedural city light field in world space.
const travel = {value:0}, exposure = {value:1}, indoor={value:0}

const paintShaders=[]
function lacquer(hex,metal=0.25,gloss=1,arches=false){
 const shader=new T.ShaderMaterial({
  uniforms:{fogTint:{value:scene.fog.color},mist:{value:scene.fog.density},base:{value:new T.Color(hex)},travel,exposure,indoor,metal:{value:metal},gloss:{value:gloss}},
  side:T.DoubleSide,
  vertexShader:`
  varying vec3 N,P,localPos;
  void main(){
   localPos=position;
   P=(modelMatrix*vec4(position,1.)).xyz;
   N=vec3(vec4(normalMatrix*normal,0.)*viewMatrix);
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`,
  fragmentShader:`
  uniform float travel,exposure,indoor,metal,gloss;
  uniform vec3 base,fogTint;uniform float mist;
  varying vec3 N,P,localPos;
  float stripe(float f,float w){return 1.-smoothstep(w*.72,w,abs(f));}
  void main(){
   ${arches?'if(abs(localPos.x)>.68 && length(vec2(min(abs(localPos.z+1.4),abs(localPos.z-1.722)),localPos.y-.366))<.398) discard;':''}
   vec3 v=normalize(cameraPosition-P),n=normalize(N);
   if(dot(v,n)<0.)n=-n;
   vec3 r=reflect(-v,n);
   float rim=pow(1.-max(0.,dot(v,n)),3.);
   float sky=smoothstep(-.26,.84,r.y);
   vec3 light=mix(vec3(.026,.019,.05),vec3(.27,.37,.74),sky);
   float a=atan(r.x,r.z);
   float u=(a*3.82+P.x*.26+sin(a)*travel*.035);
   float h=.37+.22*sin(floor(u)*2.79);
   light*=.25+.75*smoothstep(h-.018,h+.018,r.y);
   light+=vec3(.97,.57,.29)*stripe(r.y-h,.024)*.67;
   light+=vec3(.7,.82,1.)*stripe(fract(u)-.1,.048)*smoothstep(.0,.32,r.y)*.45;
   light+=vec3(1.,.45,.17)*pow(max(0.,dot(r,normalize(vec3(.35,.25,-1.)))),12.)*2.;
   light+=vec3(1.,.89,.89)*stripe(r.y-.73+.12*r.x,.057)*smoothstep(-.3,.25,abs(r.x))*.86;
   light+=vec3(1.,.72,.69)*pow(max(0.,dot(r,normalize(vec3(-.65,.78,.34)))),50.)*1.35;
   if(indoor>0.){
    vec2 ceiling=P.xz+r.xz*(4.3-P.y)/max(.01,r.y);
    float bars=stripe(mod(ceiling.y+.5,5.)-2.5,.20)*stripe(mod(ceiling.x+2.58,5.16)-2.58,1.4);
    vec3 workshop=vec3(.11,.145,.2)*sky+vec3(.045,.055,.086);
    workshop+=smoothstep(.15,.55,r.y)*bars*vec3(3.,3.55,4.);
    workshop+=vec3(.7,.82,1.)*stripe(r.y-.54+.15*r.x,.052)*.88;
    workshop+=vec3(1.,.51,.21)*pow(max(0.,dot(r,normalize(vec3(.94,.4,.32)))),14.)*1.65;
    light=mix(light,workshop,indoor);
   }
   float lum=.18+.59*max(n.y,0.)+.34*max(0.,dot(n,normalize(vec3(1.,.18,.37))));
   light*=mix(vec3(.94,.73,.68),vec3(1.),indoor);
   vec3 color=base*lum*(1.+sky*.27)+light*gloss*(metal+rim*.40);
   color+=base*.42*rim;
   if(base.g>base.r*1.5 && base.g>.42){
    float crease=smoothstep(.35,.91,localPos.y);
    color*=.69+.29*crease;
    color+=vec3(.26,.26,.23)*stripe(r.y-.36-r.x*.24,.14)*.45;
    color+=vec3(.35,.43,.27)*pow(max(0.,dot(n,normalize(vec3(.4,.8,.21)))),8.)*.26;
   }
   color*=exposure;
   float dist=length(cameraPosition-P);
   color=mix(color,fogTint,1.-exp(-mist*mist*dist*dist));
   gl_FragColor=vec4(color,1.);
   #include <colorspace_fragment>
  }`
 })
 paintShaders.push(shader);return shader
}
function makeCar(id=0){
 const av=id===1,rs=id===2
 const frontZ=rs?-1.325:-1.4,rearZ=rs?1.273:1.722
 const g=new T.Group();scene.add(g)
 g.rearOffset=rearZ;g.wheelbase=rearZ-frontZ
 const forged=rs?lacquer(0xffb541,.32,.82):null
 const paint=rs?0xeff4fc:av?0x8ae331:0xec0308,red=lacquer(paint,.124),carbon=lacquer(0x0d1013,.07,.63),glass=lacquer(0x060b11,.26,.88),chrome=lacquer(0x645655,.86),black=flat(0x080811)
 const shellPaint=lacquer(paint,.124,1,true)
 if(rs)shellPaint.fragmentShader=shellPaint.fragmentShader.replace("z+1.4","z+"+(-frontZ)).replace("z-1.722","z-"+rearZ)
 const lens=flat(0x680308),lamps=flat(0xfe1b0c),hot=flat(0xff7456)
 const flaps=[],wheels=[],glows=[]
 const vec=p=>new T.Vector3(...p)
 function curve(pts,closed=false){return new T.CatmullRomCurve3(pts.map(vec),closed)}
 function tube(parent,m,pts,r=.012,closed=false){
  return put(parent,new T.TubeGeometry(curve(pts,closed),pts.length*4,r,6,closed),m,0,0,0)
 }
 function skin(parent,m,rows,nu=32,nv=32){
  let lines=rows.map(row=>curve(row)),pos=[],idx=[]
  for(let i=0;i<=nu;i++){
   let line=new T.CatmullRomCurve3(lines.map(l=>l.getPoint(i/nu)))
   for(let j=0;j<=nv;j++){
    let p=line.getPoint(j/nv);pos.push(p.x,p.y,p.z)
    let k=i*(nv+1)+j
    if(i&&j)idx.push(k-nv-2,k-1,k,k,k-nv-1,k-nv-2)
   }
  }
  let geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals()
  return put(parent,geo,m,0,0,0)
 }
 function panel(parent,m,z,pts){
  let shape=new T.Shape(curve(pts.map(([x,y])=>[x,y,0]),true).getPoints(pts.length*6).map(p=>new T.Vector2(p.x,p.y)))
  return put(parent,new T.ShapeGeometry(shape),m,0,0,z)
 }
 function ring(m,x,y,z,r,w){return put(g,new T.TorusGeometry(r,w,7,32),m,x,y,z)}
 function disc(m,x,y,z,r){return put(g,new T.CircleGeometry(r,36),m,x,y,z)}
 function oval(m,x,y,z,w,h,d){
  let a=put(g,new T.SphereGeometry(1,22,12),m,x,y,z);a.scale.set(w,h,d);return a
 }
 const mesh=texture(64,64,c=>{
  c.fillStyle='#080914';c.fillRect(0,0,64,64);c.strokeStyle='#282737';c.lineWidth=2
  for(let i=-1;i<=5;i++)for(let j=-1;j<5;j++){
   c.beginPath();for(let n=0;n<6;n++)c.lineTo(i*16+10.66*Math.cos(n*Math.PI/3),j*16+(i%2)*8+9.23*Math.sin(n*Math.PI/3));c.closePath();c.stroke()
  }
 })
 mesh.repeat.set(10,10)
 const grille=flat(0xffffff,mesh)
 ground(g,shade,0,.026,.23,3.8,7.4)
 ground(g,shade,0,.027,1.79,3.97,3.51)
 for(const side of [-1,1]){
  for(let z of [frontZ,rearZ]){
   // Each upright has its own steering pivot. The brake caliper stays fixed
   // while the tyre, drilled disc, spokes and centre cap rotate together.
   const upright=new T.Group(),rotor=new T.Group()
   const front=z<0
   upright.position.set(side*(rs?(front?.853:.899):(front?.902:.948)),.366,z)
   g.add(upright);upright.add(rotor)
   wheels.push({upright,rotor,front,side})
   function axle(parent,m,r,w,u){
    const part=put(parent,new T.CylinderGeometry(r,r,w,32),m,side*u,0,0)
    part.rotation.z=Math.PI/2
   }
   axle(upright,black,.385,.24,-.11)
   axle(rotor,0x15151c,.365,.318,0)
   axle(rotor,black,.299,.332,.002)
   axle(rotor,0x82818b,.232,.021,.163)
   box(upright,rs?0xf5300b:red,side*.18,.015,.19,.04,.235,.073)
   for(let i=0;i<(rs?7:5);i++){
    const a=2*i*Math.PI/(rs?7:5)
    for(let d of [-1,1]){
     const spoke=box(rotor,rs?forged:av?carbon:chrome,side*.197,.159*Math.cos(a+.13*d),.159*Math.sin(a+.13*d),.026,.251,.021)
     spoke.rotation.x=a+.245*d
    }
    for(let j=0;j<4;j++){
     let t=a+j*.314
     const hole=put(rotor,new T.CircleGeometry(.011,6),black,side*.176,.199*Math.cos(t),.199*Math.sin(t))
     hole.rotation.y=side*Math.PI/2
    }
   }
   for(let r of [.282,.07]){
    const rim=put(rotor,new T.TorusGeometry(r,.012,6,32),rs?forged:av?0x555966:chrome,side*.203,0,0)
    rim.rotation.y=Math.PI/2
   }
   axle(rotor,carbon,.069,.056,.203)
   axle(rotor,0xe89c34,.034,.027,.221)
   for(let i=0;i<3;i++){
    const band=put(rotor,new T.TorusGeometry(.364,.0035,4,30),black,(i-1)*.073,0,0)
    band.rotation.y=Math.PI/2
   }
  }
 }
 if(rs)gt3Body({g,paint:red,carbon,glass,chrome,black,shellPaint,grille,lamps,hot,lens,glows,tube,skin,panel,oval,disc,ring,flaps,frontZ,rearZ})
 else if(av)aventadorBody({g,paint:red,carbon,glass,chrome,black,shellPaint,grille,lamps,hot,lens,glows,tube})
 else{
 // The haunches crest above the engine deck, then wrap around the tail.
 const sections=[[-2.26,.78,.48,.5],[-2.03,.96,.58,.67],[-1.42,1.025,.68,.85],[-.65,.96,.77,.8],[.1,.96,.76,.83],[.85,1.07,.83,1.01],[1.38,1.114,.86,1.056],[1.86,1.09,.84,1.016],[2.12,1.055,.81,.961],[2.224,1.017,.79,.905],[2.256,.983,.74,.842]]
 for(let side of [-1,1]){
  const mirror=row=>row.map(([x,y,z])=>[x*side,y,z])
  skin(g,shellPaint,sections.map(([z,w,b,h])=>mirror([[0,b,z],[.28*w,b,z],[.55*w,h-.045,z],[.735*w,h,z],[.91*w,h-.048,z],[w,h-.225,z],[w,.43,z],[.95*w,.237,z],[.78*w,.17,z]])))
  // Depth cues along the doors, lower side intake and rear lighting housings.
  tube(g,carbon,mirror([[.981,.716,-.86],[.976,.54,-.74],[.978,.26,-.52],[1.019,.244,.45],[1.039,.42,.67],[1.04,.73,.68]]),.006)
  skin(g,carbon,[
   mirror([[1.018,.31,.26],[1.045,.39,.61],[1.069,.49,.89]]),
   mirror([[1.019,.31,.27],[1.053,.449,.66],[1.077,.61,.898]]),
   mirror([[1.02,.315,.28],[1.05,.475,.68],[1.073,.678,.894]])
  ],12,6)
  tube(g,carbon,mirror([[1.02,.16,-1.74],[1,.145,0],[1.06,.165,1.64]]),.05)
  tube(g,carbon,mirror([[.77,.86,-.72],[.92,1.09,-.77],[1.11,1.135,-.73]]),.023)
  oval(red,side*1.12,1.142,-.72,.158,.075,.106);oval(glass,side*1.12,1.142,-.671,.14,.059,.077)
 }
 const mirrorBoth=row=>[...row.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...row]
 function cockpit(rows,material){
  skin(g,material,rows.map(([z,w,y,b])=>mirrorBoth([[0,y,z],[w*.58,y-.034,z],[w*.82,y-.116,z],[w,b,z]])),40,30)
 }
 cockpit([[-1.51,.74,.8,.69],[-.57,.73,1.22,.75],[-.19,.727,1.3,.75],[.29,.715,1.304,.79],[.82,.665,1.203,.8],[1.39,.5,1.04,.81],[1.89,.28,.889,.813],[2.21,.2,.834,.758]],carbon)
 cockpit([[-1.42,.74,.84,.69],[-.52,.72,1.25,.78],[-.23,.7,1.312,.78],[.16,.674,1.328,.79],[.74,.545,1.24,.913],[1.18,.361,1.108,.943],[1.58,.22,1.005,.9]],glass)
 for(let j=0;j<5;j++){
  const z=1.07+j*.165,y=1.149-j*.049,w=.304-j*.028
  tube(g,black,[[-w,y-.06,z],[0,y,z+.04],[w,y-.06,z]],.022)
  tube(g,carbon,[[-w,y-.051,z],[0,y+.01,z+.04],[w,y-.051,z]],.012)
 }
 for(let s of [-1,1]){
  tube(g,carbon,[[s*.55,1.244,-.34],[s*.547,1.259,.3],[s*.431,1.166,.81],[s*.25,1.034,1.34],[s*.2,.87,2.1]],.029)
  for(let i=0;i<4;i++){
   let z=1.02+i*.184,y=1.116-i*.048
   tube(g,black,[[s*(.301-.035*i),y,z],[s*(.408-.04*i),y-.066,z-.098],[s*( .495-.043*i),y-.135,z-.127]],.018)
  }
  let flap=new T.Group();g.add(flap);flaps.push(flap);flap.position.set(s*.618,1.02,1.715)
  skin(flap,red,[[0,.01],[.13,.052],[.33,.073],[.346,.044],[.1,.017],[0,.01]].map(([z,y])=>[[-.244*s,y-.063,z+.05],[0,y,z],[.229*s,y+.012,z-.052]]),16,10)
  for(let dx of [-.135,.13])box(g,carbon,s*.62+dx,1.007,1.91,.031,.13,.057)
 }
 const tail=[[0,.774],[.52,.846],[.787,.863],[.954,.804],[1.013,.65],[.976,.334],[.86,.203],[.61,.189],[0,.225]]
 const both=pts=>[...pts,...pts.slice(1,-1).reverse().map(([x,y])=>[-x,y])]
 panel(g,red,2.254,both(tail))
 const recess=both([[0,.841],[.159,.827],[.236,.759],[.445,.765],[.76,.821],[.882,.797],[.93,.698],[.882,.606],[.707,.548],[.794,.49],[.866,.324],[.784,.219],[0,.169]])
 panel(g,grille,2.271,recess)
 tube(g,carbon,recess.map(([x,y])=>[x,y,2.269]),.016,true)
 const diffuser=both([[0,.443],[.29,.428],[.686,.412],[.797,.339],[.83,.181],[.73,.14],[.28,.139],[0,.161]])
 panel(g,black,2.287,diffuser)
 tube(g,carbon,diffuser.map(([x,y])=>[x,y,2.291]),.022,true)
 for(let i=-3;i<=3;i++){
  let a=box(g,carbon,i*.214,.253,2.317,.026,.243,.197);a.rotation.z=i*.069;a.rotation.x=-.35
 }
 for(let s of [-1,1]){
  tube(g,carbon,[[s*.18,.572,2.3],[s*.44,.56,2.309],[s*.69,.536,2.295],[s*.853,.412,2.262]],.021)
  for(let i=0;i<3;i++){
   let x=s*(.501+i*.147),y=.662+i*.016
   disc(black,x,y,2.288,.072);ring(chrome,x,y,2.291,.061,.006)
   disc(lens,x,y,2.294,.056);ring(lamps,x,y,2.303,.046,.01);ring(hot,x,y,2.308,.049,.003)
   ring(lamps,x,y,2.302,.033,.003);oval(lamps,x,y,2.303,.019,.019,.009)
  }
  for(let y of [.570,.731]){
   disc(black,s*.083,y,2.32,.081)
   ring(chrome,s*.083,y,2.352,.071,.011)
   ring(0x593f34,s*.083,y,2.331,.062,.005)
  }
  for(let i=0;i<5;i++){
   const fin=box(g,carbon,s*(.42+.083*i),.479,2.299,.014,.078,.024)
   fin.rotation.z=s*.32
  }
  const lampGlow=ground(g,redSpill,s*.72,.049,2.56,1.51,2.3);glows.push(lampGlow)
 }
 }
 g.animate=(dt,braking,speed,steer=0,turn=0)=>{
  for(let f of flaps){
   const tilt=rs?(braking?-.43:-.11+.10*T.MathUtils.smoothstep(speed,130,260)):(braking?-.54:-.00032*speed)
   f.rotation.x+=(tilt-f.rotation.x)*Math.min(1,dt*9)
  }
  lamps.color.set(braking?0xff6342:0xff2411);hot.color.set(braking?0xffece6:0xff7655)
  for(let a of glows)a.scale.y=braking?4.1:2.5
  for(const w of wheels){
   const ratio=Math.max(.78,1-w.side*.93*Math.tan(steer)/g.wheelbase)
   w.upright.rotation.y=w.front?-Math.atan(Math.tan(steer)/ratio):0
   w.rotor.rotation.x=(w.rotor.rotation.x-speed*dt/1.317+w.side*.93*turn/.366)%(2*Math.PI)
   if(!dt&&speed===0)w.rotor.rotation.x=0
  }
 }
 return g
}
