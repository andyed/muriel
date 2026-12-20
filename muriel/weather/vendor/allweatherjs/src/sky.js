import {Vector2,Vector3,Vector4,Color} from 'three';
import {writeStormUniforms} from './storm-front.js';
import {prepareSky,prepareAtmosphere,checkFields,checkAtmosphere} from './prepare.js';
import {createVolumeSky} from './clouds/sky.js';
export {shadowLookup,airShafts} from './clouds/sunbeams.js';

const vector=()=>({value:new Vector3()});
const colour=()=>({value:new Color()});
const scalar=()=>({value:0});
const perspective=camera=>camera?.isPerspectiveCamera&&!camera.isArrayCamera;
function checkQuality(preset){
  if(!['low','medium','high'].includes(preset))throw new RangeError('Unknown sky quality: '+preset);
}

function skyInputs(){
  return {
    cloud:scalar(),clock:scalar(),sunset:scalar(),night:scalar(),haze:scalar(),
    charge:scalar(),bow:scalar(),airTravel:scalar(),groundWind:{value:new Vector2()},
    discharge:{value:new Vector4(0,0,0,0)},
    strata:{value:new Vector4(0,0,0,0)},aloft:{value:new Vector4(1,0,0,0)},
    midCover:scalar(),
    drySlot:{value:new Vector4(0,0,0,0)},showerCell:{value:new Vector4(0,0,0,0)},
    vortexDisc:{value:new Vector4(0,0,0,0)},vortexTurn:{value:new Vector4(0,0,0,0)},
    stormAxis:{value:new Vector4(0,0,0,0)},stormTiming:{value:new Vector4(0,0,0,0)},
    horizonColor:colour(),airSun:colour(),
    solarDir:vector(),sunDir:vector(),flow:vector(),flashPoint:vector()
  };
}

// A host can supply its own rig. All colours are linear-sRGB, directions
// point toward the source, and the world axes never follow the camera.
function moveCell(target,shape,dx,dz){
  if(shape)target.set(shape.x-dx,shape.z-dz,shape.across,shape.along);
  else target.set(0,0,0,0);
}
function transfer(u,s,c){
  if(c){
    u.strata.value.set(c.development,c.streets,c.shelf,320/c.spacing);
    const cover=Math.min(1,s.clouds/.15);
    u.aloft.value.set(c.axisX,c.axisZ,c.cirrus*cover,c.ripples*cover);
    u.midCover.value=c.stratus*cover;
    const dx=s.flow.x-c.originX,dz=s.flow.z-c.originZ;
    moveCell(u.drySlot.value,c.opening,dx,dz);
    moveCell(u.showerCell.value,c.shower,dx,dz);
  }else if(u.strata.value.w){
    u.strata.value.set(0,0,0,0);
    u.aloft.value.set(1,0,0,0);
    u.midCover.value=0;
    u.drySlot.value.set(0,0,0,0);
    u.showerCell.value.set(0,0,0,0);
  }
  u.sunDir.value.copy(s.night>.7?s.moon:s.sun);
  u.solarDir.value.copy(s.sun);
  u.moonDir.value.copy(s.moon);
  u.lightMix.value.set(s.daylight,s.moonlight);
  u.horizonColor.value.copy(s.horizon);
  u.airSun.value.copy(s.tint);
  u.clock.value=s.time;
  u.night.value=s.night;
  u.sunset.value=s.sunset;
  u.haze.value=s.fog;
  u.cloud.value=s.clouds;
  u.clearDay.value=Math.max(0,1-s.clouds*1.9);
  u.rainFront.value=s.front;
  u.rainfall.value=s.rain;
  u.snowfall.value=s.snow;
  u.airSpeed.value=s.speed*.2;
  u.airTravel.value=s.airTravel;
  u.flow.value.copy(s.flow);
  u.groundWind.value.set(s.windX,s.windZ);
  writeStormUniforms(s.passage,u.stormAxis.value,u.stormTiming.value);
  const v=s.vortex;
  u.vortexDisc.value.set(v?.x??0,v?.z??0,v?.radius??0,v?.weight??0);
  u.vortexTurn.value.set(v?.time??0,v?.rate??0,0,0);
  u.charge.value=s.charge;
  u.bow.value=(s.rainbow??0)*(s.sunlight??0);
  const hit=s.strike;
  const source=hit?.source??s.flash;
  u.flashPoint.value.set(hit?.cloudX??source.x,source.y,hit?.cloudZ??source.z);
  u.discharge.value.set(hit?.returnStroke??0,hit?.impact??0,hit?.afterglow??0,hit?.age??0);
}

export async function createWeatherSky({scene,renderer,camera,quality='medium',fields,atmosphere=false}={}){
  if(!scene?.isScene||!perspective(camera)||!(renderer?.isWebGLRenderer||renderer?.isWebGPURenderer)){
    throw new TypeError('Expected a Scene, PerspectiveCamera and a Three.js renderer');
  }
  checkQuality(quality);
  let backend=null;
  if(renderer.isWebGPURenderer){
    await renderer.init();
    if(!renderer.backend.isWebGPUBackend)throw new Error('Use WebGLRenderer when native WebGPU is unavailable');
    const {createSkyBackend}=await import('./gpu/index.js');
    backend=await createSkyBackend(renderer);
  }else if(!renderer.extensions.has('EXT_color_buffer_float')){
    throw new Error('The sky needs renderable half-float textures');
  }
  fields??=await prepareSky();
  checkFields(fields);
  const tables=atmosphere?atmosphere===true?await prepareAtmosphere():atmosphere:null;
  if(tables)checkAtmosphere(tables);
  let rig=createVolumeSky(scene,camera,renderer,skyInputs(),fields,backend,tables);
  let finalStats,formation=null;
  return {
    sky:rig.sky,
    shadowUniforms:rig.shadow.uniforms,
    reflection:rig.reflection,
    airUniforms:rig.air?.host??null,
    invalidateHistory(options){rig?.invalidateHistory(options?.releaseTargets===true)},
    stats(){return rig?rig.stats():finalStats},
    setCamera(next){
      if(!rig)throw new Error('Sky already disposed');
      if(!perspective(next))throw new TypeError('Expected a PerspectiveCamera');
      rig.setCamera(next);
    },
    update(state,preset=quality){
      if(!rig)throw new Error('Sky already disposed');
      checkQuality(preset);
      const current=state.passage?null:state.cloudscape??null;
      if(current!==formation){
        rig.invalidateHistory();
        formation=current;
      }
      transfer(rig.uniforms,state,current);
      rig.render(preset);
    },
    dispose(){
      if(!rig)return;
      // Retain counters without retaining the renderer, offscreen scenes
      // or the complete set of noise volumes through method closures.
      finalStats=rig.stats();
      const current=rig;
      rig=null;
      current.dispose();
    }
  };
}
