"""
muriel.design_md_import — import a Google Stitch design.md into a muriel brand.toml.

design.md (https://stitch.withgoogle.com/docs/design-md/) is a YAML-frontmatter
+ Markdown-prose format for design systems. muriel's brand.toml v2 is a strict
superset, so importing flattens back to muriel's schema with WARN on quality
gaps (e.g., imported contrast < muriel's universal 8:1 floor).

Lossy by design: design.md's flat frontmatter can't express muriel's ring
gradients, semantic state trios, viz palettes, or typed iconography. Those
fields stay absent after import and can be hand-augmented. Prose sections
("Components", "Do's and Don'ts") are preserved as free-form rules strings.

Files without frontmatter (the earlier Stitch shape, still written by the
stitch-skills ``design-md`` and ``taste-design`` skills) fall back to the
``**Name** (#hex) — role`` colour bullets; see ``_frontmatter_from_prose``.

Round-trip note: this module is the IMPORT half. Export (toml → design.md)
is in TODO.md as a follow-up; round-trip preservation of Stitch-native fields
should be tested when both halves exist.

Usage
-----

::

    muriel import design.md --out brands/my-brand/brand.toml
    muriel import design.md                 # writes to ./brand.toml

Zero deps: hand-rolled YAML frontmatter parser (handles the Stitch schema
shape — strings, numbers, nested dicts, lists; rejects anchors/refs/tags) and
hand-rolled TOML emitter for the subset muriel's brand.toml uses.
"""

from __future__ import annotations

import math
import re
import sys
from pathlib import Path
from typing import Any, Optional, Sequence


# ─── Frontmatter parsing ──────────────────────────────────────────────────


def _split_frontmatter(text: str) -> tuple[str, str]:
    """
    Split a design.md into (frontmatter_yaml, body_markdown).
    Frontmatter is the block between leading ``---`` lines. If no frontmatter
    is present, returns ("", text).
    """
    if not text.startswith("---"):
        return "", text
    # Find the closing fence
    m = re.search(r"^---\s*$\n(.*?)\n^---\s*$\n?", text, flags=re.MULTILINE | re.DOTALL)
    if not m:
        # Malformed: opening --- without closing. Treat whole file as body.
        return "", text
    return m.group(1), text[m.end():]


_NUM_RE = re.compile(r"^-?\d+(?:\.\d+)?$")

# Sentinel for newlines inside block-scalar values, used to round-trip a
# multi-line `key: |` / `key: >` block through the single-line cleaned-line
# representation that ``_parse_yaml_frontmatter`` operates on. Private Use
# Area U+E000 — chosen because ``str.splitlines()`` does NOT recognise PUA
# codepoints as line terminators (whereas U+2028 LINE SEPARATOR and U+2029
# PARAGRAPH SEPARATOR ARE silently split, which would resplit our synthetic
# single-line row right back into many).
_BLOCK_NL = ""

# Detector for true YAML anchor / reference syntax: `&name` or `*name` at
# value start, identifier characters only. Replaces the old whole-line
# substring check that false-positived on string content containing
# `**bold**` or `& ` (e.g. Ferrari's `**near-black** (...)` and similar
# brand-description prose).
_ANCHOR_REF_RE = re.compile(r"^[&*][\w][\w\-]*\b")


def _coerce_scalar(s: str) -> Any:
    """Cast a YAML-ish scalar string to int / float / bool / None / str."""
    s = s.strip()
    if not s:
        return ""
    # Quoted scalars: anchors/refs cannot appear inside quotes, so safe.
    # Process minimal escape set (\\, \", \n via _BLOCK_NL) so synthetic
    # one-line emits from `_expand_block_scalars` round-trip cleanly.
    if s.startswith('"') and s.endswith('"') and len(s) >= 2:
        inner = s[1:-1]
        # Order matters: protect literal `\\` with a sentinel before
        # unescaping `\"` so we don't unescape `\\"` as `\"`.
        inner = inner.replace("\\\\", "\x00")
        inner = inner.replace('\\"', '"')
        inner = inner.replace("\x00", "\\")
        if _BLOCK_NL in inner:
            inner = inner.replace(_BLOCK_NL, "\n")
        return inner
    if s.startswith("'") and s.endswith("'") and len(s) >= 2:
        inner = s[1:-1]
        if _BLOCK_NL in inner:
            inner = inner.replace(_BLOCK_NL, "\n")
        return inner
    # Unquoted: check for anchor / ref at value start. Scoped to value-start
    # so prose tokens like `**near-black**` and `& ` don't false-positive.
    if _ANCHOR_REF_RE.match(s):
        raise ValueError(f"unsupported YAML feature (anchor/ref): {s!r}")
    if s in ("true", "True", "TRUE"):
        return True
    if s in ("false", "False", "FALSE"):
        return False
    if s in ("null", "Null", "NULL", "~"):
        return None
    if _NUM_RE.match(s):
        return float(s) if "." in s else int(s)
    return s


_BLOCK_HEADER_RE = re.compile(
    r"^(\s*)([^:#\s][^:#]*):\s*([|>])([+-]?\d?)\s*$"
)


