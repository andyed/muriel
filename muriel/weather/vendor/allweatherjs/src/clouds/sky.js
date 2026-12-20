import * as T from 'three';
import {prepareVolumeGL} from '../gpu/volume.js';
import {prepareCloudTexture} from './field.js';
import {quadShader,traceClouds,makeCloudTrace,createCloudPass} from './march.js';
import {createAirVolume} from './atmosphere.js';
import {airExposure} from '../weather/atmosphere.js';
import {createCloudShadow} from './shadows.js';
import {createSkyHistory,resolveShader} from './history.js';
import {createSkyLens,skyScreen,skyDisplay} from './lens.js';


const settings={
  low:{height:216,steps:24,lights:3},
  medium:{height:432,steps:48,lights:5},
  high:{height:768,steps:76,lights:6},
};

export function webglPass(uniforms,fragmentShader,vertexShader=quadShader){
  const material=new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms,vertexShader,fragmentShader});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  return quad;
}
export const webglTarget=options=>new T.WebGLRenderTarget(1,1,options);

// In WebGL, setRenderTarget restores a target's own rectangles, losing
// overrides set afterwards with setViewport and setScissor. Renderer getters
// return the logical canvas values. Inspect actual scissor state only when
// the two possible rectangles differ. No attachment is read back.
function rasterState(renderer){
  const viewport=new T.Vector4(),scissor=new T.Vector4(),device=new T.Vector4(),actual=new T.Vector4();
  let overrideView,overrideClip,overrideTest,test;
  function save(target){
    overrideView=overrideClip=overrideTest=false;
    test=renderer.getScissorTest?.()??false;
    if(!renderer.isWebGLRenderer){
      if(test)renderer.setScissorTest(false);
      return;
    }
    const ratio=renderer.getPixelRatio();
    renderer.getViewport(viewport);
    renderer.getCurrentViewport(actual);
    overrideView=!actual.equals(target?.viewport??device.copy(viewport).multiplyScalar(ratio).floor());
    renderer.getScissor(scissor);
    device.copy(scissor).multiplyScalar(ratio);
    const expected=target?.scissor??actual.copy(device).floor();
    if(!device.round().equals(expected)){
      const gl=renderer.getContext();
      overrideClip=!device.fromArray(gl.getParameter(gl.SCISSOR_BOX)).equals(expected);
    }
    if(target&&test!==target.scissorTest){
      const gl=renderer.getContext();
      overrideTest=gl.isEnabled(gl.SCISSOR_TEST)===test;
    }
  }
  function restore(){
    if(overrideView)renderer.setViewport(viewport);
    if(overrideClip)renderer.setScissor(scissor);
    if(overrideTest||(!renderer.isWebGLRenderer&&test))renderer.setScissorTest(test);
  }
  return {save,restore};
}

