# Local rain and snow

The precipitation controller keeps a moving volume of drops and flakes near
one camera. Wind carries both layers in the same direction. Drops can leave
rings and small jets on the ground. Flakes produce a brief puff of powder.
The controller uses instanced quads and generated textures with stock Three.js
materials. WebGLRenderer and WebGPURenderer use the same scene objects.

## Set up the field

Use metres, a positive Y axis pointing up and a scene or group with an
identity world transform. The camera can belong to a moving rig.

```js
import { createPrecipitation } from 'allweatherjs/precipitation'

const precipitation = createPrecipitation({
  scene,
  quality: 'medium',
  seed: 104,
  groundAt: (x, z) => .04 * x,
  roofAt: (x, z) => Math.abs(x) < 3 && Math.abs(z) < 2 ? 3.2 : null
})

function frame(time, dt) {
  const weather = {
    time, rain: .82, snow: 0, wetness: .95,
    windX: 3, windZ: -1, wind: .7, season: 'autumn'
  }
  precipitation.update(camera, weather, dt)
  renderer.render(scene, camera)
}
```

Update after moving the camera and before rendering. Pass seconds for both
`time` and `dt`. When finished, call `precipitation.dispose()` to detach
the group and release its instance buffers, textures, materials and geometries.

## Frame a close shot

Keep the same particle budget and concentrate it around the camera for a
forest path or close view. The optional `volume` supplies positive distances
in metres. `radius` is the horizontal half-width, `above` and `below` measure
from the eye. Both rain and snow fade at the edges. Allow enough depth below
the camera to include the surface that should receive impacts.

```js
import { createPrecipitation } from 'allweatherjs/precipitation'
import { createLeafRunoff } from 'allweatherjs/runoff'

// Each leaf provides surface(u, v, out) in world coordinates.
const beads = createLeafRunoff({ leaves, groundAt, directRain: false })
const rain = createPrecipitation({
  scene, quality: 'high', groundAt, receiver: beads,
  volume: { radius: 8, above: 5, below: 2.5 },
  rainDensity: 3, dropDiameters: [.0011, .0032], exposure: .009,
  ringAt: (x, z) => false
})

function frame(weather, dt) {
  // Pose the leaves first. Both simulations read that same pose.
  beads.update(weather, dt)
  rain.update(camera, weather, dt, {
    focus: .47, aperture: .0086, height: 1080, maxRadius: 28, exposure: .0048
  })
  // Read beads.drops[0..beads.count) for this frame's instances.
}
```

`exposure` is the rain streak duration in seconds, defaulting to 0.015.
Shortening the exposure leaves the physical speed, contact times and snow
unchanged. Compact volumes can produce many more contacts than fit in the
shared pool. The field samples these contacts deterministically according to
the expected arrival rate and lifetime, leaving slots for the following frames.
The contact radius cannot exceed the air radius.

The optional fourth argument to `update` describes a perspective lens.
`focus` is the positive axial focus distance in metres. `aperture` is the
entrance pupil diameter in metres. Use the actual render target height in
pixels for `height` and a nonnegative blur radius in pixels for `maxRadius`.
The optional positive `exposure` overrides the streak duration for this frame.
Each particle uses its own eye-space depth for the projected footprint.
The alpha decreases as the footprint spreads. Draw this layer with the
opaque depth attachment and composite it once after the scene's lens pass.
Applying another depth blur to the combined colour would give transparent
streaks the depth of the surface behind them.

