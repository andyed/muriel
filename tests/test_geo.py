"""muriel.geo against tests/fixtures/geo-parity.json (shared with tests/geo.test.mjs)."""

import json
import math
from pathlib import Path

import pytest

from muriel import geo

FX = json.loads((Path(__file__).parent / "fixtures" / "geo-parity.json").read_text())


def nan_of(seq):
    return [math.nan if v is None else v for v in seq]


def close(a, b, tol, msg=""):
    if b is None:
        assert math.isnan(a), f"{msg}: expected NaN, got {a}"
    else:
        assert abs(a - b) <= tol, f"{msg}: expected {b}, got {a} (tol {tol})"


def grid_of(spec, **over):
    s = dict(spec, **over)
    s["data"] = nan_of(s["data"])
    return geo.Grid(**s)


def test_metres_per_degree_matches_pyproj_references():
    tol = FX["metresPerDegree"]["tolerance_m"]
    for model in ("wgs84", "sphere"):
        for r in FX["metresPerDegree"][model]:
            k = geo.metres_per_degree(r["lat"], model)
            close(k["lat"], r["lat_m"], tol, f"{model} lat at {r['lat']}")
            close(k["lon"], r["lon_m"], tol, f"{model} lon at {r['lat']}")
    with pytest.raises(ValueError):
        geo.metres_per_degree(math.nan)
    with pytest.raises(ValueError):
        geo.metres_per_degree(0, "clarke1866")


def test_lon_delta():
    for r in FX["lonDelta"]:
        assert geo.lon_delta(r["a"], r["b"]) == r["d"]


def test_frames_match_fixture_and_round_trip():
    tol = FX["frames"]["tolerance_m"]
    for c in FX["frames"]["cases"]:
        f = geo.Frame.from_json(c["frame"])
        got = f.local_to_frame(c["local"])
        close(got[0], c["expect"][0], tol, f"{c['frame']} across")
        close(got[1], c["expect"][1], tol, f"{c['frame']} forward")
        back = f.frame_to_local(got)
        close(back[0], c["local"][0], tol)
        close(back[1], c["local"][1], tol)


def test_frame_lonlat_and_json_round_trip():
    f = geo.Frame(origin=(-122.0258, 36.9517), heading=215, anchor=(12, -7))
    p = (-122.0101, 36.9602)
    back = f.from_frame(f.to_frame(p))
    close(back[0], p[0], 1e-12)
    close(back[1], p[1], 1e-12)
    g = geo.Frame.from_json(json.loads(json.dumps(f.to_json())))
    assert g.to_frame(p) == f.to_frame(p)
    with pytest.raises(ValueError):
        geo.Frame(origin=(math.nan, 0))


def test_grid_sample_rules():
    g = grid_of(FX["grid"]["spec"])
    tol = FX["grid"]["tolerance"]
    for s in FX["grid"]["samples"]:
        close(g.sample(*s["xy"], **s.get("opts", {})), s["expect"], tol, s["why"])
    pr = FX["grid"]["point_registration"]
    p = grid_of(pr["spec"])
    for s in pr["samples"]:
        close(p.sample(*s["xy"]), s["expect"], tol)
    c, r = g.index(12, 17)
    assert g.coord(c, r) == pytest.approx((12, 17))
    with pytest.raises(ValueError):
        g.sample(5, 5, edge="wrap")
    with pytest.raises(ValueError):
        grid_of(FX["grid"]["spec"], data=[1, 2])
    with pytest.raises(ValueError):
        grid_of(FX["grid"]["spec"], provenance="guessed")


def test_hillshade_plane_flat_and_holes():
    h = FX["hillshade"]
    plane = grid_of(h["plane"])
    for c in h["cases"]:
        for v in geo.hillshade(plane, azimuth=c["azimuth"], altitude=c["altitude"]):
            close(v, c["expect"], h["tolerance"], f"az {c['azimuth']}")
    flat = grid_of(h["plane"], data=[5] * 9)
    for v in geo.hillshade(flat, azimuth=123):
        close(v, h["flat_expect"], h["tolerance"])
    holed = grid_of(h["plane"], data=[0, 1, 2, 0, None, 2, 0, 1, 2])
    out = geo.hillshade(holed, azimuth=270, altitude=45)
    assert math.isnan(out[4])
    for i in (0, 2, 6, 8):  # corners keep a valid neighbour on both axes
        close(out[i], 1, h["tolerance"], f"corner {i}")
    for i in (1, 3, 5, 7):  # only the hole and the outside on one axis: no gradient
        assert math.isnan(out[i])


def test_heightfield_bytes_and_round_trip():
    h = FX["heightfield"]
    g = grid_of(h["spec"])
    header, data = geo.encode_heightfield(g, scale=h["scale"], offset=h["offset"])
    assert data.hex() == h["hex"]
    back = geo.decode_heightfield(json.loads(json.dumps(header)), data)
    assert back.datum == "NAVD88"
    for got, want in zip(back.data, h["spec"]["data"]):
        close(got, want, 1e-9)
    with pytest.raises(ValueError):
        geo.encode_heightfield(grid_of(h["spec"], data=[1e6, 0, 0, 0]), scale=0.01, offset=0)
    tall = grid_of(h["spec"], data=[-100, 500, 200, None])
    close(geo.decode_heightfield(*geo.encode_heightfield(tall)).data[1], 500, 0.006)


def test_polylines():
    line = [(-122, 37), (-121.99, 37), (-121.99, 37.01)]
    cum = geo.cumulative_distance(line)
    close(geo.point_at(line, cum, cum[1] / 2)[0], -121.995, 1e-9)
    assert geo.point_at([(0, 0, 10), (1, 0, 11)], [10, 11], 10.5) == [0.5, 0, 10.5]
    close(geo.point_at([(179, 0), (-179, 0)], [0, 1], 0.5)[0], 180, 1e-9)
    snap = geo.snap_to_line(line, cum, (-121.995, 37.0001))
    assert snap["index"] == 0
    close(snap["offset"], 0.0001 * geo.metres_per_degree(37)["lat"], 0.05)
    assert len(geo.simplify([(0, 0), (0.5, 1e-7), (1, 0)], 1)) == 2
    assert geo.nice_scale_length(740) == 500
    assert geo.nice_scale_length(0) == 0


def test_fit_projection_inverts():
    p = geo.fit_projection((-118.6, 35.4, -118.3, 35.9), 800, 600)
    for corner in ((-118.6, 35.9), (-118.3, 35.4)):
        x, y = p["project"](corner)
        assert 23.999 <= x <= 776.001 and 23.999 <= y <= 576.001
        assert p["unproject"]((x, y)) == pytest.approx(corner, abs=1e-9)
