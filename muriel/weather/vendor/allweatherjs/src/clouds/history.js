import * as T from 'three';

// Only the atmospheric colour is accumulated, before buildings and foliage
// have been drawn. Depth is the extinction-weighted hit distance along the
// ray. A clear pixel is effectively at infinity, so its reprojection follows
// the camera rotation without inheriting the movement of a near cloud.
export const resolveShader=/*glsl*/`
precision highp float;
varying vec2 uvSky;
uniform sampler2D presentFrame,previousFrame;
uniform mat3 toPrevious,previousBasis;
uniform int scaledView;
uniform vec3 moved;
uniform vec2 oldLens,pixelSize,offset,scale;
uniform vec4 oldOffset;
uniform float retention;
vec4 tap(vec2 p){
  return texture2D(presentFrame,scale*clamp(p,pixelSize*.5,1.-pixelSize*.5));
}
void main(){
  vec2 p=uvSky-offset*pixelSize;
  vec4 now=tap(p);
  vec2 ds=pixelSize*.5;
  vec3 a=tap(p+vec2(ds.x,ds.y)).rgb;
  vec3 b=tap(p+vec2(-ds.x,ds.y)).rgb;
  vec3 c=tap(p-vec2(ds.x,ds.y)).rgb;
  vec3 d=tap(p-vec2(-ds.x,ds.y)).rgb;
  vec3 mean=(a+b+c+d)*.25;
  if(retention<=0.){
    gl_FragColor=vec4(mix(now.rgb,mean,.38),now.a);
    return;
  }
  vec3 low=min(min(a,b),min(c,d));
  vec3 high=max(max(a,b),max(c,d));
  // The lens transform carries rotation exactly. Translation is correct
  // at the measured cloud depth and tends to zero against clear sky.
  vec3 ray=normalize(toPrevious*vec3(uvSky*2.-1.,-1.));
  // Extinction distance is in world metres, even under a scaled rig.
  if(scaledView!=0)ray/=length(previousBasis*ray);
  vec3 prev=ray*now.a+moved;
  vec2 q=.5+(oldLens*prev.xy+oldOffset.zw*prev.yx)/max(.01,-prev.z)-oldOffset.xy;
  vec2 margin=min(q,1.-q);
  if(prev.z>=0.||min(margin.x,margin.y)<=0.){
    gl_FragColor=now;
    return;
  }
  vec4 history=texture2D(previousFrame,q);
  vec3 span=high-low;
  vec3 guard=span*.43+.056*mean+.009;
  vec3 limited=clamp(history.rgb,low-guard,high+guard);
  vec2 local=fract(p/pixelSize)-.5;
  float contribution=1.-smoothstep(.0,.62,dot(local,local));
  float miss=length(limited-history.rgb)/(length(mean)+.14);
  float reuse=retention-.167*contribution;
  reuse*=1.-.81*smoothstep(.031,.28,miss);
  // Very bright sources such as the small solar disc do not follow the wind.
  reuse*=1.-.75*smoothstep(1.7,5.1,max(now.r,history.r));
  // Accumulate extinction depth as well. A faint edge must not
  // reveal a star for a single subpixel sample.
  float depth=mix(now.a,history.a,clamp(reuse,0.,.77));
  gl_FragColor=vec4(mix(now.rgb,limited,reuse),depth);
}`;

