import * as T from 'three';
import {cloudBase} from './density.js';

// The shore and the sky share a single HDR view. When the rider looks
// down, aim that view above the horizon by the same angle. A reflection
// then falls inside the texture, even with no visible sky on the screen.
// This only changes the sampling frame. The camera, solar direction and
// world-space volume do not move, and there is no second cloud pass.
export function createSkyLens(){
  const view={
    matrixWorld:new T.Matrix4(),matrixWorldInverse:new T.Matrix4(),projectionMatrix:new T.Matrix4(),
    rayBasis:new T.Matrix3(),asymmetric:false,scaled:false,
  };
  const transform=new T.Matrix3(),basis=new T.Matrix4(),axis=new T.Vector3();
  const rotation=new T.Matrix3(),diagonal=new T.Matrix3(),vertical=new T.Vector3();
  const projection={value:new T.Matrix3()};
  const screen={value:new T.Matrix3()},skyToWorld={value:new T.Matrix3()},correctView={value:0};
  function aim(camera,u){
    view.projectionMatrix.copy(camera.projectionMatrix);
    const lens=view.projectionMatrix.elements;
    const fx=lens[0],fy=lens[5],skewX=lens[4],skewY=lens[1],ox=lens[8],oy=lens[9];
    if(!Number.isFinite(fx+fy+ox+oy+skewX+skewY)||fx<=0||fy<=0||fx*fy<=skewX*skewY){
      throw new RangeError('Expected a finite perspective projection');
    }
    // Three removes inherited camera scale from its view matrix. Keep the
    // original rigid transform for ordinary cameras and recover Three's
    // actual viewing transform for cameras under scaled parents.
    const determinant=rotation.setFromMatrix4(camera.matrixWorld).determinant();
    if(!determinant||!Number.isFinite(determinant))throw new RangeError('Expected an invertible camera transform');
    const scaled=Math.abs(determinant-1)>1.e-10||
      Math.abs(axis.setFromMatrixColumn(camera.matrixWorld,0).lengthSq()-1)>1.e-10||
      Math.abs(axis.setFromMatrixColumn(camera.matrixWorld,1).lengthSq()-1)>1.e-10||
      Math.abs(axis.setFromMatrixColumn(camera.matrixWorld,2).lengthSq()-1)>1.e-10;
    view.scaled=scaled;
    if(scaled)view.matrixWorld.copy(camera.matrixWorldInverse).invert();
    else view.matrixWorld.copy(camera.matrixWorld);
    // The full-screen shaders generate a centred ray from the two focal
    // lengths. Undo any extra skew or principal point shift in camera space.
    const shift=view.rayBasis;
    view.asymmetric=!!(ox||oy||skewX||skewY);
    if(view.asymmetric){
      shift.set(fx,skewX,ox,skewY,fy,oy,0,0,1).invert()
        .multiply(diagonal.set(fx,0,0,0,fy,0,0,0,1));
    }else shift.identity();
    // For non-uniform parent scales the viewing transform can contain a
    // shear. Reflect in world space with its exact inverse and transpose.
    if(scaled){
      axis.copy(u.skyAxis.value).applyMatrix3(rotation.setFromMatrix4(camera.matrixWorldInverse));
      vertical.copy(u.skyAxis.value).applyMatrix3(rotation.setFromMatrix4(view.matrixWorld).transpose());
    }else{
      axis.copy(u.skyAxis.value).transformDirection(camera.matrixWorldInverse);
      vertical.copy(axis);
    }
    const {x,y,z}=axis,{x:a,y:b,z:c}=vertical;
    const reflected=c+a*shift.elements[6]+b*shift.elements[7]>0&&
      u.mode.value===0&&u.heightASL.value<cloudBase-90;
    if(reflected){
      // Reflect in the horizontal plane, then flip the second image axis
      // to keep a right-handed camera and a continuous pitch at zero.
      transform.set(
        1-2*x*a, -2*x*b, -2*x*c,
        2*y*a, 2*y*b-1, 2*y*c,
        -2*z*a, -2*z*b, 1-2*z*c
      );
      basis.setFromMatrix3(transform);
      if(scaled)basis.invert();
      else basis.transpose();
      view.matrixWorld.multiply(basis);
      // The reflected camera reverses the second image axis, including its
      // crop offset. Leave the host camera's projection untouched.
      lens[1]*=-1;lens[4]*=-1;lens[9]*=-1;
    }else transform.identity();
    view.matrixWorldInverse.copy(view.matrixWorld).invert();
    const map=projection.value.set(fx*.5,lens[4]*.5,(lens[8]-1)*.5,
      lens[1]*.5,fy*.5,(lens[9]-1)*.5,0,0,-1);
    correctView.value=scaled||view.asymmetric?1:0;
    if(correctView.value){
      skyToWorld.value.copy(map).invert().premultiply(rotation.setFromMatrix4(view.matrixWorld));
    }
    // Water already supplies a real view-space direction. The screen quad
    // supplies a centred ray and therefore needs one additional transform.
    map.multiply(transform);
    screen.value.copy(map);
    u.cameraBasis.value.copy(view.matrixWorld);
    if(view.asymmetric){
      screen.value.multiply(shift);
      if(reflected){
        const e=shift.elements;
        e[1]*=-1;e[3]*=-1;e[7]*=-1;
      }
      u.cameraBasis.value.multiply(basis.setFromMatrix3(shift));
    }
    u.aspect.value=fy/fx;
    u.tanFov.value=1/fy;
    return view;
  }
  return {projection,screen,skyToWorld,correctView,aim};
}

