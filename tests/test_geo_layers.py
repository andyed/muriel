"""muriel.geo_layers against tests/fixtures/geo-layers-parity.json, plus a
cross-language check against geo_layers.mjs when Node is available."""

import json
import math
import shutil
import subprocess
from pathlib import Path

import pytest

from muriel.geo import Grid
from muriel.geo_layers import aspect, contour_levels, contours, fill_depressions, flow_accumulation, slope

HERE = Path(__file__).parent
FX = json.loads((HERE / "fixtures" / "geo-layers-parity.json").read_text())
TOL = FX["tolerance"]


def grid_of(spec, **over):
    s = dict(spec, **over)
    s["data"] = [math.nan if v is None else v for v in s["data"]]
    return Grid(**s)


def close(a, b, msg=""):
    if b is None:
        assert a is None or math.isnan(a), f"{msg}: expected NaN, got {a}"
    else:
        assert abs(a - b) <= TOL, f"{msg}: expected {b}, got {a}"


def test_slope_aspect():
    for c in FX["slope_aspect"]:
        g = grid_of(c["grid"])
        close(slope(g).data[4], c["slope"], c["why"])
        close(aspect(g).data[4], c["aspect"], c["why"])
    holed = grid_of(FX["slope_aspect"][0]["grid"], data=[0, 1, 2, 0, None, 2, 0, 1, 2])
    assert math.isnan(slope(holed).data[4]) and math.isnan(aspect(holed).data[4])


def test_contours():
    for c in FX["contours"]:
        [res] = contours(grid_of(c["grid"]), c["level"])
        assert len(res["lines"]) == len(c["lines"]), c["why"]
        for got, want in zip(res["lines"], c["lines"]):
            assert got["closed"] == want["closed"], c["why"]
            assert len(got["points"]) == len(want["points"]), c["why"]
            for p, q in zip(got["points"], want["points"]):
                close(p[0], q[0], c["why"])
                close(p[1], q[1], c["why"])
    with pytest.raises(ValueError):
        contours(grid_of(FX["contours"][0]["grid"]), math.nan)


def test_contour_levels():
    g = grid_of(FX["fill"]["grid"])
    assert contour_levels(g, 4) == [4, 8]
    assert contour_levels(g, 4, base=2) == [2, 6, 10]


def test_fill():
    g = grid_of(FX["fill"]["grid"])
    filled, raised = fill_depressions(g)
    assert raised == FX["fill"]["raised"]
    for got, want in zip(filled.data, FX["fill"]["expect"]):
        close(got, want)
    assert filled.provenance == "inferred" and g.provenance == "measured"
    sloped, _ = fill_depressions(g, eps=1e-3)
    assert all(sloped.data[i] > 8 for i in (6, 7, 8, 11, 12, 13, 16, 17, 18))
    assert sloped.data[7] < sloped.data[17]
    holed = grid_of(FX["fill"]["grid"], data=[None if i == 13 else v for i, v in enumerate(FX["fill"]["grid"]["data"])])
    close(fill_depressions(holed)[0].data[12], 2)


def test_flow():
    g = grid_of(FX["flow"]["grid"])
    for got, want in zip(flow_accumulation(g).data, FX["flow"]["d8"]):
        close(got, want)
    for p in (1.1, 4):
        m = flow_accumulation(g, method="mfd", p=p).data
        close(m[0] + m[3] + m[6], FX["flow"]["total"])
    assert flow_accumulation(g, source=[2] * 9).data[0] == 6
    with pytest.raises(ValueError):
        flow_accumulation(g, method="dinf")


def _terrain(nx=17, ny=13):
    """Deterministic rough terrain with pits, a ridge, a saddle and two holes."""
    data = []
    for r in range(ny):
        for c in range(nx):
            z = 40 + 12 * math.sin(c * 0.7) * math.cos(r * 0.55) + 0.8 * c - 0.5 * r + 3 * math.sin(c * r * 0.3)
            data.append(round(z, 3))
    data[5 * nx + 7] = None
    data[9 * nx + 12] = None
    return {"nx": nx, "ny": ny, "transform": {"x0": 100.0, "y0": 500.0, "dx": 10.0, "dy": 12.5}, "data": data}


@pytest.mark.skipif(shutil.which("node") is None, reason="node not installed")
def test_matches_javascript():
    spec = {"grid": _terrain(), "levels": [30, 40, 50], "eps": 1e-3, "p": 1.1}
    run = subprocess.run(["node", str(HERE / "geo_layers_dump.mjs")], input=json.dumps(spec),
                         capture_output=True, text=True, timeout=60, check=True)
    js = json.loads(run.stdout)
    g = grid_of(spec["grid"])
    filled, raised = fill_depressions(g, eps=spec["eps"])
    py = {
        "slope": slope(g).data, "aspect": aspect(g).data, "filled": filled.data,
        "d8": flow_accumulation(filled).data, "mfd": flow_accumulation(filled, method="mfd", p=spec["p"]).data,
    }
    assert raised == js["raised"] and raised > 0, "terrain should have pits to fill"
    for name, arr in py.items():
        for i, (a, b) in enumerate(zip(arr, js[name])):
            close(a, b, f"{name}[{i}]")
    cs = contours(g, spec["levels"])
    assert sum(len(c["lines"]) for c in cs) > 0
    for mine, theirs in zip(cs, js["contours"]):
        assert len(mine["lines"]) == len(theirs["lines"])
        for a, b in zip(mine["lines"], theirs["lines"]):
            assert a["closed"] == b["closed"] and len(a["points"]) == len(b["points"])
            for p, q in zip(a["points"], b["points"]):
                close(p[0], q[0])
                close(p[1], q[1])
