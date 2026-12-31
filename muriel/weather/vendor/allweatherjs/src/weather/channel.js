export const maxChannelSegments=1500

// A private stream per discharge makes the same forks recur on every
// return, regardless of animation rate or camera position.
function stream(seed,id){
  let x=seed^Math.imul(id+1,0x9e3779b1)
  return ()=>{
    x=(x+0x6d2b79f5)|0
    let r=Math.imul(x^x>>>15,1|x)
    r^=r+Math.imul(r^r>>>7,61|r)
    return ((r^r>>>14)>>>0)/4294967296
  }
}

function distance(a,b){return Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)}

// Displace midpoints in 3D. A slightly uneven split and the slow decay of
// the offset preserve sharp elbows in small forks as well as the trunk.
function subdivide(points,i,j,amplitude,vertical,floor,random){
  if(j-i<2)return
  const k=(i+j)>>1,a=points[i],b=points[j]
  const u=(k-i)/(j-i)+.19*(random()-.5)
  points[k]={
    x:a.x+(b.x-a.x)*u+(random()-.5)*amplitude,
    y:Math.max(floor,a.y+(b.y-a.y)*u+(random()-.5)*amplitude*vertical),
    z:a.z+(b.z-a.z)*u+(random()-.5)*amplitude
  }
  subdivide(points,i,k,amplitude*.505,vertical,floor,random)
  subdivide(points,k,j,amplitude*.505,vertical,floor,random)
}

/** World-space segments, with normalized leader arrival times at both
 * ends. Ground contact is t=1. Side branches die out in the air. */
export function buildChannel(flash,seed=1,groundY=0){
  if(![flash?.x,flash?.y,flash?.z,groundY].every(Number.isFinite)||!Number.isInteger(seed)){
    throw new TypeError('Expected finite strike and ground coordinates and an integer seed')
  }
  const {x,y,z,id=0,cloudX=x,cloudZ=z}=flash
  if(!Number.isFinite(cloudX)||!Number.isFinite(cloudZ))throw new TypeError('Expected finite cloud coordinates')
  if(groundY>=y)throw new RangeError('The ground must be below the source')
  const height=y-groundY,random=stream(seed,id)
  const output=[],paths=[[],[],[]]
  function path(a,b,n,level,power,t0,t1){
    const points=[a]
    points[n]=b
    const span=distance(a,b)
    subdivide(points,0,n,span*(level?.32:.38),level?.48:.29,groundY,random)
    if(!level){
      // Preserve the straight-line drift between the two electrodes,
      // scaling only the transverse excursions about that line.
      const bend=p=>{
        const u=(p.y-groundY)/height
        return [p.x-x-(cloudX-x)*u,p.z-z-(cloudZ-z)*u]
      }
      let reach=.00001
      for(const p of points)reach=Math.max(reach,Math.hypot(...bend(p)))
      const scale=height*(.123+.066*random())/reach
      for(let i=1;i<n;i++){
        const [dx,dz]=bend(points[i])
        points[i].x+=dx*(scale-1)
        points[i].z+=dz*(scale-1)
      }
    }
    const arc=[0]
    for(let i=1;i<=n;i++)arc.push(arc[i-1]+distance(points[i-1],points[i]))
    const times=arc.map(s=>t0+(t1-t0)*s/arc[n])
    times[n]=t1
    for(let i=0;i<n&&output.length<maxChannelSegments;i++){
      const taper=level?Math.exp(-((i/n)**2)*2.35):1
      output.push({a:points[i],b:points[i+1],level,power:power*taper,t0:times[i],t1:times[i+1]})
    }
    const record={points,times,power,span,heading:Math.atan2(b.z-a.z,b.x-a.x)}
    paths[level]?.push(record)
    return record
  }
  const trunk=path({x:cloudX,y,z:cloudZ},{x,y:groundY,z},168+Math.floor(random()*54),0,1,0,1)
  function fork(parent,u,level,heading,reach,drop,power){
    const j=Math.round(u*(parent.points.length-1)),p=parent.points[j],t=parent.times[j]
    const b={x:p.x+reach*Math.cos(heading),z:p.z+reach*Math.sin(heading),
      y:Math.max(groundY+.04*(p.y-groundY),p.y-drop)}
    const span=distance(p,b)/height
    const end=t+(1-t)*Math.min(.94,span*(.88+.67*random()))
    const segments=Math.min(122,Math.ceil(3+span*(136+49*random())))
    path(p,b,segments,level,power,t,end)
  }

  // A fork can keep advancing along the previous heading when the main
  // leader changes course. Spread the energetic forks over distinct heights.
  const axis=cloudX===x&&cloudZ===z?2*Math.PI*random():trunk.heading
  const side=random()<.5?1:-1
  for(let i=0;i<4;i++){
    const u=.082+.145*i+.103*random()
    const heading=axis+(i%2===0?0:Math.PI)+side*(random()-.5)*1.48
    const reach=height*(i<2?.36+.32*random():.115+.21*random())
    const drop=height*(1-u)*(i===0?.12+.18*random():.29+.48*random())
    fork(trunk,u,1,heading,reach,drop,.77+.23*random())
  }
  for(let i=0;i<9;i++){
    const u=.096+.84*random()
    fork(trunk,u,1,random()*2*Math.PI,height*(.028+.128*random()),
      height*(1-u)*(.064+.186*random()),.36+.44*random())
  }
  for(let level=2;level<=3;level++){
    for(const parent of paths[level-1]){
      const n=Math.floor(parent.span/height*(level===2?5:3.3)+random())
      for(let i=0;i<n&&output.length<maxChannelSegments;i++){
        const heading=parent.heading+(random()<.5?-1:1)*(.46+random()*1.14)
        fork(parent,.1+random()*.64,level,heading,parent.span*(.068+.26*random()),
          parent.span*(.08+.28*random()),parent.power*(.5+.32*random()))
      }
    }
  }
  return output
}

