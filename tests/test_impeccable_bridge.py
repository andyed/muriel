"""Pinned Impeccable 4.9.2 process contract, without network or browser dependencies.

Fixtures follow crates/foundation/src/findings.rs and crates/detect/src/cli.rs
at upstream d41d986. Real CLI checks are separate from these process doubles.
"""
import contextlib
import io
import json
import subprocess
import unittest
from unittest.mock import patch

from muriel.tools import impeccable_bridge as bridge


PRIMARY = {
    "antipattern": "tiny-text", "name": "Tiny text",
    "description": "Text below the detector's size floor", "severity": "warning",
    "category": "quality", "file": "page.html", "line": 7,
    "snippet": '<p class="caption">small</p>',
}
ADVISORY = {
    "antipattern": "em-dash-overuse", "name": "Em dash overuse",
    "description": "Repeated em dashes", "severity": "advisory",
    "category": "slop", "file": "page.html", "line": 9,
    "snippet": "first — second — third", "advisory": True,
}


class BridgeTests(unittest.TestCase):
    def run_scan(self, code=0, payload=None, stderr="", stdout=None):
        proc = subprocess.CompletedProcess(
            [], code, stdout if stdout is not None else json.dumps(payload or []), stderr,
        )
        with patch.object(bridge.subprocess, "run", return_value=proc) as run:
            result = bridge.detect("page.html", npx_path="test-npx", timeout=17)
        return result, run

    def test_pins_package_and_preserves_target_as_one_argument(self):
        result, run = self.run_scan()
        self.assertTrue(result.available)
        run.assert_called_once_with(
            ["test-npx", "--yes", "impeccable@4.9.2", "detect", "page.html", "--json"],
            capture_output=True, text=True, timeout=17, check=False,
        )

    def test_completed_empty_scan_does_not_claim_visual_pass(self):
        result, _ = self.run_scan()
        self.assertTrue(result)
        md = bridge.format_markdown(result)
        self.assertIn("No findings returned", md)
        self.assertIn("not a visual or usability pass", md)
        self.assertNotIn("27-rule", md)

    def test_primary_findings_exit_two_is_completed(self):
        result, _ = self.run_scan(2, [PRIMARY])
        self.assertTrue(result)
        self.assertEqual(result.findings, [PRIMARY])
        md = bridge.format_markdown(result)
        for text in ["tiny-text", "page.html:7", "&lt;p", "Findings (1)"]:
            self.assertIn(text, md)

    def test_exit_one_empty_array_is_not_clean(self):
        result, _ = self.run_scan(1, [], "could not read page.html")
        self.assertFalse(result)
        self.assertEqual(result.exit_code, 1)
        md = bridge.format_markdown(result)
        self.assertIn("No clean result established", md)
        self.assertIn("could not read page.html", md)
        self.assertNotIn("No findings returned", md)

    def test_partial_findings_survive_operational_failure(self):
        result, _ = self.run_scan(1, [PRIMARY], "second target failed")
        self.assertFalse(result)
        self.assertEqual(result.findings, [PRIMARY])
        md = bridge.format_markdown(result)
        self.assertIn("partial", md)
        self.assertIn("tiny-text", md)
        self.assertIn("second target failed", md)

    def test_advisory_only_exit_zero_is_completed_not_primary(self):
        result, _ = self.run_scan(0, [ADVISORY])
        self.assertTrue(result)
        md = bridge.format_markdown(result)
        self.assertIn("Advisories (1; non-blocking)", md)
        self.assertNotIn("**Findings", md)

    def test_mixed_findings_partition_without_loss(self):
        result, _ = self.run_scan(2, [PRIMARY, ADVISORY])
        md = bridge.format_markdown(result)
        self.assertIn("Findings (1)", md)
        self.assertIn("Advisories (1; non-blocking)", md)
        self.assertEqual(len(result.findings), 2)

    def test_diagnostics_survive_success(self):
        result, _ = self.run_scan(stderr="Some files used regex only")
        self.assertTrue(result)
        self.assertIn("Some files used regex only", bridge.format_markdown(result))

    def test_unknown_exit_is_not_clean_even_with_valid_json(self):
        for code in [-9, 3, 127]:
            with self.subTest(code=code):
                result, _ = self.run_scan(code)
                self.assertFalse(result)
                self.assertIn("incomplete", bridge.format_markdown(result))

    def test_status_and_findings_must_agree(self):
        for code, findings in [(0, [PRIMARY]), (2, []), (2, [ADVISORY])]:
            with self.subTest(code=code, findings=findings):
                result, _ = self.run_scan(code, findings)
                self.assertFalse(result)
                self.assertIn("disagrees", result.error)

    def test_malformed_or_unknown_json_cannot_pass(self):
        for output in ["", "npm banner\n[]", "null", "{}", '{"error":"failed"}',
                       '{"findings":[]}', '[{"antipattern":"tiny-text"}]', '[3]']:
            with self.subTest(output=output):
                result, _ = self.run_scan(stdout=output)
                self.assertFalse(result)
                self.assertIn("No clean result established", bridge.format_markdown(result))

    def test_missing_npx_is_optional_and_quiet(self):
        with patch.object(bridge.shutil, "which", return_value=None):
            result = bridge.detect("page.html")
        self.assertFalse(result)
        self.assertEqual(bridge.format_markdown(result), "")
        self.assertIn("npx not found", bridge.format_markdown(result, verbose=True))

    def test_spawn_error_is_optional(self):
        with patch.object(bridge.subprocess, "run", side_effect=OSError("missing")):
            result = bridge.detect("page.html", npx_path="missing")
        self.assertFalse(result)
        self.assertIn("invocation failed", result.error)

    def test_timeout_is_visible_by_default(self):
        with patch.object(bridge.subprocess, "run", side_effect=subprocess.TimeoutExpired("npx", 1)):
            result = bridge.detect("page.html", npx_path="npx", timeout=1)
        self.assertFalse(result)
        self.assertIn("timed out", bridge.format_markdown(result))

    def test_fast_refuses_before_starting_any_process(self):
        with patch.object(bridge.subprocess, "run") as run:
            result = bridge.detect("https://example.invalid", fast=True)
        run.assert_not_called()
        self.assertFalse(result)
        self.assertIn("--fast is unsupported", bridge.format_markdown(result))

    def test_markdown_escapes_all_finding_cells(self):
        finding = {**PRIMARY, "antipattern": "rule|id", "severity": "warn|ing",
                   "file": "<file>|name", "description": "<script>bad</script>|text"}
        result = bridge.BridgeResult(True, findings=[finding])
        md = bridge.format_markdown(result)
        self.assertNotIn("<script>", md)
        self.assertIn("rule&#124;id", md)
        self.assertIn("warn&#124;ing", md)
        self.assertIn("&lt;file&gt;&#124;name:7", md)

    def test_cli_json_keeps_status_partial_findings_and_provenance(self):
        result, _ = self.run_scan(1, [PRIMARY], "scan failed")
        output = io.StringIO()
        with patch.object(bridge, "detect", return_value=result), contextlib.redirect_stdout(output):
            code = bridge._main(["page.html", "--json"])
        value = json.loads(output.getvalue())
        self.assertEqual(code, 1)
        self.assertFalse(value["available"])
        self.assertEqual(value["exit_code"], 1)
        self.assertEqual(value["detector_version"], "4.9.2")
        self.assertEqual(value["findings"], [PRIMARY])
        self.assertEqual(value["diagnostics"], "scan failed")

    def test_cli_completed_findings_keep_bridge_exit_zero(self):
        result, _ = self.run_scan(2, [PRIMARY])
        with patch.object(bridge, "detect", return_value=result), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(bridge._main(["page.html"]), 0)

    def test_no_attribution_omits_link(self):
        result, _ = self.run_scan()
        self.assertNotIn(bridge.IMPECCABLE_REPO, bridge.format_markdown(result, attribution=False))

    def test_existing_selftest_entrypoint(self):
        self.assertEqual(bridge._selftest(), 0)


if __name__ == "__main__":
    unittest.main()
