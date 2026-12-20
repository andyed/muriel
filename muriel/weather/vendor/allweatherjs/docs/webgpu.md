# WebGPU sky and cloud shadows

Use the same Three.js version for the renderer, nodes and application.
Serve the application on HTTPS or localhost and use a browser with a
WebGPU adapter.

## Render the sky

```js
import { PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu'
import { createWeather, createWeatherSky } from 'allweatherjs'

const renderer = new WebGPURenderer({ antialias: true })
await renderer.init()
const scene = new Scene()
const camera = new PerspectiveCamera(55, 16 / 9, .05, 2000)
camera.position.set(0, 1.7, 0)
renderer.setSize(960, 540)
document.body.append(renderer.domElement)

const weather = createWeather({ preset: 'fair', hour: 16 })
const sky = await createWeatherSky({ renderer, scene, camera, quality: 'medium' })
let previous
renderer.setAnimationLoop(ms => {
  const dt = (ms - (previous ?? ms)) / 1000
  previous = ms
  sky.update(weather.update(dt, camera.position))
  renderer.render(scene, camera)
})
```

The sky controller adds a depth-tested background to the supplied scene.
The application owns the canvas, final render and colour management.
Call `sky.update(state)` after moving the camera. Use
`sky.update(state, 'high')` to change the quality. Call
`sky.invalidateHistory()` after a cut that should discard earlier samples.
During teardown, stop the animation loop and call `sky.dispose()` before
disposing the renderer.

The native path needs `renderer.backend.isWebGPUBackend` after initialization.
If the browser cannot provide it, use a Three.js `WebGLRenderer` with
`EXT_color_buffer_float` and the same sky API. The WebGL compatibility backend
inside `WebGPURenderer` cannot compile the native WGSL stages. The sky reports
an error in that configuration.

## Air in front of node materials

With `atmosphere: true` the sky also fills a small volume with the air in the camera's view.

```js
import { createAirPerspective } from 'allweatherjs/air-gpu'

const air = createAirPerspective(sky.airUniforms)
material.colorNode = air(litColour)       // an unlit node material
// For lit materials: material.outputNode = vec4(air(output.rgb), output.a)
```

The depth along the view axis defaults to `-positionView.z` and the position to `screenUV`. Both can be passed as the second and third argument.

## Switch cameras and crop the view

The sky follows one `PerspectiveCamera` at a time. Call `setCamera` before
the first update for a different camera. This resets the history once.
Calling it again with the same camera keeps the existing samples. For
a cut on the same camera, call `invalidateHistory()` explicitly.

```js
import { Vector3 } from 'three'

const eye = new Vector3()
const detail = new PerspectiveCamera(61, 16 / 9, .05, 700)
cameraRig.add(detail)
detail.zoom = 1.15
detail.filmOffset = -1.6
detail.setViewOffset(1280, 720, 128, 113, 736, 552)
sky.setCamera(detail)

// After moving the rig each frame
const state = weather.update(dt, detail.getWorldPosition(eye))
sky.update(state)
renderer.render(scene, detail)
```

Match the output viewport to the crop's aspect ratio. `setViewOffset`
updates the projection matrix. After changing `zoom`, `filmOffset` or
`fov` directly, call `updateProjectionMatrix()` before updating the sky.
Use world coordinates for the weather observer on parented cameras.
The sky reads the same projection and parent transform as the scene,
including asymmetric frusta. Orthographic and array cameras are unsupported.

The sky mesh respects Three.js layers and ignores raycasts. If your camera
omits layer 0, call `sky.sky.layers.set(index)` with a visible layer.
Run `sky.update` before the scene draw. Its offscreen passes restore the
host render target, cube face, mip level, viewport, scissor and XR flag.

## Shade an existing mesh

The optional adapter returns a TSL float between zero and one. Zero means
unobstructed direct light. The following example attenuates only the direct
term in a simple material, keeping ambient light visible under a cloud.

```js
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { color, positionWorld } from 'three/tsl'
import { createCloudShadow } from 'allweatherjs/shadow-gpu'

const cloudShadow = createCloudShadow(sky.shadowUniforms)
const direct = color(0xffeacb).mul(.7)
const ambient = color(0x899eb4).mul(.3)
const material = new MeshBasicNodeMaterial()
material.colorNode = ambient.add(direct.mul(cloudShadow(positionWorld).oneMinus()))
mesh.material = material
```

`cloudShadow()` defaults to `positionWorld`. Supply a different world-space
position node for a custom receiver. The function follows the current light
axes, map centre, strength and texture. Keep it when the weather changes.
The GPU atlas uses the same coordinate order as the WebGL `shadowLookup`
helper. Use the adapter directly, with no additional Y flip. Like the sky,
the adapter assumes +Y up and world distances in metres.

## Rendering details

The native backend loads on demand. It translates the library's four GLSL
passes using the Three.js transpiler and binds WGSL functions through TSL.
Only the translated source is cached. Each sky owns its textures, uniform
bindings and history. The render loop stays on one graphics device without
reading pixels back to the CPU.

Both backends use the same RG8 volume levels, solar data, precipitation
columns, light atlas and camera reprojection. Noise mipmaps are built from
the initial field in memory and uploaded once per graphics context. This
avoids differences between driver-generated 3D mipmaps. Moving views trace
at reduced resolution and accumulate radiance and extinction distance.
Unchanged views reuse the resolved image. `sky.stats()` reports target and
trace dimensions, history counters and shadow updates. A WebGL context
restore invalidates the first frame and light atlas. If a WebGPU device is
lost, recreate the renderer and its sky.

## Verify a source checkout

Install the development dependencies and Chromium in the repository. Run
the browser test on the available adapter or use the software option for
headless environments.

```sh
npm ci
npx playwright install chromium
npm run test:webgpu
npm run test:webgpu -- --software
npm run test:webgpu -- --software --reversed-depth
```

The test builds the public package entry with Vite in memory. It compares
linear RGB output for stationary and moving daylight, rain, snow, night and
a separate material receiving the cloud shadow. The test also swaps a
shadow texture, reverses a light axis and forces a WebGL context restore.
It switches to a zoomed, off-axis camera under a scaled rig, checks a
nested render target's viewport and scissor, and verifies that a plane
45 cm in front of the camera occludes the sky. The test checks renderer
resource counts after disposal. The optional reversed depth test needs
the WebGL `EXT_clip_control` extension.

The comparison reports mean absolute error in 8-bit channel values and the
fraction of samples differing by more than 12. Software results validate
rendering and shader compilation. They do not measure graphics hardware
performance.

## Tested versions

The browser check passed with Three.js 0.185.1, 0.186.1 and 0.187.0.
Each run used an unpacked npm tarball of AllWeatherJS in a separate
consumer, Vite 8.2.2, Playwright 1.62.1 and Chromium 151.0.7922.34 on
Linux. SwiftShader provided the WebGL2 and native WebGPU implementations.
All ten comparisons passed with conventional and reversed depth on each
version. These include the replacement atlas, off-axis view and moving zoom.
The same builds passed the WebGL context restore and the precipitation,
camera and sky unit tests.

When upgrading Three.js, rerun these checks. The native backend depends
on the Three.js WGSL encoder and on how its renderer uploads 3D textures.
