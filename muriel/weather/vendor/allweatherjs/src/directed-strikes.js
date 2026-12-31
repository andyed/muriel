import {
  AddEquation, AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DataUtils,
  DoubleSide, DynamicDrawUsage, Group, HalfFloatType, LinearFilter, Matrix4, MaxEquation, Mesh,
  MeshBasicMaterial, OneFactor, Vector3, ZeroFactor
} from 'three'
import { createStrikeTimeline } from './weather/strikes.js'

const sat=x=>Math.min(1,Math.max(0,x))
// Half-width of a channel quad in channel radii. The profile holds the
// white core and the first, saturated sheath of ionised air around it.
const sheath=7
// Shared loop values, so drawing creates no arrays.
const sides=[-1,1],ends=[0,1]

function profile(shade){
  const n=128,data=new Uint16Array(4*n*n)
  for(let i=0;i<n*n;i++){
    const u=((i%n)+.5)*2/n-1,v=(Math.floor(i/n)+.5)*2/n-1
    const c=shade(Math.hypot(u,v))
    for(let k=0;k<3;k++)data[4*i+k]=DataUtils.toHalfFloat(c[k])
    data[4*i+3]=DataUtils.toHalfFloat(1)
  }
  const map=new DataTexture(data,n,n)
  map.type=HalfFloatType
  map.minFilter=map.magFilter=LinearFilter
  map.needsUpdate=true
  return map
}
function channelShade(r){
  const d=r*sheath,edge=sat((1-r)*3)
  const core=Math.exp(-((d/.95)**4)),near=Math.exp(-d*d*.22)*.085*edge,far=Math.exp(-d*.75)*.05*edge*edge
  return [core+near*.5+far*.3,core+near*.64+far*.42,core+near+far]
}
function airShade(r){
  const g=Math.max(0,(Math.exp(-3.6*r*r)*.4+.6/(1+26*r*r)-.0325)*sat((1-r)*2.5))
  return [g,g,g]
}

function quads(count,perQuad){
  const geometry=new BufferGeometry()
  const strips=perQuad/2-1,index=new Uint32Array(count*strips*6)
  for(let i=0,o=0;i<count;i++)for(let j=0;j<strips;j++){
    const k=i*perQuad+2*j
    for(const n of [k,k+1,k+2,k+2,k+1,k+3])index[o++]=n
  }
  for(const [name,size] of [['position',3],['color',3],['uv',2]]){
    geometry.setAttribute(name,new BufferAttribute(new Float32Array(count*perQuad*size),size).setUsage(DynamicDrawUsage))
  }
  geometry.setIndex(new BufferAttribute(index,1))
  geometry.setDrawRange(0,0)
  return geometry
}

/** Scripted lightning between two points in world space. The host sets
 * the time, owns all lights and reads their values from `lights`. */
