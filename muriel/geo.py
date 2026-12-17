"""
muriel.geo — frames and grids for maps and terrain. Zero dependencies.

The Python half of ``muriel/geo.mjs``. Both implement one contract and are
held to it by ``tests/fixtures/geo-parity.json``, which both test suites
read. The fixture's expected values are reference numbers, not output of
either implementation.

What it gives a map or terrain pipeline
---------------------------------------

- ``metres_per_degree(lat, model)`` — one convention, WGS84 by default.
  A survey of five games found 110574, 110950, 111132, 111195 and 111320
  m/deg in use, two of them inside one shipped frame.
- ``Frame`` — a local tangent frame about an origin, optionally rotated to a
  compass ``heading`` and shifted to an ``anchor``. It serializes to JSON,
  so the exporter and the runtime read one object instead of each holding
  its own constants.
- ``Grid`` — a regular grid that states its registration, nodata and
  provenance (measured / inferred / generated), with one bilinear
  ``sample`` whose edge and nodata rules are arguments, not accidents.
- ``hillshade`` — nodata stays nodata. It is never read as 0 m.
- ``encode_heightfield`` / ``decode_heightfield`` — one Int16 on-disk form
  whose header carries scale, offset and sentinel, so no reader hardcodes a
  divisor.

Seeded from snowmelt's ``scripts/atlas/geo.mjs`` and ``src/map/map-geo.js``
(andyed/snowmelt @ 0042cbc). The JS module's header lists what changed.

Usage::

    from muriel.geo import Frame, Grid, metres_per_degree

    f = Frame(origin=(-122.0258, 36.9517), heading=215.0)
    east, north = f.to_local((-122.02, 36.95))
    across, forward = f.to_frame((-122.02, 36.95))
    json.dump(f.to_json(), open("frame.json", "w"))
"""

from __future__ import annotations

import math
import struct
from dataclasses import dataclass, field
from typing import Any, List, Optional, Sequence, Tuple

__all__ = [
    "WGS84_A", "WGS84_F", "WGS84_E2", "EARTH_R", "M_PER_MILE", "M_PER_FOOT", "M_PER_NMI",
    "PROVENANCE", "HEIGHTFIELD_FORMAT", "INT16_NODATA",
    "metres_per_degree", "haversine", "lon_delta",
    "Frame", "fit_projection", "nice_scale_length",
    "cumulative_distance", "point_at", "slice_line", "snap_to_line", "simplify",
    "Grid", "gradient", "hillshade", "encode_heightfield", "decode_heightfield",
]

RAD = math.pi / 180

# ── Constants ────────────────────────────────────────────────────────────
WGS84_A = 6378137.0  # semi-major axis, m
WGS84_F = 1 / 298.257223563  # flattening
WGS84_E2 = WGS84_F * (2 - WGS84_F)  # first eccentricity squared
EARTH_R = 6371008.8  # IUGG mean radius, m (sphere model)
M_PER_MILE = 1609.344
M_PER_FOOT = 0.3048
M_PER_NMI = 1852.0

PROVENANCE = ("measured", "inferred", "generated")
HEIGHTFIELD_FORMAT = "muriel.heightfield/1"
INT16_NODATA = -32768

LonLat = Tuple[float, float]


def _finite(v: Any) -> bool:
    try:
        return math.isfinite(v)
    except TypeError:
        return False


def metres_per_degree(lat_deg: float, model: str = "wgs84") -> dict:
    """Metres per degree of latitude and longitude at ``lat_deg``.

    ``model='wgs84'`` uses the meridional and prime-vertical radii of
    curvature; ``'sphere'`` uses ``EARTH_R``. Returns ``{'lat': .., 'lon': ..}``.
    """
    if not _finite(lat_deg):
        raise ValueError(f"latitude must be finite, got {lat_deg!r}")
    phi = lat_deg * RAD
    if model == "sphere":
        return {"lat": EARTH_R * RAD, "lon": EARTH_R * RAD * math.cos(phi)}
    if model != "wgs84":
        raise ValueError(f'unknown earth model "{model}" (wgs84 | sphere)')
    w = 1 - WGS84_E2 * math.sin(phi) ** 2
    meridional = WGS84_A * (1 - WGS84_E2) / w ** 1.5
    prime_vertical = WGS84_A / math.sqrt(w)
    return {"lat": meridional * RAD, "lon": prime_vertical * math.cos(phi) * RAD}


