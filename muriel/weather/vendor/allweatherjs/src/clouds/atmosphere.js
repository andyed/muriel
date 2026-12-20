import * as T from 'three';
import {airTables,earth} from '../weather/atmosphere.js';

// Kilometres. One set of functions for the sky, the clouds and the air in
// front of the host's geometry. Heights are formed from differences, since
// the square of a planet's radius leaves no precision for a few metres.
const [beamW,beamH]=airTables.beam,[bounceW,bounceH]=airTables.bounce;
const list=a=>a.map(v=>v.toFixed(6)).join(',');
export const airFunctions=/*glsl*/`
uniform sampler2D airBeam,airBounce;
uniform float airGain;
vec2 airCell(vec2 p,vec2 size){
  return (clamp(p,vec2(0.),vec2(1.))*(size-1.)+.5)/size;
}
// Sunlight left at height z. The edge of the planet's shadow has the
// width of the solar disc.
vec3 airSunAt(float z,float mu){
  const float R=${earth.radius}.;
  float rho=sqrt(max(0.,z*(2.*R+z)));
  float edge=-rho/(R+z);
  float b=(R+z)*max(mu,edge);
  float room=(${earth.top}.-z)*(2.*R+${earth.top}.+z);
  float way=sqrt(b*b+room)-b;
  float low=${earth.top}.-z;
  float far=rho+${Math.sqrt(earth.top*(2*earth.radius+earth.top)).toFixed(4)};
  vec2 p=vec2((way-low)/max(.001,far-low),rho/${Math.sqrt(earth.top*(2*earth.radius+earth.top)).toFixed(4)});
  return smoothstep(-.0046,.0046,mu-edge)*textureLod(airBeam,airCell(p,vec2(${beamW}.,${beamH}.)),0.).rgb;
}
vec3 airSoftAt(float z,float mu){
  vec2 p=vec2(.5+.5*mu,sqrt(clamp(z/${earth.top}.,0.,1.)));
  return .01*textureLod(airBounce,airCell(p,vec2(${bounceW}.,${bounceH}.)),0.).rgb;
}
float airRise(float z,float h,float t){
  float r=${earth.radius}.+z;
  float k=t*(t+2.*r*h);
  return max(0.,z+k/(sqrt(max(0.,r*r+k))+r));
}
vec3 airLoss(float z){
  return vec3(${list(earth.rayleigh)})*exp(-z*.125)+vec3(${earth.extinction})*exp(-z*.8333333)
    +vec3(${list(earth.ozone)})*max(0.,1.-abs(z-25.)*.0666667);
}
// Distance to the ground, or to the top of the atmosphere.
vec2 airEnd(float z,float h){
  float r=${earth.radius}.+z;
  float b=r*h;
  float down=z*(${2*earth.radius}.+z);
  float k=b*b-down;
  if(h<0.&&k>=0.)return vec2(down/(sqrt(k)-b),1.);
  return vec2(sqrt(b*b+(${earth.top}.-z)*(${2*earth.radius+earth.top}.+z))-b,0.);
}
vec3 airPass(float z,float h,float span){
  vec3 depth=vec3(0.);
  for(int i=0;i<8;i++){
    float u=(float(i)+.5)*.125;
    depth+=airLoss(airRise(z,h,span*u*u))*(u*.25*span);
  }
  return exp(-depth);
}
// Light scattered towards the eye between two distances on a ray. h, s and
// mu are the cosines up-view, up-sun and view-sun.
vec3 airGlow(float z,float h,float s,float mu,float begin,float finish,int count){
  const float g=.8;
  float ray=.0596831*(1.+mu*mu);
  float mie=ray*2.*(1.-g*g)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  float r=${earth.radius}.+z;
  vec3 total=vec3(0.);
  vec3 through=vec3(1.);
  if(begin>0.)through=airPass(z,h,begin);
  for(int i=0;i<40;i++){
    if(i>=count)break;
    float a=float(i)/float(count);
    float b=float(i+1)/float(count);
    float dt=(finish-begin)*(b*b-a*a);
    float t=begin+(finish-begin)*a*a+.5*dt;
    float y=airRise(z,h,t);
    float sunUp=(r*s+t*mu)/(${earth.radius}.+y);
    vec3 clean=vec3(${list(earth.rayleigh)})*exp(-y*.125);
    float dust=${earth.aerosol}*exp(-y*.8333333);
    vec3 loss=airLoss(y);
    vec3 kept=exp(-loss*dt);
    vec3 light=(clean*ray+vec3(dust*mie))*airSunAt(y,sunUp)+(clean+vec3(dust))*airSoftAt(y,sunUp);
    total+=through*light*(vec3(1.)-kept)/loss;
    through*=kept;
  }
  return total*airGain;
}
// A closed deck removes the direct light below it. What is left is dim and
// nearly colourless. Above the deck the air is clear again.
vec3 airUnderDeck(vec3 light,float cover,float above){
  float grey=dot(light,vec3(.2126,.7152,.0722));
  return mix(light,grey*vec3(.46,.5,.58),cover*(1.-above));
}
`;

