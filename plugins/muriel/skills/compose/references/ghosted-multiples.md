# Ghosted multiples — a review sheet for authored variants

Use when a form is authored by hand (a profile, silhouette, path, curve, glyph,
layout) and now has variants, and someone has to judge whether each variant is a
good shape and whether a run of them reads as different things. Read the host
channel first: [svg](../channels/svg.md) for the sheet itself,
[science](../channels/science.md) when it goes in a paper.

The sheet is a grid of small multiples in which every cell draws its subject in
black over a thin grey copy of the reference. The grey copy is the ghost.

## Why the ghost

Small multiples ask the reader to compare across cells, which costs an eye
movement and a held memory of the first cell per comparison. Putting the
reference under the subject moves the comparison inside one fixation: the
difference is a visible gap between two lines. Change that is superimposed is
detected far more readily than change that must be remembered across a saccade.
This is design precedent (Tufte's small multiples, overlay in morphometrics and
type design), not something measured on this sheet.

## Three sheets, three questions

**Sections sheet: is each variant a good shape?**
Rows are the reference, then each variant, then the combinations that can occur
(half weight, variant plus a second axis). Columns are the states the form
passes through (keyframes, sizes, breakpoints). Ghost = the reference.

**Set sheet: does a run of instances read as different things?**
One cell per consecutive instance as the product would produce them. Ghost =
the same instance with the feature off. Under each cell print what produced it.

**Mesh sheet: does the form survive being built?**
When the form becomes geometry, capture the same instances from the product in
its wireframe or debug view, feature on and feature off, one fixed camera
relative to each instance, at the same moment. Overlaying two whole wireframes
is a tangle wherever they coincide; ghost only a crop of the region that
differs (off in mid-grey, on in a light tone, lighter pixel wins) and show the
whole instance, feature on, beside it. This is the sheet that shows bunched
rows, creases and gaps, which a section cannot.

The first can pass while the second fails. In the case this came from, three
wave profiles each passed the sections sheet, and the set sheet for one break
showed eight identical waves: its only variant was applied along the wave, not
per wave. Draw both.

## Contract

- **Draw from the product's own code.** Import the function that produces the
  form. A sheet drawn from a reimplementation certifies the reimplementation.
  If the code cannot be imported, copy it and say so on the sheet.
- **One frame for every cell.** Same scale, same origin, same aspect. A
  difference in position must mean a difference in shape. Include a baseline or
  datum line if the form has one.
- **Ghost under, subject over.** Ghost: thin, mid-grey, no fill. Subject: about
  twice the weight, near-black. Two line weights and two greys carry the whole
  encoding; add colour only for a third thing.
- **The reference row shows the ghost alone**, so the reader learns what grey
  means before meeting a cell with both.
- **Label rows and columns in text**, outside the cells. Text is at least
  16 px at the sheet's native size and 8:1 against its background.
- **Provenance under each cell on the set sheet:** instance id, the random draw,
  the weights. A cell that looks wrong is then traceable to its instance.
- **A line of caption says what is an estimate.** Authored numbers are not
  measurements.
- **Deterministic.** Fixed instance ids, no clock, no unseeded randomness. The
  script and its output path are recorded so the sheet can be redrawn.
- **Look at the render.** Rasterize the SVG and read the image. Path data that
  is finite and well formed can still draw a fold, a cusp, or a crossing.

## What to check on it

- A cell where black and grey coincide: the variant does nothing there. Intended?
- Black crossing itself, or a thin enclosed sliver: a fold in the blend.
- A difference confined to one small region across the whole sheet: the
  variants will read as a family, not as separate things.
- Intermediate rows that look worse than both ends: a linear blend of two good
  shapes is not always a good shape.
- A set sheet whose cells are alike: the variation is on the wrong axis.

## Limits

- It shows form, in section. It does not show the form on its mesh, in motion,
  lit, or at play distance. Follow it with frames from the product.
- More than about 8 columns or 6 rows and the cells get too small to compare;
  split by question instead of shrinking.
- The ghost works for line work. For filled or textured subjects use a
  difference image or an outline of the reference instead.

## Worked case

El Niño Surfer, wave cross-sections (`mavericks`, branch `feat/wave-archetypes`):
`scripts/look/shape-sections.mjs`, `scripts/look/shape-set.mjs` and
`scripts/look/shape-wire.mjs` (the mesh sheet; it found a pinched lip the
sections had passed), output in
`docs/shapes/`. The technique those sheets review is written up in that repo's
`docs/SHAPE_BLENDING.md`.