def haversine(a: Sequence[float], b: Sequence[float]) -> float:
    """Great-circle distance in metres between (lon, lat) pairs (sphere, EARTH_R)."""
    d_lat = (b[1] - a[1]) * RAD
    d_lon = (b[0] - a[0]) * RAD
    s = math.sin(d_lat / 2) ** 2 + math.cos(a[1] * RAD) * math.cos(b[1] * RAD) * math.sin(d_lon / 2) ** 2
    return 2 * EARTH_R * math.asin(min(1.0, math.sqrt(s)))


def lon_delta(a: float, b: float) -> float:
    """Shortest signed longitude difference ``b - a`` in degrees, in (-180, 180]."""
    d = math.fmod(b - a, 360.0)
    if d > 180:
        d -= 360
    if d <= -180:
        d += 360
    return d


# ── Frame ────────────────────────────────────────────────────────────────
@dataclass
class Frame:
    """Local tangent frame: equirectangular about ``origin`` (lon, lat), rotated
    so forward points along compass ``heading`` (degrees clockwise from north),
    shifted so ``anchor`` (east, north metres) is zero.

    ``to_local`` → (east, north); ``to_frame`` → (across, forward). ``across``
    is positive to the right of forward unless ``x_axis='left'``.
    The east scale is exact only on the origin's parallel; relative distance
    error is up to about tan(lat)·Δlat (radians): at 37° N, 2e-4 at 1.5 km
    north or south of the origin (0.3 m), 2e-3 at 15 km. For wider areas
    project with pyproj and keep the Frame for rotation and anchor.
    """

    origin: LonLat
    heading: float = 0.0
    anchor: Tuple[float, float] = (0.0, 0.0)
    x_axis: str = "right"
    model: str = "wgs84"
    _k: dict = field(init=False, repr=False)

    def __post_init__(self) -> None:
        if len(self.origin) != 2 or not all(_finite(v) for v in self.origin):
            raise ValueError("frame origin must be (lon, lat) with finite numbers")
        if self.x_axis not in ("right", "left"):
            raise ValueError(f'x_axis must be "right" or "left", got "{self.x_axis}"')
        self.origin = (float(self.origin[0]), float(self.origin[1]))
        self.anchor = (float(self.anchor[0]), float(self.anchor[1]))
        self._k = metres_per_degree(self.origin[1], self.model)
        t = self.heading * RAD
        self._fx, self._fy = math.sin(t), math.cos(t)
        self._sx = 1.0 if self.x_axis == "right" else -1.0

    @property
    def metres_per_degree(self) -> dict:
        return dict(self._k)

    def to_local(self, p: Sequence[float]) -> Tuple[float, float]:
        return (lon_delta(self.origin[0], p[0]) * self._k["lon"], (p[1] - self.origin[1]) * self._k["lat"])

    def to_lonlat(self, q: Sequence[float]) -> Tuple[float, float]:
        return (self.origin[0] + q[0] / self._k["lon"], self.origin[1] + q[1] / self._k["lat"])

    def local_to_frame(self, q: Sequence[float]) -> Tuple[float, float]:
        e = q[0] - self.anchor[0]
        n = q[1] - self.anchor[1]
        return (self._sx * (e * self._fy - n * self._fx), e * self._fx + n * self._fy)

    def frame_to_local(self, f: Sequence[float]) -> Tuple[float, float]:
        a = self._sx * f[0]
        return (self.anchor[0] + a * self._fy + f[1] * self._fx, self.anchor[1] - a * self._fx + f[1] * self._fy)

    def to_frame(self, p: Sequence[float]) -> Tuple[float, float]:
        return self.local_to_frame(self.to_local(p))

    def from_frame(self, f: Sequence[float]) -> Tuple[float, float]:
        return self.to_lonlat(self.frame_to_local(f))

    def to_json(self) -> dict:
        """The camelCase form ``geo.mjs`` reads with ``frameFromJSON``."""
        return {"origin": list(self.origin), "heading": self.heading, "anchor": list(self.anchor),
                "xAxis": self.x_axis, "model": self.model}

    @classmethod
    def from_json(cls, j: dict) -> "Frame":
        return cls(origin=tuple(j["origin"]), heading=j.get("heading", 0.0),
                   anchor=tuple(j.get("anchor", (0.0, 0.0))), x_axis=j.get("xAxis", "right"),
                   model=j.get("model", "wgs84"))


