<h1 align="center">AllWeatherJS</h1>
<p align="center">Procedural skies, rain, snow and stereo sound for <strong>Three.js</strong> · WebGPU &amp; WebGL 2</p>

<p align="center">
  <a href="https://github.com/maxliebscher/AllWeatherJS/stargazers"><img src="https://img.shields.io/github/stars/maxliebscher/AllWeatherJS?style=flat-square&amp;labelColor=1e2433&amp;color=d9ae74" alt="GitHub stars"></a>
  <a href="https://github.com/maxliebscher/AllWeatherJS/releases"><img src="https://img.shields.io/github/package-json/v/maxliebscher/AllWeatherJS?style=flat-square&amp;labelColor=1e2433&amp;color=434b63&amp;label=version" alt="Version"></a>
  <a href="https://github.com/maxliebscher/AllWeatherJS/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-434b63?style=flat-square&amp;labelColor=1e2433" alt="License MIT"></a>
  <a href="https://threejs.org"><img src="https://img.shields.io/badge/three.js-r185%E2%80%93r188-434b63?style=flat-square&amp;labelColor=1e2433&amp;logo=threedotjs" alt="three.js r185 to r188"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/"><img src="https://img.shields.io/badge/WebGL%202%20%2B%20WebGPU-434b63?style=flat-square&amp;labelColor=1e2433" alt="WebGL 2 and WebGPU"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/"><img src="https://img.shields.io/badge/live-demo-434b63?style=flat-square&amp;labelColor=1e2433" alt="Live demo"></a>
  <a href="https://github.com/sponsors/maxliebscher"><img src="https://img.shields.io/badge/%E2%99%A5-sponsor-d9ae74?style=flat-square&amp;labelColor=1e2433" alt="Sponsor"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/"><img src="docs/media/open-lab.svg" width="328" alt="Launch live demo"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/AllWeatherJS-Skies.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/skies.jpg">
    <img src="docs/media/skies.webp" width="100%" alt="Watch Skies, the AllWeatherJS trailer. A storm sweeps over the valley and snow gathers on the weather station. The film contains lightning.">
  </picture></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/AllWeatherJS-Skies.mp4"><strong>Skies · 26 seconds with sound and lightning</strong></a> ·
  <a href="https://maxliebscher.github.io/AllWeatherJS/AllWeatherJS-Launch.mp4">Launch trailer · 10 seconds</a> ·
  <a href="https://maxliebscher.github.io/AllWeatherJS/AllWeatherJS-Lightning.mp4">Lightning film · 21 seconds</a> ·
  <a href="https://maxliebscher.github.io/AllWeatherJS/AllWeatherJS.mp4">Valley film · 7 seconds</a> ·
  <a href="#weather-gallery">Weather gallery</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#api-guides">API guides</a> ·
  <a href="docs/webgpu.md">WebGPU</a> ·
  <a href="docs/research.md">Research notes</a> ·
  <a href="LICENSE">MIT license</a>
</p>

