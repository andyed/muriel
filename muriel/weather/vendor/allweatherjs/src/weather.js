import {coverageMap} from './weather/coverage.js';
import {columnRate,rainSource} from './weather/column.js';
import {prepareCloudscape,showerRate} from './weather/cloudscape.js';
import {nextWeather} from './weather/forecast.js';
import {illuminate} from './weather/solar.js';
import {lightning} from './weather/lightning.js';

export {createStormFront} from './storm-front.js';
export {createStrikeTimeline} from './weather/strikes.js';
export {createVortex} from './weather/vortex.js';
export {sunPosition} from './weather/solar.js';
export {nextWeather} from './weather/forecast.js';

const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const wrap=(x,n)=>x-n*Math.floor(x/n);
const blend=(a,b,t)=>a+(b-a)*t;
const mix=(dt,tau)=>-Math.expm1(-dt/tau);
const keys=['clouds','speed','rain','fog','snow','storm'];
function profile(...values){
  return Object.freeze(Object.fromEntries(keys.map((k,i)=>[k,values[i]])));
}
export const presets=Object.freeze({
  clear:profile(.06,2.1,0,0,0,0),
  fair:profile(.42,4.6,0,0,0,0),
  cloudy:profile(.77,5.1,0,.03,0,0),
  fog:profile(.6,1.3,0,.89,0,0),
  drizzle:profile(.74,3.8,.22,.16,0,0),
  rain:profile(.92,7.3,.79,.15,0,0),
  storm:profile(.98,13.2,1,.1,0,1),
  snow:profile(.86,2.6,0,.21,.9,0)
});

function conditions(value){
  if(typeof value==='string'){
    if(!Object.hasOwn(presets,value))throw new RangeError('Unknown weather preset: '+value);
    return presets[value];
  }
  if(!value||typeof value!=='object')throw new TypeError('Expected a preset or weather controls');
  const out={};
  for(const name of Object.keys(value)){
    if(!keys.includes(name))throw new RangeError('Unknown weather control: '+name);
    if(!Number.isFinite(value[name]))throw new TypeError('Expected a finite '+name);
    out[name]=clamp(value[name],0,name==='speed'?45:1);
  }
  return out;
}

function amount(dt,previous,goal,wets,dries){
  return blend(previous,goal,mix(dt,goal>previous?wets:dries));
}