def fit_projection(bbox: Sequence[float], width: float, height: float, pad: float = 24, model: str = "wgs84") -> dict:
    """Fit an equirectangular projection of (west, south, east, north) into a
    viewport. Returns ``scale`` (px per degree latitude), ``metres_per_px``,
    and ``project`` / ``unproject`` callables. North is up."""
    w, s, e, n = bbox
    if not all(_finite(v) for v in (w, s, e, n, width, height)) or not n > s or width <= 2 * pad or height <= 2 * pad:
        raise ValueError("fit_projection needs a finite bbox with north > south and a viewport larger than 2 × pad")
    k = metres_per_degree((s + n) / 2, model)
    kx = k["lon"] / k["lat"]
    span_x = (lon_delta(w, e) or 360.0) * kx
    span_y = n - s
    scale = min((width - 2 * pad) / span_x, (height - 2 * pad) / span_y)
    off_x = (width - span_x * scale) / 2
    off_y = (height - span_y * scale) / 2
    return {
        "scale": scale,
        "metres_per_px": k["lat"] / scale,
        "project": lambda p: (off_x + lon_delta(w, p[0]) * kx * scale, off_y + (n - p[1]) * scale),
        "unproject": lambda q: (w + (q[0] - off_x) / (kx * scale), n - (q[1] - off_y) / scale),
    }


def nice_scale_length(max_metres: float) -> float:
    """A scale-bar length of 1, 2 or 5 × 10^n not longer than ``max_metres``."""
    if not _finite(max_metres) or not max_metres > 0:
        return 0.0
    p = 10 ** math.floor(math.log10(max_metres))
    for m in (5, 2, 1):
        if m * p <= max_metres:
            return m * p
    return p


# ── Polylines ────────────────────────────────────────────────────────────
def cumulative_distance(line: Sequence[Sequence[float]]) -> List[float]:
    out = [0.0] * len(line)
    for i in range(1, len(line)):
        out[i] = out[i - 1] + haversine(line[i - 1], line[i])
    return out


def point_at(line: Sequence[Sequence[float]], measure: Sequence[float], s: float) -> Optional[list]:
    """Point at measure ``s`` along ``line``, linearly interpolated. ``measure``
    is any non-decreasing sequence aligned with ``line`` (metres, river miles,
    time). Clamps to the ends; extra coordinates interpolate too."""
    if not len(line):
        return None
    last = len(line) - 1
    if not s > measure[0]:
        return list(line[0])
    if s >= measure[last]:
        return list(line[last])
    lo, hi = 0, last
    while hi - lo > 1:
        mid = (lo + hi) >> 1
        if measure[mid] <= s:
            lo = mid
        else:
            hi = mid
    t = (s - measure[lo]) / max(1e-12, measure[hi] - measure[lo])
    a, b = line[lo], line[hi]
    return [v + t * (lon_delta(v, b[0]) if i == 0 else b[i] - v) for i, v in enumerate(a)]


