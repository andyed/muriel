# Tornado

`createTornado` draws a condensation funnel with a lowered cloud around it, a dust skirt and flying debris. The host sets its track, strength and time. Any moment can be requested directly, so a still, a slow-motion shot and a full run agree.

```js
import { createTornado, prepareSky } from 'allweatherjs'

const fields = await prepareSky()                 // share it with the sky
const tornado = await createTornado({
  scene, renderer, fields, groundAt, seed: 3, lean: { x: -95, z: -40 },
  path: [{ time: 0, x: 150, z: -640 }, { time: 12, x: 20, z: -470 }],
  life: [
    { time: 0, wind: 26, radius: 30 },            // a funnel aloft
    { time: 4.5, wind: 62, radius: 34 },          // touches down on the way
    { time: 12, wind: 84, radius: 44 }
  ]
})

const turning = {}, local = {}
function draw(seconds) {
  tornado.setTime(seconds)
  const storm = tornado.applyTo(state, null, turning)         // turns the cloud deck
  sky.update(storm)
  squall.update(camera, tornado.applyTo(storm, camera.position, local), null, 'high')
  tornado.update(camera, storm, { height, air: scene.fog })  // before every render
  renderer.render(scene, camera)
}
```

Run `npm run dev` and open `/examples/tornado.html` for a [complete page](../examples/tornado.js). It contains one bright flash and plays only on request.

## Options

Distances are metres with Y up, times are seconds.

| Option | Default | Meaning |
| --- | --- | --- |
| `path` | origin | `{time, x, z}` keys of the foot. The position is held before the first and after the last key |
| `life` | one key | `{time, wind = 70, radius = 38, moisture = 1}` keys, eased in between |
| `groundAt(x, z)` | 0 | Ground height below the foot |
| `lean` | none | Horizontal offset of the top from the foot |
| `sway` | 0.5 | Slow bending of the column, in radii |
| `cloudBase` | 307 | Height of the cloud base. The sky's is at 307 m |
| `seed` | 1 | Integer that fixes bending and debris |
| `debris` | 520 | Number of pieces, up to 5000. 0 turns them off |
| `detail`, `density` | 1, 1 | Frequency of the surface detail and opacity |
| `dustColor`, `debrisColor` | brown | Match them to your ground |

## What shapes the funnel

There is no funnel width to set. `wind` is the strongest wind at the ground in m/s and `radius` its distance from the axis. Rotation lowers the pressure inside, and the funnel is the region where that saturates the rising air. With the default values and moisture 1 the funnel reaches the ground at about 45 m/s. Weaker wind leaves it hanging. Lower `moisture` narrows and lifts it, while the wind, dust and debris stay the same. `state.tip` is the height of the tip above ground, 0 after touchdown.

Dust and debris start at 24 m/s and are complete at 58 m/s.

## Controller

| Member | Use |
| --- | --- |
| `setTime(seconds)` | Evaluate the storm. Returns the reused `state` with `x`, `y`, `z`, `wind`, `radius`, `moisture`, `dust` and `tip` |
| `update(camera, state, { height = 1080, air })` | Draw for this camera. `height` is the positive output height in pixels. `state` is a weather state: sun, horizon colour and `strike` light the storm. `air` is an optional `FogExp2` |
| `wind(x, y, z, out)` | Air velocity in m/s at a point, with `pressure` in Pa relative to the surroundings. Use it to bend plants and cables |
| `applyTo(state, position, out)` | Copy a weather state and add `vortex` for the sky. With a position, also add the storm's wind there, for rain near the camera. Pass `null` for the state you give to the sky |
| `dispose()` | Release the meshes, materials and noise texture |

`createVortex(options)` from `allweatherjs/weather` provides the track, the wind and the pressure without Three.js.

With [directed strikes](directed-strikes.md), pass the result of `strikes.applyTo` to `update`. The flash then lights the funnel from the side of the strike.

## The cloud deck

Give the sky a state from `applyTo`. Within 22 radii of the axis its own clouds then turn, close up, darken and form two inflow arms. Cloud shadows follow. The effect grows with the wind from 8 to 44 m/s. To tune it, change `x`, `z`, `radius` (m), `rate` (rad/s) or `weight` (0 to 1) in `state.vortex`. Without that field the sky is unchanged. The affected part of the sky costs about twice as many density samples.

## Rendering

The funnel and dust are one ray march on a rectangle in front of the storm, with at most 150 steps. The output is scene-linear without post effects. Use a half-float target for film work. Each pixel is depth tested at the mean visible distance of the cloud or dust there. An object inside the dust is therefore either in front of it or fully behind it. The debris is an `InstancedMesh` lit by the host's lights.

The funnel and dust cast shadows through the host's shadow maps. The directional light's shadow camera must reach back to the storm: with a low sun, move the light far away and raise `far`. Soften the edge with the light's `shadow.radius`.

With the camera inside the funnel, the core clears and the view opens up along the rotating wall.

The cost grows with the share of the picture that the storm covers. On smaller GPUs render at a lower resolution.

## Limits

- The dust shadow comes from a torn sheet around the foot and does not match the visible dust in detail. Shadow maps soften its grain into partial shade.
- Debris follows computed paths rather than a simulation and does not collide. The sequence repeats with new random values per flight.
- The wind is an idealized mean flow without gusts. It is an illustration, not a forecast or a safety reference.
- Sound is not included.
