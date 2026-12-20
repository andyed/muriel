# Water on moving leaves

`createLeafRunoff` tracks individual drops on a small patch of foliage. The module has no renderer or Three.js dependency. It uses metres, seconds and a positive Y axis pointing up. A host application supplies the same deformed leaf surfaces that it draws.

```js
import { createLeafRunoff } from 'allweatherjs/runoff'

let bend = 0
const leaf = {
  visibility: 1,
  surface(u, v, out) {
    const width = .07 * Math.sin(Math.PI * v)
    out.x = (u - .5) * width + bend * v * v
    out.y = .42 - .05 * v + .005 * (2 * u - 1) ** 2 * Math.sin(Math.PI * v)
    out.z = .16 * v
  }
}

const runoff = createLeafRunoff({
  leaves: [leaf],
  seed: 19,
  capacity: 64,
  groundAt: (x, z) => 0
})

function frame(weather, dt, windDisplacement, writeInstance) {
  bend = windDisplacement
  runoff.update(weather, dt)
  for (let i = 0; i < runoff.count; i++) {
    const p = runoff.drops[i]
    writeInstance(i, p.x, p.y, p.z, p.radius, p.nx, p.ny, p.nz, p.flying)
  }
  return runoff.count
}
```

## Surface and time

Pass a fixed array of leaves. Each `surface(u, v, out)` must write finite world coordinates into `out.x`, `out.y` and `out.z` on every call. Across the leaf, `u` runs from 0 to 1. Along it, `v` runs from 0 at the stem to 1 at the tip. Use a repeatable function with a shared animation clock. Advance the plant once before calling `update` and hold its pose throughout the call. A shader that bends the plant should use the same deformation.

The optional `leaf.area` sets the positive area in square metres used for rain collection. By default the core estimates it from the current surface. Set `leaf.visibility` from 0 under complete shelter to 1 in open rain. It is read every update. Changing it controls direct rain and leaves existing beads and falling drops intact.

`update(weather, dt)` consumes the weather state's `rain` and `leafWater` in the range 0–1, falling back to `wetness` if `leafWater` is absent. Wind follows `windX` and `windZ` in metres per second in the direction of travel. Omitted values default to zero. A zero time step freezes the simulation without sampling surfaces. Pause the plant clock at the same time. Positive steps consume at most 0.1 seconds and split into intervals no longer than 1/60 second.

The initial pool is empty. `reset()` clears it and rewinds the seeded generator. The defaults are `seed: 1` and `capacity: 256`. For a wet first frame, run e.g. 35 updates at 0.1 seconds with a fixed plant pose and rainy weather before drawing. Impact callbacks also run during this preparation. A replay needs the same seed, surfaces, weather sequence, injected drops and time steps.

## Feeding and reading the pool

- `addDrop(leafIndex, u, v, radius = .001)` injects a hit at known coordinates between updates. It returns the live record, or `null` at capacity.
- `intercept(x0, y0, z0, x1, y1, z1, radius = .001, end = 1)` tests a raindrop tip against the moving patch. The segment begins at the start of the frame and ends at fraction `end`. The nearest upper surface receives the bead. At capacity, a genuine contact still returns true and increments `overflow`. A miss returns false.
- For an external emitter, use `directRain: false` at construction. This disables automatic births while retaining growth, drying and wind. With the default `true`, automatic births represent additional fine rain between the individually modelled streaks. To connect the [precipitation controller](precipitation.md), pass the simulator as `receiver` and update it before the field. Read the resulting instances after both updates.
- Read `drops[0]` through `drops[count - 1]` after each update. The fixed pool reuses records and compacts its active prefix on removal. Track an individual by `id` during its lifetime. Copy values for later use.
- `x, y, z` give the centre in metres. Attached centres sit 0.58 radii above the surface along the upward unit normal `nx, ny, nz`. `radius` is the radius of a volume-equivalent sphere. Flatten or stretch the rendered bead around this centre as needed.
- `leaf` is the zero-based leaf index. During flight `flying` is true and `leaf` is −1. Use `vx, vy, vz` for motion in world space. The surface normal and `u, v` describe the last contact during flight. `speed` describes sliding relative to the leaf, while `age` tracks accumulated rim loading or seconds in flight.
- `groundAt(x, z)` returns a height, or `null` outside the ground domain. The default is a plane at zero. Drops expire after four seconds in open air.
- Optional `onImpact(drop, leafIndex)` runs synchronously on a catch or a ground impact. On a catch the record has the receiving leaf and coordinates with the incoming velocity. For ground, the index is −1 and the centre is one radius above the ground. Copy any needed values immediately. Queue further simulation changes until the update finishes.
- `update` returns the live `stats` object. It tracks `time`, `count`, `attached`, `flying` and totals for `spawned`, `merged`, `dripped`, `caught`, `landed`, `evaporated`, `escaped` and rejected requests in `overflow`.

## Surface film

Import `rainSkinGLSL` from `allweatherjs/rain-skin` and include it once in the
fragment shader. Call `awRainSkin(rgb, p, chart, n, view, up, light, sun, sky, wetness)`
in uniform control flow, before discarding fragments. Use linear colours for
the dry surface and incident sun and sky radiance. Provide a deformed position
in metres, a metric two-dimensional chart fixed to the rest surface, and unit
vectors for the normal, direction to the eye, up and direction to the light.
The vectors and position use a common coordinate frame. The function uses
screen derivatives and requires no textures or frame history.

The wetness factor spans 0–1. At zero the function returns the input colour.
The angular reflection and small beads follow the surface as it bends.
For larger drops on separate geometry, `awBeadLight(base, n, view, up, light, sun, sky)`
returns the linear radiance of one curved surface. Neither function changes
the runoff state or writes depth.

## Scope and cost

The core targets roughly 1–40 nearby leaves and a few hundred visible beads. Rain follows the projected collecting area. Gravity uses the local surface tangents, including skewed parameter lines. Small beads pin to the surface. Moving beads encounter less resistance, overlapping beads on the same leaf combine by volume, and dry air reduces squared radius. Pools above the capillary scale select a low outlet on shallow surfaces. This approximates water spreading as a single bead. Use a material for microscopic droplets and continuous films.

Direct rain and airborne collisions use a 4 × 6 grid per participating leaf, refreshed at most once per update. Flight sweeps against the moving triangles and takes the earliest hit on another leaf or the ground. The nearest leaf hit gets up to two corrections against the supplied surface tangents. Triangle translation is exact for a linear step. Bending uses mean vertex motion, so tight folds and fast twists can introduce contact error. Attached positions always use the supplied surface. Collision candidates are bounded by the local patch and coalescence checks are pairwise within each leaf. No surface sampling occurs in dry frames with an empty pool.
