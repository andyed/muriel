// SPDX-License-Identifier: MIT
import { dressPier } from './set.mjs';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createWeather, createWeatherSky, prepareSky, skyReflection,
  createPrecipitation, createDirectedStrikes } from 'allweatherjs';

// Water: a flat plane whose normals come from directional waves with analytic
// slopes, evaluated at an explicit time. It reflects the AllWeatherJS sky,
// adds a sun glint, shows sand through the shallows using the beach's seabed
// depth, and draws a thin swash line at the waterline. The shading follows the
// structure of the AllWeatherJS demo water (reflection lookup, Schlick Fresnel,
// sun lobes). The page splices in skyReflection and the seabed function.
const WATER_VERT = `
varying vec3 site;
#ifdef MIRROR
varying vec4 projected;
#endif
#ifdef MIRROR
uniform mat4 textureMatrix;
#endif
void main() {
  #ifdef MIRROR
  projected = textureMatrix * vec4(position, 1.);
  #endif
  vec4 w = modelMatrix * vec4(position, 1.);
  site = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const WATER_FRAG = `
precision highp float;
varying vec3 site;
#ifdef MIRROR
varying vec4 projected;
#endif
#ifdef MIRROR
uniform sampler2D tDiffuse;
uniform float flash;
#endif
uniform mat3 toView;
uniform vec3 sunDir, sunColor, horizon;
uniform float waveTime;
/*SKY*/
/*SEABED*/
// (amplitude m, wavelength m, heading rad, speed factor)
const vec4 W[5] = vec4[5](vec4(.06, 7., .3, 1.), vec4(.035, 3.1, -.5, 1.3),
  vec4(.02, 1.7, 1.1, 1.7), vec4(.011, .83, -1.2, 2.2), vec4(.006, .41, .7, 2.9));
