---
summary: "Review Blender and procedural 3D assets in the target renderer, from reference silhouette and rig deformation to Three.js delivery."
read_when:
  - "Comparing a Blender model with reference images or setting a game asset triangle budget"
  - "Reviewing topology, skin weights, a rigged character pose or foot contact in motion"
  - "Checking a headless Blender bake, GLB export or Three.js handoff, named anchors and mesh bounds, packed vertex data or a fixed camera for the Three.js cinematic stage"
  - "Looking for the El Niño rider, surfboard and coastal landmark experiments or a synchronized 3D before and after viewer and cinematic flyby of Huntington Beach Pier"
  - "Checking aerial footprint alignment or comparing triangles, draw calls and compressed bytes"
channel: blender
status: active
requires:
  brand: optional
  audience: optional
output:
  kinds: [png, html, txt]
  registers: [app, interactive, presentation]
peer_channels:
  - spatial
  - maps
  - interactive
  - video
---

# Blender — judge a 3D asset where it appears

The lighthouse can match a photograph in the studio and disappear inside a house
on the coast. Start with the view in which someone needs to recognise a shape,
follow a movement or see a contact. Preserve that view through the edit and the
handoff. A close-up helps explain a failure. The target view decides whether
the fix survives.

Part of [muriel](../SKILL.md). Start with the
[El Niño experiments](../examples/blender/README.md) for a rider bake,
five surfboards, two shoreline landmarks and a Huntington Beach Pier flyby.

## When to use

Use this channel for a visible choice about shape, surface, deformation,
placement or fidelity after export. It also applies when the asset is built
directly in the game. Leave routine conversion, rendering and rig implementation
with the production tool. Blender is optional for review.

Pick the channel by the question still open. Use [spatial](spatial.md) for
depth and composition across a scene, [maps](maps.md) for measured terrain and
coordinate frames, [interactive](interactive.md) for camera controls and
[video](video.md) for sequencing.

For Three.js, use the [handoff field guide](../vocabularies/threejs.md) to
decide what to bake, what the host must keep and how to isolate a bad frame.
Start a replacement brief with the opening view, the one pose most likely to
break, and a short list of things the artist must leave alone.

## Tooling

For a seeded film or a still at an exact frame, start with the
[Three.js cinematic stage](../examples/stage/README.md). It shares the review
camera and encoder. The storm and field examples render from code. The ENS
example checks an existing game edit against direction cues and preserves its sound.

