# Rendering the sky

The controller draws an opaque background at the far depth, with depth writes disabled. Geometry and particles still render in the host scene. The sky has no world mesh to pick, no imported environment map and no built-in controls. The application owns the camera, frame loop, scene lights, exposure, fog on materials and final output.

## Inputs and ownership

```js
import { createWeather, createWeatherSky, prepareSky } from 'allweatherjs'

const weather = createWeather({ seed: 94 })
const fields = await prepareSky()
const sky = await createWeatherSky({
  renderer, camera, scene, fields, quality: 'medium'
})
```

Use a Three.js scene and a perspective camera in metres with +Y up. A WebGL renderer needs WebGL 2 and `EXT_color_buffer_float`. A WebGPU renderer needs a real WebGPU backend. See the [native renderer guide](webgpu.md) for node materials, camera changes and depth configuration.

`prepareSky()` is optional. Calling it before the scene is ready lets the application overlap sky preparation with asset work. It returns a promise for the daylight and density byte arrays. A module worker does the baking where available. If worker creation fails the package retries on the main thread. `prepareSky({worker:false})` bakes on the calling thread, including under Node. This can take a noticeable fraction of a second. Treat the results as immutable and keep the original buffers attached when sharing them. Each sky owns its textures.

An ESM-aware bundler needs to resolve worker and audio URLs relative to their source files. When developing against an installed package in Vite, add `optimizeDeps: { exclude: ['allweatherjs'] }` if dependency prebundling changes those relative URLs. For a strict content security policy, permit same-origin module workers or supply the fields yourself. See [sound](sound.md) for the audio worklet.

## Frame order

1. Move the camera and update its projection when the viewport changes.
2. Call `weather.update(dt, camera.getWorldPosition(eye))` once. Pass seconds and a reusable vector. Update application lights and surface responses from this state.
3. Call `sky.update(state)`. Pass an optional second argument such as `'high'` for a per-update quality override. The sky updates the cloud shadow map, traces the volume and resolves its history before returning.
4. Update [precipitation](precipitation.md) and [sound](sound.md) as needed. Render the scene once through the application's normal renderer or composer.

Pass a new perspective camera with `sky.setCamera(next)` before its first update. Use `sky.invalidateHistory()` for an edit that should discard earlier samples. Simultaneous independent views need separate sky controllers and a way to isolate their background meshes. A single background is not a stereo or cubic capture. To remove it, call `sky.dispose()`. This releases its passes, textures and render targets. Dispose the renderer separately.

When replacing a scene that used the shared reflection and shadow maps,
`sky.invalidateHistory({ releaseTargets: true })` also disposes the resolved
sky and cloud shadow target allocations. Keep the existing uniform references
and call `sky.update` before using them again. For a clock edit or a camera
cut, `sky.invalidateHistory()` retains the allocations.

### Local mist

The root export `localAirGLSL` supplies fragment helpers for a short segment
between eye and surface. `awMistDepth(distanceMetres, heightChange, density, falloff)`
integrates extinction from the eye. Height change is signed in metres. Density
and height falloff are in inverse metres. Zero falloff gives homogeneous fog.

`awAirColour(surface, ambient, beam, mu, depth, visibility)` combines linear
colours with that optical depth. Supply the cosine between the view ray and
light direction as `mu`, and the lit fraction of optical depth in the range
0–1 as `visibility`. The host supplies occlusion, world-space positions and
depth reconstruction for its own projection. The shader string binds no textures.

## Resolution and cost

| Quality | Maximum trace height | Primary steps while moving | Light samples per occupied step | Shadow width |
| --- | ---: | ---: | ---: | ---: |
| low | 216 | 24 | 3 | 144 |
| medium | 432 | 48 | 5 | 256 |
| high | 768 | 76 | 6 | 384 |

The width follows the actual projection. Ultra-wide views reduce the height to limit total work. A fresh view traces the full target at 1.5 times the nominal steps. Coherent motion uses a smaller, offset tracing viewport and reprojects the previous radiance using cloud distance, wind and camera motion. Repeating an unchanged state and camera reuses the result. Inspect `sky.stats()` for target dimensions, samples, shadow writes and history counters. The caps are independent of canvas pixel ratio.

Three half-float RGBA images hold the current trace and two alternating resolved frames. At 1365 × 768 these colour targets alone occupy about 24 MiB. Additional memory includes the density volume, field map, daylight table, shadow atlas, shader programs and renderer overhead. Test the most expensive weather and the first frame after a cut on the actual device.

### Optional cloud layers

