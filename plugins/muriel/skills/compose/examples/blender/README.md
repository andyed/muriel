# El Niño — check the model, the pose and the scene

Three reviews from *El Niño Surfer* (project snapshot `3aed120c`). Only the
rider mesh was baked in Blender. The boards and coastal sets are procedural
Three.js geometry. All three use the [Blender channel](../../channels/blender.md)
to decide **which part of the pipeline needs a change**.

| What looked wrong | Comparison that isolated it | Where the correction belonged |
|---|---|---|
| Rear sleeve disappeared into the vest | Same replay time, live pose and reconstructed pose | Arm solver and playback |
| Toes extended past the narrowing tail | Overhead outline, then loaded deck with skinned feet | Stance and foot angle |
| The museum looked right until placed on the coast | Isolated model, then the same landmark from the water | Neighbouring scenery |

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