def _expand_block_scalars(text: str) -> str:
    """
    Pre-process YAML text to inline ``key: |`` / ``key: >`` block scalars.

    Replaces a block-scalar header + its indented continuation with a
    synthetic single-line ``key: "..."`` where newlines are encoded as
    ``_BLOCK_NL`` (LINE SEPARATOR) so the main line-oriented parser can
    treat the value as one row. ``_coerce_scalar`` decodes the sentinel
    back to ``\\n`` on the way out.

    Supports the two YAML block styles:

      * ``|`` literal — newlines preserved verbatim.
      * ``>`` folded — interior newlines fold to single spaces;
        blank-line-separated paragraphs become double newlines.

    Chomping indicators (``|+``, ``|-``, ``>+``, ``>-``) are parsed
    (so the header still matches) but not honoured beyond a final
    ``rstrip("\\n")``.

    Why exist: roughly 1/6 of awesome-design-md brands (Nike, NVIDIA,
    Ollama, opencode.ai, …) use ``description: |`` to carry a multi-line
    brand summary at the head of the frontmatter. Without this pass the
    parser bails on the indented continuation lines with "unexpected
    indent".
    """
    lines = text.splitlines()
    out_lines: list[str] = []
    i = 0
    while i < len(lines):
        line = lines[i]
        m = _BLOCK_HEADER_RE.match(line)
        if not m:
            out_lines.append(line)
            i += 1
            continue
        indent_str = m.group(1)
        key = m.group(2).strip()
        style = m.group(3)
        key_indent = len(indent_str)
        i += 1
        block_indent: Optional[int] = None
        block_lines: list[str] = []
        while i < len(lines):
            cont = lines[i]
            if cont.strip() == "":
                block_lines.append("")
                i += 1
                continue
            line_indent = len(cont) - len(cont.lstrip(" "))
            if line_indent <= key_indent:
                break
            if block_indent is None:
                block_indent = line_indent
            content = cont[block_indent:] if line_indent >= block_indent else cont.lstrip()
            block_lines.append(content)
            i += 1
        # Trim trailing blank lines.
        while block_lines and block_lines[-1] == "":
            block_lines.pop()
        if style == "|":
            joined = "\n".join(block_lines)
        else:  # ">" — folded
            paragraphs: list[str] = []
            current: list[str] = []
            for bl in block_lines:
                if bl.strip() == "":
                    if current:
                        paragraphs.append(" ".join(current))
                        current = []
                else:
                    current.append(bl.strip())
            if current:
                paragraphs.append(" ".join(current))
            joined = "\n\n".join(paragraphs)
        # Quote and escape for one-line emit. Order: backslash first so
        # later double-quote and newline escapes don't get re-escaped.
        escaped = joined.replace("\\", "\\\\").replace('"', '\\"')
        escaped = escaped.replace("\n", _BLOCK_NL)
        out_lines.append(f'{indent_str}{key}: "{escaped}"')
    return "\n".join(out_lines)


def _parse_yaml_frontmatter(text: str) -> dict[str, Any]:
    """
    Minimal YAML parser for the Stitch frontmatter shape.

    Supports:
      - Top-level scalars: ``key: value``
      - Nested dicts via 2-space indentation
      - Inline string values (quoted or unquoted)
      - Numbers (int / float)
      - Booleans, null
      - List values via ``- item`` lines

    Rejects (raises ValueError):
      - Tabs in indentation (mix-detection is fragile)
      - YAML anchors/refs (``&``/``*``) — checked at value-start in
        ``_coerce_scalar``, not by whole-line substring (which used
        to false-positive on prose like ``**near-black** (...)``).
      - Tags (``!str`` etc.)
      - Multi-doc separators after the first
    """
    if not text.strip():
        return {}

    # Inline `key: |` / `key: >` block scalars into single-line synthetic
    # rows so the line-oriented walker below sees one row per key.
    text = _expand_block_scalars(text)

    lines = text.splitlines()
    # Strip blank + comment lines for the iteration; preserve indentation.
    # Comment stripping must be quote-aware so we don't munch `#FF9632` hex
    # color values. Walk the line; ignore `#` inside a single- or double-quoted
    # string. Strip from the first unquoted `#` to end-of-line.
    cleaned: list[tuple[int, str]] = []
    for raw in lines:
        if "\t" in raw[: len(raw) - len(raw.lstrip())]:
            raise ValueError(f"design.md frontmatter uses tab indentation; expected spaces: {raw!r}")
        in_dq = False
        in_sq = False
        cut = len(raw)
        for idx, ch in enumerate(raw):
            if ch == '"' and not in_sq:
                in_dq = not in_dq
            elif ch == "'" and not in_dq:
                in_sq = not in_sq
            elif ch == "#" and not in_dq and not in_sq:
                cut = idx
                break
        stripped = raw[:cut].rstrip()
        if not stripped.strip():
            continue
        # Tag detection — runs on whole line (rare and unambiguous).
        if stripped.lstrip().startswith("!"):
            raise ValueError(f"unsupported YAML feature (tag) in: {raw!r}")
        indent = len(stripped) - len(stripped.lstrip(" "))
        cleaned.append((indent, stripped.lstrip(" ")))

    # Recursive-descent style: pop lines from the front, build a dict tree
    pos = [0]

    def parse_block(base_indent: int) -> Any:
        """Parse a block starting at the next line; stops when indent drops below base_indent."""
        # Determine if this is a list block or a map block
        if pos[0] >= len(cleaned):
            return None
        first_indent, first_text = cleaned[pos[0]]
        if first_indent < base_indent:
            return None
        if first_text.startswith("- "):
            return parse_list(base_indent)
        return parse_map(base_indent)

    def parse_map(base_indent: int) -> dict[str, Any]:
        result: dict[str, Any] = {}
        while pos[0] < len(cleaned):
            indent, text_line = cleaned[pos[0]]
            if indent < base_indent:
                break
            if indent > base_indent:
                # Should have been consumed by the previous line's value parser
                raise ValueError(f"unexpected indent at line: {text_line!r}")
            if text_line.startswith("- "):
                # A list-style entry where a map was expected — bail
                break
            if ":" not in text_line:
                raise ValueError(f"expected 'key: value' or 'key:' at line: {text_line!r}")
            key, _, after = text_line.partition(":")
            key = key.strip()
            after = after.strip()
            pos[0] += 1
            if after:
                # Inline value
                result[key] = _coerce_scalar(after)
            else:
                # Nested block — peek next line's indent
                if pos[0] >= len(cleaned):
                    result[key] = None
                    continue
                next_indent, _ = cleaned[pos[0]]
                if next_indent <= base_indent:
                    # Empty value
                    result[key] = None
                else:
                    result[key] = parse_block(next_indent)
        return result

    def parse_list(base_indent: int) -> list[Any]:
        items: list[Any] = []
        while pos[0] < len(cleaned):
            indent, text_line = cleaned[pos[0]]
            if indent < base_indent or not text_line.startswith("- "):
                break
            if indent > base_indent:
                raise ValueError(f"unexpected indent in list at line: {text_line!r}")
            content = text_line[2:].strip()
            pos[0] += 1
            if not content:
                # Sub-block list item (rare in Stitch frontmatter; bail)
                raise ValueError("list-of-blocks not supported in design.md frontmatter import")
            items.append(_coerce_scalar(content))
        return items

    return parse_map(0)


