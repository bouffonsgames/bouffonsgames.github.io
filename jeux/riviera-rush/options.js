'use strict'
const defaults={mode:'free',density:'mid',weather:'clear',quality:'arcade',light:'sunset',fps:'60',sens:'100'}
function getSaved(name,fallback){
 try{return {...fallback,...JSON.parse(localStorage.getItem(name)||'{}')}}catch{return {...fallback}}
}
function saveLocal(name,value){try{localStorage.setItem(name,JSON.stringify(value))}catch{}}
const settings=getSaved('rivieraConfig8',defaults)
const stats=getSaved('rivieraStats5',{meters:0,seconds:0,peak:0,passes:0})
let dirty=false,lastSave=0
function saveStats(){
 if(!dirty)return
 saveLocal('rivieraStats5',stats)
 dirty=false;lastSave=performance.now()
}
function trackProgress(dt,move){
 if(move<=0)return
 stats.meters+=move;stats.seconds+=dt;stats.peak=Math.max(stats.peak,speed)
 dirty=true
}
function refreshStats(){
 $('totalKm').textContent=(stats.meters/1000).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' km'
 const sec=Math.floor(stats.seconds)
 $('totalTime').textContent=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':')
 $('maxSpeed').textContent=Math.round(stats.peak)+' km/h'
 $('passes').textContent=stats.passes.toLocaleString('fr-FR')
}
addEventListener('pagehide',saveStats)
function setupOptions(){
 for(const id of Object.keys(defaults)){
  const input=$(id)
  input.value=settings[id]
  if(!input.value)input.value=defaults[id]
  settings[id]=input.value
  input.oninput=()=>{
   settings[id]=input.value
   saveLocal('rivieraConfig8',settings)
   if(['light','weather','quality'].includes(id))applyWeather()
   if(['mode','density'].includes(id)&&state!=='pause')reset()
   $('sensValue').textContent=settings.sens+' %'
   input.tagName==='SELECT'&&input.blur()
  }
 }
 $('sensValue').textContent=settings.sens+' %'
 $('settings').onclick=()=>{
  $('motorLevel').value=level.value
  $('motorValue').textContent=level.value+' %'
  $('prefs').showModal()
 }
 $('motorLevel').oninput=()=>{
  level.value=$('motorLevel').value
  $('motorValue').textContent=level.value+' %'
 }
 $('garage').onclick=showroom.open
 $('accept').onclick=()=>$('prefs').close()
 $('home').onclick=()=>{reset();show('ready')}
 $('fullscreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{$('fullscreen').textContent='F11'}
 }
 const modeIcons={
  free:'<path d="M12 12C9 8 8 7 6 7a5 5 0 0 0 0 10c4 0 8-10 12-10a5 5 0 0 1 0 10c-2 0-3-1-6-5Z"/>',
  time:'<circle cx="12" cy="14" r="8"/><path d="M10 2h4M12 2v4m6 2 2-2m-8 8 3-4"/>',
  both:'<path d="M6 20V4m-4 4 4-4 4 4m8-4v16m-4-4 4 4 4-4"/>'
 }
 for(const select of document.querySelectorAll('select')){
  const row=select.parentElement
  const group=document.createElement('div')
  group.className='choices'
  group.setAttribute('role','group')
  group.setAttribute('aria-label',row.firstChild.textContent.trim())
  select.hidden=true
  row.after(group)
  const sync=()=>Array.from(group.children).forEach(b=>b.setAttribute('aria-pressed',String(b.value===select.value)))
  for(const opt of select.options){
   const b=document.createElement('button')
   b.value=opt.value;b.textContent=opt.textContent
   if(select.id==='mode'){
    b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24">'+modeIcons[b.value]+'</svg>')
   }
   b.onclick=()=>{select.value=b.value;select.dispatchEvent(new Event('input'));sync()}
   group.append(b)
  }
  sync()
 }
 $('conditions').onclick=()=>$('setup').showModal()
 $('records').onclick=()=>{refreshStats();$('stats').showModal()}
 applyWeather()
}

function applyWeather(){
 repaintGarage()
 const night=settings.light==='night',day=settings.light==='day',wet=settings.weather==='rain',mist=settings.weather==='mist'
 document.body.dataset.light=settings.light
 document.body.dataset.weather=settings.weather
 const fast=settings.quality==='fast'
 const limit=fast?960*540:1440*810
 if(qualityLimit!==limit){qualityLimit=limit;autoScale=1;resize()}
 scene.fog.color.set(night?0x24264c:mist?0xcebace:wet?0x99a3be:day?0xbedaff:0xffae85)
 scene.fog.density=mist?.022:wet?.011:night?.009:.0067
 sun.color.set(night?0xcad4ff:wet?0xc3d3de:day?0xfff9e9:0xffcfa9)
 sun.intensity=night?.66:wet?1.12:day?3:2.45
 skyLight.intensity=night?.84:wet?1.41:1.88
 const u=road.uniforms
 u.haze.value.copy(scene.fog.color)
 u.density.value=scene.fog.density
 u.wet.value=Number(wet)
 u.tone.value.setScalar(night?.43:wet?.64:day?1.48:1)
 for(const shader of paintShaders)shader.uniforms.mist.value=scene.fog.density
 for(const m of [...towers,cityStone,cityTraffic])m.color.set(night?0x8183ad:wet?0xacb5ca:day?0xebf3ff:0xfff2ee)
 palm.color.set(night?0x555789:wet?0x929ab2:day?0xeaf0df:0xe9b48e)
 bulb.opacity=night?1:wet?.8:day?.12:.62
}