// The same air in front of geometry, in a small volume fixed to the camera
// frustum. Slices lie side by side in one 2D target, with quadratic spacing
// along the view axis. RGB is light scattered in since the camera in linear
// Rec. 709, alpha the mean transmittance. The camera itself is (0,0,0,1).
export const airVolume=Object.freeze({size:32,slices:24,far:120});
const {size,slices,far}=airVolume;
const airFragment=/*glsl*/`
precision highp float;
varying vec2 uvSky;
uniform mat4 airUnproject;
uniform vec3 solarDir,skyAxis,airForward;
uniform float heightASL,cloud;
${airFunctions}
void main(){
  float column=uvSky.x*${slices}.;
  float layer=floor(column);
  vec2 p=(vec2(fract(column),uvSky.y)*${size}.-.5)/${size-1}.;
  vec4 q=airUnproject*vec4(p*2.-1.,.5,1.);
  vec3 ray=normalize(q.xyz/q.w);
  float z=max(.0005,heightASL*.001);
  float h=dot(skyAxis,ray);
  float part=(layer+1.)/${slices}.;
  float slant=1./max(.01,dot(ray,airForward));
  float span=min(part*part*${far}.*slant,airEnd(z,h).x);
  vec3 glow=airGlow(z,h,dot(skyAxis,solarDir),dot(solarDir,ray),0.,span,14);
  glow=airUnderDeck(glow,.85*smoothstep(.5,.96,cloud),smoothstep(.5,1.2,z));
  gl_FragColor=vec4(glow,dot(airPass(z,h,span),vec3(.3333333)));
}`;

// For the host. Apply once to a lit colour, before tone mapping. screen is
// 0..1 from the lower left of the camera's image. Depth is the distance
// along the view axis in metres, the negative z of the view position.
export const airPerspective=/*glsl*/`
uniform sampler2D airVolume;
vec4 awAir(vec2 screen,float depthMetres){
  float w=sqrt(clamp(depthMetres*${(.001/far).toExponential(8)},0.,1.))*${slices}.;
  float upper=clamp(ceil(w),1.,${slices}.);
  // Near the camera the light grows in proportion to the depth.
  float t=clamp((w*w-(upper-1.)*(upper-1.))/(2.*upper-1.),0.,1.);
  vec2 cell=(clamp(screen,0.,1.)*${size-1}.+.5)/${size}.;
  vec4 b=texture2D(airVolume,vec2((cell.x+upper-1.)/${slices}.,cell.y));
  vec4 a=vec4(0.,0.,0.,1.);
  if(upper>1.5)a=texture2D(airVolume,vec2((cell.x+upper-2.)/${slices}.,cell.y));
  return mix(a,b,t);
}
vec3 awAerial(vec3 surface,vec2 screen,float depthMetres){
  vec4 air=awAir(screen,depthMetres);
  return surface*air.a+air.rgb;
}
`;

function table(data,[width,height],scale){
  const half=new Uint16Array(data.length);
  for(let i=0;i<data.length;i++)half[i]=T.DataUtils.toHalfFloat(i%4===3?1:data[i]*scale);
  const texture=new T.DataTexture(half,width,height,T.RGBAFormat,T.HalfFloatType);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function createAirVolume(tables,{makePass,target:makeTarget,uniforms,vertex}){
  const beam=table(tables.beam,airTables.beam,1),bounce=table(tables.bounce,airTables.bounce,100);
  const target=makeTarget({type:T.HalfFloatType,depthBuffer:false,stencilBuffer:false,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  target.setSize(size*slices,size);
  const unproject=new T.Matrix4(),last=new T.Matrix4(),place=new T.Matrix4(),sun=new T.Vector3(),forward=new T.Vector3();
  const shared={airBeam:{value:beam},airBounce:{value:bounce},airGain:{value:1}};
  const quad=makePass({...uniforms,...shared,airUnproject:{value:unproject},airForward:{value:forward}},airFragment,vertex,'air');
  const scene=new T.Scene(),view=new T.OrthographicCamera(-1,1,1,-1,0,1);
  scene.add(quad);
  let height=NaN,cover=NaN,gain=NaN;
  return {
    uniforms:shared,
    host:{airVolume:{value:target.texture}},
    invalidate(){height=NaN},
    release(){target.dispose();height=NaN},
    draw(renderer,camera){
      place.copy(camera.matrixWorldInverse).invert().setPosition(0,0,0);
      unproject.multiplyMatrices(place,camera.projectionMatrixInverse);
      forward.setFromMatrixColumn(place,2).normalize().negate();
      const u=uniforms;
      if(height===u.heightASL.value&&cover===u.cloud.value&&gain===shared.airGain.value&&
        last.equals(unproject)&&sun.equals(u.solarDir.value))return;
      renderer.setRenderTarget(target);renderer.render(scene,view);
      height=u.heightASL.value;cover=u.cloud.value;gain=shared.airGain.value;
      last.copy(unproject);sun.copy(u.solarDir.value);
    },
    dispose(){quad.geometry.dispose();quad.material.dispose();target.dispose();beam.dispose();bounce.dispose()}
  };
}
