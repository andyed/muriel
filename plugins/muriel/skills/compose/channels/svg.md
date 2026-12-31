---
channel: svg
status: active
requires:
  brand: optional
  audience: optional
  reads:
    - muriel.contrast
    - muriel.dimensions
    - muriel.oklch
output:
  kinds: [svg]
  registers: [paper, blog, social, editorial, presentation]
peer_channels:
  - diagrams
  - gaze
  - heatmaps
  - science
  - infographics
---

# SVG — Vector Channel

Photoshop can't generate vectors from data. SVG can — and the output diffs in git, scales infinitely, embeds in HTML and LaTeX, and inherits CSS theming from marginalia (`--mg-*` carries through to `<svg>` children).

Part of the [muriel](../SKILL.md) skill — see the top-level index for mission, universal rules, and channel map.

## When to use
- Paper figures (round-trip with LaTeX)
- Diagrams generated from data (gaze ribbons, F-pattern overlays, OSEC phase bands)
- Icons and wordmarks that need exact scaling
- Anything embedded in a marginalia HTML page that should re-theme on light/dark switch
- Statistical plots when matplotlib's SVG export is ugly

Start a named diagram form (2×2, cycle, layer stack, swimlane, DAG, …) in [`diagrams.md`](diagrams.md); its provider table says whether the form is drawn by a native generator, Mermaid, or ECharts.