# ─── Prose section parsing ────────────────────────────────────────────────


_HEADING_RE = re.compile(r"^(#{2,3})\s+(.+?)\s*$", flags=re.MULTILINE)


def _parse_prose_sections(body: str) -> dict[str, str]:
    """
    Extract Markdown sections by their ``##`` headings into a {title: content}
    map. Subsections (``###``) are flattened back into their parent's content
    so we don't lose nesting context.
    """
    matches = list(_HEADING_RE.finditer(body))
    sections: dict[str, str] = {}
    for i, m in enumerate(matches):
        if m.group(1) != "##":
            continue
        title = m.group(2).strip()
        start = m.end()
        # Find next H2 (skip H3s)
        end = len(body)
        for j in range(i + 1, len(matches)):
            if matches[j].group(1) == "##":
                end = matches[j].start()
                break
        content = body[start:end].strip()
        sections[title] = content
    return sections


# ─── Stitch → muriel mapping ──────────────────────────────────────────────


# Map Stitch frontmatter color role names to muriel brand.toml [colors] keys.
#
# Priority-ordered: for each muriel key, the FIRST stitch key in this list
# that appears in the source wins. Later entries become fallbacks. Stitch
# keys not in this list fall through into [colors.named] + [colors.aliases]
# as free-form brand accents.
#
# Why a priority list (not a dict): the awesome-design-md corpus and the
# Stitch spec disagree on canonical names — the corpus uses `canvas`/`ink`/
# `body` (Anthropic-style), Stitch uses `surface`/`on-surface`/`primary`,
# and many brands carry both. A flat dict made the winner iteration-order-
# dependent; a priority list makes it explicit.
#
# Why `body` beats `ink` for foreground: 8:1 is evaluated against body text,
# not display headings. `body` is the body-text colour; `ink` is the
# slightly darker accent for emphasis. When both exist, body wins.
STITCH_COLOR_PRIORITY: list[tuple[str, str]] = [
    # background
    ("background",          "background"),
    ("bg",                  "background"),
    ("surface",             "background"),
    ("canvas",              "background"),  # Anthropic / awesome-design-md
    # Variant family — light first so light-default brands pick a sane pair;
    # dark variants fall through as fallback for dark-first brands (SpaceX,
    # Lamborghini). Shopify uses `canvas-light/-cream/-night`; Sentry uses
    # `surface-canvas-light/-dark`.
    ("canvas-light",        "background"),
    ("canvas-cream",        "background"),
    ("surface-canvas-light", "background"),
    ("canvas-night",        "background"),
    ("canvas-dark",         "background"),
    ("surface-canvas-dark", "background"),
    ("paper",               "background"),
    ("surface-soft",        "background"),
    ("surface-card",        "background"),
    ("surface-cream",       "background"),
    # foreground
    ("foreground",          "foreground"),
    ("on-surface",          "foreground"),
    ("onSurface",           "foreground"),
    ("on_surface",          "foreground"),
    ("body",                "foreground"),  # Anthropic / awesome-design-md
    ("ink",                 "foreground"),
    ("body-strong",         "foreground"),
    ("text",                "foreground"),
    ("text-primary",        "foreground"),
    # accent
    ("accent",              "accent"),
    ("primary",             "accent"),
    ("brand",               "accent"),
    # accent-decorative
    ("secondary",           "accent_decorative"),
    ("primary-decorative",  "accent_decorative"),
]

# Legacy flat-dict mirror — exposed for any external consumer that imported
# the dict before the priority refactor. New code should consult
# ``STITCH_COLOR_PRIORITY`` directly.
STITCH_COLOR_TO_MURIEL: dict[str, str] = dict(STITCH_COLOR_PRIORITY)


# Stitch typography role → muriel typography.scale role
STITCH_TYPE_TO_MURIEL: dict[str, str] = {
    "body":      "body",
    "body-md":   "body",
    "body_md":   "body",
    "headline":  "h1",
    "title":     "h1",
    "subtitle":  "h2",
    "caption":   "caption",
    "label":     "label",
    # The spec's own example role. It implies no font class: the spec sets it
    # in Space Grotesk, TypeUI in its mono font (see _MONO_FAMILY_RE).
    "label-caps": "label",
    "mono":      "mono",
}


# Family names recognisable as monospace. muriel keeps only body, display and
# mono families (TextRole has no family), so a role with no slot of its own
# (label, caption, ...) offers its family as mono_family when the name matches;
# a role named `mono` always wins. The test is on the family name, not the
# role name, because `label-caps` is a sans in the spec and mono in TypeUI.
_MONO_FAMILY_RE = re.compile(
    r"\bmono(?:space)?\b"
    r"|\b(?:fira|source|cascadia) code\b"
    r"|\b(?:courier|consolas|menlo|monaco|inconsolata|anonymous pro|hack|iosevka"
    r"|lucida console)\b",
    re.IGNORECASE,
)


