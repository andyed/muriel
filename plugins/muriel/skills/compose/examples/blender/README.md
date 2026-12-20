# El Niño — check the model, the pose and the scene

Four reviews from *El Niño Surfer*. The first three use snapshot `3aed120c`.
Only the rider mesh was baked in Blender. The boards and coastal sets use
procedural Three.js geometry. Use the [Blender channel](../../channels/blender.md)
to decide **which part of the pipeline needs a change**.

| What looked wrong | Comparison that isolated it | Where the correction belonged |
|---|---|---|
| Rear sleeve disappeared into the vest | Same replay time, live pose and reconstructed pose | Arm solver and playback |
| Toes extended past the narrowing tail | Overhead outline, then loaded deck with skinned feet | Stance and foot angle |
| The museum looked right until placed on the coast | Isolated model, then the same landmark from the water | Neighbouring scenery |
| The pier was hard to recognise from the water | Synchronized cameras, approach flight, aerial footprint and cost report | Deck profile, buildings and repeated supports |

## 1. Keep the rig, change the rider

The redesign (`77f86b89`) kept the existing skeleton and materials. A
downstream tow correction (`bdde04db`) also had to preserve grip. These are
two independent checks.

**Check the delivery.** Run from this directory with a local project checkout.
The first command only reads `src/surfer-body.json`. The second also runs the
project's `scripts/build-surfer.py`. Use it only with a trusted driver. It
stages that single file in a temporary directory, leaving the original mesh
in place. No game sources, models or images are distributed here.

```sh
python check_rider.py /path/to/mavericks
python check_rider.py /path/to/mavericks --blender /path/to/blender
```

The checker prints JSON on stdout. A bad buffer, failed process, absent export
or byte difference returns a nonzero status. A mismatch calls for inspection
of the inputs, Blender version and geometry. It need not imply visible damage.

| Observed on Windows with Blender 5.3.1 | Result |
|---|---|
| Y-up rest mesh, XYZ spans in metres | 1.522198 × 1.798558 × 0.334697 |
| Indexed vertices and triangles, including cap geometry | 4,072 vertices and 7,996 of 8,000 triangles |
| Skin and material groups | All 19 joint indices in use, four influences per vertex, 11 populated slots |
| Fresh bake compared with the project file | Identical, 329,295 bytes |

These are one project's constraints. A reader without the game can exercise
the checker on generated test data from the Muriel repository root with
`python -m unittest discover -s tests -p test_blender_example.py`.

**Check the pose.** Pair frames from Peʻahi at 3.46 s, then seek away and back.
In the before frame part of the rear arm vanishes into the orange vest.
In the revision the bent elbow and forearm have an uninterrupted outline.
Check adjacent frames and the opposite view. The buffers cannot establish
joint names, bind order or clearance. The game tests sample the arm against
a 145 mm torso proxy and check both hands against the tow handle. A proxy
can still miss a cloth intersection between samples.

A related case at Waimea Jump Rock (`6a7a7850`) used procedural figures.
Compare the hip seam at rest and takeoff from front, side and back. A
continuous waistband fixes the protruding edge only if it follows the moving
thigh too. Inspect the transition before changing the body silhouette.

## 2. Check five boards with the feet attached

Compare the longboard (`7e52dcd4`) and the tow board, shortboard, step-up
and gun (`8ddaf55c`). Use three passes.

1. **Shape.** Hide the rider. Align the centre lines and compare the nose,
   rail curve, tail and fin placement from above and in profile. Use a common
   scale to compare lengths. Label any view fitted separately to show detail.
2. **Artwork.** Restore colour and pads. Check which marks remain visible
   between feet, straps and spray. The four thrusters have distinct outlines
   and graphics. The longboard's rounded nose has a separate riding function.
3. **Support.** Put the rider back. A centre pivot can sit on the board
   while the toes cross a rail. Probe the lowest skinned sole vertices against
   the local deck or pad at neutral roll and ±0.5 radians. For this fixture,
   the nearest gap for each foot must be above −1 mm and below 3 mm. Check
   knee and shin clearance during turns separately. The longboard nose ride
   deliberately allows overhang. Preserve that exception in its own test.