def slice_line(line, measure, s0: float, s1: float) -> list:
    out = [point_at(line, measure, s0)]
    out.extend(list(p) for p, m in zip(line, measure) if s0 < m < s1)
    out.append(point_at(line, measure, s1))
    return out


def snap_to_line(line, measure, p) -> dict:
    """Nearest point on a (lon, lat) polyline to ``p``: ``along`` in measure
    units, ``offset`` in metres, ``index`` of the segment start."""
    f = Frame(origin=(p[0], p[1]))
    best = {"along": measure[0] if len(measure) else 0.0, "offset": math.inf, "index": 0}
    for i in range(1, len(line)):
        ax, ay = f.to_local(line[i - 1])
        bx, by = f.to_local(line[i])
        dx, dy = bx - ax, by - ay
        len2 = dx * dx + dy * dy
        t = max(0.0, min(1.0, -(ax * dx + ay * dy) / len2)) if len2 > 0 else 0.0
        d = math.hypot(ax + t * dx, ay + t * dy)
        if d < best["offset"]:
            best = {"along": measure[i - 1] + t * (measure[i] - measure[i - 1]), "offset": d, "index": i - 1}
    return best


def simplify(line, tolerance_m: float) -> list:
    """Douglas–Peucker in metres about the first vertex. Keeps endpoints."""
    if len(line) < 3:
        return [list(p) for p in line]
    f = Frame(origin=(line[0][0], line[0][1]))
    pts = [f.to_local(p) for p in line]
    keep = [False] * len(line)
    keep[0] = keep[-1] = True
    stack = [(0, len(line) - 1)]
    while stack:
        i0, i1 = stack.pop()
        ax, ay = pts[i0]
        dx, dy = pts[i1][0] - ax, pts[i1][1] - ay
        length = math.hypot(dx, dy) or 1e-12
        max_d, max_i = -1.0, -1
        for i in range(i0 + 1, i1):
            d = abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / length
            if d > max_d:
                max_d, max_i = d, i
        if max_d > tolerance_m and max_i > 0:
            keep[max_i] = True
            stack.extend(((i0, max_i), (max_i, i1)))
    return [list(p) for p, k in zip(line, keep) if k]


