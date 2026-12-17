// Cross-language parity helper for tests/test_geo.py: reads a grid spec as
// JSON on stdin ({ grid, levels, eps, p }), runs every geo_layers.mjs layer on
// it, and prints the results as JSON. Data is passed as Float64 so the check
// compares algorithms, not Float32 rounding. NaN travels as null.
import { makeGrid } from '../muriel/geo.mjs';
import { slope, aspect, contours, fillDepressions, flowAccumulation } from '../muriel/geo_layers.mjs';

let input = '';
for await (const chunk of process.stdin) input += chunk;
const spec = JSON.parse(input);
const grid = makeGrid({ ...spec.grid, data: Float64Array.from(spec.grid.data, (v) => (v === null ? NaN : v)) });
const plain = (a) => Array.from(a, (v) => (Number.isFinite(v) ? v : null));
const filled = fillDepressions(grid, { eps: spec.eps });
process.stdout.write(JSON.stringify({
  slope: plain(slope(grid).data),
  aspect: plain(aspect(grid).data),
  contours: contours(grid, spec.levels),
  filled: plain(filled.grid.data),
  raised: filled.raised,
  d8: plain(flowAccumulation(filled.grid).data),
  mfd: plain(flowAccumulation(filled.grid, { method: 'mfd', p: spec.p }).data),
}));
