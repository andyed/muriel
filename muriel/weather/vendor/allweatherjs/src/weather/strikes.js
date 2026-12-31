import {buildStrike} from './channel.js';

// Individually placed discharges. Every quantity is a closed-form function
// of time: no clock, no history, and a time step of zero changes nothing.
const sat=x=>Math.min(1,Math.max(0,x));
const ease=x=>x*x*(3-2*x);
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const point=p=>Object.freeze({x:p.x,y:p.y,z:p.z});
const hot=[.82,.89,1],cool=[.46,.5,1];
const copied=['age','leader','bolt','returnStroke','impact','afterglow','charge'];

function envelope(age,{ignition,discharge,afterglow},strength,out){
  const live=age>=-ignition&&age<discharge+afterglow;
  out.active=live;out.age=age;
  out.leader=out.bolt=out.returnStroke=out.impact=out.afterglow=out.charge=out.intensity=out.cooling=0;
  if(!live)return out;
  if(age<0){
    const u=1+age/ignition;
    out.leader=Math.sqrt(u);
    out.bolt=strength*.1*u;
    out.charge=strength*.07*u;
    out.intensity=strength*.03*u;
    return out;
  }
  out.leader=1;
  const x=sat(age/discharge),y=sat((age-discharge)/afterglow),rest=1-y;
  // One sustained discharge, with no secondary pulses to read as flicker.
  const stroke=(1-.42*ease(x))*rest**5;
  const glow=.8*ease(sat(x*1.4))*rest**1.8;
  out.cooling=y;
  out.returnStroke=strength*stroke;
  out.bolt=strength*Math.max(stroke,.58*rest**3);
  out.impact=strength*(1-.3*x)*rest**2.4;
  out.afterglow=strength*glow;
  out.charge=strength*sat(.64*stroke+.5*glow);
  out.intensity=strength*(stroke+.12*glow);
  return out;
}

function checked(item,index){
  const {time,start,end,seed=index+1,strength=1,ground=false,cloud=start,via=[],branches=[],
    ignition=.05,discharge=.135,afterglow=.36,forks=5,sway=.07}=item??{};
  if(![time,strength,ignition,discharge,afterglow,sway].every(Number.isFinite)||!finite(start)||!finite(end)||!finite(cloud)||
     !Array.isArray(via)||!via.every(finite)){
    throw new TypeError('Strike '+index+' needs a finite time, start and end');
  }
  if(!Number.isInteger(seed)||!Number.isInteger(forks))throw new TypeError('Strike seed and forks must be integers');
  const stops=[start,...via,end];
  const legs=stops.slice(1).map((p,i)=>Math.hypot(p.x-stops[i].x,p.y-stops[i].y,p.z-stops[i].z));
  const length=legs.reduce((a,b)=>a+b);
  if(length<1||Math.min(...legs)<.01||via.length>8||strength<=0||strength>1||forks<0||forks>12||sway<0||sway>.3||
     Math.min(ignition,discharge,afterglow)<=0){
    throw new RangeError('Strike '+index+' is outside the supported range');
  }
  const ys=stops.map(p=>p.y),floor=Math.min(...ys),top=Math.max(...ys);
  if(!Array.isArray(branches)||branches.length>8)throw new TypeError('Expected up to eight branches');
  const limbs=branches.map(({height,bearing,spread,strength:power}={})=>{
    if(!Array.isArray(height)||height.length!==2||!height.every(Number.isFinite)||
       [bearing,spread,power].some(x=>x!==undefined&&!Number.isFinite(x)))throw new TypeError('A branch needs height: [low, high]');
    if(height[0]>=height[1]||height[0]<floor||height[1]>top||spread<=0||power<=0||power>1){
      throw new RangeError('A branch must lie between the ends of its strike');
    }
    return Object.freeze({height:Object.freeze([...height]),bearing,spread,strength:power});
  });
  const width=item.width??Math.min(1,Math.max(.04,length*.0018));
  if(!Number.isFinite(width)||width<=0)throw new RangeError('Strike width must be positive');
  return Object.freeze({id:index+1,time,start:point(start),end:point(end),via:Object.freeze(via.map(point)),branches:Object.freeze(limbs),cloud:point(cloud),seed,strength,
    ground:!!ground,width,forks,sway,ignition,discharge,afterglow,
    from:time-ignition,until:time+discharge+afterglow});
}