// Each wave fades out with distance in proportion to its wavelength, before
// it shrinks below a pixel and aliases into glitter.
vec2 slope(vec2 p, float dist) {
  vec2 g = vec2(0.);
  for (int i = 0; i < 5; i++) {
    vec2 dir = vec2(cos(W[i].z), sin(W[i].z));
    float k = 6.2831853 / W[i].y;
    float fade = 1. - smoothstep(W[i].y * 6., W[i].y * 30., dist);
    g += fade * W[i].x * k * dir * cos(k * dot(dir, p) - W[i].w * k * waveTime * .3);
  }
  return g;
}
void main() {
  vec3 ray = normalize(site - cameraPosition);
  float dist = length(site - cameraPosition);
  vec2 g = slope(site.xz, dist);
  #ifdef MIRROR
  vec2 p = site.xz;
  p += vec2(sin(p.y * .57 + p.x*.28 + waveTime), cos(p.x*.51 - waveTime)) * .58;
  g = slope(p, dist) + .66*slope(p.yx * .83, dist).yx;
  #endif
  vec3 N = normalize(vec3(-g.x, 1., -g.y));
  vec3 R = reflect(ray, N);
  R.y = abs(R.y);
  vec3 sky = min(weatherReflection(toView * R), vec3(3.));
  #ifdef MIRROR
  vec2 uv = projected.xy / projected.w + vec2(g.x, g.y) * .055;
  vec4 reflected = texture2D(tDiffuse, uv);
  sky = sky * (1. - reflected.a) + reflected.rgb;
  #endif
  float fresnel = .02 + .98 * pow(1. - clamp(-dot(ray, N), 0., 1.), 5.);
  float depth = seabedDepth(site.xz);
  vec3 deep = horizon * vec3(.05, .09, .11);
  vec3 sand = vec3(.36, .29, .18) * (.35 + .65 * max(sunDir.y, 0.)) + horizon * .05;
  vec3 body = mix(sand, deep, 1. - exp(-depth * 2.2));
  vec3 col = mix(body, sky, fresnel);
  #ifdef MIRROR
  col = mix(col * vec3(.52,.75,.88), vec3(.119,.149,.19), smoothstep(42.,160.,dist));
  col += vec3(.3,.45,.68) * flash * pow(max(0.,dot(R,normalize(vec3(18.,7.,-54.)))),55.)
    * (1. - smoothstep(55.,135.,dist));
  #endif
  float h = max(0., dot(R, sunDir));
  col += sunColor * (pow(h, 120.) * .6 + pow(h, 900.) * 5.);
  float swash = 1. - smoothstep(0., .05, depth);
  col = mix(col, vec3(.85, .88, .9) * (.4 + .6 * max(sunDir.y, 0.)), swash * .6);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export default async function shoreScene({ THREE: T, renderer, scene, camera, width, height, seed, cues, data: R }) {
  const loader = new T.ObjectLoader();
  const models = R.models.map(json => loader.parse(json));
  const sun = new T.DirectionalLight(), fill = new T.HemisphereLight();
  scene.add(sun, sun.target, fill);
  const weather = createWeather({ preset: R.preset, hour: R.hour, seed, timeScale: 0, transition: 0, flashes: false });
  const fields = await prepareSky({ worker: false });
  const sky = await createWeatherSky({ renderer, scene, camera, fields, quality: 'high' });
  const waterUniforms = { ...sky.reflection, flash: { value: 0 }, toView: { value: new T.Matrix3() },
    sunDir: { value: new T.Vector3() }, sunColor: { value: new T.Color() },
    horizon: { value: new T.Color() }, waveTime: { value: R.waveTime } };
  const plane = new T.PlaneGeometry(4000, 4000);
  const water = R.storm ? new Reflector(plane, { textureWidth: width, textureHeight: height, multisample: 0 })
    : new T.Mesh(plane, new T.ShaderMaterial());
  Object.assign(water.material.uniforms, waterUniforms);
  water.material.vertexShader = WATER_VERT;
  water.material.fragmentShader = WATER_FRAG.replace('/*SKY*/', skyReflection).replace('/*SEABED*/', R.seabed);
  water.rotation.x = -Math.PI / 2;
  scene.add(water);
  let rain, bolt, key;
  if (R.storm) {
    key = dressPier(T, scene);
    rain = createPrecipitation({ scene, seed, quality: 'high',
      groundAt: (x,z) => Math.abs(x) < 1 && Math.abs(z) < 5 ? 2.235 : Math.max(0, .12 * (z - 3)) });
    bolt = createDirectedStrikes({ scene, glow: .024, radiance: 10, strikes: [{ seed, time: cues.find(c => c.id === 'strike').seconds,
      start: { x: 28, y: 52, z: -61 }, end: { x: 18, y: 0, z: -54 }, width: .055, sway: .14, forks: 10 }] });
    water.material.defines.MIRROR = 1;
    // Only opaque scenery goes into the planar pass. Use its coverage
    // over the moving sky lookup, never a second screen-space sky.
    const reflect = water.onBeforeRender;
    water.onBeforeRender = function (...args) {
      const alpha = renderer.getClearAlpha();
      sky.sky.visible = rain.group.visible = bolt.group.visible = false;
      renderer.setClearAlpha(0);
      try { reflect.apply(this, args); }
      finally {
        renderer.setClearAlpha(alpha);
        sky.sky.visible = rain.group.visible = bolt.group.visible = true;
      }
    };
  }
  let state = weather.state;
  const eye = new T.Vector3();
  for (let i = 0; i < R.settleSteps; i++) state = weather.update(R.step, eye);

  function light(s) {
    sun.position.set(s.sun.x, s.sun.y, s.sun.z).multiplyScalar(50);
    sun.color.setRGB(s.tint.r, s.tint.g, s.tint.b, T.LinearSRGBColorSpace);
    sun.intensity = 3 * s.sunlight;
    fill.color.setRGB(s.horizon.r, s.horizon.g, s.horizon.b, T.LinearSRGBColorSpace);
    fill.groundColor.setHex(R.water);
    fill.intensity = 1.5 * s.ambient + .05;
    waterUniforms.sunDir.value.set(s.sun.x, s.sun.y, s.sun.z);
    waterUniforms.sunColor.value.setRGB(s.tint.r, s.tint.g, s.tint.b, T.LinearSRGBColorSpace)
      .multiplyScalar(s.sunlight);
    waterUniforms.horizon.value.setRGB(s.horizon.r, s.horizon.g, s.horizon.b, T.LinearSRGBColorSpace);
  }
  return {
    info: { sun: [state.sun.x, state.sun.y, state.sun.z], clouds: state.clouds, fog: state.fog },
    update({ index, dt, time, variant = 1, still }) {
      if (index === 0) scene.add(models[variant]);
      waterUniforms.toView.value.setFromMatrix4(camera.matrixWorldInverse);
      waterUniforms.waveTime.value = R.waveTime + time;
      state = weather.update(dt, camera.position);
      if (bolt) {
        bolt.setTime(time);
        bolt.update(camera, { height });
        waterUniforms.flash.value = bolt.lights[0].intensity;
        key.intensity = .8 + 5 * bolt.lights[0].intensity;
        state = bolt.applyTo(state);
        rain.update(camera, state, dt);
      }
      light(state);
      fill.intensity += 1.6 * state.charge;
      if (index === 0) {
        sky.invalidateHistory();
        for (let i = 0; i < R.warmFrames - (still ? 1 : 0); i++) sky.update(state);
      }
      sky.update(state);
    },
  };
}
