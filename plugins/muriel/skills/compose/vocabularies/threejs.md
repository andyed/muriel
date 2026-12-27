# Three.js — keep the part that makes the picture work

Before asking for a sculpt, freeze one frame in the application. Name the
cue someone needs to see there. Now remove a layer. Does the sleeve come back
when you restore the live pose? Does the tower clear the roof when you hide
a neighbouring building? Each test should tell you where the next edit belongs.

For seeded stills, timed effects and frame-by-frame film export, start with
the [cinematic stage](../examples/stage/README.md).
Use [Blender review](../channels/blender.md) for the asset and its delivery.
Use [spatial](../channels/spatial.md) for depth and composition. For a flat
diagram with selectable labels, try SVG first. For a moving camera, changing
occlusion or a surface responding to light, work in the host's 3D scene.
Keep the host's loader, renderer and locked Three.js version. The
[test jetty](../examples/blender/README.md#try-the-tools-without-the-game)
is a stand-alone starting point using Three.js 0.187.0.

## Choose where to edit

| What breaks in the target frame | First comparison | Likely owner if that isolates it |
|---|---|---|
| A curve reads as a block at the closest useful view | Flat silhouette from the opening camera and a quarter turn | Profile, cross sections or bevels in the builder or sculpt |
| A sleeve vanishes only on replay | Same time and camera, live joints against reconstructed joints | Pose solver or playback |
| A rope leaves clear air | Exported attachment against the runtime node, then both under bank | Bake frame, pivot or attachment code |
| Teeth move with the wrong lip | Inspect the packed weights at rest and force both jaw extremes | Export attribute or deformation shader |
| A landmark disappears on approach | Isolated mesh against the assembled coast at the same camera | Placement, neighbouring geometry or depth precision |
| A polished object looks flat | Hold the material fixed and change what it reflects | Lighting or environment. Try the [surface tests](../channels/blender.md#5-diagnose-metal-glass-and-water) |

Keep procedural geometry when it also defines contact, collision or adjustable
dimensions. Bake a stable shape when the artist needs direct control over its
profile. Mix them when the application supplies motion, interaction or surface
detail. Give each quantity one owner.

## Write the replacement brief before modelling

1. **View.** Give the opening and hardest cameras as eye, target, vertical
   field of view in degrees, pixel dimensions and crop. Include roll or a
   camera matrix for a banked view. The review presets assume upright Y-up
   cameras. Its responsive orbit view can widen framing. Use the fixed-size
   host capture for a pixel comparison.
2. **Frame.** State units, forward, up, origin and rest pose. Mark one
   asymmetric feature to catch a mirror. For the tanker, Blender XYZ becomes
   game `[x, z, -y]`. The GLB exporter already converts to Y-up. Applying
   the same conversion again in the loader rotates the ship a second time.
3. **Interface.** List exact part names, sockets, pivots, vertex channels and
   what moves each one. State what can be changed. Include the simplest pose
   or input that exposes a broken connection.
4. **Budget.** Set limits for this view and device. Count the built asset
   after triangulation and the whole scene after instancing. Compare source
   bytes, draw calls, frame time and visual loss separately.
5. **Return.** Keep the trusted driver, source revision, input hashes, export
   settings and output hashes. Reopen both deliveries. Scrub away from the
   hard pose and back, then inspect the neighbouring frames.

## Three handoffs worth keeping

**IceMelt tanker.** A Blender export keeps object transforms. The JSON bake
applies world matrices to vertices and rounds positions. The game rebuilds
normals. Comparing local arrays would make harmless differences look like
damage. Compare the tow origin and named mesh bounds in the same frame first.
Then orbit past the torn shell and waterline. In the [worked comparison](../examples/blender/README.md#check-a-blender-handoff)
the two hulls showed different flecks along the red paint despite matching
bounds within tolerance. Inspect normals and overlapping faces separately
before attributing that difference to either. Source paths at IceMelt
`ed30f0a` are `scripts/blender/build-tanker.py` and `src/model/derelict-tanker.js`.

**Tiki head.** Here the current GLB comes from code. A hand sculpt is a
possible replacement. Preserve `Head`, `TeethUpper` and `TeethLower`. Leave
eyelids, gaze and wood grain to the host. The loader renames `COLOR_0` from
Three's `color` to `aData`. Its fourth channel drives the jaw in both the
visible and depth passes. A pleasing still with the mouth closed tells you
nothing about those weights. Check upper teeth at zero, lower teeth at one,
then watch the shadow while the jaw opens. See tiki-head `4dcef1d`,
`docs/BLENDER_SPEC.md`, `src/main.js` and `src/wood.js`.

**El Niño rider.** The [rider bake](../examples/blender/README.md#1-keep-the-rig-change-the-rider)
can match byte for byte while the rear arm cuts through the vest in playback.
Keep the rig and test live and replay separately. A foot pivot on the board
can still leave toes hanging over the rail. Check the deformed sole at the
actual stance and name any deliberate overhang.

## Make the comparison repeatable

- **Static.** Update matrices before serializing a fresh scene. Preserve
  edited position buffers when a primitive's constructor no longer describes
  its shape. The [review runner](../scripts/blender/review.mjs) does both.
  Share the camera across revisions. Independently fitting each mesh can
  hide a scale or origin error.
- **Live.** Use the application's render path for skinning, custom shaders,
  sky, reflections and postprocessing. Lock seed, exposure, light, device
  pixel ratio and simulation time. If a sky mesh takes over the background,
  check whether `scene.background` is still a colour before writing to it.
  Exercise that transition in the browser.
- **Motion.** Sample one camera path. Feed the same pose and frame index to
  both builds. For a stateful simulation, reset to a seeded state and step
  through the intervening times on a backward seek. Compare a repeated frame
  before encoding. The [weather jetty](../examples/blender/jetty-weather.mjs)
  shows the fixed-step approach. Check glints and fine waves at distance
  while moving. A clean close-up can hide shimmer on approach.

Report which frame changed, which measurement held and which visual question
is still open. A matching bounding box can contain a completely different ship.