export function createSkyHistory(){
  const view=new T.Matrix4(),oldView=new T.Matrix4(),world=new T.Matrix4();
  let charge=0,bow=0,scaled=false;
  const projection=new T.Matrix4(),horizon=new T.Color(),sun=new T.Vector3(),eye=new T.Vector3(),wind=new T.Vector3();
  const prevLens=new T.Vector2(),oldForward=new T.Vector3(),forward=new T.Vector3();
  const prevOffset=new T.Vector4(0,0,0,0);
  const weights=new T.Vector2(),groundWind=new T.Vector2();
  const timing=new T.Vector4(0,0,0,0),axis=new T.Vector4(0,0,0,0),disc=new T.Vector4(0,0,0,0),spin=new T.Vector4(0,0,0,0);
  const toPrevious=new T.Matrix3(),moved=new T.Vector3(),turn=new T.Matrix3();
  const samples=[[-.25,.25],[.25,-.25],[-.25,-.25],[.25,.25]];
  const resolve={
    presentFrame:{value:null},previousFrame:{value:null},
    toPrevious:{value:toPrevious},oldLens:{value:prevLens},oldOffset:{value:prevOffset},moved:{value:moved},
    previousBasis:{value:new T.Matrix3()},scaledView:{value:0},
    retention:{value:0},scale:{value:new T.Vector2(1,1)},
  };
  const stats={first:0,reused:0,stationary:0,traced:[0,0]};
  let time=-1,phase=0,mode=-1,noise,weather,cover,mist,night,evening,rain,snow,front,speed,previousKey;
  function prepare(camera,u,width,height,key){
    const same=previousKey===key&&noise===u.cloudNoise.value&&weather===u.weatherFieldMap.value&&mode===u.mode.value;
    const shear=u.showerCell?.value.z>0?groundWind.distanceTo(u.groundWind.value):0;
    const dt=u.clock.value-time;
    const change=same?Math.max(
      sun.distanceTo(u.sunDir.value),weights.distanceTo(u.lightMix.value),Math.abs(u.cloud.value-cover),
      Math.abs(u.night.value-night),Math.abs(u.sunset.value-evening),Math.abs(u.haze.value-mist),
      Math.abs((u.charge?.value??0)-charge)*.8,Math.abs(u.rainfall.value-rain),Math.abs(u.snowfall.value-snow),
      Math.abs((u.bow?.value??0)-bow),
      Math.abs(u.rainFront.value-front),Math.abs(u.airSpeed.value-speed)*.25,shear*.15
    ):Infinity;
    const lens=camera.projectionMatrix.elements,old=projection.elements;
    // Clip distances and the GL/GPU depth convention do not change sky
    // rays. A changed focal length, shift or skew does.
    const shift=Math.max(Math.abs(lens[8]-old[8]),Math.abs(lens[9]-old[9]),
      Math.abs(lens[1]-old[1]),Math.abs(lens[4]-old[4]));
    if(same&&dt===0&&change===0&&(!u.stormTiming||timing.equals(u.stormTiming.value)&&axis.equals(u.stormAxis.value))&&
       (!u.vortexDisc||disc.equals(u.vortexDisc.value)&&spin.equals(u.vortexTurn.value))&&
       wind.equals(u.flow.value)&&horizon.equals(u.horizonColor.value)&&
       camera.matrixWorld.equals(world)&&shift<1.e-12&&
       Math.abs(lens[0]-old[0])<1.e-12&&Math.abs(lens[5]-old[5])<1.e-12){
      stats.stationary++;return 'hold';
    }
    forward.setFromMatrixColumn(camera.matrixWorld,2);
    if(camera.scaled)forward.normalize();
    const valid=same&&mode===0&&dt>0&&dt<.19&&change<.058&&wind.distanceToSquared(u.flow.value)<9&&
      eye.distanceToSquared(u.origin.value)<36&&forward.dot(oldForward)>.925&&
      shift<.25&&Math.abs(lens[5]/old[5]-1)<.13&&Math.abs(lens[0]/old[0]-1)<.13;
    if(valid){
      turn.setFromMatrix4(oldView);
      view.multiplyMatrices(oldView,camera.matrixWorld);
      toPrevious.setFromMatrix4(view);
      if(camera.asymmetric)toPrevious.multiply(camera.rayBasis);
      const e=toPrevious.elements;
      for(let j=0;j<3;j++){e[j]/=lens[0];e[3+j]/=lens[5]}
      prevLens.set(old[0]*.5,old[5]*.5);
      prevOffset.set(old[8]*.5,old[9]*.5,old[4]*.5,old[1]*.5);
      resolve.scaledView.value=scaled?1:0;
      if(scaled)resolve.previousBasis.value.setFromMatrix4(world);
      moved.copy(u.origin.value).sub(eye).add(u.flow.value).sub(wind).applyMatrix3(turn);
      resolve.retention.value=Math.max(.56,.928-change*3.1-dt*.43);
      u.offset.value.fromArray(samples[phase%4]);
      phase++;
      u.jitter.value=(phase*.61803398875)%1;
      stats.reused++;
    }else{
      phase=0;
      resolve.retention.value=0;
      u.offset.value.set(0,0);
      u.jitter.value=0;
      stats.first++;
    }
    const w=valid?Math.ceil(width*.5):width,h=valid?Math.ceil(height*.5):height;
    u.pixelSize.value.set(1/w,1/h);resolve.scale.value.set(w/width,h/height);
    stats.traced[0]=w;stats.traced[1]=h;
    return valid?'motion':'first';
  }
  function save(camera,u,key){
    eye.copy(u.origin.value);sun.copy(u.sunDir.value);wind.copy(u.flow.value);
    weights.copy(u.lightMix.value);
    if(u.groundWind)groundWind.copy(u.groundWind.value);
    oldView.copy(camera.matrixWorldInverse);
    oldForward.copy(forward);
    scaled=camera.scaled;
    world.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);
    horizon.copy(u.horizonColor.value);
    charge=u.charge?.value??0;
    bow=u.bow?.value??0;
    if(u.vortexDisc){disc.copy(u.vortexDisc.value);spin.copy(u.vortexTurn.value)}
    if(u.stormTiming){timing.copy(u.stormTiming.value);axis.copy(u.stormAxis.value)}
    time=u.clock.value;mode=u.mode.value;noise=u.cloudNoise.value;weather=u.weatherFieldMap.value;
    cover=u.cloud.value;mist=u.haze.value;night=u.night.value;evening=u.sunset.value;
    rain=u.rainfall.value;snow=u.snowfall.value;
    front=u.rainFront.value;speed=u.airSpeed.value;
    previousKey=key;
  }
  return {resolve,stats,prepare,save,invalidate:()=>{previousKey=undefined}};
}