# Non-role keys some design.md producers put inside the typography block.
# TypeUI (bergside/awesome-design-skills) ships `sourceScale: "14/16/18/24"`
# and `weights: "100, ..., 900"` as strings. They are skipped without a WARN
# rather than parsed into the scale: the steps carry no role names, and 20 of
# that corpus's 67 files fill sourceScale with prose ("desktop-first expressive
# scale").
TYPOGRAPHY_METADATA_KEYS = frozenset({"sourceScale", "weights"})


# Root font size for rem/em conversion. design.md has no document context,
# so em resolves against the root the same as rem.
CSS_ROOT_PX = 16.0

_CSS_LENGTH_RE = re.compile(r"^(-?(?:\d+(?:\.\d+)?|\.\d+))\s*(px|rem|em)?$", re.IGNORECASE)


def _css_length_to_px(value: Any, allow_negative: bool = False) -> Optional[float]:
    """
    ``16`` / ``"16px"`` / ``"2.5rem"`` / ``"1em"`` → pixels, or ``None`` when
    the value is not a plain length (``"2.5vw"``, ``"clamp(...)"``, a bool).
    Whole results come back as ``int`` so the emitted TOML reads ``40``, not
    ``40.0``. Negative lengths are ``None`` unless ``allow_negative``: a font
    size or radius cannot be negative, a spacing token can.

    Shared with :mod:`muriel.design_tokens_import`, which imports from here.
    """
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        px = float(value)
    elif isinstance(value, str):
        m = _CSS_LENGTH_RE.match(value.strip())
        if not m:
            return None
        px = float(m.group(1))
        if (m.group(2) or "px").lower() in ("rem", "em"):
            px *= CSS_ROOT_PX
    else:
        return None
    if not math.isfinite(px) or (px < 0 and not allow_negative):
        return None
    # float(x) == int(x), not x.is_integer(): int.is_integer() is 3.12+.
    return int(px) if px == int(px) else px


_CSS_RELATIVE_RE = re.compile(
    r"^(-?(?:\d+(?:\.\d+)?|\.\d+))\s*(px|rem|em|%)?$", re.IGNORECASE
)


def _per_font_size(
    value: Any,
    size_px: Optional[float],
    unitless_ok: bool,
    positive: bool,
) -> tuple[Optional[float], str]:
    """
    ``value`` as a multiple of the role's own font size: a line-height ratio
    or a letter-spacing in em. Returns ``(multiple, "")`` or ``(None, reason)``
    where ``reason`` completes a WARN.

    ``em`` and ``%`` are already relative to the element's font size, so they
    need no ``size_px`` (``1.5em`` → 1.5, ``150%`` → 1.5; ``%`` is how Figma
    writes letter-spacing). ``px`` and ``rem`` divide by ``size_px``. A bare
    number is a ratio when ``unitless_ok`` (CSS line-height); otherwise only
    zero is meaningful, since CSS letter-spacing requires a unit. Results are
    rounded to 4 decimals so ``20px / 14px`` emits ``1.4286``.
    """
    if isinstance(value, bool):
        return None, "not parseable"
    if isinstance(value, (int, float)):
        n, unit = float(value), None
    elif isinstance(value, str):
        m = _CSS_RELATIVE_RE.match(value.strip())
        if not m:
            return None, "not parseable"
        n, unit = float(m.group(1)), (m.group(2) or "").lower() or None
    else:
        return None, "not parseable"
    if not math.isfinite(n):
        return None, "not parseable"

    if unit is None:
        if not unitless_ok and n != 0:
            return None, "has no unit (needs em, px, rem or %)"
        multiple = n
    elif unit == "em":
        multiple = n
    elif unit == "%":
        multiple = n / 100.0
    else:
        if not size_px:
            return None, "needs a parseable fontSize to convert"
        px = n * CSS_ROOT_PX if unit == "rem" else n
        multiple = px / float(size_px)

    if positive and multiple <= 0:
        return None, "not positive"
    return round(multiple, 4), ""


def _is_number(value: Any) -> bool:
    """A finite int or float, excluding bool (``True`` is an ``int``)."""
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def _first_present(d: dict[str, Any], *keys: str) -> tuple[str, Any]:
    """The first of ``keys`` whose value is not ``None``, as ``(key, value)``.
    Falls back to ``(keys[0], None)`` so callers can name the key in a WARN."""
    for key in keys:
        if d.get(key) is not None:
            return key, d[key]
    return keys[0], None


# Muriel's universal contrast floor — overrides anything an imported spec
# carries. Surfaced as a WARN, not an error: the imported spec's preference
# is recorded; muriel's floor remains the validation gate.
MURIEL_MIN_CONTRAST = 8.0


def _text_pair_warnings(fg: Any, bg: Any) -> list[str]:
    """
    WARN when the imported foreground/background pair misses muriel's floor,
    with the nearest same-hue fix from :func:`muriel.contrast.repair_text_pair`.

    The source colour is kept: brand values are data, and the repaired hex can
    read as a different colour name (orange at 8:1 on cream is a brown), which
    is the brand owner's call. The prefix carries no colon so corpus_audit's
    WARN tally (split on the first ``—`` or ``:``) groups these together.
    """
    from muriel.contrast import repair_text_pair

    try:
        r = repair_text_pair(fg, bg, required=MURIEL_MIN_CONTRAST)
    except (ValueError, TypeError):
        return [
            f"text pair not evaluated for contrast — foreground {fg!r} / "
            f"background {bg!r} did not parse as colours"
        ]
    if r.direction == "none":
        return []
    head = (
        f"text pair below muriel's contrast floor — foreground {fg} on "
        f"background {bg} is {r.ratio_before:.2f}:1 against "
        f"{MURIEL_MIN_CONTRAST:g}:1; "
    )
    if r.repaired is None:
        return [
            head + f"no same-hue fix exists (black and white top out at "
            f"{r.max_ratio:.2f}:1 on this background), so the background has "
            f"to move. Source values kept."
        ]
    verb = "darker" if r.direction == "dark" else "lighter"
    return [
        head + f"nearest same-hue fix is {r.hex} ({r.ratio_after:.2f}:1, "
        f"{verb}; see `muriel contrast --repair`). Source value kept."
    ]