| Tool | Strength | Recipe |
|---|---|---|
| Blender | Inspect form and deformation | Match the reference camera, then check a second angle, flat shading and the posed wireframe. |
| Project's headless build | Reproduce an export | Run a trusted driver in a fresh process and empty output directory. Record version, arguments, log, output size and hash. |
| Three.js or the target engine | Check what ships | Load the delivered bytes with production materials, decoders, pose solver, lights, camera and terrain. |
| [Static mesh review](../scripts/blender/review.mjs) | Inspect two revisions with one camera | Run the [Huntington example](../examples/blender/README.md#4-huntington-beach-pier) for an offline viewer, flight, aerial overlay and cost report. |
| [Muriel redline](../references/redline-review.md) | Compare revisions offline | Pair matched PNGs, keep the finding ID stable and mark the visible region in capture pixels. |

## Patterns

### 1. Pick the view and the constraint

Write one sentence naming the cue, the view, the state most likely to break it
and what must stay fixed. For a surfer, follow the rear sleeve past the vest
in a deep turn while both hands stay on the tow handle.

- Use a reference for proportions and another for context. Record the source,
  permissions and uncertain dimensions. A foreshortened photograph alone gives
  weak evidence for depth. Match the horizon and camera before changing scale.
- Block in the silhouette at delivery size. Compare the outline, empty spaces
  and overlaps before adding surface detail. Check a second angle for thickness.
- Record units, up and forward axes, origin, rest pose, joint order, attachment
  points and material slots. Separate invariants from things free to change.
  Keep a procedural builder when it also supplies collision or contact geometry.

### 2. Spend geometry where the view or pose needs it

Set a budget for this asset on this device, including instance count and
closest view. Count triangles **after** modifiers and triangulation. Record
the whole scene separately. Inspect normals, winding, open seams, collapsed
faces, UV splits and coincident surfaces. Distinguish an intentional opening
or duplicated cap rim from a crack before welding vertices.

Follow the loops through a bent shoulder, hip or knee. Check finite transforms,
joint indices, influence limits, normalised weights, bind matrices and socket
positions. Compare rest, an extreme, a transition and a repeated seek. Probe
contacts on the deformed surface in one coordinate frame. Record units,
tolerance and deliberate exceptions such as toes over a board's nose.

### 3. Reopen the delivery

For an existing project driver, the shape of a background run is

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python path/to/trusted_driver.py
```

Review the driver first. It runs with your permissions. Stage its inputs away
from working files and verify it produced a fresh, readable file. The
[example checker](../examples/blender/check_rider.py) does this for a
self-contained driver with a known output path.

- **GLB or glTF.** Reimport in a clean process. Compare extents, axes, named
  parts, materials, texture references, skeleton and sampled clip poses. Then
  load the same file through the application. Check decoder availability,
  colour space, transparency, shadows and the loading or failure state.
- **Custom buffers.** Validate lengths, index ranges, weights and budgets,
  then bind them to the existing runtime skeleton. Exercise live motion and
  playback separately. A byte match establishes reproducibility only.
- **Procedural objects.** Capture the actual generator inputs. Check contact,
  occlusion and depth flicker in the assembled scene while moving the camera.

For a web delivery, measure transferred bytes, texture memory, draw calls and
frame time on the target device as relevant. Change one cost at a time. Try
removing hidden faces, baking detail or compressing a copy. Recheck close and
distant views, silhouettes and animated joints with the real loader. Record
which cost improved and any visual loss. Leave unmeasured performance open.

If two builds must agree on attachment points or extents, add
[alignment checks](../examples/blender/README.md#check-a-blender-handoff).
Pick the named parts before editing. A tow point can move without changing a
single triangle. Conversely, a rail can disappear between two unchanged ends.
Check placement numerically and inspect the whole span in the shared view.

### 4. Show the decision

Lock camera, crop, resolution, pixel ratio, light, exposure, seed and time
across revisions. Keep a full-size frame and a locating crop if needed. For
motion, include neighbouring frames or a short loop. In the handoff, name
the visible problem, change, observed result and remaining uncertainty.
Separate measurements, visual judgment and evidence from people using the
result. Retain the capture recipe with the files.

Before publishing a render, keep the working scene's path out of the image
metadata: set `scene.render.use_stamp_filename = False`.

For static meshes, start with the [review adapter](../examples/blender/README.md#4-huntington-beach-pier).

1. **Match the cameras.** Orbit both models together. Switch between full views
   without moving the camera. Check the same views in the host for occlusion.
2. **Fly the approach.** Save a path of eyes, targets and vertical fields of
   view. Scrub the turn, then render the same samples against the host clock.
3. **Check placement.** Project the measured outline on a credited, north-up
   image. Check independently marked points. Look for a consistent offset or a
   drifting scale before moving individual parts.
4. **Explain the cost.** Compare submitted triangles, draws and the same set of
   deliverables in bytes. Open Costs to verify the mesh counts in WebGL. A
   change in one of these numbers alone says little about frame time.

### 5. Diagnose metal, glass and water

Polished and clear surfaces mostly show their surroundings, so a material edit
is often the wrong first move. Keep the camera, exposure and geometry fixed,
change one suspect at a time, and restore it before testing the next. These
rows are starting hypotheses from production notes. Confirm them in your scene.

| What you see | Test first | If the test confirms it |
|---|---|---|
| Metal is sharp but grey, almost satin | Hide the floor from glossy rays for one draft | Restore the floor. Reshape what the metal reflects with a broad, soft-edged dark card. |
| Metal is soft everywhere | Lower roughness alone, then switch off bump and normal maps, then denoising | Correct the setting that restored the edge. |
| A hard rectangle or a stripe that stops partway | Hide light panels and cards one at a time | Widen, feather, turn or move that source. Follow its reflection along the whole object. |
| A hard shape inside clear water or glass, with nothing there in frame | Check sources outside the crop, including those hidden from the camera | Feather or enlarge the source. Reflected and refracted rays can still reach it. |
| Facets or steps in a curved reflection | Render the crop at higher native density, then compare smooth normals with added geometry | Fix the mesh or normals. For water, also try a lower wave height. |
| Fine grain, combing or missing droplets | Compare raw and denoised versions of the same render | If raw is noisy, add samples. If raw has the pattern too, look at the surface. |
| A thin seam at a product edge after compositing | Compare the direct render with the composite at the same pixel density | If only the composite has it, fix the layer edge or its contribution. |
| An edit changes nothing | Confirm which material the object uses, including overrides, and that the light is active | Edit the one in use. |

Judge the fix in a crop rendered at native resolution, then in the whole frame.
An enlarged preview adds no detail, and a good crop can hide a poor reflection
elsewhere. Clear paths also need checking in the target engine: a real-time
renderer may approximate the reflection or refraction that Cycles traces.

## Anti-patterns

| Symptom | Next check |
|---|---|
| The mesh passes but a sleeve cuts through the chest | Compare the bind pose, solver output and replay at the same instant. Locate the first divergence before resculpting. |
| Both foot pivots sit on the board but the toes float | Test sole vertices against the deck at their actual position, including banked poses. |
| A landmark looks fine in isolation | Inspect the mapped site from the approach camera. Check neighbouring buildings, ground heights and nearly coplanar faces. |
| A smaller download gets a pass on byte count alone | Decode it in the shipping viewer, compare the matched frames and measure load and frame costs separately. |

## Reuse boundary

Keep the project driver, models, reference images and captures with their
owners. The rider checker uses Python's standard library outside Blender.
The optional static review uses the project's Three.js and esbuild. Video
also needs a browser, Playwright and a separate FFmpeg executable. Muriel
ships no add-on, third-party skill, media or codec. Check the
[Blender licensing FAQ](https://www.blender.org/support/faq/) before
distributing scripts that call Blender's Python API. Record asset permissions
separately from tool licenses.
