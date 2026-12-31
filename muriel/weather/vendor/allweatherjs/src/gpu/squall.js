import {NodeMaterial} from 'three/webgpu';
import {
  attribute,instanceIndex,uniform,varying,uv,wgslFn,vec4,cameraProjectionMatrix,cameraViewMatrix
} from 'three/tsl';
import {assembleSkyShader} from './assemble.js';

// Reuse both GLSL functions on the GPU path. The vertex result carries
// an opacity alongside its world position, interpolated into the fragment.
export function gpuSpray(u,flight,paint){
  const material=new NodeMaterial();
  // Like the WebGL material, without scene fog.
  material.fog=false;
  function stage(source,name,inputs){
    const {wgsl,controls}=assembleSkyShader('varying vec2 uvSky;\n'+source,name);
    return wgslFn(wgsl)(uv(),...controls.map(({name,type})=>inputs[name]??uniform(u[name].value,type)));
  }
  const position=stage(flight+`
    uniform vec4 grain;
    uniform float particle;
    void main(){gl_FragColor=positionInAir(grain,uvSky,particle);}
  `,'airborne',{grain:attribute('grain','vec4'),particle:instanceIndex.toFloat()});
  material.vertexNode=cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(position.xyz,1));
  material.fragmentNode=stage(paint+`
    uniform float airAlpha;
    void main(){gl_FragColor=paintAir(uvSky,airAlpha);}
  `,'airborneColour',{airAlpha:varying(position.w)});
  return material;
}