export const skyScreen=/*glsl*/`
 varying vec3 skyCoord;
 varying vec3 worldRay;
 uniform mat3 toSky;
 uniform float aspect,tanFov;
 void main(){
   vec3 ray=vec3(position.xy*vec2(aspect,1.)*tanFov,-1.);
   skyCoord=toSky*ray;
   worldRay=transpose(mat3(viewMatrix))*ray;
   #ifdef USE_REVERSED_DEPTH_BUFFER
     gl_Position=vec4(position.xy,0.,1.);
   #else
     gl_Position=vec4(position.xy,1.,1.);
   #endif
 }`;

export const skyDisplay=/*glsl*/`
 varying vec3 skyCoord,worldRay;
 uniform sampler2D skyTexture;
 uniform vec3 horizonColor,skyAxis;
 uniform float night,haze;
 uniform int mode;
 uniform mat3 skyToWorld;
 uniform int correctView;
 // Evaluate pin lights at the actual screen resolution, outside the
 // moving history of the clouds. Pixel footprint controls both the
 // radius and the total energy of an unresolved point.
 vec3 starlight(vec3 ray){
   vec3 grid=ray*78.;
   vec3 cell=floor(grid);
   vec3 p=fract(cell*vec3(.1031,.11369,.13787));
   p+=dot(p,p.yxz+33.33);
   vec3 seed=fract((p.xxy+p.yxx)*p.zyx);
   vec3 d=grid-cell-.26-.48*seed;
   float axial=dot(d,ray);
   float dsq=dot(d,d);
   float fall=(1.-smoothstep(.0064,.018,axial*axial))*(1.-smoothstep(.026,.06,dsq));
   float size=.045+.039*seed.z;
   vec3 dx=dFdx(grid),dy=dFdy(grid);
   float spread=size*size+.125*(dot(dx,dx)+dot(dy,dy));
   float k=exp2(-max(0.,dsq-axial*axial)/spread)*size*size/spread;
   float lum=seed.y*seed.y;
   return mix(vec3(.62,.78,1.),vec3(1.,.79,.52),seed.x)*k*fall*lum*lum*1.72;
 }
 void main(){
   vec2 p=skyCoord.xy/max(.0001,skyCoord.z);
   vec4 sky=texture2D(skyTexture,p);
   vec3 radiance=sky.rgb;
   if(night>.61&&mode==0){
     vec3 r=normalize(worldRay);
     if(correctView!=0)r=normalize(skyToWorld*skyCoord);
     float clear=clamp((sky.a-2350.)/9650.,0.,1.)*smoothstep(.054,.26,dot(r,skyAxis));
     float dark=1.-smoothstep(.017,.153,dot(sky.rgb,vec3(.213,.715,.072)));
     radiance+=starlight(r)*clear*smoothstep(.67,.996,night)*dark*(1.-haze);
   }
   vec2 edge=min(p,1.-p);
   if(skyCoord.z<=0.||min(edge.x,edge.y)<0.)radiance=horizonColor;
   gl_FragColor=vec4(radiance,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;
