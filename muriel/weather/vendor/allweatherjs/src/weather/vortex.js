// An idealized tornado as a function of time. The condensation funnel is not
// modelled as a shape: it is the region where the pressure deficit of the
// rotating column is large enough to saturate the rising air.
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=x=>x*x*(3-2*x);
const gravity=9.81,rho=1.15;
const flare=2.3;
const axes=['x','z'],traits=['wind','radius','moisture'];

function ordered(keys,names,label){
  if(!Array.isArray(keys)||!keys.length)throw new TypeError('Expected '+label+' keys');
  return Object.freeze(keys.map((key,i)=>{
    if(!names.every(name=>Number.isFinite(key?.[name])))throw new TypeError(label+' key '+i+' needs finite '+names.join(', '));
    if(i&&key.time<=keys[i-1].time)throw new RangeError(label+' keys must be in increasing time');
    return Object.freeze({...key});
  }));
}
function bracket(keys,time){
  let i=0;
  while(i<keys.length-2&&time>=keys[i+1].time)i++;
  return i;
}

export function createVortex({path=[{time:0,x:0,z:0}],life=[{time:0}],groundAt,cloudBase=307,
  lean={x:0,z:0},sway=.5,seed=1}={}){
  const track=ordered(path,['time','x','z'],'path');
  const keys=ordered(Array.isArray(life)?life.map(k=>({wind:70,radius:38,moisture:1,...k})):life,
    ['time','wind','radius','moisture'],'life');
  if(keys.some(k=>k.wind<0||k.wind>160||k.radius<3||k.radius>600||k.moisture<.2||k.moisture>3)){
    throw new RangeError('Wind must be 0 to 160 m/s, radius 3 to 600 m and moisture 0.2 to 3');
  }
  if(groundAt!==undefined&&typeof groundAt!=='function')throw new TypeError('Expected groundAt(x, z)');
  if(![cloudBase,lean?.x,lean?.z,sway].every(Number.isFinite)||!Number.isInteger(seed)||cloudBase<20||sway<0){
    throw new RangeError('Expected a finite cloud base, lean, nonnegative sway and an integer seed');
  }
  const phase=((Math.imul(seed,0x9e3779b9)>>>0)/4294967296)*2*Math.PI;

  const slope=(j,k)=>{
    const a=track[Math.max(0,j-1)],b=track[Math.min(track.length-1,j+1)];
    return (b[k]-a[k])/(b.time-a.time);
  };
  // A cubic through the track with continuous velocity at every key.
  function place(time,out){
    if(track.length===1){out.x=track[0].x;out.z=track[0].z;return}
    const i=bracket(track,time),a=track[i],b=track[i+1],d=b.time-a.time;
    const u=clamp((time-a.time)/d),u2=u*u,u3=u2*u;
    for(let n=0;n<axes.length;n++){
      const k=axes[n];
      out[k]=(2*u3-3*u2+1)*a[k]+(u3-2*u2+u)*d*slope(i,k)+(3*u2-2*u3)*b[k]+(u3-u2)*d*slope(i+1,k);
    }
  }
  /** All parameters of the column at one moment. */
  function at(time,out={}){
    if(!Number.isFinite(time))throw new TypeError('Expected finite seconds');
    place(time,out);
    const y=groundAt?.(out.x,out.z);
    out.y=Number.isFinite(y)?y:0;
    const i=bracket(keys,time),a=keys[i],b=keys[i+1]??a;
    const u=b===a?0:ease(clamp((time-a.time)/(b.time-a.time)));
    for(let n=0;n<traits.length;n++){const k=traits[n];out[k]=a[k]+(b[k]-a[k])*u}
    out.time=time;out.cloudBase=cloudBase;
    out.leanX=lean.x;out.leanZ=lean.z;out.sway=sway*out.radius;out.phase=phase;
    out.dust=ease(clamp((out.wind-24)/34));
    out.tip=tip(out);
    return out;
  }
  const scratch={};
  return Object.freeze({at,track,keys,cloudBase,seed,
    /** Air velocity in m/s at a world position. */
    wind:(x,y,z,time,out)=>windAt(at(time,scratch),x,y,z,out)});
}
const probe={};

