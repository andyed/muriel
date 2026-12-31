# Changelog

All notable changes to muriel are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
version numbers follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- **AllWeatherJS** (`muriel/weather/vendor/allweatherjs/`) updated from
  `8e715ff` to `fcc75ac`, still 0.3.0 and unchanged from upstream. Fixes
  local rain at start and on resampling, the thunder queue, lightning
  contact, scene fog on WebGPU materials and per-frame allocations, and adds
  input validation. The peer range now allows Three.js 0.188.

### Added

- **Drag release rule** (`references/motion-craft.md`) and a render-metadata
  note (`channels/blender.md`), from a re-review of loouis/skills (MIT) at
  `d570fd8`; no upstream code is included.

- **ASCII wireframes** (`references/ascii-wireframes.md`): sketch competing
  layouts or methods for one screen as text, with a shared legend and size
  envelope, and write each variant's method under its drawing. The legend,
  sizes and hand-off notes are adapted from humbleteam/ascii-wireframes (MIT);
  see `THIRD_PARTY_NOTICES.md`.

- [Three.js cinematic stage](plugins/muriel/skills/compose/examples/stage/README.md) with seeded storm and field scenes, frame cues, rewind checks, GPU stills, silent H.264 export and contact sheets. The jetty weather review shares the runner. An optional ENS example adds chapters to an existing real-time ride and checks both encoded streams.

- **Three.js handoff** (`vocabularies/threejs.md`, Blender review). Compare
  named anchors and mesh bounds in the shared frame. The optional Alignment
  view lists failures first. The new IceMelt tanker example compares a
  Blender GLB with the game’s JSON reconstruction.

- **Overlapping outlines** (`channels/svg.md`): mask a rear shape with the
  front shape's painted area, set a tucked join or even gap through the mask's
  stroke width, and check the joins on light and dark backgrounds.
- **Metal, glass and water diagnosis** (`channels/blender.md`): what to test
  first for grey metal, hard reflections, faceting, grain and seams.
  `PRIOR_ART.md` credits loouis/skills (MIT) for the ideas behind both; no
  upstream code or media is included.
