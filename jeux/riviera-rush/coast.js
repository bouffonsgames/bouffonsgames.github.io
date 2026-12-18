'use strict'
// Distance along the boulevard, in metres. Traffic, the ribbon of asphalt and
// roadside instances share this moving coordinate system and its tangent.
const loop=1200
const cityTime={value:0},tangent={value:new T.Vector4()}
const roadPath=`
uniform float travel;
uniform vec4 tangent;
vec3 bend(vec3 p){
 float s=travel-p.z;
 float climb=clamp((s-460.)/410.,0.,1.);
 vec2 offset=vec2(8.*sin(.0104719755*s),5.-5.*cos(6.2831853*climb));
 p.xy+=offset-tangent.xy+p.z*tangent.zw;
 return p;
}`
function profile(s){
 const a=s*Math.PI/300,b=T.MathUtils.clamp((s-460)/410,0,1)*2*Math.PI
 return [8*Math.sin(a),5-5*Math.cos(b),8*Math.PI/300*Math.cos(a),10*Math.PI/410*Math.sin(b)]
}
function carOnRoad(car,d){
 const t=tangent.value,[dx,dy,yaw,pitch]=profile(travel.value+d)
 car.position.set(car.lane*4-8+dx-t.x-d*t.z,dy-t.y-d*t.w,-d)
 car.rotation.set(pitch-t.w,(car.oncoming?Math.PI:0)-(yaw-t.z),0,'YXZ')
}
const asphalt=texture(1536,1024,(c,w,h)=>{
 const pix=c.createImageData(w,h)
 const strips=Array.from({length:w},(_,i)=>Math.sin(i*.165)*.72+rand()*2.2)
 for(let row=0,i=0;row<h;row++)for(let col=0;col<w;col++,i+=4){
  const x=col*40/w-25.5,z=row*30/h
  const tire=2.8*Math.sin(x*3.14159)+2*Math.sin(x*1.57)
  const n=rand()*16+strips[col]+tire+1.6*Math.sin(x*6+Math.sin(z*.61))+.85*Math.cos(x*16+z)
  pix.data[i]=38+n;pix.data[i+1]=44+n;pix.data[i+2]=72+n*1.2;pix.data[i+3]=255
 }
 c.putImageData(pix,0,0)
 c.scale(w/40,h/30);c.translate(25.5,0)
 function line(x,col,size,skip=0){
  c.fillStyle=col
  if(!skip)c.fillRect(x-size/2,0,size,30)
  else for(let j=0;j<30;j+=skip){
   const f=c.createLinearGradient(0,j,0,j+4.35)
   f.addColorStop(0,'#e1e6ff33');f.addColorStop(.065,col);f.addColorStop(.94,col);f.addColorStop(1,'#e1e6ff55')
   c.fillStyle=f;c.fillRect(x-size/2,j,size,4.35)
   c.fillStyle='#ffefd6';c.fillRect(x-.04,j+6.6,.08,.105)
  }
 }
 for(const x of [-19.5,-15.5,-6,-2,2,6])line(x,'#fffcf8',.165,10)
 for(const x of [-11.64,-9.65])line(x,'#ffbe00',.214)
 for(const x of [-23.54,10.06,13.93])line(x,'#f8f6f1',.14)
 for(const x of [-24.5,-10.65,14]){
  const g=c.createLinearGradient(x-1.6,0,x+1.6,0);g.addColorStop(0,'#10112900');g.addColorStop(.5,'#0c1027bf');g.addColorStop(1,'#15132600')
  c.fillStyle=g;c.fillRect(x-1.6,0,3.2,30)
 }
})
asphalt.anisotropy=4
const road=new T.ShaderMaterial({
 uniforms:{travel,tangent,surface:{value:asphalt},velocity:{value:0},wet:{value:0},tone:{value:new T.Color()},haze:{value:new T.Color()},density:{value:.007}},
 vertexShader:roadPath+`
 varying vec2 uvRoad;varying float eye;
 void main(){
  vec3 p=(modelMatrix*vec4(position,1.)).xyz;
  uvRoad=vec2((p.x+25.5)/40.,(travel-p.z)/30.);
  vec4 v=viewMatrix*vec4(bend(p),1.);eye=-v.z;
  gl_Position=projectionMatrix*v;
 }`,
 fragmentShader:`
 uniform float velocity,wet,density;uniform sampler2D surface;uniform vec3 tone,haze;
 varying vec2 uvRoad;varying float eye;
 void main(){
  vec3 col=texture2D(surface,uvRoad).rgb;
  float section=fract((uvRoad.y*30.-102.+150.)/300.)-.5;
  float shade=1.-.52*(1.-smoothstep(.007,.02,abs(section)));
  float band=sin(uvRoad.x*478.+uvRoad.y*.9)*.5+.5;
  float pool=pow(max(0.,cos(uvRoad.x*15.3)),8.);
  col=col*tone*shade+vec3(.006,.007,.018)*velocity*band;
  col+=vec3(.082,.036,.024)*smoothstep(20.,95.,eye)*(.65+.35*band);
  col+=wet*(vec3(.12,.09,.13)*pool+vec3(.054,.05,.083)*band)*(.36+.64*min(1.,eye/24.));
  gl_FragColor=vec4(mix(col,haze,1.-exp(-density*density*eye*eye)),1.);
  #include <colorspace_fragment>
 }`
})
const roadMesh=put(scene,new T.PlaneGeometry(40,430,1,145),road,-5.5,0,-140)
roadMesh.rotation.x=-Math.PI/2
// A single instanced draw per material and shape, including off-axis façades.
const streets=new Map(),tmpBlock=new T.Object3D()
const cityStone=flat(0xffffff),cityLights=flat(0xffffff),cityTraffic=flat(0xffffff)
function block(m,x,y,s,w,h,d,color=0xffffff,geo=cube,ry=0,rz=0){
 if(!streets.has(m))streets.set(m,[])
 const list=streets.get(m)
 tmpBlock.position.set(x,y,-s);tmpBlock.rotation.set(0,ry,rz);tmpBlock.scale.set(w,h,d);tmpBlock.updateMatrix()
 list.push([tmpBlock.matrix.clone(),new T.Color(color)])
 list.geo=geo
}
function pane(m,x,y,s,w,h,angle=0){block(m,x,y,s,w,h,1,0xffffff,plane,angle)}
function facade(style){
 const map=texture(512,1024,(c,w,h)=>{
  const frame=style===2||style===4,rounded=style===4
  const pal=[['#394075','#9381a2','#41476c'],['#182d58','#6970a3','#2e4371'],['#534556','#c28978','#544369'],['#233552','#93718b','#333464'],['#3d416d','#827490','#494368']][style]
  const g=c.createLinearGradient(0,0,w,70);pal.forEach((v,i)=>g.addColorStop(i*.5,v))
  c.fillStyle=g;c.fillRect(0,0,w,h)
  const floors=16,units=style===1?10:12,unit=w/units
  for(let i=0;i<floors;i++){
   const y=i*64
   c.fillStyle='#211f3b7a';c.fillRect(0,y,512,9)
   for(let j=0;j<units;j++){
    const x=j*unit,lit=rand()<.215
    c.fillStyle=lit?['#ffb169','#ffefb9','#f7a173','#ffe5ad'][Math.floor(rand()*4)]:'#181d40'
    c.globalAlpha=lit?.55+.38*rand():.34*rand()
    c.fillRect(x+2,y+9,unit-4,46)
    if(lit){
     c.fillStyle='#fff4c2';c.fillRect(x+3,y+10,unit-6,3)
     c.fillStyle='#80445166';c.fillRect(x+2,y+9,rand()*unit*.66,47)
     c.fillStyle='#57324566';c.fillRect(x+unit*.29,y+45,unit*.62,10)
    }
    c.globalAlpha=1;c.fillStyle='#1b1b38ac';c.fillRect(x,y,2,64)
    c.fillStyle='#ffe1e370';c.fillRect(x+2,y,1,64)
   }
   c.fillStyle=frame?'#2a2941':'#242648bd';c.fillRect(0,y+54,w,10)
   c.fillStyle=frame?'#e1cfc7':'#ffcaa491';c.fillRect(0,y+55,w,frame?7:2)
   if(frame){
    c.fillStyle=rounded?'#9092b5b0':'#b43838a8';c.fillRect(0,y+36,w,19)
    c.fillStyle='#ffedda';c.fillRect(0,y+34,w,2)
    for(let j=0;j<12;j++){c.fillStyle='#28213d9a';c.fillRect(j*unit,y+36,2,18)}
   }
  }
  for(let j=0;j<4;j++){
   c.fillStyle='#232744bb';c.fillRect(j*128,0,6,h)
   c.fillStyle=style===1?'#ffe9cc':'#c3c0d587';c.fillRect(j*128+5,0,3,h)
  }
  if(style===1)for(let y=0;y<1024;y+=512){
   c.beginPath();c.moveTo(0,y);c.lineTo(512,y+512);c.moveTo(512,y);c.lineTo(0,y+512)
   c.strokeStyle='#483959';c.lineWidth=15;c.stroke()
   c.strokeStyle='#ffe5cf';c.lineWidth=9;c.stroke()
  }
  const fade=c.createLinearGradient(0,0,0,h);fade.addColorStop(0,'#ffc4ac61');fade.addColorStop(.72,'#eb808500');fade.addColorStop(1,'#392c5b61')
  c.fillStyle=fade;c.fillRect(0,0,w,h)
 })
 if(style===4)map.repeat.x=3
 return flat(0xffffff,map)
}
const towers=[0,1,2,3,4].map(facade)
const podiums=Array.from({length:3},(_,style)=>flat(0xffffff,texture(1024,256,(c,w,h)=>{
 c.fillStyle='#292037';c.fillRect(0,0,w,h)
 for(let i=0;i<4;i++){
  const x=i*256,k=(i+style)%4
  const g=c.createLinearGradient(0,58,0,h)
  g.addColorStop(0,'#fffada');g.addColorStop(.34,['#ed8438','#ffca82','#8e7daa','#ffc674'][k]);g.addColorStop(1,'#713537')
  c.fillStyle=g;c.fillRect(x+6,63,244,179)
  for(let j=0;j<5;j++){
   c.fillStyle='#322642';c.fillRect(x+j*51,63,5,183)
   c.fillStyle='#472f548c';c.fillRect(x+j*51+13,135+rand()*58,26,70)
   c.fillStyle='#fffccc';c.fillRect(x+j*51+7,93,35,3)
  }
  c.fillStyle=['#7b3443','#232441','#4b4daf','#b05432'][k];c.fillRect(x+5,9,242,48)
  c.fillStyle='#fff7da';c.font='bold 26px Arial';c.textAlign='center'
  c.fillText([['M I R A','B A Y   8','PALMA','O C E A N'],['NO. 23','A U R A','MARINA','CLUB  77'],['RIVA','M  I  A','BISCAYNE','S O L']][style][k],x+128,44)
  if(k===1||style===2&&k===2){c.fillStyle='#171538be';c.fillRect(x,2,256,239)}
  c.fillRect(x,57,256,5);c.fillRect(x,0,256,4)
 }
})))
const neon=flat(0xffffff,texture(512,256,(c,w,h)=>{
 const b=c.createLinearGradient(0,0,100,h);b.addColorStop(0,'#ff2757');b.addColorStop(.4,'#db1e86');b.addColorStop(1,'#3327c0')
 c.fillStyle=b;c.fillRect(0,0,w,h)
 c.shadowBlur=15;c.shadowColor='#fff';c.lineWidth=6
 for(let y=-30;y<290;y+=45){
  c.strokeStyle=y>120?'#a1faff':'#ffc4de'
  c.beginPath();for(let x=0;x<=w;x+=4)c.lineTo(x,y+21*Math.sin(x*.022+y*.006));c.stroke()
 }
}))
const palmMap=new T.TextureLoader().load(fronds)
palmMap.colorSpace=T.SRGBColorSpace
const palm=new T.MeshBasicMaterial({map:palmMap,alphaTest:.35,side:T.DoubleSide})
const roundTower=new T.CylinderGeometry(.5,.5,1,24)
const bulb=flat(0xffffff,texture(64,64,c=>{
 const g=c.createRadialGradient(32,32,1,32,32,32)
 g.addColorStop(0,'#ffffddfa');g.addColorStop(.14,'#ffd47488');g.addColorStop(.5,'#ffb55428');g.addColorStop(1,'#ff880000')
 c.fillStyle=g;c.fillRect(0,0,64,64)
}))
Object.assign(bulb,{transparent:true,depthWrite:false,blending:T.AdditiveBlending})
const train=flat(0xffffff,texture(1024,128,(c,w,h)=>{
 c.fillStyle='#192641';c.fillRect(0,0,w,h);c.fillStyle='#b9ccdb';c.fillRect(0,0,w,9);c.fillRect(0,90,w,20)
 c.fillStyle='#64f8ff';c.fillRect(0,97,w,6)
 for(let i=0;i<16;i++){
  const x=i*64
  c.fillStyle=i%4===0?'#99bec8':'#fff5b0'
  c.fillRect(x+4,18,57,58)
  c.fillStyle='#efffff';c.fillRect(x+6,18,54,6)
  c.fillStyle='#2939548a';c.fillRect(x+4,66,56,11);c.fillRect(x+32,20,2,58)
  if(rand()<.64){c.beginPath();c.arc(x+19,54,6,0,Math.PI*2);c.fill();c.fillRect(x+11,60,16,16)}
 }
 c.fillStyle='#242938';c.fillRect(0,0,10,128)
}))
train.map.repeat.x=3.45
const signs=['BAYFRONT','BRICKELL','BISCAYNE BAY','DOWNTOWN'].map(name=>flat(0xffffff,texture(512,160,(c,w,h)=>{
 c.fillStyle='#106864';c.fillRect(0,0,w,h);c.strokeStyle='#fffae9';c.lineWidth=5;c.strokeRect(6,6,w-12,h-12)
 c.textAlign='center';c.font='bold 54px Arial';c.fillStyle='#fffde3';c.fillText(name,256,78)
 for(let x of [115,397]){
  c.beginPath();c.moveTo(x,96);c.lineTo(x,135);c.moveTo(x-16,118);c.lineTo(x,136);c.lineTo(x+16,118);c.stroke()
 }
})))
const stone=(...args)=>block(cityStone,...args),lit=(...args)=>block(cityLights,...args)
for(let i=0;i<50;i++){
 const s=12+i*24
 if(s>570&&s<905)continue
 for(const side of [-1,1]){
  const type=[0,2,3,4,0,1,4,2,1,0,3,4,1][(i+(side>0?4:0))%13]
  const wide=16+rand()*7,depth=20+rand()*3,height=31+rand()*37
  const edge=side<0?-28:18
  const x=edge+side*(wide*.5+rand()*3.5)
  block(towers[type],x,5+height/2,s,wide,height,depth,0xffffff,type===4?roundTower:cube)
  block(podiums[(i+(side>0?1:0))%3],edge+side*10,2.52,s,20,5,23.94,i%3===0?0xc1bded:0xfff4e3)
  stone(edge+side*10,5.08,s,20.8,.34,23.98,0x535375)
  lit(edge+side*10,4.84,s,20.9,.112,23.96,0xffe7ac)
  stone(x,height+5.25,s,wide*.67,.68,depth*.7,0x686078)
  if(i%3===0)stone(x,height+7.5,s,.2,6,.2,0x312c4a)
  if(side===1?i%6===3:i%9===8){
   pane(neon,edge-side*.85,8.94,s,12,6,-side*.99)
   stone(edge+side*.35,7,s,.36,7,.31,0x302336)
  }
  if(i%3===0){
   stone(edge+side*.4,2.38,s+5,1.1,4.76,1,0x3e3951)
   stone(edge+side*1,2.52,s-8,3,5,5,0x2d263e)
  }
  if(i%2===0){
   const far=height+20+rand()*26
   block(towers[i%4],x+side*24,far*.5,s+9,24,far,26,0xccbddb)
  }
 }
}
for(let s=0;s<loop;s+=15){
 const bay=s>555&&s<897
 if(!bay)for(const side of [-1,1]){
  const x=side<0?-25.25:15.36,h=6+rand()*6.8,w=6.5+rand()*3
  const z=s+rand()*3
  stone(x,h/2,z,.24,h,.25,0x65443a)
  pane(palm,x+w*.052,h+w*.25,z,w,.66*w)
  stone(x,.34,z,1.08,.38,1.08,0xcbafa4)
  if(s%30===0){lit(x-side*.15,4.8,z,.52,.14,.53,0xffd692);pane(bulb,x-side*.2,4.77,z-.29,3.54,3.54);stone(x,2.32,z,.1,4.79,.1,0x17142a)}
 }
 if(s%30===0){
  const x=-10.64
  stone(x,5.3,s,.127,10.6,.135,0x373446)
  for(const a of [-1,1]){
   stone(x+a*1.04,11.02,s,.1,2.38,.118,0x6a6774,cube,0,-a*1.11)
   lit(x+a*2.39,11.51,s,1,.13,.32,0xffffba)
   pane(bulb,x+a*2.39,11.51,s-.19,4.2,4.2)
  }
 }
}
for(let s=0;s<loop;s+=6){
 const bay=s>552&&s<900
 stone(-10.65,.403,s,.63,.806,6.01,0xc0bfce)
 stone(-10.65,.79,s,.5,.13,6.01,0xf6e3d5)
 stone(-10.65,.132,s,.85,.264,6.01,0x85829b)
 lit(-10.31,.53,s,.058,.11,.21,0xffba24)
 for(const side of [-1,1]){
  const edge=side<0?-23.98:14.2
  if(!bay){
   stone(edge+side*2.4,.085,s,5,.24,6.01,0xb5a6aa)
   stone(edge+side*37.9,-7.42,s,76,14.8,6.01,0x535475)
  }
  for(const h of [.48,.91])stone(edge,h,s,.115,.115,6.03,0xb3afbf)
  stone(edge,.51,s,.105,.94,.13,0x686777)
  if(bay){
   stone(edge,.032,s,.46,.39,6.04,0xcad3e6)
   stone(edge+side*48,-10.7,s,98,.1,6.02,0x507ba7)
   lit(edge+side*4,-10.6,s,4+rand()*4,.075,.29,0xfabb93)
  }
 }
}
// Elevated rail, with a continuous strip of windows scrolling across the road.
for(const s of [102,402,1002]){
 stone(-5,7.48,s,51,.91,4.44,0x494257)
 stone(-5,8,s,51,.27,4.58,0xb3b6c8)
 lit(-5,7.57,s,51,.13,4.6,0x61f5ff)
 lit(-5,7.2,s,51,.044,4.6,0x2ad9e3)
 stone(-5,8.17,s,51,.12,3,0x192644)
 pane(train,-5,9.52,s-1,52,2.68)
 for(const x of [-24.3,-10.67,14.4]){
  stone(x,3.54,s,.88,7.1,1.28,0x858595)
  stone(x,6.58,s,4.7,.79,2.46,0xb4a9af)
  for(const a of [-1,1])stone(x+.74*a,5.69,s,.51,2.21,1.52,0xa098a3,cube,0,-a*.66)
 }
}
for(const [s,n] of [[63,0],[504,1],[860,2],[1154,3]]){
 for(const x of [-10.65,14.13])stone(x,3.65,s,.22,7.3,.28,0x767585)
 for(const y of [6.8,7.42])stone(1.7,y,s,25,.17,.22,0x797781)
 for(let j=0;j<2;j++)pane(signs[(n+j)%4],-5+j*10,7.11,s-.25,7.7,2.4)
}
for(let i=0;i<62;i++){
 const x=-13.5-(i%3)*4,s=i*19+rand()*8
 const tone=[0xf1dfd7,0xffac20,0x38456d,0x4267a4,0xe8ecf1][i%5]
 const part=(...a)=>block(cityTraffic,...a)
 part(x,.58,s,1.9,.7,4.46,tone);part(x,1.14,s+.27,1.66,.59,2.74,0x23233a)
 part(x,1.442,s+.3,1.69,.062,2.64,tone);part(x,.4,s-2.23,1,.31,.05,0x252445)
 for(const a of [-1,1]){
  part(x+a*.648,.73,s-2.24,.5,.13,.064,0xfffddc)
  for(const dz of [-1.34,1.34])part(x+a*.853,.29,s+dz,.26,.56,.63,0x161324)
 }
}
const drawWindows=[]
for(const [material,list] of streets){
 const mesh=new T.InstancedMesh(list.geo,material,list.length)
 mesh.frustumCulled=false;scene.add(mesh)
 const moving=material===cityTraffic
 // Refresh a compact strip of the world only when crossing a block.
 // Keep one spare block on each side so the refresh is off camera.
 let windowIndex=-1
 const refresh=()=>{
  const index=Math.floor((travel.value+(moving?cityTime.value*22:0))%loop/60)
  if(index===windowIndex)return
  windowIndex=index
  let count=0
  for(const [matrix,color] of list){
   const ahead=(-matrix.elements[14]-index*60+loop+78)%loop-78
   if(ahead>405)continue
   mesh.setMatrixAt(count,matrix);mesh.setColorAt(count++,color)
  }
  mesh.count=count
  mesh.instanceMatrix.needsUpdate=true
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
 }
 refresh()
 drawWindows.push(refresh)
 material.customProgramCacheKey=()=>moving?'express':'buildings'
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{travel,tangent,cityTime})
  shader.vertexShader=roadPath+'\nuniform float cityTime;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   float s=instanceMatrix[3].z+travel${moving?'+cityTime*22.':''};
   float delta=mod(s+1110.,1200.)-1110.;
   vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
   mvPosition.z+=delta-instanceMatrix[3].z;
   if(delta < -340. || delta>74.) mvPosition.xyz=vec3(0.,-100.,50.);
   else mvPosition.xyz=bend(mvPosition.xyz);
   mvPosition=modelViewMatrix*mvPosition;
   gl_Position=projectionMatrix*mvPosition;
  `)
 }
}
streets.clear()

const drizzle=(()=>{
 const pos=[],tails=[]
 for(let i=0;i<1150;i++){
  const x=rand()*32-16,y=rand()*14,z=rand()*48-40
  pos.push(x,y,z,x,y,z);tails.push(0,1)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('tail',new T.Float32BufferAttribute(tails,1))
 const line=new T.LineSegments(geo,new T.ShaderMaterial({
  uniforms:{cityTime,travel,velocity:road.uniforms.velocity},
  transparent:true,depthWrite:false,
  vertexShader:`
   uniform float cityTime,travel,velocity;attribute float tail;
   void main(){
    vec3 p=position;
    p.y=mod(p.y-cityTime*15.,14.);
    p.z=mod(p.z+travel+40.,48.)-40.;
    p+=tail*vec3(.018,.36,-.09-velocity*1.82);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
  fragmentShader:'void main(){gl_FragColor=vec4(.8,.87,1.,.33);}'
 }))
 line.frustumCulled=false;scene.add(line);return line
})()
function cityFrame(dt,staging,t){
 if(state==='run'||t>0)cityTime.value+=dt
 for(const refresh of drawWindows)refresh()
 tangent.value.fromArray(profile(travel.value))
 train.map.offset.x=-cityTime.value*.94
 drizzle.visible=settings.weather==='rain'&&(!staging||t>3.32)
 for(const c of traffic)if(c.visible)carOnRoad(c,-c.position.z)
}