Pass a [cloudscape](weather.md#cloud-layers-and-showers) to the weather controller. The sky reads it from the usual `sky.update(state)` call. The low cloud is a volume shared by the view, sunlight and shadow atlas. The middle layer at 1,050 m and high fibres at 1,550 m are thin, independently drifting shells. Their coverage and dusk colours are approximations for views below them. The upper sheet attenuates direct lighting globally. Only the low volume casts detailed shadows.

`sky.stats().layers` reports three layers for that layout and two for the original sky. The first use of either layout compiles its own trace and shadow shaders. The two share the render targets above. Changing layout clears the history so earlier clouds cannot bleed into a new scene. A shower uses the same shadow atlas for the distant rain path. Its rainbow follows the antisolar direction and fades with the visible droplet column.

## Lighting geometry

The sky follows the solar vector in the state. Update the host directional light in the same frame and use linear-sRGB colours. A material that only samples `scene.environment` cannot see a screen background. For an opaque WebGL shader, supply the shadow uniforms by reference and include the GLSL functions once.

```js
import { shadowLookup, airShafts, airProfile, aerialPerspective } from 'allweatherjs'
import { Vector4 } from 'three'

const weatherUniforms = {
  ...sky.shadowUniforms,
  layers: { value: new Vector4() }
}
const weatherGLSL = [shadowLookup, airShafts, aerialPerspective].join('\n')

// Before rendering each frame
airProfile(weather.state, 0, weatherUniforms.layers.value)
```

Keep the uniform references when changing weather layouts. If you bind `airShafts` manually, include `cloudPath` from `sky.shadowUniforms`. A positive value controls scattering per metre through the lower air. Zero selects the original integration.

```glsl
// Declare uniform vec4 layers in the material. Pass world positions.
vec3 ray = normalize(worldPosition - cameraPosition);
float d = distance(worldPosition, cameraPosition);
float forward = max(0., dot(ray, directionToSun));
float visible = 1. - cloudShadow(worldPosition);
vec3 surface = ambientContribution + visible * directContribution;
float tr = weatherTransmission(layers, d, cameraPosition.y, worldPosition.y);
vec3 lit = weatherAir(surface, horizon, coolFill, sunlight, tr, forward, energy, fog);
lit += sunWindow(cameraPosition, ray, d, forward);
```

`cloudShadow` returns occlusion. Apply it to direct illumination. The map follows the camera and fades at its boundaries. `sunWindow` estimates forward scattering between the eye and the surface. The two functions share the light-space field. `weatherAir` expects linear light and a fog amount in [0, 1]. Choose the altitude of the low layer with the second argument to `airProfile`. For a CPU query use `transmission(profile, distance, y0, y1)`. Avoid applying two independent fog models to the same segment.

## Atmosphere with multiple scattering

This option is off by default. It replaces the clear sky, the horizon band and the air in front of clouds with one model. Sky and distant terrain then match at noon, at dusk and from a height of several kilometres.

```js
const sky = await createWeatherSky({ renderer, scene, camera, atmosphere: true })
Object.assign(material.uniforms, sky.airUniforms)
```

```glsl
// Include the exported airPerspective string.
// viewPosition = (modelViewMatrix * vec4(position, 1.)).xyz
vec3 lit = awAerial(surface, gl_FragCoord.xy / resolution, -viewPosition.z);
```

`awAerial` takes linear light, a screen position from the lower left and a depth along the view axis in metres. `vec4 awAir(vec2 screen, float depth)` returns the value itself: light scattered in since the camera as RGB in linear Rec. 709, and mean transmittance as alpha. The result is `surface * a + rgb`. Apply it first, then any local fog of your own. Use it instead of the clear part of `weatherAir`. Rain and fog are still separate: set `layers.y` to zero, subtract `.000015` from `layers.z`, then call `weatherAir` on the result. The volume reaches 120 km. Water and glass can read it at their own depth. Rays come from `projectionMatrixInverse` and `matrixWorld`, so call `sky.update` again after each sub-frame offset of the camera or projection when the result has to be exact. For a slow camera one update per frame can be enough: in one test with 16 exposures at 1080p the picture differed by at most 3 of 255 levels and took 28 instead of 180 ms. With node materials, use `createAirPerspective` from [`allweatherjs/air-gpu`](webgpu.md).

Two static tables take 0.3 to 0.7 s to build, in a worker where available. To build them ahead of time, pass the result of `prepareAtmosphere()` as `atmosphere`. At 1920 × 1080 and high quality the option added 0.2 to 1.2 ms per fresh frame on an RTX 3080 Laptop GPU.

`state.horizon` and the host's lights do not follow the new model. Below a closed deck the sky still uses `state.horizon`. One exposure, a function of solar elevation, scales the air. The sky stays a background, so clouds below the camera do not appear in front of terrain. Hills cast no shadow into the air, so a sun behind a ridge still brightens the air in front of it.

## Reflections

Spread `sky.reflection` into a WebGL material's uniforms and include the exported `skyReflection` GLSL string. `weatherReflection(ray)` takes a unit reflected direction in **view space**. Compute it from a world ray using `mat3(viewMatrix)` for a rigid camera. The result is linear RGB. For example, blend it with the water body colour using a Fresnel term. The [demo water](../demo/valley.js) uses this helper.

The two resolving images alternate. Keep the uniform objects by reference so consumers follow the current texture. A native node binding also needs to follow the changing value. This lookup fades to the horizon outside the sky view. It contains neither buildings nor trees and cannot reveal missing offscreen scenery. A host may combine it with local screen-space reflections or a probe. Alpha stores an estimated optical distance and carries no surface opacity.
