"""
muriel — multi-channel visual production toolkit, Python side.

Eight modules, pulled out of the channel subfiles so notebooks and CI
checks can import them instead of copy-pasting.

  - matplotlibrc_dark  — OLED cream on near-black (default palette)
  - matplotlibrc_light — warm editorial palette (matches F explainer)
  - stats              — APA-style effect size / CI / phrasing helpers
  - contrast           — WCAG contrast audit (module + CLI). Accepts
                         hex, rgb(), named colors, and oklch().
  - oklch              — OKLCH / OKLab parse + convert + gamut check /
                         chroma clamp (module + CLI)
  - dimensions         — common screen-size footprints (Size / Device /
                         PaperSize, social cards, video, viewports,
                         academic figsize helper, dotted-name registry)
  - capture            — Playwright viewport-sweep screenshot helper
                         (module + CLI, optional Playwright dependency)
  - styleguide         — brand style guide schema and TOML loader with
                         rule enforcement, contrast auditing, CSS +
                         matplotlibrc derivation (module + CLI)
  - collection         — build and validate Wunderkammer collection
                         documents from a folder of images or a CSV
                         (module + CLI)
  - geo                — map and terrain frames (WGS84 metres per
                         degree, rotated local frames), grids with
                         explicit nodata / edge / provenance rules,
                         hillshade. Pure stdlib;
                         geo.mjs beside it is the JS half
  - geo_heightfield    — muriel.heightfield/2: raw Int16 / Uint16 /
                         Uint8 rasters, linear or square transfer,
                         bands, all described by a JSON header (JS twin:
                         geo_heightfield.mjs)
  - geo_layers         — slope, aspect, stitched contour lines,
                         priority-flood depression fill, D8 / MFD flow
                         accumulation over a geo Grid (JS twin:
                         geo_layers.mjs)

Usage
-----

Apply a matplotlib palette on import (side-effect):

    from muriel import matplotlibrc_dark   # OLED cream on near-black
    # or
    from muriel import matplotlibrc_light  # warm editorial (F explainer)

Or scope a palette to a single figure:

    import matplotlib.pyplot as plt
    from muriel.matplotlibrc_dark import PARAMS
    with plt.rc_context(PARAMS):
        fig, ax = plt.subplots()
        ax.plot(...)
        fig.savefig('scoped.pdf')

Statistical reporting helpers:

    from muriel.stats import (
        format_comparison, format_null, format_correlation,
        format_auc, format_chi2, format_exploratory,
        cohens_d, cohens_d_paired, fisher_ci,
        apa_number, format_p, format_ci,
    )

Contrast auditing:

    from muriel.contrast import (
        contrast_ratio, check_text_pair, audit_svg, RENDER_8,
    )
    contrast_ratio("#e6e4d2", "#0a0a0f")     # → 15.42
    contrast_ratio("oklch(92% 0.02 95)", "#0a0a0f")  # oklch() accepted
    audit_svg("examples/example-palette.svg")  # prints an audit table

Or from the command line:

    python -m muriel.contrast examples/*.svg
    python -m muriel.contrast file.svg --required 4.5 --background '#fff'

OKLCH / OKLab conversion + gamut:

    from muriel.oklch import (
        rgb_to_oklch, oklch_to_rgb, parse_oklch, format_oklch,
        in_srgb_gamut, clamp_to_srgb, Oklch,
    )
    rgb_to_oklch((230, 228, 210))            # → Oklch(L=0.906, …)
    parse_oklch("oklch(62% 0.15 258)")       # → Oklch(L=0.62, …)
    clamp_to_srgb(Oklch(0.7, 0.3, 30))       # in-gamut chroma-clamped

Or from the command line:

    python -m muriel.oklch "#e6e4d2"
    python -m muriel.oklch "oklch(70% 0.30 30)" --clamp

Dimension lookups and academic figsize helpers:

    from muriel.dimensions import (
        TWITTER_INSTREAM, OG_CARD, VIDEO_1080P, A4,
        figsize_for, lookup, device, Size,
    )
    TWITTER_INSTREAM               # → Size(1600, 900)
    OG_CARD.aspect_label           # → '1.91:1'
    OG_CARD.scale(2)               # → Size(2400, 1260)  (retina upload)
    A4.px_300dpi                   # → Size(2481, 3507)
    figsize_for('chi', columns=1)  # → (3.33, 2.0)
    device('iphone-15-pro').css    # → Size(393, 852)
    lookup('twitter.instream')     # → Size(1600, 900)

Or from the command line (prints the full registry + devices + paper):

    python -m muriel.dimensions

Responsive viewport-sweep screenshot capture:

    from muriel.capture import capture_responsive
    paths = capture_responsive(
        url="https://example.com/",
        output_dir="captures/",
    )
    # → four PNGs named by slug + tier + dimensions

Or from the command line:

    python -m muriel.capture https://example.com
    python -m muriel.capture https://example.com --tiers mobile tablet laptop desktop
    python -m muriel.capture https://example.com --dir captures/ --dark --selector main

Requires Playwright (optional install). Module imports cleanly without
it; capture_responsive() raises ImportError with install instructions
on first call.

Brand style guides:

    from muriel.styleguide import load_styleguide, RuleViolation

    sg = load_styleguide("examples/example-brand.toml")
    sg.colors.accent                  # → '#d2b06a'
    sg.audit_contrast(required=8.0)   # → per-role WCAG audit
    sg.to_matplotlibrc()              # → dict for mpl.rcParams.update()
    sg.to_css_vars(prefix="--brand-") # → :root custom-property block
    sg.rules.check("regenerate-wordmark")  # → raises RuleViolation

Or from the command line:

    python -m muriel.styleguide examples/example-brand.toml
    python -m muriel.styleguide brand.toml --css --css-prefix '--mg-'
    python -m muriel.styleguide brand.toml --contrast --required 8.0

Wunderkammer collection documents (folder or CSV in, checked JSON out):

    from muriel.collection import build, validate, format_problems
    doc = build("photos/", title="Trip", group="captured")
    problems = validate(doc)        # [] when the wall will load it
    if problems:
        print(format_problems(problems))

Or from the command line:

    python -m muriel.collection build albums.csv --out collection.json --group decade
    python -m muriel.collection validate collection.json   # exit 0 / 1 / 2

Bbox-aware annotation placement:

    from muriel.layout import place_label, Anchor, BBox, sample_polyline

    obstacles = sample_polyline(curve_points, n=200)
    p = place_label(
        "v̄ = mean approach velocity", font_size=13,
        candidates=[Anchor(240, 80, "middle"), Anchor(120, 150, "start")],
        obstacles=obstacles, plot_bbox=BBox(60, 20, 480, 300),
    )
    p.zone          # 'in-plot' | 'left-margin' | 'right-margin' | 'caption'
    p.svg_text(...) # ready-to-drop <text> element — no halo, no shrink

Returns the first collision-free candidate; falls back to
safe-by-construction zones (margin, caption) when every in-plot anchor
collides, and logs every rejection. Or from the command line:

    python -m muriel.layout --demo
    python -m muriel.layout --selftest

TeX → SVG (MathJax v3, Node bridge):

    from muriel.math import inline, display
    m = inline(r"d_{\\min}", font_size_px=13)
    m.svg            # self-contained <svg>, glyphs inlined as <path>
    m.bbox           # BBox(0, 0, w, h) in CSS px — drop into place_label
    m.svg_at(120, 80)

Cached at ~/.cache/muriel/math/. Requires Node + ``npm install`` in
``muriel/math/``. From the command line:

    python -m muriel.math --selftest
    python -m muriel.math 'E = mc^2' --display

Mermaid → SVG / ASCII (beautiful-mermaid, Node bridge):

    from muriel.diagrams import render, render_ascii
    d = render("graph TD\\nA[Start] --> B[End]", theme="tokyo-night")
    d.svg            # self-contained <svg>, no DOM round-trip
    d.bbox           # BBox(0, 0, w, h) — drop into place_label
    d.svg_at(120, 80)

    text = render_ascii("graph LR; A --> B --> C")
    print(text)

Cached at ~/.cache/muriel/diagrams/. Requires Node + ``npm install`` in
``muriel/diagrams/``. From the command line:

    python -m muriel.diagrams --selftest
    python -m muriel.diagrams 'graph TD; A --> B' --theme zinc-dark
    python -m muriel.diagrams 'graph LR; A --> B' --ascii

Five canonical style archetypes — compose with channels:

    from muriel.archetypes import get, ARCHETYPES
    a = get("swiss")
    a.typography      # 'neutral_sans'
    a.palette         # 'monochrome_one_accent'
    a.serves_channels # ('science', 'web', 'svg', 'infographic', ...)

The five: ``minimalist_monochrome`` / ``bauhaus`` / ``luxury_editorial``
/ ``terminal_cli`` / ``swiss``. From the command line:

    python -m muriel.archetypes           # print catalog
    python -m muriel.archetypes swiss     # detail one

Motion policy (forced binary — utility or cinematic, nothing in between):

    from muriel.motion import validate_duration, UTILITY_MS, CINEMATIC_MS
    validate_duration(80)     # OK — utility (≤ 100ms, snappy)
    validate_duration(2000)   # OK — cinematic (≥ 1500ms, narrative)
    validate_duration(300)    # raises MotionPolicyError — uncanny zone

    python -m muriel.motion              # print the policy
    python -m muriel.motion 250          # classify a candidate

See the module docstrings for the full APIs.
"""

from ._version import get_version as _get_version

__version__ = _get_version()
__all__ = [
    "matplotlibrc_dark",
    "matplotlibrc_light",
    "stats",
    "contrast",
    "oklch",
    "dimensions",
    "capture",
    "styleguide",
    "collection",
    "layout",
    "math",
    "diagrams",
    "archetypes",
    "motion",
    "palettes",
    "provenance",
    "geo",
    "geo_layers",
    "geo_heightfield",
]