## Tooling
- **Hand-rolled `<svg>` strings** — zero deps. Fine under 200 lines.
- **`svgwrite`** or **`drawsvg`** (Python) — fluent API for procedural generation.
- **`mermaid-cli`** (`mmdc`) — flowcharts from text → SVG.
- **Excalidraw export** — manual diagrams. Always `roughness: 0`, `fontFamily: 2` (Helvetica), `fillStyle: "solid"` (per past feedback — the hand-drawn aesthetic reads as fake). For Claude-driven editing of Excalidraw diagrams (create/move/align/distribute shapes in a live canvas), pair with [yctimlin/mcp_excalidraw](https://github.com/yctimlin/mcp_excalidraw) (MIT MCP server, 26 tools over a localhost canvas). muriel generates the `.excalidraw` file deterministically; mcp_excalidraw is the refinement loop.
- **`cairosvg`** or **`rsvg-convert`** (homebrew) — SVG → PNG/PDF when stores reject vectors. Use full TTF font paths, same rule as Pillow.

## Patterns
- **Use `viewBox`, not fixed `width`/`height`.** Scales without re-export.
- **CSS custom properties for theming** — share the `--mg-*` prefix with marginalia so SVGs inherit the host page palette:
  ```svg
  <svg viewBox="0 0 400 200" role="img">
    <title>Phase decomposition</title>
    <desc>Survey phase (0-2s) followed by evaluate phase (2-8s).</desc>
    <style>
      .axis { stroke: var(--mg-fg, #e6e4d2); stroke-width: 2; }
      .data { fill: var(--mg-accent, #ff7); }
    </style>
    <line class="axis" x1="20" y1="180" x2="380" y2="180"/>
    <rect class="data" x="20" y="100" width="80" height="80"/>
  </svg>
  ```
- **`<title>` and `<desc>`** are accessibility-required for paper figures.
- **`<text>` elements respect 8:1 contrast** — same WCAG check applies.
- **Embed fonts via `<defs>` + `@font-face`** if the SVG must render outside its host page.

## Recipes
- **Gaze ribbons** — line through fixation points, stroke-width = duration in ms / 10
- **F-pattern overlay** — colored bands over a SERP screenshot showing survey + evaluate phases (per the F-pattern decomposition work)
- **OSEC phase diagram** — multi-band horizontal timeline from a gaze sequence
- **Wordmark generation** — a branded wordmark border at any size from one source (but defer to acme-brand-guide for actual asset generation)

### Overlapping outlines

Use this when an outlined logo, icon or illustration has one shape passing
behind another and a painted patch would show on a different background. Mask
the rear shape with the front one. The background then stays transparent, and
the pieces can move later without a redraw.

```svg
<svg viewBox="0 0 240 160" role="img" fill="none" stroke="#e6e4d2" stroke-width="8">
  <title>Two rings, the left one behind</title>
  <defs>
    <mask id="behind-front" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="160">
      <rect width="240" height="160" fill="#fff" stroke="none"/>
      <!-- Front shape: filled, stroke 8 - 2 x 0.5 so the rear line tucks under it. -->
      <circle cx="150" cy="80" r="48" fill="#000" stroke="#000" stroke-width="7"/>
    </mask>
  </defs>
  <g mask="url(#behind-front)">
    <circle cx="90" cy="80" r="48"/>
  </g>
  <circle cx="150" cy="80" r="48"/>
</svg>
```

1. **Keep the rear shape whole.** Draw its hidden edge as the real continuation
   of the curve. Extend an open line along its tangent until its square end is
   fully under the front stroke.
2. **Cut with the front shape's painted area.** That means its interior plus its
   stroke, even when the front shape has no fill. Leave real holes and slots
   white in the mask. When several shapes sit in front, put each one in the mask.
3. **Set the join with the mask's stroke width.** For front stroke `w`, use
   `w - 2u` to tuck the rear line under by `u`, or `w + 2g` to leave an even gap
   of `g`. Start with `u` near half a pixel at delivery size. Shifting the
   cut-out sideways makes a gap that is wide on one side and closed on the other.
   A widened stroke opens the gap everywhere, so where the source has both
   gaps and touching joins, build an offset path that tapers to zero at the joins.
   A translucent front stroke lets the tuck show, so use `w` there.
4. **Use `maskUnits="userSpaceOnUse"` with explicit bounds.** The default region
   follows the bounding box, which ignores stroke width. A horizontal or
   vertical line has a box with no area, so Chrome drops the line entirely.
   `rsvg-convert` still draws it, so check in a browser too.
5. **Move the shape inside the mask.** Keep `mask` on an outer group and put the
   transform on an inner one. If the front shape moves, give its copy in the
   mask the same transform. Follow [motion craft](../references/motion-craft.md)
   for timing and reduced motion.

Check the result on a light and a dark background. Enlarge every join and look
for a pale hairline, a notch, a line that stops in mid-air, or a corner poking
through. When matching existing artwork, render both at the same size and
inspect the difference: only thin antialiasing along the joins should remain.
For motion, step through exported frames as well as the resting pose.

### Layered wave fields

Use `muriel.patterns.wavefield()` when smooth contours carry one of two explicit
jobs: seeded visual structure, or caller-supplied normalized data. Keep those
jobs named. A generated divider is not evidence; a semantic signal must retain
its scale and source.

```python
from muriel.layout import BBox
from muriel.patterns import wavefield

# Reproducible visual structure.
decorative = wavefield(
    BBox(0, 0, 1200, 240), layers=3, samples=18, seed=23
)
open("divider.svg", "w").write(decorative.svg())

# Meaningful geometry: values must already be normalized to [-1, 1].
signal = wavefield(
    BBox(0, 0, 1200, 420),
    series=((-0.7, -0.2, 0.4, 0.9, 0.3, -0.4),),
    amplitude=110,
)
open("signal.svg", "w").write(signal.svg(
    title="Normalized phase signal",
    desc="One normalized series; positive values rise above baseline.",
))
```

The returned `WaveField.layers` expose normalized values, points, baselines,
open `curve_d`, and bottom-closed `area_d` paths for annotation or composition.
Same seed and parameters produce byte-identical geometry. Examples:
[`examples/wavefield/`](../examples/wavefield/README.md).

## Conversion
- **SVG → PNG:** `cairosvg input.svg -o out.png -W 1280 -H 720` or `rsvg-convert -w 1280 input.svg > out.png`
- **SVG → PNG for an audit:** `python -m muriel.rasterize input.svg -o out.png` uses cairosvg where it imports, else ImageMagick (`magick`), which renders on Windows with no Cairo library. On that rung it pins each font stack to the first installed family and each 500/600 weight to its named face (librsvg would otherwise fall back to a generic Sans and round 600 to Bold), and it flags `<image>` elements, which ImageMagick's librsvg drops.
- **SVG → PDF:** `cairosvg input.svg -o out.pdf` (for paper inclusion)
- **HTML → SVG snapshot:** Playwright `page.locator('svg').screenshot()` for live-rendered figures — see [channels/web.md](web.md) for the static capture pipeline.

## Anti-patterns

- **Don't hardcode `fill="#hex"` on text.** Use CSS classes + `<style>` so a theme switch re-paints the whole diagram.
- **Don't ship SMIL animations without a CSS fallback.** Browser support has diverged since Firefox 2015.
- **Don't rely on `<tspan>` alone for multi-line text.** Measure bbox, fall back to multiple `<text>` elements if layout matters.
- **Don't nest `<g>` beyond two levels without a reason you can state in one sentence.**
- **Don't hide an overlap with a background-coloured patch.** It shows as soon as the background changes. Mask the rear shape; see [Overlapping outlines](#overlapping-outlines).
- **Don't describe generated waves as data.** Use `series=` for semantic contours and preserve the caller's normalized scale.
