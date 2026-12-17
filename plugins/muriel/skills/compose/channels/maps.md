---
summary: "Draw maps and terrain from measured grids: frames, DEMs, hillshade, contours, slope, flow, ridgemaps and stored heightfields, with nodata and provenance shown."
read_when:
  - "Drawing a map, terrain, elevation model (DEM), bathymetry or a contour/topographic figure"
  - "Turning a heightfield or other gridded scalar field into hillshade, contour lines, slope, aspect or drainage"
  - "Converting latitude and longitude to metres, or placing a local frame along a coast, river or route"
  - "Storing or loading a raster grid for a browser viewer (muriel.heightfield)"
channel: maps
status: partial-mvp
requires:
  brand: optional
  audience: required
  reads:
    - muriel.geo
    - muriel.geo_layers
    - muriel.geo_heightfield
    - muriel.spatial
output:
  kinds: [svg, png, html, js]
  registers: [paper, blog, editorial, interactive]
peer_channels:
  - spatial
  - science
  - svg
  - heatmaps
---

# Maps — terrain, grids and the places they describe

Part of the [muriel](../SKILL.md) skill. Related: [channels/spatial.md](spatial.md) for perspective scaffolds and the ridgemap emitter, [channels/science.md](science.md) for an axis-labelled figure of the same field, [channels/heatmaps.md](heatmaps.md) for density that is not a surface.

A map makes a claim about a real place, so it carries two duties a decorative field does not: **say where the numbers came from** and **show where there are none**. Everything below is zero-dependency Python with a JavaScript twin held to the same fixtures, so a pipeline and the browser viewer it feeds compute the same thing.

## The three modules

| Module | Python / JS | What it owns |
|---|---|---|
| `muriel.geo` | `geo.py` / `geo.mjs` | WGS84 metres per degree (`metres_per_degree` / `metresPerDegree`), great-circle distance, local `Frame`s, `fit_projection`, `nice_scale_length`, polyline measure (`point_at`, `slice_line`, `snap_to_line`, `simplify`), and `Grid` with its sampler, `gradient` and `hillshade` |
| `muriel.geo_layers` | `geo_layers.py` / `geo_layers.mjs` | `slope` (degrees), `aspect` (compass bearing downhill, NaN on flats), `contours` and `contour_levels`, `fill_depressions`, `flow_accumulation` (D8 or MFD) |
| `muriel.geo_heightfield` | `geo_heightfield.py` / `geo_heightfield.mjs` | `muriel.heightfield/2`: raw Int16 / Uint16 / Uint8 samples plus a JSON header (scale, offset, transfer, nodata, bands, axes, the grid fields), so no reader hardcodes a divisor |

## A `Grid` states what it is

```python
from muriel.geo import Grid
from muriel.geo_layers import contours, contour_levels, slope

dem = Grid(nx=nx, ny=ny, data=values,                     # row 0 = north, NaN = nodata
           transform={"x0": x0, "y0": y0, "dx": 30, "dy": 30},
           registration="point",                          # x0, y0 is sample (0, 0); "area" = its cell's corner
           crs="EPSG:32610", unit="m", datum="EGM2008",
           provenance="measured", source="Copernicus DEM GLO-30")
lines = contours(dem, contour_levels(dem, 50))            # stitched polylines in grid (col, row) coordinates
```

- **Registration is not optional knowledge.** GDAL's PixelIsArea and PixelIsPoint differ by half a cell. glacier-futures' bundles are point-registered; a GeoTIFF is area unless its `AREA_OR_POINT` tag says Point. Read it off the source and set it.
- **NaN is nodata, everywhere.** `sample` takes `edge` (`nan` | `clamp`) and `nodata` (`propagate` | `renormalize`); hillshade, slope and aspect stay NaN at holes; contours end at a hole instead of tracing a false 0 m shore. Never fill a void with 0 to make a renderer happy: that draws a cliff the ground does not have.
- **Provenance travels with the grid:** `measured` (a survey, a DEM), `inferred` (a model inversion, an interpolation, a filled depression; `fill_depressions` sets it when it changes a value), `generated` (procedural). A figure that mixes them must show which is which.
- **Metres per degree depend on latitude.** One WGS84 scale per frame; a 0.5% mismatch between two exporters (110,574 vs 111,132 m/° north) moved a published surf-break essay's numbers. Use `metres_per_degree(lat)` once and record it in the frame.

## Projections of one field

A scalar field has several honest drawings; pick the one that answers the reader's question, and keep one extractor under all of them.

| Reader's question | Drawing | Build it from |
|---|---|---|
| What is the shape of the land? | hillshade (azimuth 315°, altitude 45° by default) | `geo.hillshade` |
| How high is that point? | labelled contour lines, a stated interval | `geo_layers.contours` + `contour_levels` |
| Where is it steep, which way does it face? | slope or aspect classes | `geo_layers.slope`, `aspect` |
| Where does water go? | drainage from filled terrain | `fill_depressions` then `flow_accumulation` |
| What is the overall relief, as one image? | stacked ridgelines | `spatial.ridgemap(grid, canvas)` |

`ridgemap` accepts a `Grid` directly (north row on top) and breaks each ridge at nodata, so a void reads as a gap rather than a line through it. The queued ridgemap projections reuse these layers instead of adding extractors: filled elevation bands from `contours`, hachures from `slope` and `aspect`, shaded relief from `hillshade`.

## Rules for the figure

- **State the interval, the datum and the vertical exaggeration** wherever contours, a section or shaded relief appear. "×2 height" in a label is a claim; leave it out and the reader assumes ×1.
- **Scale bar from `nice_scale_length`**, never a hand-picked number; in a local frame the bar is true only near the frame's origin, so say so on anything wider than a few tens of kilometres.
- **North or heading is visible** when the frame is rotated (`Frame.heading` ≠ 0). A coast-aligned frame drawn without it reads as north-up.
- **Attribution comes from `Grid.source`** and each layer's licence, one row per layer in a sources disclosure, not a citation paragraph under the map.
- **Modelled is labelled.** An `inferred` or `generated` surface beside a `measured` one gets a visible distinction (legend entry, line style or caption), and a projection of the future says it is a projection, with its scenario and spread.
- Text on maps keeps the skill's floors: 8:1 contrast measured against the terrain it sits on (a label over hillshade crosses both lit and shaded ground), no opacity-weakened labels.

## Storing grids for a viewer

Write raw little-endian samples and a `muriel.heightfield/2` header beside them; the browser decodes through `geo_heightfield.mjs` with the same header. `decodeTable` returns the 256- or 65,536-entry lookup a viewer keeps next to the raw bytes. glacier-futures' bundles (`pipeline/heightfields.py`) are the reference adoption: four files per glacier, including a `square`-coded Uint8 ice stack with scenario × year bands, re-encoding byte-identically.

## Not built yet

These are queued in [`TODO.md`](../../../../../TODO.md) under `muriel.geo` phase 2; reach past muriel until they land.

- **Fetching data**: an ArcGIS ImageServer client (NOAA NCEI, USGS 3DEP) with a cache and a receipt.
- **Label placement**: contour labels, place names and leader lines; oriented contours (uphill on the right) for label direction.
- **Globe-scale projections**: use d3-geo (ISC) for polar, conic or world maps; `muriel.geo` frames are local tangent planes.
- **Tiled base maps**: MapLibre GL (BSD-3) when the reader needs to pan a real base map; it is a viewer, not a design decision.
- **Depression breaching** (`breachDepressions`) and `isobath(d)` for bathymetry break lines.
