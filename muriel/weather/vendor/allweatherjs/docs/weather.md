# Weather simulation

Use `allweatherjs/weather` for a headless simulation. It imports no renderer or audio engine. The same state can drive several views. Advance it once per simulation tick.

```js
import { createWeather } from 'allweatherjs/weather'

const weather = createWeather({
  preset: 'fair',
  hour: 15.5,
  seed: 230,
  direction: 275,
  forecastEvery: 240,
  localRain: true,
  onLightning: event => console.log(event.id, event.time)
})

const observer = { x: 42, z: -130 }
weather.set('rain')
const state = weather.update(1 / 60, observer)
console.log(state.sun, state.windX, state.rain, state.wetness)
```

## Coordinates and clocks

All linear units are metres, time steps are seconds and angles passed to the simulation are degrees. Y points up. With `north = 0`, north is −Z and east is +X. `north` rotates the solar compass clockwise. `direction` is the direction the wind **travels towards**, clockwise from world −Z. For a wind coming from the west, pass 90. The wind does not rotate with the camera.

`hour` means local solar time. The sun crosses the meridian at noon. This is a seasonal lighting model, with a 365-day year and a simple offset moon. Civil time zones, longitude, lunar phases, refraction and astronomical ephemerides are outside its scope.

## Creation options