# ── Grid ─────────────────────────────────────────────────────────────────
@dataclass
class Grid:
    """A regular grid; rows run north to south (row 0 is the top).

    ``transform`` is ``{'x0', 'y0', 'dx', 'dy'}`` in the grid's coordinates
    (frame metres, or degrees when ``crs == 'lonlat'``), dx and dy positive.
    ``registration='area'``: values describe cells (GDAL PixelIsArea), x0/y0
    is the top-left corner of cell (0, 0). ``'point'``: values sit on a
    lattice (PixelIsPoint), x0/y0 is sample (0, 0). Missing values are NaN
    in memory. ``provenance`` says what a value is (measured / inferred /
    generated); ``source`` says where it came from.
    """

    nx: int
    ny: int
    transform: dict
    data: Optional[List[float]] = None
    registration: str = "area"
    crs: Any = None
    unit: str = "m"
    datum: Optional[str] = None
    provenance: str = "measured"
    source: Any = None

    def __post_init__(self) -> None:
        if not (isinstance(self.nx, int) and self.nx > 0 and isinstance(self.ny, int) and self.ny > 0):
            raise ValueError("nx and ny must be positive integers")
        n = self.nx * self.ny
        self.data = [math.nan] * n if self.data is None else [float(v) for v in self.data]
        if len(self.data) != n:
            raise ValueError(f"data has {len(self.data)} values, expected nx × ny = {n}")
        t = self.transform or {}
        if not all(_finite(t.get(k)) for k in ("x0", "y0", "dx", "dy")) or not (t["dx"] > 0 and t["dy"] > 0):
            raise ValueError("transform needs finite x0, y0 and positive dx, dy")
        self.transform = {k: float(t[k]) for k in ("x0", "y0", "dx", "dy")}
        if self.registration not in ("area", "point"):
            raise ValueError(f'registration must be "area" or "point", got "{self.registration}"')
        if self.provenance not in PROVENANCE:
            raise ValueError(f"provenance must be one of {', '.join(PROVENANCE)}")

    def _half(self) -> float:
        return 0.5 if self.registration == "area" else 0.0

    def index(self, x: float, y: float) -> Tuple[float, float]:
        """Fractional (column, row) of coordinate (x, y) on the sample lattice."""
        t = self.transform
        h = self._half()
        return ((x - t["x0"]) / t["dx"] - h, (t["y0"] - y) / t["dy"] - h)

    def coord(self, c: float, r: float) -> Tuple[float, float]:
        t = self.transform
        h = self._half()
        return (t["x0"] + (c + h) * t["dx"], t["y0"] - (r + h) * t["dy"])

    def cell(self, c: int, r: int) -> float:
        if c < 0 or r < 0 or c >= self.nx or r >= self.ny:
            return math.nan
        return self.data[r * self.nx + c]

    def sample(self, x: float, y: float, edge: str = "nan", nodata: str = "propagate") -> float:
        """Bilinear sample at (x, y).

        ``edge='nan'`` returns NaN beyond the outermost sample centres;
        ``'clamp'`` holds the edge value. ``nodata='propagate'`` returns NaN if
        any neighbour with weight is NaN; ``'renormalize'`` weights only valid
        neighbours. Neither default invents a value.
        """
        if edge not in ("nan", "clamp"):
            raise ValueError("edge must be one of nan, clamp")
        if nodata not in ("propagate", "renormalize"):
            raise ValueError("nodata must be one of propagate, renormalize")
        if not (_finite(x) and _finite(y)):
            return math.nan
        c, r = self.index(x, y)
        max_c, max_r = self.nx - 1, self.ny - 1
        eps = 1e-9
        if edge == "nan" and (c < -eps or r < -eps or c > max_c + eps or r > max_r + eps):
            return math.nan
        c = max(0.0, min(max_c, c))
        r = max(0.0, min(max_r, r))
        c0 = min(int(math.floor(c)), max(0, max_c - 1))
        r0 = min(int(math.floor(r)), max(0, max_r - 1))
        c1, r1 = min(c0 + 1, max_c), min(r0 + 1, max_r)
        tx, ty = c - c0, r - r0
        vals = (self.cell(c0, r0), self.cell(c1, r0), self.cell(c0, r1), self.cell(c1, r1))
        wts = ((1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty)
        total = wsum = 0.0
        for v, w in zip(vals, wts):
            if w == 0:
                continue
            if not _finite(v):
                if nodata == "propagate":
                    return math.nan
                continue
            total += w * v
            wsum += w
        return total / wsum if wsum > 0 else math.nan


def gradient(grid: Grid, exaggeration: float = 1.0) -> Tuple[List[float], List[float]]:
    """Surface gradient per cell, ``(gx, gy)``: rise per metre east and north,
    from a grid whose dx, dy are metres. Central differences, one-sided at the
    edges and beside nodata. A nodata cell, or one with no valid neighbour on
    an axis, is NaN in both lists."""
    nx, ny, data = grid.nx, grid.ny, grid.data
    dx, dy = grid.transform["dx"], grid.transform["dy"]
    isf = math.isfinite

    def at(c: int, r: int) -> float:
        return math.nan if c < 0 or r < 0 or c >= nx or r >= ny else data[r * nx + c]

    def diff(lo: float, mid: float, hi: float, step: float) -> float:
        if isf(lo) and isf(hi):
            return (hi - lo) / (2 * step)
        if isf(hi):
            return (hi - mid) / step
        if isf(lo):
            return (mid - lo) / step
        return math.nan

    gx = [math.nan] * (nx * ny)
    gy = [math.nan] * (nx * ny)
    for r in range(ny):
        for c in range(nx):
            z = data[r * nx + c]
            if not isf(z):
                continue
            ex = exaggeration * diff(at(c - 1, r), z, at(c + 1, r), dx)
            ey = exaggeration * diff(at(c, r + 1), z, at(c, r - 1), dy)
            if isf(ex) and isf(ey):
                gx[r * nx + c], gy[r * nx + c] = ex, ey
    return gx, gy


def hillshade(grid: Grid, azimuth: float = 315.0, altitude: float = 45.0, exaggeration: float = 1.0) -> List[float]:
    """Hillshade 0..1 per cell from a grid whose dx, dy are metres. Sun at
    compass ``azimuth`` (315 = north-west) and ``altitude`` degrees. NaN
    wherever ``gradient`` is NaN, rather than a cliff to 0 m. Pure Python:
    about a second per million cells."""
    gx, gy = gradient(grid, exaggeration)
    az, zen = azimuth * RAD, (90 - altitude) * RAD
    lx, ly, lz = math.sin(zen) * math.sin(az), math.sin(zen) * math.cos(az), math.cos(zen)
    out = [math.nan] * len(gx)
    for i, (ex, ey) in enumerate(zip(gx, gy)):
        if math.isfinite(ex):
            v = (-ex * lx - ey * ly + lz) / math.sqrt(ex * ex + ey * ey + 1)
            out[i] = max(0.0, min(1.0, v))
    return out


# ── Heightfield encoding ─────────────────────────────────────────────────
def encode_heightfield(grid: Grid, scale: float = 0.01, offset: Optional[float] = None) -> Tuple[dict, bytes]:
    """Encode as (header, bytes): little-endian Int16, row 0 north,
    value = raw·scale + offset, raw −32768 = nodata. Raises when a value does
    not fit rather than clamping it. Gzip is the caller's business."""
    if not scale > 0:
        raise ValueError("scale must be positive")
    finite = [v for v in grid.data if math.isfinite(v)]
    lo, hi = (min(finite), max(finite)) if finite else (None, None)
    if offset is None:
        # mirror geo.mjs: Math.round((lo + hi) / 2 / scale) * scale, with JS half-up rounding
        off = math.floor((lo + hi) / 2 / scale + 0.5) * scale if finite else 0.0
    else:
        off = offset
    raws = []
    for i, v in enumerate(grid.data):
        if not math.isfinite(v):
            raws.append(INT16_NODATA)
            continue
        raw = math.floor((v - off) / scale + 0.5)
        if raw <= INT16_NODATA or raw > 32767:
            raise ValueError(f"value {v} at index {i} does not fit Int16 with scale {scale}, offset {off}; use a coarser scale")
        raws.append(raw)
    header = {
        "format": HEIGHTFIELD_FORMAT, "dtype": "int16le", "nx": grid.nx, "ny": grid.ny,
        "scale": scale, "offset": off, "nodata": INT16_NODATA, "transform": dict(grid.transform),
        "registration": grid.registration, "crs": grid.crs, "unit": grid.unit, "datum": grid.datum,
        "provenance": grid.provenance, "source": grid.source, "range": [lo, hi] if finite else None,
    }
    return header, struct.pack(f"<{len(raws)}h", *raws)


def decode_heightfield(header: dict, data: bytes) -> Grid:
    if header.get("format") != HEIGHTFIELD_FORMAT:
        raise ValueError(f"not a {HEIGHTFIELD_FORMAT} header")
    n = header["nx"] * header["ny"]
    if len(data) != n * 2:
        raise ValueError(f"expected {n * 2} bytes, got {len(data)}")
    sc, off, nd = header["scale"], header["offset"], header["nodata"]
    values = [math.nan if raw == nd else raw * sc + off for raw in struct.unpack(f"<{n}h", data)]
    return Grid(nx=header["nx"], ny=header["ny"], transform=header["transform"], data=values,
                registration=header.get("registration", "area"), crs=header.get("crs"),
                unit=header.get("unit", "m"), datum=header.get("datum"),
                provenance=header.get("provenance", "measured"), source=header.get("source"))
