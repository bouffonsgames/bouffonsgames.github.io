'use strict'
const collection=[
 {brand:'Pagani',name:'Huayra',color:'#ff5144',max:320,thrust:1,braking:1,agility:88},
 {brand:'Lamborghini',name:'Aventador',color:'#a7ec50',max:345,thrust:.94,braking:1.13,agility:83},
 {brand:'Porsche',name:'911 GT3 RS',color:'#f5f8ff',max:310,thrust:95/98,braking:94/86,agility:100}
]
const savedIndex=getSaved('rivieraGarage10',{id:2}).id
let chosen=Number.isInteger(savedIndex)&&collection[savedIndex]?savedIndex:2
let spec=collection[chosen]
const cars=[]
function model(i){
 if(!cars[i]){
  const m=makeCar(i)
  batchBody(m);m.visible=false;cars[i]=m
 }
 return cars[i]
}
function selectCar(id){
 chosen=id;spec=collection[id]
 document.body.classList.toggle('verde',id===1)
 document.body.classList.toggle('weissach',id===2)
 $('tripName').textContent=spec.name
 player=model(id)
 for(const m of cars)if(m)m.visible=m===player
 player.position.set(0,.056,0)
 player.rotation.set(0,0,0)
 player.animate(1,false,0)
 garageScene.invalidate()
 repaintGarage()
}
function carRate(s,gas,brake,car=spec){
 return brake?-(105+103*T.MathUtils.smoothstep(s,95,300))*car.braking:gas?(57-s*.115)*car.thrust:-15
}
function rating(car){
 let v=0,t=0,d=0
 while(v<100){v+=carRate(v,true,false,car)*.001;t++}
 v=200
 while(v>0){d+=v/3600;v+=carRate(v,false,true,car)*.001}
 return [(t*.001).toFixed(2).replace('.',',')+' s',car.max+' km/h',Math.round(d)+' m']
}
const showroom=(()=>{
 const layer=$('collection')
 let preview=chosen,offset=0,goal=0,drag=null,active=false
 const neighbor=direction=>(preview-direction+collection.length)%collection.length
 function label(){
  const item=collection[preview]
  layer.style.setProperty('--swatch',item.color)
  $('brand').textContent=item.brand
  $('model').textContent=item.name
  $('agility').textContent=item.agility+' / 100'
  const values=rating(item)
  ;['zero100','vmax','stop200'].forEach((id,j)=>$(id).textContent=values[j])
  $('dots').dataset.id=String(preview)
  $('choose').textContent=chosen===preview?'Garder cette voiture':'Sélectionner'
 }
 function open(){
  if(state!=='ready'||active)return
  keys={};preview=chosen;active=true;goal=offset=0;drag=null
  label();layer.hidden=false;document.body.classList.add('browsing')
  $('choose').focus({preventScroll:true,focusVisible:false});repaintGarage()
 }
 function close(commit){
  if(!active)return
  if(commit&&Math.abs(goal)===1)preview=neighbor(goal)
  active=false;offset=goal=0;drag=null;layer.hidden=true
  document.body.classList.remove('browsing')
  selectCar(commit?preview:chosen)
  if(commit)saveLocal('rivieraGarage10',{id:chosen})
  $('go').focus({preventScroll:true,focusVisible:false})
 }
 function swipe(dir){
  if(!active||drag||goal)return
  model(neighbor(dir))
  goal=dir;repaintGarage()
 }
 function position(dt){
  if(!active)return
  if(!drag&&offset!==goal){
   const diff=goal-offset
   const velocity=Math.max(.65,Math.min(3.55,Math.abs(diff)*10))
   offset+=Math.sign(diff)*Math.min(Math.abs(diff),velocity*dt)
   if(Math.abs(offset-goal)<.0001){
    if(goal){preview=neighbor(goal);label()}
    goal=offset=0
   }
  }
  const span=Math.max(5.2,Math.min(8.7,cam.aspect*cam.position.length()*.78))
  function place(id,t){
   const m=cars[id]
   if(!m)return
   m.visible=Math.abs(t)<.9999
   m.position.set(Math.cos(cam.rotation.y)*span*t,.056,-Math.sin(cam.rotation.y)*span*t)
   m.rotation.set(0,-t*.17,0)
  }
  for(const car of cars)if(car)car.visible=false
  place(preview,offset)
  if(offset){
   const direction=Math.sign(offset),next=neighbor(direction)
   model(next)
   place(next,offset-direction)
  }
  garageScene.invalidate()
 }
 layer.onpointerdown=e=>{
  if(e.target.closest('button')||e.button!==0||goal||drag)return
  drag={id:e.pointerId,x:e.clientX,base:offset}
  layer.setPointerCapture(e.pointerId)
 }
 layer.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  offset=T.MathUtils.clamp(drag.base+(e.clientX-drag.x)/(innerWidth*.62),-.97,.97)
  repaintGarage()
 }
 function release(e){
  if(drag?.id!==e.pointerId)return
  goal=e.type==='pointerup'&&Math.abs(offset)>.117?Math.sign(offset):0
  drag=null;repaintGarage()
 }
 layer.onpointerup=layer.onpointercancel=layer.onlostpointercapture=release
 $('previous').onclick=()=>swipe(1)
 $('following').onclick=()=>swipe(-1)
 $('choose').onclick=()=>close(true)
 $('backGarage').onclick=()=>close(false)
 function key(e){
  if(!active)return false
  if(e.key==='Tab')return true
  if(e.key==='Enter'&&e.target.id==='backGarage')return true
  if(e.key===' '&&e.target.tagName==='BUTTON')return true
  e.preventDefault()
  if(e.repeat)return true
  if(e.key==='Escape')close(false)
  if(e.key==='Enter'||e.key===' ')close(true)
  if(e.key==='ArrowLeft'||e.key.toLowerCase()==='q')swipe(1)
  if(e.key==='ArrowRight'||e.key.toLowerCase()==='d')swipe(-1)
  return true
 }
 return {open,position,key,get active(){return active},get moving(){return active&&!drag&&goal!==offset}}
})()