def _stitch_to_muriel_dict(
    frontmatter: dict[str, Any],
    prose: dict[str, str],
    source_path: Path,
) -> tuple[dict[str, Any], list[str]]:
    """
    Translate parsed Stitch design.md content into a muriel brand.toml dict
    suitable for emission via ``_emit_toml``. Returns (toml_dict, warnings).
    """
    warnings: list[str] = []
    out: dict[str, Any] = {}

    # ─── meta ────────────────────────────────────────────────────────────
    name = frontmatter.get("name") or source_path.stem
    slug = re.sub(r"[^a-z0-9_-]+", "-", str(name).lower()).strip("-") or "imported"
    out["meta"] = {
        "name":             str(name),
        "slug":             slug,
        "version":          "1.0.0",
        "owner_repo":       "imported",
        "owner_path":       str(source_path),
        "canonical_source": str(source_path),
        "ownership_rule":   f"Imported from design.md ({source_path.name}); "
                            f"hand-augment with muriel-specific fields as needed.",
    }

    # ─── colors ──────────────────────────────────────────────────────────
    colors_in = frontmatter.get("colors") or {}
    if not isinstance(colors_in, dict):
        warnings.append(f"colors block is not a map; got {type(colors_in).__name__}; skipping")
        colors_in = {}

    colors_out: dict[str, Any] = {}
    aliases: dict[str, str] = {}
    named: dict[str, str] = {}

    # First pass: priority-ordered assignment. For each muriel role, pick the
    # first stitch key (in priority order) that the source supplies. Earlier
    # winners block later candidates from claiming the same muriel role.
    consumed: set[str] = set()
    for stitch_key, muriel_key in STITCH_COLOR_PRIORITY:
        if muriel_key in colors_out:
            continue
        value = colors_in.get(stitch_key)
        if isinstance(value, str):
            colors_out[muriel_key] = value
            consumed.add(stitch_key)

    # Second pass: everything else (priority-list losers AND keys not in the
    # priority list at all) becomes a free-form alias so the brand author
    # can still reach `colors.surface-soft` etc. by their original names.
    for stitch_key, value in colors_in.items():
        if stitch_key in consumed:
            continue
        if not isinstance(value, str):
            warnings.append(f"colors.{stitch_key} is not a string ({value!r}); skipping")
            continue
        named[stitch_key] = value
        aliases[stitch_key] = value

    # muriel.colors REQUIRES background + foreground; default if missing.
    # WARN messages remain stable so corpus_audit can detect default-injection
    # by string match (see ``muriel.tools.corpus_audit.audit_file``).
    bg_defaulted = "background" not in colors_out
    fg_defaulted = "foreground" not in colors_out
    if bg_defaulted:
        colors_out["background"] = "#0a0a0f"
        warnings.append("colors.surface (background) missing in source — defaulted to #0a0a0f")
    if fg_defaulted:
        colors_out["foreground"] = "#e6e4d2"
        warnings.append("colors.on-surface (foreground) missing in source — defaulted to #e6e4d2")

    # A both-defaulted pair is muriel's contrast, not the brand's — same
    # rule corpus_audit applies before claiming pass/fail.
    if not (bg_defaulted and fg_defaulted):
        warnings.extend(
            _text_pair_warnings(colors_out["foreground"], colors_out["background"])
        )

    if named:
        colors_out["named"] = named
    if aliases:
        colors_out["aliases"] = aliases

    out["colors"] = colors_out

    # ─── typography ──────────────────────────────────────────────────────
    type_in = frontmatter.get("typography") or {}
    if not isinstance(type_in, dict):
        warnings.append(f"typography block is not a map; got {type(type_in).__name__}; skipping")
        type_in = {}

    typography_out: dict[str, Any] = {}
    scale_out: dict[str, dict[str, Any]] = {}
    scale_source: dict[str, str] = {}        # muriel role → stitch role that set it
    families_seen: list[tuple[str, str, str]] = []   # (stitch role, key, family)

    for stitch_role, role_def in type_in.items():
        if not isinstance(role_def, dict):
            if stitch_role in TYPOGRAPHY_METADATA_KEYS:
                continue
            warnings.append(f"typography.{stitch_role} is not a map; skipping")
            continue
        muriel_role = STITCH_TYPE_TO_MURIEL.get(stitch_role, stitch_role)
        scale_entry: dict[str, Any] = {}
        # A value that is present but unusable gets a WARN, never a silent drop.
        size_key, size = _first_present(role_def, "fontSize", "size")
        if size is not None:
            # "16px" → 16, "2.5rem" → 40
            size_px = _css_length_to_px(size)
            if size_px is None:
                warnings.append(
                    f"typography.{stitch_role}.{size_key} {size!r} not parseable; skipping size"
                )
            else:
                scale_entry["size"] = size_px
        weight_key, weight = _first_present(role_def, "fontWeight", "weight")
        if weight is not None and not _is_number(weight):
            warnings.append(
                f"typography.{stitch_role}.{weight_key} {weight!r} not numeric; skipping weight"
            )
            weight = None
        if weight is not None:
            scale_entry["weight"] = int(weight)
        # lineHeight and letterSpacing are relative to this role's font size:
        # brand.toml stores a unitless ratio and an em value, the same units
        # dtcg_export writes back out.
        role_size_px = scale_entry.get("size")
        lh_key, lh_raw = _first_present(role_def, "lineHeight", "line_height")
        line_height = None
        if lh_raw is not None:
            line_height, reason = _per_font_size(
                lh_raw, role_size_px, unitless_ok=True, positive=True
            )
            if line_height is None:
                warnings.append(
                    f"typography.{stitch_role}.{lh_key} {lh_raw!r} {reason}; skipping line height"
                )
            else:
                scale_entry["line_height"] = line_height
        ls_key, ls_raw = _first_present(role_def, "letterSpacing", "letter_spacing")
        tracking = None
        if isinstance(ls_raw, str) and ls_raw.strip().lower() == "normal":
            tracking = 0.0
        elif ls_raw is not None:
            tracking, reason = _per_font_size(
                ls_raw, role_size_px, unitless_ok=False, positive=False
            )
            if tracking is None:
                warnings.append(
                    f"typography.{stitch_role}.{ls_key} {ls_raw!r} {reason}; skipping letter spacing"
                )
        if tracking is not None:
            scale_entry["tracking_em"] = tracking
        if scale_entry:
            if muriel_role in scale_source:
                warnings.append(
                    f"typography.{stitch_role} and typography.{scale_source[muriel_role]} "
                    f"both map to scale role '{muriel_role}'; keeping typography.{stitch_role}"
                )
            scale_out[muriel_role] = scale_entry
            scale_source[muriel_role] = stitch_role

        # Surface body / mono / display family at the typography top level
        family_key, family = _first_present(role_def, "fontFamily", "family")
        if family is not None and not (isinstance(family, str) and family.strip()):
            warnings.append(
                f"typography.{stitch_role}.{family_key} {family!r} not a font name; skipping family"
            )
            family = None
        if family is not None:
            families_seen.append((stitch_role, family_key, family))
            if muriel_role == "body":
                typography_out["body_family"] = family
            elif muriel_role == "mono":
                typography_out["mono_family"] = family
            elif muriel_role in ("h1", "display"):
                typography_out["display_family"] = family
                if weight is not None:
                    typography_out["display_weight"] = int(weight)
                if line_height is not None:
                    typography_out["display_line_height"] = float(line_height)
                if tracking is not None:
                    typography_out["display_letter_spacing_em"] = tracking
            elif _MONO_FAMILY_RE.search(family):
                typography_out.setdefault("mono_family", family)

    # A family that reached no slot (or lost one to a later role) is a drop.
    kept_families = {
        typography_out.get(k) for k in ("body_family", "display_family", "mono_family")
    }
    for stitch_role, family_key, family in families_seen:
        if family not in kept_families:
            warnings.append(
                f"typography.{stitch_role}.{family_key} {family!r} not kept; "
                f"muriel keeps only body, display and mono families"
            )

    if scale_out:
        typography_out["scale"] = scale_out
    if typography_out:
        out["typography"] = typography_out

    # ─── radii ───────────────────────────────────────────────────────────
    rounded_block = "rounded" if frontmatter.get("rounded") else "radii"
    rounded_in = frontmatter.get(rounded_block) or {}
    if not isinstance(rounded_in, dict):
        warnings.append(
            f"{rounded_block} block is not a map; got {type(rounded_in).__name__}; skipping"
        )
        rounded_in = {}
    radii_out: dict[str, Any] = {}
    for key, value in rounded_in.items():
        radius_px = _css_length_to_px(value)
        if radius_px is None:
            warnings.append(f"{rounded_block}.{key} {value!r} not parseable; skipping radius")
            continue
        # StyleGuide.radii is dict[str, int]; round like design_tokens_import.
        radii_out[key] = int(round(radius_px))
    if radii_out:
        out["radii"] = radii_out

    # ─── elevation ───────────────────────────────────────────────────────
    elevation_in = frontmatter.get("elevation") or {}
    if isinstance(elevation_in, dict) and elevation_in:
        # Stitch's elevation isn't formalized — preserve as-is for muriel to
        # interpret per channel.
        out["elevation"] = {
            k: v for k, v in elevation_in.items()
            if isinstance(v, (str, int, float, dict))
        }

    # ─── motion ──────────────────────────────────────────────────────────
    motion_in = frontmatter.get("motion") or {}
    if isinstance(motion_in, dict) and motion_in:
        # Pass through string durations/easing curves; muriel.Motion has its
        # own defaults — these become an override block in the brand.toml.
        out["motion"] = {k: str(v) for k, v in motion_in.items() if v is not None}

    # ─── a11y / contrast policy ──────────────────────────────────────────
    contrast_in = frontmatter.get("contrast") or {}
    imported_min = None
    if isinstance(contrast_in, dict):
        imported_min = contrast_in.get("minimum") or contrast_in.get("min_contrast")
    if isinstance(imported_min, (int, float)) and imported_min < MURIEL_MIN_CONTRAST:
        warnings.append(
            f"imported contrast.minimum is {imported_min} — below muriel's 8.0 floor. "
            f"Imported preference recorded; muriel will still validate against 8.0."
        )

    a11y: dict[str, Any] = {
        "min_contrast_ratio": MURIEL_MIN_CONTRAST,
    }
    if imported_min is not None and isinstance(imported_min, (int, float)):
        a11y["imported_min_contrast_ratio"] = float(imported_min)
    out["a11y"] = a11y

    # ─── rules (Do's and Don'ts) ─────────────────────────────────────────
    rules_text = None
    for title, content in prose.items():
        norm = title.lower().replace("'", "").replace("'", "")
        if "do" in norm and "dont" in norm:
            rules_text = content
            break
        if norm in ("rules", "guidelines"):
            rules_text = content
            break
    if rules_text:
        out["rules"] = {
            "imported_dos_donts": rules_text,
        }

    # ─── components (preserved as prose) ──────────────────────────────────
    components_text = prose.get("Components") or prose.get("components")
    if components_text:
        out.setdefault("rules", {})["imported_components"] = components_text

    return out, warnings


