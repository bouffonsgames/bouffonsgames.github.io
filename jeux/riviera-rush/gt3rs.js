'use strict'
// 911 GT3 RS. Dimensions in metres, with positive Z toward the exhausts.
function gt3Body({g,paint,carbon,glass,chrome,black,shellPaint,grille,lamps,hot,lens,glows,tube,skin,panel,oval,disc,ring,flaps,frontZ,rearZ}){
 const satin=lacquer(0x191c23,.12,.8),bezel=lacquer(0x525864,.33),led=flat(0xfff9df)
 const both=pts=>[...pts,...pts.slice(1,-1).reverse().map(([x,y])=>[-x,y])]
 const across=pts=>[...pts.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...pts]
 const section=(m,z,points)=>panel(g,m,z,both(points))
 const ink=flat(0x17181c)
 function script(text,fg,width,height,x,y,z,font='italic 1000 82px Arial',angle=0){
  const map=texture(768,128,(c,w,h)=>{
   c.font=font;c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle'
   c.translate(w*.5,h*.516);c.scale((w-24)/c.measureText(text).width,1.14);c.fillText(text,0,0)
  })
  const mat=flat(0xffffff,map);mat.alphaTest=.37;mat.side=T.DoubleSide
  const p=put(g,plane,mat,x,y,z);p.scale.set(width,height,1);p.rotation.y=angle
  return p
 }
 // Nose, crown of each fender, door, rear hips and softly tapered bumper.
 const body=[
  [-2.338,.723,.503,.529],[-2.232,.936,.573,.648],[-1.935,.994,.64,.768],
  [-1.57,1.015,.681,.851],[frontZ,1.016,.709,.868],[-1.02,.985,.757,.841],
  [-.73,.953,.795,.808],[-.17,.944,.818,.808],[.385,.957,.826,.85],
  [.771,1.02,.844,.902],[1.174,1.074,.89,.967],[1.478,1.08,.915,.969],
  [1.804,1.075,.926,.953],[2.102,1.032,.927,.927],[2.245,.976,.917,.901],[2.302,.887,.889,.85]]
 for(const side of [-1,1]){
  const M=pts=>pts.map(([x,y,z])=>[x*side,y,z])
  const line=(m,pts,r=.01)=>tube(g,m,M(pts),r)
  skin(g,shellPaint,body.map(([z,w,h,c])=>M([[0,h,z],[w*.32,h+.003,z],[w*.55,h+.018,z],[w*.708,c-.012,z],[w*.796,c,z],[w*.918,c-.032,z],[w*.99,c-.105,z],[w,c-.209,z],[w*.998,.51,z],[w*.97,.31,z],[w*.932,.193,z],[w*.774,.138,z]])),42,34)
  for(const z of [frontZ,rearZ]){
   const arc=[]
   for(let j=0;j<=32;j++){
    const a=-.42+j*(Math.PI+.84)/32
    arc.push([(z<0?1.027:1.095)-.012*Math.sin(a),.366+.398*Math.sin(a),z+.398*Math.cos(a)])
   }
   line(carbon,arc,.025)
  }
  line(carbon,[[1.015,.173,-.966],[.99,.16,-.76],[.991,.137,.423],[1.057,.154,.875]],.058)
  line(satin,[[.962,.752,-.755],[.952,.493,-.745],[.94,.232,-.699],[.95,.212,.341],[.999,.429,.534],[.999,.74,.626]],.0048)
  line(paint,[[.974,.725,-.877],[.958,.716,-.135],[.988,.757,.53]],.013)
  box(g,carbon,side*.971,.683,.323,.023,.032,.157)
  // Magnesium wheel vents, front arch gills and brake cooling duct.
  for(let n=0;n<4;n++){
   const vent=box(g,carbon,side*.828,.86-.004*n,-1.47+.083*n,.191,.026,.043)
   vent.rotation.z=-side*.106;vent.rotation.y=side*.16
  }
  for(const z of [-.914,1.72]){
   const h=z<0?.561:.648,w=z<0?1.015:1.083
   const blade=box(g,carbon,side*w,h,z,.024,.432,.095)
   blade.rotation.x=.175
   line(satin,[[w,.172,z-.12],[w+.021,.298,z-.032],[w+.021,h+.158,z+.057]],.028)
  }
  const dec=script('GT3 RS','#151619',.725,.119,side*.972,.318,-.077,undefined,side*Math.PI/2)
  dec.rotation.order='YXZ'
  for(const dz of [-.546,.409])box(g,ink,side*(dz<0?.972:.987),.31,dz,.015,.022,.216)
  // Rounded headlight buckets and four daytime lamp elements.
  const bucket=oval(black,side*.762,.731,-2.015,.158,.15,.062);bucket.rotation.x=.77
  const lensFront=oval(glass,side*.762,.748,-2.037,.144,.139,.058);lensFront.rotation.x=.77
  for(const dx of [-1,1])for(const dy of [-1,1]){
   oval(led,side*.762+dx*.048,.799+.034*dy,-2.082+dy*.039,.023,.015,.015)
  }
  line(carbon,[[.493,.541,-2.29],[.531,.666,-1.925],[.568,.78,-1.01]],.006)
  skin(g,carbon,[-1.957,-1.738,-1.44,-1.123].map((z,i)=>M([[.079,.65+i*.04,z],[.253,.649+i*.04,z],[.449,.668+i*.039,z]])),8,6)
  line(carbon,[[.827,.838,-.608],[.989,.949,-.605],[1.058,.954,-.624]],.032)
  oval(carbon,side*1.097,.997,-.595,.146,.069,.11)
  oval(glass,side*1.096,.999,-.534,.124,.052,.059)
 }
 // Single flowing greenhouse. A separate carbon roof follows its crown.
 const profile=[[-1.06,.847,.773,.734],[-.846,.863,.907,.74],[-.25,.787,1.302,.75],[.013,.765,1.37,.761],[.402,.765,1.394,.774],[.717,.756,1.369,.794],[1.041,.749,1.286,.829],[1.475,.718,1.104,.872],[1.806,.662,.925,.89]]
 const canopy=([z,w,y,b])=>across([[0,y,z],[w*.48,y-.013,z],[w*.766,y-.049,z],[w*.875,y-.1,z],[w*.985,b+.055,z],[w,b,z]])
 skin(g,glass,profile.map(canopy),34,28)
 skin(g,carbon,[[-.267,1.302],[-.103,1.355],[.257,1.406],[.566,1.4],[.826,1.361]].map(([z,y])=>across([[0,y,z],[.335,y-.012,z],[.538,y-.039,z],[.609,y-.069,z]])),24,18)
 for(const s of [-1,1]){
  const M=pts=>pts.map(([x,y,z])=>[x*s,y,z])
  const line=(m,pts,r)=>tube(g,m,M(pts),r)
  line(paint,[[.852,.803,-.954],[.722,1.07,-.576],[.61,1.276,-.203],[.584,1.339,.269],[.579,1.32,.741],[.587,1.217,1.134],[.598,.96,1.764]],.034)
  line(satin,[[.867,.821,-.896],[.835,.814,-.475],[.803,.832,.487],[.812,.868,.97],[.796,.934,1.433]],.019)
  line(carbon,[[.773,.828,.462],[.741,1.067,.469],[.651,1.298,.422]],.032)
  skin(g,paint,[[.738,.597,1.32,.681,1.24],[.985,.566,1.282,.755,1.123],[1.215,.562,1.205,.803,.97],[1.55,.564,1.039,.819,.934],[1.814,.531,.955,.805,.944]].map(([z,x,y,w,b])=>M([[x,y,z],[(w+x)*.5,(y+b)*.5+.024,z],[w,b,z]])),18,8)
 }
 // Deck grille and the two vertical high-mounted stop lamps.
 const deck=box(g,black,0,.974,1.941,1.19,.049,.427)
 deck.rotation.x=.163
 for(let j=-13;j<=13;j++){
  const bar=box(g,Math.abs(j)===1?lamps:satin,j*.042,.999,1.944,.019,.036,.377)
  bar.rotation.x=.163
 }
 section(paint,2.303,[[0,.902],[.706,.891],[.909,.843],[.945,.703],[.973,.452],[.918,.237],[.598,.184],[0,.16]])
 section(satin,2.317,[[0,.856],[.72,.863],[.936,.835],[.907,.728],[.727,.706],[.455,.713],[0,.714]])
 const band=[[-.934,.806,2.225],[-.897,.812,2.326],[-.727,.81,2.339],[0,.804,2.342],[.727,.81,2.339],[.897,.812,2.326],[.934,.806,2.225]]
 tube(g,lens,band,.037)
 tube(g,lamps,band.map(([x,y,z])=>[x,y+.004,z+.018]),.022)
 tube(g,hot,band.map(([x,y,z])=>[x,y+.007,z+.038]),.006)
 script('P O R S C H E','#dae1e2',.632,.073,0,.746,2.342,'bold 76px Arial')
 script('GT3 RS','#0a0c12',.313,.099,0,.648,2.324)
 // Integrated plate recess with a small silver edge.
 section(bezel,2.317,[[0,.585],[.26,.58],[.296,.55],[.29,.433],[.257,.418],[0,.417]])
 section(black,2.329,[[0,.572],[.251,.571],[.276,.544],[.268,.449],[.244,.436],[0,.436]])
 script('R I V I E R A','#fff4d5',.421,.086,0,.505,2.336,'bold 83px Arial')
 section(carbon,2.327,[[0,.372],[.502,.373],[.739,.339],[.937,.28],[.925,.182],[.54,.122],[0,.126]])
 section(black,2.345,[[0,.347],[.221,.341],[.299,.246],[.22,.145],[0,.143]])
 for(const s of [-1,1]){
  const mirror=pts=>pts.map(([x,y])=>[s*x,y])
  const intake=mirror([[.649,.656],[.929,.702],[.962,.582],[.95,.454],[.847,.424],[.701,.464]])
  panel(g,grille,2.339,intake)
  tube(g,carbon,intake.map(([x,y])=>[x,y,2.344]),.016,true)
  for(let j=0;j<4;j++){
   const slot=box(g,satin,s*.828,.49+j*.044,2.349,.218+.012*j,.015,.021)
   slot.rotation.z=s*.063
  }
  tube(g,lamps,[[s*.462,.797,2.338],[s*.531,.774,2.349],[s*.852,.775,2.348],[s*.917,.797,2.332]],.017)
  tube(g,lens,[[s*.706,.41,2.332],[s*.904,.381,2.325]],.017)
  const tip=s*.119
  disc(black,tip,.244,2.412,.095)
  ring(chrome,tip,.244,2.41,.098,.014);ring(bezel,tip,.244,2.423,.082,.007)
  const pipe=put(g,new T.CylinderGeometry(.106,.098,.152,24,1,true),satin,tip,.244,2.336)
  pipe.rotation.x=Math.PI/2
  for(let i=0;i<4;i++){
   const fin=box(g,carbon,s*(.314+.142*i),.207,2.357,.023,.206-i*.016,.24)
   fin.rotation.x=-.37;fin.rotation.z=-s*.056*i
  }
  const spat=box(g,carbon,s*1.013,.216,1.967,.094,.122,.494)
  spat.rotation.z=s*.147
  tube(g,carbon,[[s*1.02,.203,1.72],[s*1.04,.205,1.975],[s*.974,.194,2.214],[s*.889,.185,2.319]],.051)
  const spill=ground(g,redSpill,s*.59,.046,2.505,1.68,2.1);glows.push(spill)
 }
 // Swan neck wing pylons and a pivoting upper blade.
 for(const s of [-1,1]){
  const foot=box(g,carbon,s*.491,1.014,1.88,.141,.116,.395);foot.rotation.x=.123
  for(const dx of [-.026,.026]){
   tube(g,carbon,[[s*.491+dx,1,1.861],[s*.491+dx,1.207,1.786],[s*.491+dx,1.426,1.79],[s*.491+dx,1.476,1.902],[s*.491+dx,1.41,1.999]],.025)
  }
  box(g,carbon,s*.491,1.229,1.813,.075,.41,.095).rotation.x=-.175
  const end=box(g,carbon,s*1.049,1.423,2.083,.032,.193,.439)
  end.rotation.x=-.133
  script('RS','#edeff4',.292,.115,s*1.068,1.424,2.083,undefined,s*Math.PI/2)
 }
 const fixed=box(g,carbon,0,1.381,1.985,2.094,.055,.203)
 fixed.rotation.x=-.067
 const active=new T.Group();g.add(active);flaps.push(active);active.position.set(0,1.418,2.058)
 box(active,carbon,0,.014,.108,2.067,.056,.235)
 box(active,satin,0,.045,.211,2.067,.02,.026)
 const mark=script('P O R S C H E','#d3c4a4',.852,.067,0,.013,.23,'bold 80px Arial')
 active.add(mark)
 // Front fascia behind the lower lip.
 const nose=section(paint,-2.334,[[0,.514],[.695,.53],[.851,.417],[.848,.186],[.664,.153],[0,.134]])
 nose.rotation.y=Math.PI
 const vents=section(grille,-2.352,[[0,.419],[.69,.448],[.801,.396],[.765,.207],[.356,.186],[0,.197]])
 vents.rotation.y=Math.PI
 box(g,carbon,0,.139,-2.271,1.852,.046,.262)
 for(const s of [-1,1])box(g,paint,s*.446,.314,-2.361,.042,.252,.035).rotation.z=s*.14
}