Pass `dropDiameters: [min, max]` in metres to sample rain diameters uniformly
between 0.0002 and 0.006 m, inclusive. Equal endpoints select a single size.
The sampled diameter sets the receiver radius and vertical velocity using
the [Atlas et al. approximation](https://journals.ametsoc.org/view/journals/atot/37/2/jtech-d-18-0026.1.xml)
`9.65 - 10.3 * exp(-600 * diameterMetres)` in m/s. This optional distribution
is a visual model. Omit it for the original wide-shot sizes and fall speeds.

## Drive the weather

Pass the current state on each update. Omitted channels use their defaults.
Positive wind components mean motion towards positive world coordinates.

| Field | Default | Meaning |
| --- | --- | --- |
| `rain`, `snow` | 0 | Independent strengths from 0 to 1. Set both for mixed precipitation. |
| `wetness` | Current rain strength | Surface moisture from 0 to 1. Dry ground still gets jets, while wet ground also gets rings. Moisture damps powder. |
| `windX`, `windZ` | 0 | Horizontal wind velocity in metres per second. Flakes drift more than heavy drops. |
| `wind` | 0 | Gust strength from 0 to 2, applied to the supplied velocity. |
| `season` | 0 | `summer` (0), `spring` (1), `autumn` (2) or `winter` (3). Winter powder hangs longer. The caller chooses when it snows. |
| `time` | Accumulated `dt` | Simulation time in seconds. With no `dt`, successive timestamps determine elapsed time. |

Use the same integer seed, camera path, height samples and update sequence for
a repeatable run. The seed defaults to 1 and uses its low 32 bits. A time
reversal, a step longer than 250 ms or a large camera jump repopulates the
volume and discards old impacts. Small camera movements preserve the world
positions of particles. Contacts finish their short lifetime after rain stops.

## Sample the ground and shelter

`groundAt(x, z)` returns a finite world Y height and defaults to zero.
`roofAt(x, z)` returns the upper surface of a shelter or `null` for open
sky. Omit it for an uncovered world. Use inexpensive synchronous height
queries over the full volume, including positions outside the view. The
controller can sample thousands of points per frame. A height map or a
local spatial index works well here.

The sampler checks the fall path during long horizontal steps and suppresses
further impacts from intercepted drops. It checks the centre and corners of
each contact footprint again as roofs move. Rings follow the tangent of
the ground. Sharp height changes suppress contacts that would cross a step.
This represents one ground height and one overhead height per column.
It cannot describe stacked interiors, and very thin obstacles can fall
between samples. The controller leaves surface shading, puddle storage and
snow accumulation to the host.

Provide `ringAt(x, z, radius)` to confine ripples to water. A false result
suppresses the wave while jets still splash on soil. Visible wet contacts
sample the centre with the largest future radius in metres, then eight points
around a circumscribed octagon with radius argument zero. The test repeats as
the shore moves. For narrow gaps and intricate banks, use the centre radius
with a distance field, for example `(x, z, r) => distanceInsideWater(x, z) > r`.
Without this option, wetness alone determines eligibility.

An optional `receiver.intercept(x0, y0, z0, x1, y1, z1, radius, end)` tests the
forward path of a raindrop tip in world metres. Return true synchronously to
stop it before it reaches the ground. `radius` estimates bead size and `end`
is the fraction of frame time at the segment endpoint, usually 1. Ground,
shelter and the lower boundary can shorten the segment. New slots, camera
cuts, paused frames, snow and jumps between opposite edges never inject
hits. The receiver can use a swept spatial bound to reject distant segments.
The [leaf simulator](runoff.md) already implements this interface.

## Choose a budget

The quality setting sizes the pools at construction. The default is
`medium`. Only visible instances are uploaded. Rain, rings, jets and snow
each use at most one draw in the main view. Powder shares the snow batch.

| Quality | Air radius | Contact radius | Drops | Flakes | Shared contacts |
| --- | ---: | ---: | ---: | ---: | ---: |
| `low` | 13 m | 6 m | 640 | 440 | 80 |
| `medium` | 17 m | 8 m | 1,480 | 1,100 | 160 |
| `high` | 21 m | 10 m | 2,700 | 2,100 | 280 |

Set `rainDensity` or `snowDensity` at construction to multiply just that
pool's capacity. Each defaults to 1 and accepts finite values above 0 and
up to 6. The controller rounds up to whole slots. The contact budget and
the other layer stay unchanged. Higher densities cost additional CPU
updates and instance storage even when the camera sees little of the field.

The default volume extends 6 m below and 10 m above the camera. Ground reactions
are intended for walking and driving views. The controller leaves output
colour space and tone mapping to the host. For comparable translucent
particles across renderers, blend in linear space before the final output
conversion.

`update` returns the same live object as `precipitation.stats`. It holds
`quality`, `budget`, visible counts for `rain`, `snow`, `rings`, `splashes`
and `powder`, the number of active `impacts` including offscreen ones, and
`draws` for nonempty batches. `intercepted` counts newly stopped airborne
particles during that update. `received` is the subset caught by the optional
receiver. `groundSamples` and `roofSamples` count calls
to the supplied functions. Copy the object to retain a snapshot.