# ─── TOML emission (zero-dep) ─────────────────────────────────────────────


def _toml_escape_string(s: str) -> str:
    """Escape a string for TOML basic string output (single-line, double-quoted)."""
    s = s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t")
    return f'"{s}"'


def _toml_emit_value(v: Any) -> str:
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if v is None:
        # TOML has no null — skip at the caller. Defensive return.
        return '""'
    if isinstance(v, str):
        if "\n" in v:
            # Use a triple-quoted basic string (multi-line) for prose blocks
            escaped = v.replace("\\", "\\\\").replace('"""', '\\"\\"\\"')
            return f'"""\n{escaped}\n"""'
        return _toml_escape_string(v)
    if isinstance(v, list):
        parts = [_toml_emit_value(x) for x in v]
        return "[" + ", ".join(parts) + "]"
    raise TypeError(f"unsupported TOML value type: {type(v).__name__}")


def _is_inline_table(d: dict) -> bool:
    """Decide whether a dict should emit as an inline { } table or its own [section]."""
    if not d:
        return True
    # If any value is itself a dict, it has to be a section (TOML rules)
    for v in d.values():
        if isinstance(v, dict):
            return False
    # Short flat dicts → inline; long ones → section
    return len(d) <= 4 and all(isinstance(v, (str, int, float, bool)) for v in d.values())