- **Planted-shore jetty** (`examples/blender/jetty-shore.mjs`): the test
  jetty on a sloped beach (shallow seabed, wet band, dry sand, dunes, one
  heightfield) planted from [WeedsJS](https://github.com/maxliebscher/WeedsJS)
  (MIT, Max Liebscher), one instanced mesh per species from a fixed seed.
  The bare beach is the before. 11,332 → 34,242 triangles, 3 → 8 draws. WeedsJS is installed by the reader
  beside Three.js and is not vendored. `PRIOR_ART.md` credits WeedsJS and its
  sibling AllWeatherJS, whose weather needs a live renderer and so goes
  through host captures rather than the static review.
- **Planted shore under an AllWeatherJS sky, as stills and video**
  (`examples/blender/jetty-weather.mjs`): both jetty revisions under an
  [AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS) sky (MIT,
  Max Liebscher), one PNG per named view for the review's `--frames`
  Captures tab, and with `--video` an MP4 flyby along the adapter's camera
  path. Wavy water reflects the sky through AllWeatherJS's reflection
  lookup, glints in the sun, shows sand through the shallows and draws a
  swash line. The weather and waves advance only in fixed steps from a
  preset, solar hour and seed; `weather.json` records the recipe, GPU,
  versions and frame hashes. Two runs on an M3 Max (ANGLE on Metal) gave
  identical stills, identical film frames and the same MP4. Runs in
  headless Chrome on the GPU; AllWeatherJS and Playwright are installed by
  the reader, not vendored.

## [0.17.0] — 2026-12-20

Release note: [`releases/v0.17.0.md`](releases/v0.17.0.md).

### Added

- **`channels/blender.md`** (active): judge a Blender or procedural 3D
  asset in the view where it ships — reference silhouette, triangle budget
  per asset and camera, topology and skin-weight checks, a reproducible
  headless bake, and the Three.js or engine handoff. Routed from `SKILL.md`
  (the skill description now names Blender asset review), the README
  channel table, the site nav and `docs-list` (journey tests added).
- **El Niño examples** (`examples/blender/`): the rider rebake checker
  (`check_rider.py`, standard library only, JSON on stdout, nonzero on a
  bad buffer, failed process or byte difference), five surfboards checked
  with the feet attached, and two coastal landmarks matched from the water.
- **Static mesh review on Three.js** (`scripts/blender/review.mjs`,
  `viewer.mjs`, `flight.mjs`, `measure.mjs`, `movie.mjs`). An adapter
  returns two revisions; the runner writes one offline `review.html` (the
  project's own Three.js and its license bundled in, no network requests)
  and a `report.json` with byte hashes, triangle and draw counts and
  deltas. The viewer orbits both revisions under one camera, scrubs a
  Catmull-Rom flyby, projects a deck outline over a credited north-up
  aerial with control-point errors, and checks submitted triangles and
  draws against WebGL. `--video host|studio` renders the flight to MP4
  through Playwright and FFmpeg. Muriel ships no Three.js, browser, codec
  or media.
- **Two adapters:** `jetty.mjs`, original geometry for trying the tools
  without a game (84 → 132 triangles, 7 → 2 draws), and `huntington.mjs`,
  the Huntington Beach Pier rebuild in *El Niño Surfer* (11,700 → 30,792
  triangles, 23 → 8 draws per colour pass, 6.06 px RMS footprint error).
- Tests: `tests/blender.test.mjs`, `tests/test_blender_example.py`, and an
  optional local browser check, `tests/blender-browser.mjs`.
- `PRIOR_ART.md` credits EL4CTEO/blender-skills,
  majidmanzarpour/blender-game-skills and cth9191/blender-to-web (all MIT,
  workflow influence only; no code or assets taken).
- `TODO.md` queues a Three.js scene stage built against procedural storms
  and fields, with camera paths on Three.js.

## [0.16.0] — 2026-12-17

Release note: [`releases/v0.16.0.md`](releases/v0.16.0.md).

### Added

- **`channels/maps.md`** (partial-mvp): one channel for maps and terrain
  over `muriel.geo`, `geo_layers` and `geo_heightfield` — what a `Grid`
  must state (registration, nodata, provenance, scale), which drawing of one
  field answers which question, rules for the figure (interval, datum,
  exaggeration, scale bar, heading, attribution, modelled vs measured), and
  what is not built yet. It replaces the `channels/topography.md` that
  `spatial.md` had queued. Routed from `SKILL.md`, the README channel table,
  the site nav and `docs-list` (two new journey tests); before this, a query
  for terrain, contours and DEMs returned only the control-map reference.
- **`ridgemap` takes a `muriel.geo.Grid`**, read north row first.
- **`muriel.geo_heightfield` — `muriel.heightfield/2`** (`geo_heightfield.py`
  / `geo_heightfield.mjs`, zero dependencies). The on-disk grid moves out of
  `geo` into its own module and now covers what glacier-futures writes:
  `int16le`, `uint16le` and `uint8` samples; a `linear` transfer
  (raw × scale + offset) or a `square` one ((raw / rawMax)² × scale, which
  spends the codes on thin ice); several bands in one file, with optional
  named `axes` such as scenario × year; and `nodata: null` for files with no
  sentinel, where a writer refuses NaN. `decodeTable` gives a viewer the
  256- or 65536-entry lookup it keeps beside the raw bytes. `/1` headers still
  decode. Every bundle file of all ten glacier-futures glaciers (bed, ice
  frames, GLO-30 surface, consensus thickness) decodes and re-encodes
  byte-identically in JS, and on Grinnell in Python; the ice table equals
  the viewer's own Float32 decode at all 256 codes. Values that do not fit,
  or land on the sentinel, throw instead of clamping. Breaking: `encodeHeightfield`,
  `decodeHeightfield`, `HEIGHTFIELD_FORMAT` and `INT16_NODATA` are no longer
  exported from `geo` (no consumer had adopted them yet).
- **`muriel.geo_layers` — slope, aspect, contours, depression fill, flow
  accumulation** (`geo_layers.py` / `geo_layers.mjs`, zero dependencies).
  Contours come back as stitched polylines in grid coordinates, flagged
  open or closed, with saddles decided by the cell centre; snowmelt's
  `contourSegments` returned loose segments. Lines end at nodata instead of
  tracing a false 0 m shore. Fill and flow are ported from icemelt's drip
  trail with 8-connected priority-flood, neighbour distances from the
  grid's real dx and dy (the original assumed square cells), nodata as
  outlets, and Float64 output so an `eps` slope survives at 4,000 m.
  `gradient()` is now shared by `hillshade`, `slope` and `aspect`. The
  Python suite runs the JS module on a 17 × 13 test terrain and compares
  every layer.
- **`muriel.geo` — frames and grids for maps and terrain** (`muriel/geo.py`
  and `muriel/geo.mjs`, zero dependencies, one contract held by
  `tests/fixtures/geo-parity.json`). Seeded from snowmelt's atlas and map
  geometry after a survey of five games found metres-per-degree constants
  of 110574, 110950, 111132, 111195 and 111320 in use, about 18 bilinear
  samplers with three edge rules, and hillshades that read nodata as 0 m.
  `metresPerDegree` defaults to WGS84 and matches pyproj Geod to 0.05 m.
  A `Frame` (origin, compass heading, anchor, handedness) serializes to
  JSON and reproduces mavericks' `toGame` and flint3d's reach frames
  exactly. A `Grid` states its registration, nodata and provenance
  (measured / inferred / generated), and `sample` takes its edge and
  nodata rules as arguments. `hillshade` leaves holes as holes.
  `encodeHeightfield` writes one Int16 form whose header carries scale,
  offset and sentinel, and throws instead of clamping.
- **`muriel import` reads prose-only DESIGN.md files.** Stitch's own
  `design-md` and `taste-design` skills still write DESIGN.md with no
  frontmatter, colours given as `**Name** (#hex) — role` bullets, and the
  importer rejected both of the examples they ship. It now reads those
  bullets from the Color section, infers background, foreground and accent
  from the role text, and names every inference in a WARN. A palette that
  states no single accent gets none. `import-corpus` counts these imports
  separately. Non-hex values (rgba borders and shadows) are skipped with a
  WARN.
- **Two absolute bans: `fabricated-metrics` and `filler-copy`.** Stat tiles
  and "By the numbers" blocks filled with figures the brief never supplied,
  and copy that holds space without saying anything (scroll cues,
  `SYSTEM // 2024` eyebrows, "John Doe"). `devibe` gains `stat-block-filler`
  (warn) and `filler-ui-copy` (info) and two `hype-copy` patterns; the
  critique and Pedant probe lists gain a stat-block probe that grades an
  unbacked block `HIGH`. Condensed from stitch-skills' `taste-design` list.
- **`muriel control-map`: every control's home, in every state, as fact.**
  Reads a JSON census of a UI's settled states and each state's controls,
  and reports each control's distinct screen homes, the states that put a
  control somewhere new, and how much of the protected subject each state
  covers. An undeclared second home exits 1. Built after a Spinodal UI
  passed three jury rounds and the owner rejected it within the hour for
  "spawning buttons in different and random places": each walk of one
  journey looked coherent, and the one moving readout the Walker saw was
  rated LOW. `references/control-map.md` says how to harvest a map and who
  acts on each line.
- **`muriel redline`: an offline review of revisions and findings.**
  `muriel redline review.json --output review.html` packages captured
  revisions and authored findings into one HTML file: scrub revisions,
  compare the original, inspect redlines and pixel distances, read each
  finding's evidence. A revised capture never marks a finding resolved on
  its own; the critic keeps its read-only contract and the calling agent
  does the packaging. Includes a three-revision jury example.
- **Flow patterns P13 and P14.** P13, a transient in the layout flow: a
  timed message inserted into a panel's flow pushes the controls below it
  while the person aims (Protoplasm, 2026-11-05). P14, shown but inert: a
  control on screen in a state where it does nothing (El Niño Surfer's clip
  render, 2026-12-09). The control map records liveness with each box.
- **Affordances before instructions.** `SKILL.md` and design synthesis: a
  concept that needs a paragraph to explain basic controls needs another
  design pass.
- **Demonstration storyboards and a marketing-pages reference.** Motion
  craft gains a storyboard prompt for product demonstrations and
  stationary-reconstruction, protected-region and loop checks;
  `references/marketing-pages.md` covers visitor context, objections and
  claim/evidence placement. Credited to elayadesign/ai-design-skills in
  `PRIOR_ART.md`.
- **Context routing.** `CLAUDE.md` / `AGENTS.md` hold the repository's
  invariants, and `scripts/docs-list.mjs` returns a bounded list of source
  summaries for a task (`CONTEXT_ROUTING.md`).
- **`muriel route`: send an owner's complaint to the lens that can answer
  it.** Takes the complaint verbatim and names the first move, the seats and
  tools that can settle it, what closes it, and what will not settle it,
  across ten lenses (defect, spec, taste, reading, discoverability,
  placement, motion, sound, magnitude, wording). Its cues and tests come from
  the owner's own lines on Spinodal, typos kept. Built because muriel's
  costliest misses there were routing errors: "FUGGGGLY" went to the Loupe
  alone and came back "ship yes"; a discoverability finding was closed by
  adding text while the owner kept saying the jets were unclear; a sound
  sitting cleared 36 findings before the owner cut sound as "too pinbally".
- **`muriel rasterize` — SVG to PNG without Cairo.** The critique agent's
  rasterize step called `cairosvg`, which on Windows installs and then fails
  at import (no `libcairo-2.dll`). `muriel.rasterize` keeps cairosvg first
  and falls back to ImageMagick 7 (`magick`), whose Windows build carries
  librsvg and Cairo itself. Its librsvg reads only the first family of a
  `font-family` stack and rounds weight 600 to Bold, so before the render
  every stack is resolved against `magick -list font`. The CSS keywords muriel's
  generators lead with (`ui-sans-serif`, `system-ui`, `ui-monospace`)
  resolve to the faces a browser picks. On Windows, intermediate weights
  become their named faces ("Segoe UI Semibold"), chosen by the CSS
  weight-matching rule. Prints the backend, every substitution, leftover
  font fallbacks, and a note when `<image>` elements are present, since
  ImageMagick's librsvg drops them. The critique agent and the repo's
  permission allowlist now point at it.

### Changed

- **The jury social cards show one exhibit.** A dashboard panel a coding
  agent drafted, the same panel after two jury rounds, and how many of six
  seats would ship each; `assets/social/jury-case.md` records the reviews
  and ballots behind the count.
- **`muriel.collection` follows Wunderkammer 0.5.0.** `validate()` and
  `muriel collection validate` now check for 0.5.0 by default, so a clip's
  `video` passes without `--release`. The release that was called `next` is
  0.4.0, and `--release next` is gone; `--release 0.3.0` still refuses
  `video`, as that wall does. The collections reference pins every link to
  the `v0.5.0` tag, gives the example's size as 301, and records the
  jsDelivr content types as re-checked on 2026-11-15.

- **The zooming reference says details on zoom is off by default in
  Wunderkammer.** `references/zooming-interfaces.md` described the flat
  wall's scale-driven detail rule as it stood at 0.3.0. Since 0.4.0 the rule
  runs only with `?zoomdetail=on`, and the reference now says so, says why,
  and links the open questions.

- **The jury stipulates the control map before seating on interactive UI.**
  `jury.md` replaces the "no muriel tool yet" displacement note with the
  census, gains [What no seat holds](plugins/muriel/skills/compose/references/jury.md#what-no-seat-holds)
  (whether an overlay earns its pixels; closeness to a sibling product),
  which goes to the owner as one side-by-side page before any panel, and
  adds chair duty 11: hand back a working link, a side-by-side page, and
  the URL parameter for anything still behind a flag.
- **The chair routes a complaint before seating anyone.** `jury.md` gains
  [Routing a complaint](plugins/muriel/skills/compose/references/jury.md#routing-a-complaint);
  chair duty 1 quotes the complaint and records its route, and a finding
  raised from a complaint stays open until its lens's close condition holds.
- **The ballot's `Reasoning:` field is now `Rationale:`, for every seat.**
  A field named `Reasoning` in a subagent prompt reads as a request for the
  model's private chain of thought and can trip a safeguard; on Spinodal it
  forced the Walker to run from a paraphrase of its own definition. Same
  position (before the vote), same content. Ballots written before this
  release still carry `Reasoning:`; read them as the same field.
- **The Walker's moving-target rule has a floor.** A control the person
  returns to that sits somewhere new is at least HIGH, however few pixels
  it moved. The Walker now tests the control map's declared-move reasons,
  the one piece of design rationale it is given.

### Fixed

- **`ridgemap` no longer crashes on nodata.** One NaN in the field gave a
  ridge point of NaN and `.svg()` raised `ValueError`; a NaN in the first
  cell also corrupted the value range. Any real DEM has voids. Ridges now
  break into `Ridge.segments` at non-finite samples, the occlusion fill sits
  only under data, the range comes from finite samples, and an all-nodata
  field is an error unless `vmin` and `vmax` are given. Hole-free fields
  render byte-identically (the `--ridgemap` demo is unchanged).

- **Impeccable bridge pins 4.9.2 and reports incomplete scans honestly.**
  Exit 1 with valid JSON no longer becomes a clean report. Partial findings,
  diagnostics, upstream status and version remain available; advisories are
  separate, and finding IDs, line numbers and snippets survive presentation.
  Unknown JSON shapes fail explicitly. Removed hard-coded rule-count claims.
  Legacy `--fast` is rejected before launch because upstream now ignores it;
  local targets select static analysis and URL targets require a browser.
- **One bad cover no longer stops a tile field.** `TileAtlas.draw` refuses
  an image that would taint the atlas canvas, such as an SVG holding a
  `<foreignObject>`, and the loader fails that one tile like a broken image
  (`tests/spatial-atlas-taint.test.mjs`).

## [0.15.0] — 2026-10-30

**muriel designs behavior, and the jury sees sequences.** muriel now frames itself as an interaction and visual-design system. Task analysis, GOMS, and task observation decide which work a flow should ask of a person before its controls are arranged; interaction contracts check that a flow holds together across its states; semantic zoom, linked displays, brushing, and faceted exploration share one multiscale contract. The jury grows from five seats to seven: the Loupe judges finish in 4× close-ups, and the Walker walks a flow frame by frame with the task in hand. Diagrams gain seven generators and carry their data and an accessible-figure contract; `muriel.collection` validates Wunderkammer collections; a prose channel says how to write the text people read; `muriel line-ends` fails strokes that end on nothing. Long-form notes: [`releases/v0.15.0.md`](releases/v0.15.0.md).

### Added

- **Task analysis, GOMS, and task observation: design the work before
  arranging the controls.** `references/task-analysis.md` turns a goal into
  alternative methods, selection rules (can the person see which one
  applies?), the knowledge each step assumes, a first-use cognitive
  walkthrough (Wharton et al., 1994), and acceptance journeys.
  `references/goms.md` says which model answers which question. All four
  variants estimate time; CMN-GOMS and NGOMSL also predict operator
  sequences, and NGOMSL predicts working-memory load and relative learning
  time. Project Ernestine is there as the reason to count the critical path,
  not the steps removed. `references/task-observation.md` turns interaction
  events into evidence after Hilbert and Redmiles, Uzilla, and *Instrumenting
  the Dynamic Web*, without reading intent into logs. Worked cases, an
  evaluation protocol, and a research intake with a checked bibliography come
  with them. SKILL.md and five references route there with one trigger:
  before designing or changing a multi-step flow.

- **Interaction contracts check continuity across states.** Each state can
  pass while the sequence fails. `references/interaction-contracts.md` now
  requires that the next action stays put, that a control which changes
  meaning cannot misfire on a tap aimed at its old label, one indicator per
  quantity, results tagged with the revision that produced them, and output
  checked where it lands rather than at "ready". The proof checklist and
  anti-patterns gain matching rows.

- **A seventh jury seat, the Walker, and `references/flow-patterns.md`.**
  Every other seat judges one frame. The Walker gets the task and an ordered
  filmstrip with a manifest of the next action's name, box, enabled state,
  and focus. It asks the four walkthrough questions at each step and judges
  what only shows across frames: a moving target, a relabel under the
  finger, a handoff the system could run, a journey that ends at "ready".
  After its walk it checks `flow-patterns.md`, twelve sequence failures with
  fixes, sources (WCAG 2.2, Apple HIG, Tidwell's *Designing Interfaces*), and
  a status the chair keeps from the ledger; each finding is tagged
  `source: walk` or `source: pattern`. Its first sitting, on Protoplasm's
  video export, filed ten findings, five of them confirmed against the code,
  the frames, and the delivered files.

- **The docs build fails on a broken internal link.** `site-docs/audit_links.py`
  audits the built site and `site-docs/test_links.py` tests the audit; the
  docs workflow runs both before it publishes. The site also features
  Wunderkammer and its HyperFrames films, links the demos and guides to each
  other, and holds the illustrated jury page back until its visual is done.
  Spatial cards cancel stale focus flights and restore framing atomically
  under reduced motion (`tests/spatial-focus.test.mjs`).

- **`muriel line-ends`: a rendered check that fails any stroke ending in
  mid-air.** In headless Chromium it finds every open end of every stroked,
  unfilled path, line and polyline, and fails the ones that land on nothing.
  An end passes on another stroke, a shape's outline or flat fill edge, a dot,
  within 4 px of a text label, under a fill painted after it, on the canvas
  edge, or on an implied edge that three or more other ends meet square-on,
  the way gridlines stop at an unstroked plot boundary. A near miss (within
  6 px) is never excused that way, so a generator that stops every
  connector 2 px short cannot excuse itself. `data-free` marks an end
  meant to stop. It reports gaps and positions in viewBox units, rings
  each failure on a screenshot with `--out`, and fails closed on a figure
  where it checked nothing (`--allow-none`). The in-page half,
  `muriel/line_ends.js`, ports anatomy's `scripts/line-ends.mjs` (MIT; see
  THIRD_PARTY_NOTICES.md); its header lists what muriel changed. `jury.md`
  lists it among the findings of fact.
  `tests/test_line_ends.py` asserts the exact set of floating ends in a
  fixture covering every rule.

- **A sixth jury seat, the Loupe, and the lens behind it.** The Squinter
  blurs and the Thumbnail shrinks; nothing on the panel looked closer than
  1×, so a rule stopping 2 px short of its outline, a seam missing its
  corner, or a label clipped by its box passed every seat, because contour
  completion fills those in at viewing scale. `muriel.loupe` (`muriel
  loupe`) cuts fixed 256 px cells in ship pixels with a 32 px overlap,
  ranks them by edge density, and writes the top 16 at 4× as 1024 px tiles,
  under the size a vision model downsamples. It re-renders an SVG through
  cairosvg, crops an `@4x` capture with `--source-scale 4`, magnifies a 1×
  raster nearest-neighbour and records which it did, and never writes an
  empty cell or an overview. `agents/muriel-loupe.md` judges five rules
  (line ends land, joints meet, edges resolve, nothing collides or clips,
  repeats end on purpose), may not fire on empty space, and grades
  severity by whether anyone will see the artifact that close. `jury.md`
  gains the roster entry and the six-seat ceiling rule (a full panel still
  seats five). `tests/test_loupe.py` pins grid coverage, the overlap
  guarantee, the fixed cell, the magnification and determinism. The lens
  comes from the 4× junction close-ups in
  [anatomy](https://github.com/wheresryan22/anatomy); its density
  aesthetic does not.

- **Procedural light stays continuous, on dark grounds and on paper.**
  `references/motion-craft.md` gains rules for shader and canvas effects
  inside a figure. Every uniform rides an envelope, validated as
  `spring`-kind motion, so the section adds no durations. Phase changes are
  crossfades driven by one physical quantity, a fade-out only fades, every
  term reaches zero before any boundary, and effects live in the scene's own
  coordinates. On a light ground the ink is solved from the colour the page
  should show (`inkFor`), with one ink per kind of light, faded once.
  Inspection adds a contact sheet at 5% speed and a per-frame scalar that
  must move with the quantity driving it. `channels/spatial.md` points
  isometric machine figures at anatomy as a peer skill, and `PRIOR_ART.md`
  records what muriel took from it and what it left.

- **A prose channel, the positive counterpart to the anti-slop list.**
  `channels/prose.md` says how to write plain text people read: a reader
  contract for the lines a surface shows first (what is this, what do I do,
  what does it cost), a workflow that lists sourced facts before drafting,
  structure rules (promise, definition, action; one idea per header; one
  list of parallel items; price and permissions as lists; caveats once; never
  lead with a negative; current truth, not history), sentence rules (topic as
  subject, so an inanimate subject loses its transitive verb; name the actor;
  no flag-planting; no breathless adjectives), a register table from store
  listing to agent report, and verification by counts, the first-screen test,
  the deletion test, a Stranger pass and the linter. The router gains its row,
  the anti-slop section points at it, and the boundary that excluded "copy"
  now excludes only a copy edit with known wording. Prompted by a study of
  sixteen live App Store descriptions that found a shipped listing with no
  bullets, one caveat stated three times and a section led by a limitation.

- **`muriel.collection` accepts a clip's `video` for Wunderkammer's next
  release.** Wunderkammer's `feat/video-tiles` (4c86e79) adds an optional
  `video` to a clip: one http(s), `blob:` or relative URL, never `data:`,
  played over the clip's cover. `validate(..., release="next")` and
  `validate --release next` check it with the reference's problem text, and a
  `props` key named `video` is then refused as hidden by the clip's field.
  The default, 0.3.0, refuses `video` with its own supported list, as a 0.3.0
  wall does, and the CLI notes `--release next`. The differential tests pin
  4c86e79 as `next`, and their cases now reach the video rule.

- **The collections reference pins Wunderkammer 0.3.0.** Every link in
  `references/collections.md`, `faceted-exploration.md` and
  `zooming-interfaces.md` moves from `v0.2.0` to `v0.3.0`; the Clipwall case
  study keeps its 0.2.0 links, as it describes that release. The reference
  gains the image warehouse (`?view=warehouse`, "Cats. Lots of cats.", and its
  video with a 30-second tour) and Wunderkammer's Apple Photos importer, and
  says three.js 0.186.1. `muriel.collection validate` checks for 0.3.0 by
  default; 0.3.0 adds no collection fields, and its differential tests pin
  the `v0.3.0` commit.

- **`references/human-capabilities.md` and `references/microstrategies.md`:
  research grounding for interaction decisions.** human-capabilities covers
  cognitive task analysis, human strengths and demands, the split of work
  between people and AI, the limits of evidence, and task-level evaluation.
  microstrategies is built on Gray's *Milliseconds Matter* and soft
  constraints: dependencies, information-access costs, and the routines an
  interaction permits or encourages. SKILL.md routes to both, and
  design-synthesis and interaction-contracts point to them.
  creative-provocations now covers deliberate invention as well as escaping
  a design rut.
- **`research/`: two literature reviews with bibliographies.**
  `interaction-models-review.md` covers Hick–Hyman, Fitts and steering, the
  GOMS family, Gray's microstrategies, external representations, learning,
  and resumption. `scrutinizer-perception-review.md` covers crowding,
  summary statistics, peripheral colour, task guidance, information foraging,
  and restricted viewing, and audits the Scrutinizer source at `bc68944`. Its
  links point to that commit on GitHub. Both reviews propose corrections to
  muriel's scientific rules; they do not apply them.
- **Semantic zoom, linked displays, brushing, zooming interfaces, and faceted
  exploration.** `references/multiscale-coordination.md` is the contract:
  stable identity across representation levels, selection and query
  semantics (absent is not empty; frozen IDs or live predicates), brush
  lifetime and set operations, aggregate membership, input ownership, async
  freshness, and the invariants to test. `multiscale-adapters.md` applies it
  through D3, Vega-Lite, ECharts, and Canvas/WebGL; `multiscale-evaluation.md`
  holds briefs, adversarial fixtures, and human-evaluation plans;
  `zooming-interfaces.md` covers camera bounds, Fit/Back/Undo, and automatic
  detail; `faceted-exploration.md` covers OR/AND scope, contextual counts,
  value search, and recovery. The last two cite Wunderkammer v0.2.0 as the
  inspected implementation and send image collections to
  `references/collections.md` first. `examples/linked-atlas/` is a
  dependency-free lab with synthetic data, published on the docs site and
  tested by `tests/multiscale-coordination.test.mjs` (14 model tests) and
  `tests/multiscale-browser.mjs` (11 Playwright scenarios, including rendered
  8:1 text contrast on desktop and phone). `research/` adds a semantic-zoom
  and linked-views review with a bibliography, a historical reading map,
  and the Clipwall case study, with links pinned to Wunderkammer v0.2.0.
  SKILL.md routes the three tasks; the interactive, charts, and spatial
  channels, `interaction-contracts.md`, and the Visible Language vocabulary
  point to the contract. Chart titles now match the task: explanatory
  titles state findings, exploratory titles name the question.
- **CI runs the node tests.** A new `interactive` job in `tests.yml` runs
  `node --test tests/*.test.mjs` (the multiscale and spatial suites) on
  Node 22, then the browser checks with Playwright 1.62.1 and Chromium. The
  docs workflow rebuilds on reference and lab changes, publishes
  `references/`, and verifies the new pages exist before committing.
- **`references/sparklines.md` — 48 ways and reasons to use sparklines.**
  Eight groups of six task patterns (reading, comparing entities,
  monitoring, navigation, controls, data quality, planning, learning), each
  pairing a placement with the question it exposes and the caveat that keeps
  it honest; plus a mark vocabulary, scale and missing-data contracts,
  placement recipes and acceptance checks. The charts, interactive, web and
  terminal channels and SKILL.md point to it. The charts channel's sparkline
  row no longer forbids labels: the plot can omit axes, but nearby text
  carries the measure, units, window and scale policy.
- **`muriel.collection` and `muriel collection`: Wunderkammer collection
  documents.** [Wunderkammer](https://github.com/andyed/wunderkammer) is
  muriel's collection engine: an agent hands a person one JSON file
  (`wunderkammer.collection`, version 1) and the wall shows it, with no
  server. `build(source, *, title=None, group=None)` writes that file from a
  folder of images or a CSV. A folder gives one clip per image: the id is
  the relative path, the title the file name, `captured` the EXIF capture
  time (with Pillow) or else the file's mtime, width and height as props,
  and covers as relative URLs, percent-encoded so `#` and `?` in file
  names stay in the path. A CSV maps `id`, `title`, `cover`, `sourceUrl`
  and `captured` to clip fields. Every other column becomes a prop, and a
  column whose header ends in `[]` is split on commas into an array.
  `validate(doc, *, base_url=None)` lists every problem with its path,
  capped at 25 with a count of the rest. On the command line, `build` writes
  nothing when its output has problems, and `validate` exits 0 when a
  document is valid, 1 with its problems, and 2 when it read nothing or the
  input is not JSON. The rules are a port of `validateCollection()` in
  Wunderkammer's `wall/collection.mjs` at 5ba188a, sprite sheets included.
  JavaScript's semantics were kept where Python's differ: UTF-16 string
  lengths, ASCII-only digits in `captured`, JavaScript's whitespace set and
  key order, double-precision numbers, and URLs parsed by a port of the
  WHATWG URL Standard (`muriel/_whatwg_url.py`), since `urllib` accepts
  `http://exa mple.org/`. Checked against the reference:
  - 27,036 fuzzed documents give the same problem lists from both
    validators;
  - the facet-count and unused-sheet warnings match;
  - 39,654 URLs give the same `href` or failure from both parsers.

  One gap remains: hostnames outside ASCII use an approximation of UTS #46,
  which disagrees with Node on 2 to 5 of 8,000 random mixed-script hosts.
  `tests/test_collection.py` covers each case in Wunderkammer's
  `collection.test.mjs`, one planted violation per rule, the builder and
  CLI, and the shipped Psychodeli example. Two differential tests also run
  when Node and a Wunderkammer checkout are present.
- **`muriel.collection` checks for a Wunderkammer release, and accepts
  `ui.nouns` for the next one.** Each Wunderkammer wall refuses the fields
  added after it. So `validate(doc, *, base_url=None, release="0.1.0")` and
  `validate --release` name the release whose wall will load the document.
  The default is `WUNDERKAMMER` (0.1.0), the release
  `references/collections.md` pins, and a test keeps the two equal.
  `"next"` is Wunderkammer main after 0.1.0 (9c53ca2). It adds `ui.nouns`,
  `{ item, items }`, each a non-empty string of at most 40 characters,
  checked with the reference's problem text. For 0.1.0, `ui.nouns` is
  refused as unsupported with 0.1.0's own supported list, as that wall
  refuses it, and the CLI adds a note naming `--release next`. `SINCE`
  lists each added field with the first release that accepts it. `ui.nouns`
  is the only validator change in Wunderkammer between v0.1.0 and 9c53ca2.
  - **The differential tests are pinned.** `REFERENCE` in
    `tests/test_collection.py` pins one Wunderkammer commit per release
    (v0.1.0 at caadd2e, `next` at 9c53ca2). Each run reads that commit's
    validator out of the checkout with `git show`. So every run checks both
    releases, whatever the checkout has checked out. Before, the test read
    the checkout as it was: it passed at v0.1.0 and failed at main.
  - **Drift is caught by content.** A separate test fails when the
    checkout's `wall/collection.mjs` and `wall/facet-counts.mjs` match no
    pinned commit. Wunderkammer commits that leave the validator alone do
    not trip it. When it fails, port the change and pin the new commit.
- **`references/collections.md` — Wunderkammer 0.1.0 as the engine for
  visual collections.** It says when an agent should use a collection
  explorer: dozens to thousands of images, comparisons between groups, or
  claims a person should be able to check. It then gives the contract in
  brief:
  - the `wunderkammer.collection` v1 document;
  - the comparison recipe;
  - `wunderkammer.observations`, whose figures are computed by the page from
    cited cells, so authored text has no numbers of its own;
  - the `window.wunderkammer.export()` hand-back;
  - `mount()`.

  Loading is pinned to a Wunderkammer git tag. The wall is `index.html` at
  the checkout's root, and the comparison page is `wall/compare.html`.
  Modules load from a static host serving a checkout of the tag, or from
  jsDelivr's GitHub route. That route serves HTML as `text/plain`, so both
  pages are opened or framed from a static host, and `mount()` imported
  from the route takes a `wallUrl`.

  The linked-atlas lab is the fallback when a single file is required, or
  when the task needs WebGL-only views and WebGL is unavailable. Also new are
  an exploration-quality critique axis and the `muriel.collection build` /
  `validate` CLI. The axis covers overview structure, facets with counts,
  orientation under zoom, hand-back, and cited observations, each with its
  evidence and severities.

  Wunderkammer is named by released version only, and muriel imports none of
  its code. It is listed in the README under Heir projects, with one-line
  pointers from `SKILL.md` and `channels/interactive.md`.

- **`references/jury.md` — convening the jury on a name.** Written from two
  sittings on 2026-10-17 that chose the Liquid Light App Store title. Three
  seats transfer: the Pedant checks each word of the name against the
  product's README; the Forger builds a blind counterfeit pool from the use
  statement and diffs each option against it; the Thumbnail reads the
  `muriel.squint` companions of a name sheet, with the name set in its real
  slots. The Squinter is unseated and the Stranger runs single-artifact. Three
  rules are new. The Forger pool is fixed at 100+ names across 16 named
  templates with a one-hop synonym rule, because SyrupSpin rated HIGH against
  a 30-name pool and CRITICAL against a 105-name one. A naming sitting reports
  the ranking with and without form-fatal eliminations (new split trigger 6),
  because a Forger CRITICAL on a name is form-fatal by construction and
  would otherwise act as a veto. And the chair searches the harness's
  standing context (CLAUDE.md, the `MEMORY.md` index) for option strings
  before seating, because a Forger disclosed seeing the working name there.
  Harvesting source material and generating a long list now come before the
  panel, since the jury can only rank the names it is handed.

- **`muriel.contrast.repair_text_pair()` and `muriel contrast --repair FG BG`:
  same-hue contrast repair.** Given a text colour that fails against its
  background, returns the nearest colour with the same OKLCH hue and
  chroma (chroma reduced only where the sRGB gamut forces it) that clears
  the threshold, 8:1 by default. It walks OKLCH lightness toward black
  and/or white, bisects the bracket, and scores every candidate *after*
  8-bit rounding, so the returned hex passes as written. `direction="auto"`
  keeps whichever side moves lightness less. When black and white both
  fall short (a mid-grey background), the result is `unreachable` with
  the best achievable ratio: the background has to move, not the text.
  `RepairResult` reports ΔL, chroma kept and hue drift, because at 8:1 a
  warm accent on a light ground lands near L 0.40 and an orange can read
  as brown. That is a brand call for a person to make. On the four
  failing pairs in
  [bergside/awesome-design-skills](https://github.com/bergside/awesome-design-skills):
  `#ea580c` on `#ffedd5` (3.11:1) → `#812b00` (8.04:1, hue Δ0.2°);
  `#111827` on `#111111` (1.06:1) → `#9faabe` (8.06:1). The rule is
  adapted from TypeUI's accessibility fundamentals (MIT): repair the
  palette's own colour rather than override it. Sibling of
  `palettes.generate_for_floor()`, which builds new colours at the floor
  rather than moving an existing one. SKILL.md's 8:1 constraint now
  points at it.

- **`muriel import` checks the imported text pair, and `import-corpus`
  reports the fix.** Until now the importer only compared a declared
  `contrast.minimum` against 8.0; a brand whose own `foreground` on
  `background` failed 8:1 imported without a word unless it went through
  `import-corpus`. The importer now WARNs on that pair with the nearest
  same-hue fix, for example: *text pair below muriel's contrast floor —
  foreground #EA580C on background #FFEDD5 is 3.11:1 against 8:1; nearest
  same-hue fix is #812b00 (8.04:1, darker)*. The source colour is kept.
  Pairs where muriel defaulted both colours are not judged, the same rule
  corpus_audit applies. `BrandResult` gains `repair`, `repair_contrast`
  and `repair_direction`; the summary lists each failure with its fix, and
  the markdown table gains a "Same-hue fix" column (`move bg` when black
  and white both fall short). On awesome-design-md that is 13 failing
  brands, each now listed with a fix; on awesome-design-skills, 4.
  `repair_text_pair` also keeps an exact sRGB grey on the grey axis:
  bisection lands where 8-bit rounding flips, the channels could round
  apart there, and `#737373` came back `#515051`.

- **Diagram icon library: 30 curated Lucide glyphs, and named icons on
  `cycle`.** `muriel.tools.diagrams.icons.GLYPHS` maps process-verb and
  concept slots (`observe`, `measure`, `decide`, `refresh`, `test`, `ship`,
  `database`, `brain`, …; aliases like `eye`, `iterate`) to inner SVG markup
  from `lucide-static` 1.48.0 (ISC). `scripts/build_diagram_icons.py`
  fetches into a committed vendor cache, strips colour/stroke attributes,
  rewrites primitives as `<path>` so the label and contrast checks cannot
  mistake a glyph for a container, and writes `glyphs.py` deterministically
  (`--check` for CI). A cycle step's `icon` now takes a slot name (unknown
  names raise with close matches) or raw markup as before; icons scale from
  the brand's `[iconography] default_size` and `stroke_px`, sit above a
  16 px step number instead of on top of it, and are `aria-hidden`.
  Example: `cycle-experiment-icons.svg`.

- **`cycle(hub=…)` — shared state the steps write back to.** One inverted
  central node (label + sublabel, measured and wrapped) with dashed,
  neutral write-back spokes from every step or a named subset, drawn beneath
  the nodes; the ring grows when the hub would crowd the spokes or arcs.
  Exclusive with `center=`. Docstring and `channels/diagrams.md` carry the
  precondition (one durable store every spoked step reads or writes) and
  anti-prescriptions. Adapted from diagram-design's Loop type. Example:
  `cycle-agent-hub.svg`.

- **`comparison_pair` diagram generator.** One item set under exactly two
  states. Numeric values draw a slopegraph: two axes on one declared, shared
  scale, values and a signed delta printed at the ends, one weighted focal
  line, and labels that spread apart with leader ticks while the endpoints
  stay exact. Status words draw a trace pair that marks the first divergence.
  Budgets: 2–10 items (slope), 3–6 rules (trace), exactly two states.
  Examples: `comparison-pair-serp.svg`, `comparison-pair-trace.svg`.
- **The motion duration binary is scoped to transitions, with sequence
  timing.** `muriel.motion.validate_duration(ms, kind="transition")` holds
  transitions (interpolated change of position, opacity, size, color) to
  ≤100 ms or ≥1500 ms. `kind="hold"`, `"spring"` and `"press"` are exempt,
  each with a one-line reason in `EXEMPTION_REASONS` and polish-rules.md; a
  hold given `after_transition_ms` must still be ≥ that transition.
  `validate_spring(bounce, stiffness)` checks spring physics instead of the
  emergent duration (bounce stays 0). `validate_sequence_timing(steps,
  transition_ms, hold_ms, mode)` checks a stepped sequence and caps a timed
  `reveal` at `SEQUENCE_MAX_MS` (8000 ms of holds, so 5 steps at 1500 ms); a
  `step` sequence is user-driven and has no total. New constants
  `STEP_TRANSITION_MS` = 100, `STEP_HOLD_MS` = 1500, and
  `StyleGuide.to_css_vars()` emits `--<prefix>motion-transition: 100ms` /
  `--<prefix>motion-hold: 1500ms`.

- **Uncanny-duration doc audit.** `muriel.motion.scan_duration_literals` /
  `untagged_uncanny_literals` find ms, s, range, TOML `duration_* =` and JS
  `duration: 0.3` literals. `tests/test_motion.py` fails on any 101–1499 ms
  literal in the compose docs that lacks a `motion-exempt:
  hold|spring|press|not-motion` tag, and checks itself against a planted
  fixture. `not-motion` covers latency budgets, reaction times, event rates
  and cited counterexamples.

- **`muriel.tools.diagrams.sankey` — conserved magnitude flow across 2–3
  stages.** Validates before drawing (equal stage totals, in = out per node,
  adjacent-stage flows, ≤8 nodes / ≤12 flows) and raises with the numbers;
  one px-per-unit scale for every bar and ribbon, per-flow slices stacked by
  the other end's position, midline-control ribbons written as polylines so
  `muriel diagram-check` can verify the contrast under every label, one
  accent path named in a legend, `data-value` on every bar and ribbon, JSON
  CLI. Example: `sankey-search-sessions.svg`; conservation is recomputed from
  the file in `tests/test_diagram_sankey.py`.
- **`muriel.tools.diagrams.treemap` — squarified part-of-whole treemap,
  the first native member of the hierarchy family.** 4–8 cells (more raises;
  `max_cells=` collapses the tail into a named "Other"), 4px gutters with a
  weight correction that holds every cell's drawn area within 4% relative
  error of its share, `data-value`/`data-share` on every cell, and measured
  label tiers (large / medium / small / sliver) with a legend for every part
  whose value is not printed in place. Never clips, floors, rotates, resizes
  for a label, or drops a cell. Example: `examples/diagrams/treemap-serp.svg`.
- **`dendrogram`: tree / hierarchy diagram generator.**
  `muriel.tools.diagrams.dendrogram(tree, orientation="down"|"right", …)`
  draws a nested `{label, sublabel, focal, children}` tree as a contour-based
  tidy tree: parents centred on their first and last child, no subtree
  overlap, ranks evenly spaced and never skipped, at most two box widths, and
  elbow-bus connectors with no diagonals. Budget is 4 levels, 5 children per
  node and a measured leaf-axis extent; `collapse_over=` folds overflow
  siblings into a `+N more` node. A node shared by two parents raises (use
  `dag`), and so does a tree that never branches. Nodes carry `data-depth`.
  Example: `dendrogram-eye-movements.svg`.
- **`dag`: causal / dependency DAG diagram generator.**
  `muriel.tools.diagrams.dag(nodes, edges, direction="down"|"right", …)` ranks
  nodes by longest-path depth. It orders each rank with barycenter sweeps and
  adjacent swaps, deterministic by input order. Edges are routed as orthogonal
  `r=8` elbows, each horizontal jog on its own track between ranks, so no
  connector passes behind a box it does not connect; attach points on one side
  are ≥12px apart. Nodes with two or more inputs get an `N in` badge. One edge
  may be marked `back=True` and is drawn as a dashed accent loop around the
  stack. A forward cycle raises and names the cycle, as do unknown ids,
  self-loops, over-budget specs (9 nodes, 14 edges, 4 ranks, 1 back-edge) and
  single-parent (tree) data, which has an `allow_tree=True` escape. Nodes carry
  `data-rank`; edges carry `data-src` / `data-dst`. Example:
  `dag-serp-causal.svg`.

- **`heat_grid`: comparison heat-grid diagram generator.**
  `muriel.tools.diagrams.heat_grid(rows, cols, values, …)` draws 3–7 × 3–8
  cells of one unsigned quantity on a single ink opacity ramp, quantized to a
  stepped legend with numeric bounds. `None` values draw as explicit n/a
  cells, and negative values, ragged tables and out-of-budget sizes raise. An
  optional focal cell is excluded from the scale max and its value is stated
  in the legend and `<desc>`. Every cell carries `data-row` / `data-col` /
  `data-value`. With printed values, the ramp ceiling is solved per brand so
  every label clears 8:1 on its composited cell. Example:
  `heat-grid-dwell.svg`.

- **`spectrum`: items on one shared scale between two named poles.**
  `muriel.tools.diagrams.spectrum(items, scale=…)` draws 1–10 rows as points
  or as start → end dumbbells (`range_kind="change"`: hollow start, filled
  end, arrowhead; `"extent"`: a min–max span). Positions are exact and
  checked to 0.5px; values outside the scale raise, and a scale that excludes
  zero raises until `zero=True` or `zero=False` is chosen. Sort by input,
  value or signed change, with the order printed under the axis; optional
  delta column (`pts` for `%`). Rows carry `data-value` / `data-start` /
  `data-end`. Example: `spectrum-palette-tritan.svg`.

- **`muriel diagram-export --strict`: SVG-1.1 colours for PowerPoint-class
  importers.** `strict_svg()` rewrites `rgba()`, `transparent` and
  `#rrggbbaa` paint (attributes, inline style, `<style>` rules) into
  `#rrggbb` plus `*-opacity`, multiplying into existing opacity; idempotent
  and colour-preserving. `png_scale()` gives the 1–4 clamped raster scale.

- **Diagrams carry their data.** Pyramid tiers (`data-index`, `data-value`),
  matrix cells (`data-row`/`data-col`), layer bands (`data-index`), swimlane
  steps (`data-lane`/`data-step`) and Venn count labels
  (`data-region`/`data-count`); the fidelity tests read them back.

- **Connector-label rule and check.** Connector labels sit in clear space
  beside the line, never on a halo or mask; `connector_label_crossings()`
  and `tests/test_connector_labels.py` enforce it on the committed examples.

- **Excalidraw extractor** (`python -m muriel.tools.excalidraw_extract`), a
  read-only, stdlib-only importer copied verbatim from diagram-design (MIT),
  with its fixtures and a pytest port of the upstream verifier.

- **`tests/test_docs_sync.py`** fails when a name in
  `muriel.tools.diagrams.__all__` is missing from `channels/diagrams.md`; the
  Scrutinizer overlays are now documented.

- **Venn counts get a measured contrast ratio.** Sets are emitted as real
  `<circle>` elements instead of Bézier region paths, so `diagram-check`
  scores every count (lowest 8.53:1) instead of failing them as unverified.

- **Decorative pattern textures** (`DotField`, `FlowField`, `Grain`) emit
  `aria-hidden="true" focusable="false"`.

- **Diagram SVGs carry an accessible-figure contract, and `muriel
  diagram-check` enforces it.** Every generator in `muriel.tools.diagrams`
  (matrix, cycle, layer_stack, pyramid, swimlane, foveal_overlay,
  engine_sectors_overlay), `muriel.tools.venn` (SVG output) and
  `WaveField.svg()` now write `role="img"`, `aria-labelledby`, and
  slug-prefixed `<title>` (first child, 60 characters or fewer) and `<desc>`.
  Each takes a new `desc=` argument for what the figure argues; the default
  describes only what the spec contains (labels, values, axes) and states no
  claim. `muriel diagram-check <svg…>` runs the new `lint_a11y`, the label
  geometry check and the contrast audit, exits 1 on any finding, and **fails
  closed**: a file with no `<text>`, or with text the audit could not colour,
  fails instead of passing. Venn SVGs now keep their text as `<text>` rather
  than outlined paths, so screen readers and the audit can read it.
  `scripts/render_diagram_examples.py` regenerates the committed examples and
  their `docs/` mirror; CI runs it with `--check`.

- **`aiism` detects three rhetorical shapes a phrase table cannot see.**
  `structure-tricolon` flags three or more parallel segments in one sentence,
  as `warn` when one contrast marker repeats across three of them ("X but not
  A, Y but not B, Z but not C") and `info` for mixed contrasts or a
  participial triad. `density-antithesis` flags three or more antithesis
  constructions in a paragraph. `structure-anaphora` flags consecutive
  sentences opening with the same word, three outright and two only for a
  clause-initial subordinator where both are full clauses.

  These are the coverage `rule-of-three` and `binary-contrast` lost when the
  v0.10.0 purge emptied the phrase tables, recovered without reopening the
  licence question: they are **shape** rules, so they carry no phrase data at
  all. The words differ every time and only the structure repeats, which is
  exactly why no phrase list ever caught them.

  Calibrated against the corpus they protect rather than against intuition.
  Across 15,144 words of this author's own documents the three rules fire
  zero times; on the generated prose that prompted them, 6.83 per thousand
  words. A fourth rule was measured and rejected: a document-level antithesis
  rate does not separate the populations (author 5.6–8.7 per thousand,
  generated 10.5), while paragraph-local stacking does. science-agent's
  `prose-audit` picks all three up through its existing optional-muriel path,
  so `.md` gains them with no change on that side.

  Two implementation constraints are load-bearing. **Scan by paragraph with
  newlines folded, never by line**: a line-based scan hides every sentence
  that spans a wrap, which is most of them in hard-wrapped Markdown, and it
  silently *inflates* a clean result on the author corpus. **A list is not a
  paragraph**: contrast in three separate bullets is three statements, not a
  rhetorical stack.

- **Drawable DOM cards as an atlas tile source (Chrome-only, opt-in).**
  `AtlasPair` takes `resolveSource(index, tier)`, tried before `resolve`: it
  returns an image source drawn synchronously into the slot, `null` to fall
  through to the image path for that tier, or the new exported `RETRY` sentinel
  to be asked again next frame. New `cards.js` exports `CardHost` — one
  `drawable` DOM card per item plus `capture(index)` — and `supported()`.
  `TileField` passes the option through; `TileAtlas` gains `slotCoverage()`.
  With it wired, a tier's tiles come from live DOM cards via Chrome's
  HTML-in-Canvas API instead of from thumbnails, so the text in a tile stays in
  find-in-page, text selection and the accessibility tree, and a find match can
  be wired to move the camera. Nothing changes without `resolveSource`: the
  image path is untouched and is still the only path in every other browser.
  Measurements and the constraints the design is shaped by are in
  `render_assets/html-in-canvas-probe/RESULTS.md`.

  Three things are load-bearing and easy to undo by accident. **The card is
  captured, never scaled into place**: `drawElementImage` is not `drawImage`,
  and whatever scale sits on the context it paints across the whole canvas
  (`canvasSize × scale`, measured at four scales), so the host bitmap is
  exactly one card, the card is drawn into it at scale 1, and that canvas is
  letterboxed into the slot by the ordinary `draw()` path — which is also why
  the atlas stays a plain canvas despite an element only being drawable into
  its nearest ancestor `<canvas layoutsubtree>`. **The host must be genuinely
  painted**: `opacity: 0`, `visibility: hidden` and `left: -100vw` make
  `drawElementImage` a silent no-op that returns a matrix and paints nothing,
  so `.card-host` is `opacity: 0.01`, which still paints while fully occluded.
  And **cards are stacked at the host's origin** rather than laid out, because
  a host taller than the viewport loses paint records for its entire subtree.

  Both silent failure modes have a defence: `AtlasPair` reads back its first
  source draw and permanently falls back to images if it came back blank, so a
  bad host placement degrades to the old behaviour rather than to an empty
  field, and `RETRY` keeps the startup race — the compositor has not painted
  the host yet — from being recorded as a permanent per-tile failure.

- **A pixel/DOM hybrid tile field, so the `spatial` channel scales past a few
  hundred items.** The four original runtime exemplars give every item its own
  `CSS3DObject` — right for a dozen cards, wrong by two orders of magnitude past
  it, and `startRenderLoop`'s depth sort walked the whole scene writing a
  `zIndex` per card per frame (~149k style writes/sec at 2,500 items). The fix
  is not a faster DOM: focus+context layouts only demand legibility from a few
  items at once, which is the observation the Perspective Wall and Data Mountain
  were built on. Three tiers — every item a GPU quad on a 64px atlas, a
  ~256-slot LRU pool of 256px slots for what is near, and ~12 real DOM elements
  lent to what is close enough to read. Only the far atlas grows with the
  corpus, at 16 KB per item. Measured at 2,500 items: **4 draw calls, 12 DOM
  elements, 103 MB of atlas.** New: `_lib/atlas.js`, `_lib/instanced.js`,
  `_lib/hybrid.js`.
- **Piles** (`_lib/piles.js`) — Mander / Salomon / Wong (CHI 1992) casual
  organization. Groups become stacks; click spreads one in place. Membership is
  supplied as index lists, so a facet-derived grouping and a hand-made pile are
  the same object and an item may sit in several. Jitter is deterministic: a
  pile that reshuffles its cards on every collapse destroys the spatial memory
  the metaphor runs on. Piles carry labels, because a facet value has no useful
  visual proxy.
- **Keyboard navigation** (`_lib/navigate.js`) — a roving-selection listbox:
  one tab stop, arrows, Home/End, PageUp/PageDown, Tab between piles,
  type-ahead, `aria-activedescendant` and a live region. The selection is always
  promoted to DOM, which is what makes "a GPU quad cannot be focused" stop being
  true. Movement is computed in screen space, so it works unchanged across
  layouts and after an orbit.
- **Row motion** (`_lib/motion.js`) — rows pan continuously at independent
  rates, tiles sweep through an angle, and `arrange({ overlap })` shingles them.
  Relative motion is the strongest depth cue after occlusion. Honours
  `prefers-reduced-motion`.
- **Pile view state** — `serialize()` / `restore()` keyed by a caller-supplied
  stable key, never instance index. Unresolvable keys are reported rather than
  dropped.
- `Mountain.arrange()` lays a whole corpus on the slope in justified rows whose
  target height falls toward the back, fitting the count inside the plane.
- `data-mountain-field/` exemplar and its 29-assertion `check.mjs`.

- **`muriel.typeset.pink_colormap`** — the pink density ramp was inline inside
  `render_heatmap`, so a consumer holding its own density field (a per-cell
  statistic rather than a fixation list) had nothing to import and hand-extracted
  it instead; `attentional-foraging/scripts/render_max_lfhf_heatmap.py` carried a
  copy. Two copies of a color ramp do not announce their drift — the figures just
  stop matching. Now one function with two callers, verified byte-identical
  (`render_heatmap` output hash unchanged across the extraction) and pinned by
  `tests/test_typeset_colormap.py`, including a guard that `render_heatmap` still
  delegates rather than re-implementing.
- **Tests for `muriel.provenance`** (`tests/test_provenance.py`, 12 cases) — the module
  every external repository imports had none, so a rename of `stamp_json` would have
  shipped green. Covers the JSON round trip (payload preserved plus embedded
  `_provenance`, flat sidecar, dataset hashing, unstamped files returning `None`), the
  version-derivation invariants, and a by-name pin on the ten symbols other repos
  import across the boundary. Verified two-sided: restoring the hardcoded version turns
  two of them red. Suite is 181 → 193.
- **Test CI** (`.github/workflows/tests.yml`) — muriel had only a docs build. Runs the
  unit suite on Python 3.9 and 3.13 (3.9 exercises the `_version` fallback path),
  asserts `pyproject` / `__version__` / stamp versions agree, and builds the package.

- **`channels/readme.md` — repo front pages on a renderer you don't control.**
  A README is a visual artifact rendered by a hostile, non-configurable
  renderer, read once, at a glance, by someone deciding whether to close the
  tab — and until now no channel owned it. Documents the GitHub sanitizer
  contract (what survives, what is stripped silently, and six gotchas
  including that the README's first screenful is not the *page's* first
  screenful, and that "dark mode" is five themes so a baked page background
  bands against dark dimmed). Ships a badge budget with an 8:1 floor on both
  theme families, `<picture>` theme pairing, and a running-text-as-image
  prohibition that keeps wordmarks legal and link text illegal. The channel's
  distinguishing move is that the artifact is renderable: `muriel capture` the
  live repo page, `muriel squint` the result, and the hierarchy claim becomes
  testable rather than arguable. Structural AI-tell rules are spec'd in the
  doc and queued into `muriel.aiism`. Renderer-contract observations credited
  to [aza-ali/github-readme-crisp-links](https://github.com/aza-ali/github-readme-crisp-links)
  (MIT); its headline technique — link text as gradient SVG wordmarks — is
  explicitly not adopted.

### Changed

- **SKILL.md frames muriel as an interaction and visual-design
  collaborator.** The description, opening, and invocation test now cover
  people and AI agents, cognitive psychology and HCI as the source of
  mechanisms, and invention or deliberate departures from convention. Proof
  is matched to the claim: rendering and interaction checks for the artifact,
  evidence from people for comprehension, workload, or learning. The README
  gains an Interaction design section; its lede is unchanged.

- **Wunderkammer 0.2.0 is the pinned release, and `muriel.collection`
  checks for it by default.** Wunderkammer 0.2.0 (tag `v0.2.0`, 2026-10-18)
  ships `ui.nouns`, the floating space and the agent skill. The `"next"`
  release is renamed `0.2.0`, and `WUNDERKAMMER`, the default, moves to it,
  so `validate` accepts `ui.nouns` unless `--release 0.1.0` is given; the
  note for a refused newer field now names `--release 0.2.0`. `REFERENCE`
  pins 0.2.0 to the tag's commit and keeps 0.1.0 at caadd2e. The
  validator files at the tag match 9c53ca2's, the previous `next` pin.
  `references/collections.md` moves every pin to the `v0.2.0` tag,
  including the skill link, which was on `main`. So the skill's example,
  which sets `ui.nouns`, no longer conflicts with the pinned wall, and the
  `--release` bullet's warning is gone. The Three.js bullet names the
  floating space among the views that need it.
- **Wunderkammer loads from its git tag, not a package registry.** No
  Wunderkammer package is published, so the package-CDN URLs in
  `references/collections.md` pointed at nothing, and would have served
  whoever registered the name. The reference now pins the `v0.2.0`
  tag: `mount()` imports from a checkout of it on a static host, jsDelivr's
  GitHub route is listed for modules only (it serves the tag's HTML as
  `text/plain`, checked 2026-10-18), and the live demo takes
  `?collection=<url>` for trying a document without hosting the wall. The
  anti-patterns add a package-registry URL.
- **README cut from ~3,950 words to ~1,500.** It now leads with what muriel
  does, how to install it, and what it enforces. The channel list and the
  dependency table, which described the same channels twice, are one table;
  the two critique-agent sections are one, with the jury seats as a table;
  the rule list matches `SKILL.md`'s Universal constraints. Badges go from 15
  to 4, the budget `channels/readme.md` sets, and the four kept move to
  near-black/cream (19.7:1 and 9.9:1): the old license badge measured 1.95:1
  and the default gray label 7.46:1, both under the 8:1 floor. The full
  prior-art list moved verbatim to `PRIOR_ART.md`; the README keeps the five
  most direct debts. Verified on GitHub's render at 390 px: no table scrolls
  sideways. `muriel.aiism`: 10 findings before, clean after.
- **The opener says what muriel does.** The README, plugin manifests and
  docs landing page now lead with four things: it translates between design
  languages (ten vocabularies, newly listed in a README "Design languages"
  section), expresses them in a multitude of mediums, juries its own work,
  and keeps every piece on brand and readable. The critique section is reframed as
  "Checking its own work" and names the tools that do the inspecting.
- **One description, one channel count.** `pyproject.toml`,
  `marketplace.json`, `plugin.json`, the docs site and `vocabularies/surfaces.md`
  said fourteen, fifteen or sixteen channels and described an older
  positioning. They now carry the README's one-line description, and
  every remaining count says fifteen output channels (plus the two
  references).

- **Motion defaults moved to the two ends of the binary.**
  `styleguide.Motion` and both example brand TOMLs: `duration_fast` 120 →
  100, `duration_normal` 240 → 100, `duration_slow` 480 → 1500,
  `duration_reveal` 800 → 1500 (`duration_instant` stays 0). Docs follow:
  polish rule 11 enter 400 ms → 100 ms with a 100 ms stagger (hero words 80
  → 100 ms); rule 12 exit 150 ms → 100 ms; rule 13's CSS cross-fade fallback
  at 100 ms; rule 18's exit "linear under 150 ms" → "≤ 100 ms"; charts rule 18
  "200–500ms" → 100 ms for data-update transitions, ≥1500 ms for narrative
  reveals; FUI stagger 80–200 / 120 ms → 100 ms and the scaffold's
  `--mg-duration-reveal` 800 → 1500 ms; hover transitions in muriel-brand.md
  (0.2s) and katex.md (.3s) → 0.1s. Rule 13's spring `duration: 0.3` and rule
  14's 150 ms press stay, tagged exempt.

- **One `motion_reduce_policy` vocabulary.** `muriel.motion.REDUCE_POLICIES`
  (`collapse-to-zero`, `keep-fast`, `keep-linear`) is shared by
  `styleguide.A11y` and polish rule 20. `reduce`, the name rule 20 used, is
  accepted as an alias of `keep-fast`; the loader stores the canonical name
  and warns, without failing, on an unknown value.

- **`contrast.audit_svg` reads SVG presentation attributes.** It previously
  parsed only `<style>` CSS, so on muriel's own diagram SVGs, which colour
  text with `fill="…"`, it found no text and reported a clean audit. It now
  scores every `<text>`/`<tspan>` fill (inherited from `<g fill>` or inline
  `style` too) against the background actually behind it: the page
  background with each enclosing earlier rect, polygon, circle, ellipse or
  straight-edged path composited over it, `rgba()`, `fill-opacity` and
  `opacity` honoured. Text on a curved filled path is marked `unverified`
  rather than passed. The first run found the TCP/IP layer-stack example's
  muted note at 7.58:1 on its focal band; `layer_stack` and `pyramid` now
  pick text colour per surface (muted if it clears 8:1 there, else ink).
- `startRenderLoop({ sortDom })`, `makePlane(node)` and
  `createScene({ container })` — three scale affordances on `spatial.js`, all
  backward compatible. The existing four exemplars are untouched.
- The tile field uses the depth buffer rather than alpha blending. An
  `InstancedMesh` cannot sort its instances and `arrange()` fills them front to
  back, so a blended field painted far tiles over near ones — invisible while
  rows barely overlap, fatal for a pile.

- **`install.sh` installs the Python package by default** (`Y/n`, was `y/N`), with
  `--no-python` to opt out. No editable install had ever been made on the author's
  machine, which is why six consumer scripts in another repo reach muriel by absolute
  `sys.path.insert` — and why they broke silently for three weeks when the skill mount
  was repointed at `plugins/muriel/skills/compose`, which is not a package root. The
  editable install also closes a PEP 420 namespace shadow: the repo root is itself an
  implicit package named `muriel`, so from a parent directory `import muriel` succeeds
  and yields an empty module, defeating `try/except ImportError` guards.

### Fixed

- **`muriel line-ends` exits 2 for a missing file, with or without
  Playwright installed.**

- **Cycle diagrams: each arc now starts on its source node's outline.** The
  hub's dashed spokes keep their deliberate gaps and now carry `data-free`,
  so `muriel line-ends` reads them as intended. The three committed cycle
  examples and the showcase figure are regenerated.

- **A far tile copied into the atlas on its own could be lost.** three r169's
  `WebGLRenderer.copyTextureToTexture` binds the destination to texture unit 0
  but did not make unit 0 active when the destination was already bound
  there (fixed in r184, mrdoob/three.js#33153). The far atlas sits on unit 0
  and a render leaves the near atlas's unit active, so `TileAtlas`'s per-slot
  upload, used when four or fewer slots change between flushes, wrote a far
  tile into the near atlas, or into no texture once an earlier copy had
  unbound the active unit. The tile then drew its placeholder until a later
  whole-canvas upload repaired it. Every importmap in `render_assets/` and the
  `spatial` channel's example now pins three **0.186.1** (from 0.169.0, and
  0.160.0 in the channel doc). Nothing in `_lib/` needed changing for
  r170–r186. `tests/spatial-tile-pixels.test.mjs` adds a per-slot upload
  case: it redraws two far tiles after the atlas is on the GPU and checks
  their frame pixels. On r169 all 50 samples keep the old colour; on 0.186.1
  all pass. The six gallery pages render pixel-identical frames on both
  versions, except `data-mountain-field`, whose animation differs run to run.
  Wunderkammer's floating space found the lost tiles in its stills.
- **`TileField` drew every tile about 2.2 gamma dark.** The atlases are
  tagged `SRGBColorSpace`, so sampling decodes them to linear, and the
  fragment shader wrote the result without re-encoding: an atlas pixel of
  167,170,176 reached the frame as 99,103,111, and dark covers went black.
  Both outputs, the sampled tile and the `emptyColor` placeholder, now pass
  through `linearToOutputTexel`, which is the identity on a linear target.
  Found by wunderkammer's floating space while matching frame pixels to atlas
  pixels.
- **`TileField` tiles at a multiple of the atlas column count sampled their
  neighbour.** The slot index is an interpolated float and could arrive as
  4.9999…, so `floor(vSlot / cols)` took the previous row while `mod()`
  wrapped the column: slot 5 of a 5-column atlas drew part of slot 4. The
  shader now rounds the index, takes the row with a half-slot margin, and
  derives the column from the row. `tests/spatial-tile-pixels.test.mjs`
  (new) renders a 25-tile field in headless Chromium for both tiers and
  checks 25 points on every tile against its atlas colour. It fails on
  either defect alone (the encoding one fails 475 of 650 samples per tier,
  the slot one 14) and skips with a reason when Playwright is not
  resolvable.
- **Drawable cards painted nothing in current Chrome Canary.** Canary 158
  (measured on 158.0.8110.5) renamed the HTML-in-Canvas opt-in from
  `<canvas layoutsubtree>` to `<canvas content="drawable">`. Under the old
  name the cards got no layout box, so every `CardHost.capture()` returned
  `RETRY` until the near tier gave up and fell back to images: the field still
  showed pictures, but none of its tiles were sourced from the cards, which is
  the feature. `CardHost` now sets both attributes. Builds from before the
  rename ignore `content`, and builds after it ignore `layoutsubtree`.
- **`muriel.capture --selector` named element PNGs after the viewport.** The
  filename was always `{slug}-{tier}-{viewport}`, so a 1200×630 card captured
  at the default scale of 2 on the desktop tier was written as
  `…-desktop-1920x1080.png` while the file held 2400×1260 pixels, and the
  wrong size was carried into every `muriel.squint` companion. With `--selector` or
  `--full-page`, `W×H` is now the written PNG's real pixel size, read from its
  IHDR chunk with the standard library (`…-desktop-2400x1260.png`). Viewport
  captures keep the tier-viewport name. `capture_filename()` and
  `png_dimensions()` are exported, and `tests/test_capture.py` covers both,
  with a Playwright end-to-end test that skips when the browser is absent.
- **`muriel import` and `import-corpus` dropped every `rem` and `em` font
  size without a WARN.** `fontSize` parsed only bare numbers and `px`, so
  `fontSize: 2.5rem` fell through and the brand imported with an empty
  `[typography.scale]`. On
  [bergside/awesome-design-skills](https://github.com/bergside/awesome-design-skills)
  (67 TypeUI DESIGN.md files, all sized in rem) every row reported
  `n_scale_roles: 0`; all 67 now import three roles (`h1`, `body`,
  `label-caps`). Sizes and radii share `_css_length_to_px`: bare numbers,
  `px`, `rem` and `em`, with `rem` and `em` at a 16 px root
  (`2.5rem` → `40`). A size or radius that is present but unparseable
  (`2.5vw`, `50%`) now emits a WARN naming the key and value, as does a
  non-numeric `fontWeight` or `lineHeight` and a `rounded` block that is not
  a map. Radii now round instead of truncating (`4.6px` → 5, was 4),
  matching `design_tokens_import`. TypeUI's string `typography.sourceScale`
  and `typography.weights` are recognised as metadata and skipped quietly,
  which removes the 134 "is not a map" WARNs they raised across that corpus;
  `channels/style-guides.md` (Interop) records why they are not parsed into
  the scale. Covered by `tests/test_design_md_import.py`.

- **design.md import: `label-caps` font families were dropped, and the
  tokens importer kept its own copy of the length parser.** `label-caps`
  now maps to the `label` scale role. brand.toml keeps only body, display
  and mono families, so a role without a slot of its own (`label`,
  `caption`, …) now offers its family as `mono_family` when the name reads
  as monospace (`… Mono`, `monospace`, `Fira Code`, `Inconsolata`, …); a
  role named `mono` still wins. The test is on the family name because the
  spec's own `label-caps` example is Space Grotesk while TypeUI puts its
  mono font there. On awesome-design-skills, 66 of 67 brands now carry a
  `mono_family`; the 67th (`enterprise`) declares IBM Plex Sans for every
  slot, so nothing is lost. A family that lands in no slot WARNs unless
  another slot holds the same name, as do two source roles that collide on
  one scale role and a `fontFamily` that is not a string.
  `design_tokens_import._coerce_dimension` now delegates to
  `design_md_import._css_length_to_px(allow_negative=True)`: numeric floats
  round like strings already did (`4.6` → 5, was 4), `.5rem` and `16PX`
  parse, and inf/NaN return `None` instead of raising. In design.md, a
  negative font size or radius now WARNs instead of importing.

- **design.md import dropped every `letterSpacing` and every px
  `lineHeight`.** `letterSpacing` was never read, so it vanished without a
  WARN; `lineHeight` accepted only bare numbers, though the spec allows
  `24px` and `1.5rem`. Both are now converted against the role's own font
  size into the units brand.toml and `dtcg_export` already use:
  `line_height` as a ratio, `tracking_em` in em (`em` and `%` are taken as
  relative, `px` and `rem` divide by the parsed `fontSize`, results rounded
  to 4 decimals). The display role also fills `display_line_height` and
  `display_letter_spacing_em`. On
  [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md)
  (64 parseable files) roles carrying a line height rise from 753 to 912
  and roles carrying tracking from 0 to 722, and the 159 `lineHeight …
  not numeric` WARNs are gone. Still WARNed and skipped: a px or rem value
  with no parseable `fontSize`, a non-zero unitless `letterSpacing`, a
  non-positive line height, and `lineHeight: normal`. The spec's own
  typography example is now a fixture (`spec-tokens.DESIGN.md`).
- **README and CONTRIBUTING links.** `muriel contrast audit page.svg` is
  `muriel contrast page.svg` (there is no `audit` subcommand; it was read as
  a path). The wheel link pointed at v0.11.0. Five prior-art links targeted
  a Sibling-skills section `SKILL.md` no longer has, and one pointed at
  `agents/` inside the skill folder. CONTRIBUTING linked `SKILL.md`,
  `channels/` and `vocabularies/` at the repo root, where none exist since
  the plugin move, and told contributors to update a "Channel reference
  map" that is gone; it now names the three places a channel is registered.

- **`cycle`: a wrapped label above the ring no longer lands on its node.**
  Lines stacked downward from the anchor, so the top step's second line hit
  its own circle; centred labels above the ring now grow upward.
  Single-line labels are unchanged.

- **`pyramid(proportional=True)` was not proportional.** Widths were
  `min_w + (max_w − min_w) · v/vmax`, a 160 px floor under every bar, so the
  funnel example's 100,000 / 24,000 / 9,000 / 2,083 drew at 1 / .43 / .32 /
  .27 instead of 1 / .24 / .09 / .02. Width is now `max_w · v/vmax`; a bar
  too narrow for its label keeps its width and the label moves outside it.
  `tests/test_diagram_fidelity.py` holds every tier to 8 % relative error.
  The committed `funnel-q2` example changed shape accordingly.
- **CI never ran the plain-function test suites.** `unittest discover`
  collects only `TestCase` classes, so `test_diagram_labels` and
  `test_patterns` reported zero tests while CI stayed green. The workflow now
  runs `python -m pytest tests`.

- **`bold-overuse` counted list markers and table cells.** The rule's docstring
  says mid-paragraph bold; the implementation counted every bold span in a
  paragraph, and a Markdown bullet list or pipe table is one paragraph. So the
  definition-list idiom tripped it: a bullet opening with a bold term, or a row
  of bold table cells. Measured on the author's own documents it fired 28
  times, nearly all of them that idiom, and now fires 11, the remainder genuine
  mid-sentence bold. Leading spans and pipe-table rows no longer count toward
  density.

- **A tile with no atlas slot rendered slot 0's image.** `Math.max(0, farSlot)`
  clamped the "no slot" sentinel onto a real slot, so on a corpus with load
  failures the field drew as hundreds of copies of one picture. Every
  bookkeeping-level assertion passed throughout, because the `farSlot` array
  correctly held `-1`; the aliasing was one layer later, in the attribute the
  GPU samples.
- **Atlas eviction leaked a duplicate slot every time.** `_evictNear` returned a
  slot to the caller *and* pushed it back on the free list, so the next `alloc()`
  handed the same slot to a second item and two tiles sampled the same pixels —
  both entirely plausible on screen. Measured: 268 holders against a 256-slot
  pool.
- **The mountain was a carpet.** `arrange()`'s height profile clamped at the
  back, so rows marched past the plane: 911 of 2,500 tiles stranded off the end,
  and the surviving ramp so long the tilt read flat.
- **The loader served the field backwards.** One LIFO queue is right during a
  pan and wrong on the initial burst, where requests arrive in index order — the
  back of the field loaded first. Near tier now drains before far.
- **DOM cards traded content on every camera nudge**, because the promoted set
  was recomputed as "the nearest N" with no hysteresis. Navigating read as the
  view flickering rather than as a selection moving.
- `place()` now keeps the animation target in sync — an instance only ever
  placed directly had an all-zero target, and `settle()` teleported it to the
  origin at zero size.
- Shared `spatial.css` contrast is documented as failing the 8:1 floor:
  `--ink-dim` measures **6.26:1** and `--ink-faint` **2.09:1** on `--bg`, both
  carrying readable text. The new exemplar overrides them locally (0.72 alpha =
  8.22:1) and drops the third tier, which cannot exist above the floor on that
  ground. The shared tokens are left alone — changing them restyles all four
  existing demos, and that is a call for their author.

- **The provenance stamp was misreporting its own version, and had been since 0.6.0.**
  `MURIEL_VERSION` was a hardcoded `"0.6.0"` in `muriel/provenance.py`, documented as
  "pinned for reproducibility", while the package moved to 0.14.0 — and a third copy in
  `muriel/__init__.py` read 0.7.1. Because a constant is uniformly wrong, the error was
  invisible: **every artifact stamped between 2026-05 and 2026-08-31 records
  `muriel_version: 0.6.0` regardless of what produced it**, including 22 research
  sidecars in `attentional-foraging/scripts/output/` and the `Software:` tEXt key of
  every stamped PNG. Those artifacts cannot be corrected without re-stamping; read
  `0.6.0` in anything dated before 2026-08-31 as "version unrecorded", and do not read
  the jump to 0.14.0 in later artifacts as evidence of regeneration.
  All three literals are now replaced by `muriel/_version.py`, which resolves from
  installed package metadata and falls back to parsing `pyproject.toml` for a bare
  checkout (regex, not `tomllib`, because the package supports Python 3.9). The
  sentinel is `0+unknown`, which reads as "provenance unavailable" rather than as a
  release. `SCHEMA_VERSION` stays pinned — that is the field that should be constant.

- **`aiism` docstring advertised detectors that were deleted three releases
  ago.** The module header still listed copula-avoidance verbs ("serves as",
  "stands as"), significance-inflation phrases ("a testament to",
  "underscores the importance"), prescriptive narrator framing, padded-
  vocabulary clusters, and repeated re-italicization as things `aiism`
  detects. All were removed in 0.10.0 with the CC-BY-SA-4.0 purge, and the
  docstring was never updated, so anyone reading it — or any agent loading it
  as context — believed the audit covered ground it had not covered since.
  The header now states the real inventory (12 single-phrase, 5 repeated-
  phrase, 1 proximity, 8 hard-artifact rules, 3 structural heuristics), names
  the removed detectors explicitly as *not* implemented, and points to
  science-agent's `aiism-rules.json` v6, which rebuilt that coverage from
  MIT-licensed sources. `PATTERN_RULES` also gained the removal comment
  `CLUSTER_RULES` already had, so neither empty table reads as an oversight.

- **Channel front-matter gates never ran.** `_load_channel_meta` resolved
  `<repo-root>/channels/<name>.md`, but the channel docs live under
  `plugins/muriel/skills/compose/channels/` and have since the plugin
  migration. No layout put a `channels/` directory at repo root, so every
  lookup returned `{}` for all eleven channels declaring front-matter, and
  every gate `channels/SCHEMA.md` documents was inert while reporting nothing
  wrong. Resolution now walks an ordered candidate list
  (dev checkout, flat/vendored, `install.sh` symlink, plugin cache) with a
  `MURIEL_CHANNELS_DIR` override, and degrades to no-gates on a bare
  `pip install muriel` where the docs genuinely aren't shipped.
  **Behavior change:** the `requires.audience: required` gate now actually
  fires, which affects `gaze`, `heatmaps`, `infographics`, `readme`,
  `science`, and `web`. Because `science` is the CLI default channel,
  `muriel critique <file>` with no `--audience` now reports a failed check
  where it previously reported nothing. That is what SCHEMA.md always
  specified; pass `--audience` to clear it.
- **`output.kinds` / `output.registers` enums had drifted from the channels
  declaring them.** Turning the loader on surfaced it: `polish` emits
  `css`/`tsx` and `spatial` emits `css`/`js`, none of which the SCHEMA.md
  vocabulary listed. Widened the enums to match what the channels honestly
  produce (and added the `interactive` register) rather than editing the
  channels to under-declare their output. `css`/`js`/`tsx` route to
  `muriel devibe`, so they have a real consumer.
- **`tests/test_channel_meta.py`** guards all of the above: every
  front-matter channel must load with its own name in the payload, declared
  values must sit in the SCHEMA.md enums, and `peer_channels` must point at
  channels that exist. The original bug was invisible because a dead path
  returning `{}` looks identical to a channel with no front-matter.

- **`muriel.patterns.wavefield()`** — clean-room, zero-dependency layered SVG
  contours with two explicit modes: seeded harmonic synthesis for reproducible
  visual structure, and caller-supplied normalized series for semantic signal
  geometry. Returns frozen, inspectable layers with values, points, baselines,
  and open/closed cubic paths; emits viewBox-first SVG with `<title>`/`<desc>`,
  CSS-token fallbacks, and line-art support. Three generated proof artifacts
  cover a decorative divider, an illustrative signal, and illustrative
  uncertainty slices. Inspired by and credited to
  [anup-a/svgwave](https://github.com/anup-a/svgwave), with no upstream code or
  assets incorporated because its repository license prohibits modification
  and commercial use despite an ISC label in `package.json`.

## [0.14.0] — 2026-08-07

**A second body, and a broken mount.** Two things ship. The urgent one first: **if you installed muriel from a checkout, your install is probably broken and looks fine.** `install.sh` only ever *added* mounts, and its existence check was true for a dangling symlink and true for a stale directory alike — so a mount that pointed at a pre-migration path reported "already exists, leaving alone" indefinitely. Observed on the author's own machine: no muriel subagent resolved at all, and every deep reference `SKILL.md` links was unreachable from the installed skill. Re-run `./install.sh`; it now reports what is wrong and `--repair` fixes it without deleting anything. The feature: muriel gains a **design jury** — five seats with different loss functions and different evidence access, a split between defect finding and direction selection, and a ledger that scores each seat against what happened next. Long-form notes: [`releases/v0.14.0.md`](releases/v0.14.0.md).

### Added

- **`references/jury.md` — how to run a jury.** muriel had one critic playing juror, chair, and bailiff at once, and no ranking apparatus at all: Compare mode could produce N directions with nothing able to choose between them. The jury splits that into **two bodies with two aggregation rules**. Defect finding takes the union at max severity — asymmetric loss, since a false positive costs one wasted fix and a false negative ships. Direction selection uses comparative judgement with splits **reported rather than averaged**, because where the panel splits *is* the unsettled design decision, which is muriel's whole remit. Deterministic checks (`muriel.contrast`, `muriel.devibe`, the impeccable pre-scan) enter as stipulated facts; no seat may vote a measured contrast failure down to "fine, it's decorative."
- **Five jury seats, all shipping as subagents.** Seat diversity comes from loss function and evidence access, not persona — N copies of one critic share priors and produce correlated errors. `muriel-squinter` (hierarchy under blur), `muriel-thumbnail` (signal at 1/8 and 16 px), `muriel-stranger` (premise legibility, brief withheld), `muriel-forger` (distinguishability from generic output), `muriel-pedant` (labels, units, numeric claims). Each emits a sealed ballot with per-seat randomized option order; none casts a verdict.
- **`muriel.squint` — the blur ladder and thumbnail companions.** Derives sigma from a *measured* half-survival constant — a feature of width `d` retains half its contrast at `d ≈ 2.1σ`, re-measured on every test run — rather than a fixed pixel radius, so the check behaves the same on a 400 px sprite and a 3000 px poster. Emits `light`/`medium`/`heavy`/`luma` for the Squinter and `eighth`/`px16`/`px16_zoom` for the Thumbnail. `python -m muriel squint <image>`.
- **The ledger.** Every finding emits a `muriel.jury.finding` record scored `hit`/`miss`/`noise`/`open` against what happened next, so "worst critic wins" becomes principled rather than merely loud: a seat running high noise gets its severities discounted automatically. `precision = hit/(hit+noise)` deliberately excludes `miss` — weighing "the human dismissed it" as slop would mechanically silence the Stranger, whose entire job is a finding teams dismiss.

### Fixed

- **`install.sh` mounts could not self-heal, and silently didn't.** Both mounts are now **one directory symlink each** — the only shape that cannot rot, since a new channel, reference, or seat then appears in the live install the moment it lands in the checkout. Claude Code scans `~/.claude/agents/` recursively and identifies a subagent by its `name:` frontmatter rather than its path, so a single `~/.claude/agents/muriel` mount registers every seat including ones added later. The script now verifies *where* a mount points instead of that something is there: symlinks it owns are repointed automatically, a legacy per-item directory is reported and left alone until `--repair` moves it to `muriel.bak-<timestamp>`. Nothing is deleted. Legacy per-file agent links are retired only when they resolve into the checkout.
- **`muriel.squint` skipped the matte on palettized PNGs.** The alpha check missed mode `P` with a `tRNS` chunk, so transparent pixels resolved to an arbitrary palette entry while the result recorded a matte that was never applied — deciding figure/ground, which is exactly what the tool measures, by palette index. Small UI exports are commonly mode `P`.

## [0.13.0] — 2026-06-27

**The 8:1 floor turns outward.** v0.12.0 hardened muriel's universal 8:1 contrast floor *inward*; this release is the floor reaching *outward* and gaining maturity. It now (1) **re-gates an external corpus** — the `ui-ux-pro-max` colour sets target WCAG 3:1/AA, so `muriel.uipromax` measures every one against the 8:1 floor instead of trusting the source; (2) **gets code-aware** — `muriel.devibe` masks `<pre>`/`<code>`/comment content so a page *documenting* AI-design tells (muriel's own docs) isn't false-flagged for having them; and (3) **gains its first principled exception** — `muriel.contrast` now exempts logotypes/wordmarks per WCAG 1.4.3, because a brand glyph is a recognizable *shape*, not running text. Alongside: a DTCG token importer, the motion duration-binary + easing/scale axes, contrast auditing for HTML (not just SVG), `aiism` per-rule suppression, composition rules folded into `channels/polish.md`, and a Mermaid zoom/pan/expand shell for `channels/diagrams.md`. Long-form notes: [`releases/v0.13.0.md`](releases/v0.13.0.md).

### Added

- **`muriel.uipromax` — the `ui-ux-pro-max` corpus, re-gated to 8:1.** Vendors seven CSV reference tables (colors, typography, ui-reasoning, ux-guidelines, styles, charts, icons) verbatim under MIT, plus an accessor layer that re-measures the corpus's WCAG-3:1/AA colour sets against muriel's universal 8:1 floor via `muriel.contrast`. `palettes.uipromax_brand_palettes` and `critique.uipromax_anti_patterns` surface it; `muriel uipromax` browses and audits it. The data is unchanged — muriel adds no colours; muriel's contribution is the accessor + the 8:1 re-gate. Source: [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) via [All-The-Vibes/ATV-Design](https://github.com/All-The-Vibes/ATV-Design) (both MIT). Attribution wired into `pyproject` and `THIRD_PARTY_NOTICES.md`.
- **`muriel.devibe` — code-aware AI-design-tell scanner.** A scanner for the visual signatures of AI-default design, made *code-aware*: it masks `<pre>`/`<code>`/HTML-comment content so a site that documents the tells (like muriel's own MkDocs docs) isn't flagged for naming them. Landed early as commit `6480774` to unblock the docs build.
- **`muriel.contrast` HTML audit.** `audit_html()` parses `<style>` blocks (skipping `@media`/`@keyframes`/`@supports`), resolves `var(--name)` chains, walks inline `style="…"` colours with per-colour dedup, and auto-detects `body { background }`. Status now has four tiers — PASS / WARN (below required but ≥ WCAG-AA) / FAIL (below AA) / SKIP (decorative). Fixes the silent-PASS bug on HTML files and on SVG `<text fill="…">` attributes.
- **`muriel.contrast` logotype exemption (WCAG 1.4.3).** A `_LOGOTYPE_HINTS` classifier tier — `.logo` / `.wordmark` / `.logotype` / `.lettermark` / `.brandmark` / `.monogram` selectors classify as decorative (`SKIP`, exempt), because a logotype is a recognizable brand *shape*, not text parsed for meaning. Checked *before* the text hints so it wins over the generic `mark` text hint that `wordmark`/`lettermark`/`brandmark` contain; a bare `<mark>` highlight still classifies as text. Mirrors the softened global rule (readable text → hard 8:1; logotypes/decorative lettering → exempt).
- **`import-tokens` — DTCG → `brand.toml`.** Convert a Design Tokens Community Group `tokens.json` into a muriel `brand.toml`, so a design team's existing token export drops straight into muriel's two-tier schema.
- **`muriel.motion` duration binary + axes.** Duration binary (utility ≤ 100 ms / cinematic ≥ 1500 ms) plus easing-by-direction, entrance-scale floor, and scale validation — `easing_for("enter"|"exit"|"move")`, `validate_scale()`, `validate_properties()`. Paraphrased from `All-The-Vibes/ATV-Design`'s `emil-design-eng-inspired` (MIT); muriel keeps its own duration binary over the source's bands.
- **`muriel.aiism` per-rule suppression + cleared-candidates list.** Suppress individual rules and record a "do not chase" list of candidates already evaluated and cleared, so re-runs don't re-litigate settled calls.
- **`channels/polish.md` composition rules (23–27).** A second altitude above the tactile rules 1–22: one focal point per view, type-scale-as-ratio, 60/30/10 distribution, a numbered surface-elevation system, and the swap/squint/signature test battery. Paraphrased from [Dammyjay93/interface-design](https://github.com/Dammyjay93/interface-design) (MIT) — **with its low-opacity/muted-colour hierarchy lever dropped** (it conflicts with the 8:1 floor); the same hierarchy is rebuilt on weight + size + space.
- **`channels/diagrams.md` Mermaid zoom/pan/expand shell.** A runtime `.diagram-shell` viewport for client-side-rendered Mermaid — zoom (+/−/fit/1:1), drag-pan, pinch, and expand-to-full-window — so a large flowchart isn't an unreadable thumbnail. Theme-driven by `--mg-*` tokens; controls clear 8:1; `prefers-reduced-motion` safe.

### Changed

- **`fix(spatial)`** — CSS3D cards depth-sort by camera distance, fixing draw-order overlap in the spatial exemplars + gallery.
- **`pyproject` version** 0.12.0 → 0.13.0. No channel-count change (polish and diagrams are existing channels); no breaking changes — every addition is additive.

## [0.12.0] — 2026-05-24

**Polish discipline + the surfaces concept.** Two additions from a 2026-05-24 LLM-agent-skill audit of the wider Claude-skill ecosystem. (1) A new `channels/polish.md` — fourteenth output channel — codifies the UI micro-interaction + visual-detail rules that turn an OK interface into one that feels considered. 16 numbered rules mined verbatim from `thedavidmurray/claude-make-interfaces-feel-better` (archived MIT), with muriel's 8:1 floor added as a binding gate on top. (2) A new `vocabularies/surfaces.md` names the *surfaces* concept (composed-artifact archetypes that compose channels: decks, frames, cards, prototypes, articles, PRDs, dashboards, posters) and cites `nexu-io/html-anything` as the canonical external catalog; full surface implementation queued. The Sibling-skills table in SKILL.md gains davidmurray and html-anything entries; README "Related prior art" gains four new entries from the broader audit. Long-form notes: [`RELEASE_NOTES_v0.12.0.md`](RELEASE_NOTES_v0.12.0.md).

### Added

- **`channels/polish.md` — fourteenth output channel.** UI micro-interaction + visual-detail discipline: 16 numbered rules covering concentric border radius (`outer = inner + padding`), optical alignment, shadows-over-borders, image outlines, 40×40px hit area minimum, interruptible CSS transitions vs keyframe one-shots, split-and-stagger enter animations (~100ms between semantic chunks), subtle exit animations, contextual icon animations (exact `scale 0.25→1` + `opacity 0→1` + `blur 4px→0` with `bounce: 0`), `scale(0.96)` on press (never below `0.95`), skip-animation-on-page-load, never `transition: all`, `will-change` only on compositor-friendly properties, macOS font smoothing at root, `font-variant-numeric: tabular-nums` for dynamic numbers, `text-wrap: balance` for headings + `text-wrap: pretty` for body. Mined from [thedavidmurray/claude-make-interfaces-feel-better](https://github.com/thedavidmurray/claude-make-interfaces-feel-better) (MIT, archived 2026-05); rule values preserved verbatim because they're *tuned* (not arbitrary), with muriel's 8:1 contrast floor added as a binding gate on top — polish is additive, never a contrast excuse. Channel count: 13 → 14.
- **`vocabularies/surfaces.md`** — survey of the *surfaces* concept (composed-artifact archetypes that compose muriel's channels). Cites [nexu-io/html-anything](https://github.com/nexu-io/html-anything) (Apache-2.0, 4.7k★) as the canonical external catalog — ~75 surface skills grouped into nine families (decks / frames / cards / web prototypes / articles / office docs / dashboards / posters / specialized). Patterns named for future mining: typed frontmatter shape (`category` / `scenario` / `aspect_hint` / `featured` / `recommended` / `example_source_url`), "absolute rules per surface" as enforceable gates (`deck-swiss-international`'s `border-radius: 0` everywhere, 22 locked layouts S01–S22, 4 locked themes with no hex modification), CJK-first font stacks (`Inter Tight / Inter / Noto Sans SC / JetBrains Mono`), and the "inspired by" lineage chain shipped as a frontmatter field rather than buried in prose. Full surface implementation queued — the vocabulary names the concept so it's discoverable; the implementation should follow the first concrete brief that wants a surface.
- **`vocabularies/data-viz-platforms.md`** — also surfaced into the SKILL.md vocabularies list (shipped in v0.11.0 but never added to the index). Cross-platform charting design guides (Apple HIG / Google Material 3 / IBM Carbon / Vega-Lite / Observable Plot / FT Visual Vocabulary / Datawrapper Academy) with license posture spelled out per platform. Sibling to `channels/charts.md` (which covers chart *libraries*); this vocab covers platform *guides*.

### Changed

- **`SKILL.md` channels table** gains the polish row; channel count description updated from thirteen to fourteen.
- **`SKILL.md` Sibling-skills table** gains entries for `thedavidmurray/claude-make-interfaces-feel-better` (full port to `channels/polish.md`) and `nexu-io/html-anything` (surfaces concept → `vocabularies/surfaces.md`; full implementation queued).
- **`SKILL.md` channel reference map** gains rows for polish, surfaces vocab, and data-viz-platforms vocab.
- **`SKILL.md` aesthetic-vocabularies list** gains `vocabularies/surfaces.md` and `vocabularies/data-viz-platforms.md`.
- **`README.md`** updates: channel count fifteen → sixteen, polish bullet added to channels list, `html-anything` "Related prior art" entry rewritten to reflect the actual mining (was "worth tracking", now "surveyed in `vocabularies/surfaces.md` with patterns mined"). Four additional "Related prior art" entries added from the broader 2026-05-24 audit: `anthropics/skills` (official baseline positioning), `wrsmith108/visual-prompt-coach` (validates the 4-question constraint-elicitation intake shape), `dot-Justin/teenage-engineering-ui-ux-skill` (external precedent for the "inspired-by, not cloned" curator stance), and a "Skill-discovery indices" group entry (VoltAgent / sickn33 / travisvn).
- **`TODO.md`** gains active items: implement muriel-side `surfaces/` directory starting with `deck-swiss-international` / `frame-data-chart-nyt` / `pm-spec`; CJK-first font stack i18n support; promote polish rules into `muriel.critique` gates. Existing constraint-elicitation queue item replaced with a validated-by-visual-prompt-coach entry (4-question cap confirmed independently).

## [0.11.1] — 2026-05-24

**ECharts vocabulary + aiism cross-repo sync.** Two small additions that were authored in a parallel session alongside the v0.11.0 cut: a deep [`vocabularies/echarts.md`](plugins/muriel/skills/compose/vocabularies/echarts.md) covering ECharts dashboard / dark-theme work that doesn't fit the per-library quick-reference row in `channels/charts.md`, and `scripts/extract_aiism_rules.py` — a one-shot helper that lets `science-agent` consume muriel's `*_RULES` tables in its own JSON shape without forking the rule definitions. Sibling to v0.11.0's [`vocabularies/data-viz-platforms.md`](plugins/muriel/skills/compose/vocabularies/data-viz-platforms.md): platforms vocab surveys design *guides*, ECharts vocab covers a specific *library* deeply.

### Added

- **`vocabularies/echarts.md`** (358 lines) — deep ECharts vocabulary for dashboard / interactive / dark-theme work. Candor up-front about training-data under-representation (verify against upstream docs every time); five-block dark-mode baseline `setOption` override; `markArea` two-element pair shape + `markLine` playhead sync; the series-color contract bug; HTML5 `<audio>` playhead sync gotchas; option-tree diffing; multi-axis discipline; data-shape contract; renderer choice (canvas vs SVG); heatmap + visualMap "3D projected grid" pattern; live-verification protocol. Apache-2.0 substrate, pinned to `echarts@^5.4`.
- **`channels/charts.md` ECharts row** gains a one-line pointer to the new vocab for dashboard / interactive / dark-theme work that needs more than the quick-reference row.
- **`scripts/extract_aiism_rules.py`** — one-shot helper that loads muriel's `*_RULES` tables and emits them as JSON entries compatible with `science-agent`'s `aiism-rules.json` schema, preserving any non-muriel entries already in the target file. Defaults to `~/Documents/dev/science-agent/src/aiism-rules.json`; supports `--dry-run` and `--target=<path>`. Keeps the muriel-side rule definitions canonical while letting `science-agent` consume them in its own JSON shape.

## [0.11.0] — 2026-05-24

**Sibling, not subordinate.** Three new surfaces, each a sibling of something already in muriel rather than a new top-level concern. [`muriel.spatial.ridgemap`](muriel/spatial.py) is a sibling primitive to `grid()` — same module, same conventions, same brand floor — that scaffolds *scalar fields* the way `grid()` scaffolds *space*. The new [`.agents/skills/muriel`](.agents/skills/) broadcast symlink is a sibling install path to `.claude/skills/`, read natively by Codex CLI and as an alternate by Cursor / Gemini CLI / GitHub Copilot / OpenCode / Pi — one symlink, six harnesses. [`muriel.tools.impeccable_bridge`](muriel/tools/impeccable_bridge.py) wraps pbakaus/impeccable's 27-rule deterministic detector as an *optional* pre-scan for `muriel-critique`; it stays silent when Node / impeccable / network are missing, so the critique agent works identically with or without it. None of the three is a dependency; each is a peer. Long-form notes: [`RELEASE_NOTES_v0.11.0.md`](RELEASE_NOTES_v0.11.0.md).

### Added
- **`muriel.spatial.ridgemap(field, canvas, …)`** — stacked 1D slices of a 2D scalar field. Joy Division *Unknown Pleasures* / Harold Craft 1970 PSR B1919+21 lineage; sibling primitive to `grid()`. Zero-dep, duck-types numpy ndarray, brand defaults clear the 8:1 floor, occlusion fill on by default with `fill=None` for line-art mode. `python -m muriel.spatial --ridgemap` renders a deterministic pulsar-style demo.
- **`.agents/skills/muriel` broadcast symlink** — one symlink pointing to the canonical `plugins/muriel/skills/compose/` directory. Read natively by Codex CLI and as an alternate path by Cursor, Gemini CLI, GitHub Copilot, OpenCode, and Pi. Per-harness verification still TBD; rollout plan in [`HARNESSES.md`](HARNESSES.md).
- **`muriel.tools.impeccable_bridge`** — optional Python wrapper around `npx impeccable detect <target>` (pbakaus/impeccable's 27-rule deterministic anti-pattern detector, regex + Puppeteer, no LLM). Defensive JSON-shape normalisation; `format_markdown(result)` returns `""` when unavailable so callers paste it unconditionally and the section silently disappears.
- **`HARNESSES.md`** — top-level plan for cross-harness packaging across eleven AI agent harnesses (Claude Code, Codex CLI, Cursor, Gemini CLI, GitHub Copilot, Kiro, OpenCode, Pi, Qoder, Rovo Dev, Trae). Mirrors [pbakaus/impeccable](https://github.com/pbakaus/impeccable)'s packaging matrix. P0 landed (the symlink); P1 (per-harness manifests + `./install.sh --harness`) and P2 (frontmatter universalism, marketplace submissions, critique-agent portability) queued.
- **`vocabularies/data-viz-platforms.md`** — survey of seven platform charting guides (Apple HIG, Google Material 3, IBM Carbon Charts, Vega-Lite, Observable Plot, FT Visual Vocabulary, Datawrapper Academy) with license posture spelled out for each (Apple proprietary, Material CC BY 4.0, Carbon Apache 2.0, Vega-Lite BSD-3, Plot ISC, FT MIT, Datawrapper per-page). Five-rule cross-platform consensus + divergence list. Sibling to v0.10.0's `channels/charts.md` (which covers JS chart libraries) — the vocab covers platform design *guides*, the channel covers chart *libraries*.
- **`examples/scrutinizer-ridgemap/`** — branded composition exemplar. A vesica-piscis scalar field whose row-wise ridges trace an eye outline; bottom half mirrored so the almond closes; pupil + iris core for the eyeball; rendered in Scrutinizer orange on a Blauch log-spaced concentric-ring scaffold.

### Changed
- **`muriel-critique` agent** can optionally invoke `python -m muriel.tools.impeccable_bridge` as a deterministic pre-scan on HTML / URL / project-directory artifacts. Output template grows an optional `## Deterministic pre-scan (impeccable)` section above `## Issues`; layering rule says don't re-derive pre-scan findings in `## Issues`. Silent and non-blocking when impeccable / Node are absent — the agent's primary description, workflow, and verdict rules are unchanged for the without-impeccable path.
- **README "Other AI harnesses" section** updated to reflect the landed `.agents/skills/` broadcast symlink and point at `HARNESSES.md` for verification status per harness.
- **`channels/web.md` impeccable footnote** updated to reflect impeccable Skill 3.1.1 (May 2026), its 27-rule deterministic detector, and the `muriel capture → npx impeccable detect → muriel-critique` pipeline.
- **`channels/spatial.md`** documents the ridgemap path alongside the existing perspective-grid path; queued: filled-iso-line, wireframe-protrusion, hachured-relief projections of the same scalar-field primitive.
- **`channels/science.md`** "Prior art / upstream" entry for Apple HIG — *Charting data*, cited by link + paraphrase per scholarly discipline (Apple-proprietary docs). Calls out Swift Charts' audio-graph accessibility as a distinctive contribution.

## [0.10.0] — 2026-05-19

**`muriel.aiism` rule cleanup: removed CC-BY-SA-4.0 content for commercial-use clarity.** Drops the 25 inline phrase/cluster/repeated-phrase rules that were attributed to Wikipedia "Signs of AI writing" and `ammil-industries/vale-signs-of-ai-writing` (both CC-BY-SA-4.0). Share-alike on those rules would have required any redistribution of muriel.aiism to remain CC-BY-SA-4.0, constraining commercial use of muriel and downstream consumers (science-agent, plugin shipments, etc.). Mirrors the parallel cleanup that landed in `science-agent` 0.4.0 ([commit 9574fd5](https://github.com/andyed/science-agent/commit/9574fd5)).

### Removed

- **9 significance-inflation phrases**: `phrase-testament-to`, `phrase-reminder-of`, `phrase-plays-a-role`, `phrase-underscores`, `phrase-stands-as`, `phrase-serves-as`, `phrase-rich-heritage`, `phrase-indelible-mark`, `phrase-contributes-to`.
- **4 prescriptive-narrator phrases**: `phrase-it-is-important`, `phrase-one-must`, `phrase-needless-to-say`, `phrase-worth-mentioning`.
- **4 throat-clearing temporal openers**: `phrase-recent-years`, `phrase-past-decade`, `phrase-todays-world`, `phrase-modern-era`.
- **1 anthropomorphized-research-verb**: `phrase-research-unveiled`.
- **1 sourceless-authority hedge**: `phrase-vague-attribution`.
- **4 cluster rules**: `cluster-padded-vocab`, `cluster-hedges`, `cluster-firstly-thirdly`, `cluster-significance-verbs`. `CLUSTER_RULES` is now empty.
- **2 Vale-style repeated-phrase rules**: `repeat-not-x-but-y`, `repeat-what-x-cleft`.

### Retained

- All 8 `HARD_ARTIFACT_RULES` (project-specific LLM-tooling residue detectors: `oaicite`, sandbox paths, ChatGPT URLs, knowledge-cutoff disclaimers, etc.).
- 12 project-specific `SINGLE_PHRASE_RULES`: `phrase-earn-their-keep`, `phrase-locus-of`, `phrase-unit-at-which`, `phrase-substrate-licenses`, `phrase-doing-its-share`, `phrase-observational-register`, `phrase-names-the-same-observation`, `phrase-the-hope-is-that`, `phrase-looking-into-the-corners`, `phrase-leaky-cursor-aside`, `phrase-not-just-but`, `phrase-regime`.
- 5 project-specific `REPEATED_PHRASE_RULES`: `repeat-load-bearing`, `repeat-structurally`, `repeat-materially`, `repeat-meaningfully`, `repeat-already-compound`.
- 1 `PROXIMITY_RULES` entry: `doubled-cleft`.
- All engine-level detectors (long-sentence, bold-density, em-dash-per-line).

### Migration notes

- Total rule count: 51 → 26.
- Module docstring updated to remove the CC-BY-SA-4.0 attribution claim. The remaining phrase tables are project-specific and inherit muriel's parent license.
- For users who want the Wikipedia/Vale patterns back, they're available under their original CC-BY-SA-4.0 terms at the upstream sources cited in earlier muriel versions; clone those lists directly into your own configuration if you can accept share-alike for your distribution.

## [0.9.0] — 2026-05-17

**Generate the palette, don't audit it.** Adds `muriel.palettes.generate_for_floor()` — an Adobe-Leonardo-style contrast-driven palette generator that produces 8:1-by-construction palettes against any brand background. Four theme palettes (Catppuccin Mocha + Latte, Nord Aurora + Frost) join the registry under a new "theme tier"; the terminal channel gains an animated-effects section (TerminalTextEffects); the v0.8.0 surfaces (README, SKILL.md, demo gallery) got synced, link-audited, and reorganized. README lede rewritten per independent review. Long-form notes: [`RELEASE_NOTES_v0.9.0.md`](RELEASE_NOTES_v0.9.0.md).

### Added
- **`muriel.palettes.generate_for_floor()` — contrast-floor-driven
  palette generation.** The named palettes above (Wong / IBM / Tol)
  are *audited* against the 8:1 floor after the fact. This function
  inverts the relationship: pick a background and a target contrast
  ratio, and the palette is generated *at* the floor by construction.
  Every output color is guaranteed by the algorithm — not by audit —
  to hit the floor against the chosen background.

  Lineage: [`adobe/leonardo`](https://github.com/adobe/leonardo)
  (Apache-2.0). Leonardo's core insight ported to muriel's stack:
  Python, zero external deps, routes through `muriel.oklch` (binary
  search on perceptual L for the target relative luminance, then on
  chroma for max sRGB-gamut saturation) and verifies with
  `muriel.contrast.contrast_ratio`. Direction auto-resolves to light
  on dark backgrounds and dark on light backgrounds; explicit
  `direction="light"|"dark"` available. Raises `ValueError` cleanly
  when the floor can't be reached (mid-tone bg with floor=10, etc.).
  CLI: `python -m muriel.palettes --generate --bg "#0a0a0f" --floor
  8 --n 6` prints the palette with verified contrast per color.
  Ships with `--selftest`.

  Verified output (dark bg, floor 8, n=6): all six hit 8.05–8.48:1.
  Verified output (light bg `#fafafa`, floor 8, n=6): all six hit
  8.05–9.16:1.

- **Catppuccin + Nord palettes added to `muriel.palettes`** as four
  new entries in the unified registry:
  `catppuccin_mocha` (14 accents, dark register — 14/14 clear 8:1 on
  `#0a0a0f`), `catppuccin_latte` (14 accents, light register —
  decorative-only, 0/14 clear muriel's 8:1 since they're designed
  for Latte's own `#eff1f5` base), `nord_aurora` (5 Aurora accents —
  2/5 clear 8:1 on dark), `nord_frost` (4 cool blues — 2/4 clear
  8:1 on dark). Both MIT. Both are *theme* palettes (aesthetic
  coherence + brand recognisability) versus the *data-viz* tier
  above (Wong / IBM / Tol — colorblind-tested, audited). Citations
  now honest about which colors actually clear muriel's floor, so
  agents pick the right tool: theme for fills + chrome + markers,
  data-viz for series, `generate_for_floor()` for guaranteed-8:1
  brand palettes against a specific bg. Module docstring rewritten
  to split into a two-tier framing.

- **`channels/terminal.md` — animated-effects section.** Cross-pollinates
  the terminal channel with the kinetic-typography vocabulary by
  documenting [`TerminalTextEffects`](https://github.com/ChrisBuilds/terminaltexteffects)
  (TTE, MIT, ~100 named effects). Expands the channel from static
  primitives (`bar_chart`, `sparkline`, `table`) to terminal-as-
  artifact for installer ceremonies, deploy banners, README hero
  GIFs. Anti-prescription notes when motion in static-replay contexts
  becomes decoration. Paired with a new row in
  `vocabularies/kinetic-typography.md` substrate-choices table —
  same kinetic-type rules (max contrast, strategic motion, no
  ambient noise), new runtime (ANSI cells instead of canvas).

### Changed
- **`muriel.contrast` + `muriel.oklch` module docstrings now cite
  [`color-js/color.js`](https://github.com/color-js/color.js)** (MIT,
  maintained by the CSS Color Module spec editors) as the
  spec-authoritative reference for the wider color-science ecosystem
  (APCA, non-sRGB gamuts, deltaE, every CSS Color 4 space).
  muriel's stdlib-only subset stays the path for the 8:1 enforcement
  floor; color.js is the recommended drop-down when more is needed.

## [0.8.0] — 2026-05-17

**The rigorous round-trip.** Closes loops: the design.md → brand.toml → tokens.json round-trip got honest (corpus audit + three importer fixes), got fully two-way (new DTCG exporter), and grew a new visual surface that wires into both ends (spatial perspective grids + Three.js exemplars). First release where a brand can come in from `awesome-design-md`, ship outward to any DTCG-aware downstream, and render type into felt space without leaving the toolkit. Long-form notes: [`RELEASE_NOTES_v0.8.0.md`](RELEASE_NOTES_v0.8.0.md).

### Added
- **`muriel.spatial` + `render_assets/` exemplars + `channels/spatial.md`
  — depth scaffolding for layered typography.** Closes a long-standing
  gap: muriel rendered figures and brand chrome well, but had no
  primitive for type-in-space — the Cooper VLW / Perspective Wall /
  Data Mountain lineage. Two coupled surfaces:
  - **Static side: `muriel.spatial`** — pure-Python SVG perspective
    grids. `grid("1pt"|"2pt"|"3pt"|"iso", BBox(...))` returns a
    `PerspectiveGrid` (frozen dataclass with `vanishing_points` and
    canvas-clipped `GridLine` tuples) with `.svg()` emit. Tron-style
    cyan-on-near-black defaults; Liang-Barsky line clipping;
    fade-to-horizon depth weighting on transversals;
    isometric branch for parallel axonometric. CLI: `python -m
    muriel.spatial --demo` (2×2 panel of all four modes), `--mode
    {1pt,2pt,3pt,iso}` for single mode at full canvas, `--selftest`.
  - **Interactive side: `render_assets/`** — Three.js + CSS3DRenderer
    exemplars sharing one helper lib (`_lib/spatial.js`,
    `_lib/spatial.css`). The two-renderer stack keeps WebGL grid /
    horizon / atmosphere on the GPU while DOM cards composite on top
    via CSS3D, so text stays selectable, copyable, and screen-reader
    addressable. Helpers: `createScene`, `Mountain`,
    `addFloorGrid`, `addHorizon`, `makePlane`, `FocusController`
    (click-to-focus animation), `startRenderLoop` (parallax +
    auto-orbit). Five exemplars across two brand families:
    `spatial-typography/` (Cooper VLW homage),
    `mindbendingpixels-mountain/` + `sciprogfi-agentchan-mountain/`
    (Data Mountain — Dumais et al. 2001), `perspective-wall/` +
    `sciprogfi-lux-mesh-wall/` (Mackinlay-Robertson-Card 1991). Single
    gallery page at `render_assets/index.html`.
  - **`channels/spatial.md`** — channel doc with the full lineage
    (Alberti 1435 → Dürer 1525 → Cooper VLW 1980s → Mackinlay 1991
    → Robertson 1993 → Dumais 2001 → Tron), the four-mode anti-
    prescription (when *not* to reach for perspective), palette-token
    table showing the demo defaults pass 8:1 on `#e6e4d2` × `#07070d`
    (15.42:1), and a worked example wiring the JS lib into an exemplar.
  Coordinate system is shared between the static and interactive sides
  by design — the queued `muriel.spatial.typeset_scene()` (in TODO)
  will close the loop: take a `PerspectiveGrid` plus a list of DOM
  blocks with anchor names (`("vp", "left", 3)` /
  `("grid", row, col, depth)`) and emit a runnable
  `<scene>/index.html` so a paper figure and a fly-through share their
  geometry by construction, not by hand-port.

- **`muriel.dtcg_export` + `muriel export-dtcg` — emit a brand.toml as
  W3C Design Tokens Community Group JSON.** Third leg of the muriel
  round-trip: `design.md → brand.toml → tokens.json`. With both
  halves a brand.toml pivots into the entire
  [style-dictionary](https://amzn.github.io/style-dictionary/)
  ecosystem (style-dictionary, theo, Figma tokens-studio, token-css,
  iOS / Android / Tailwind / CSS-vars pipelines downstream) without
  writing any downstream transformer.

  Maps every brand.toml v2 block onto its DTCG-canonical type group:
  `[colors]` → `color`, `[colors.aliases]` → DTCG alias tokens with
  `{color.foreground}` reference syntax, `[semantic.{state}]` →
  nested `color.semantic.{state}.{text|surface|border}`,
  `[viz.{categorical,sequential,diverging}]` → indexed
  `color.viz.{series}.{1,2,…}` (DTCG has no native array type),
  `[typography.scale.{role}]` → composite `typography` tokens with
  `fontFamily` / `fontWeight` / `fontSize` / `lineHeight` /
  `letterSpacing` fields, `[spacing]` + `[radii]` → `dimension`,
  `[motion.duration_*]` → `duration`, `[motion.easing_*]` →
  `cubicBezier` (parses both `cubic-bezier(a,b,c,d)` and CSS keywords
  `linear` / `ease` / `ease-in` / `ease-out` / `ease-in-out`),
  `[elevation]` → best-effort `shadow` parse with the raw CSS string
  preserved under `$extensions.muriel.elevation_raw`.

  Muriel-specific fields that DTCG doesn't model natively
  (`iconography`, `imagery`, `logo`, `voice`, `rules`,
  `provenance`, `a11y`, `motion.motion_preference`, typography
  `upper: true`) are preserved under `$extensions.muriel.*` so a
  future brand.toml round-trip importer can recover them.

  Pure Python — no jsonschema or DTCG validator dependency. Lazy
  `tomllib` import so the in-memory `to_dtcg(dict) → dict` mapper
  works on Python 3.10 too (file-based `export_dtcg(path)` requires
  3.11+ for stdlib `tomllib`). Ships with `DTCGError`, public
  `to_dtcg` + `export_dtcg`, comprehensive `--selftest`, and CLI
  via `muriel export-dtcg brand.toml [-o tokens.json]`. **End-to-end
  verified**: all 61 parseable awesome-design-md brands round-trip
  cleanly through `import → export` with zero failures.

### Fixed
- **`muriel.design_md_import` — three bugs surfaced by the new corpus
  audit, each lifting clean-parse rate against the 71-brand
  awesome-design-md corpus.** Before/after on the harness:
  parsed cleanly 48/71 → **61/71** (85%), parse errors 13 → **0**,
  brands with REAL bg/fg from source 6/48 → **61/61**, pass 8:1 on
  stated colours 0 → **48**, total WARNs 90 → **0**.
  - **Color-key mapping rewritten as a priority list
    (`STITCH_COLOR_PRIORITY`).** Old flat `STITCH_COLOR_TO_MURIEL`
    dict made the winner iteration-order-dependent and missed the
    most common keys in the actual corpus (`canvas` / `ink` / `body` /
    `primary`). New list is ordered — first stitch key found in
    priority order wins for each muriel role. Adds Anthropic-style
    canonical keys (`canvas`, `body`, `ink`), variants (`canvas-light`,
    `canvas-cream`, `canvas-night`, `surface-canvas-light`,
    `surface-canvas-dark`), and obvious synonyms (`bg`, `paper`,
    `text`, `text-primary`, `brand`). Fixes 42 brands that previously
    had BOTH bg and fg silently defaulted to muriel's `#0a0a0f` /
    `#e6e4d2`. Legacy flat-dict mirror retained for any external
    consumer.
  - **YAML anchor / ref detection scoped to value-start
    (`_ANCHOR_REF_RE`).** Old whole-line substring check matched
    `" *"` and `"& "` inside prose strings (Ferrari's
    `**near-black** (...)`, several others), false-positiving as
    unsupported YAML. Check moved into `_coerce_scalar` against an
    actual `^[&*]\\w[\\w-]*\\b` pattern at value-start, after quote
    stripping. Fixes ~4 parse errors.
  - **YAML block scalars (`|` / `>`) now supported via
    `_expand_block_scalars` preprocessing.** ~1/6 of corpus brands
    (Nike, NVIDIA, Ollama, opencode.ai, Renault, Replicate, Resend,
    Revolut, …) carry their brand summary as
    `description: |` followed by an indented continuation. Old parser
    bailed with "unexpected indent" on the continuation. New
    preprocessor inlines the block into a single synthetic
    `key: "..."` row with newlines round-tripped through a Private
    Use Area sentinel (U+E000 — chosen because `str.splitlines()` does
    not split on PUA codepoints, whereas U+2028 / U+2029 would).
    Handles literal (`|`) and folded (`>`) styles. Fixes ~9 parse
    errors.

### Added
- **`muriel.tools.corpus_audit` + `muriel import-corpus` — bulk-import
  a DESIGN.md corpus and report.** Runs the entire
  [awesome-design-md](https://github.com/VoltAgent/awesome-design-md)
  corpus (71 brands incl. Stripe, Linear, Notion, Anthropic, OpenAI,
  Cohere, Webflow, Vercel, Figma, …) through
  `muriel.design_md_import.parse_design_md` and emits a per-brand
  report. Three output shapes: `--format summary` (terminal headline
  numbers + top WARN categories), `--format md` (release-blog
  markdown table — brand × bg × fg × contrast × 8:1 pass/fail), and
  `--format json` (machine-readable per-brand record for CI diff).
  Honest accounting: when the importer fills in muriel's defaults
  because the source spec lacks usable surface keys, the brand's
  bg/fg are marked `*` and contrast is reported `n/a` rather than
  pretending muriel's defaults are the brand's contrast. A
  `--fail-on {never,any-error,any-contrast-fail}` gate turns the
  harness into a CI check.
- **`muriel.design_md_import.parse_design_md(text, source=None)`.**
  Non-IO counterpart of `import_design_md` — parses a design.md
  string into the brand.toml dict shape without writing anything.
  Lets `corpus_audit` iterate 71 brands without spraying 71
  brand.toml files into the filesystem, and lets tests assert on
  parser output without temp-file scaffolding.
- **`muriel.patterns` — generative pattern primitives for backgrounds
  and texture.** Three deterministic primitives that cover the
  workhorse background surface (and unblock the queued
  `channels/raster.md` screenshot-designer `background()` arg):
  - **`dots`** — Bridson (2007) fast Poisson-disk sampling. Even visual
    density, no obvious tiling. For dot-grid meshes, scatter texture,
    particle carriers.
  - **`flow`** — value-noise vector field traced as short polyline
    streamlines, LIC-style (Cabral & Leedom 1993). For directional
    backgrounds and contour-suggestion texture.
  - **`grain`** — value-noise raster sampled at cell granularity into a
    small SVG `<pattern>` tile that repeats across the canvas. File
    size stays O(tile_cells²) regardless of canvas dimensions. For
    film-grain, paper-texture, subtle non-flat fill.

  Pure Python — no numpy, scipy, or Pillow. All randomness routes
  through `hashlib.blake2b` so same seed → byte-identical SVG across
  platforms and Python versions. Each primitive ships `bg` + `fg`
  parameters; overlay text validates against `bg` (the contrast
  anchor) through `muriel.contrast`. Ships with `DotField` /
  `FlowField` / `Grain` frozen dataclasses, `_value_noise2` /
  `_bridson` / `_trace_streamline` internals, `python -m
  muriel.patterns --demo` (1×3 panel of all three primitives),
  `--kind {dots,flow,grain}` for single-primitive render, and
  `--selftest`. Lineage: `css-doodle`, `glisp`, `curv`, `nannou`,
  `noc-book-2`.

## [0.7.1] — 2026-05-14

### Added
- **`muriel.layout` — bbox-aware annotation placement.** `place_label()`
  closes a catalogued 100%-fail-rate pattern: hand-coded inline label
  placement produced an overlap on *every* iteration of *every*
  figure-with-annotations task, and the cover-up — white-stroke halos
  behind text — was worse than the original sin (occlusion-as-priority,
  data falsified to make the label fit). The helper takes the text, its
  font size, an ordered list of candidate in-plot anchors, and an
  obstacle point-cloud (or bbox list), and returns the first
  collision-free placement. When every in-plot candidate collides it
  falls back, in order, to **safe-by-construction zones**: the nearer
  left/right margin (a label outside `plot_bbox` cannot overlap data by
  construction), then the caption. Every rejected candidate is recorded
  on the result with the reason. It never shrinks text and never emits a
  halo. Ships with `BBox` / `Anchor` / `Rejection` / `Placement`
  dataclasses, a `text_bbox()` metric estimator, `sample_polyline()` for
  densifying curves into obstacle clouds, a `Placement.svg_text()`
  emitter (stroke-free by contract), `python -m muriel.layout --demo`
  (renders the bbox-vs-geometry check as a worked SVG) and `--selftest`.
- **`vocabularies/declassified.md`.** The visual register of the
  document-not-meant-for-the-reader — FBI Vault / FOIA reading-room /
  Wikileaks / Stasi-files lineage. Six provenance values, two redaction
  grammars (gov-at-creation vs view-time censorship), exemption-code
  system, classification banners, decl stamps, case-file paratext,
  aging-as-era-distance, and a four-handed marginalia vocabulary. For
  fiction documents framed as released, worldbuilding bibles, or
  editorial pieces *about* secrecy.
- **`muriel.provenance` module + `[provenance]` brand.toml schema.**
  Records where a brand's tokens came from so a derived artifact can
  cite its source.
- **`muriel.aiism` — anti-AI-tell prose audit module.** Flags AI-tell
  vocabulary and constructions in prose; `regime` added to the loaded-
  vocabulary list.
- **`muriel.palettes` — colorblind-safe categorical palettes.** Wong /
  IBM / Tol ramps as an importable module.
- **Audience profiles for style guides.** Vocabulary becomes a brand
  parameter, so a guide can target a reader profile.
- **Typed front-matter schema across channels** (heatmaps,
  infographics, web, svg, diagrams, science, gaze) with worked
  exemplars; **`muriel-critique` channel-aware gates + P0 honesty
  probe**, codified as a CLI gate with a tools index; **diagrams**
  `engine_sectors_overlay` (Blauch isotropic-sectors cobweb) and
  `foveal_overlay` (Scrutinizer brand mark) primitives; social-card
  validation pass in the skill.
- **`vocabularies/muriel-brand.md`.** Canonical brand-identity spec for
  muriel itself — closes the irony gap of theming every other project
  from a documented brand while running on vibes for our own. Defines
  the six-bar mark with exact rect coordinates for full (with bar-6
  ascender) and inline (capped, no ascender) variants; lineage to
  Müller-Brockmann + Cooper VLW; color tokens matching
  `examples/muriel-brand.toml`; subpixel rendering floor at ~28-30px
  display width; wordmark conventions (`muriel` always lowercase,
  `built with muriel` as canonical attribution, Inter regular + semibold,
  no italic); drop-in HTML/SVG snippets for inline credit, block credit,
  and wordmark-only fallback. First production deployment of the inline
  form is the `inside_the_math` footer credit (psychodeli-webgl-port).

### Changed
- **Repackage as a Claude Code plugin.** `/plugin marketplace add andyed/muriel`
  + `/plugin install muriel@andyed-muriel` is now the canonical end-user
  install — no clone, no symlinks, `/plugin uninstall` reverses cleanly.
  `SKILL.md`, `channels/`, `vocabularies/`, `examples/` moved under
  `plugins/muriel/skills/compose/`; `agents/muriel-critique.md` moved under
  `plugins/muriel/agents/`. `.claude-plugin/marketplace.json` at repo root
  catalogs the single plugin. Cross-references inside the skill tree that
  pointed at the Python package or top-level `docs/` were rewritten to
  GitHub URLs (the plugin cache only copies the plugin root subtree, so
  `../muriel/...` no longer resolves at runtime). `install.sh` retained as
  the developer-checkout install path; symlinks now target the new
  `plugins/muriel/skills/compose/` location and the script refuses if the
  plugin install is already present, to avoid double-loading. Plugin
  invocation is namespaced `/muriel:compose`; the standalone install via
  `install.sh` continues to give the bare `/muriel`. Spec at
  [`docs/spec-plugin-packaging.md`](docs/spec-plugin-packaging.md).

## [0.7.0] — 2026-04-25

### Added
- **`vocabularies/katex.md`.** Names KaTeX as muriel's web math engine
  — MIT, CDN-clean, no bundler, pin `^0.16`. Documents the `.eq-block`
  pattern, `auto-render` configuration, color/emphasis with
  `\textcolor`, server-side rendering for stills, and integration with
  the marginalia channel and `channels/science.md` (KaTeX is for web,
  matplotlib + LaTeX is for paper). Reference exemplar: `inside_the_math`
  (psychodeli-webgl-port, shipped). Cross-referenced from `SKILL.md`'s
  vocabulary index and a new "Math — KaTeX" subsection in
  `channels/web.md`.
- **iblipper substrate role broadened.** `vocabularies/kinetic-typography.md`
  iblipper entry now covers both animated kinetic-type artifacts *and*
  single-frame social-media graphic stills where slogan-scale
  rhetorical typography is the work. Edit Message → export PNG covers
  the still path without IAP. SKILL.md vocab index updated to match.
- **`muriel import <design.md>`.** New subcommand ingests a Google
  Stitch [design.md](https://stitch.withgoogle.com/docs/design-md/)
  and produces a muriel `brand.toml`. Zero-dep: hand-rolled YAML
  frontmatter parser + TOML emitter for the subset muriel's
  brand.toml uses. Stitch colors → `[colors]` (accent /
  accent_decorative / background / foreground) plus unmapped roles
  into `[colors.named]` + `[colors.aliases]`; Stitch typography →
  `[typography.scale]` + family at body/mono/display level; Stitch
  rounded → `[radii]`; elevation/motion preserved; Stitch
  `contrast.minimum < 8.0` warns to stderr and is recorded under
  `[a11y.imported_min_contrast_ratio]` while muriel's 8.0 floor
  stays the gate; prose Components / Do's-and-Don'ts preserved as
  `[rules.imported_*]` strings. Export direction (toml → design.md)
  queued.
- **`channels/diagrams.md` + `muriel.tools.diagrams`.** Eleventh channel.
  Rhetorical-primitive diagrams as deterministic SVG. MVP ships
  `matrix(quadrants, axes, …)` (2×2 categorical decomposition) and
  `cycle(steps, …)` (3–8 step iterative process). Each generator
  writes hand-rolled SVG with brand-aware fallback to the OLED
  palette and carries an explicit *epistemic precondition* +
  *anti-prescription* in its docstring. JSON-spec CLIs at
  `python -m muriel.tools.diagrams.{matrix,cycle}`. Worked examples
  in `examples/diagrams/`. Catalog table in the channel doc names
  the queued primitives (comparison pair, funnel, stack, DAG,
  spectrum, pyramid, heat-grid).
- **FUI vocabulary expanded to peer parity.** `vocabularies/fui.md`
  now carries a substrate decision table, common-failures list,
  cross-vocabulary SDF alpha rule, and integration points across
  channels. New runnable single-file scaffold at
  `examples/fui-scaffold.html` demonstrates four primitives (data
  ticker, radial compass, Canvas waveform, staggered reveal),
  corner brackets, scan-line overlay, and `prefers-reduced-motion`
  fallback — all on the known-safe 8:1 palette and driven by
  `--mg-duration-reveal` / `--mg-ease-emphasis`. New "Sci-fi UI
  patterns" subsection in `channels/interactive.md` names the
  canonical stack and points at the scaffold.
- **`muriel-critique` agent: vision-model sharpening.** Adds a
  Visual Inventory step 0 (3–5 sentence structural describe-before-
  judge pass), a per-artifact-type workflow table (PNG/JPG → look;
  SVG → grep + rasterize; PDF → pages; HTML/animated → decline),
  honest-hedging rule on contrast (verbal floors over fake decimals
  unless computed), and two new cross-channel checks: text-rendering
  integrity (mangled glyphs, duplicated letters, Cyrillic-in-Latin)
  as `CRITICAL`, and occlusion/overlap as a layout-bug tell.
- **`muriel-critique` agent: scoped Bash for compute calls.** Agent
  now has `Bash` in its `tools` list, scoped via project
  `.claude/settings.json` (committed; `.gitignore` negated) to
  read-only invocations of `muriel.contrast`, `muriel.oklch`, and
  `cairosvg` across `python` / `python3` / `.venv/bin/python` /
  `uv run` prefixes. Lets the agent cite exact WCAG ratios on SVG
  artifacts and rasterize SVG → PNG for real visual audits instead
  of eyeballing XML.
- **`critique` extra in pyproject.toml.** New optional dependency
  group declaring `cairosvg>=2.7` for the rasterizer path. Rolled
  into the `all` convenience extra.
- **Top-level `TODO.md`** consolidating the previously-scattered
  roadmap (CHANGELOG, SKILL.md, commit messages, per-channel
  hints) into Active / Queued / Someday / Won't-do sections.

### Changed
- **Tone pass across `README.md`, `channels/interactive.md`,
  `channels/style-guides.md`, `channels/infographics.md`, and
  `vocabularies/fui.md`.** Removed "next-gen" / "highest-leverage" /
  "unlocks" softening; tightened explainer-mode openings on
  style-guides and infographics; replaced the territory-marking
  framing in infographics with direct positioning. Channel-doc
  headings remain mixed pending a later standardization pass.
- **`muriel/__init__.py` docstring** updated for the OKLCH module
  and lists eight modules (was seven).
- **Unused imports removed** from `muriel/contrast.py`,
  `muriel/typeset.py`, and `muriel/oklch.py` (`field`, `math`,
  `sys`, `Union` respectively).

## [0.6.0] — 2026-04-23

### Added
- **`muriel.oklch` module.** Stdlib-only OKLCH / OKLab conversion
  (Ottosson 2020 / CSS Color Module Level 4), CSS `oklch()` parser
  covering the full CSS 4 grammar (percentages, angle units, `none`,
  legacy commas, alpha tolerated-and-discarded), sRGB gamut check, and
  chroma-bisection clamp that preserves L and h. Roundtrip is
  bit-exact on sRGB integer channels; primaries match Ottosson's
  reference values to four decimals.
- **`contrast.parse_color` accepts `oklch(...)`.** Every existing
  contrast helper — `contrast_ratio`, `check_text_pair`, `audit_svg`
  — now accepts OKLCH inputs transparently via a lazy import.
  Out-of-gamut OKLCH is auto-clamped so hue and lightness are
  preserved instead of hard-clipping the channel.
- **CLI.** `python -m muriel.oklch <color>` inspects any color
  (hex / `rgb()` / named / `oklch()`) and reports hex, sRGB, OKLCH,
  and gamut status; `--clamp` additionally reports the chroma-clamped
  OKLCH and ΔC for out-of-gamut OKLCH inputs.
- **`brand.toml` schema v2** covering the full design-token surface:
  `[spacing]`, `[radii]`, `[elevation]` structural ramps;
  `[typography.scale]` named type scale (display, h1–h4, body, body_small,
  caption, label, mono); `[semantic.*]` `{text, surface, border}` trios
  replacing the ad-hoc `note/tip/warning/important` fields;
  `[viz]` categorical / sequential / diverging palettes;
  `[iconography]` + `[imagery]` (with `crop_policy` hook into smartcrop);
  `[logo]` variants (wordmark / monogram / stacked / horizontal) with
  clear-space and min-width rules; `[voice]` adjectives + say-yes /
  say-no; `[a11y]` floors (`min_contrast_ratio`, `min_hit_target_px`,
  `focus_ring_*`, `motion_reduce_policy`).
- **Brand-driven contrast floor.** `StyleGuide.audit_contrast()` now
  defaults to the brand's own `a11y.min_contrast_ratio` (falls back to
  muriel's universal 8.0) instead of requiring an explicit argument.
- **CSS vars emitter expansion.** `to_css_vars()` now emits the full
  token surface: semantic-state trios, spacing / radii / elevation
  ramps, motion durations + easings, the full type scale (size / weight
  / line-height / tracking per role), and a11y hooks.

### Changed
- `examples/muriel-brand.toml` and `examples/example-brand.toml`
  rewritten against v2, each populating every optional block.
- `examples/example-brand.toml` `named` and `viz.categorical` entries
  bumped to clear muriel's 8:1 floor (`wildflowers`, `tiedye`,
  `violet`); `accent_decorative` now actually fails 8:1 to match its
  role.
- `muriel/tools/venn.py` `_region_colors` ported off the v1
  `colors.{tip,warning,important}` fields to the v2
  `viz.categorical` palette with `semantic.*` fallback.

## [0.5.0] — 2026-04-18

First public release. The project was previously named `render`; this
release formalizes the rename in honor of Muriel Cooper (1925–1994) and
consolidates the codebase.

### Added
- **Cooper tribute** in the README, placed after the opening paragraph
  before Channels. Cites Reinfurt & Wiesenberger (MIT Press, 2017) and
  David Small's *Rethinking the book* (MIT PhD, 1999).
- **Four named vocabularies** under `vocabularies/`: FUI, Visible
  Language, PixiJS, Kinetic Typography — design grammars to borrow from
  rather than reinvent.
- **PixiJS vocabulary** is a curated subset of [pixijs/pixijs-skills](https://github.com/pixijs/pixijs-skills) (MIT). Upstream is the source of truth.
- **Anti-patterns sections** in every channel doc — negative rules that
  complement the positive universal rules. Lifted in spirit from
  pbakaus/impeccable.
- **Two-tier brand schema.** `[colors.aliases]` block in `brand.toml`
  routes semantic roles (text, text-muted, decorative, surface-*,
  semantic-*) to raw colors. Unblocks text-accent vs decorative-accent
  distinction that was needed for light palettes.
- **Motion token block.** New `[motion]` section in `brand.toml` with
  duration (instant/fast/normal/slow/reveal) and easing tokens. Consumed
  by kinetic-typography, interactive, and video channels.
- **`muriel/examples/gallery/`** — 7 worked examples mapping shipped
  figures to muriel channels, each with a thumbnail and a live-post link.
- **`muriel/examples/logos/`** — colophon hero mark (still + animated)
  reinterpreting Cooper's mitp colophon for "muriel."
- **ascii-charts fold.** `chart.py`, `typeset.py`, `gen_og_batch.py`,
  `docs/PERMUTE.md`, and `templates/` moved into muriel. Former
  ascii-charts repo now redundant.
- **`muriel.dimensions`** — 34 named size presets, 17 device footprints,
  5 paper sizes, `figsize_for()` helper for 7 academic venues.
- **`muriel.capture`** — Playwright responsive viewport-sweep capture.
- **`muriel.styleguide`** — `brand.toml` loader with contrast audit, CSS
  variable derivation, matplotlib rcparams derivation, ownership rules.
- **`muriel.stats`** — APA-style reporting helpers enforcing
  detection-limit framing for nulls, proper minus-sign typography, and
  leading-zero stripping.
- **`muriel.contrast`** — WCAG contrast audit module + CLI with exit
  codes for CI use. Enforces muriel's 8:1 text rule.

### Changed
- Python package renamed `render_assets` → `muriel`. A deprecation
  shim at `render_assets/__init__.py` re-exports from muriel with a
  `DeprecationWarning`; existing notebooks continue to work for one
  release cycle.
- Skill directory renamed `~/.claude/skills/render/` → `~/.claude/skills/muriel/`.
- `SKILL.md` frontmatter `name: render` → `name: muriel`.
- All `~/Documents/dev/render/` paths in docs and CLI help text updated
  to `~/Documents/dev/muriel/`.

### Removed
- Personal research artifacts from the public repo. `psychodeli-brand.toml`
  and word-fingerprints SVG fixtures moved to a private sidecar skill
  (`muriel-personal`) and replaced with synthetic `example-brand.toml` /
  `example-palette.svg` fixtures that exercise the same code paths.

### Deprecated
- `render_assets` Python import path. Will be removed in 0.7.0. Update
  imports to `from muriel import ...` when convenient.
