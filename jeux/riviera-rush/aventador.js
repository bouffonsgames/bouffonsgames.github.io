'use strict'
// Axles share the V8 suspension pivots. Longitudinal stations run nose to tail.
function aventadorBody({g,paint,carbon,glass,chrome,black,shellPaint,grille,lamps,hot,lens,glows,tube}){
 const dark=lacquer(0x161b1f,.13,.8),rim=lacquer(0x4a4b4d,.35)
 const white=flat(0xfffef3),stripe=flat(0xfafcfb)
 const V=p=>new T.Vector3(...p)
 function facet(m,points){
  const geo=new T.BufferGeometry().setFromPoints(points.map(V))
  const ids=[]
  for(let i=1;i<points.length-1;i++)ids.push(0,i,i+1)
  geo.setIndex(ids);geo.computeVertexNormals()
  put(g,geo,m,0,0,0)
 }
 function strip(m,rows){
  const geo=new T.BufferGeometry().setFromPoints(rows.flat().map(V))
  const ids=[]
  for(let i=2;i<rows.length*2;i+=2)ids.push(i-2,i-1,i,i,i-1,i+1)
  geo.setIndex(ids);geo.computeVertexNormals();put(g,geo,m,0,0,0)
 }
 function face(m,z,points){
  const s=new T.Shape(points.map(p=>new T.Vector2(...p)))
  const geo=new T.ShapeGeometry(s)
  if(m===grille){
   const uv=geo.attributes.uv
   for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.93,uv.getY(i)*.93)
  }
  const f=put(g,geo,m,0,0,z)
  if(z<0){f.rotation.y=Math.PI}
 }
 const both=pts=>[...pts,...pts.slice().reverse().map(([x,y])=>[-x,y])]
 function outline(m,z,points,r){
  for(let i=0;i<points.length;i++){
   const [x,y]=points[i],[a,b]=points[(i+1)%points.length]
   const bar=box(g,m,(x+a)*.5,(y+b)*.5,z,Math.hypot(a-x,b-y)+r,2*r,2*r)
   bar.rotation.z=Math.atan2(b-y,a-x)
  }
 }
 // The five separate longitudinal surfaces preserve hard edges along the fenders.
 const stations=[
  [-2.46,.78,.465,.456,.397],[-2.25,.941,.529,.576,.501],[-1.88,1.016,.624,.762,.682],
  [-1.4,1.055,.687,.84,.775],[-1.03,1.03,.754,.844,.808],[-.65,1.005,.781,.811,.784],
  [.03,.998,.821,.838,.804],[.62,1.047,.848,.877,.829],[1.13,1.095,.886,.941,.861],
  [1.71,1.11,.903,.943,.862],[2.055,1.079,.911,.924,.835],[2.297,1.025,.895,.888,.799]]
 for(const side of [-1,1]){
  const mirror=pts=>pts.map(([x,y,z])=>[side*x,y,z])
  const panel=(m,pts)=>facet(m,mirror(pts))
  const line=(m,pts,r)=>tube(g,m,mirror(pts),r)
  const rows=stations.map(([z,w,h,top,edge])=>mirror([[0,h,z],[w*.56,h+.009,z],[w*.801,top,z],[w*.982,edge,z],
   [w,edge-.092,z],[w*.976,.346,z],[w*.903,.176,z]]))
  for(let k=0;k<6;k++)strip(shellPaint,rows.map(row=>[row[k],row[k+1]]))
  // Sills, door seam, air duct and side glass.
  panel(carbon,[[1.026,.17,-1.02],[1.069,.158,1.295],[1.06,.265,1.168],[1.038,.311,.38],[1.004,.244,-.97]])
  line(paint,[[1.014,.235,-.99],[1.025,.269,-.2],[1.05,.294,.48],[1.085,.281,1.19]],.012)
  panel(dark,[[1.029,.302,.232],[1.101,.716,.531],[1.119,.821,.406],[1.125,.741,.982],[1.072,.337,.724]])
  panel(black,[[1.04,.331,.312],[1.106,.71,.566],[1.119,.796,.474],[1.12,.734,.841],[1.075,.375,.667]])
  panel(paint,[[1.076,.307,.69],[1.13,.732,.973],[1.112,.805,1.23],[1.09,.667,1.32]])
  line(carbon,[[1.009,.76,-.918],[1.026,.62,-.914],[1.023,.272,-.826],[1.04,.297,.249],[1.111,.735,.524]],.006)
  box(g,carbon,side*1.014,.711,.069,.021,.027,.194)
  // Top edge of side window and the roof pillar.
  panel(glass,[[.903,.797,-1.032],[.664,1.217,-.125],[.663,1.23,.414],[.877,.879,.856]])
  panel(carbon,[[.909,.793,-1.032],[.872,.854,.842],[.9,.876,.946],[.947,.808,-.962]])
  panel(paint,[[.657,1.244,.368],[.65,1.202,.618],[.867,.923,1.649],[.921,.884,.861]])
  panel(dark,[[.909,.907,.943],[.885,.991,.865],[.893,.969,1.48],[.94,.941,1.75]])
  line(paint,[[.916,.802,-1.017],[.719,1.171,-.253],[.65,1.236,-.1],[.651,1.241,.425],[.904,.884,.9]],.031)
  line(carbon,[[.913,.809,-.933],[.822,.921,-.662],[.667,1.207,-.093]],.014)
  line(dark,[[.851,.865,-.678],[1.055,.964,-.68],[1.122,.975,-.715]],.036)
  const mirrorBody=box(g,carbon,side*1.145,.995,-.717,.242,.108,.16)
  mirrorBody.rotation.z=side*.095;mirrorBody.rotation.y=-side*.2
  panel(glass,[[1.055,.951,-.636],[1.213,.958,-.608],[1.249,1.044,-.605],[1.037,1.026,-.65]])
  // Front lamp housings and forked daytime lights.
  panel(dark,[[.469,.559,-2.337],[.793,.76,-1.89],[.97,.735,-1.942],[.824,.557,-2.296]])
  line(white,[[.58,.609,-2.246],[.78,.642,-2.199],[.847,.74,-1.968]],.015)
  line(white,[[.78,.643,-2.2],[.755,.735,-1.978]],.014)
  line(carbon,[[.428,.492,-2.411],[.494,.647,-1.839],[.49,.738,-1.099]],.006)
  // Shoulder lip and side wheel openings.
  for(const z of [-1.4,1.722]){
   const arc=[]
   for(let k=0;k<=24;k++){
    const a=-.32+k*(Math.PI+.64)/24
    arc.push([z<0?1.05:1.101,.366+.401*Math.sin(a),z+.401*Math.cos(a)])
   }
   line(carbon,arc,.012)
  }
 }
 facet(glass,[[-.912,.8,-1.027],[-.648,1.216,-.127],[.648,1.216,-.127],[.912,.8,-1.027]])
 strip(paint,[[-.14,.646,1.23],[-.02,.656,1.261],[.414,.65,1.263],[.607,.652,1.214]].map(([z,w,y])=>[[-w,y,z],[w,y,z]]))
 // Engine hatch and its three stepped cooling louvers.
 for(const s of [-1,1]){
  facet(paint,[[s*.65,1.22,.591],[s*.48,1.21,.584],[s*.523,.947,1.91],[s*.86,.934,1.694]])
  facet(dark,[[s*.72,.984,1.45],[s*.847,.958,1.521],[s*.908,.949,1.95],[s*.683,.964,1.878]])
 }
 facet(glass,[[-.511,1.214,.566],[.511,1.214,.566],[.555,.949,1.942],[-.555,.949,1.942]])
 for(let j=0;j<4;j++){
  const z=.796+j*.29,y=1.204-j*.057
  for(const side of [-1,1]){
   facet(carbon,[[0,y,z+.046],[side*.54,y+.014,z-.04],[side*.564,y-.009,z+.127],[0,y-.012,z+.186]])
   facet(dark,[[0,y-.012,z+.186],[side*.564,y-.009,z+.127],[side*.545,y-.051,z+.12],[0,y-.062,z+.186]])
   tube(g,rim,[[0,y-.012,z+.186],[side*.564,y-.009,z+.127]],.008)
  }
 }
 face(paint,-2.464,both([[.75,.459],[.827,.365],[.74,.146]]))
 face(grille,-2.473,both([[.748,.387],[.698,.188]]))
 box(g,carbon,0,.139,-2.405,1.823,.063,.205)
 for(const s of [-1,1])tube(g,paint,[[s*.56,.18,-2.488],[s*.416,.384,-2.48],[s*.765,.419,-2.452]],.027)
 // Rear valance. Each tier sits just ahead of the next to avoid depth flicker.
 face(paint,2.30,both([[.511,.907],[.868,.887],[1.03,.811],[1.028,.45],[.945,.212],[.664,.173]]))
 const inset=both([[.438,.829],[.681,.851],[.977,.824],[.989,.471],[.899,.427],[.553,.432],[.365,.539]])
 face(dark,2.311,inset)
 outline(carbon,2.315,inset,.014)
 face(grille,2.321,both([[.427,.812],[.362,.692],[.545,.449]]))
 face(carbon,2.331,both([[.393,.705],[.466,.527],[.406,.493]]))
 face(dark,2.338,both([[.268,.658],[.251,.536]]))
 outline(rim,2.339,both([[.268,.658],[.251,.536]]),.004)
 const mark=flat(0xffffff,texture(512,96,(ctx,w,h)=>{
   ctx.fillStyle='#101317';ctx.fillRect(0,0,w,h);ctx.textAlign='center'
   ctx.fillStyle='#dedfd7';ctx.font='italic bold 75px "Times New Roman"';ctx.fillText('Lamborghini',w/2,73)
 }))
 const badge=put(g,plane,mark,0,.764,2.342);badge.scale.set(.391,.071,1)
 for(const s of [-1,1]){
  const half=pts=>pts.map(([a,b])=>[s*a,b])
  const seat=half([[.407,.798],[.61,.835],[.95,.824],[.941,.681],[.571,.673]])
  face(lens,2.329,seat)
  outline(black,2.331,seat,.009)
  const intake=half([[.529,.581],[.625,.659],[.924,.653],[.954,.469],[.637,.463]])
  face(grille,2.334,intake);outline(carbon,2.336,intake,.014)
  for(let i=0;i<3;i++){
   const x=.54+i*.131
   const leds=[[[x,.803],[x+.041,.756],[x,.704]],[[x+.04,.756],[x+.132,.756]]]
   for(const path of leds){
    tube(g,lamps,half(path).map(([a,b])=>[a,b,2.35]),.017)
    tube(g,hot,half(path).map(([a,b])=>[a,b,2.365]),.006)
   }
  }
  tube(g,paint,[[s*.383,.685,2.346],[s*.449,.599,2.353],[s*.614,.451,2.352],[s*.95,.445,2.345]],.018)
  const spill=ground(g,redSpill,s*.735,.047,2.56,1.46,2.42);glows.push(spill)
 }
 face(paint,2.344,both([[.589,.462],[.957,.438],[1.023,.372],[.925,.254],[.678,.243],[.533,.36]]))
 const aero=both([[.558,.365],[.738,.276],[.684,.125],[.349,.111]])
 face(carbon,2.358,aero);outline(dark,2.359,aero,.02)
 for(const s of [-1,1]){
  for(let i=0;i<3;i++)box(g,dark,s*(.291+i*.162),.227,2.39,.025,.245,.201).rotation.z=-s*(i*.065+.014)
  box(g,carbon,s*.837,.195,2.281,.331,.056,.195).rotation.z=s*.145
 }
 const exhaust=both([[.167,.326],[.231,.246],[.175,.161]])
 face(black,2.423,exhaust);outline(chrome,2.425,exhaust,.019)
 outline(rim,2.432,exhaust.map(([x,y])=>[x*.88,(y-.247)*.72+.247]),.008)
 box(g,rim,0,.243,2.431,.009,.148,.014)
 // Slim carbon wing with swept tips.
 for(const s of [-1,1]){
  const blade=box(g,carbon,s*.597,1.003,2.071,.054,.269,.136)
  blade.rotation.x=.37;blade.rotation.z=-s*.131
  facet(carbon,[[0,1.115,2.039],[s*.981,1.146,1.968],[s*1.065,1.169,2.158],[0,1.153,2.226]])
  facet(carbon,[[0,1.08,2.036],[s*.981,1.114,1.968],[s*1.065,1.122,2.155],[0,1.109,2.218]])
  facet(dark,[[0,1.153,2.226],[s*1.065,1.169,2.158],[s*1.064,1.122,2.155],[0,1.109,2.218]])
  facet(carbon,[[s*.989,1.148,1.935],[s*1.092,1.213,2.214],[s*1.085,1.123,2.209],[s*.976,1.109,2.011]])
 }
}