_DEFAULT_TOML_HEADER = (
    "# Generated by `muriel import` from a design.md source.\n"
    "# Hand-augment with muriel-specific fields (semantic states, viz palette,\n"
    "# logo lockups, ring gradients, voice) as needed for richer composites.\n"
)


def _emit_toml(data: dict[str, Any], header: Optional[str] = None) -> str:
    """Emit a brand.toml string from a nested dict. Subset of TOML — strings,
    numbers, booleans, lists of those, nested tables. No arrays-of-tables.

    ``header`` overrides the leading comment block (e.g. for a different
    importer). Defaults to the design.md provenance note.
    """
    lines: list[str] = []
    lines.append(_DEFAULT_TOML_HEADER if header is None else header)

    def emit_section(prefix: str, body: dict[str, Any]) -> None:
        # Emit non-dict scalars first
        scalars = {k: v for k, v in body.items() if not isinstance(v, dict)}
        sub_dicts = {k: v for k, v in body.items() if isinstance(v, dict)}
        if prefix:
            lines.append(f"\n[{prefix}]")
        for k, v in scalars.items():
            if v is None:
                continue
            lines.append(f"{k} = {_toml_emit_value(v)}")
        for k, sub in sub_dicts.items():
            sub_prefix = f"{prefix}.{k}" if prefix else k
            emit_section(sub_prefix, sub)

    # Top-level scalars
    top_scalars = {k: v for k, v in data.items() if not isinstance(v, dict)}
    for k, v in top_scalars.items():
        if v is not None:
            lines.append(f"{k} = {_toml_emit_value(v)}")
    # Top-level sections
    for k, v in data.items():
        if isinstance(v, dict):
            emit_section(k, v)

    return "\n".join(lines).rstrip() + "\n"


# ─── Prose-only design.md ─────────────────────────────────────────────────
#
# Stitch's design-md and taste-design skills (google-labs-code/stitch-skills)
# still emit the earlier DESIGN.md shape: no frontmatter, a `# Design System:
# <name>` title, and colours as bullets like
#
#     - **Charcoal Ink** (#18181B) — Primary text. Zinc-950 depth
#
# The role text is free prose, so roles are inferred from it and every
# inference is named in a WARN: the brand author should confirm them.

PROSE_FALLBACK_WARNING = (
    "no YAML frontmatter — colours read from prose `**Name** (#hex) — role` "
    "lines; background, foreground and accent inferred from the role text"
)

_PROSE_TITLE_RE = re.compile(r"^#\s+(?:Design System:\s*)?(.+?)\s*$", flags=re.MULTILINE)

# Bold name, then the value in parentheses, then a dash (hyphen, en or em)
# and the role. Values that are not hex (rgba shadows, borders) are matched
# so they can be reported as skipped rather than silently dropped.
_PROSE_COLOR_RE = re.compile(
    r"^\s*[-*]\s+\*\*(?P<name>[^*]+?)\*\*\s*"
    r"\((?P<value>#[0-9A-Fa-f]{3,8}|rgba?\([^)]*\))\)\s*"
    r"[-–—:]\s*(?P<role>.+?)\s*$",
    flags=re.MULTILINE,
)

# Role-text patterns, checked in order; the first colour whose role matches
# claims the slot. "Primary background" before any "background" so a card
# colour described as "card backgrounds" doesn't win the page surface.
_PROSE_ROLE_PATTERNS: list[tuple[str, list[re.Pattern[str]]]] = [
    ("background", [re.compile(r"\bprimary background\b", re.IGNORECASE),
                    re.compile(r"\b(?:page|canvas) background\b", re.IGNORECASE)]),
    ("foreground", [re.compile(r"\bprimary text\b", re.IGNORECASE),
                    re.compile(r"\bbody text\b", re.IGNORECASE)]),
    ("accent",     [re.compile(r"\b(?:sole|primary|single)\b[^.]*\baccent\b", re.IGNORECASE),
                    re.compile(r"\bprimary (?:cta|action)s?\b", re.IGNORECASE)]),
]


