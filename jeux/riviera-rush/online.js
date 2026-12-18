'use strict'
net=(()=>{
 const body=document.body, lanes=[0,-4,4], distances=[1000,3000,5000,10000]
 const clock=()=>performance.now()+offset
 let room=null,active=false,solo=false,busy=false,polling=false,epoch=0,client,offset=0,minPing=Infinity
 let nextPoll=0,lastSync=0,slowUntil=0,invincible=0,reason='',hit=0,done=false
 const ghosts=[],project=new T.Vector3(),code=$('raceCode')
 const me=()=>room.drivers[room.me]
 const message=s=>$('gridError').textContent=s
 const showTime=ms=>Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(2).padStart(5,'0')
 const km=m=>(m/1000)+' km'
 function el(tag,txt='',cls=''){
  const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e
 }
 function pilotRow(p,index,right,cls=''){
  const row=el('div','','pilot'),name=el('div',p.name+(p===me()?' · toi':''))
  name.append(el('small',collection[p.car].brand+' '+collection[p.car].name))
  row.append(el('span','0'+(index+1),'number'),name,el('strong',right,cls));return row
 }
 async function db(){
  if(client)return client
  if(parent!==window&&parent.BG?.sb)return client=parent.BG.sb
  if(!window.supabase)await new Promise((ok,no)=>{
   const script=el('script');script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js'
   script.onload=ok;script.onerror=()=>{script.remove();no(Error('Connexion impossible. Réessaie.'))}
   document.head.append(script)
  })
  const {supabaseUrl,supabaseCle}=window.BG_CONFIG
  client=window.supabase.createClient(supabaseUrl,supabaseCle,window.BG_TESTEUR?{auth:{storageKey:'sb-bg-testeur-'+window.BG_TESTEUR}}:{})
  return client
 }
 async function call(op,payload={},pin=room?.code||''){
  const sb=await db()
  const t=performance.now()
  const {data,error}=await sb.rpc('rr_online',{op,pin,payload}).abortSignal(AbortSignal.timeout(5500))
  if(error)throw Error(error.code==='42501'?'Choisis ton pseudo sur Bouffons Games avant de jouer en ligne.':error.message)
  const now=performance.now(),ping=now-t
  if(data.now&&ping<=minPing+10){offset=data.now-(now+t)*.5;minPing=Math.min(minPing,ping)}
  return data
 }
 function accept(data){
  if(room&&room.now>data.now)return
  room=data;lastSync=performance.now()
  if(!active&&!room.start){lobby();return}
  if(!active)begin()
  const p=me()
  if(p.hit>hit){
   hit=p.hit
   if(clock()-hit<1500)penalty('CONTACT',hit)
  }
  if(p.finish||p.out)results()
 }
 async function action(op,payload={},pin){
  if(busy)return
  const token=++epoch;busy=true;message('');updateLocks()
  try{
   if(op==='create'||op==='join'){
    minPing=Infinity
    const sb=await db()
    const {data:{session}}=await sb.auth.getSession()
    if(!session)parent.document.getElementById("bouton-connexion")?.click()
    if(!session)throw Error('Choisis ton pseudo sur Bouffons Games avant de jouer en ligne.')
   }
   const data=await call(op,payload,pin)
   if(token===epoch){
    accept(data)
    if(!active)parent.history.replaceState(null,'','?code='+room.code)
   }
  }catch(e){if(token===epoch)message(e.message)}
  finally{if(token===epoch){busy=false;updateLocks()}}
 }
 function updateLocks(){
  $('createRace').disabled=$('joinRace').disabled=busy
  $('garage').disabled=busy||!!room&&(!!me().ready||active)
  if(!room||active)return
  const host=room.me===0,others=room.drivers.slice(1)
  const all=others.length>0&&others.every(p=>p.ready&&clock()-p.seen<6200)
  $('gridGo').textContent=host?'Démarrer':me().ready?'Prêt ✓ · Annuler':'Prêt'
  $('gridGo').disabled=busy||showroom.active||host&&!all
  $('gridHint').textContent=host?all?'Tous les pilotes sont prêts':!others.length?'Copie le lien avec le code et invite tes amis.':'En attente des pilotes…':me().ready?'En attente du départ…':'Choisis ta voiture au garage, puis confirme.'
  for(const b of $('lengths').children)b.disabled=busy||!host
 }
 for(const meters of distances){
  const button=el('button',km(meters))
  button.onclick=()=>{if(room.meters!==meters)action('distance',{meters})}
  $('lengths').append(button)
 }
 function lobby(){
  $('introRace').hidden=true;$('pit').hidden=false
  $('pin').textContent=room.code;$('slots').textContent=room.drivers.length+'/3'
  $('roster').replaceChildren(...room.drivers.map((p,i)=>{
   const away=clock()-p.seen>6500
   return pilotRow(p,i,away?'Hors ligne':i===0?'Créateur':p.ready?'Prêt':'En attente',p.ready&&!away?'isReady':'')
  }))
  $('lengthKm').textContent=km(room.meters)
  $('lengths').hidden=room.me!==0
  Array.from($('lengths').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(room.meters===distances[i])))
  updateLocks()
 }
 async function leave(warn=''){
  ++epoch
  if(room&&!warn){busy=true;updateLocks();await call('leave',{},room.code).catch(()=>{})}
  if(active){parent.location.replace(parent.location.pathname);return}
  busy=false;room=null;parent.history.replaceState(null,'',parent.location.pathname)
  $('pit').hidden=true;$('introRace').hidden=false
  updateLocks();message(warn)
 }
 $('enterRace').onsubmit=e=>{e.preventDefault();action('join',{car:chosen},code.value.toUpperCase())}
 code.oninput=()=>code.value=code.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4)
 $('createRace').onclick=()=>action('create',{car:chosen})
 $('soloRace').onclick=()=>{if(!busy){solo=true;body.classList.add('solo');parent.history.replaceState(null,'',parent.location.pathname)}}
 $('modesBack').onclick=()=>{solo=false;body.classList.remove('solo');message('')}
 $('leaveGrid').onclick=()=>leave()
 $('copyCode').onclick=async()=>{
  try{await navigator.clipboard.writeText(parent.location.href);message('Lien copié !')}
  catch{message('Code de la partie · '+room.code)}
  setTimeout(()=>message(''),2600)
 }
 $('gridGo').onclick=()=>{
  wakeAudio()
  if(me().car!==chosen)return action('car',{car:chosen})
  if(room.me===0)action('start')
  else action('ready',{ready:!me().ready,meters:room.meters})
 }
 $('choose').addEventListener('click',()=>{if(room&&!active&&me().car!==chosen)action('car',{car:chosen})})
 $('dropOut').onclick=()=>askExit()
 function askExit(){if(active&&!done&&!$('retire').open)$('retire').showModal()}
 $('confirmExit').onclick=()=>leave()
 $('newRace').onclick=()=>leave()
 const invite=new URLSearchParams(location.search).get('code')
 if(invite&&/^[A-Za-z0-9]{4}$/.test(invite)){code.value=invite.toUpperCase();message('Invitation reçue · Clique sur Rejoindre.')}
 async function poll(){
  if(!room||busy||polling||performance.now()<nextPoll)return
  const token=epoch
  polling=true
  const racing=active&&state==='run'&&!done
  nextPoll=performance.now()+(racing?175:active&&!done?440:950)
  try{
   const data=await (racing?call('drive',{x,d:distance,v:speed,h:motion.heading}):call('sync'))
   if(token!==epoch)return
   accept(data)
   if(!active&&$('gridError').textContent==='Reconnexion en cours…')message('')
   if(!active&&me().car!==chosen&&!showroom.active&&!me().ready)action('car',{car:chosen})
  }catch(e){
   if(epoch!==token)return
   if(!active&&/introuvable|quitté/.test(e.message))leave(e.message)
   else if(!active)message('Reconnexion en cours…')
   else if(done)$('endWait').textContent='Reconnexion en cours…'
   nextPoll=performance.now()+750
  }finally{polling=false}
 }
 setInterval(poll,45)
 let line,prevBoard=0
 function begin(){
  settings.mode='free';settings.weather='clear';settings.light='sunset';applyWeather()
  active=true;body.classList.add('online')
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close()
  if(showroom.active)$('backGarage').click()
  selectCar(me().car);wakeAudio()
  reset();x=motion.rear=lanes[room.me]
  const p=me()
  traffic=fleet.slice(0,20)
  for(const [i,c] of traffic.entries()){
   c.rotation.y=0;c.lane=[1,4,0,3,2,4,1,3,0,2][i%10]
   c.position.x=c.lane*4-8;c.v=82;c.d=105+i*29
  }
  room.drivers.forEach((driver,i)=>{
   if(i===room.me)return
   const car=makeCar(driver.car)
   batchBody(car);car.visible=false
   const label=el('span',driver.name);label.hidden=true;$('racers').append(label)
   ghosts.push({car,label,i,pos:lanes[i],d:0})
  })
  line=new T.Group();scene.add(line)
  const checks=texture(512,64,c=>{
   for(let j=0;j<4;j++)for(let i=0;i<32;i++){
    c.fillStyle=(j+i)%2?'#ffffff':'#111827';c.fillRect(i*16,j*16,16,16)
   }
  })
  ground(line,flat(0xffffff,checks),0,.07,0,20,2.5)
  const banner=texture(1024,128,c=>{
   c.fillStyle='#ffcb53';c.fillRect(0,0,1024,128)
   c.font='italic 1000 91px Arial';c.fillStyle='#13131b';c.textAlign='center';c.fillText('ARRIVÉE',512,98)
   for(let i=0;i<5;i++)for(let j=0;j<4;j++)for(let x of [0,864])if((i+j)%2)c.fillRect(x+i*32,j*32,32,32)
  })
  box(line,flat(0xffffff,banner),0,6.45,0,20,2.4,.15)
  for(const s of [-1,1])box(line,0xffbd36,s*9.85,3.2,0,.26,6.4,.26)
  line.visible=false
  $('gridLive').hidden=false
  show('launch');launch()
  if(p.d>0&&state==='run'){
   distance=p.d;speed=p.v;x=motion.rear=p.x
   hit=p.hit;slowUntil=hit+1500
  }
 }
 function launch(){
  const target=Math.max(0,(clock()-room.start)/1000)
  advancePhases(Math.max(0,target-phaseTime))
  if(state==='run')nextPoll=0
 }
 function penalty(text,at){
  reason=text;slowUntil=Math.max(slowUntil,at+1500)
  speed*=.54
 }
 function step(){
  const now=clock(),seconds=Math.max(0,(now-room.start)/1000-releaseTime)
  // All clients reconstruct the same traffic from the shared start time.
  for(const [i,c] of traffic.entries()){
   const offset=105+29*i+seconds*c.v/3.6-distance
   c.d=offset-580*Math.floor((offset+65)/580)
   if(now>invincible&&now>slowUntil&&Math.abs(c.d)<4.25&&Math.abs(x-c.position.x)<1.9){
    penalty('TRAFIC',now);invincible=now+3100
   }
  }
  if(distance>=room.meters){
   distance=Math.min(distance,room.meters+8)
   if(!polling)nextPoll=0
  }
 }
 function sorted(){
  return room.drivers.map((p,i)=>({...p,i,d:i===room.me?distance:p.d})).sort((a,b)=>
   Number(!!a.out)-Number(!!b.out)||(a.finish||Infinity)-(b.finish||Infinity)||b.d-a.d||a.i-b.i)
 }
 function results(){
  if(!done){
   done=true;keys={};show('podium')
   if($('retire').open)$('retire').close()
   $('podium').hidden=false;$('gridLive').hidden=true
   $('racers').hidden=true
   $('podiumKm').textContent='Course · '+km(room.meters)
  }
  const order=sorted()
  const rank=order.findIndex(p=>p.i===room.me)+1
  $('myResult').textContent=me().out?'Hors délai':rank===1?'Victoire !':rank+'ᵉ place'
  $('results').replaceChildren(...order.map((p,i)=>pilotRow(room.drivers[p.i],i,p.finish?showTime(p.finish):p.out?'Abandon':Math.ceil(room.meters-p.d)+' m',p.finish?'isReady':'')))
  const ended=order.every(p=>p.finish||p.out)
  $('endWait').textContent=ended?'Classement final':'Arrivées en cours · '+Math.max(0,Math.ceil((room.end-clock())/1000))+' s'
  if(ended)nextPoll=Infinity
 }
 function render(dt,t){
  if(!active||done)return
  const now=clock(),starting=state==='launch',toStart=room.start+releaseTime*1000-now
  const outside=!starting||roadOffset>20
  line.visible=outside&&room.meters-distance<190
  line.position.z=distance-room.meters
  if(view==='chase'&&outside){
   const zoom=T.MathUtils.smoothstep(roadOffset,20,37)*(1-T.MathUtils.smoothstep(distance,0,130))
   cam.position.z+=zoom*2.7
   cam.position.y+=zoom*.54
   cam.position.x-=x*.32*zoom
   cam.fov+=zoom*8;cam.updateProjectionMatrix()
  }
  cam.updateMatrixWorld()
  for(const g of ghosts){
   const p=room.drivers[g.i],age=Math.max(0,now-p.at)*.001
   const d=p.d+Math.min(.48,age)*p.v/3.6
   const f=1-Math.exp(-dt*14)
   g.pos+=(p.x-g.pos)*f
   g.d=starting?0:Math.abs(d-g.d)>15?d:T.MathUtils.lerp(g.d+dt*p.v/3.6,d,f)
   const gap=g.d-distance
   const visible=outside&&!p.out&&!p.finish&&age<3&&gap>=-12&&gap<175
   g.car.visible=visible;g.label.hidden=true
   if(!visible)continue
   g.car.position.set(g.pos,0,-gap);g.car.rotation.y=-p.h
   g.car.animate(dt,now-p.hit<1500,starting?speed:p.v)
   project.set(g.pos,1.8,-gap).project(cam)
   if(project.z<1&&project.z>0&&Math.abs(project.x)<1&&Math.abs(project.y)<1){
    g.label.hidden=false
    g.label.style.transform='translate('+((1+project.x)*innerWidth/2)+'px,'+((1-project.y)*innerHeight/2)+'px) translate(-50%,-100%)'
   }
  }
  writeLabel('gridCount',toStart>3000?'':toStart>0?Math.ceil(toStart/1000):toStart> -750?'GO !':'')
  writeLabel('gridAlert',performance.now()-lastSync>2600?'RECONNEXION…':now<slowUntil?reason+'  ·  '+((slowUntil-now)/1000).toFixed(1)+' s':'')
  if(now-prevBoard<130)return
  prevBoard=now
  $('standings').replaceChildren(el('small','Course · '+km(room.meters)),...sorted().map((p,i)=>{
   const row=el('div','',p.i===room.me?'me':'')
   row.append(el('span',(i+1)+'  '+p.name),el('strong',p.finish?showTime(p.finish):p.out?'Abandon':Math.max(0,Math.ceil(room.meters-p.d))+' m'))
   return row
  }))
 }
 return {get solo(){return solo},get active(){return active},get slow(){return clock()<slowUntil},launch,step,render,askExit}
})()