The project's *Board angles and tail spray* sheet checks the board in motion.
Keep its replay inputs fixed when comparing revisions. It cannot establish
sole contact on its own.

## 3. Match the coast from the water

**Steamer Lane (`3cf86fdb`).** Use a close reference for brick, gallery rail,
lantern and gable. Use a distant reference for the tapered tower and roof line.
The studio comparison missed a generic building intersecting the Surfing
Museum on the mapped shore. Inspect both mapped and fallback scenery. The
60,000-triangle limit applies to the whole fallback set.

**Pillar Point (`77a56094`).** From the lineup the pale dome needs a clear
gap between its widest point and the narrow drum. The smaller dome appeared
to float. Check each foundation at its local terrain height. Move the camera
to expose depth flicker between overlapping shells. A single tessellated
surface with shared seams removed that source of flicker.

## 4. Huntington Beach Pier

Can you recognise Tower Zero from the surf and follow the widening deck to
the restaurant? Does the restaurant still sit in the right place? Keep the
camera, world transform and reference crop fixed while inspecting the edit.

### Try the tools without the game

Run these commands from this directory with Node 22.12+. Substitute a scratch
location outside the checkout for `/path/to`. The [test jetty](jetty.mjs)
is original geometry. It compares six
individual posts with ten instanced posts. The deck stays fixed. Expect
84 → 132 triangles and 7 → 2 draws.

```sh
npm install --prefix /path/to/review-deps --no-save --no-package-lock --ignore-scripts three@0.187.0 esbuild@0.28.2
node ../../scripts/blender/review.mjs ./jetty.mjs --root /path/to/review-deps --out /path/to/jetty-check
```

Open `review.html` locally with WebGL 2.
It includes both models and runs offline. Drag or use the arrow keys on the
canvas to rotate. Choose **Both**, **Before** or **After** to keep the same
camera. Use **Reset view** to restore the selected preset. Scrub or play the
flight. Escape pauses it. **Costs** compares the inputs and checks submitted
triangles and draws against WebGL with frustum culling off and the floor hidden.
`report.json` keeps the recipe, byte hashes, counts and deltas.

For a movie, install Playwright in the project, prepare Chromium or pass
`--browser chrome` for installed Chrome, and have FFmpeg with libx264 on PATH
or specify `--ffmpeg /path/to/ffmpeg`. Add `--video studio` to render the
revised model against the studio floor. Choose a new output directory each run.
To exercise the result in a local Muriel checkout, run
`node tests/blender-browser.mjs /path/to/jetty-check /path/to/project-with-playwright chrome`
from the repository root. Omit `chrome` for Playwright's Chromium.

### Plant the shore with WeedsJS

