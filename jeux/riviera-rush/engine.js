'use strict'
const T=THREE,$=id=>document.getElementById(id),scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.1,480),renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:"high-performance"})
document.body.append(renderer.domElement)
let qualityLimit=1440*810,autoScale=1
let samples=0,frameSeconds=0,steadyFrames=0
// Measure presented game frames only. Ignore time in menus, startup and
// window switches. UI and controls always run at full browser resolution.
function adaptResolution(elapsed){
 if(state!=='run'||document.hidden||elapsed>.48||phaseTime>0){
  samples=frameSeconds=steadyFrames=0;return
 }
 samples++;frameSeconds+=elapsed
 if(frameSeconds<1.85)return
 const fps=samples/frameSeconds
 samples=frameSeconds=0
 const prev=autoScale
 if(fps<48){autoScale=Math.max(.65,autoScale*(fps<34?.79:.90));steadyFrames=0}
 else if(fps>58&&autoScale<1&&++steadyFrames>=9){autoScale=Math.min(1,autoScale+.05);steadyFrames=0}
 else if(fps<=58)steadyFrames=0
 if(autoScale!==prev)resize()
}
function resize(){
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
 const ratio=Math.min(1.25,devicePixelRatio,Math.sqrt(qualityLimit/(innerWidth*innerHeight)))*autoScale
 renderer.setPixelRatio(ratio)
 renderer.setSize(innerWidth,innerHeight)
}
onresize=resize;resize()
scene.fog=new T.FogExp2(0xffb58f,.0077)
const skyLight=new T.HemisphereLight(0xfff1ff,0xa098bb,2.1);scene.add(skyLight)
const sun=new T.DirectionalLight(0xffd597,2.4);sun.position.set(7,6,-12);scene.add(sun)
let seed=82
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
function texture(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=2;return t
}
const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),materials={}
function mat(c){return c.isMaterial?c:materials[c]??=new T.MeshPhongMaterial({color:c})}
function flat(color,map=null){return new T.MeshBasicMaterial({color,map})}
function put(g,geo,c,x,y,z){let m=new T.Mesh(geo,mat(c));g.add(m);m.position.set(x,y,z);return m}
function box(g,c,x,y,z,w,h,d){let m=put(g,cube,c,x,y,z);m.scale.set(w,h,d);return m}
function ground(g,c,x,y,z,w,d){let m=put(g,plane,c,x,y,z);m.rotation.x=-Math.PI/2;m.scale.set(w,d,1);return m}
const shade=new T.MeshBasicMaterial({map:texture(128,128,c=>{let g=c.createRadialGradient(64,64,15,64,64,64);g.addColorStop(0,'#090515ed');g.addColorStop(.64,'#09051578');g.addColorStop(1,'#09051500');c.clearRect(0,0,128,128);c.fillStyle=g;c.fillRect(0,0,128,128)}),transparent:true,depthWrite:false})
const redSpill=new T.MeshBasicMaterial({map:texture(64,64,c=>{let a=c.createRadialGradient(32,32,1,32,32,32);a.addColorStop(0,'#ffb888');a.addColorStop(1,'#ff665500');c.fillStyle=a;c.fillRect(0,0,64,64)}),color:0xff2005,transparent:true,opacity:.37,depthWrite:false,blending:T.AdditiveBlending})
