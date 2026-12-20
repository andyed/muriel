import * as T from 'three';
import {volumeUniforms,cloudShape,layeredShape} from './density.js';
import {createCloudPass} from './march.js';
import {sunlightInAir} from './light.js';
import {bakeRain} from './curtain.js';

// One orthographic opacity map looking along the sunlight. The map is
// independent of the view direction. A hill, a tree and an air sample
// along the same sun ray receive the same occlusion.
const halfWidth=1344;
const inverse=1/(2*halfWidth);

const shadowFragment=layered=>/*glsl*/`
precision highp float;
varying vec2 uvSky;
uniform vec3 sunAcross,sunVertical;
uniform int shadeTaps;
${volumeUniforms}
${layered?layeredShape:cloudShape}
${bakeRain(layered)}
void main(){
  vec2 uv=(uvSky-.5)*${2*halfWidth}.;
  vec3 plane=sunAcross*uv.x+sunVertical*uv.y;
  // The axis is the sunlight direction, so the linear term in the shell
  // intersection is constant across the whole map.
  float r=airRadius+heightASL;
  float b=dot(sunDir,skyAxis)*r;
  float d=b*b-dot(plane,plane)-2.*r*dot(skyAxis,plane);
  float nearD=d-(heightASL-baseHeight)*(r+airRadius+baseHeight);
  float farD=d-(heightASL-topHeight)*(r+airRadius+topHeight);
  vec2 rainPath=rainAlongGround(uvSky-.5);
  if(farD<=0.){gl_FragColor=vec4(0.,0.,rainPath);return;}
  float entry=sqrt(max(nearD,0.))-b;
  float stride=(sqrt(farD)-b-entry)/float(shadeTaps);
  float thick=0.;
  float extinction=cloudExtinction();
  float t=entry+.5*stride;
  for(int i=0;i<32;i++){
    if(i>=shadeTaps||thick>5.)break;
    float rise=sqrt((airRadius+baseHeight)*(airRadius+baseHeight)+(b+t)*(b+t)-nearD);
    float h=(rise-airRadius-baseHeight)/layerDepth;
    vec3 p=origin+plane+sunDir*t;
    float rho=cloudDensity(p,h,.62,true);
    thick+=rho*stride*extinction;
    t+=stride;
  }
  gl_FragColor=vec4(1.-exp(-thick),0.,rainPath);
}`;

