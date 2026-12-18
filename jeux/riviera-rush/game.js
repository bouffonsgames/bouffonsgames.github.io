function shell(g,color,rows){
 let v=[],idx=[]
 rows.forEach(([z,w,b,t],j)=>{
 let ring=[[-.88,0],[-1,.3],[-.99,.78],[-.86,.97],[-.6,1],[.6,1],[.86,.97],[.99,.78],[1,.3],[.88,0]]
 ring.forEach(([x,y],i)=>{v.push(x*w,b+y*(t-b),z);let k=j*10+i,n=j*10+(i+1)%10;if(j)idx.push(k-10,k,n,n,n-10,k-10)})
 })
 for(let i=1,k=rows.length*10-10;i<9;i++)idx.push(0,i,i+1,k,k+i+1,k+i)
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals()
 put(g,geo,color,0,0,0)
}

let net=null
let player=model(chosen)
// The glass and paint share the same light field as the player.
const trafficColors=[0xf2eeec,0x184fa2,0x272239,0xffac20,0xa7aabe,0x184558,0xf5ebdf,0xb21629].map(c=>lacquer(c,.095))
const tinted=lacquer(0x060b19,.128,.75),rubber=0x141421,led=flat(0xf31814),core=flat(0xff9977)
function trafficCar(i){
 const g=new T.Group();scene.add(g)
 const van=i===0||i%7===5,suv=i%3===0,paint=trafficColors[i===1?6:i%8],height=van?2.16:suv?1.69:1.415
 g.paint=paint.uniforms.base.value;g.roof=height
 ground(g,shade,0,.033,.25,3.8,7.6)
 shell(g,paint,[[-2.25,.84,.21,.65],[-1.42,.96,.18,.88],[0,.96,.18,.91],[1.35,.976,.18,1.076],[2.12,.96,.24,1.01],[2.25,.92,.35,.944]])
 let tip=van?2.17:suv?2.02:1.78
 shell(g,tinted,[[-1.36,.88,.79,.92],[-.68,.78,.85,height-.035],[-.47,.775,.87,height],[tip-.7,.786,.864,height],[tip-.54,.81,.871,height-.039],[tip,.885,.899,1.013]])
 const glassEdge=tip-.05
 box(g,paint,0,height-.034,tip-.56,1.53,.036,.14)
 box(g,rubber,0,1.031,glassEdge,1.58,.034,.064)
 box(g,paint,0,1.02,2.1,1.63,.045,.23)
 box(g,paint,0,.887,2.241,1.5,.092,.057)
 box(g,0xb7b9b9,0,.821,2.29,.125,.061,.033)
 box(g,paint,0,height-.007,(tip-1.14)/2,1.38,.064,tip-.06)
 box(g,rubber,0,.32,-2.263,1.04,.147,.033)
 for(let s of [-1,1]){
  for(let z of [-1.4,1.43]){
   let wheel=put(g,new T.CylinderGeometry(.355,.355,.27,20),rubber,s*.86,.36,z);wheel.rotation.z=Math.PI/2
   let hub=put(g,new T.CylinderGeometry(.22,.22,.28,12),0x73788d,s*.86,.36,z);hub.rotation.z=Math.PI/2
  }
  box(g,flat(0xfff7ce),s*.559,.535,-2.262,.505,.096,.032)

  box(g,paint,s*1.04,.94,-.58,.23,.105,.23)
  const pillar=box(g,paint,s*.798,(1.018+height)/2,tip-.31,.091,Math.hypot(height-1.018,.6),.084)
  pillar.rotation.x=-Math.atan2(.6,height-1.018)
  box(g,paint,s*.85,(height+.87)/2,.06,.058,height-.87,.082)
  box(g,paint,s*.875,.937,tip-.37,.095,.266,.59)
  box(g,rubber,s*.61,.795,2.24,.65,.139,.06)
  box(g,led,s*.61,.811,2.28,.636,suv?.142:.11,.028).rotation.z=s*.07
  box(g,core,s*.635,.819,2.306,.49,.032,.01).rotation.z=s*.07
  ground(g,redSpill,s*.69,.041,2.33,.79,1.93)
 }
 box(g,rubber,0,.304,2.185,1.73,.168,.18)
 box(g,paint,0,.433,2.196,1.77,.081,.156)
 box(g,rubber,0,.552,2.24,.54,.167,.059)
 box(g,led,0,height-.061,tip-.535,.45,.029,.085)
 for(let s of [-1,1]){
  box(g,core,s*.776,.43,2.285,.192,.032,.01)
  box(g,0x939597,s*.663,.27,2.288,.265,.071,.04)
  box(g,rubber,s*.663,.27,2.31,.217,.045,.02)
 }
 box(g,0xe1dfd7,0,.567,2.282,.45,.131,.04)
 batchBody(g,true)
 return g
}
const fleet=Array.from({length:27},(_,i)=>trafficCar(i))
let traffic=[],remaining=90

