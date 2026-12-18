'use strict'
let view='chase',lastMirror=-Infinity
const rearCam=new T.PerspectiveCamera(36,3.8,.16,150)
const mirror=$('mirror').getContext('2d'),wing=$('wing').getContext('2d')
function changeView(request){
 view=view===request?'chase':request
 document.body.classList.toggle('inside',view==='cockpit')
 $('camera').setAttribute('aria-pressed',String(view!=='chase'))
 $('camera').textContent=view==='chase'?'Cockpit · C':view==='side'?'Poursuite · V':'Poursuite · C'
 if(view==='cockpit')lastMirror=-Infinity
}
$('camera').onclick=()=>changeView(view==='side'?'side':'cockpit')
function setCamera(tall,pace){
 player.visible=view!=='cockpit'
 if(view==='cockpit'){
  // Keep the horizon in the windshield. The driver's gaze follows the
  // heading with a smaller angle than the car, to keep lane markings readable.
  cam.position.set(x-.32+Math.sin(motion.heading)*.16,1.14,.02)
  cam.rotation.set(-.022+motion.pitch*.4,-motion.head*.65,motion.roll*.35,'YXZ')
  cam.fov=65+pace*4
  cam.setViewOffset(innerWidth,innerHeight,0,innerHeight*.175,innerWidth,innerHeight)
 }else{
  if(cam.view?.enabled)cam.clearViewOffset()
  if(view==='side'){
   const offset=Math.min(4.85,9.23-x)
   cam.position.set(x+offset,1.46+tall*.62,4.23+tall*2)
   cam.rotation.set(-.063,Math.atan2(offset,cam.position.z+.46),0,'YXZ')
   cam.fov=49+tall*5
   for(const c of traffic)if(c.d<1 && c.position.x>x+1.6 && c.position.x<cam.position.x+1.5)c.visible=false
  }
 }
}
function dashboard(gear,rpm,dt){
 $('digital').textContent=Math.round(speed)
 $('trans').textContent='KM/H  ·  M'+gear
 // Full lock on the cockpit wheel is 45 degrees each way.
 const angle=(Math.PI/4)*T.MathUtils.clamp(motion.steer*1.012,-1,1)
 $(['steering','v12Wheel','rsWheel'][chosen]).style.transform='rotate('+angle+'rad)'
 if(chosen===2)$('rsNeedle').setAttribute('transform','rotate('+(-138+rpm*246)+')')
 if(chosen===1)$('v12Needle').setAttribute('transform','rotate('+(-119+rpm*238)+' 610 559)')
 // Small rear view, separately projected and mirrored. Render it less often
 // than the forward view, then restore the main WebGL viewport.
 const time=performance.now()
 if(time-lastMirror<62)return
 lastMirror=time
 rearCam.position.set(x,1.19,.4)
 rearCam.rotation.set(-.083,Math.PI-motion.heading,0,'YXZ')
 const ratio=renderer.getPixelRatio()
 const w=Math.min(420,renderer.domElement.width),h=Math.round(w/3.8)
 renderer.setScissorTest(true)
 renderer.setScissor(0,0,w/ratio,h/ratio)
 renderer.setViewport(0,0,w/ratio,h/ratio)
 renderer.render(scene,rearCam)
 const surface=renderer.domElement
 mirror.clearRect(0,0,420,110)
 mirror.drawImage(surface,0,surface.height-h,w,h,0,0,420,110)
 wing.clearRect(0,0,170,95)
 wing.drawImage(surface,w*.52,surface.height-h,w*.46,h,0,0,170,95)
 renderer.setScissorTest(false)
 renderer.setViewport(0,0,innerWidth,innerHeight)
}
