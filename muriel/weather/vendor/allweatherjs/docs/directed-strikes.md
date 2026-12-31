# Directed strikes

`createDirectedStrikes` places individual lightning strikes in time and space. Use it when a scene needs a particular strike at a particular moment. For lightning that follows the weather on its own, keep using [`createLightning`](weather.md#rendering-a-front).

Any moment can be requested directly. There is no clock, no history and no random state, so a still, a slow-motion shot and a full run agree.

```js
import { createDirectedStrikes } from 'allweatherjs'

const strikes = createDirectedStrikes({
  scene, groundAt,
  strikes: [
    { time: 0.5, seed: 5, ground: true,
      start: { x: -75, y: 345, z: -470 }, end: { x: 5, y: 0, z: -92 } },
    { time: 1.9, seed: 21, width: 0.1, sway: 0.04, ground: true,
      start: { x: -230, y: 335, z: -330 },
      via: [{ x: 2.9, y: 3.2, z: 3.2 }],      // pass beside the camera
      end: { x: 9, y: 0, z: 15 } }
  ]
})

const lit = {}
function draw(seconds) {
  strikes.setTime(seconds)
  const state = strikes.applyTo(weather.state, lit)
  strikes.lights.forEach((light, i) => {
    lamps[i].position.copy(light.position)
    lamps[i].color.copy(light.color)
    lamps[i].intensity = light.intensity * 100000 // your units
  })
  sky.update(state)
  squall.update(camera, state, null, 'high')
  strikes.update(camera, { height })              // before every render
  renderer.render(scene, camera)
}
```

Run `npm run dev` and open `/examples/directed-strikes.html` for a [complete page](../examples/directed-strikes.js). It contains bright flashes and plays only on request.

## A strike

Distances are metres with Y up, times are seconds.

| Field | Default | Meaning |
| --- | --- | --- |
| `time` | required | Moment of full brightness, when the channel is complete |
| `start`, `end` | required | `{x, y, z}` ends of the trunk, in any direction |
| `via` | `[]` | Up to eight points the trunk passes through exactly. Between them it keeps its heading, with hard elbows that get smaller towards each point. See [close passes](#close-passes) |
| `branches` | `[]` | Up to eight strong branches at chosen heights. See [placed branches](#placed-branches) |
| `seed` | index + 1 | Integer that fixes the shape |
| `strength` | 1 | Brightness in (0, 1] |
| `ground` | false | Adds contact glow, short surface arcs and a `contact` light at `end` |
| `cloud` | `start` | Centre of the light inside the cloud. The sky's cloud base is at 307 m |
| `width` | 0.18% of the length, 0.04 to 1 m | Trunk diameter. Use about 0.1 for a channel a few metres from the camera |
| `forks`, `sway` | 5, 0.07 | Strong side branches (0 to 12) and the largest sideways excursion as a fraction of the length (0 to 0.3) |
| `ignition`, `discharge`, `afterglow` | 0.05, 0.135, 0.36 | Duration of each phase. At 30 fps this is 1, about 4 and about 11 frames |

### Placed branches

Seeded forks favour the upper part of a long channel. Use `branches` to put one or two where the camera looks:

```js
branches: [
  { height: [18, 62], bearing: 80, spread: 46 },
  { height: [30, 92], bearing: 265, strength: 0.7 }
]
```

The branch leaves the trunk at the upper `height` and ends at the lower one, both in world Y. It stays in that range together with its two offshoots. The range must lie between the ends of the strike. `bearing` is the horizontal direction in degrees clockwise from −Z, as for the wind, and is seeded if omitted. `spread` is the horizontal reach in metres, by default 90% of the height range. `strength` is in (0, 1], default 0.8. Adding a branch does not change the rest of the strike. Set `forks: 0` to keep only your own.

### Close passes

A channel that comes straight at the camera piles up in perspective, even if it is nearly straight in space. Two waypoints help: one 50 to 70 m away at the edge of the frame, and one beside the camera. Use a `sway` of about 0.015. The example does this.

### Phases

The trunk and forks keep their shape through all phases. Brightness falls without secondary pulses. Forks fade first, then the trunk cools unevenly along its length.

## Controller

`createDirectedStrikes({ scene, strikes, groundAt, lightPoints = 3, radiance = 26, glow = 1, minPixels = 1.7 })` returns:

| Member | Use |
| --- | --- |
| `setTime(seconds)` | Evaluate all strikes. Returns `lights` |
| `update(camera, { height = 1080 })` | Turn the channels towards this camera. Call it for every camera and every motion-blur sample. `height` is the positive output height in pixels. It keeps distant channels at least `minPixels` wide and dims them to compensate |
| `lights` | One reused record per strike, described below |
| `sample(seconds, index, out)` | Evaluate one strike. Pass your own object to leave `lights` unchanged |
| `applyTo(state, out)` | Copy a weather state and add the strongest strike for the sky and `createSquall` |
| `closest(index, point, out)` | Nearest trunk point and its `distance`, for placing a key light |
| `dispose()` | Release the meshes, materials and textures |

`radiance` is the linear brightness of the core and `glow` scales the light scattered in the surrounding air. The output is scene-linear, exceeds 1 and is not tone mapped. The controller adds no lights and no post effects. It uses stock materials for WebGL and WebGPU.

`createStrikeTimeline({ strikes, lightPoints, groundAt })` from `allweatherjs/weather` provides the schedule, channel paths and light data without Three.js.

## Light records

| Field | Meaning |
| --- | --- |
| `active`, `age` | Whether the strike is visible, and seconds since `time` (negative during ignition) |
| `intensity` | Relative light output, at most `strength`. Multiply it by a value in your units |
| `color` | Linear `{r, g, b}`, from near white to blue-violet |
| `position` | Centre of the trunk, constant for each strike |
| `points` | `lightPoints` positions along the trunk. Their `intensity` values add up to the total. Use them when the channel is close or long |
| `contact` | Position and intensity at the ground, or `null` |
| `cloud` | Position and intensity of the glow inside the cloud |
| `leader`, `bolt`, `returnStroke`, `impact`, `afterglow`, `charge` | The channels of [`state.strike`](weather.md#lighting-a-host-scene) |

Keep your lights in the scene with zero intensity between strikes. Adding or removing a light recompiles materials.

## Frame-accurate rendering

- The sky reuses its previous image. Call `sky.invalidateHistory()` before `sky.update(state)` when pictures must not depend on each other.
- `weather.update(dt)` integrates over time. For direct jumps, derive the state from a fixed record, as the example does.
- Passing a new state object to `squall.advect(state, seconds)` restarts the drift. With constant wind this gives the position at `seconds` directly.
- Render into a half-float target and reduce it yourself. Thousands of blended rain streaks on a multisampled canvas differed by one 8-bit step between identical draws on the GPU tested.

## Limits

The sky lights its clouds from one strike at a time. If strikes overlap, `applyTo` picks the one with the higher `charge`, and the cloud light changes place when that order changes. The channels and `lights` support any number. Rain is brightened as a whole with a directional bias, not per drop by distance to the channel. Sound is not triggered: call [weather sound](sound.md) yourself.