export function createVolumeSky(scene,camera,renderer,shared,fields,backend=null,tables=null){
  const makePass=backend?.makePass??webglPass;
  const target=()=> (backend?.target??webglTarget)({
    type:T.HalfFloatType,depthBuffer:false,stencilBuffer:false
  });
  const field=prepareCloudTexture(fields);
  if(!backend)prepareVolumeGL(renderer,field.volume.value);
  const uniforms={
    clearDay:{value:0},rainfall:{value:0},snowfall:{value:0},rainFront:{value:0},airSpeed:{value:1},
    solarDir:shared.sunDir,moonDir:{value:new T.Vector3(.45,.65,-.5).normalize()},
    lightMix:{value:new T.Vector2(1,0)},
    ...shared,
    weatherFieldMap:{value:field.coverage},cloudNoise:field.volume,daylightAir:field.daylight,
    origin:{value:new T.Vector3()},skyAxis:{value:new T.Vector3()},
    heightASL:{value:0},
    updraft:{value:new T.Vector3()},
    cameraBasis:{value:new T.Matrix4()},aspect:{value:1},tanFov:{value:1},
    steps:{value:0},sampleBudget:{value:1},lightSteps:{value:0},mode:{value:0},
    jitter:{value:0},pixelSize:{value:new T.Vector2()},offset:{value:new T.Vector2()},
  };
  const shadow=createCloudShadow(uniforms,{makePass,target:backend?.target??webglTarget});
  Object.assign(uniforms,shadow.uniforms);
  const air=tables&&createAirVolume(tables,{makePass,target:backend?.target??webglTarget,uniforms,vertex:quadShader});
  if(air)Object.assign(uniforms,air.uniforms);
  const raw=target(),passScene=new T.Scene(),passCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const trace=createCloudPass(passScene,makePass,uniforms,
    layered=>!layered&&!air?traceClouds:makeCloudTrace({atmosphere:!!air,layered}),air?'traceAir':'trace');
  const history=createSkyHistory(),resolveScene=new T.Scene();
  const resolve=makePass({...history.resolve,pixelSize:uniforms.pixelSize,offset:uniforms.offset},resolveShader,quadShader,'resolve');
  resolveScene.add(resolve);
  let latest=target(),next=target();
  history.resolve.presentFrame.value=raw.texture;
  const lens=createSkyLens();
  const reflection={skyTexture:{value:raw.texture},toSky:lens.projection,waterHorizon:uniforms.horizonColor};
  const display=makePass({...reflection,toSky:lens.screen,skyToWorld:lens.skyToWorld,correctView:lens.correctView,
    aspect:uniforms.aspect,tanFov:uniforms.tanFov,horizonColor:uniforms.horizonColor,
    night:uniforms.night,haze:uniforms.haze,mode:uniforms.mode,skyAxis:uniforms.skyAxis},skyDisplay,skyScreen,'display');
  display.name='AllWeatherJS · Sky';
  display.renderOrder=1000;
  display.material.depthTest=true;
  display.raycast=()=>{};
  scene.add(display);
  const raster=rasterState(renderer);
  const invalidate=()=>{history.invalidate();shadow.invalidate();air?.invalidate()};
  const canvas=backend?null:renderer.domElement;
  canvas?.addEventListener('webglcontextrestored',invalidate);

  return {
    uniforms,sky:display,shadow,reflection,air,
    invalidateHistory(releaseTargets=false){
      invalidate();
      // On scene teardown, also drop the old draw bindings to the shared
      // shadow and reflection maps. Both are refilled on the next update.
      if(releaseTargets){
        shadow.release();air?.release();
        latest.dispose();next.dispose();
      }
    },
    setCamera(nextCamera){
      if(camera===nextCamera)return;
      camera=nextCamera;
      invalidate();
    },
    render(quality='medium'){
      const p=settings[quality]??settings.medium;
      const max=backend?.maxTextureSize??renderer.capabilities.maxTextureSize;
      camera.updateWorldMatrix(true,false);
      uniforms.origin.value.setFromMatrixPosition(camera.matrixWorld);
      uniforms.skyAxis.value.set(0,1,0);
      uniforms.heightASL.value=uniforms.origin.value.y;
      if(air)air.uniforms.airGain.value=airExposure(tables,uniforms.solarDir.value.y);
      const skyCamera=lens.aim(camera,uniforms);
      // setViewOffset keeps camera.aspect at the full image's aspect ratio.
      const ratio=uniforms.aspect.value;
      const aspect=Math.abs(camera.aspect-ratio)<1.e-10?camera.aspect:ratio;
      const height=Math.max(1,Math.floor(Math.min(p.height*Math.min(1,Math.sqrt(2.4/aspect)),max/aspect)));
      const width=Math.min(max,Math.max(1,Math.round(height*aspect)));
      const advection=uniforms.airTravel.value;
      uniforms.updraft.value.set(76*Math.sin(advection*.013),
        48*Math.sin(advection*.017),-59*Math.sin(advection*.021));
      const key=height*65536+width;
      const draw=history.prepare(skyCamera,uniforms,width,height,key);
      if(draw==='hold')return;
      raw.setSize(width,height);latest.setSize(width,height);next.setSize(width,height);
      raw.viewport.set(0,0,...history.stats.traced);
      uniforms.steps.value=draw==='first'?Math.round(p.steps*1.5):p.steps;
      uniforms.sampleBudget.value=p.steps;
      uniforms.lightSteps.value=p.lights;
      history.resolve.previousFrame.value=draw==='first'?null:latest.texture;
      const old=renderer.getRenderTarget(),oldFace=renderer.getActiveCubeFace(),oldMip=renderer.getActiveMipmapLevel();
      const xr=renderer.xr.enabled,mrt=renderer.getMRT?.();
      raster.save(old);
      renderer.xr.enabled=false;
      try{
        if(mrt)renderer.setMRT(null);
        shadow.draw(renderer,quality);
        air?.draw(renderer,camera);
        trace.select(uniforms.strata.value.w>0);
        renderer.setRenderTarget(raw);
        renderer.render(passScene,passCamera);
        renderer.setRenderTarget(next);
        renderer.render(resolveScene,passCamera);
        [latest,next]=[next,latest];
        reflection.skyTexture.value=latest.texture;
        history.save(skyCamera,uniforms,key);
      }catch(error){
        // Resizing or partially rendering a target can discard the last
        // good image even when the host resumes with its previous view.
        invalidate();
        throw error;
      }finally{
        renderer.xr.enabled=xr;
        if(mrt)renderer.setMRT(mrt);
        renderer.setRenderTarget(old,oldFace,oldMip);
        raster.restore();
      }
    },
    stats:()=>({
      cloudTarget:[raw.width,raw.height],primarySteps:uniforms.steps.value,
      lightSamples:uniforms.lightSteps.value,layers:uniforms.strata.value.w?3:2,
      integration:uniforms.strata.value.w?'world-space cloud bank, altocumulus and cirrus':
        'world-space volumetric cumulus and high cirrus',
      noiseResolution:field.volume.value?.image.width,shadow:shadow.stats(),history:history.stats,
    }),
    dispose(){
      canvas?.removeEventListener('webglcontextrestored',invalidate);
      display.removeFromParent();
      camera=null;
      trace.dispose();
      for(const quad of [resolve,display]){quad.geometry.dispose();quad.material.dispose()}
      raw.dispose();latest.dispose();next.dispose();shadow.dispose();air?.dispose();field.dispose();
    }
  };
}
