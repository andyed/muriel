"""
muriel.geo_heightfield — one on-disk form for raster grids: raw little-endian
samples plus a JSON header that says everything a reader needs. Pure stdlib.

The Python half of ``muriel/geo_heightfield.mjs``, whose header documents
``muriel.heightfield/2`` field by field. In short:

- ``dtype``: ``int16le`` | ``uint16le`` | ``uint8``
- ``transfer``: ``linear`` (value = raw·scale + offset) or ``square``
  (value = (raw/rawMax)²·scale + offset; unsigned only — spends the codes on
  small values, as glacier-futures' ``ice.u8`` does)
- ``nodata``: the raw sentinel, or ``None`` when the file has none
- ``bands`` and optional ``axes``: several nx × ny planes in one file
- plus the Grid fields and ``range``. Rows run north to south.

``muriel.heightfield/1`` headers (Int16, linear, −32768) still decode.

Usage::

    from muriel.geo_heightfield import encode_heightfield, decode_heightfield

    header, data = encode_heightfield(dem, dtype="uint16le", scale=0.1)
    json.dump(header, open("surface.json", "w")); open("surface.u16", "wb").write(data)

    ice_header, ice_bytes = encode_heightfield(frames, dtype="uint8", transfer="square",
                                               axes=[{"name": "scenario", "values": ["ssp126", ...]},
                                                     {"name": "year", "values": [2020, 2022, ...]}])
"""

from __future__ import annotations

import math
import struct
from typing import Callable, List, Optional, Sequence, Tuple, Union

from .geo import Grid

__all__ = [
    "HEIGHTFIELD_FORMAT", "HEIGHTFIELD_FORMAT_V1", "INT16_NODATA",
    "read_header", "value_of_raw", "decode_table", "raw_values",
    "decode_heightfield", "decode_bands", "encode_heightfield",
]

HEIGHTFIELD_FORMAT = "muriel.heightfield/2"
HEIGHTFIELD_FORMAT_V1 = "muriel.heightfield/1"
INT16_NODATA = -32768

_DTYPES = {
    "int16le": {"bytes": 2, "min": -32768, "max": 32767, "code": "h"},
    "uint16le": {"bytes": 2, "min": 0, "max": 65535, "code": "H"},
    "uint8": {"bytes": 1, "min": 0, "max": 255, "code": "B"},
}


def read_header(header: dict) -> dict:
    """A /1 or /2 header normalised to /2 fields. Raises ValueError otherwise."""
    fmt = header.get("format") if isinstance(header, dict) else None
    if fmt == HEIGHTFIELD_FORMAT_V1:
        h = dict(header)
        h.update(format=HEIGHTFIELD_FORMAT, dtype="int16le", transfer="linear", bands=1,
                 nodata=header.get("nodata", INT16_NODATA))
        return h
    if fmt != HEIGHTFIELD_FORMAT:
        raise ValueError(f"not a muriel.heightfield header (format {fmt!r})")
    h = {"transfer": "linear", "nodata": None, "bands": 1, "offset": 0.0}
    h.update(header)
    dt = _DTYPES.get(h.get("dtype"))
    if dt is None:
        raise ValueError(f'unknown dtype "{h.get("dtype")}" ({", ".join(_DTYPES)})')
    if h["transfer"] not in ("linear", "square"):
        raise ValueError(f'unknown transfer "{h["transfer"]}" (linear, square)')
    if h["transfer"] == "square" and dt["min"] < 0:
        raise ValueError("the square transfer needs an unsigned dtype")
    if not (isinstance(h.get("scale"), (int, float)) and h["scale"] > 0) or not math.isfinite(h["offset"]):
        raise ValueError("header needs a positive scale and a finite offset")
    nd = h["nodata"]
    if nd is not None and not (isinstance(nd, int) and dt["min"] <= nd <= dt["max"]):
        raise ValueError(f"nodata {nd!r} is not a {h['dtype']} value")
    if not (isinstance(h["bands"], int) and h["bands"] >= 1):
        raise ValueError("bands must be a positive integer")
    if h.get("axes"):
        n = 1
        for a in h["axes"]:
            n *= len(a["values"])
        if n != h["bands"]:
            raise ValueError(f"axes describe {n} bands, header says {h['bands']}")
    return h


def value_of_raw(header: dict) -> Callable[[int], float]:
    """raw → value, NaN at the nodata sentinel."""
    h = read_header(header)
    scale, offset, nodata = h["scale"], h["offset"], h["nodata"]
    if h["transfer"] == "square":
        m = _DTYPES[h["dtype"]]["max"]
        return lambda raw: math.nan if raw == nodata else (raw / m) ** 2 * scale + offset
    return lambda raw: math.nan if raw == nodata else raw * scale + offset


def decode_table(header: dict) -> List[float]:
    """Lookup table raw code → value for unsigned dtypes (256 or 65536 entries)."""
    h = read_header(header)
    dt = _DTYPES[h["dtype"]]
    if dt["min"] < 0:
        raise ValueError("decode_table is for unsigned dtypes; use value_of_raw for int16le")
    f = value_of_raw(h)
    return [f(raw) for raw in range(dt["max"] + 1)]