// Simulation is independent of the renderer. The state object and its
// nested vectors are reused. dt is in real seconds, speed in m/s.
export function createWeather({
  preset='fair',hour=17+40/60,day=225,latitude=39,north=0,season=0,
  direction=249,seed=0,timeScale=1,forecastEvery=0,localRain=false,
  transition=3,flashes=true,onLightning,stormFront=null,rainbow=0,cloudscape=null
}={}){
  if(![hour,day,latitude,north,season,direction,seed,timeScale,forecastEvery,transition,rainbow].every(Number.isFinite)||
    Math.abs(latitude)>90||!Number.isInteger(season)||season<0||season>3||
    rainbow<0||rainbow>1||transition<0||timeScale<0||forecastEvery<0||forecastEvery>0&&forecastEvery<1){
    throw new RangeError('Invalid climate or time settings');
  }
  const map=localRain?coverageMap():null;
  const goal={...presets.fair,...conditions(preset)};
  let name=typeof preset==='string'?preset:'custom',epoch=0;
  let bearing=direction*Math.PI/180;
  const flash=lightning(seed|0,onLightning);
  // Decorrelate adjacent seeds across the full periodic map. A float
  // offset generated here is shared by the CPU and every shader.
  const bits=n=>{
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))/2147483648;
  };
  const x=bits(seed|0)*12672,z=bits(Math.imul(seed|0,587))*12672;
  const s={
    ...goal,time:0,hour:wrap(hour,24),day:1+wrap(day-1,365),season,rainbow,
    flow:{x,y:0,z},airTravel:0,windX:0,windZ:0,wind:0,
    sun:{},moon:{},horizon:{},tint:{},
    passage:null,strike:null,front:goal.rain,charge:0,flash:{id:0,x:0,y:0,z:0,time:-2,strength:0},
    wetness:goal.rain,leafWater:goal.rain,fabric:goal.rain,snowCover:goal.snow
  };
  if(cloudscape!=null)s.cloudscape=prepareCloudscape(cloudscape,s.flow);
  function wind(){
    s.wind=clamp(s.speed/7.5,0,2);
    // Downwind bearing, clockwise from -Z. Near-ground drop velocity
    // is attenuated compared to the reference wind at ten metres.
    s.windX=.45*s.speed*Math.sin(bearing);
    s.windZ=-.45*s.speed*Math.cos(bearing);
  }
  let active=null,start=0,lastEvent=-1,pending=false;
  const cell={},background={},eye={x:0,z:0};
  function copyBase(to,from){
    to.clouds=from.clouds;to.speed=from.speed;to.front=from.front;
    to.fog=from.fog;to.snow=from.snow;to.storm=from.storm;
  }
  function setStormFront(front){
    if(front!==null&&(typeof front?.sample!=='function'||!Number.isFinite(front.duration)||
      front.duration<=0||!Array.isArray(front.events)))throw new TypeError('Expected a storm front or null');
    if(!front&&!active)return s;
    if(active)copyBase(s,background);
    active=front;start=s.time;lastEvent=-1;pending=false;
    s.passage=s.strike=null;s.charge=0;s.flash.strength=0;
    flash.reset();
    if(front){
      copyBase(background,s);
      cell.travel=cell.coveredTime=0;
    }
    return update(0,eye);
  }
  function passage(dt,observer,travel){
    copyBase(background,s);
    const distance=cell.travel,covered=cell.coveredTime;
    const p=s.passage=active.sample(s.time+dt-start,observer?.x,observer?.z,cell);
    const w=p.weight;
    const extra=p.travel-distance;
    const replace=dt>0?travel*clamp((p.coveredTime-covered)/dt):0;
    s.airTravel+=(extra-replace)*.306;
    s.flow.x-=1.531*(extra*p.axisX-replace*Math.sin(bearing));
    s.flow.z-=1.531*(extra*p.axisZ+replace*Math.cos(bearing));
    s.flow.y=-.038*s.airTravel;
    s.speed=blend(s.speed,p.speed,w);
    s.wind=clamp(s.speed/7.5,0,2);
    s.windX=blend(s.windX,p.windX,w);s.windZ=blend(s.windZ,p.windZ,w);
    s.front=blend(s.front,p.band,w);s.rain=blend(s.rain,p.rain,w);
    s.storm=blend(s.storm,p.storm,w);s.snow*=1-w;
    s.clouds=blend(s.clouds,p.clouds,w);s.fog=blend(s.fog,p.fog,w);
    if(!flashes){
      p.bolt=p.charge=p.leader=p.returnStroke=p.impact=p.afterglow=0;
      p.source=null;s.strike=null;return;
    }
    s.charge=p.charge;
    if(p.event>lastEvent){
      lastEvent=p.event;
      const event=active.events[p.event];
      Object.assign(s.flash,event,{time:start+event.time,id:s.flash.id+1});
      pending=true;
    }
    p.id=s.flash.id+(p.age<0?1:0);
    s.strike=p.source?p:null;
  }
  function step(dt,observer){
    if(active)copyBase(s,background);
    const t=transition===0?1:mix(dt,transition);
    const fall=transition===0?1:mix(dt,transition*1.35);
    const travel=dt*goal.speed+transition*(s.speed-goal.speed)*t;
    s.speed=blend(s.speed,goal.speed,t);
    s.airTravel+=travel*.306;
    s.flow.x-=Math.sin(bearing)*travel*1.531;
    s.flow.y=-.038*s.airTravel;
    s.flow.z+=Math.cos(bearing)*travel*1.531;
    wind();
    s.front=blend(s.front,goal.rain,fall);
    s.snow=blend(s.snow,goal.snow,fall);
    s.storm=blend(s.storm,goal.storm,fall);
    s.clouds=blend(s.clouds,goal.clouds,t);
    s.fog=blend(s.fog,goal.fog,t);
    s.rain=s.front*rainFactor(observer);
    if(active)passage(dt,observer,travel);
    const sun=1.28-.82*s.clouds;
    s.wetness=amount(dt,s.wetness,s.rain,4.4,39/sun);
    s.fabric=amount(dt,s.fabric,s.rain,3.3,25/sun);
    s.leafWater=amount(dt,s.leafWater,s.rain,1.45,12/sun);
    s.snowCover=amount(dt,s.snowCover,s.snow,42,110/(sun+s.rain*2.7));
    s.time+=dt;
    const h=s.hour+dt*timeScale/3600;
    s.day=1+wrap(s.day-1+Math.floor(h/24),365);
    s.hour=wrap(h,24);
    if(!active&&flashes)flash(s,observer);
  }
  function advance(dt,observer){
    const end=s.time+dt;
    // Only subdivide the finite passage, so a long jump still costs at
    // most ten samples per second of the front, not the entire time jump.
    while(active&&s.time<end){
      const stop=start+active.duration;
      const next=Math.min(stop,end,s.time+.1);
      step(next-s.time,observer);
      s.time=next;
      if(next>=stop-1e-9){
        active=null;s.passage=s.strike=null;s.charge=0;s.flash.strength=0;
        if(s.cloudscape?.shower)s.rain=s.front*rainFactor(observer);
      }
    }
    if(dt===0||s.time<end)step(end-s.time,observer);
  }
  function rainFactor(observer){
    if(s.cloudscape?.shower&&!active)return showerRate(s,observer?.x??0,observer?.z??0);
    return map&&s.front>0?columnRate(rainSource(map,observer?.x??0,observer?.z??0,s.flow,s.windX,s.windZ)):1;
  }
  function set(value,{immediate=false}={}){
    const patch=conditions(value);
    // An empty patch asks for nothing. Keep the preset name and a running
    // storm front instead of treating it as a manual override.
    if(!Object.keys(patch).length)return s;
    if(active)setStormFront(null);
    return apply(value,patch,immediate);
  }
  function apply(value,patch,immediate){
    Object.assign(goal,patch);
    name=typeof value==='string'?value:'custom';
    if(immediate){
      Object.assign(s,patch);
      if('rain' in patch)s.front=patch.rain;
      wind();
      if(map||s.cloudscape?.shower)s.rain=s.front*rainFactor(eye);
      if(flashes&&s.storm<.15)flash(s);
      illuminate(s,latitude,north);
    }
    return s;
  }
  function update(dt,observer){
    if(!Number.isFinite(dt)||dt<0||dt>86400)throw new RangeError('dt must be 0 to 86400 seconds');
    if(observer&&(!Number.isFinite(observer.x)||!Number.isFinite(observer.z)))throw new TypeError('Expected observer.x and observer.z');
    eye.x=observer?.x??0;eye.z=observer?.z??0;
    const end=s.time+dt;
    while(forecastEvery>0&&(epoch+1)*forecastEvery<=end){
      advance((epoch+1)*forecastEvery-s.time,observer);
      const next=nextWeather({season,hour:s.hour,day:s.day,weather:name},++epoch+(seed|0));
      apply(next,conditions(next),false);
    }
    advance(end-s.time,observer);
    illuminate(s,latitude,north);
    if(pending){
      pending=false;
      if(active&&onLightning&&s.time-s.flash.time<1.6)onLightning({...s.flash});
    }
    return s;
  }
  function setHour(h){
    if(!Number.isFinite(h))throw new TypeError('Expected a finite hour');
    s.hour=wrap(h,24);
    illuminate(s,latitude,north);
    return s;
  }
  function setDirection(degrees){
    if(!Number.isFinite(degrees))throw new TypeError('Expected a finite bearing');
    bearing=wrap(degrees,360)*Math.PI/180;
    if(active||map||s.cloudscape?.shower)update(0,eye);else wind();
  }
  if(stormFront!==null)setStormFront(stormFront);else update(0);
  if(map||s.cloudscape?.shower)s.wetness=s.leafWater=s.fabric=s.rain;
  return {state:s,set,setHour,setDirection,setStormFront,update,
    get stormFront(){return active},get preset(){return name}};
}
