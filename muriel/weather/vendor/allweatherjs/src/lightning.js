import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, DoubleSide,
  DynamicDrawUsage, Group, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, Sphere, Vector3
} from 'three'
import { buildChannel, maxChannelSegments } from './weather/channel.js'

const sat=x=>Math.min(1,Math.max(0,x))
const step=4
const count=maxChannelSegments*2+Math.ceil(maxChannelSegments/step)+3

// One linear falloff map for the transverse profile of a hot filament,
// the wider ionised air and the two radial lobes at ground contact.
function plasma(){
  const n=96,bytes=new Uint8Array(4*n*n)
  for(let i=0;i<n*n;i++){
    const u=((i%n)+.5)*2/n-1,v=(Math.floor(i/n)+.5)*2/n-1
    const r2=u*u+v*v
    bytes.fill(255,4*i,4*i+3)
    bytes[4*i+3]=Math.round(255*Math.exp(-5.3*r2)*sat(2.5*(1-r2)))
  }
  const map=new DataTexture(bytes,n,n)
  map.minFilter=map.magFilter=LinearFilter
  map.needsUpdate=true
  return map
}

// The discharge path stays in world space. A ribbon and a broader, much
// dimmer halo share every segment and the same depth-tested submission.
// Only vertex radiance changes during a return, without a new draw call.
export function createLightning({scene,seed=1,groundAt}={}){
  if(!scene?.isObject3D)throw new TypeError('Supply a Three.js scene or group')
  if(!Number.isInteger(seed))throw new TypeError('The lightning seed must be an integer')
  if(groundAt!==undefined&&typeof groundAt!=='function')throw new TypeError('Expected groundAt(x, z)')
  const group=new Group(),geometry=new BufferGeometry(),map=plasma()
  const material=new MeshBasicMaterial({map,vertexColors:true,transparent:true,blending:AdditiveBlending,
    side:DoubleSide,forceSinglePass:true,depthTest:true,depthWrite:false,toneMapped:false,fog:false})
  const mesh=new Mesh(geometry,material)
  group.name='AllWeatherJS lightning'
  mesh.name='Lightning channel and ground contact'
  group.visible=false
  mesh.renderOrder=2
  mesh.raycast=()=>{}
  group.add(mesh)
  scene.add(group)

  const position=new BufferAttribute(new Float32Array(count*12),3)
  const colour=new BufferAttribute(new Float32Array(count*12),3).setUsage(DynamicDrawUsage)
  const tex=new BufferAttribute(new Float32Array(count*8),2)
  const indices=new Uint16Array(count*6)
  for(let i=0;i<count;i++){
    const k=4*i
    indices.set([k,k+1,k+2,k+2,k+1,k+3],6*i)
  }
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',colour)
  geometry.setAttribute('uv',tex)
  geometry.setIndex(new BufferAttribute(indices,1))
  geometry.setDrawRange(0,0)
  geometry.boundingSphere=new Sphere()
  const inverse=new Matrix4()
  const A=new Vector3(),B=new Vector3(),tangent=new Vector3(),normal=new Vector3(),point=new Vector3()
  const eye=new Vector3(),aim=new Vector3(),up=new Vector3(0,1,0),east=new Vector3(1,0,0)
  const energy=new Float32Array(maxChannelSegments),scatter=new Float32Array(maxChannelSegments)
  const bloom=[]
  let segments=[],quads=0,eventId=-1,disposed=false,sx,sy,sz,cx,cz,lastAge,lastBolt

  function corner(center,sign,w,u,v){
    point.copy(center).addScaledVector(normal,sign*w).applyMatrix4(inverse)
    const k=4*quads+sign*.5+.5+2*u
    position.setXYZ(k,point.x,point.y,point.z)
    tex.setXY(k,sign*.5+.5,v)
  }
  function strip(width,round=false){
    corner(A,-1,width,0,round?0:.5);corner(A,1,width,0,round?0:.5)
    corner(B,-1,width,1,round?1:.5);corner(B,1,width,1,round?1:.5)
    quads++
  }
  function upload(attribute){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0,quads*4*attribute.itemSize)
    attribute.needsUpdate=true
  }
  function build(camera,source,id,cloudX,cloudZ){
    const y=groundAt?.(source.x,source.z)
    const ground=Number.isFinite(y)?y:0
    eventId=id;sx=source.x;sy=source.y;sz=source.z;cx=cloudX;cz=cloudZ
    lastAge=lastBolt=undefined
    segments=sy>ground?buildChannel({x:sx,y:sy,z:sz,id,cloudX,cloudZ},seed,ground):[]
    scene.updateWorldMatrix(true,false)
    inverse.copy(scene.matrixWorld).invert()
    camera.getWorldPosition(eye)
    aim.set(sx,ground,sz).sub(eye)
    const worldWidth=Math.min(3.9,Math.max(.64,aim.length()*.00212))
    quads=0
    for(let i=0;i<segments.length;i++){
      const s=segments[i]
      A.copy(s.a);B.copy(s.b)
      tangent.subVectors(B,A)
      const length=tangent.length()
      tangent.normalize()
      aim.subVectors(A,eye)
      normal.crossVectors(tangent,aim)
      if(normal.lengthSq()<1e-10)normal.crossVectors(tangent,Math.abs(tangent.y)>.9?east:up)
      normal.normalize()
      const width=worldWidth*(s.level===0?1.53:.59+s.power*.43)
      // A short overlap closes acute bends without dissolving the forks.
      A.addScaledVector(tangent,-width*.4);B.addScaledVector(tangent,width*.4)
      strip(width)
      // Round the halo in the view plane. Its light is proportional to
      // segment length, so overlapping bends have no bright square seams.
      const radius=width*(s.level===0?7.3:5.1)
      tangent.crossVectors(aim,normal).normalize()
      A.addScaledVector(tangent,-radius*.83);B.addScaledVector(tangent,radius*.83)
      strip(radius,true)
      scatter[i]=length/(length+radius*.59)
      // The upper end is embedded in the cloud. Let it emerge gradually
      // through the illuminated underside instead of ending in midair.
      const veil=sat(((sy-s.a.y)/Math.min(102,(sy-ground)*.26)-.46)/.54)
      energy[i]=veil*veil*s.power*(s.level===0?1:s.level===1?.416:s.level===2?.234:.113)
    }
    // Sample the broad tail of the scattering profile more sparsely.
    // The local quads respect foreground depth without a screen blur.
    bloom.length=0
    const radius=worldWidth*53
    for(let i=0;i<segments.length&&!segments[i].level;i+=step){
      let end=i
      while(end<i+step-1&&segments[end+1]?.level===0)end++
      const start=segments[i],stop=segments[end]
      A.copy(start.a);B.copy(stop.b)
      aim.subVectors(A,eye).normalize()
      normal.crossVectors(up,aim).normalize()
      if(normal.lengthSq()<1e-10)normal.copy(east)
      tangent.crossVectors(aim,normal).normalize()
      const density=A.distanceTo(B)/radius
      bloom.push({t:start.t0,weight:density*energy[i]})
      A.lerp(B,.5)
      B.copy(A).addScaledVector(tangent,radius)
      A.addScaledVector(tangent,-radius)
      strip(radius,true)
    }
    aim.set(sx,ground,sz).sub(eye)
    normal.crossVectors(up,aim).normalize()
    if(normal.lengthSq()<1e-10)normal.copy(east)
    A.set(sx,ground-11,sz);B.set(sx,ground+18,sz)
    strip(18,true)
    A.y=ground-27;B.y=ground+37
    strip(62,true)
    A.set(cx,sy-124,cz);B.set(cx,sy+43,cz)
    strip(104,true)
    geometry.setDrawRange(0,quads*6)
    // Only the occupied subrange participates in culling. Unused pool
    // entries may still contain coordinates from a more distant event.
    const ball=geometry.boundingSphere
    ball.center.set(sx,(sy+ground)*.5,sz).applyMatrix4(inverse)
    let r2=0
    for(let j=0;j<quads*4;j++)r2=Math.max(r2,point.fromBufferAttribute(position,j).distanceToSquared(ball.center))
    ball.radius=Math.sqrt(r2)+.01
    upload(position);upload(tex)
  }
  function paint(index,k,r,g,b){
    for(let j=4*index;j<4*index+4;j++)colour.setXYZ(j,k*r,k*g,k*b)
  }
  function illuminate(hit,bolt){
    const age=hit?.age??.045
    if(age===lastAge&&bolt===lastBolt)return
    lastAge=age;lastBolt=bolt
    const leader=hit?.leader??1,stroke=hit?.returnStroke??bolt
    const impact=hit?.impact??bolt
    const branchFade=.102+.898*Math.exp(-Math.max(0,age)*8.6)
    for(let i=0;i<segments.length;i++){
      const s=segments[i],fork=s.level!==0
      const length=sat((leader-s.t0)/Math.max(.003,s.t1-s.t0))
      const rising=age<0?0:sat((age+.001-(1-s.t0)*.014)*295)
      const fade=fork?branchFade:1
      const first=age<0?bolt*(fork?2.36:4.7):.023*(1-rising)
      const k=energy[i]*length*(first+fade*rising*(1.17*bolt+6.85*stroke))
      paint(i*2,k,.837,.893,1.)
      paint(i*2+1,k*scatter[i]*(fork?.15:.188),.306,.448,1.)
    }
    for(let i=0;i<bloom.length;i++){
      const b=bloom[i],rise=sat((age+.001-(1-b.t)*.014)*295)
      paint(segments.length*2+i,b.weight*rise*(stroke*.58+bolt*.115),.29,.38,1.)
    }
    paint(quads-3,impact*14.,1.,.922,.824)
    paint(quads-2,impact*1.95,.49,.59,1.)
    paint(quads-1,stroke*.51,.44,.55,1.)
    upload(colour)
  }
  function update(camera,state){
    if(disposed)return
    const hit=state?.strike
    const source=hit?.source??state?.flash,id=hit?.id??source?.id
    const bolt=hit?.bolt??state?.passage?.bolt??0
    if(!(bolt>.0001)||!Number.isFinite(bolt)||!Number.isInteger(id)||
       !Number.isFinite(source?.x)||!Number.isFinite(source?.y)||!Number.isFinite(source?.z)){
      group.visible=false;return
    }
    const cloudX=hit?.cloudX??source.x,cloudZ=hit?.cloudZ??source.z
    if(!Number.isFinite(cloudX)||!Number.isFinite(cloudZ)){group.visible=false;return}
    if(id!==eventId||sx!==source.x||sy!==source.y||sz!==source.z||cx!==cloudX||cz!==cloudZ){
      build(camera,source,id,cloudX,cloudZ)
    }
    if(!segments.length){group.visible=false;return}
    illuminate(hit,sat(bolt))
    group.visible=true
  }
  function dispose(){
    if(disposed)return
    disposed=true;group.visible=false
    group.removeFromParent();group.clear()
    geometry.dispose();map.dispose();material.dispose()
    segments=[];bloom.length=0
  }
  return {group,update,dispose,get visible(){return group.visible},get eventId(){return eventId}}
}
