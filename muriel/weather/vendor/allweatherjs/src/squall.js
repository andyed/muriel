import { DoubleSide, InstancedBufferGeometry, InstancedBufferAttribute, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';

const dice=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);

// Extra airborne detail above the collision field's normal range. The
// geometry is seeded once. Frustum clipping, the scene depth test, wind
// transport and projected shutter footprints all happen on the GPU.
const flight=/*glsl*/`
uniform vec4 spray,transport,optic,storm,surface,spark;
uniform vec3 eye,across,upward,back;
// In the core of a gust the snow rolls over a horizontal axis. A smooth
// zero slope at the cell border lets particles leave through either side.
vec3 eddy(vec3 p,float time,float r,float force){
  float span=.54*r;
  vec2 q=(p.xy+vec2(.56*time+.24*p.z,.21*p.z+.19*sin(time)))/span;
  vec2 rel=fract(q)-.5;
  float influence=max(0.,1.-4.*dot(rel,rel));
  float signY=1.-2.*step(.5,fract(.5*floor(q.y)));
  float a=signY*force*(3.46+.76*sin(time*1.35+.47*p.z))*influence*influence;
  vec2 next=rel*cos(a)+vec2(-rel.y,rel.x)*sin(a);
  return p+vec3((next-rel)*span,0.);
}
vec4 groundSpray(vec4 seed,vec2 uv){
  // The storm's low spray follows the same camera-local wind field as the
  // rain, but occupies a narrow strip just above a host-supplied ground.
  // Encode its instances in the spare tail of the shared seeded pool.
  float n=seed.w;
  float r=spray.z;
  float gust=max(storm.x,surface.y);
  vec3 extent=vec3(2.,1.24,2.)*r;
  vec3 drift=vec3(transport.x,-.018*n,transport.y);
  vec3 local=(fract(seed.xyz+(drift-eye)/extent)-.5)*extent;
  local.y=surface.z-eye.y+.07+.47*n*n+.065*sin(spray.x*3.1+n*23.);
  vec3 centre=eye+local;
  float tide=dot(centre,vec3(.39,.19,.25))+.77*spray.x;
  float curl=sin(tide)+.42*cos(2.12*tide-.51*spray.x);
  vec2 side=transport.zw/max(1.,length(transport.zw));
  vec2 along=vec2(-side.y,side.x);
  float spin=gust*(.038+.14*n);
  vec2 spiral=side*(.018+.12*n)+along*(spin*cos(1.7*spray.x+n*19.));
  centre+=vec3(spiral.x,0.,spiral.y+.11*gust*curl);
  float z=max(.01,-dot(centre-eye,back));
  float reach=length(local.xz)/r;
  float fade=(1.-smoothstep(.72,1.,reach))
    *(1.-smoothstep(.78,1.52,n))
    *smoothstep(.23,.82,z)*(1.-smoothstep(8.5,12.,z));
  if(fade<=.00001)return vec4(eye+back,0.);
  float size=(.055+.12*n)*(.68+.9*surface.x)*(.55+.55*gust);
  vec3 x=across*size*(.62+.42*abs(sin(tide*1.7+n*15.)));
  vec3 y=upward*size*(.38+.44*n)+vec3(side.x,0.,side.y)*size*(.42+.7*gust);
  vec3 position=centre+x*(uv.x-.5)+y*(uv.y-.5);
  float opacity=fade*surface.x*(.011+.028*n)*(.25+.75*gust);
  return vec4(position,3.+opacity);
}
vec4 fallingParticle(vec4 seed,vec2 uv){
  bool leaf=seed.w<0.;
  float n=abs(seed.w);
  float phase=n*253.71;
  float t=spray.x;
  float cold=spray.y;
  float gust=storm.x;
  if(leaf)gust=max(gust,surface.y);
  float r=spray.z;
  float mass=fract(phase*.83);
  float drag=mix(.47+.25*n,.77+.22*n,cold);
  float speed=mix(6.6+3.46*mass,.54+1.32*mass,cold);
  bool mist=mass<.009&&!leaf;
  if(mist){speed=.37+n;drag=.42+.17*n;}
  bool petal=leaf&&storm.w<0.;
  if(leaf){speed=petal?.21+mass*.46:.42+mass*1.52;drag=.37+.38*n;}
  vec3 extent=vec3(2.,1.24,2.)*r;
  vec3 drift=vec3(transport.x*drag,-t*speed,transport.y*drag);
  vec3 local=(fract(seed.xyz+(drift-eye)/extent)-.5)*extent;
  vec3 centre=local+eye;
  vec3 velocity=vec3(transport.z*drag,-speed,transport.w*drag);
  float tide=dot(centre,vec3(.39,.19,.25))+.77*t;
  float curl=sin(tide)+.42*cos(2.12*tide-.51*t);
  float whirl=phase+(1.04+1.77*mass)*t;
  float spin=(leaf?1.:cold)*(.18+.43*mass)*(.23+.77*gust);
  vec3 roll=vec3(cos(whirl),sin(whirl),sin(whirl*.73+phase));
  vec3 lift=vec3(-.32*curl,.52*curl,sin(.75*tide));
  centre+=spin*(roll+lift)+vec3(0.,0.,.34*gust*curl);
  velocity+=spin*(vec3(-roll.y,roll.x,.73*cos(whirl*.73+phase))*(1.04+1.77*mass)+lift);
  if(cold>.5||leaf){
    float turn=gust*(.61+.39*n);
    vec3 tail=eddy(centre-.016*velocity,t-.016,r,turn);
    centre=eddy(centre,t,r,turn);
    velocity=(centre-tail)*62.5;
  }else{
    velocity.x+=gust*(curl*1.33+sin(tide*1.38)*1.5);
  }
  vec3 rel=centre-eye;
  float z=max(.01,-dot(rel,back));
  float reach=length(local.xz)/r;
  float height=abs(local.y)/(.62*r);
  float fade=(1.-smoothstep(.72,1.,reach))*(1.-smoothstep(.66,1.,height));
  fade*=smoothstep(storm.z,storm.z*2.35,z);
  if(fade<=.00001||(leaf&&storm.w==0.))return vec4(eye+back,0.);
  float pixel=z/optic.z;
  float blur=min(optic.w*pixel,optic.y*abs(1.-z/optic.x));
  float alpha=0.;
  vec3 x=vec3(0.);
  vec3 y=vec3(0.);
  if(mist){
    // Wide, thin sheets. Near the lens a single one would read as a card.
    float size=r*(.27+.3*n);
    x=across*size+upward*(.16*curl*size);
    y=upward*size*(.3+.26*n);
    alpha=fade*gust*(.03+.05*n)*smoothstep(.12*r,.42*r,z);
    // Sheets that would cut through the ground below the viewer fade out.
    alpha*=smoothstep(-.24*r,-.08*r,local.y-.5*length(y));
  }else if(leaf){
    float angle=phase+1.88*t+1.34*curl;
    float size=(.055+.066*n)*(1.+.21*curl)*(petal?.46:1.);
    x=(across*cos(angle)+upward*sin(angle))*size*(.35+.44*abs(sin(whirl)));
    y=(upward*cos(angle)-across*sin(angle))*size;
    alpha=-.96*fade*abs(storm.w);
  }else if(cold>.5){
    float radius=(.012+.06*mass*mass)*spray.w;
    float size=sqrt(radius*radius+blur*blur);
    float h=.006*length(velocity);
    vec3 along=normalize(velocity-back*dot(velocity,back)+.0001*upward);
    x=normalize(cross(along,back))*size;
    y=along*(size+min(h,.93*size));
    alpha=fade*(.34+.63*n)*min(1.,radius/max(.001,size));
  }else{
    float size=max(1.95*pixel,sqrt(.000012+blur*blur))*(.82+.53*mass);
    vec3 along=velocity-back*dot(velocity,back);
    x=normalize(cross(along+.00001*upward,back))*size;
    y=along*storm.y*(.48+.85*mass);
    alpha=fade*(.145+.55*n)*(.61+.39*mass)*min(1.,.012/size);
    if(spark.w>.001){
      float align=max(0.,dot(normalize(rel),spark.xyz));
      alpha*=mix(1.,.35+1.12*pow(align,14.),spark.w);
    }
    if(optic.x<1.)alpha*=.52;
  }
  float sheet=.76+.62*sin(tide+1.04*curl);
  float weight=mix(.73+.27*sheet,sheet,gust);
  vec3 position=centre+x*(uv.x-.5)+y*(uv.y-.5);
  // The integer part carries a shape number for the erosion in paintAir().
  // An offset keeps interpolation away from the step to the next number.
  if(mist)return vec4(position,10.+floor(fract(n*91.7)*200.)+.05+clamp(alpha*weight,0.,.9));
  return vec4(position,alpha*weight);
}
// Keep the two early-out paths in separate functions. This also avoids
// an uninitialized position warning from the D3D11 shader compiler.
vec4 positionInAir(vec4 seed,vec2 uv,float particle){
  vec4 point=vec4(eye+back,0.);
  if(particle>=surface.w)point=groundSpray(seed,uv);
  else point=fallingParticle(seed,uv);
  return point;
}
`;
const sprayColour=/*glsl*/`
uniform vec4 radiance;
float mistHash(vec2 p){
  vec3 q=fract(vec3(p.x,p.y,p.x)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float mistNoise(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(mistHash(i),mistHash(i+vec2(1.,0.)),f.x),
    mix(mistHash(i+vec2(0.,1.)),mistHash(i+vec2(1.,1.)),f.x),f.y);
}
// Torn vapour. Noise bends and erodes the sheet, so no outline remains.
float mistShape(vec2 p,float shape){
  vec2 q=p*vec2(1.7,1.15)+vec2(shape*7.13,shape*3.71);
  float bend=mistNoise(q*.9);
  float body=.54*mistNoise(q*1.3+bend*1.6)+.29*mistNoise(q*2.9-bend*1.1)+.17*mistNoise(q*6.1+bend);
  float edge=max(0.,1.-dot(p,p));
  return edge*edge*smoothstep(.3,.82,body+.16*edge);
}
vec4 paintAir(vec2 coord,float alpha){
  vec2 p=coord*2.-1.;
  float a=abs(alpha);
  vec3 col=radiance.rgb;
  if(alpha>=9.5){
    a=max(0.,fract(alpha)-.05)*mistShape(p,floor(alpha)-10.);
    col*=vec3(.69,.78,.88);
  }else if(alpha>=2.99){
    a=max(0.,alpha-3.)*exp(-2.01*dot(p,p))
      *(1.-smoothstep(.72,1.,dot(p,p)));
    col*=vec3(.78,.86,.92);
  }else if(alpha<0.){
    float size=1.-abs(p.y);
    float lobe=.73+.18*cos(p.y*11.+p.x);
    float leaf=1.-smoothstep(-.075,.075,abs(p.x)-lobe*sqrt(max(0.,size))+.15*p.y);
    float rib=1.-smoothstep(.02,.096,abs(p.x));
    if(radiance.w<0.){
      leaf=1.-smoothstep(.74,1.,p.x*p.x*(1.15+.27*p.y)+p.y*p.y);
      col*=mix(vec3(1.34,.265,.453),vec3(1.62,1.45,1.26),.54+.46*p.y);
    }else col*=mix(vec3(.33,.041,.002),vec3(.98,.35,.017),.5+.34*p.y+.16*rib);
    a*=leaf;
  }else if(radiance.w>.5){
    float d=dot(p,p);
    a*=exp(-2.01*d)*(1.-smoothstep(.49,1.,d));
  }else{
    a*=exp(-4.3*p.x*p.x)*(1.-p.y*p.y);
  }
  return vec4(col,a);
}
`;
function glMaterial(u){
  return new ShaderMaterial({
    uniforms:u,
    vertexShader:`
      attribute vec4 grain;
      varying vec3 streak;
      ${flight}
      void main(){
        vec4 q=positionInAir(grain,uv,float(gl_InstanceID));
        streak=vec3(uv,q.w);
        gl_Position=projectionMatrix*viewMatrix*vec4(q.xyz,1.);
      }`,
    fragmentShader:`
      varying vec3 streak;
      ${sprayColour}
      void main(){
        gl_FragColor=paintAir(streak.xy,streak.z);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

const capacity={low:31500,medium:67000,high:119000};
const sprayCapacity={low:4600,medium:8200,high:12800};
const leaves=246;
const unit=value=>Number.isFinite(value)?Math.min(1,Math.max(0,value)):0;
export async function createSquall(renderer){
  if(!renderer||(!renderer.isWebGLRenderer&&!renderer.isWebGPURenderer&&!renderer.domElement))
    throw new TypeError('Supply a Three.js renderer');
  const native=renderer.isWebGPURenderer;
  if(native){
    await renderer.init?.();
    if(renderer.backend&&!renderer.backend.isWebGPUBackend)
      throw new Error('Use WebGLRenderer when native WebGPU is unavailable');
  }
  const material=native?(await import('./gpu/squall.js')).gpuSpray:glMaterial;
  const eye=new Vector3(),across=new Vector3(),upward=new Vector3(),back=new Vector3();
  const spray=new Vector4(),transport=new Vector4(),optic=new Vector4(),storm=new Vector4(),radiance=new Vector4(),surface=new Vector4();
  const spark=new Vector4();
  const u=Object.fromEntries(Object.entries({eye,across,upward,back,spray,transport,optic,storm,radiance,surface,spark})
    .map(([k,value])=>[k,{value}]));
  let mesh,owner,windX=0,windZ=0,last,disposed=false;
  function attach(root){
    if(!root?.isObject3D)throw new TypeError('Supply a Three.js scene or group');
    // Three caches a WebGPU uniform group per render scene. Release the
    // old scene binding before reparenting, keeping the seeded geometry.
    if(mesh&&owner!==root&&native)mesh.material.dispose();
    owner=root;
    disposed=false;
    if(mesh)owner.add(mesh);
  }
  function prepare(){
    const quad=new PlaneGeometry(1,1);
    const g=new InstancedBufferGeometry();
    g.setAttribute('position',quad.attributes.position);
    g.setAttribute('uv',quad.attributes.uv);
    g.setIndex(quad.index);
    quad.dispose();
    const seeds=new Float32Array(4*(capacity.high+sprayCapacity.high+leaves)),rnd=dice(7103041);
    for(let i=0;i<seeds.length;i+=4){
      seeds[i]=rnd();seeds[i+1]=rnd();seeds[i+2]=rnd();
      seeds[i+3]=(i<4*leaves?-1:1)*rnd();
    }
    const grain=new InstancedBufferAttribute(seeds,4);
    g.setAttribute('grain',grain);
    const mat=material(u,flight,sprayColour);
    mat.name='Windborne precipitation';
    mat.transparent=true;mat.depthWrite=false;mat.side=DoubleSide;mat.forceSinglePass=true;
    mesh=new Mesh(g,mat);
    mesh.name='Squalls';
    mesh.renderOrder=4;mesh.frustumCulled=false;mesh.raycast=()=>{};
    owner.add(mesh);
  }
  function advect(s,dt){
    if(!s||!Number.isFinite(s.windX)||!Number.isFinite(s.windZ))
      throw new TypeError('Expected a weather state with finite windX and windZ');
    if(!Number.isFinite(dt)||dt<0)throw new RangeError('Expected non-negative seconds');
    if(last!==s){windX=windZ=0;last=s}
    windX+=s.windX*dt;windZ+=s.windZ*dt;
  }
  function update(camera,s,theme,quality,optics){
    if(disposed)return;
    if(!camera?.isCamera)throw new TypeError('Supply a Three.js camera');
    if(!s||typeof s!=='object'||!['rain','snow','wind','night','charge','time','windX','windZ'].every(key=>Number.isFinite(s[key])))
      throw new TypeError('Expected a weather state with finite rain, snow, wind, night, charge, time, windX and windZ');
    if(!Object.hasOwn(capacity,quality))throw new RangeError('Unknown squall quality');
    if(optics?.height!==undefined&&(!Number.isFinite(optics.height)||optics.height<=0))
      throw new RangeError('Expected a positive output height in pixels');
    const rain=s.rain,snow=s.snow;
    const level=Math.max(rain,snow),cold=snow>rain?1:0;
    const intensity=Math.min(1,Math.max(0,(level-.14)/.86));
    const passage=s.passage;
    const floor=Number.isFinite(optics?.groundY);
    const aerosol=!cold&&rain>.04&&floor?unit(passage?.spray):0;
    const gustAmount=unit(passage?.gust);
    const naturalFlying=theme==='autumn'?Math.min(1,Math.max(0,s.wind-.61)*.71)*(1-snow):0;
    const petals=theme==='spring'&&!cold&&level<.14;
    // Soaked leaves settle as the rain curtain arrives.
    const flying=petals?-.96*unit(s.wind*4):Math.max(naturalFlying,theme==='autumn'?gustAmount*(1-snow):0)*(1-.83*rain*rain);
    const count=Math.floor(intensity**2*capacity[quality]);
    const fresh=Math.floor(sprayCapacity[quality]*Math.pow(aerosol,1.3));
    if(!count&&!flying&&!fresh){
      if(mesh)mesh.visible=false;
      return;
    }
    if(!mesh){
      if(!owner)throw new Error('Attach a scene or group before updating the squall');
      prepare();
    }
    mesh.visible=true;mesh.geometry.instanceCount=leaves+count+fresh;
    camera.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    const hit=s.strike;
    if(hit?.source){
      const p=hit.source;
      spark.set(.5*(p.x+(hit.cloudX??p.x))-eye.x,.49*p.y-eye.y,.5*(p.z+(hit.cloudZ??p.z))-eye.z,0);
      spark.normalize();spark.w=s.charge;
    }else spark.w=0;
    across.setFromMatrixColumn(camera.matrixWorld,0);
    upward.setFromMatrixColumn(camera.matrixWorld,1);
    back.setFromMatrixColumn(camera.matrixWorld,2);
    const macro=optics&&optics.focus<1;
    const box=macro?4.8:optics?7.3:17.2;
    const height=optics?.height??renderer.domElement.height;
    const pixels=.5*height*Math.abs(camera.projectionMatrix.elements[5]);
    optic.set(optics?.focus??16,optics?.aperture??.004,pixels,2*(optics?.maxRadius??11));
    const size=macro?.36:optics?.58:1.;
    spray.set(s.time,cold,box,size);
    transport.set(windX,windZ,s.windX,s.windZ);
    storm.set(Math.min(1,level**2+naturalFlying),macro?.0043:optics?.0106:.018,macro?.44:optics?.78:1.75,flying);
    surface.set(aerosol,gustAmount,floor?optics.groundY:0,leaves+count);
    const brightness=(.18+.82*(1-s.night)+s.charge*.85)*(cold?1.13:.76);
    radiance.set(brightness*.88,brightness*.957,brightness,petals?-1:cold);
  }
  function dispose(){
    disposed=true;
    owner=last=undefined;
    if(!mesh)return;
    mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();
    mesh=undefined;
  }
  return {advect,attach,update,dispose,get count(){return mesh?.visible?mesh.geometry.instanceCount:0}};
}
