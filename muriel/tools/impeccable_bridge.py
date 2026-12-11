"""Optional, version-pinned Impeccable pre-scan for muriel-critique.

The 4.9.2 detector emits a JSON finding array: exit 0 means completed with
no primary findings, 2 means completed with findings, and 1 means incomplete.
Source contract (reviewed 2026-11-17):
https://github.com/pbakaus/impeccable/blob/d41d986/crates/detect/src/cli.rs
https://github.com/pbakaus/impeccable/blob/d41d986/crates/foundation/src/findings.rs

Missing npx stays optional and quiet. Failed or partial scans are explicit,
retain any findings, and never become a clean report. npx may download the
pinned package; no dependency is added to Muriel itself. Local files receive
static analysis; URL targets require a browser. Neither establishes usability.

The detector is pbakaus/impeccable's (Apache-2.0). This is an independent
Python invocation, parsing and presentation adapter, not vendored detector code.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from typing import Any, Optional, Union

IMPECCABLE_REPO = "https://github.com/pbakaus/impeccable"
IMPECCABLE_VERSION = "4.9.2"
IMPECCABLE_PACKAGE = f"impeccable@{IMPECCABLE_VERSION}"

__all__ = ["BridgeResult", "detect", "format_markdown"]


@dataclass
class BridgeResult:
    """available means a completed scan with valid output, not a passing UI.

    Incomplete scans may still carry findings. exit_code is the upstream
    status; the bridge CLI retains its own 0=completed / 1=unavailable contract.
    diagnostics preserves stderr, including coverage and deprecation notices.
    """

    available: bool
    findings: list[dict[str, Any]] = field(default_factory=list)
    error: str = ""
    raw: Union[dict[str, Any], list[Any], str, None] = None
    target: str = ""
    exit_code: Optional[int] = None
    diagnostics: str = ""
    detector_version: str = IMPECCABLE_VERSION

    def __bool__(self) -> bool:
        return self.available


def detect(
    target: str,
    *,
    fast: bool = False,
    timeout: float = 120.0,
    npx_path: Optional[str] = None,
) -> BridgeResult:
    """Run the pinned detector. All execution/protocol failures return a result.

    ``fast`` remains a recognized legacy argument but is rejected without
    launching anything: upstream ignores it, so it cannot promise a browser-
    free scan. Use a local file/directory for static analysis, a URL for rendered
    analysis. ``npx_path`` can override executable discovery.
    """
    if fast:
        return BridgeResult(
            available=False, target=target,
            error="--fast is unsupported: Impeccable ignores it. Use a local "
                  "file/directory for static analysis or a URL for a browser scan.",
            diagnostics="Scan not started: legacy --fast cannot skip browser work.",
        )
    npx = npx_path if npx_path is not None else shutil.which("npx")
    if not npx:
        return BridgeResult(
            available=False, target=target, error="npx not found on PATH",
        )
    cmd = [npx, "--yes", IMPECCABLE_PACKAGE, "detect", target, "--json"]
    try:
        proc = subprocess.run(
            cmd, capture_output=True, text=True, timeout=timeout, check=False,
        )
    except subprocess.TimeoutExpired:
        return BridgeResult(
            available=False, target=target,
            error=f"impeccable timed out after {timeout:.0f}s",
            diagnostics="Scan did not complete before the timeout.",
        )
    except OSError as exc:
        return BridgeResult(
            available=False, target=target,
            error=f"impeccable invocation failed: {exc}",
        )

    result = BridgeResult(
        available=False, target=target, exit_code=proc.returncode,
        diagnostics=proc.stderr.strip(),
    )
    stdout = proc.stdout.strip()
    if not stdout:
        result.error = "impeccable produced no JSON"
        return result
    try:
        result.raw = json.loads(stdout)
    except json.JSONDecodeError as exc:
        result.raw = stdout
        result.error = f"impeccable JSON unparseable: {exc}"
        return result
    try:
        result.findings = _extract_findings(result.raw)
    except ValueError as exc:
        result.error = str(exc)
        return result

    # Findings from completed targets never conceal a failed target. In
    # particular, exit 1 plus [] must not be interpreted as a clean scan.
    if proc.returncode not in (0, 2):
        result.error = f"impeccable scan incomplete (exit {proc.returncode})"
        return result
    primary = [f for f in result.findings if not _is_advisory(f)]
    if (proc.returncode == 0 and primary) or (proc.returncode == 2 and not primary):
        result.error = "impeccable exit status disagrees with its findings"
        return result
    result.available = True
    return result


def _extract_findings(parsed: Any) -> list[dict[str, Any]]:
    """Validate the pinned array contract; unknown shapes cannot mean clean."""
    if not isinstance(parsed, list):
        raise ValueError("impeccable expected a JSON finding array")
    for f in parsed:
        if not isinstance(f, dict) or any(
            not isinstance(f.get(key), str) or not f[key]
            for key in ("antipattern", "description", "severity")
        ):
            raise ValueError("impeccable returned an invalid finding")
    return parsed


def _is_advisory(finding: dict[str, Any]) -> bool:
    return finding.get("advisory") is True or finding.get("severity") == "advisory"


def _cell(value: Any, limit: int = 180) -> str:
    text = " ".join(str(value).split())
    if len(text) > limit:
        text = text[:limit - 1].rstrip() + "…"
    # Escape every table cell, including source-controlled paths and snippets.
    return (text.replace("&", "&amp;").replace("<", "&lt;")
            .replace(">", "&gt;").replace("|", "&#124;").replace("`", "&#96;"))


def _finding_table(findings: list[dict[str, Any]]) -> list[str]:
    rows = ["| Rule | Severity | Where | What | Evidence |",
            "|---|---|---|---|---|"]
    for f in findings:
        where = str(f.get("file") or f.get("selector") or "—")
        if f.get("line"):
            where += f":{f['line']}"
        if f.get("file") and f.get("selector"):
            where += f" ({f['selector']})"
        values = [f.get("antipattern") or f.get("name") or "?",
                  f.get("severity", "—"), where,
                  f.get("description", "—"), f.get("snippet") or "—"]
        rows.append("| " + " | ".join(_cell(v) for v in values) + " |")
    return rows


def format_markdown(
    result: BridgeResult, *, attribution: bool = True, verbose: bool = False,
) -> str:
    """Report completion separately from findings and non-blocking advisories.

    A missing executable is quiet unless verbose. Once a scan starts, failures
    and diagnostics are visible even when no findings were returned.
    """
    if (not result.available and not verbose and result.exit_code is None
            and not result.diagnostics and not result.findings):
        return ""
    out = [f"### Deterministic pre-scan — impeccable {result.detector_version}",
           "", f"Target: {_cell(result.target, 500)}", ""]
    if not result.available:
        out.append(f"**Scan unavailable or incomplete:** {_cell(result.error, 500)}")
        out.append("No clean result established; any findings below are partial.")
    elif not result.findings:
        out.append("No findings returned by this scan. This is not a visual or usability pass.")
    primary = [f for f in result.findings if not _is_advisory(f)]
    advisory = [f for f in result.findings if _is_advisory(f)]
    if primary:
        out.extend(["", f"**Findings ({len(primary)})**", ""])
        out.extend(_finding_table(primary))
    if advisory:
        out.extend(["", f"**Advisories ({len(advisory)}; non-blocking)**", ""])
        out.extend(_finding_table(advisory))
    if result.diagnostics:
        out.extend(["", f"Detector diagnostics: {_cell(result.diagnostics, 2000)}"])
    if attribution:
        out.extend(["", f"Detector: [pbakaus/impeccable]({IMPECCABLE_REPO}) "
                    f"(Apache-2.0), pinned to {result.detector_version}."])
    return "\n".join(out) + "\n"


def _selftest() -> int:
    """Small offline smoke check; process/contract regressions live in tests/."""
    assert _extract_findings([]) == []
    try:
        _extract_findings({"error": "scan failed"})
    except ValueError:
        pass
    else:
        raise AssertionError("an unknown JSON shape must not pass")
    partial = BridgeResult(False, target="missing.html", exit_code=1,
                           error="scan failed")
    assert "No clean result established" in format_markdown(partial)
    assert format_markdown(BridgeResult(False, error="npx missing")) == ""
    assert not detect("unused", npx_path="")
    return 0


def _main(argv: list[str]) -> int:
    import argparse
    from dataclasses import asdict

    p = argparse.ArgumentParser(
        prog="python -m muriel.tools.impeccable_bridge",
        description=f"Optional Impeccable {IMPECCABLE_VERSION} deterministic pre-scan.",
    )
    p.add_argument("target", nargs="?", help="local file/directory or browser URL")
    p.add_argument("--fast", action="store_true",
                   help="legacy option: rejected because upstream no longer skips rendering")
    p.add_argument("--json", action="store_true", help="emit findings and scan status as JSON")
    p.add_argument("--no-attribution", action="store_true")
    p.add_argument("--verbose", action="store_true", help="also report missing executables")
    p.add_argument("--timeout", type=float, default=120.0)
    p.add_argument("--selftest", action="store_true")
    args = p.parse_args(argv)
    if args.selftest:
        _selftest()
        print("muriel.tools.impeccable_bridge: selftest passed", file=sys.stderr)
        return 0
    if not args.target:
        p.print_help()
        return 2
    result = detect(args.target, fast=args.fast, timeout=args.timeout)
    if args.json:
        print(json.dumps(asdict(result), indent=2))
    else:
        sys.stdout.write(format_markdown(
            result, attribution=not args.no_attribution, verbose=args.verbose,
        ))
    return 0 if result.available else 1


if __name__ == "__main__":
    sys.exit(_main(sys.argv[1:]))