| Option | Default | Meaning |
| --- | --- | --- |
| `preset` | `'fair'` | A preset name or a partial set of controls over fair weather |
| `hour`, `day` | 17:40, 225 | Fractional solar hour and day of year, wrapped on input |
| `latitude`, `north` | 39, 0 | Latitude in [−90, 90] and compass rotation |
| `season` | 0 | Forecast season, summer 0, spring 1, autumn 2, winter 3 |
| `direction` | 249 | Wind bearing in world coordinates |
| `timeScale` | 1 | Solar seconds per real second. Zero holds the sun while the wind moves |
| `transition` | 3 | Exponential time constant in seconds. Zero snaps on update |
| `forecastEvery` | 0 | Automatic forecast in simulation seconds. Zero disables it, otherwise at least one |
| `seed` | 0 | 32-bit seed for field placement, forecast and lightning |
| `localRain` | false | Sample moving rain cells at the observer's X and Z |
| `cloudscape` | null | Optional [cloud layers and moving shower](#cloud-layers-and-showers) |
| `stormFront` | null | Optional [moving weather front](#moving-storm-front) |
| `rainbow` | 0 | Visible droplet column for a primary rainbow, from 0 to 1. The sky multiplies this by sunlight |
| `flashes` | true | Set false to disable pulses and their callback |
| `onLightning` | unset | Receives a copy of the active strike when triggered |

The season selects weather probabilities. Day of year controls solar declination independently. Set both when changing seasons in an application. Pausing an application means suspending the simulation or calling `update(0)`. Holding only the solar clock leaves precipitation and the forecast running.

## Cloud layers and showers

The [demo settings](../demo/skies.js) combine a solar calendar with a world-space cloud field. For example, this shower starts beyond the observer and sunlight can pass through a gap to its left.

```js
import { createWeather, presets } from 'allweatherjs/weather'

const weather = createWeather({
  seed: 191, day: 260, hour: 17 + 25 / 60, north: 57,
  preset: { ...presets.rain, clouds: .64, speed: 8.2, rain: .91, fog: .011 },
  cloudscape: {
    bearing: 355, development: .58, streets: .61, shelf: .88,
    cirrus: .24, ripples: .52, stratus: .28,
    shower: { x: 407, z: -1030, width: 1161, depth: 1205 },
    opening: { x: -1215, z: -1845, width: 1045, depth: 1290 }
  }
})

const eye = { x: 0, z: 0 }
const state = weather.update(0, eye)
// At this position the incoming rain rate is .91 and the observer is dry.
console.log(state.front, state.rain)
```

| Field | Default | Meaning |
| --- | ---: | --- |
| `bearing` | 0 | Orientation of the rows and ellipses, in degrees clockwise from world −Z. Wind still follows `direction` |
| `spacing` | 320 | Positive horizontal scale of the low cells in metres. Larger values spread the cells out |
| `development`, `streets`, `shelf` | .35, .3, 0 | Vertical growth, alignment in rows and the strength of the low bank |
| `cirrus`, `ripples`, `stratus` | .25, 0, 0 | High fibres, patches of middle cloud and a continuous sheet that softens direct light |
| `opening`, `shower` | absent | A break through the low bank and a finite source of rising, moist air |

All six layer weights run from 0 to 1. Each optional ellipse has a centre `x, z` at cloud base at time zero. Its positive `width` across the bearing and `depth` along it are full diameters in metres. Both shapes travel with the cloud field. The simulation snapshots these settings at creation. Use the original options to reproduce a scene. The state carries the normalized layout internally.

With `shower`, `rain` sets the regional strength even when `localRain` is false. At zero strength the supply can still form a cumulus. The ground footprint drifts by 23 seconds of ground wind from the cloud source. `update(dt, eye)` samples its soft edge at the observer. Use `state.rain` for nearby particles, sound and surfaces and `state.front` for the distant curtain. A moving storm front temporarily takes precedence. Without `shower`, the existing `localRain` setting applies. The layout does not localize snowfall.

## Live controls

`weather.set(name)` transitions to one of `clear`, `fair`, `cloudy`, `fog`, `drizzle`, `rain`, `storm` or `snow`. `weather.set({clouds: .55, speed: 6})` patches the current goal. The other targets keep their values. An empty patch changes nothing and leaves a running storm front in place. `weather.preset` is the name of the most recently requested goal or `'custom'`. The read-only preset definitions are exported as `presets`.

- `clouds`, `rain`, `snow`, `fog` and `storm` are clamped to [0, 1]. `speed` is clamped to [0, 45] m/s. Rain and snow can coexist. Setting storm intensity alone controls lightning activity, without forcing a particular cloud cover.
- The second argument `{immediate: true}` jumps the specified controls. Materials retain their moisture and snow history. Call `update(0, observer)` to resample local rain after an edit or a teleport.
- `weather.setDirection(degrees)` changes the bearing without rotating or teleporting the entire cloud field. `setHour(hour)` changes the solar hour without rolling the day. Both are immediate; `setDirection` also resamples local rain at the last observer, as the cloud field's wind drift changes.
- `weather.update(dt, observer)` accepts 0 to 86,400 seconds. Pass a world-space position with finite `x` and `z`. The default observer is the world origin. For parented cameras use `camera.getWorldPosition(eye)`.
- `nextWeather({season, hour, day, weather}, index)` is the deterministic transition rule. Supply a changing integer index and the current named weather. A host with its own calendar can leave `forecastEvery` disabled and call this function explicitly.

## Read the state

`weather.state` and the result of `update` are the same mutable object. The controller reuses its vectors. Consume them immediately or copy values into your own snapshots. No Three.js objects are required.

| Channels | Use |
| --- | --- |
| `time`, `day`, `hour`, `season` | Simulation clock and solar calendar |
| `front`, `rain`, `snow`, `fog`, `clouds`, `storm` | Incoming rain strength, rain at the observer and the remaining local weather parameters |
| `speed`, `windX`, `windZ`, `wind` | Reference speed, reduced ground-level velocity and normalized gust drive up to 2 |
| `wetness`, `fabric`, `leafWater`, `snowCover` | Ground, clothing, foliage and accumulated snow, each with a separate response time |
| `sun`, `moon` | Unit vectors from the observer towards the sources |
| `tint`, `horizon` | Linear-sRGB colours with `r`, `g` and `b` |
| `sunlight`, `ambient`, `daylight`, `moonlight`, `sunset`, `night` | Relative lighting factors. The host chooses absolute light intensities |
| `flow`, `airTravel` | Integrated displacement used by the cloud shaders. Flow is a sampling offset |
| `charge`, `flash` | Current light pulse and latest event. Read `charge` for brightness, not the age of an old event |
| `strike` | Active discharge, from the descending leader to the end of the cloud glow. Otherwise `null` |
| `passage` | Reused local sample during a storm front. Returns to `null` on cancellation or completion |

A lightning callback receives `{id, time, x, y, z, strength}`. Coordinates stay fixed as the observer moves. The callback reports the most recent active event, so a long jump in time does not queue a backlog of thunder. A host can pass that event to [weather sound](sound.md) with the listener position and the camera's right vector.

### Lighting a host scene

`state.strike` is a reused record. Its `age` is measured in seconds from contact. During the 116 ms approach it is negative and `state.flash` still holds the previous event. The following channels are normalized to [0, 1].

| Channel | Use |
| --- | --- |
| `leader` | Fraction of the path reached by the descending leader |
| `returnStroke`, `bolt` | Short light pulses and visible channel intensity |
| `impact` | Light on nearby surfaces at the terrain contact |
| `afterglow` | Diffuse cloud light that outlasts the channel |

Use `strike.source.x` and `.z` with your ground height function. The luminous pocket is at `(strike.cloudX, strike.source.y, strike.cloudZ)`. Use the callback for sound so secondary strokes cannot queue extra thunder. Set `flashes: false` to suppress the light and event together.

For replay, store the seed, control changes, observer path and time steps. Continuous wind displacement is integrated during transitions. Wetting, snow, precipitation impacts and local rain sampling also depend on how often you update them. Use a fixed simulation step when these must be repeatable.

## World signals

For a host that already advances its own simulation, call `syncWorldSignals(state, ctx.signals)` after the update. A FeldenEngine ModuleHost can instead own the update. This example uses `ctx.eye` for the world-space observer position.

```js
import { createWeather, createWeatherModule } from 'allweatherjs'

const weatherModule = createWeatherModule({
  createWeatherState() {
    const weather = createWeather({ preset: 'rain', seed: 191, localRain: true })
    return { update: (dt, ctx) => weather.update(dt, ctx.eye) }
  }
})
```

The adapter passes the context to the wrapper, which passes only the position to the weather controller. Advance the clock once per tick. Calling `init` again disposes any state the module already holds, `dispose` releases the current state, and an update after `dispose` is ignored until `init` is called again. The bridge writes finite values to a `set(name, value)` target. It maps the observer's rain and snow to `rainIntensity` and `snowIntensity`, normalized snow cover to `snowDepth`, and the reference speed in m/s to `windSpeed`. It also forwards `wetness`. A host can supply `windDir` or `temperatureC` in a snapshot. Missing values leave existing signals untouched.

## Moving storm front

The [30-second demo](https://maxliebscher.github.io/AllWeatherJS/?front) starts under low autumn sun. The first gust crosses the valley before local rainfall. A lull precedes the downpour and two lightning events. The sky opens again while the ground stays wet.

```js
import { createWeather, createStormFront } from 'allweatherjs/weather'

const front = createStormFront({ seed: 2026, direction: 217, duration: 30 })
const weather = createWeather({ seed: 2026, stormFront: front })
const eye = { x: 0, z: 0 }
const slope = {}
const s = weather.update(6, eye)
front.sample(s.passage.elapsed, 0, -800, slope)
console.log(s.rain, slope.rain) // dry here, raining on the far hillside
```

Use `weather.setStormFront(front)` to start or replay the sequence on an existing clock. `weather.setStormFront(null)` cancels it. A manual `weather.set(...)` also cancels it. The background forecast continues during playback. `setHour` and `setDirection` change the solar hour and background bearing independently. Surface moisture, snow, flow and time survive the transition back to the underlying weather. The existing numeric `state.front` remains the potential for falling rain throughout.

- `duration` is 8 to 3600 simulation seconds, default 30. It runs independently of the solar `timeScale`. A duration of 300 stretches the same weather sequence to five minutes. Individual return strokes and sound propagation keep their own timescales.
- `origin` is a world-space `{x, z}` in metres, default `{x:0, z:0}`. The rain band moves towards `direction` in degrees clockwise from −Z. `span` in metres sets travel during the sequence, default 3300, minimum 30. The demo compresses the travel of a weather system into 30 seconds. Local wind speed remains in metres per second.
- The front's integer `seed` defaults to 1 and controls its shape and world-space lightning positions. The weather controller's separate seed still controls the base cloud field. `front.events` holds two immutable events with times relative to the start. The callback receives absolute simulation time and an increasing event ID. `flashes: false` suppresses the channel, cloud flash and callbacks.
- `front.sample(elapsed, x, z, out)` is renderer-free and accepts arbitrary points without advancing the simulation. Use seconds since activation. The optional destination avoids allocations. Without coordinates it samples the front origin. Read `rain`, `gust`, `spray`, `bolt` and `weight` in [0,1], and `windX`, `windZ` in m/s. These are the front's own targets. The controller blends them with the background using `weight` at entry and exit. `progress` runs from 0 to 1. `phase` is the corresponding point on the 30-second reference sequence.

### Rendering a front

The example assumes an existing scene, renderer, perspective camera, sky, weather controller and terrain height function. Pass world-space metres, use a positive Y axis, and update the controllers before rendering. Keep each simulation step at or below 0.1 seconds to resolve impacts. For a large frame, call `weather.update`, `squall.advect` and `drops.update` for each step, then draw once.

```js
import { Vector3 } from 'three'
import { createPrecipitation, createSquall, createLightning, createMistBanks } from 'allweatherjs'

const eye = new Vector3()
const drops = createPrecipitation({ scene, groundAt, quality: 'medium' })
const squall = await createSquall(renderer)
squall.attach(drops.group)
const lightning = createLightning({ scene, seed: 2026, groundAt })
const mist = createMistBanks({ scene, groundAt, seed: 313 })
const optics = { groundY: 0 }

function tick(dt) {
  const s = weather.update(dt, camera.getWorldPosition(eye))
  optics.groundY = groundAt(eye.x, eye.z)
  squall.advect(s, dt)
  sky.update(s)
  drops.update(camera, s, dt)
  squall.update(camera, s, 'autumn', 'medium', optics)
  lightning.update(camera, s)
  mist.update(camera, s, s.wetness * (1 - s.rain) * 0.4)
  renderer.render(scene, camera)
}

function disposeEffects() {
  mist.dispose()
  lightning.dispose()
  squall.dispose()
  drops.dispose()
}
```

`createSquall` draws additional streaks, snow, airborne leaves in `'autumn'` or petals in `'spring'`. Pass `null` for precipitation only. The optional finite `groundY` enables a shallow spray layer near the observer during a rainy passage. Omit the height when a horizontal approximation is unsuitable. The underlying precipitation controller still owns impacts and runoff. The additional instances use one fixed GPU seed buffer and never generate duplicate contacts.

`createLightning` builds one depth-tested mesh per controller, with a bright core, a halo and forks. It reuses that geometry across return strokes and new strikes. A missing ground height defaults to zero. The mesh follows both ordinary storms and moving fronts. Call `update(camera, state)` every rendered frame, including after a storm ends. It hides the mesh between flashes and leaves the slower cloud light to the sky.

`createMistBanks` places a seeded patch of depth-tested wisps with one instanced draw. Its defaults are 192 banks, radius 880 metres, origin `{x:0,z:0}` and seed 1. The ground callback runs at creation. Return a non-finite value or `null` to skip a location. The update amount is a visual density in [0,1]. These wisps supplement finite-path atmospheric extinction.

### Wind in a vertex shader

The `allweatherjs/storm-front` entry exports `stormFieldGLSL`, `stormBendGLSL` and `writeStormUniforms`. The bend snippet includes the field functions. Include one snippet per shader. Allocate two `Vector4` values bound as `stormAxis` and `stormTiming`. Before drawing, call `writeStormUniforms(s.passage, axis, timing)` even when the passage is null. The writer resets both vectors on exit.

```glsl
// root and vertex are world-space positions. heightFraction runs from 0 to 1.
vertex.xz += stormBend(root.xz) * treeHeight * heightFraction * heightFraction;
```

`stormCell(worldXZ)` returns local phase and crosswind coordinate. `stormRain(worldXZ)` gives the local fraction of an active rain band. Scale it by `s.front` in the body of the front. The [valley](../demo/valley.js) uses the same bend code in GLSL and in its translated WebGPU vertex stage. The standard sky controller supplies its own uniform values. All optional effects follow the host's normal or reversed depth convention.