export function createCloudShadow(uniforms,{makePass,target:makeTarget}){
  const target=makeTarget({
    depthBuffer:false,stencilBuffer:false,generateMipmaps:true,
    format:T.RGBAFormat,minFilter:T.LinearMipmapLinearFilter
  });
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const across=new T.Vector3(),vertical=new T.Vector3(),centre=new T.Vector3();
  const sun=new T.Vector3(),lastFlow=new T.Vector3(),groundWind=new T.Vector2();
  const timing=new T.Vector4(0,0,0,0),axis=new T.Vector4(0,0,0,0),disc=new T.Vector4(0,0,0,0);
  const shared={
    cloudShadeMap:{value:target.texture},
    cloudAxisU:{value:new T.Vector3()},cloudAxisV:{value:new T.Vector3()},
    cloudCentre:{value:centre},cloudStrength:{value:0},
    cloudAir:{value:new T.Color()},cloudPath:{value:0},
  };
  const shadeTaps={value:16};
  const screen=createCloudPass(scene,makePass,
    {...uniforms,sunAcross:{value:across},sunVertical:{value:vertical},shadeTaps},shadowFragment,'shadow');
  let frames=0,writes=0,cover=0,lastSnow=0,lastFront=0,lastSunset=0,lastTime=-1,previousNoise=null,previousWeather=null;
  return {
    uniforms:shared,
    invalidate(){previousNoise=null},
    release(){target.dispose();previousNoise=null},
    draw(renderer,quality){
      const size=quality==='high'?384:quality==='low'?144:256;
      const {origin,sunDir,skyAxis,cloud,flow,clock,snowfall,night,rainFront}=uniforms;
      frames++;
      const weights=uniforms.lightMix.value;
      shared.cloudStrength.value=(1-night.value)*weights.x*(.765+.099*cloud.value)+night.value*weights.y*.46;
      const warm=uniforms.sunset.value;
      const energy=weights.x*(1-night.value)*(1-.96*uniforms.rainfall.value)*(1-.65*snowfall.value)*
        (1-uniforms.haze.value)*(1-.61*T.MathUtils.smoothstep(cloud.value,.55,.95));
      sunlightInAir(shared.cloudAir.value,warm,energy);
      shared.cloudPath.value=0;
      if(uniforms.strata.value.w){
        const opening=uniforms.drySlot.value.z>0;
        const bank=uniforms.strata.value.z*T.MathUtils.smoothstep(cloud.value,.42,.71);
        const strength=opening?(.23+4.22*bank*bank)*(1-.967*warm*warm):.21;
        shared.cloudPath.value=.00089+.001*uniforms.haze.value;
        shared.cloudAir.value.setRGB(1,.895-.215*warm,.53-.34*warm)
          .multiplyScalar(strength*energy*Math.exp(-2.36*uniforms.midCover.value));
      }
      if(uniforms.stormTiming?.value.y>0){
        const t=uniforms.stormTiming.value.x;
        const opening=T.MathUtils.smoothstep(t,20,22.5)-T.MathUtils.smoothstep(t,24,28);
        shared.cloudAir.value.multiplyScalar(1+1.9*opening);
      }
      if(writes&&target.width===size&&previousNoise===uniforms.cloudNoise.value&&previousWeather===uniforms.weatherFieldMap.value&&
        (uniforms.showerCell.value.z<=0||groundWind.distanceToSquared(uniforms.groundWind.value)<.0004)&&
        (!uniforms.vortexDisc||Math.hypot(disc.x-uniforms.vortexDisc.value.x,disc.y-uniforms.vortexDisc.value.y,disc.z-uniforms.vortexDisc.value.z)<6&&
          Math.abs(disc.w-uniforms.vortexDisc.value.w)<.02)&&
        (!uniforms.stormTiming||timing.equals(uniforms.stormTiming.value)&&axis.equals(uniforms.stormAxis.value))&&
        Math.abs(rainFront.value-lastFront)<.009&&
        Math.abs(cloud.value-cover)<.006&&Math.abs(lastSnow-snowfall.value)<.02&&Math.abs(lastSunset-warm)<.009&&
        sun.distanceToSquared(sunDir.value)<.000003&&lastFlow.distanceToSquared(flow.value)<.52&&
        centre.distanceToSquared(origin.value)<.56&&Math.abs(clock.value-lastTime)<.185)return;
      lastSunset=warm;
      groundWind.copy(uniforms.groundWind.value);
      if(uniforms.vortexDisc)disc.copy(uniforms.vortexDisc.value);
      if(uniforms.stormTiming){timing.copy(uniforms.stormTiming.value);axis.copy(uniforms.stormAxis.value)}
      centre.copy(origin.value);
      sun.copy(sunDir.value);
      across.crossVectors(skyAxis.value,sun);
      if(across.lengthSq()<1.e-6){
        across.set(Math.abs(sun.x)<.75?1:0,0,Math.abs(sun.x)<.75?0:1).projectOnPlane(sun);
      }
      across.normalize();vertical.crossVectors(sun,across).normalize();
      shared.cloudAxisU.value.copy(across).multiplyScalar(inverse);
      shared.cloudAxisV.value.copy(vertical).multiplyScalar(inverse);
      // A low sun crosses a much longer diagonal inside the bank.
      const diagonal=1-T.MathUtils.smoothstep(Math.abs(sun.dot(skyAxis.value)),.07,.42);
      shadeTaps.value=quality==='high'?26+Math.round(6*diagonal)
        :quality==='low'?10+Math.round(4*diagonal):17+Math.round(10*diagonal);
      lastFlow.copy(flow.value);cover=cloud.value;lastTime=clock.value;lastSnow=snowfall.value;lastFront=rainFront.value;
      target.setSize(size,size);
      screen.select(uniforms.strata.value.w>0);
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      writes++;
      previousNoise=uniforms.cloudNoise.value;
      previousWeather=uniforms.weatherFieldMap.value;
    },
    stats:()=>({width:target.width,taps:shadeTaps.value,frames,writes}),
    dispose(){screen.dispose();target.dispose()}
  };
}