let parked=false
let keys={},state='ready',speed=0,x=0,vx=0,distance=0,points=0,combo=0,timer=0,record=0
try{record=Number(localStorage.rivieraBest)||0}catch{}
function spawn(car,d,lane){
 const oncoming=settings.mode==='both'&&lane<2
 Object.assign(car,{d,lane,v:(oncoming?-1:1)*(65+rand()*55),passed:false,oncoming})
 car.rotation.y=oncoming?Math.PI:0
 car.position.set(lane*4-8,0,-d)
}
// Bicycle model in metres and radians, with the rear axle as the origin.
// Driver input requests a lane-change heading. Steering angle changes the
// heading first, then the rear wheels follow the new tangent.

function newMotion(){
 return {rear:0,heading:0,steer:0,delta:0,turn:0,roll:0,pitch:0,trail:0,pan:0,pace:0,head:0,surge:0}
}
let motion=newMotion()
function drive(dt,input,accel){
 const m=motion,v=speed/3.6
 const {wheelbase,rearOffset}=player
 const response=spec.agility/88
 const follow=(a,b,tau)=>a+(b-a)*(-Math.expm1(-dt/tau))
 m.steer=follow(m.steer,input,(input===0?.048:.065)/response)
 const limit=Math.min(.294,.288*response*settings.sens/100,Math.atan2((6.95+.009*speed)*response*settings.sens/100,Math.max(1,v)))
 const edge=8.5-Math.sign(m.steer)*x
 const goal=limit*m.steer*T.MathUtils.smoothstep(edge,0,1.42)
 const desiredRate=(goal-m.heading)*10*response
 const rack=Math.atan2(wheelbase*desiredRate,Math.max(3,v))
 m.delta=follow(m.delta,T.MathUtils.clamp(rack,-.5,.5),.036)
 const old=m.heading,oldV=vx
 const rate=v*Math.tan(m.delta)/wheelbase
 m.heading=T.MathUtils.clamp(old+rate*dt,-.30,.30)
 m.rear+=v*Math.sin((old+m.heading)/2)*dt
 const front=m.rear+wheelbase*Math.sin(m.heading)
 // Keep both axles inside the guardrails, including while countersteering.
 const over=Math.max(0,Math.max(m.rear,front)-8.5)+Math.min(0,Math.min(m.rear,front)+8.5)
 m.rear-=over
 x=m.rear+rearOffset*Math.sin(m.heading)
 vx=v*Math.sin(m.heading)
 m.turn+=m.heading-old
 m.roll=follow(m.roll,.021*Math.tanh((vx-oldV)/(dt*25)),.105)
 m.pitch=follow(m.pitch,.011*Math.tanh(accel/13)*Math.min(1,v/4),.15)
 m.trail=follow(m.trail,.071*vx,.119)
 m.pan=follow(m.pan,-.082*m.trail,.09)
 m.head=follow(m.head,m.heading,.123)
 m.pace=follow(m.pace,T.MathUtils.smoothstep(speed,48,263),.37)
 // Acceleration is signed. Lifting the throttle recentres the camera gently,
 // braking closes the gap quickly, then the spring settles at rest.
 const load=T.MathUtils.clamp(accel/13,-1,1)*T.MathUtils.smoothstep(speed,0,38)
 m.surge=follow(m.surge,load,load<-.48?.21:.31)
}
const releaseTime=4.85,launchDistance=4*(releaseTime-1.75)**2
let phaseTime=0,roadOffset=0
function reset(){
 if(view!=='chase')changeView(view)
 if(cam.view?.enabled)cam.clearViewOffset()
 roadOffset=0
 motion=newMotion()
 lastSector=radarTick=cityTime.value=0
 $('callout').getAnimations().forEach(a=>a.cancel())
 speed=distance=x=vx=points=combo=timer=0
 player.animate(1,false,0)
 remaining=90
 for(const car of fleet)car.visible=false
 traffic=fleet.slice(0,{light:10,mid:17,hard:27}[settings.density])
 const lanes=[1,3,4,0,2,3,1,4,2,0]
 traffic.forEach((car,i)=>spawn(car,i<2?24-i*4:19+245*i/traffic.length,lanes[i%lanes.length]))
}
function show(mode){
 if(state!=='launch'||mode!=='run')keys={}
 state=mode;phaseTime=0
 repaintGarage()
 document.body.dataset.phase=mode
 document.body.classList.toggle('driving',mode==='run')
 $('home').hidden=$('title').hidden=mode!=='pause'
 $('clock').hidden=settings.mode!=='time'||mode!=='run'
 if(mode!=='run'){saveStats();refreshStats()}
 document.activeElement?.blur()
 $('best').textContent='Record personnel   /   '+record.toLocaleString('fr-FR')+' pts'
 $('go').textContent=mode==='pause'?'Reprendre':'Démarrer'
 $('msg').textContent=''
 $('blackout').style.opacity=mode==='return'?1:0
}
function finish(){
 const score=Math.floor(points)
 record=Math.max(record,score)
 try{localStorage.rivieraBest=record}catch{}
 $('result').textContent=score.toLocaleString('fr-FR')+' PTS'
 show('over')
}
function advancePhases(dt){
 phaseTime+=dt
 if(state==='launch'){
  const driveTime=T.MathUtils.clamp(phaseTime-1.75,0,releaseTime-1.75)
  roadOffset=4*driveTime**2
  speed=3.6*8*driveTime
  motion.pace=T.MathUtils.smoothstep(speed,48,263);motion.surge=.45*T.MathUtils.smoothstep(speed,25,88)
  if(phaseTime>=releaseTime)show('run')
 }else if(state==='over'){
  $('blackout').style.opacity=T.MathUtils.smoothstep(phaseTime,1.35,2.05)
  if(phaseTime>=2.36){reset();show('return')}
 }else if(state==='return'){
  $('blackout').style.opacity=1-T.MathUtils.smoothstep(phaseTime,.08,.72)
  if(phaseTime>=.72)show('ready')
 }
}
function start(){
 if(net&&!net.solo)return
 if(showroom.active||state!=='ready'&&state!=='pause')return
 wakeAudio()
 show(state==='ready'?'launch':'run')
 last=nextFrame=performance.now()
}
function pause(){if(net?.active){net.askExit();return}if(state==='run')show('pause');else if(state==='pause')start()}
$('go').onclick=start;$('pause').onclick=pause
onkeydown=e=>{
 if(showroom.key(e)||e.target.tagName==='INPUT')return
 if(document.querySelector('dialog[open]')||e.target.type==='range'||e.target.tagName==='A')return
 if(e.target.tagName==='BUTTON'&&state!=='run'&&(e.key===' '||e.key==='Enter'))return
 if(e.ctrlKey||e.altKey||e.metaKey)return
 let k=e.key.toLowerCase();if(k.startsWith('arrow')||k===' '||k==='enter')e.preventDefault()
 if(e.repeat)return
 if(state==='run'&&(k==='c'||k==='v')){changeView(k==='c'?'cockpit':'side');return}
 if(k==='p'||k==='escape')pause()
 if([' ','enter','arrowup','z','w'].includes(k))start()
 keys[k]=true
}
onkeyup=e=>keys[e.key.toLowerCase()]=false
onblur=()=>{keys={};if(state==='run'&&!net?.active)pause()}
function step(dt,elapsed=dt){
 let brake=keys.arrowdown||keys.s,gas=keys.arrowup||keys.z||keys.w
 const oldSpeed=speed
 if(net?.active&&net.slow)gas=false
 speed=T.MathUtils.clamp(speed+dt*carRate(speed,gas,brake),0,spec.max)
 let steer=Number(!!(keys.arrowright||keys.d))-Number(!!(keys.arrowleft||keys.q||keys.a))
 drive(dt,steer,(speed-oldSpeed)/(dt*3.6))
 let move=speed*dt/3.6;distance+=move;points+=move*.8
 trackProgress(elapsed,move)
 if(net?.active){net.step();return}
 if(settings.mode==='time'){
  remaining=Math.max(0,remaining-elapsed)
  if(remaining<.00001){finish('Temps écoulé');return}
 }
 if(timer>0&&(timer-=dt)<=0)combo=0
 for(let c of traffic){
 c.d+=c.v*dt/3.6-move
 if(c.d>310){
  // When the driver stops, keep cars arriving without spawning on top of them.
  let lanes=(settings.mode==='both'?[2,3,4]:[0,1,2,3,4]).filter(l=>Math.abs(l*4-8-x)>2.7&&!traffic.some(o=>o.lane===l&&o.d<20))
  if(lanes.length){spawn(c,-12,lanes[Math.floor(rand()*lanes.length)]);c.passed=true}
 }else if(c.d< -14){
 const lanes=(settings.mode==='both'?(c.oncoming?[0,1]:[2,3,4]):[0,1,2,3,4])
 let slots=[]
 for(let d=249;d<=305&&!slots.length;d+=14)slots=lanes.filter(l=>!traffic.some(o=>o!==c&&o.lane===l&&Math.abs(o.d-d)<20)).map(l=>[d,l])
 if(slots.length)spawn(c,...slots[Math.floor(rand()*slots.length)])
 }
 for(let o of traffic)if(o.lane===c.lane&&(c.oncoming?c.d-o.d:o.d-c.d)>0&&Math.abs(o.d-c.d)<14)c.v=c.oncoming?Math.max(c.v,o.v):Math.min(c.v,o.v)
 c.position.z=-c.d
 let contact=T.MathUtils.clamp(c.d,-player.rearOffset,player.wheelbase-player.rearOffset)
 let gap=Math.abs(x+contact*Math.sin(motion.heading)-(c.lane*4-8))
 if(c.d>5)c.passed=false
 if(Math.abs(c.d)<4.25&&gap<1.93){
 finish('Collision');return
 }
 if(c.d< -4.25&&!c.passed){
 c.passed=true
 if(!c.oncoming)stats.passes++
 if(speed>105&&gap<3.6)nearMiss(gap)
 else points+=12
 }
 }
}
function draw(dt=.016){
 const staging=['ready','launch','return'].includes(state)
 const t=state==='launch'?phaseTime:0
 const f=speed/spec.max,brake=state==='run'&&(keys.s||keys.arrowdown)||t>.32&&t<.79
 travel.value=(roadOffset+distance)%loop;road.uniforms.velocity.value=f
 exposure.value=(settings.light==='night'?.63:1)*(.63+.37*T.MathUtils.smoothstep(Math.abs((distance+roadOffset+48)%300-150),3,5))
 
 player.position.x=x
 player.rotation.set(motion.pitch,-motion.heading,motion.roll,'YXZ')
 player.animate(state==='run'||t>0?dt:0,brake,speed,motion.delta,motion.turn)
 motion.turn=0
 for(let car of traffic){
  // Ease nearby traffic into its cruising speed before handing over.
  const approach=Math.min(1.75,Math.max(0,releaseTime-t))
  const flow=car.v/3.6*approach*(1-approach/3.5)
  const gap=car.d+(staging?launchDistance-roadOffset-flow:0)
  car.position.z=-gap
  car.visible=(!staging||t>.5)&&gap<145&&gap>(view==='cockpit'?-48:-8)
 }
 const tall=Math.max(0,1.24/cam.aspect-1)
 const pace=motion.pace
 const rig=chaseRig(tall)
 cam.position.set(x-motion.trail,rig.y,rig.z)
 cam.rotation.set(rig.pitch,motion.pan,-motion.roll*.15,'YXZ')
 cam.fov=rig.fov
 if(staging){
  garageScene.pose(t,roadOffset,tall)
  showroom.position(dt)

 }else{
  garageScene.leave()
  setCamera(tall,pace)
  cam.updateProjectionMatrix()
 }
 cityFrame(dt,staging,t)
 net?.render(dt,t)
 if(staging)garageScene.reflect(t)
 const gear=[58,103,148,192,238,281,Infinity].findIndex(s=>speed<s)+1
 const rpm=Math.min(1,(speed+6)/[62,108,153,197,243,286,spec.max+10][gear-1])
 updateSound(gear,rpm)
 if(view==='cockpit'){
  writeLabel('tripKm',(distance/1000).toFixed(2).replace('.',',')+' km')
  $('tripMode').textContent=net?.active?'COURSE':$('mode').selectedOptions[0].textContent.toUpperCase()
  dashboard(gear,rpm,dt)
 }
 raceTick(gear,rpm,dt)
 renderer.render(scene,cam)
}
setupOptions()
selectCar(chosen)
reset();show('ready');draw(0)
let last=performance.now(),nextFrame=last

function repaintGarage(){parked=false}
T.DefaultLoadingManager.onLoad=repaintGarage
addEventListener('resize',repaintGarage)
addEventListener('pageshow',repaintGarage)
renderer.domElement.addEventListener('webglcontextrestored',repaintGarage)
function frame(now){
 requestAnimationFrame(frame)
 if(state==='ready'&&parked){last=nextFrame=now;return}
 const period=1000/(!showroom.active&&['ready','pause'].includes(state)?12:Number(settings.fps))
 if(now<nextFrame-.5)return
 nextFrame=Math.max(now,Math.min(nextFrame+period,now+period))
 const elapsed=Math.max(0,(now-last)/1000),dt=Math.min(.1,elapsed);last=now
 if(net?.active&&state==='launch')net.launch()
 else if(state!=='run')advancePhases(Math.min(elapsed,.2))
 else if(dt>0){
  let t=net?.active?Math.min(elapsed,.35):dt
  while(t>1e-8&&state==='run'){let part=Math.min(t,1/180);step(part,part*elapsed/dt);t-=part}
 }
 if(dirty&&now-lastSave>2000)saveStats()
 adaptResolution(elapsed)
 draw(dt)
 parked=state==='ready'&&!showroom.moving
}
requestAnimationFrame(frame)