export function createDirectedStrikes({
  scene,strikes,lightPoints,groundAt,radiance=26,glow=1,minPixels=1.7
}={}){
  if(!scene?.isObject3D)throw new TypeError('Supply a Three.js scene or group')
  if(![radiance,glow,minPixels].every(Number.isFinite)||radiance<=0||glow<0||minPixels<=0){
    throw new RangeError('Expected positive radiance and minPixels and a nonnegative glow')
  }
  const timeline=createStrikeTimeline({strikes,lightPoints,groundAt})
  const group=new Group()
  group.name='AllWeatherJS directed strikes'
  const channelMap=profile(channelShade),airMap=profile(airShade)
  const common={vertexColors:true,transparent:true,side:DoubleSide,forceSinglePass:true,
    depthTest:true,depthWrite:false,toneMapped:false,fog:false}
  // Keep the brightest of two overlapping capsules. Acute bends and forks
  // join into one filament instead of adding up to a string of knots.
  const channelMaterial=new MeshBasicMaterial({...common,map:channelMap,blending:CustomBlending,
    blendEquation:MaxEquation,blendSrc:OneFactor,blendDst:OneFactor,
    blendEquationAlpha:AddEquation,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor})
  const airMaterial=new MeshBasicMaterial({...common,map:airMap,blending:AdditiveBlending})

  const inverse=new Matrix4(),eye=new Vector3(),A=new Vector3(),B=new Vector3()
  const t=new Vector3(),n=new Vector3(),view=new Vector3(),p=new Vector3(),up=new Vector3(),right=new Vector3()

  const rigs=timeline.events.map((event,index)=>{
    const {paths,length}=timeline.channels[index]
    const segments=paths.reduce((sum,path)=>sum+path.points.length-1,0)
    // Coarse light-emitting sections for the scattering around the channel.
    const air=[]
    for(const path of paths){
      if(path.level>1)continue
      // Sections shorter than the glow radius blend into one even column.
      const reach=event.width*10/path.length*(path.times.at(-1)-path.times[0]),end=path.points.length-1
      for(let i=0,j=0;i<end;i=j){
        while(j<end&&(j===i||path.times[j]-path.times[i]<reach))j++
        const a=path.points[i],b=path.points[j],span=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
        air.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2,t:path.times[i],level:path.level,
          span,dx:(b.x-a.x)/span,dy:(b.y-a.y)/span,dz:(b.z-a.z)/span,power:path.power[i],cooling:path.cooling[i],
          veil:path.level?1:path.times[j]})
      }
    }
    const channel=new Mesh(quads(segments,8),channelMaterial)
    const halo=new Mesh(quads(air.length*2+2,4),airMaterial)
    channel.name='Strike '+event.id+' channel'
    halo.name='Strike '+event.id+' glow'
    for(const [mesh,order] of [[halo,2],[channel,3]]){
      mesh.renderOrder=order
      mesh.visible=false
      mesh.frustumCulled=false
      mesh.raycast=()=>{}
      group.add(mesh)
    }
    return {event,index,paths,length,air,channel,halo}
  })
  scene.add(group)

  const tint={r:1,g:1,b:1}
  const write={position:null,color:null,uv:null,k:0}
  function open(mesh){
    const a=mesh.geometry.attributes
    write.position=a.position.array;write.color=a.color.array;write.uv=a.uv.array;write.k=0
  }
  function upload(attribute){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0,write.k*attribute.itemSize)
    attribute.needsUpdate=true
  }
  function close(mesh,vertices,indices){
    const quadsDrawn=write.k/vertices
    mesh.geometry.setDrawRange(0,quadsDrawn*indices)
    const {position,color,uv}=mesh.geometry.attributes
    upload(position);upload(color);upload(uv)
    mesh.visible=quadsDrawn>0
  }
  function vertex(u,v,r,g,b){
    const k=write.k++
    p.applyMatrix4(inverse)
    write.position[3*k]=p.x;write.position[3*k+1]=p.y;write.position[3*k+2]=p.z
    write.color[3*k]=r;write.color[3*k+1]=g;write.color[3*k+2]=b
    write.uv[2*k]=u;write.uv[2*k+1]=v
  }
  function capsule(a,b,ra,rb,ka,kb,tint){
    A.copy(a);B.copy(b)
    t.subVectors(B,A).normalize()
    view.copy(A).add(B).multiplyScalar(.5).sub(eye).normalize()
    n.crossVectors(t,view)
    // Looking exactly along the channel leaves any perpendicular valid.
    if(n.lengthSq()<1e-12)n.crossVectors(t,Math.abs(t.y)<.9?up.set(0,1,0):up.set(1,0,0))
    n.normalize()
    t.crossVectors(view,n)
    if(t.dot(up.subVectors(B,A))<0)t.negate()
    const wa=ra*sheath,wb=rb*sheath
    for(let row=0;row<4;row++)for(const side of sides){
      const first=row<2,w=first?wa:wb,k=first?ka:kb
      p.copy(first?A:B).addScaledVector(n,side*w)
      if(row===0)p.addScaledVector(t,-w)
      if(row===3)p.addScaledVector(t,w)
      vertex(side*.5+.5,row===0?0:row===3?1:.5,k*tint.r,k*tint.g,k*tint.b)
    }
  }
  function sprite(x,y,z,radius,k,r,g,b){
    A.set(x,y,z)
    view.subVectors(eye,A)
    const d=view.length()||1e-6
    view.multiplyScalar(1/d)
    // Move the disc in front of its own volume, at a constant apparent
    // size, so the terrain inside the glow does not cut a line through it.
    const lift=Math.min(radius*.8,d*.6),size=radius*(1-lift/d)
    A.addScaledVector(view,lift)
    right.crossVectors(Math.abs(view.y)<.95?up.set(0,1,0):up.set(1,0,0),view).normalize()
    n.crossVectors(view,right)
    for(const v of ends)for(const u of ends){
      p.copy(A).addScaledVector(right,(2*u-1)*size).addScaledVector(n,(2*v-1)*size)
      vertex(u,v,k*r,k*g,k*b)
    }
  }

  function draw(rig,light,pixel){
    const {event,paths,length,channel,halo}=rig
    const half=event.width*.5,cooling=light.cooling
    const weak=1-.93*sat(light.age/(event.discharge+.45*event.afterglow))
    const aged=sat(cooling*1.6)
    tint.r=1+(light.color.r-1)*aged;tint.g=1+(light.color.g-1)*aged;tint.b=1
    open(channel)
    for(const path of paths){
      const {points,times,thick,power,cooling:rate,level}=path
      if(level===3&&light.age<0)continue
      const fade=level?weak:1,body=1-.45*cooling
      let previousRadius=0,previousK=0
      for(let i=0;i<points.length;i++){
        // After contact the leader has arrived everywhere.
        const reached=level===3||light.age>=0?1:sat((light.leader-times[i])*24)
        p.copy(points[i])
        const r=half*thick[i]*body
        // A channel thinner than a pixel keeps its energy, not its width.
        const size=Math.max(r,minPixels*.5*pixel*p.distanceTo(eye))
        const veil=level?1:sat(times[i]*9)
        const ember=Math.exp(-cooling*(.4+3.2*rate[i]))
        const k=radiance*light.bolt*power[i]*reached*fade*veil*veil*ember*(r/size)**.6
        if(i&&(k>1e-4||previousK>1e-4))capsule(points[i-1],points[i],previousRadius,size,previousK,k,tint)
        previousRadius=size;previousK=k
      }
    }
    close(channel,8,18)
    open(halo)
    const {r,g,b}=light.color
    const tight=event.width*24,broad=Math.max(tight*2,length*.16)
    const level=glow*(light.returnStroke*.8+light.bolt*.2)
    for(const s of rig.air){
      const reached=sat((light.leader-s.t)*24),veil=sat(s.veil*6)
      const k=level*reached*veil*s.power*(s.level?weak*.45:1)*Math.exp(-cooling*2*s.cooling)
      if(k<1e-5)continue
      // Seen end-on, the sections line up in depth. Weight them by their
      // projected length so a channel towards the lens does not burn out.
      view.set(s.x,s.y,s.z).sub(eye).normalize()
      const facing=Math.hypot(s.dy*view.z-s.dz*view.y,s.dz*view.x-s.dx*view.z,s.dx*view.y-s.dy*view.x)
      const seen=k*(.04+.96*facing)
      sprite(s.x,s.y,s.z,tight,seen*.3*s.span/tight,r*.42,g*.54,b)
      if(!s.level)sprite(s.x,s.y,s.z,broad,seen*.2*s.span/broad,r*.34,g*.48,b)
    }
    if(event.ground&&light.impact>0){
      const {x,y,z}=event.end
      sprite(x,y+event.width,z,event.width*7,glow*light.impact*3.5,1,.9,.8)
      sprite(x,y+event.width*3,z,event.width*45,glow*light.impact*.5,.5,.62,1)
    }
    close(halo,4,6)
  }

  let disposed=false
  function setTime(seconds){return timeline.setTime(seconds)}
  /** Orient the channels towards this camera. Call before every render. */
  function update(camera,{height=1080}={}){
    if(disposed)return
    if(!camera?.isCamera)throw new TypeError('Supply a Three.js camera')
    if(!Number.isFinite(height)||height<=0)throw new RangeError('Expected a positive output height in pixels')
    camera.getWorldPosition(eye)
    group.updateWorldMatrix(true,false)
    inverse.copy(group.matrixWorld).invert()
    // World size of one pixel at unit distance.
    const pixel=2/(height*Math.abs(camera.projectionMatrix.elements[5]))
    for(const rig of rigs){
      const light=timeline.lights[rig.index]
      if(light.active&&timeline.time>-Infinity)draw(rig,light,pixel)
      else rig.channel.visible=rig.halo.visible=false
    }
  }
  function dispose(){
    if(disposed)return
    disposed=true
    group.removeFromParent()
    for(const {channel,halo} of rigs){channel.geometry.dispose();halo.geometry.dispose()}
    group.clear()
    for(const item of [channelMap,airMap,channelMaterial,airMaterial])item.dispose()
  }
  return {group,timeline,events:timeline.events,lights:timeline.lights,
    setTime,update,dispose,sample:timeline.sample,applyTo:timeline.applyTo,closest:timeline.closest}
}
