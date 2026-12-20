import {leaderTime,strokeAt} from './weather/lightning.js';

// Y up, metres, downwind bearing clockwise from -Z. The 30 s coordinate
// is a compressed weather sequence, not a velocity applied to raindrops.
const clamp=t=>Math.max(0,Math.min(1,t));
function ramp(a,b,t){
  const u=clamp((t-a)/(b-a));
  return u*u*(3-2*u);
}
const band=(a,b,c,d,t)=>ramp(a,b,t)-ramp(c,d,t);
// Integral of smoothstep. Keep global cloud advection independent of the
// observer's path, gusts and number of renderer updates.
function area(a,b,t){
  const u=clamp((t-a)/(b-a));
  return (b-a)*u*u*u*(1-.5*u)+Math.max(0,t-b);
}

export function createStormFront({duration=30,direction=217,seed=1,origin={x:0,z:0},span=3300}={}){
  if(![duration,direction,origin?.x,origin?.z,span].every(Number.isFinite)||
     !Number.isInteger(seed)||duration<8||duration>3600||span<30){
    throw new RangeError('Expected a finite storm origin, bearing, integer seed, duration in [8,3600] and span >= 30 m');
  }
  origin=Object.freeze({x:origin.x,z:origin.z});
  direction=(direction%360+360)%360;
  const axisX=Math.sin(direction*Math.PI/180),axisZ=-Math.cos(direction*Math.PI/180);
  const twist=((Math.imul(seed,0x9e3779b9)>>>0)/4294967296)*2*Math.PI;
  const scale=30/span;
  function strike(phase,along,cross,height,strength){
    return Object.freeze({time:phase*duration/30,
      x:origin.x+along*axisX-cross*axisZ,y:height,z:origin.z+along*axisZ+cross*axisX,strength});
  }
  const events=Object.freeze([
    strike(9.56+.31*Math.sin(twist),-775,887+135*Math.cos(twist),394,.97),
    strike(16.81+.42*Math.cos(twist),-244,614+82*Math.sin(twist),369,1)
  ]);
  function sample(seconds,x=origin.x,z=origin.z,out={}){
    if(!Number.isFinite(seconds)||!Number.isFinite(x)||!Number.isFinite(z))throw new TypeError('Expected finite seconds, x and z');
    const progress=clamp(seconds/duration),phase=30*progress;
    const dx=x-origin.x,dz=z-origin.z;
    const cross=(-axisZ*dx+axisX*dz)*scale;
    const along=(axisX*dx+axisZ*dz)*scale;
    const local=phase-along+.61*Math.sin(cross*.68+twist)+.24*Math.sin(cross*2.08-twist);
    const weight=band(0,3,26,30,phase);
    const curtain=band(1,3.8,24,28,phase);
    const rain=curtain*band(9,11.8,18.1,22.4,local);
    const squall=band(8.35,10.7,19.5,23,local);
    const eddy=Math.sin(local*2.38+cross*1.41+twist)+.46*Math.sin(local*4.8-cross*3.1);
    const gust=weight*clamp(.8*band(3.1,5,5.6,7.45,local)+squall*(.7+.23*eddy));
    const turn=.32*gust*Math.sin(local*1.51-cross*2.2+twist);
    const speed=6.2+10*squall+15.2*gust-4.5*band(6.7,7.5,8,8.9,local);
    const cloud=band(2,9.75,18.8,24.3,phase);
    out.elapsed=progress*duration;out.phase=phase;out.progress=progress;out.weight=weight;
    out.originX=origin.x;out.originZ=origin.z;
    out.axisX=axisX;out.axisZ=axisZ;out.twist=twist;out.scale=scale;
    out.local=local;out.gust=gust;out.speed=speed;
    out.windX=.45*speed*(axisX*Math.cos(turn)-axisZ*Math.sin(turn));
    out.windZ=.45*speed*(axisZ*Math.cos(turn)+axisX*Math.sin(turn));
    out.band=curtain;out.rain=rain;out.spray=rain*(.38+.62*gust);
    out.storm=band(4,9.4,18,23,phase);
    out.clouds=.42+.45*cloud-.074*band(21,24,26,30,phase);
    out.fog=.012+.028*cloud+.085*rain+.056*band(19,22,23,27,local);
    out.travel=(7*(area(0,3,phase)-area(26,30,phase))+
      14*(area(4,10,phase)-area(19,25,phase)))*duration/30;
    out.coveredTime=(area(0,3,phase)-area(26,30,phase))*duration/30;
    out.event=seconds>=events[1].time?1:seconds>=events[0].time?0:-1;
    const next=events[out.event+1];
    const index=next&&seconds>=next.time-leaderTime?out.event+1:out.event;
    const source=events[index];
    out.source=source&&seconds-source.time<2.4?source:null;
    // The upper charge pocket drifts sideways relative to the contact.
    // Keep x/z on the event itself at the audible ground location.
    const lean=index===1?204:-87;
    out.cloudX=out.source?source.x+axisZ*lean:0;
    out.cloudZ=out.source?source.z+axisX*lean:0;
    return strokeAt(out.source?seconds-source.time:2.4,source?.strength??0,index,out);
  }
  return Object.freeze({duration,direction,origin,span,seed,events,sample});
}

export function writeStormUniforms(p,axis,timing){
  if(p){
    axis.set(p.axisX,p.axisZ,p.originX,p.originZ);
    timing.set(p.phase,p.weight,p.twist,p.scale);
  }else{
    axis.set(0,0,0,0);
    timing.set(0,0,0,0);
  }
}

// stormAxis = direction.xz, origin.xz. stormTiming = phase, weight,
// twist, inverse scale. Keep in sync with sample() above.
export const stormFieldGLSL=/*glsl*/`
uniform vec4 stormAxis,stormTiming;
vec2 stormCell(vec2 positionXZ){
  vec2 rel=(positionXZ-stormAxis.zw)*stormTiming.w;
  float side=dot(rel,vec2(-stormAxis.y,stormAxis.x));
  float localPhase=stormTiming.x-dot(rel,stormAxis.xy)
    +.61*sin(side*.68+stormTiming.z)+.24*sin(side*2.08-stormTiming.z);
  return vec2(localPhase,side);
}
float stormRain(vec2 positionXZ){
  float age=stormCell(positionXZ).x;
  return smoothstep(9.,11.8,age)-smoothstep(18.1,22.4,age);
}
`;

// Fraction of plant height in XZ. Evaluate at the trunk and weight the
// result with a squared height fraction so the roots stay fixed.
export const stormBendGLSL=stormFieldGLSL+/*glsl*/`
vec2 stormBend(vec2 stem){
  if(stormTiming.y<=0.)return vec2(0.);
  vec2 cell=stormCell(stem);
  float t=cell.x;
  float gust=smoothstep(3.1,5.,t)-smoothstep(5.6,7.45,t);
  float blast=smoothstep(8.35,10.7,t)-smoothstep(19.5,23.,t);
  float curl=sin(t*2.38+cell.y*1.41+stormTiming.z)+.46*sin(t*4.8-cell.y*3.1);
  float shove=.125*gust+blast*(.122+.045*curl);
  vec2 side=vec2(-stormAxis.y,stormAxis.x);
  return stormTiming.y*shove*(stormAxis.xy+side*.37*sin(t*1.51-cell.y*2.2+stormTiming.z));
}`;