// Points at equal arc lengths stand in for a line light.
function sections(trunk,count){
  const marks=[];
  let i=0,passed=0;
  for(let n=0;n<count;n++){
    const goal=trunk.length*(n+.5)/count;
    for(;;i++){
      const a=trunk.points[i],b=trunk.points[i+1];
      const d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
      if(passed+d>=goal||i===trunk.points.length-2){
        const u=sat((goal-passed)/d);
        marks.push({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,intensity:0});
        break;
      }
      passed+=d;
    }
  }
  return marks;
}

/** Schedule of scripted strikes. Renderer-free. */
export function createStrikeTimeline({strikes=[],lightPoints=3,groundAt}={}){
  if(!Array.isArray(strikes))throw new TypeError('Expected an array of strikes');
  if(!Number.isInteger(lightPoints)||lightPoints<1||lightPoints>16)throw new RangeError('lightPoints must be 1 to 16');
  if(groundAt!==undefined&&typeof groundAt!=='function')throw new TypeError('Expected groundAt(x, z)');
  const events=Object.freeze(strikes.map(checked));
  const channels=events.map(event=>buildStrike({...event,groundAt}));
  const lights=events.map((event,i)=>{
    const points=sections(channels[i].paths[0],lightPoints);
    const position={x:0,y:0,z:0};
    for(const p of points)for(const k of ['x','y','z'])position[k]+=p[k]/points.length;
    return {id:event.id,time:event.time,strength:event.strength,
      position,points,color:{r:1,g:1,b:1},
      contact:event.ground?{...event.end,intensity:0}:null,
      cloud:{...event.cloud,intensity:0}};
  });
  // The record read by the sky and the precipitation layers.
  const hits=events.map(event=>({id:event.id,cloudX:event.cloud.x,cloudZ:event.cloud.z,
    source:Object.freeze({id:event.id,time:event.time,strength:event.strength,x:event.end.x,y:event.cloud.y,z:event.end.z})}));

  function sample(seconds,index,out=lights[index]){
    if(!Number.isFinite(seconds))throw new TypeError('Expected finite seconds');
    const event=events[index];
    if(!event)throw new RangeError('Unknown strike '+index);
    envelope(seconds-event.time,event,event.strength,out);
    const fade=1-(1-out.cooling)**2;
    out.color??={};
    out.color.r=hot[0]+(cool[0]-hot[0])*fade;
    out.color.g=hot[1]+(cool[1]-hot[1])*fade;
    out.color.b=hot[2]+(cool[2]-hot[2])*fade;
    if(out.points)for(const p of out.points)p.intensity=out.intensity/out.points.length;
    if(out.contact)out.contact.intensity=out.impact;
    if(out.cloud)out.cloud.intensity=out.charge;
    return out;
  }
  let time=-Infinity;
  // Records are complete and dark before the first call to setTime().
  events.forEach((event,i)=>sample(event.from-1,i));
  function setTime(seconds){
    if(!Number.isFinite(seconds))throw new TypeError('Expected finite seconds');
    for(let i=0;i<events.length;i++)sample(seconds,i);
    time=seconds;
    return lights;
  }
  /** Copy the weather state with the strongest strike as its lightning. */
  function applyTo(state,out={}){
    Object.assign(out,state);
    let best=-1;
    for(let i=0;i<lights.length;i++)if(lights[i].active&&(best<0||lights[i].charge>lights[best].charge))best=i;
    if(best<0)return out;
    const light=lights[best],hit=hits[best];
    for(const k of copied)hit[k]=light[k];
    if(light.charge>=(state.charge??0)){
      out.strike=hit;
      out.flash=hit.source;
    }
    out.charge=Math.max(state.charge??0,light.charge);
    return out;
  }
  /** Trunk point closest to a world position, e.g. to place a key light. */
  function closest(index,target,out={}){
    if(!finite(target))throw new TypeError('Expected a finite position');
    const trunk=channels[index]?.paths[0];
    if(!trunk)throw new RangeError('Unknown strike '+index);
    let best=Infinity;
    for(let i=1;i<trunk.points.length;i++){
      const a=trunk.points[i-1],b=trunk.points[i];
      const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
      const u=sat(((target.x-a.x)*x+(target.y-a.y)*y+(target.z-a.z)*z)/(x*x+y*y+z*z||1));
      const px=a.x+u*x,py=a.y+u*y,pz=a.z+u*z;
      const d=Math.hypot(target.x-px,target.y-py,target.z-pz);
      if(d<best){best=d;out.x=px;out.y=py;out.z=pz;out.distance=d}
    }
    return out;
  }
  return Object.freeze({events,channels,lights,sample,setTime,applyTo,closest,get time(){return time}});
}