/** Bent axis and radius of strongest wind at a height above the ground. */
export function column(p,height,out={}){
  const s=clamp(height/(p.cloudBase-p.y),0,1.4);
  const bow=s*(.35+.65*s),swing=p.sway*s*(1.35-.5*s);
  out.x=p.x+p.leanX*bow+swing*Math.sin(3.1*s+.37*p.time+p.phase);
  out.z=p.z+p.leanZ*bow+swing*Math.sin(2.6*s-.29*p.time+1.7*p.phase+1.2);
  out.radius=p.radius*(1+1.1*s);
  out.wind=p.wind*(1-.22*s);
  // Cyclostrophic balance of a Vatistas profile gives the deficit
  // rho V^2 atan(1/q^2). Compare it with the lift that is still missing.
  const missing=gravity*Math.max(0,(p.cloudBase-p.y)-height)/p.moisture;
  const angle=missing/Math.max(1e-6,out.wind*out.wind);
  const q=angle<1.5707?1/Math.sqrt(Math.max(1e-5,Math.tan(angle))):0;
  out.funnel=out.radius*q/Math.sqrt(1+q*q/(flare*flare));
  return out;
}
// Height of the visible tip above ground. Zero means a funnel on the ground.
function tip(p){
  let low=0,high=p.cloudBase-p.y;
  if(column(p,0,probe).funnel>0)return 0;
  for(let i=0;i<24;i++){
    const mid=(low+high)/2;
    if(column(p,mid,probe).funnel>0)high=mid;else low=mid;
  }
  return high;
}

export function windAt(p,x,y,z,out={}){
  const h=Math.max(0,y-p.y),c=column(p,h,probe);
  const dx=x-c.x,dz=z-c.z,r=Math.hypot(dx,dz),q=r/c.radius;
  const turn=Math.SQRT2*c.wind*q/Math.sqrt(1+q**4);
  // Converging flow in the lowest layer feeds a rising ring.
  const pull=-.42*c.wind*Math.exp(-h/(.9*p.radius))*2*q/(1+q*q);
  const ex=r>1e-6?dx/r:0,ez=r>1e-6?dz/r:0;
  // Counterclockwise from above, with +X east and +Z south.
  out.x=turn*ez+pull*ex;
  out.z=-turn*ex+pull*ez;
  out.y=.62*c.wind*Math.exp(-((q-.85)**2)*2.4)*(1-Math.exp(-h/(.5*p.radius)))*clamp(1.5-h/(p.cloudBase-p.y));
  out.pressure=-rho*c.wind*c.wind*(q<1e-6?Math.PI/2:Math.atan(1/(q*q)));
  return out;
}

function random(a,b){
  let x=Math.imul(a+1,0x9e3779b1)^Math.imul(b+7,0x85ebca6b);
  x=Math.imul(x^x>>>15,0x2c1b3c6d);x=Math.imul(x^x>>>12,0x297a2d39);
  return ((x^x>>>15)>>>0)/4294967296;
}
const start={};
// The numbers of one flight: a new seed for every cycle of a piece.
const roll=(id,cycle,k)=>random(id+104729*(cycle&0xffff),k);
/** One piece of debris at any time. Each piece repeats short flights with a
 * new seed: picked up at the ring, carried up, thrown outwards, dropped. */
export function debrisAt(vortex,index,time,now,out={}){
  const id=vortex.seed*7919+index,life=3.2+4.6*random(id,1);
  const clock=time/life+random(id,2),cycle=Math.floor(clock),u=clock-cycle,age=u*life;
  vortex.at(time-age,start);
  out.live=roll(id,cycle,3)<start.dust;
  if(!out.live)return out;
  const heavy=roll(id,cycle,4),top=start.radius*(.12+2.5*roll(id,cycle,5)**2.2*(1-.6*heavy));
  const height=top*4*u*(1-u)*(1.25-.5*u);
  const spread=(.75+.5*roll(id,cycle,6))+u*u*(.5+2.6*roll(id,cycle,7));
  // Pieces lag the air and slow down as they leave the ring.
  const turns=start.wind*(.82-.35*heavy)/start.radius*age/(1+.9*u*u);
  const angle=2*Math.PI*roll(id,cycle,8)+turns;
  const c=column(now,height,probe),r=now.radius*spread;
  out.x=c.x+r*Math.cos(angle);out.z=c.z-r*Math.sin(angle);
  out.y=now.y+height;out.height=height;
  out.heavy=heavy;out.pick=roll(id,cycle,9);out.size=roll(id,cycle,10);
  out.spinA=roll(id,cycle,11)*6.3+age*(2+7*roll(id,cycle,12));out.spinB=roll(id,cycle,13)*6.3+age*(1+5*roll(id,cycle,14));
  out.appear=clamp(u*14)*clamp((1-u)*14);
  return out;
}