def raw_values(header: dict, data: bytes) -> Tuple[int, ...]:
    """Every raw sample, all bands, as a tuple of ints. Checks the byte count."""
    h = read_header(header)
    dt = _DTYPES[h["dtype"]]
    n = h["nx"] * h["ny"] * h["bands"]
    if len(data) != n * dt["bytes"]:
        raise ValueError(f"expected {n * dt['bytes']} bytes for {h['bands']} band(s), got {len(data)}")
    return struct.unpack(f"<{n}{dt['code']}", data)


def _grid_fields(h: dict) -> dict:
    return dict(nx=h["nx"], ny=h["ny"], transform=h["transform"], registration=h.get("registration", "area"),
                crs=h.get("crs"), unit=h.get("unit", "m"), datum=h.get("datum"),
                provenance=h.get("provenance", "measured"), source=h.get("source"))


def decode_heightfield(header: dict, data: bytes, band: int = 0) -> Grid:
    """Decode one band (default 0) to a Grid."""
    h = read_header(header)
    if not (isinstance(band, int) and 0 <= band < h["bands"]):
        raise ValueError(f"band {band} outside 0..{h['bands'] - 1}")
    raws = raw_values(h, data)
    f = value_of_raw(h)
    n = h["nx"] * h["ny"]
    return Grid(data=[f(r) for r in raws[band * n:(band + 1) * n]], **_grid_fields(h))


def decode_bands(header: dict, data: bytes) -> List[Grid]:
    h = read_header(header)
    return [decode_heightfield(h, data, band=b) for b in range(h["bands"])]


def _round_half_away(x: float) -> int:
    # Same rule as geo_heightfield.mjs, so both languages write the same bytes.
    # (NumPy's np.round rounds half to even; they differ only on exact ties.)
    return int(math.copysign(math.floor(abs(x) + 0.5), x))


_UNSET = object()


def encode_heightfield(grids: Union[Grid, Sequence[Grid]], dtype: str = "int16le", transfer: str = "linear",
                       scale: Optional[float] = None, offset: Optional[float] = None, nodata=_UNSET,
                       axes: Optional[list] = None) -> Tuple[dict, bytes]:
    """Encode one Grid, or a sequence of same-shape Grids as bands.

    Defaults match ``geo_heightfield.mjs``: linear scale 0.01; offset centres
    the range for int16 and floors the minimum for unsigned; square transfer
    has offset 0 and scale = data max − offset. ``nodata`` defaults to −32768
    for int16le and None (NaN refused) for unsigned. Raises rather than clamps.
    """
    grid_list = [grids] if isinstance(grids, Grid) else list(grids)
    if not grid_list:
        raise ValueError("nothing to encode")
    g0 = grid_list[0]
    if any(g.nx != g0.nx or g.ny != g0.ny for g in grid_list):
        raise ValueError("every band must have the same nx and ny")
    dt = _DTYPES.get(dtype)
    if dt is None:
        raise ValueError(f'unknown dtype "{dtype}"')
    sentinel = (INT16_NODATA if dt["min"] < 0 else None) if nodata is _UNSET else nodata
    finite = [v for g in grid_list for v in g.data if math.isfinite(v)]
    lo, hi = (min(finite), max(finite)) if finite else (None, None)
    sc, off = scale, offset
    if transfer == "square":
        off = 0.0 if off is None else off
        sc = sc if sc is not None else (hi - off if finite and hi > off else 1.0)
    else:
        sc = 0.01 if sc is None else sc
        if off is None:
            if not finite:
                off = 0.0
            elif dt["min"] < 0:
                off = _round_half_away((lo + hi) / 2 / sc) * sc
            else:
                off = math.floor(lo / sc) * sc
    header = {
        "format": HEIGHTFIELD_FORMAT, "dtype": dtype, "transfer": transfer, "scale": sc, "offset": off,
        "nodata": sentinel, "nx": g0.nx, "ny": g0.ny, "bands": len(grid_list),
        "transform": dict(g0.transform), "registration": g0.registration, "crs": g0.crs, "unit": g0.unit,
        "datum": g0.datum, "provenance": g0.provenance, "source": g0.source,
        "range": [lo, hi] if finite else None,
    }
    if axes:
        header["axes"] = axes
    header = read_header(header)
    raws: List[int] = []
    for b, g in enumerate(grid_list):
        for i, v in enumerate(g.data):
            if math.isfinite(v):
                if transfer == "square":
                    if v < off:
                        raise ValueError(f"value {v} at band {b} index {i} is below the square transfer's offset {off}")
                    raw = _round_half_away(math.sqrt(max(0.0, (v - off) / sc)) * dt["max"])
                else:
                    raw = _round_half_away((v - off) / sc)
                if raw < dt["min"] or raw > dt["max"] or raw == sentinel:
                    tail = " (it lands on the nodata code)" if raw == sentinel else ""
                    raise ValueError(f"value {v} at band {b} index {i} does not fit {dtype} with scale {sc}, offset {off}{tail}")
            elif sentinel is None:
                raise ValueError(f"band {b} index {i} is NaN and this encoding has no nodata code; pass nodata")
            else:
                raw = sentinel
            raws.append(raw)
    return header, struct.pack(f"<{len(raws)}{dt['code']}", *raws)
