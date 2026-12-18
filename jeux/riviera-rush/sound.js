'use strict'
// Select a single bank at first start or after a car change. Never mix
// two vehicles. The idle and overrun tracks fade with the throttle.
let mix=null,enabled=true
const level=$('volume'),soundButton=$('sound')
function recordedEngine(ac,id){
 const v12=id===1,flatSix=id===2
 const master=ac.createGain()
 master.gain.value=0
 const filter=ac.createBiquadFilter()
 filter.type='lowpass'
 filter.frequency.value=flatSix?2300:v12?2050:1450
 filter.Q.value=-4
 filter.connect(master).connect(ac.destination)
 const layers=Object.entries(flatSix?flat6PCM:v12?v12PCM:enginePCM).map(([rpm,pcm])=>{
  const raw=atob(pcm)
  const buffer=ac.createBuffer(1,raw.length/2,48000)
  const samples=buffer.getChannelData(0)
  for(let i=0;i<samples.length;i++){
   const v=raw.charCodeAt(2*i)+256*raw.charCodeAt(2*i+1)
   samples[i]=(v>=32768?v-65536:v)/32768
  }
  // Match endpoints to prevent a tick when a sample loops.
  const gap=(samples[0]-samples[samples.length-1])*.5
  for(let i=0;i<64;i++){
   let fix=gap*(1+Math.cos(Math.PI*i/64))*.5
   samples[i]-=fix
   samples[samples.length-1-i]+=fix
  }
  const src=ac.createBufferSource(),gain=ac.createGain()
  gain.gain.value=0
  src.buffer=buffer;src.loop=true
  src.connect(gain).connect(filter)
  src.start()
  return {src,gain,rpm:Number(rpm.split("_").pop()),off:rpm.startsWith("off_")}
 })
 let revs=1000,last=-1,previousVolume=-1,load=0
 const power=layers.filter(a=>!a.off),coast=layers.filter(a=>a.off)
 function blend(bank,volume,t){
  let i=0
  while(i<bank.length-1&&bank[i+1].rpm<=revs)i++
  const f=i===bank.length-1?0:Math.min(1,Math.max(0,(revs-bank[i].rpm)/(bank[i+1].rpm-bank[i].rpm)))
  for(const [j,l] of bank.entries()){
   const weight=j===i?Math.cos(f*Math.PI*.5):j===i+1?Math.sin(f*Math.PI*.5):0
   l.gain.gain.setTargetAtTime(weight*volume,t,.05)
   l.src.playbackRate.setTargetAtTime(T.MathUtils.clamp(revs/l.rpm,.58,1.52),t,.043)
  }
 }
 function tick(t,ratio,accelerating,volume){
  const dt=last<0?0:Math.min(.1,t-last)
  last=t
  const target=(flatSix?1230:v12?950:1000)+(flatSix?6690:v12?6960:3900)*Math.min(1,Math.max(0,ratio))
  revs+=(target-revs)*(-Math.expm1(-dt/.118))
  if(v12||flatSix){
   load+=((accelerating?1:0)-load)*(-Math.expm1(-dt/.14))
   const release=(1-load)*T.MathUtils.smoothstep(revs,1300,2450)
   blend(power,Math.cos(release*Math.PI*.5),t)
   blend(coast,Math.sin(release*Math.PI*.5),t)
  }else for(const layer of layers){
   const distance=Math.abs(revs-layer.rpm)/1000
   const weight=distance>=1?0:.5+.5*Math.cos(Math.PI*distance)
   layer.gain.gain.setTargetAtTime(weight,t,.055)
   layer.src.playbackRate.setTargetAtTime(Math.min(1.7,Math.max(.57,revs/layer.rpm)),t,.048)
  }
  const output=.32*Math.min(1,Math.max(0,volume))*(accelerating?1:.64)
  if(previousVolume!==output){
   master.gain.setTargetAtTime(output,t,output===0?.009:.09)
   previousVolume=output
  }
 }
 return {ac,tick,id,dispose(){for(const l of layers){l.src.stop();l.src.disconnect()}filter.disconnect();master.disconnect()}}
}
function switchOff(){
 enabled=false
 soundButton.textContent='Moteur OFF'
 soundButton.setAttribute('aria-pressed','false')
 level.hidden=true
 if(mix)mix.tick(mix.ac.currentTime,0,false,0)
}
function wakeAudio(){
 if(!enabled)return
 try{
  if(mix&&mix.id!==chosen){
   const ac=mix.ac
   mix.dispose();mix=recordedEngine(ac,chosen)
  }
  mix??=recordedEngine(new AudioContext(),chosen)
  if(mix.ac.state==='suspended')mix.ac.resume().catch(switchOff)
 }catch{switchOff()}
}
function updateSound(gear,rpm){
 if(!mix||!enabled)return
 if(state==='launch'){
  const t=phaseTime,burst=.59*Math.exp(-(((t-.43)/.23)**2))
  mix.tick(mix.ac.currentTime,burst+speed/108,t>.15&&t<.8||t>1.75,Number(level.value)/100)
  return
 }
 const ratio=gear===1?speed/58:rpm
 const gas=(keys.arrowup||keys.w||keys.z)&&!(keys.s||keys.arrowdown)
 mix.tick(mix.ac.currentTime,ratio,gas,state==='run'?Number(level.value)/100:0)
}
soundButton.onclick=()=>{
 if(enabled){switchOff();return}
 enabled=true
 level.value=$('motorLevel').value
 level.hidden=false
 soundButton.textContent='Moteur ON'
 soundButton.setAttribute('aria-pressed','true')
 wakeAudio()
}
level.addEventListener('keydown',e=>e.stopPropagation())
level.addEventListener('change',()=>{$('motorLevel').value=level.value;level.blur()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mix)mix.tick(mix.ac.currentTime,0,false,0)})
window.addEventListener('blur',()=>{if(mix)mix.tick(mix.ac.currentTime,0,false,0)})