**Try the weather station.** Choose **Skies** to watch a [shower cross the valley](https://maxliebscher.github.io/AllWeatherJS/?sky=shelf), then choose **Sunbreak** or **Amber rain**. To see the glass freeze, start in [Winter ’98](https://maxliebscher.github.io/AllWeatherJS/?season=winter&time=16:43) and switch to **Skies → Afterglow** during playback. Snow retreats from the dial and meltwater gathers under the glass.

**Explore the storm effects.** Scrub through a [tornado](https://maxliebscher.github.io/AllWeatherJS/examples/tornado.html) or a [directed strike](https://maxliebscher.github.io/AllWeatherJS/examples/directed-strikes.html) in two standalone examples. Both start paused and contain bright flashes.

**[Play the storm front · 30 seconds live](https://maxliebscher.github.io/AllWeatherJS/?front)**. The gold **Storm front** button beside **Seasons** and **Skies** starts the sequence. Press it again to stop the countdown. Turn on sound and watch the far slope. A gust moves through the crowns, the wind falls away, then slanting rain reaches the overlook. Listen for the delay between lightning and thunder. Switch to [Trail](https://maxliebscher.github.io/AllWeatherJS/?front&view=grove) or [Leaf](https://maxliebscher.github.io/AllWeatherJS/?front&view=leaf) to see the same passage under the canopy.

**[Watch the lightning film with sound](https://maxliebscher.github.io/AllWeatherJS/AllWeatherJS-Lightning.mp4)** · Golden hour in time lapse, then two strikes in real time. Rendered in AllWeatherJS at 1080p60 with stereo thunder. Contains bright flashes. [Hold the closer strike in the demo](https://maxliebscher.github.io/AllWeatherJS/?front=17.113&time=17:46&paused).

<a href="https://maxliebscher.github.io/AllWeatherJS/AllWeatherJS-Lightning.mp4"><img src="docs/media/strike.webp" width="100%" alt="A fork of lightning emerges from the clouds and hits a forested slope through sheets of rain"></a>

AllWeatherJS gives your scene one weather simulation. The same wind moves the clouds, carries the rain and stirs the trees. The sky supplies cloud shadows and a reflection you can sample on water. Your materials can follow the water left on leaves, clothes and soil as each dries at its own rate.

## Weather gallery

Choose a picture to open that moment in the live demo. Drag to look around, scrub the clock to move the sun, or press **Space** to hold the weather still. **Home** restores the starting view, time and preset. The address bar keeps the settings you change, including the camera and pause state.

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/?season=summer"><img src="docs/media/summer.webp" width="49%" alt="August ’96. Sunlit green hills in the afternoon heat"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?season=autumn"><img src="docs/media/autumn.webp" width="49%" alt="Indian Summer. Low autumn sunlight under dark clouds"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?season=winter"><img src="docs/media/winter.webp" width="49%" alt="Winter ’98. Pink sunset over snow-covered firs"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?season=spring"><img src="docs/media/spring.webp" width="49%" alt="Wien 1900. Pink blossoms in morning light"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?season=after"><img src="docs/media/after.webp" width="49%" alt="After rain. A rainbow above mist lifting from the trees"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?season=blue"><img src="docs/media/blue.webp" width="49%" alt="Blue hour. Moonlight and drifting mist between the ridges"></a>
</p>

**Four seasons.** Each scene sets the day, sun angle, cloud field and initial moisture. Try the [autumn gale](https://maxliebscher.github.io/AllWeatherJS/?season=autumn&view=grove&time=16:38&speed=27) or [swirling snow](https://maxliebscher.github.io/AllWeatherJS/?season=winter&view=grove&preset=snow&time=09:31&snow=100&speed=9.5). Open **Weather controls** to change cloud cover, wind, precipitation and fog. Choose **Snow** to switch the rain slider to snowfall.

**Storm front** starts a single passage in autumn or, from August ’96, a [summer storm](https://maxliebscher.github.io/AllWeatherJS/?season=summer&front). Pause to share a particular instant, such as the [first flash](https://maxliebscher.github.io/AllWeatherJS/?front=9.83&paused). A second click stops the sequence. Choosing a scene, weather preset or weather slider returns control to you. Time, camera and quality remain adjustable during the passage.

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/?view=grove&amp;preset=clear&amp;time=16:50"><img src="docs/media/grove-clear.webp" width="49%" alt="Late light falling through the canopy onto a woodland trail"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?view=leaf&amp;preset=rain&amp;time=16:39"><img src="docs/media/leaf-rain.webp" width="49%" alt="Rain collecting on two overlapping chestnut leaves"></a>
</p>

**One shower at three distances.** Switch between **Valley**, **Trail** and **Leaf** while the weather continues. The woodland loads on demand. A drop can hit a leaf, merge with a second drop, slide to the edge and fall onto the leaf below. Switch to **Clear** during playback to see the surfaces dry.

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/?preset=clear&amp;time=18:03"><img src="docs/media/last-light.webp" width="49%" alt="Clear sky at 18:03, with the sun reflected between the wooded slopes"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?preset=fair&amp;time=18:31"><img src="docs/media/after-sunset.webp" width="49%" alt="Pink cloud edges above the same ridges at 18:31"></a>
</p>

**The last half-hour.** In [clear air](https://maxliebscher.github.io/AllWeatherJS/?preset=clear&time=18:03) the sunlight reaches the lake in a narrow strip. Move the clock past the moment the sun slips behind the ridge. The [cloud tops](https://maxliebscher.github.io/AllWeatherJS/?preset=fair&time=18:31) keep their colour long after the water has gone dark.

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/?preset=cloudy&amp;time=11:04"><img src="docs/media/cloud-bank.webp" width="49%" alt="A low bank of cloud above the green valley at 11:04"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?preset=cloudy&amp;time=17:19"><img src="docs/media/evening-clouds.webp" width="49%" alt="The same cloud cover lit from the west at 17:19"></a>
</p>

**One cloud bank, two sun angles.** Compare [late morning](https://maxliebscher.github.io/AllWeatherJS/?preset=cloudy&time=11:04) and [evening](https://maxliebscher.github.io/AllWeatherJS/?preset=cloudy&time=17:19) with the same seed. Turn up the wind and watch the shadow move downhill. The [shadow guide](docs/sky.md#lighting-geometry) shows how to put that light on your own terrain.

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/?preset=rain&amp;time=16:37"><img src="docs/media/rain.webp" width="49%" alt="Windblown rain over the dark forest"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?preset=snow&amp;time=17:40"><img src="docs/media/snow.webp" width="49%" alt="Snow falling over the lake and collecting on the trees"></a>
</p>

**Rain and snow.** Start with [drizzle](https://maxliebscher.github.io/AllWeatherJS/?preset=drizzle&time=10:24), then switch to [heavy rain](https://maxliebscher.github.io/AllWeatherJS/?preset=rain&time=16:37). In [snowfall](https://maxliebscher.github.io/AllWeatherJS/?preset=snow&time=15:12) the same control changes the density of the flakes. Supply ground and roof heights to catch drops on a path or keep them out of a doorway. See [local precipitation](docs/precipitation.md).

<p align="center">
  <a href="https://maxliebscher.github.io/AllWeatherJS/?preset=fog&amp;time=07:54"><img src="docs/media/morning-fog.webp" width="49%" alt="Near treetops emerging from valley fog in the morning"></a>
  <a href="https://maxliebscher.github.io/AllWeatherJS/?preset=clear&amp;time=20:15"><img src="docs/media/stars.webp" width="49%" alt="Stars over a dark silhouette of the forest at night"></a>
</p>

**Distance and darkness.** In the [morning fog](https://maxliebscher.github.io/AllWeatherJS/?preset=fog&time=07:54) bring the fog slider down slowly. The trees come into view one ridge at a time. Open the [night sky](https://maxliebscher.github.io/AllWeatherJS/?preset=clear&time=20:15) and look up.

## Quick start

Install the source from GitHub with a compatible Three.js version. For reproducible builds, pin the Git dependency to a commit and commit your lockfile.

```sh
npm install three@0.185.1 github:maxliebscher/AllWeatherJS
```

The package is ESM. Use one copy of Three.js across the renderer, node materials and your application. The supported range is `>=0.185.1 <0.189`.

```js
import * as THREE from 'three'
import { createWeather, createWeatherSky, createPrecipitation } from 'allweatherjs'

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 10000)
camera.position.set(0, 3, 0)
camera.rotation.x = 0.27

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setSize(960, 540)
renderer.toneMapping = THREE.ACESFilmicToneMapping
document.body.append(renderer.domElement)

const weather = createWeather({ preset: 'fair', seed: 2885, hour: 16 })
const sky = await createWeatherSky({ scene, renderer, camera })
const drops = createPrecipitation({ scene, groundAt: () => 0 })
const eye = new THREE.Vector3()
let last

renderer.setAnimationLoop(ms => {
  const dt = Math.min(0.1, (ms - (last ?? ms)) / 1000)
  last = ms
  const state = weather.update(dt, camera.getWorldPosition(eye))
  sky.update(state)
  drops.update(camera, state, dt)
  renderer.render(scene, camera)
})

// Example change after the viewer has seen the initial sky
setTimeout(() => weather.set('rain'), 8000)
```

The camera uses metres and a positive Y axis pointing up. In an existing scene, keep your own renderer and animation loop. Update the sky **before** drawing the scene. The sky has a separate linear HDR target and leaves final tone mapping to your renderer. Apply the state's sun direction, light factors and moisture to your scene. The [demo shaders](demo/valley.js) show how.

During teardown, stop the animation loop, dispose the precipitation and sky controllers and release any audio bus. Dispose the renderer when its owner is finished with it.

## API guides

| Guide | What it provides |
| --- | --- |
| [Weather](docs/weather.md) | Solar time, seasons, wind, seeded forecasts, localized rain, wetting and drying, lightning events |
| [Storm front](docs/weather.md#moving-storm-front) | A sampleable moving front, wind-driven crowns, lightning geometry, airborne particles and mist |
| [Directed strikes](docs/directed-strikes.md) | Scripted lightning between chosen points, with light data for the host scene |
| [Tornado](docs/tornado.md) | A scripted funnel with dust and debris, shaped by its wind and moisture |
| [Sky and air](docs/sky.md) | Volumetric clouds, twilight, moonlight, shadow projection, finite-path fog and sky reflections |
| [WebGPU](docs/webgpu.md) | Native renderer setup, TSL cloud shadows, camera rigs, render targets and backend checks |
| [Rain and snow](docs/precipitation.md) | Camera-relative particles, roof interception, ground impacts and quality budgets |
| [Drops on leaves](docs/runoff.md) | Moving receivers, coalescence, edge drips, drying and wet-surface shading |
| [Sound](docs/sound.md) | A procedural stereo AudioWorklet with shelter, runoff and distance-delayed thunder |
| [Research notes](docs/research.md) | Equations, approximations, references and limitations |

`allweatherjs/weather` and `allweatherjs/runoff` have no Three.js import. The `allweatherjs/sound` and `allweatherjs/precipitation` entry points can accept data from an existing simulation. The `allweatherjs/shadow-gpu` entry point is for native node materials.

### Changes in 0.3.0

- `createWeather({cloudscape})` places cloud streets, a low shelf, gaps in the deck and a moving shower in world space. A local shower drives `state.rain` at the observer while `state.front` retains the regional rate. See [cloud layers and showers](docs/weather.md#cloud-layers-and-showers). The original sky remains the default. The clock, seed, units and depth conventions are unchanged.
- In the demo, **Skies** switches the station keys to [Cumulus](https://maxliebscher.github.io/AllWeatherJS/?sky=drift), [Storm shelf](https://maxliebscher.github.io/AllWeatherJS/?sky=shelf), [Sunbreak](https://maxliebscher.github.io/AllWeatherJS/?sky=rays), [Amber rain](https://maxliebscher.github.io/AllWeatherJS/?sky=veil), [Twin bow](https://maxliebscher.github.io/AllWeatherJS/?sky=prism) and [Afterglow](https://maxliebscher.github.io/AllWeatherJS/?sky=embers). **Seasons** switches back. Both sets work in all three views.
- The glass station leaves space around the dial. Snow builds up on the keys, frost spreads from the edges and icicles drip as the station warms up. Pause holds the current surface. Adjusting the weather while paused shows the new setting immediately.
- Enable [multiple scattering](docs/sky.md#atmosphere-with-multiple-scattering) with `createWeatherSky({ renderer, scene, camera, atmosphere: true })`.
- `airShafts` reads an additional scalar, `cloudPath`. Pass [`sky.shadowUniforms`](docs/sky.md#lighting-geometry) by reference. Existing shader entry points and render targets are unchanged.
- The package root exports [`syncWorldSignals` and `createWeatherModule`](docs/weather.md#world-signals) for FeldenEngine. The package also declares its ES module entry in `main`.
- `createDirectedStrikes` places single heavy strikes at chosen times and positions and reports their light to the host. `createStrikeTimeline` supplies the same data without Three.js. The standard storm front still runs on its own timeline. See the [guide](docs/directed-strikes.md).
- `createTornado` draws a tornado on a scripted track. The sky turns and darkens its clouds around it through `state.vortex`. `createVortex` supplies the wind field without Three.js. See the [guide](docs/tornado.md).

### Changes in 0.2.1

- The optional `createLightning` controller now works with ordinary storms as well as a moving front. Read [`state.strike`](docs/weather.md#lighting-a-host-scene) to light a host scene. The leader, ground contact, returns and cloud afterglow share one event. Call [weather sound](docs/sound.md#connect-to-a-weather-simulation) from `onLightning` once for each strike.
- The front's second contact is closer to the observer at the default origin. The seeded branch shapes, timing of the light pulses and synthesized thunder changed. Both contact times, the simulation clock, units, depth conventions, public exports and shader entry points are unchanged.
- The demo's weather station shows solar time and wind speed. Its meter follows wind and precipitation until sound is enabled, then shows the audio spectrum. On touchscreens the keys, labels and immediate tap response share a single browser layer.

### Changes in 0.2.0

- Start an optional passage with `weather.setStormFront(createStormFront({ seed: 2026 }))`. Sample wind and rain elsewhere with `weather.stormFront.sample(state.passage.elapsed, x, z, out)` while a front is active. The renderer-free exports are available from `allweatherjs/weather` and `allweatherjs/storm-front`. The latter also exports `stormFieldGLSL`, `stormBendGLSL` and `writeStormUniforms`.
- `createLightning`, `createSquall` and `createMistBanks` are optional Three.js controllers with independent teardown. Import them from the package root or the `lightning`, `squall` and `mist` subpaths. No controller starts an animation loop or opens an audio context.
- The weather state adds `passage` and `rainbow`. The sky reads the new inputs internally. The existing `front` channel stays numeric. A passage uses its own seed and clock. The time step remains in seconds, all distances remain in metres and the depth convention follows the host. The standard sky, shadow and precipitation calls are unchanged.
- Weather sound accepts optional `gust` and signed `windPan` controls. Existing callers retain the original wind bed. See the [rendering example](docs/weather.md#rendering-a-front) and [sound guide](docs/sound.md).

### Woodland integration notes

- The root adds `createLeafRunoff`, `rainSkinGLSL` and `localAirGLSL`. The first two are also available from `allweatherjs/runoff` and `allweatherjs/rain-skin` respectively. The [example with a receiver](docs/precipitation.md#frame-a-close-shot) shows the frame order.
- Existing precipitation calls keep their defaults and seeds. Opt in to a local volume, independent rain and snow budgets, metric drop sizes, a receiver, a ring filter and per-camera exposure or focus. Distances use metres and time uses seconds. The optional fourth argument to `update` affects rendering only.
- Call `sky.invalidateHistory({ releaseTargets: true })` when retiring a scene that used the shared sky textures. Update the sky before sampling them again. The default call retains the allocations. Camera and depth conventions are unchanged.
- The woodland, seasonal colour, local gusts outside a passage and glass controls belong to the demo. The demo caps rendering at 60 Hz and stops drawing on idle paused frames. Small touchscreens default to medium quality at 30 Hz and one drawing pixel per CSS pixel. Its precipitation percentages describe visual intensity and do not measure millimetres per hour.

Use the [native WebGPU example](docs/webgpu.md#render-the-sky) for a node-material scene. The live demo tries WebGPU first on a secure origin, with WebGL 2 and floating-point colour buffers as a fallback. You can also try [WebGL 2](https://maxliebscher.github.io/AllWeatherJS/?renderer=webgl) or a [smaller cloud target](https://maxliebscher.github.io/AllWeatherJS/?quality=low).

The sky targets outdoor views near ground level and tracks one perspective camera at a time. It combines precomputed single scattering in clear air with an approximation of light inside clouds. Your application handles local geometry, surface shading and reflections of nearby objects. The [research notes](docs/research.md) explain the assumptions and limits.

## Run the demo locally

Use Node.js 24 and npm.

```sh
git clone https://github.com/maxliebscher/AllWeatherJS.git
cd AllWeatherJS
npm ci
npm run dev
```

Open the address printed by Vite. Add `?preset=rain&time=16:37&paused` for a repeatable starting point. The demo starts paused and suppresses lightning pulses if your browser requests reduced motion. Sound starts after you enable it.

<details>
<summary><strong>Build and test</strong></summary>

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser -- --software
npm run test:browser -- --software --webgpu --preview
npm run test:webgpu -- --software
node tools/lens.mjs --software --woodland
node tools/lens.mjs --software --woodland --reversed
npm pack --dry-run
```

The first browser check exercises the demo under WebGL. The second runs the production build on WebGPU. The `test:webgpu` suite compares both renderer paths, including camera changes, shadows and precipitation. Add `--reversed-depth` to that suite to check reversed depth. The lens checks cover both depth conventions in the woodland. Software-rendered comparisons test correctness. Measure performance on the devices and in the scenes you intend to support.

`npm run build:pages` prepares the demo, standalone examples, four films and licence notices in `dist/`. The npm tarball contains the runtime and guides.

</details>

## Credits

The valley, trees, weather field and stereo ambience are generated locally. [Skies](https://maxliebscher.github.io/AllWeatherJS/AllWeatherJS-Skies.mp4) follows a single continuous camera move through the valley, rendered in WebGL 2 and presented at 1920 × 1080 and 60 frames per second. The film uses a choreographed weather timeline, a detailed stand of spruce trees, a breakable crown and an original score. The live station has its own interactive weather, wind, rain and thunder.

[AllWeatherJS](LICENSE) and [Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE) use the MIT license.
