'use strict'
// Bake only rigid meshes belonging to the same parent. The suspension,
// steering, wheel rotors and active aero remain separate animated groups.
const solidTrim=new T.MeshPhongMaterial({vertexColors:true})
const emissiveTrim=new T.MeshBasicMaterial({vertexColors:true})
function batchBody(root,trafficModel=false){
 const groups=new Map()
 for(const item of root.children){
  if(item.isGroup){batchBody(item,trafficModel);continue}
  if(!item.isMesh||item.material.transparent||item.material.map)continue
  let m=item.material
  if(m.isMeshPhongMaterial)m=solidTrim
  else if(trafficModel&&m.isMeshBasicMaterial)m=emissiveTrim
  if(!groups.has(m))groups.set(m,[])
  groups.get(m).push(item)
 }
 const v=new T.Vector3(),normalMatrix=new T.Matrix3()
 for(const [material,parts] of groups){
  if(parts.length<2)continue
  const mesh=new T.BufferGeometry(),vertices=[],normals=[],colors=[],indices=[]
  for(const part of parts){
   part.updateMatrix()
   normalMatrix.getNormalMatrix(part.matrix)
   const {position,normal}=part.geometry.attributes,index=part.geometry.index
   const first=vertices.length/3
   for(let j=0;j<position.count;j++){
    v.fromBufferAttribute(position,j).applyMatrix4(part.matrix)
    vertices.push(v.x,v.y,v.z)
    v.fromBufferAttribute(normal,j).applyNormalMatrix(normalMatrix)
    normals.push(v.x,v.y,v.z)
    if(material.vertexColors){
     const paint=part.material.color
     colors.push(paint.r,paint.g,paint.b)
    }
   }
   for(let j=0;j<(index?index.count:position.count);j++)indices.push(first+(index?index.getX(j):j))
   root.remove(part)
  }
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  if(colors.length)mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  mesh.setIndex(indices)
  put(root,mesh,material,0,0,0)
 }
}
