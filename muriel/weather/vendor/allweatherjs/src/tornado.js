import {
  BoxGeometry, Color, Data3DTexture, DataTexture, DoubleSide, DynamicDrawUsage, Euler, Group, InstancedBufferAttribute,
  CylinderGeometry, InstancedMesh, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Quaternion,
  RepeatWrapping, RGFormat, ShaderMaterial, UnsignedByteType, Vector3, Vector4
} from 'three'
import { prepareSky, checkFields } from './prepare.js'
import { volumeWidth } from './clouds/noise.js'
import { createVortex, column, debrisAt, windAt } from './weather/vortex.js'

// One ray march for the condensation funnel, the lowered cloud around it and
// the dust. columnAt() mirrors column() in weather/vortex.js. Keep both in sync.
const volume = /* glsl */`
uniform vec3 eye,planeCentre,planeX,planeY;
uniform vec4 foot,form,bend,bounds;
uniform vec3 sunTo,sunRadiance,skyRadiance,deckRadiance,airColour,dustColour;
uniform vec4 flashAt,flashRadiance,look;
uniform float farthest;
uniform sampler3D noiseMap;
const float flare=2.3;
// xz of the bent axis, radius of strongest wind, radius of condensation.
vec4 columnAt(float h){
  float span=bounds.x-foot.y;
  float s=clamp(h/span,0.,1.4);
  float bow=s*(.35+.65*s);
  float swing=bend.z*s*(1.35-.5*s);
  float x=foot.x+bend.x*bow+swing*sin(3.1*s+.37*foot.w+bend.w);
  float z=foot.z+bend.y*bow+swing*sin(2.6*s-.29*foot.w+1.7*bend.w+1.2);
  float radius=form.y*(1.+1.1*s);
  float wind=form.x*(1.-.22*s);
  float angle=9.81*max(0.,span-h)/form.z/max(.000001,wind*wind);
  float q=0.;
  if(angle<1.5707){q=1./sqrt(max(.00001,tan(angle)));}
  return vec4(x,z,radius,radius*q/sqrt(1.+q*q/(flare*flare)));
}
// Detail turns with the local wind. Two copies restart in alternation and
// hide each other's reset, so the shear never winds up without limit.
vec2 turning(vec2 rel,float h,float rate,float age,float shape,float scale){
  // Stretch the detail along rising helices.
  float a=rate*age+h*.75/form.y;
  float c=cos(a);
  float s=sin(a);
  vec3 p=vec3(rel.x*c-rel.y*s,h*.3-age*5.,rel.x*s+rel.y*c)*scale+vec3(shape*.37,shape*.71,shape*.13);
  vec2 low=textureLod(noiseMap,p,0.).rg;
  vec2 high=textureLod(noiseMap,p*3.1+.37,0.).rg;
  return low*.68+high*.32;
}
vec2 swirl(vec2 rel,float h,float rate,float scale){
  float period=4.6;
  float t=foot.w/period;
  float f=fract(t);
  float g=fract(t+.5);
  float w=1.-abs(2.*f-1.);
  vec2 a=turning(rel,h,rate,(f-.5)*period,floor(t)*3.7,scale);
  vec2 b=turning(rel,h,rate,(g-.5)*period,floor(t+.5)*3.7+51.3,scale);
  // Averaging two fields lowers their contrast. Restore it.
  float gain=1./sqrt(w*w+(1.-w)*(1.-w));
  return (mix(b,a,w)-.5)*gain+.5;
}
// Length of a ray inside a circle, from a point inside or outside it.
float chord(vec2 rel,vec2 toward,float radius){
  float b=dot(rel,toward);
  float d=radius*radius-dot(rel,rel)+b*b;
  if(d<=0.){return 0.;}
  float edge=sqrt(d);
  return min(2.*edge,max(0.,edge-b));
}
// Colour, and one number holding the mean visible distance in 1023 steps and
// the opacity as its fraction. The WebGPU path can return only four values.
vec4 march(vec2 screen){
  vec3 aim=planeCentre+planeX*screen.x+planeY*screen.y;
  vec3 ray=normalize(aim-eye);
  float start=0.;
  float stop=100000.;
  // Slab between ground and deck, then a vertical bounding cylinder.
  if(abs(ray.y)>.00001){
    float ta=(foot.y-eye.y)/ray.y;
    float tb=(bounds.y-eye.y)/ray.y;
    start=max(start,min(ta,tb));
    stop=min(stop,max(ta,tb));
  }
  vec2 side=eye.xz-bend.xy*.5-foot.xz;
  float aa=dot(ray.xz,ray.xz);
  float bb=dot(side,ray.xz);
  float cc=dot(side,side)-bounds.z*bounds.z;
  float disc=bb*bb-aa*cc;
  if(disc<=0.||aa<.0000001){return vec4(0.);}
  start=max(start,(-bb-sqrt(disc))/aa);
  stop=min(stop,(-bb+sqrt(disc))/aa);
  if(stop<=start){return vec4(0.);}
  float fine=form.y*.085;
  float grain=fract(52.9829189*fract(dot(floor(screen*look.zw),vec2(.06711056,.00583715))));
  float t=start+fine*grain;
  float clear=1.;
  float reach=0.;
  vec3 light=vec3(0.);
  float span=bounds.x-foot.y;
  // Seen from inside, the sinking air along the axis clears a hollow core.
  vec4 home=columnAt(max(0.,eye.y-foot.y));
  float within=1.-smoothstep(.55,.95,length(eye.xz-home.xy)/max(1.,home.w));
  vec2 sunFlat=normalize(sunTo.xz+vec2(.00001,0.));
  float sunSlant=1./max(.25,length(sunTo.xz));
  for(int i=0;i<150;i++){
    if(t>=stop||clear<.012){break;}
    vec3 p=eye+ray*t;
    float h=max(0.,p.y-foot.y);
    vec4 axis=columnAt(h);
    vec2 rel=p.xz-axis.xy;
    float r=length(rel);
    float s=h/span;
    float soft=form.y*(.16+.5*smoothstep(.45,1.,s));
    float dustTop=form.y*(1.5+1.1*form.w);
    float dustRing=form.y*(1.05+.62*h/form.y);
    float skirt=form.y*(1.6+3.4*exp(-h/(form.y*.3)));
    float outerDust=0.;
    if(h<dustTop*1.7&&form.w>.001){outerDust=max(dustRing*1.75,skirt);}
    float lid=form.y*6.5*smoothstep(.62,.9,s);
    float edge=max(max(axis.w+soft,lid),outerDust);
    float gap=r-edge;
    // Vary the approach per pixel, or the first samples line up in bands.
    float stride=max(fine,gap*.55)*(.7+.3*grain);
    // Short steps and finer grain close to the lens.
    float close=clamp(1.-t/(form.y*3.),0.,1.);
    float pace=fine*(1.-.8*close);
    if(gap<0.){
      float q=max(.2,r/axis.z);
      float rate=form.x/axis.z*1.4142*(1.-.22*min(1.,s))/sqrt(1.+q*q*q*q);
      vec2 n=swirl(rel,h,rate,look.x);
      float ragged=n.x*.62+n.y*.38;
      // Funnel: solid core, torn and striated rim.
      float body=smoothstep(0.,soft,axis.w-r+soft*(1.9*ragged-.75))*step(.01,axis.w);
      // Wall cloud: hangs unevenly below the deck.
      vec2 wide=textureLod(noiseMap,vec3(rel.x,h*1.4,rel.y)*look.x*.34+vec3(foot.w*.002,0.,.4),0.).rg;
      float far=r/(form.y*6.5);
      float hang=smoothstep(.68+.24*far,.98,s+.5*(wide.y-.5)+.2*(ragged-.5));
      float wall=hang*(1.-smoothstep(.2,.95,far+.7*(wide.x-.5)))*smoothstep(.3,.62,wide.x*.6+ragged*.4+.1);
      float cloud=max(body*(1.-smoothstep(.9,1.1,s+.3*(wide.y-.5))),wall*.4);
      cloud*=1.-smoothstep(1.,1.2,s);
      // Dust: a hollow lifted ring and a low skirt drawn inwards.
      float dust=0.;
      if(outerDust>0.){
        float g=r/dustRing;
        float ring=exp(-5.2*(g-.95)*(g-.95))+.4*(1.-smoothstep(.4,1.1,g));
        float lift=exp(-1.5*(h/dustTop)*(h/dustTop));
        float low=exp(-h/(form.y*.16))*(1.-smoothstep(.35,1.,r/skirt));
        dust=(ring*lift+.8*low)*smoothstep(.43,.68,ragged+.12*lift)*form.w;
      }
      float hollow=1.;
      if(within>0.){hollow=mix(1.,smoothstep(.5,.95,r/max(1.,axis.w)+.5*(ragged-.5)),within);}
      if(close>0.&&dust+cloud>0.){
        float a=rate*(foot.w-floor(foot.w/60.)*60.);
        vec2 turned=vec2(rel.x*cos(a)-rel.y*sin(a),rel.x*sin(a)+rel.y*cos(a));
        vec2 grit=textureLod(noiseMap,vec3(turned.x,h*.8-foot.w*1.7,turned.y)*look.x*2.6+ragged*.5,0.).rg;
        float gust=smoothstep(.36,.64,grit.x*.55+grit.y*.45);
        dust*=mix(1.,.05+2.3*gust,close);
        ragged=mix(ragged,ragged*(.3+1.35*gust),close);
      }
      float kc=cloud*.075*look.y*hollow;
      float kd=dust*.085*look.y*hollow;
      float k=kc+kd;
      if(k>.00002){
        // Analytic depth of the column towards the light. No extra samples.
        float through=chord(rel,sunFlat,max(1.,axis.w))*sunSlant;
        float veil=chord(rel,sunFlat,dustRing*1.2)*sunSlant*form.w*exp(-h/dustTop);
        float direct=exp(-through*.045-veil*.012)+.1*exp(-through*.009);
        // The deck overhead shades the lowered cloud.
        direct*=1.-.8*smoothstep(.6,.95,s);
        float forward=max(0.,dot(ray,sunTo));
        float phaseGain=.62+1.5*pow(forward,7.);
        float inside=clamp((axis.w-r)/form.y,0.,1.);
        float open=(.3+.7*exp(-3.*inside))*(.08+3.4*ragged*ragged);
        vec3 ambient=mix(skyRadiance,deckRadiance,smoothstep(.1,1.,s))*open;
        vec3 spark=vec3(0.);
        if(flashRadiance.w>.0005){
          vec3 toFlash=flashAt.xyz-p;
          float m=length(toFlash);
          vec2 flashFlat=normalize(toFlash.xz+vec2(.00001,0.));
          float block=chord(rel,flashFlat,max(1.,axis.w));
          spark=flashRadiance.xyz*flashRadiance.w*(exp(-block*.03)+.12)*(.3+1.3*ragged)/(1.+m*m/(flashAt.w*flashAt.w));
        }
        vec3 bright=sunRadiance*direct*phaseGain+spark;
        vec3 white=ambient+bright*.8;
        vec3 earth=dustColour*(ambient*3.+bright);
        vec3 col=(white*kc+earth*kd)/k;
        float take=1.-exp(-k*pace);
        light+=col*(clear*take);
        reach+=clear*take*t;
        clear*=1.-take;
      }
      stride=pace;
    }
    t+=stride;
  }
  float alpha=1.-clear;
  if(alpha<.002){return vec4(0.);}
  // Same law as FogExp2, at the mean visible depth.
  float air=reach/alpha*bounds.w;
  float haze=1.-exp(-air*air);
  float steps=floor(1023.*clamp(reach/alpha/farthest,0.,1.));
  return vec4(mix(light/alpha,airColour,haze),steps+.999*min(1.,alpha));
}
`

