'use strict'
// A common pose at the end of the garage shot and on the first driving frame.
function chaseRig(tall){
 const p=motion.pace,k=motion.surge
 return {y:1.817+.22*p+.053*k+tall*.62,z:6.42+1.14*p+.44*k+tall*2.35,
  pitch:-.083-.008*p+.004*k,fov:49.5+5.35*p+1.85*k}
}
const raceUI=document.createElement('div')
raceUI.id='raceUI'
raceUI.innerHTML=`
 <div id="ranking">
  <div id="sector"><span></span><strong id="zoneName"></strong></div>
  <div id="raceScore">0</div><div id="pb"></div><div id="countdown"></div>
 </div>
 <div id="chain"><div><strong id="multi"></strong> COMBO</div><div id="fuse"></div></div>
 <div id="callout"></div>
 <div id="radar"><canvas id="navMap" width="216" height="216"></canvas><div id="nextStop"></div></div>
 <div id="tach">
  <canvas id="gauge" width="432" height="298"></canvas>
  <div id="gearBox"></div><div id="velocity"></div><div id="metric">KM/H</div><div id="odo"></div>
 </div>`
document.body.appendChild(raceUI)
const districts=['BAYFRONT','BRICKELL','BISCAYNE BAY','DOWNTOWN']
const gates=[0,125,625,974,1200]
let lastSector=0,radarTick=0
function writeLabel(id,value){
 const node=$(id)
 if(node.textContent!==String(value))node.textContent=value
}
function announce(text){
 const element=$('callout')
 element.textContent=text
 element.getAnimations().forEach(a=>a.cancel())
 element.animate([
  {opacity:0,transform:'translate(-50%,.9em) skew(-10deg) scale(1.34)'},
  {opacity:1,transform:'translate(-50%,0) skew(-10deg) scale(1)',offset:.135},
  {opacity:1,transform:'translate(-50%,-.12em) skew(-10deg) scale(1)',offset:.63},
  {opacity:0,transform:'translate(-50%,-1.05em) skew(-10deg) scale(.96)'}
 ],{duration:1080,easing:'ease-out'})
}
const chainWindow=2.65
function nearMiss(gap){
 combo=timer>0?combo+1:1;timer=chainWindow
 const reward=Math.round((79+speed*.145+Math.max(0,3.55-gap)*12)*combo)
 points+=reward
 announce('NEAR MISS +'+reward)
 $('chain').animate([{transform:'translateX(-50%) scale(1.28)'},{transform:'translateX(-50%) scale(1)'}],{duration:205,easing:'ease-out'})
}
const radar=$('navMap').getContext('2d')
function mapTick(s){
 const c=radar
 const target=view==='cockpit'?$('cover'):$('radar')
 if(c.canvas.parentNode!==target)target.prepend(c.canvas)
  c.clearRect(0,0,216,216)
 c.fillStyle='#10152d97';c.fillRect(0,0,216,216)
 c.fillStyle='#337298ba'
 const first=s<125?124:s<625?148-(s-125)*.23:s<974?0:80
 c.fillRect(0,first,78,216)
 if(s>560&&s<926)c.fillRect(0,0,216,216)
 c.save();c.translate(108,108);c.rotate(-.07)
 c.lineWidth=1.35;c.strokeStyle='#c9d4e461'
 c.beginPath()
 for(let n=-3;n<=3;n++){
  const y=n*49+(s*1.3)%49
  c.moveTo(-145,y);c.lineTo(145,y)
  c.moveTo(n*52,-150);c.lineTo(n*52,150)
 }
 c.stroke();c.restore()
 const mid=y=>108+13*Math.sin((s+(139-y)/1.3)*Math.PI/300)-x*1.24
 for(const [w,color] of [[37,'#fffffa'],[32,'#333346'],[15,'#fffed9'],[11,'#ff7014']]){
  c.beginPath()
  for(let y=-10;y<236;y+=8)c.lineTo(mid(y),y)
  c.lineWidth=w;c.strokeStyle=color;c.stroke()
 }
 c.fillStyle='#fff9d9'
 for(const car of traffic){
  const y=139-car.d*1.3
  if(y<-4||y>222)continue
  c.fillRect(mid(y)+(car.lane*4-8)*1.24-2,y-3,4,7)
 }
 c.save();c.translate(mid(139)+x*1.24,139);c.rotate(motion.heading)
 c.beginPath();c.moveTo(0,-12);c.lineTo(8,10);c.lineTo(0,6);c.lineTo(-8,10);c.closePath()
 c.strokeStyle='#312438';c.lineWidth=3;c.stroke();c.fillStyle='#fff';c.fill();c.restore()
}
const gauge=$('gauge').getContext('2d')
function gaugeTick(rpm){
 const c=gauge,lo=-2.91,span=2.68
 c.clearRect(0,0,432,298);c.save();c.translate(216,246)
 c.beginPath();c.arc(0,0,186,lo,lo+span);c.strokeStyle='#fff7dc66';c.lineWidth=11;c.stroke()
 c.beginPath();c.arc(0,0,186,lo,lo+span*rpm);c.strokeStyle=rpm>.96?'#ff6826':'#fff8df';c.stroke()
 c.textAlign='center';c.textBaseline='middle';c.font='italic 900 18px Arial'
 for(let i=0;i<=40;i++){
  const a=lo+span*i/40,v=Math.cos(a),w=Math.sin(a)
  c.strokeStyle=c.fillStyle=i>=35?'#ff6826':'#fffceb'
  c.beginPath();c.moveTo(v*194,w*194);c.lineTo(v*(i%5?199:207),w*(i%5?199:207));c.lineWidth=i%5?1.7:4;c.stroke()
  if(i%5===0)c.fillText(i/5,v*222,w*222)
 }
 c.rotate(lo+rpm*span);c.fillStyle='#ff581b';c.fillRect(154,-4,52,8);c.restore()
}
let latestRpm=-1
function raceTick(gear,rpm,dt){
 if(state!=='run')return
 const s=travel.value
 const sector=gates.findIndex(v=>s<v)-1
 if(sector!==lastSector){
  lastSector=sector
  // Do not overwrite a near miss on the same frame as a district change.
  if(timer<chainWindow-.5)announce(districts[sector])
 }
 writeLabel('zoneName',districts[sector])
 writeLabel('raceScore',Math.floor(points).toLocaleString('en-US'))
 writeLabel('pb','BEST  '+record.toLocaleString('en-US'))
 writeLabel('countdown',settings.mode==='time'?Math.ceil(remaining)+' S':'')
 writeLabel('nextStop',districts[(sector+1)%4]+'   /   '+Math.ceil((gates[sector+1]-s)/10)*10+' m')
 writeLabel('multi','x'+combo)
 $('chain').hidden=combo<2
 if(combo>=2)$('fuse').style.transform='scaleX('+timer/chainWindow+')'
 radarTick-=dt
 if(radarTick<=0){mapTick(s);radarTick=.045}
 if(view==='cockpit')return
 writeLabel('gearBox',gear)
 writeLabel('velocity',Math.round(speed))
 writeLabel('odo','ODO   '+(distance/1000).toFixed(2)+' KM')
 const sweep=.17+rpm*.82
 if(Math.abs(sweep-latestRpm)>.003){gaugeTick(sweep);latestRpm=sweep}
}