[WeedsJS](https://github.com/maxliebscher/WeedsJS) by Max Liebscher (MIT)
grows 174 seeded plants for Three.js. Its `weedsjs/geometry` entry needs no
renderer, so its plants pass the static review as ordinary meshes with
vertex colours. The [planted-shore adapter](jetty-shore.mjs) stands the
instanced jetty on a sloped beach: one 80 × 70 m heightfield that runs from a
shallow seabed up a wet band to dry sand, a berm and low dunes, with a
wandering shoreline where the slope crosses the water plane. Both revisions
share the beach. The revision adds reeds, rush, sedge and yellow iris on the
sand and cattails in the shallows, each species one instanced mesh at the
`mid` level of detail, placed from seed 2885 and set on the beach height at
its own spot.

```sh
npm install --prefix /path/to/review-deps --no-save --no-package-lock --ignore-scripts three@0.187.0 esbuild@0.28.2 github:maxliebscher/WeedsJS#61e8996336a2bcd4471cc1c79b4be88d381d1bb6
node ../../scripts/blender/review.mjs ./jetty-shore.mjs --root /path/to/review-deps --out /path/to/shore-check
```

Expect 11,332 → 34,242 triangles and 3 → 8 draws: the planting adds one
draw per species. Check the **Low** and **From land** views for plants
standing in the piles or floating above the sand. The review shows the plants
in their neutral pose under a standard material. WeedsJS's own field adds
wind, contact and a thin-leaf shader; judge those in the host.

### Put the shore under an AllWeatherJS sky

[AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS) by the same
author (MIT) draws volumetric clouds, sun, rain and fog for Three.js. Its sky
is a set of shaders updated against a live renderer, so the static studio
cannot carry it. [`jetty-weather.mjs`](jetty-weather.mjs) renders it instead:
it loads both planted-shore models into a page with the sky, holds the
weather clock, and captures every named view in headless Chrome on the GPU.
The PNGs feed the review's **Captures** tab.

```sh
npm install --prefix /path/to/review-deps --no-save --no-package-lock --ignore-scripts three@0.187.0 esbuild@0.28.2 playwright@1.60.0 github:maxliebscher/WeedsJS#61e8996336a2bcd4471cc1c79b4be88d381d1bb6 github:maxliebscher/AllWeatherJS#8e715ffa6f6e8761f96f9fff88a0ad16f54db00a
node jetty-weather.mjs --root /path/to/review-deps --out /path/to/weather-frames --preset fair --hour 17.5 --seed 2885
node ../../scripts/blender/review.mjs ./jetty-shore.mjs --root /path/to/review-deps --out /path/to/shore-weather --frames /path/to/weather-frames
```

`--preset` takes any AllWeatherJS preset (`clear`, `fair`, `cloudy`, `fog`,
`drizzle`, `rain`, `storm`, `snow`). The weather is created with its clock
held and transitions snapped, advanced by 90 fixed steps of 1/30 s, and then
updated with a zero step while the sky settles for eight frames per view.
Lightning is off. `weather.json` records the recipe, the GPU, the sun vector
and package versions, and a SHA-256 for each frame.

On an M3 Max (ANGLE on Metal, Chrome 159) two runs of the `fair` command
above produced byte-identical frames for all six captures. Another GPU,
driver or Chrome version can change the pixels; compare hashes only between
runs on the same machine. The script uses installed Chrome unless
`--browser` names another Playwright channel, asks ANGLE for Metal, and
warns if WebGL still lands on the SwiftShader CPU renderer. Keep this on a
local machine with a GPU.

The page lights the models from the weather state (sun direction, tint,
sunlight and ambient) with a standard directional and hemisphere light. It
does not apply AllWeatherJS's cloud shadows, aerial perspective or wet
surfaces; see its [sky guide](https://github.com/maxliebscher/AllWeatherJS/blob/main/docs/sky.md#lighting-geometry)
for those. Rain and snow particles are not drawn, so precipitation presets
show their sky only.

### Reproduce Huntington locally

Use a trusted, prepared El Niño checkout with its Node dependencies and Git
history. The [Huntington adapter](huntington.mjs) reads the earlier builder
from `git show 4f4d3585:src/sets/huntington.js` and runs it with the current
dependencies. The other side uses the working files at the supplied root.
The example was measured at `5d1a5cac`. It never switches the project's branch.

```sh
node ../../scripts/blender/review.mjs ./huntington.mjs --root /path/to/mavericks --out /path/to/new-review
```

For the full review, prepare the optional inputs below. Run `npm run build -- --base ./`
in the game checkout after the latest change for a fresh host preview.

```sh
node ../../scripts/blender/review.mjs ./huntington.mjs --root /path/to/mavericks --out /path/to/full-review --aerial /path/to/pier.jpg --frames /path/to/captures --video host --browser chrome
```

| Review | What to look for |
|---|---|
| 3D orbit and optional Captures | Switch among the restaurant, Tower Zero, southside, promenade, under-deck and terrace views. Check the rail silhouette against water and the shadows under the roof. `--frames` reads pairs such as `before-high.jpg` and `after-high.jpg` for each ID in `high rail peak walk span terrace`. PNG works too. Match camera, time and exposure yourself. The tool checks dimensions and records hashes. |
| Flyby | Scrub the nine-key approach in 3D. `--video host` renders `flyby.mp4` through a local Vite preview with the game's ocean and lighting. Seed 7, four warm-up steps, one simulation step per frame, 660 frames over 22 seconds at 30 fps, 1600 × 900. Check railing flicker and the turn around the restaurant. |
| Footprint | Toggle the deck outline. Circles mark centres derived from the widened parts of the mesh. Crosses are independent hand readings. The four gaps measured 6.41, 9.42, 3.85 and 1.44 px from shore outwards, or 6.06 px RMS. The tower bay has the largest offset. These are approximate checks on this crop. |
| Costs | The extra buildings and supports increase submitted triangles. Instancing and batching reduce draws. Inspect the actual scene on the target device before making a performance claim. |

The optional local aerial is a north-up [USGS NAIPPlus export](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?bbox=-118.00665,33.6528,-118.00195,33.6572&bboxSR=4326&imageSR=4326&size=1200,1340&format=jpg&f=image).
The 1200 × 1340 raster keeps the requested centre and expands the latitude
span to fit its aspect ratio. The adapter pins its SHA-256 and projects the
actual deck edge into that returned extent. If the service changes, verify
the bounds, orientation and pixel landmarks before updating the hash and
calibration. Without `--aerial` the report compares against the recorded
points and the image tab stays hidden. No imagery is fetched by the tool.

| Full pier | Before | After | Change |
|---|---:|---:|---:|
| Submitted triangles | 11,700 | 30,792 | +19,092 |
| Draws per colour pass | 23 | 8 | −15 |
| Builder and facade source bytes | 7,687 | 29,850 | +22,163 |
| Gzip bytes | 2,672 | 9,230 | +6,558 |

The old builder stood alone. The current builder uses a separate facade
file (3,578 gzip bytes). The tool compresses each named input separately
at level 9. Line endings can affect these numbers. Measure bundled transfer
size, textures and frame time separately.

### Bring a different model

Copy the jetty adapter to your project. Only run adapters and dependencies
you trust. The runner calls its default export with `{ root, THREE, esbuild }`.
Return a `title` and the following fields. Use the same world units and Y-up
frame for every pose and mesh.

- `before` and `after` each supply a `label`, a `model` (static Three.js mesh
  or group) and `files` mapping display names to byte buffers. Use untextured
  built-in materials. For a Blender model, load each export in the adapter
  and pass its static meshes. Use host captures for skinning, effects and
  custom materials. Keep the project-specific loader with the project.
- `views` holds named presets with safe lowercase IDs, `eye`, `target` and
  vertical `fov` in degrees. `flight` gives `keys` with the same pose fields,
  `seconds`, `fps` and even `width` and `height`. Both movie modes use those
  samples. Optional `studio` sets the floor, fog, light and clipping distances.
- Optional `map` supplies `credit`, north-up `extent` [west, south, east, north],
  `size` [width, height], an `outline` and `checks`. Each check gives a `name`,
  a `model` point in the extent's coordinate system and an `observed` pixel
  pair from the upper left. Set `expectedHash` to bind a calibrated image.
- Optional `host(page, flight)` returns `frame(pose, index)` yielding a PNG
  data URL at the requested size and `close()` for cleanup. Fix simulation time
  yourself. The renderer receives each sample once in order.

**Reuse.** Muriel's scripts and adapters are MIT. The review bundles the
project's Three.js and its license into the local HTML. The game, imagery,
captures, browser and encoder stay outside Muriel. Treat HTML, reports and
videos as project material. Check input permissions before sharing them.

## Reproduce the runtime checks

From a prepared El Niño checkout, run the relevant group with Node. These
checks cover specific geometry and motion invariants. Also review the pixels
from the target camera.

```sh
node --test tests/rider-body.test.js tests/towRope.test.js
node --test tests/surfboards.test.js tests/longboard-shape.test.js tests/longboard-crossstep.test.js
node --test tests/steamer-lane-set.test.js tests/steamer-lane-shore.test.js tests/terrain.test.js
```

For an offline review, use the [redline manifest](../../references/redline-review.md).
Give both Peʻahi captures the same finding ID, such as `rear-sleeve`. Record
time, camera and revision for each. Describe the visible arm contour in the
finding and put the clearance measurement in the accompanying test report.
Keep local captures and their permissions with the project.