const minus=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
const along=(p,d,s)=>({x:p.x+d.x*s,y:p.y+d.y*s,z:p.z+d.z*s})
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
function unit(v){
  const n=Math.hypot(v.x,v.y,v.z)
  return {x:v.x/n,y:v.y/n,z:v.z/n}
}
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})

// Trunks with waypoints keep a clear heading. Displace only sideways, so
// the path never doubles back along its leg, and tighten the excursion in
// a cone towards each waypoint, where a camera or a building is close.
// Every elbow has a minimum size and some stretches stay straight. This
// gives a few hard corners at arm's length instead of a rounded rope.
function zigzag(stops,wander,random){
  const output=[stops[0]]
  for(let leg=1;leg<stops.length;leg++){
    const p=stops[leg-1],q=stops[leg],span=distance(p,q),chord=unit(minus(q,p))
    const side=unit(cross(chord,Math.abs(chord.y)<.9?{x:0,y:1,z:0}:{x:1,y:0,z:0})),other=cross(chord,side)
    const split=(u0,u1,x0,y0,x1,y1,depth)=>{
      const length=(u1-u0)*span,u=u0+(u1-u0)*(.5+.3*(random()-.5))
      const before=leg>1?u*span:Infinity,after=leg<stops.length-1?(1-u)*span:Infinity
      const near=Math.min(before,after)
      if(depth>10||length<Math.max(.22,Math.min(2.2,near*.07))||length<Math.min(5,near*.2)&&random()<.2)return
      const limit=Math.min(wander*span,.12+.11*near)
      const size=Math.min(length*.2,limit)*(.45+.55*random()),a=2*Math.PI*random()
      let x=x0+(x1-x0)*(u-u0)/(u1-u0)+size*Math.cos(a),y=y0+(y1-y0)*(u-u0)/(u1-u0)+size*Math.sin(a)
      const out=Math.hypot(x,y)
      if(out>limit){x*=limit/out;y*=limit/out}
      split(u0,u,x0,y0,x,y,depth+1)
      output.push(along(along(along(p,chord,u*span),side,x),other,y))
      split(u,u1,x,y,x1,y1,depth+1)
    }
    split(0,1,0,0,0,0,0)
    output.push(q)
  }
  return output
}