const glMaterial = uniforms => new ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */`
    uniform vec3 planeCentre,planeX,planeY;
    varying vec2 corner;
    void main(){
      corner=uv*2.-1.;
      gl_Position=projectionMatrix*viewMatrix*vec4(planeCentre+planeX*corner.x+planeY*corner.y,1.);
    }`,
  fragmentShader: /* glsl */`
    precision highp float;
    precision highp sampler3D;
    uniform mat4 projectionMatrix;
    varying vec2 corner;
    ${volume}
    void main(){
      vec4 seen=march(corner);
      float alpha=fract(seen.a)/.999;
      if(alpha<=0.)discard;
      // Test the scene against the visible part of the storm, per pixel.
      vec3 ray=normalize(planeCentre+planeX*corner.x+planeY*corner.y-eye);
      vec4 clip=projectionMatrix*viewMatrix*vec4(eye+ray*floor(seen.a)/1023.*farthest,1.);
      #ifdef USE_REVERSED_DEPTH_BUFFER
        gl_FragDepth=clamp(clip.z/clip.w,0.,1.);
      #else
        gl_FragDepth=clamp(clip.z/clip.w*.5+.5,0.,1.);
      #endif
      gl_FragColor=vec4(seen.rgb,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
})

// Coverage of the dust sheet: full at the ground, torn and thinning above.
function dustMask(noise) {
  const width = 576, height = 96, data = new Uint8Array(4 * width * height), n = volumeWidth
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    const at = (u, v, w) => noise[2 * (u % n + n * (v % n) + n * n * w)]
    // Fine grain becomes partial shade once the shadow map is filtered.
    const grain = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
    const v = (at(x / 6 | 0, y / 3 | 0, 11) * .6 + at(x / 3 | 0, y, 47) * .4) / 255 * 1.2 - .5 + .6 * (grain - Math.floor(grain))
    data[i] = data[i + 1] = data[i + 2] = 255 * Math.min(1, Math.max(0, v + .5 - .95 * y / height))
    data[i + 3] = 255
  }
  const map = new DataTexture(data, width, height)
  map.wrapS = RepeatWrapping
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}

/** A tornado on a scripted track. The host sets the time and owns the lights. */
export async function createTornado({
  scene, renderer, fields, debris = 520, detail = 1, density = 1,
  dustColor = 0x70624f, debrisColor = 0x4a3d30, ...shape
} = {}) {
  if (!scene?.isObject3D || !(renderer?.isWebGLRenderer || renderer?.isWebGPURenderer)) {
    throw new TypeError('Supply a Three.js scene or group and its renderer')
  }
  if (!Number.isInteger(debris) || debris < 0 || debris > 5000) throw new RangeError('debris must be 0 to 5000')
  if (![detail, density].every(x => Number.isFinite(x) && x > 0)) {
    throw new RangeError('Expected positive detail and density')
  }
  if (renderer.isWebGPURenderer) {
    await renderer.init?.()
    if (renderer.backend && !renderer.backend.isWebGPUBackend) {
      throw new Error('Use WebGLRenderer when native WebGPU is unavailable')
    }
  }
  const vortex = createVortex(shape)
  fields ??= await prepareSky()
  checkFields(fields)
  const noise = new Data3DTexture(fields.noise, volumeWidth, volumeWidth, volumeWidth)
  noise.format = RGFormat
  noise.type = UnsignedByteType
  noise.minFilter = noise.magFilter = LinearFilter
  noise.wrapS = noise.wrapT = noise.wrapR = RepeatWrapping
  noise.unpackAlignment = 1
  noise.needsUpdate = true

  const u = { dustColour: { value: new Color(dustColor) }, noiseMap: { value: noise }, farthest: { value: 1 } }
  for (const name of ['eye', 'planeCentre', 'planeX', 'planeY', 'sunTo']) u[name] = { value: new Vector3() }
  for (const name of ['foot', 'form', 'bend', 'bounds', 'look', 'flashAt', 'flashRadiance']) u[name] = { value: new Vector4() }
  for (const name of ['sunRadiance', 'skyRadiance', 'deckRadiance', 'airColour']) u[name] = { value: new Color() }
  const material = renderer.isWebGPURenderer
    ? (await import('./gpu/tornado.js')).gpuTornado(u, volume) : glMaterial(u)
  Object.assign(material, { transparent: true, depthWrite: false, depthTest: true, side: DoubleSide, forceSinglePass: true })

  const group = new Group()
  group.name = 'AllWeatherJS tornado'
  const cloud = new Mesh(new PlaneGeometry(2, 2), material)
  cloud.name = 'Funnel and dust'
  cloud.renderOrder = 1
  // Flat pieces and beams. The host's lights and shadows apply to them.
  const room = Math.max(1, debris)
  const pieces = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshStandardMaterial({ color: debrisColor, roughness: .9, transparent: true }), room)
  pieces.name = 'Debris'
  pieces.renderOrder = 2
  pieces.castShadow = true
  pieces.instanceMatrix.setUsage(DynamicDrawUsage)
  pieces.instanceColor = new InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(DynamicDrawUsage)
  // Draws nothing itself. It puts the funnel into the host's shadow maps.
  const sides = 72, rings = 28
  const caster = new Mesh(new CylinderGeometry(1, 1, 1, sides, rings, true),
    new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide }))
  caster.name = 'Funnel shadow'
  caster.castShadow = true
  caster.matrixAutoUpdate = false
  const hull = caster.geometry.attributes.position.setUsage(DynamicDrawUsage)
  // Torn sheets stand in for the dust in the shadow maps.
  const tears = dustMask(fields.noise)
  const veil = new Mesh(new CylinderGeometry(1, 1, 1, sides, 6, true),
    new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide, alphaMap: tears, alphaTest: .5 }))
  veil.name = 'Dust shadow'
  veil.castShadow = true
  veil.matrixAutoUpdate = false
  const sheet = veil.geometry.attributes.position.setUsage(DynamicDrawUsage)
  for (const mesh of [cloud, pieces, caster, veil]) {
    mesh.frustumCulled = mesh.visible = false
    mesh.raycast = () => {}
    group.add(mesh)
  }
  scene.add(group)

  const now = vortex.at(0), item = {}, ring = {}, air3 = {}
  const eye = new Vector3(), to = new Vector3(), right = new Vector3(), up = new Vector3(), centre = new Vector3()
  const at = new Vector3(), size = new Vector3(), matrix = new Matrix4(), inverse = new Matrix4()
  const turn = new Quaternion(), euler = new Euler()
  let disposed = false

  const setTime = seconds => vortex.at(seconds, now)

  function place(camera, height) {
    const R = now.radius, top = now.cloudBase + R * 1.4
    const radius = R * 6.6 + Math.hypot(now.leanX, now.leanZ) * .5 + now.sway
    camera.getWorldPosition(eye)
    centre.set(now.x + now.leanX * .5, 0, now.z + now.leanZ * .5)
    to.subVectors(centre, eye).y = 0
    const flat = to.length(), front = flat - radius
    const centreAt = u.planeCentre.value, e = camera.projectionMatrix.elements
    if (front > radius * .35 && camera.isPerspectiveCamera) {
      // Draw on a plane in front of the whole volume. The fragment supplies
      // the depth, so the plane itself hides nothing.
      to.normalize()
      right.set(-to.z, 0, to.x)
      const wide = radius * front / Math.sqrt(flat * flat - radius * radius)
      const shrink = front / (flat + radius)
      const high = Math.max(top - eye.y, (top - eye.y) * shrink)
      const low = Math.min(now.y - eye.y, (now.y - eye.y) * shrink)
      centreAt.copy(eye).addScaledVector(to, front).y = eye.y + (high + low) / 2
      u.planeX.value.copy(right).multiplyScalar(wide * 1.01)
      u.planeY.value.set(0, (high - low) / 2, 0)
    } else {
      // Close to the storm or inside it: cover the view.
      const d = (camera.near ?? .1) * 3
      to.setFromMatrixColumn(camera.matrixWorld, 2).normalize().negate()
      right.setFromMatrixColumn(camera.matrixWorld, 0).normalize()
      up.setFromMatrixColumn(camera.matrixWorld, 1).normalize()
      centreAt.copy(eye).addScaledVector(to, d)
        .addScaledVector(right, d * e[8] / e[0]).addScaledVector(up, d * e[9] / e[5])
      u.planeX.value.copy(right).multiplyScalar(d * 1.02 / e[0])
      u.planeY.value.copy(up).multiplyScalar(d * 1.02 / e[5])
    }
    u.eye.value.copy(eye)
    u.farthest.value = Math.hypot(flat + radius, Math.max(Math.abs(top - eye.y), Math.abs(eye.y - now.y)))
    u.foot.value.set(now.x, now.y, now.z, now.time)
    u.form.value.set(Math.max(.01, now.wind), R, now.moisture, now.dust)
    u.bend.value.set(now.leanX, now.leanZ, now.sway, now.phase)
    u.bounds.value.set(now.cloudBase, top, radius, 0)
    u.look.value.set(.0105 * detail * (38 / R) ** .8, density * 38 / R, height * .5 * (camera.aspect || 1), height * .5)
  }

  function shade(state, air) {
    const s = state ?? {}, sun = s.sun ?? { x: .4, y: .3, z: .5 }
    const tint = s.tint ?? { r: 1, g: .9, b: .75 }, h = s.horizon ?? { r: .5, g: .55, b: .6 }
    const day = 2.3 * (s.sunlight ?? .6), charge = s.charge ?? 0, hit = s.strike
    u.sunTo.value.set(sun.x, Math.max(.02, sun.y), sun.z).normalize()
    u.sunRadiance.value.setRGB(tint.r * day, tint.g * day, tint.b * day)
    u.skyRadiance.value.setRGB(h.r * .24, h.g * .245, h.b * .25)
    u.deckRadiance.value.setRGB(h.r * .13, h.g * .145, h.b * .17)
    u.airColour.value.copy(air?.color ?? h)
    u.bounds.value.w = air?.density ?? (.0003 + .002 * (s.fog ?? 0))
    if (hit?.source) {
      u.flashAt.value.set(hit.source.x, hit.source.y * .8, hit.source.z, 260)
      u.flashRadiance.value.set(.72, .82, 1, 2 * charge)
    } else u.flashRadiance.value.w = 0
  }

  function scatter() {
    group.updateWorldMatrix(true, false)
    inverse.copy(group.matrixWorld).invert()
    to.set(now.x - eye.x, 0, now.z - eye.z).normalize()
    let count = 0
    for (let i = 0; i < debris; i++) {
      debrisAt(vortex, i, now.time, now, item)
      if (!item.live || item.appear <= 0) continue
      const c = column(now, item.height, ring)
      const dx = item.x - c.x, dz = item.z - c.z
      // Pieces are drawn after the volume. Drop those the funnel would hide.
      if (dx * to.x + dz * to.z > 0 && Math.abs(dx * to.z - dz * to.x) < c.funnel * .85) continue
      at.set(item.x, item.y, item.z)
      const length = (.35 + 2.6 * item.size ** 3) * (.5 + now.radius / 76) * item.appear
      if (item.pick < .45) size.set(length, length * .05, length * .45)
      else if (item.pick < .75) size.set(length * 1.5, length * .09, length * .09)
      else size.setScalar(length * .36)
      turn.setFromEuler(euler.set(item.spinA, item.spinB, item.spinA * .6))
      pieces.setMatrixAt(count, matrix.compose(at, turn, size).premultiply(inverse))
      const v = .55 + .9 * item.heavy * item.pick
      pieces.instanceColor.setXYZ(count++, v, v * (.94 + .1 * item.size), v * (.86 + .2 * item.size))
    }
    pieces.count = count
    pieces.visible = count > 0
    upload(pieces.instanceMatrix, count)
    upload(pieces.instanceColor, count)
  }

  function upload(attribute, count) {
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0, count * attribute.itemSize)
    attribute.needsUpdate = true
  }

  function cast() {
    caster.visible = cloud.visible
    caster.matrix.copy(inverse)
    const top = now.cloudBase - now.y
    for (let j = 0, i = 0; j <= rings; j++) {
      // Rings gather near the top, where the funnel flares.
      const h = top + (now.tip - top) * (j / rings) ** 2, c = column(now, h, ring)
      for (let k = 0; k <= sides; k++, i++) {
        const a = k / sides * 2 * Math.PI
        hull.setXYZ(i, c.x + c.funnel * Math.cos(a), now.y + h, c.z + c.funnel * Math.sin(a))
      }
    }
    hull.needsUpdate = true
    veil.visible = now.dust > .02
    if (!veil.visible) return
    veil.matrix.copy(inverse)
    veil.material.alphaTest = 1 - .62 * now.dust
    tears.offset.x = now.wind / now.radius * .6 * now.time / (2 * Math.PI) % 1
    const high = now.radius * (1.5 + 1.1 * now.dust)
    for (let j = 0, i = 0; j <= 6; j++) {
      const h = high * (1 - j / 6), c = column(now, h, ring), r = now.radius * 1.15 + .62 * h
      for (let k = 0; k <= sides; k++, i++) {
        const a = k / sides * 2 * Math.PI
        sheet.setXYZ(i, c.x + r * Math.cos(a), now.y + h, c.z + r * Math.sin(a))
      }
    }
    sheet.needsUpdate = true
  }

  /** Pose and light the storm for this camera. Call before every render. */
  function update(camera, state, { height = 1080, air } = {}) {
    if (disposed) return
    if (!camera?.isCamera) throw new TypeError('Supply a Three.js camera')
    if (!Number.isFinite(height) || height <= 0) throw new RangeError('Expected a positive output height in pixels')
    camera.updateWorldMatrix(true, false)
    place(camera, height)
    shade(state, air)
    cloud.visible = now.wind > 8
    scatter()
    cast()
  }

  /** Copy a weather state and add the turning deck. With a position, also add
   * the storm's wind there. */
  function applyTo(state, position, out = {}) {
    Object.assign(out, state)
    const top = column(now, now.cloudBase - now.y, ring)
    out.vortex = { x: top.x, z: top.z, radius: now.radius * 22, time: now.time, rate: .06,
      weight: Math.min(1, Math.max(0, (now.wind - 8) / 36)) }
    if (!position) return out
    const w = windAt(now, position.x, position.y ?? now.y + 2, position.z, air3)
    out.windX = (state.windX ?? 0) + w.x
    out.windZ = (state.windZ ?? 0) + w.z
    return out
  }

  function dispose() {
    if (disposed) return
    disposed = true
    group.removeFromParent()
    cloud.geometry.dispose()
    material.dispose()
    noise.dispose()
    for (const mesh of [caster, veil]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    tears.dispose()
    pieces.geometry.dispose()
    pieces.material.dispose()
    pieces.dispose()
  }

  return { group, vortex, state: now, setTime, update, applyTo, dispose,
    wind: (x, y, z, out) => windAt(now, x, y, z, out) }
}