def _prose_slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _frontmatter_from_prose(body: str) -> tuple[dict[str, Any] | None, list[str]]:
    """
    Build a frontmatter-shaped dict from a prose-only design.md.

    Returns ``(None, [])`` when the body has no colour bullets, so the caller
    can raise the usual no-frontmatter error. Otherwise returns
    ``({"name": ..., "colors": {...}}, warnings)``. Colours are keyed by their
    slugged prose name; the inferred roles are added under the Stitch keys
    ``background`` / ``foreground`` / ``accent`` so the normal priority
    mapping picks them up. Typography, radii and the rest stay in the prose
    sections — their prose is too varied to read reliably.
    """
    # Prefer the Color section when the document has one: other sections
    # repeat palette names in prompts and examples.
    sections = _parse_prose_sections(body)
    color_text = next(
        (content for title, content in sections.items() if re.search(r"colou?r", title, re.IGNORECASE)),
        body,
    )
    entries = [m.groupdict() for m in _PROSE_COLOR_RE.finditer(color_text)]
    if not entries:
        return None, []

    warnings = [PROSE_FALLBACK_WARNING]
    colors: dict[str, str] = {}
    hex_entries: list[dict[str, str]] = []
    for e in entries:
        if not e["value"].startswith("#"):
            warnings.append(
                f"prose colour {e['name']!r} skipped: {e['value']} is not a hex "
                f"value (muriel brand colours are opaque hex)"
            )
            continue
        key = _prose_slug(e["name"])
        if key in colors:
            continue
        colors[key] = e["value"].lower()
        hex_entries.append(e)

    for slot, patterns in _PROSE_ROLE_PATTERNS:
        winner = next(
            (e for pat in patterns for e in hex_entries if pat.search(e["role"])),
            None,
        )
        if winner is None:
            continue
        colors[slot] = winner["value"].lower()
        warnings.append(
            f"prose role inferred: {slot} = {winner['name']} ({winner['value']}) "
            f"from {winner['role'][:60]!r}"
        )

    title = _PROSE_TITLE_RE.search(body)
    frontmatter: dict[str, Any] = {"colors": colors}
    if title:
        frontmatter["name"] = title.group(1)
    return frontmatter, warnings


# ─── Public API ───────────────────────────────────────────────────────────


def parse_design_md(
    text: str,
    source: Optional[Path] = None,
) -> tuple[dict[str, Any], list[str]]:
    """
    Parse a design.md *string* into the brand.toml dict structure.

    Non-IO counterpart of :func:`import_design_md` — for in-memory work
    (corpus audits, batch ingest, tests). Returns ``(toml_dict, warnings)``.
    Without frontmatter, falls back to the prose colour bullets of Stitch's
    earlier shape (see :func:`_frontmatter_from_prose`); raises
    ``ValueError`` when there is neither.
    """
    fm_text, body = _split_frontmatter(text)
    if not fm_text:
        # Stitch's earlier, prose-only shape: no frontmatter, colours written
        # as `**Name** (#hex) — role` bullets. Read those before giving up.
        frontmatter, prose_warnings = _frontmatter_from_prose(body)
        if frontmatter is None:
            suffix = f" in {source}" if source else ""
            raise ValueError(
                f"no YAML frontmatter found between --- markers{suffix}, and no "
                "`**Name** (#hex) — role` colour lines to read instead; "
                "design.md import requires the Stitch frontmatter shape."
            )
        prose = _parse_prose_sections(body)
        toml_dict, warnings = _stitch_to_muriel_dict(
            frontmatter, prose, source or Path("<memory>")
        )
        return toml_dict, prose_warnings + warnings
    frontmatter = _parse_yaml_frontmatter(fm_text)
    prose = _parse_prose_sections(body)
    return _stitch_to_muriel_dict(frontmatter, prose, source or Path("<memory>"))


def import_design_md(input_path: Path, output_path: Optional[Path] = None) -> tuple[Path, list[str]]:
    """
    Read a design.md file, translate to a muriel brand.toml, write to
    ``output_path`` (default: ./brand.toml). Returns (output_path, warnings).
    """
    text = input_path.read_text()
    toml_dict, warnings = parse_design_md(text, source=input_path)

    output = output_path or Path("brand.toml")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(_emit_toml(toml_dict))
    return output, warnings


# ─── CLI ──────────────────────────────────────────────────────────────────


def _print_help() -> None:
    print(
        "muriel import — convert a Google Stitch design.md into a muriel brand.toml\n"
        "\n"
        "Usage:\n"
        "  muriel import <design.md> [--out <brand.toml>]\n"
        "\n"
        "Options:\n"
        "  --out PATH   Output brand.toml path (default: ./brand.toml)\n"
        "  -h, --help   Show this message\n"
        "\n"
        "Lossy: design.md's flat schema can't express muriel's semantic states,\n"
        "ring gradients, viz palettes, or typed iconography. Those stay absent\n"
        "after import; hand-augment as needed. WARNs print to stderr when the\n"
        "imported spec specifies below muriel's universal 8:1 contrast floor,\n"
        "or when its foreground/background pair misses 8:1 (with the nearest\n"
        "same-hue fix; the source colour is kept).\n"
    )


def _main(argv: Optional[Sequence[str]] = None) -> int:
    args = list(argv) if argv is not None else sys.argv[1:]
    if not args or args[0] in ("-h", "--help", "help"):
        _print_help()
        return 0

    input_path: Optional[Path] = None
    output_path: Optional[Path] = None
    i = 0
    while i < len(args):
        a = args[i]
        if a in ("--out", "-o"):
            if i + 1 >= len(args):
                print("muriel import: --out requires a path", file=sys.stderr)
                return 2
            output_path = Path(args[i + 1])
            i += 2
            continue
        if a.startswith("-"):
            print(f"muriel import: unknown flag {a!r}", file=sys.stderr)
            return 2
        if input_path is None:
            input_path = Path(a)
            i += 1
            continue
        print(f"muriel import: unexpected positional argument {a!r}", file=sys.stderr)
        return 2

    if input_path is None:
        print("muriel import: input path required", file=sys.stderr)
        _print_help()
        return 2
    if not input_path.exists():
        print(f"muriel import: {input_path} does not exist", file=sys.stderr)
        return 2

    try:
        out, warnings = import_design_md(input_path, output_path)
    except (ValueError, OSError) as exc:
        print(f"muriel import: {exc}", file=sys.stderr)
        return 1

    for w in warnings:
        print(f"WARN: {w}", file=sys.stderr)
    print(f"Wrote {out}")
    return 0


if __name__ == "__main__":
    sys.exit(_main())