/** A heavy channel between two arbitrary points. Returns continuous
 * polylines: the trunk first, then a few strong forks, their offshoots
 * and short arcs creeping away from a ground contact. Each point has
 * its leader arrival time, relative thickness, brightness and a fixed
 * cooling rate, so the afterglow breaks up at the same places. */
export function buildStrike({start,end,via=[],branches=[],seed=1,forks=5,sway=.07,ground=false,groundAt}){
  const stops=[start,...via,end],random=stream(seed,7919)
  const length=stops.slice(1).reduce((sum,p,i)=>sum+distance(stops[i],p),0)
  const floor=Math.min(...stops.map(p=>p.y)),paths=[]
  function trace(points,{level,t0,t1,thick,tip,power,random,n=48}){
    const arc=[0],last=points.length-1
    for(let i=1;i<=last;i++)arc.push(arc[i-1]+distance(points[i-1],points[i]))
    // Broad, smooth stretches cool at different rates.
    const knots=Array.from({length:Math.ceil(n/9)+2},()=>random())
    const record={level,points,length:arc[last],times:[],thick:[],power:[],cooling:[]}
    for(let i=0;i<=last;i++){
      const u=arc[i]/arc[last],k=u*n/9,j=Math.floor(k),f=k-j,w=f*f*(3-2*f)
      record.times.push(t0+(t1-t0)*u)
      record.thick.push(thick+(tip-thick)*u**(level?.8:1))
      record.power.push(power*(level?(1-u**2.2)*.96+.04:1))
      record.cooling.push(knots[j]*(1-w)+knots[j+1]*w)
    }
    paths.push(record)
    return record
  }
  function path(a,b,{n,level,t0,t1,thick,tip,power,rough,wander,through=[]}){
    const span=distance(a,b),chord=unit(minus(b,a))
    let points=[a]
    if(through.length){
      points=zigzag([a,...through,b],wander,random)
      for(const p of points)p.y=Math.max(floor,p.y)
    }else{
      points[n]=b
      subdivide(points,0,n,span*rough,1,level?floor:-Infinity,random)
      // Keep the detail, but limit how far the path leaves its line.
      const offsets=points.map(p=>{
        const d=minus(p,a)
        return along(d,chord,-dot(d,chord))
      })
      const reach=Math.max(1e-9,...offsets.slice(1,n).map(o=>Math.hypot(o.x,o.y,o.z)))
      const squeeze=Math.min(1,wander*span/reach)-1
      for(let i=1;i<n;i++)points[i]=along(points[i],offsets[i],squeeze)
    }
    return trace(points,{level,t0,t1,thick,tip,power,random,n})
  }
  const trunk=path({...start},{...end},{n:length>700?512:length>90?256:128,level:0,through:via.map(p=>({...p})),t0:0,t1:1,
    thick:1,tip:ground?.72:.3,power:1,rough:.26,wander:sway*(.85+.3*random())})
  function fork(parent,u,angle,turn,reach,level,thick,power){
    const goal=parent.times[0]+(parent.times.at(-1)-parent.times[0])*u
    const last=parent.points.length-1,j=Math.max(1,parent.times.findIndex(t=>t>=goal)),p=parent.points[j]
    // The local heading over several elbows, rather than one jagged step.
    const heading=unit(minus(parent.points[Math.min(last,j+12)],parent.points[Math.max(0,j-12)]))
    const helper=Math.abs(heading.y)<.9?{x:0,y:1,z:0}:{x:1,y:0,z:0}
    const side=unit(cross(heading,helper)),other=cross(heading,side)
    const spread={x:0,y:0,z:0}
    for(const k of ['x','y','z'])spread[k]=side[k]*Math.cos(turn)+other[k]*Math.sin(turn)
    const way=along({x:heading.x*Math.cos(angle),y:heading.y*Math.cos(angle),z:heading.z*Math.cos(angle)},spread,Math.sin(angle))
    const tip=along(p,way,reach)
    tip.y=Math.max(floor+.05*Math.max(0,p.y-floor),tip.y)
    const t0=parent.times[j]
    return path(p,tip,{n:level===1?80:28,level,t0,t1:t0+(1-t0)*Math.min(.95,.25+2*reach/length),
      thick,tip:thick*.16,power,rough:.34,wander:.11})
  }
  let turn=random()*2*Math.PI
  for(let i=0;i<forks;i++){
    // Stratified heights and a golden turn keep strong forks apart.
    const u=.13+.62*(i+.2+.6*random())/forks
    const reach=length*(.17+.2*random())*(1.12-.62*u)
    const strong=.56+.2*random()
    const branch=fork(trunk,u,.48+.34*random(),turn,reach,1,.5*strong+.1,strong)
    turn+=2.39996+.5*(random()-.5)
    const twigs=reach>length*.2?2:1
    for(let j=0;j<twigs;j++)fork(branch,.26+.2*j+.2*random(),.5+.4*random(),random()*2*Math.PI,
      reach*(.22+.2*random()),2,.17,strong*.6)
  }
  if(ground){
    const arcs=5,offset=random()*2*Math.PI
    for(let i=0;i<arcs;i++){
      const a=offset+(i+.6*random())*2*Math.PI/arcs,r=Math.min(9,length*(.012+.022*random()))
      const arc=path({...end},{x:end.x+r*Math.cos(a),y:end.y,z:end.z+r*Math.sin(a)},
        {n:24,level:3,t0:1,t1:1,thick:.3,tip:.04,power:.6,rough:.4,wander:.16})
      for(let j=1;j<arc.points.length;j++){
        const p=arc.points[j],y=groundAt?.(p.x,p.z)
        p.y=(Number.isFinite(y)?y:end.y)+.02+.0002*length
      }
    }
  }
  // Branches placed by the host have their own stream, so adding one leaves
  // the trunk, the seeded forks and the ground arcs untouched.
  const placed=stream(seed,104729)
  for(const {height:[low,high],bearing,spread=(high-low)*.9,strength=.8} of branches){
    let j=trunk.points.findIndex(p=>p.y<=high)
    if(trunk.points[0].y<end.y)j=trunk.points.findLastIndex(p=>p.y<=high)
    let a=trunk.points[j];
    if(a.y<low){
      // The range falls between two trunk points. Leave the trunk at its
      // upper height, on the segment, instead of pulling a trunk point.
      const b=trunk.points[trunk.points[0].y<end.y?j+1:j-1]
      if(b?.y>high){
        const u=(high-a.y)/(b.y-a.y)
        a={x:a.x+(b.x-a.x)*u,y:high,z:a.z+(b.z-a.z)*u}
      }else a={...a}
    }
    const heading=bearing===undefined?2*Math.PI*placed():bearing*Math.PI/180
    const dx=Math.sin(heading),dz=-Math.cos(heading)
    const aim=(p,out,y)=>({x:p.x+out*dx,y,z:p.z+out*dz})
    const limb=(p,q,index,level,thick,power)=>{
      const points=zigzag([p,q],.07,placed)
      for(const v of points)v.y=Math.min(high,Math.max(low,v.y))
      return trace(points,{level,t0:index,t1:index+(1-index)*.8,thick,tip:thick*.2,power,random:placed})
    }
    const main=limb(a,aim(a,spread,low),trunk.times[j],1,.62*strength+.06,strength)
    for(const u of [.3+.12*placed(),.58+.12*placed()]){
      const i=Math.round(u*(main.points.length-1)),p=main.points[i],lift=p.y-low
      const tip=aim(p,spread*(u<.5?.12:.42),low+lift*(u<.5?.15:.55))
      tip.x+=dz*spread*.12*(placed()-.5);tip.z-=dx*spread*.12*(placed()-.5)
      limb(p,tip,main.times[i],2,.24*strength,strength*.65)
    }
  }
  return {length,paths}
}
