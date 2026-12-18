'use strict'
// A common world origin keeps the same wheels, body and camera all the way
// through the threshold. Only the scenery moves in the car's frame.
const garageScene=(()=>{
 const roadWorld=new T.Group()
 for(const object of [...scene.children])if(!object.isLight)roadWorld.add(object)
 const bay=new T.Group(),shutter=new T.Group(),lights=new T.Group()
 scene.add(roadWorld,bay,lights);bay.add(shutter)
 const solid=(color,map=null)=>new T.MeshBasicMaterial({color,map,fog:false})
 const ink=solid(0x10141b),iron=solid(0x222b37),strip=solid(0xfde5b0),cold=solid(0xc5efff)
 const dark=solid(0x090d14),lip=solid(0x55606b),amber=solid(0xe6a43e)
 const part=(...args)=>box(bay,...args)
 const art=new T.TextureLoader().load(workshopArt)

 art.colorSpace=T.SRGBColorSpace;art.anisotropy=2
 const workshop=solid(0xe6edf7,art)
 function panel(m,x,y,z,w,h,angle=0){
  const p=put(bay,plane,m,x,y,z);p.scale.set(w,h,1);p.rotation.y=angle;return p
 }
 const rough=texture(512,512,c=>{
  for(let n=4;n<=512;n*=2){
   const el=document.createElement('canvas');el.width=el.height=n
   const ctx=el.getContext('2d'),img=ctx.createImageData(n,n)
   for(let i=0;i<img.data.length;i+=4){
    let a=Math.random()*255;img.data[i]=img.data[i+1]=img.data[i+2]=a;img.data[i+3]=255
   }
   ctx.putImageData(img,0,0);c.globalAlpha=n===4?1:n===512?.29:.21
   c.drawImage(el,0,0,512,512)
  }
 })
 rough.colorSpace=T.NoColorSpace
 const precast=solid(0x566373,rough)
 const rubber=new T.MeshPhongMaterial({color:0x11141b,shininess:8,specular:0x13161c})
 const warn=solid(0xffc257,texture(128,256,c=>{
  c.fillStyle='#eee';c.fillRect(0,0,128,256);c.fillStyle='#111'
  for(let i=-1;i<=5;i++){c.beginPath();c.moveTo(0,i*64);c.lineTo(128,i*64-52);c.lineTo(128,i*64-20);c.lineTo(0,i*64+32);c.fill()}
 }))
 const halo=texture(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  for(const [t,col] of [[0,'#ffffff'],[.13,'#ffffff98'],[.42,'#ffffff28'],[1,'#ffffff00']])g.addColorStop(t,col)
  c.fillStyle=g;c.fillRect(0,0,128,128)
 })
 function glow(parent,x,y,z,w,h,color,amount){
  const sp=new T.Sprite(new T.SpriteMaterial({map:halo,color,opacity:amount,blending:T.AdditiveBlending,depthWrite:false,transparent:true,fog:false}))
  sp.scale.set(w,h,1);sp.position.set(x,y,z);parent.add(sp);return sp
 }
 function pipe(x,y,z,r,len,m,across=false){
  const p=put(bay,new T.CylinderGeometry(r,r,len,18),m,x,y,z)
  p.rotation[across?'z':'x']=Math.PI/2;return p
 }
 function tyre(x,z,count){
  ground(bay,shade,x,.079,z,1.65,1.55)
  for(let i=0;i<count;i++){
   const y=.186+i*.246
   const tire=put(bay,new T.TorusGeometry(.343,.118,9,36),rubber,x,y,z);tire.rotation.x=Math.PI/2
   for(let b of [-1,0,1]){
    let band=put(bay,new T.TorusGeometry(.453,.008,5,32),dark,x,y+b*.046,z)
    band.rotation.x=Math.PI/2
   }
  }
 }
 // Structural columns, ceiling beams and service bays.
 part(ink,0,5.21,0,16,.22,22)
 for(let z=-10;z<11;z+=4){
  part(iron,0,4.84,z,15.8,.46,.24);part(dark,0,4.59,z,15.8,.061,.41)
  for(let s of [-1,1]){
   part(ink,s*6.66,2.38,z,.43,4.76,.46)
   part(iron,s*6.66,2.38,z+.245,.32,4.76,.04)
   part(warn,s*6.66,.68,z+.278,.32,1.25,.04)
   part(ink,s*6.66,.145,z,.63,.24,.68)
  }
 }
 for(const s of [-1,1]){
  for(let z of [-5.2,5.2])panel(workshop,s*7.77,2.58,z,10.4,5.16,-s*Math.PI/2)
  panel(workshop,5.84*s,2.12,-10.28,4.12,4.24)
  part(precast,5.84*s,4.69,-10.3,4.12,1.1,.12)
  part(iron,s*3.86,2.18,-10.06,.28,4.36,.4)
  part(warn,s*3.86,.89,-9.843,.24,1.61,.023)
  part(lip,s*3.68,2.15,-9.993,.047,4.3,.21)
  part(ink,s*4.27,1.27,-9.994,.25,.52,.25)
  part(amber,s*4.27,1.4,-9.851,.107,.079,.023)
  pipe(s*5.73,4.16,0,.235,21,0x414753)
  pipe(s*3.1,4.38,0,.06,21,0x8c3324)
  pipe(s*3.38,4.38,0,.067,21,0x373f4a)
  for(let z=-9;z<10;z+=2)pipe(s*5.73,4.16,z,.253,.061,iron)
  for(let z of [-7,-2,3,8]){
   part(ink,s*5.16,3.98,z,1.94,.152,.39)
   part(s>0?strip:cold,s*5.16,3.89,z,1.78,.057,.29)
   glow(bay,s*5.16,3.83,z+.15,3.2,1.4,s>0?0xffbe6e:0x9edbff,.4)
   for(const dx of [-.69,.69])part(iron,s*5.16+dx,4.43,z,.025,.97,.027)
  }
  tyre(s*4.95,-4.75,s<0?4:3);tyre(s*5.88,-4.64,2);tyre(s*5.88,.21,4)
  // Low rolling tool cabinets.
  for(let z of [-7.87,-1.47]){
   const x=s*5.49
   part(s>0?0x832524:0x233145,x,.62,z,1.26,1.02,.64)
   part(ink,x,1.149,z,1.32,.074,.68)
   for(let j=0;j<5;j++)part(lip,x,.32+j*.176,z+.33,1.14,.026,.043)
   for(let d of [-.51,.51])part(ink,x+d,.118,z,.13,.159,.52)
   ground(bay,shade,x,.075,z,2.34,1.38)
  }
 }
 for(let z of [-8,-3,2,7]){
  part(ink,0,4.39,z,2.94,.145,.55)
  for(let dz of [-.13,.13])part(cold,0,4.306,z+dz,2.73,.049,.09)
  glow(bay,0,4.24,z,5.7,1.58,0xbfe5ff,.34)
 }
 part(precast,0,4.755,-10.31,7.85,1.09,.12)
 part(ink,0,4.23,-10,7.95,.31,.52)
 part(cold,0,4.054,-9.78,3.4,.043,.09)
 glow(bay,0,4,-9.7,5,.9,0xc0eaff,.32)
 const steel=solid(0xffffff,texture(512,512,(c,w,h)=>{
  const grad=c.createLinearGradient(0,0,w,0)
  ;['#18202b','#354250','#546374','#374556','#1b2331'].forEach((a,i)=>grad.addColorStop(i/4,a))
  c.fillStyle=grad;c.fillRect(0,0,w,h)
  for(let i=0;i<h;i+=16){
   c.fillStyle='#03070d99';c.fillRect(0,i,w,3)
   c.fillStyle='#ddeaff45';c.fillRect(0,i+3,w,1)
  }
 }))
 box(shutter,steel,0,2.13,-10.17,7.52,4.26,.172)
 box(shutter,ink,0,.07,-10.14,7.48,.14,.24)
 const doorFlares=[],tail=[]
 for(let s of [-1,1]){
  const beam=new T.MeshBasicMaterial({map:halo,color:0xbbdeff,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false})
  doorFlares.push(panel(beam,s*1.63,.67,-10.036,4.6,1.64))
  tail.push(glow(lights,s*.66,.76,2.38,1.13,.72,0xff1a09,.68))
 }
 const lightLeak=glow(bay,0,.36,-9.68,16,6.8,0xffb35b,0)
 // The reflection pass uses a camera mirrored in the actual floor plane.
 const reflection=new T.WebGLRenderTarget(768,432,{minFilter:T.LinearFilter,magFilter:T.LinearFilter})
 const reflected=new T.PerspectiveCamera(),matrix=new T.Matrix4()
 const floorMat=new T.ShaderMaterial({
  uniforms:{carPos:{value:new T.Vector2()},reflection:{value:reflection.texture},matrixVP:{value:matrix},noiseTex:{value:rough},shine:{value:1},door:{value:0}},
  vertexShader:`
    varying vec3 wp; varying vec2 local; varying vec4 refl;
    uniform mat4 matrixVP;
    void main(){
     wp=(modelMatrix*vec4(position,1.)).xyz;
     local=wp.xz-vec2(0.,modelMatrix[3].z);
     refl=matrixVP*vec4(wp,1.);
     gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }`,
  fragmentShader:`
    varying vec3 wp; varying vec2 local; varying vec4 refl;
    uniform sampler2D reflection,noiseTex;
    uniform float shine,door;uniform vec2 carPos;
    void main(){
     vec2 p=wp.xz-carPos;
     float n=texture2D(noiseTex,local*.14).r;
     float grain=texture2D(noiseTex,local*.51).r;
     vec2 uv=.5+.5*refl.xy/refl.w+vec2(.014*(grain-.5),.041*(n-.5));
     vec3 reflected=vec3(0.);
     for(int i=-2;i<=2;i++)reflected+=texture2D(reflection,uv+float(i)*vec2(.001,.0045)).rgb*.2;
     float seam=step(.009,min(abs(mod(local.x+1.9,3.8)-1.9),abs(mod(local.y,3.6)-1.8)));
     float pool=exp(-.054*dot(local,local));
     vec3 color=vec3(.039,.052,.071)*(.22+.92*pool)*(.24+n*1.2+grain*.38);
     color+=reflected*(.055+.16*n);
     float beam=-p.y-1.6;
     float wide=max(.12,.2+beam*.19);
     float lamp=exp(-pow(abs(abs(p.x)-(.72+beam*.12))/wide,2.))*smoothstep(0.,1.4,beam);
     color+=vec3(.31,.44,.55)*lamp*shine*(.5+n)*exp(-max(beam,0.)*.125);
     float brake=exp(-4.3*abs(abs(p.x)-.68)-1.26*abs(p.y-2.44));
     color+=vec3(.85,.011,.002)*brake*shine*(.2+grain);
     color+=door*vec3(.49,.22,.076)*exp(-.24*abs(local.y+10.))*exp(-.044*p.x*p.x);
     float paint=1.-smoothstep(.028,.052,abs(abs(p.x)-2.38));
     color=mix(color,vec3(.52,.32,.068)*(.25+n),paint*.63);
     color*=mix(.45,1.,seam);
     gl_FragColor=vec4(color,1.);
     #include <colorspace_fragment>
    }`
 })
 const floor=ground(bay,floorMat,0,.056,0,15.65,20.78)
 const ease=(v,min,max)=>T.MathUtils.smoothstep(v,min,max)
 function pose(t,d,portrait){
  const rise=ease(t,.47,2.62),align=ease(t,0,2.65),pull=ease(t,1.5,4.85)
  const flash=Math.exp(-Math.pow((t-.52)/.22,2))
  const outdoors=ease(d,7,17)
  const shimmer=.003*Math.sin(t*56)*flash
  bay.position.z=d;bay.position.x=lights.position.x=x
  bay.visible=d<22
  roadWorld.visible=t>.42
  lights.visible=d<20&&!showroom.active
  shutter.position.y=rise*4.6
  doorFlares.forEach(a=>a.material.opacity=(.71+.28*flash)*(1-ease(rise,.01,.28)))
  lightLeak.material.color.set(settings.weather==='rain'?0xb5cfea:0xffb35b)
  lightLeak.material.opacity=rise*(1-outdoors)*(settings.light==='night'?.1:.46)
  tail.forEach(a=>a.material.opacity=(.47+flash*.53)*(1-outdoors))
  floorMat.uniforms.shine.value=1+flash*1.6
  floorMat.uniforms.door.value=rise*(settings.light==='night'?.15:settings.weather==='rain'?.31:1)
  player.position.y=.056*(1-ease(d,8.4,12.4))
  player.rotation.x=shimmer+.014*ease(t,1.8,2.32)*(1-ease(t,3.1,4.6))
  player.visible=true
  indoor.value=1-outdoors
  exposure.value=T.MathUtils.lerp(.72+flash*.15,exposure.value,outdoors)
  const chase=chaseRig(portrait)
  const angle=.459*(1-align),radius=6.08+portrait*3.42
  cam.position.set(Math.sin(angle)*radius,T.MathUtils.lerp(1.51+portrait*.64,chase.y,pull)+shimmer,
   T.MathUtils.lerp(radius*Math.cos(angle),chase.z,pull))
  cam.rotation.set(T.MathUtils.lerp(showroom.active?-.12:-.069,chase.pitch,pull),angle+.054*(1-align),0,'YXZ')
  cam.position.x+=x
  cam.fov=T.MathUtils.lerp(44,chase.fov,pull)
  cam.updateProjectionMatrix()
 }
 let lastReflection=-1
 function reflect(t){
  if(!bay.visible)return
  if(t===0&&lastReflection===0&&reflected.aspect===cam.aspect&&art.image)return
  const hero=showroom.active?cars.find(m=>m?.visible&&Math.abs(m.position.x)<4.4)||player:player
  floorMat.uniforms.carPos.value.set(hero.position.x,hero.position.z)
  const prev=roadWorld.visible
  floor.visible=false;roadWorld.visible=false
  reflected.copy(cam);reflected.position.y=.112-cam.position.y
  reflected.rotation.set(-cam.rotation.x,cam.rotation.y,0,'YXZ')
  reflected.updateMatrixWorld()
  matrix.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse)
  renderer.setRenderTarget(reflection)
  renderer.render(scene,reflected)
  renderer.setRenderTarget(null)
  floor.visible=true;roadWorld.visible=prev
  lastReflection=art.image?t:-1
 }
 function leave(){
  indoor.value=0
  bay.visible=lights.visible=false;roadWorld.visible=true
  player.position.y=0
 }
 return {pose,reflect,leave,invalidate(){lastReflection=-1}}
})()
