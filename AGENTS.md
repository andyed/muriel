# Muriel repository guide

`CLAUDE.md` is the canonical repository guide. `AGENTS.md` is an identical
regular-file copy so both harnesses can read the invariants on hosts that cannot
open checkout symlinks. Edit this file, copy it to `AGENTS.md`, and run the parity
test. Load task-specific material from the canonical sources below.

## Choose the necessary context

Run `node scripts/docs-list.mjs "<task words>"` for a bounded list of source
summaries and read triggers. `--json` exposes the same routes; `--check` validates
metadata. This is a curated index, not complete search. For an empty or partial
result, use `rg` or the existing skill router and inspect the owning source.
A route match does not authorize applying a skill or establish a fact.

- For repository architecture, dependencies or contribution conventions, read
  [CONTRIBUTING.md](CONTRIBUTING.md). Read the applicable source and tests before
  editing; README is the product overview, not an automatic context payload.
- Before changing design guidance, or producing/auditing a human-facing artifact,
  read [the canonical skill](plugins/muriel/skills/compose/SKILL.md) and its entry
  contract. Choose one primary channel, then only the references the task needs.
- Before changing a multi-step interaction, read
  [task analysis](plugins/muriel/skills/compose/references/task-analysis.md).
  Before choosing what/why to build, read
  [design synthesis](plugins/muriel/skills/compose/references/design-synthesis.md).
- For packaging or harness discovery, read [HARNESSES.md](HARNESSES.md).
- For previous decisions, failed approaches or corrections, use Cartographer
  recall → get → current-source verification → mark_used for evidence actually
  applied. Self-contained tasks do not need historical retrieval.

## Invariants

- Muriel owns consequential human-facing design and visual proof. The calling
  agent owns product truth, domain behavior, architecture and delivery. Preserve
  the host's canonical state, components, brand and locked decisions.
- Keep the invocation gate: no automatic Muriel participation for backend-only
  work, routine component edits or settled polish. Specialist production tools
  remain primary unless an unresolved design decision needs Muriel's judgment.
- Distinguish design precedent and hypotheses from empirical support. Rendering
  and interaction tests establish artifact properties; explicit models support
  conditional predictions. Claims of improved comprehension, workload, learning
  or performance need relevant human evidence. AI-jury agreement is not human
  validation, and a citation match does not prove a design works.
- Preserve brand ownership. Never regenerate a brand asset when its `brand.toml`
  forbids rebuilding image generation elsewhere. With no brand, use the skill's
  restrained near-black, cream and cyan default.
- Human-visible output retains the skill's floors: text contrast ≥8:1, no
  opacity-weakened text, body/captions ≥16px and body weight ≥500; pointer targets
  ≥40×40px, preferably ≥44×44px for touch. Measure text, bounds and targets;
  label units, axes, state and controls; keep a dominant focal point and legible
  reading order.
- Keep generated artifacts reproducible: local assets, deterministic seeds,
  recorded dimensions and export paths, with the generator beside the output.
- Python supports 3.9+. Keep required dependencies empty; optional backends load
  lazily with actionable missing-dependency errors. Preserve each command's
  documented exit-code contract. The version belongs to `pyproject.toml` and
  package metadata; do not create another version authority.
- The canonical skill tree is `plugins/muriel/skills/compose/`. `.agents/skills/`
  and `site-docs/src/` contain discovery/build symlinks; edit the canonical file,
  never a copied replacement. `docs/` and `site-build/` are generated site
  output. Do not hand-edit them or rebuild/publish the site for metadata changes.
- Preserve existing channel frontmatter (`channel`, `status`, `requires`,
  `output`, peers). Routing metadata only helps locate a source; it must not
  change critique gates, audience requirements or claimed channel maturity.

## Verification and task hygiene

Use an isolated task worktree under `~/Documents/dev/worktrees/`, based on the
canonical repo with `origin`. Preserve concurrent work, commit scoped edits and
remove the clean task worktree after landing. Do not push or publish by inference.

Send CPU test suites to BIGFU with a realistic timeout. The current CI uses
`python -m pytest tests -v` and `node --test tests/*.test.mjs`; select focused
checks for the changed behavior first. Full Chrome/Chromium, GPU and rendered
artifact work stays local. A BIGFU-only failure remains a platform question until
reproduced locally; retry blocked LAN access outside the sandbox first.

For routing changes run `node scripts/docs-list.mjs --check` and the routing
contract/journey tests. Metadata on channel docs also requires the existing
channel-metadata tests. The exact commands and optional integrations are in
[CONTEXT_ROUTING.md](CONTEXT_ROUTING.md).
