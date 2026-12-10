---
summary: "Repository layout, contribution rules, optional dependencies and channel maintenance."
read_when:
  - "Changing Python helpers, adding channels or maintaining contributor documentation"
---
# Contributing to muriel

Thanks for looking. muriel is a multi-constraint solver for visual
production — a set of design rules, channel recipes, and Python helpers
that produce every visual artifact a researcher-designer-engineer ships.
Contributions are welcome; below is how to make yours land cleanly.

## Before you start

1. **Read the compact [repository guide](CLAUDE.md).** It keeps universal
   invariants visible and routes to the context needed for the task. Before
   changing design guidance or producing a human-facing artifact, read the
   canonical [`SKILL.md`](plugins/muriel/skills/compose/SKILL.md) and the applicable
   channel. The [`README.md`](README.md) is the product overview.
   `node scripts/docs-list.mjs "<task words>"` finds source-owned summaries and
   read triggers; [routing maintenance](CONTEXT_ROUTING.md) explains the contract.
2. **Skim the channel and vocabulary you're touching.** Every channel
   subfile under [`channels/`](plugins/muriel/skills/compose/channels/) and every vocabulary under
   [`vocabularies/`](plugins/muriel/skills/compose/vocabularies/) has a distinct voice and scope.
   Match it; don't homogenize.
3. **Run the contrast audit.** If your change touches any text color or
   SVG, run `python -m muriel.contrast <file>` before pushing. Exit 0
   means you cleared 8:1.

## Set up and run the tests

You need Python 3.9 or newer, and Node 22 for the JavaScript tests.

```bash
git clone https://github.com/andyed/muriel.git
cd muriel
python -m venv .venv && source .venv/bin/activate
pip install -e '.[raster]' pytest
python -m pytest tests -v
node --test tests/*.test.mjs
```

The `raster` extra installs Pillow and numpy, which the tests use. The other
extras in [`pyproject.toml`](pyproject.toml) are optional backends; tests that
need one skip when it is missing.

## Where help is wanted

Issues labelled `help wanted` or `good first issue` are scoped for someone
outside the project: they can be checked from a fresh clone. The most useful
contributions come from setups the maintainer does not run day to day:

- **Other agent harnesses.** [`HARNESSES.md`](HARNESSES.md) lists where the
  skill is expected to load. A report of what happened in Codex, Cursor,
  Gemini CLI, Copilot or another harness, with the version, is a contribution.
- **Linux and Windows.** Font lookup, `install.sh` and symlinks were written
  on macOS.
- **Tests for the helpers** that have none yet.

Found a bug? Open an issue with the command you ran, what you expected and
what you got. Planned work is tracked in [`TODO.md`](TODO.md), not in GitHub
issues; an issue is the right place for a bug report or a proposal.

## What belongs where

| You're adding… | Land it at… |
|---|---|
| A new output channel (e.g. print, imagegen) | `channels/<name>.md` — one file, same structure as existing channels (When to use / Tooling / Patterns / Anti-patterns) |
| A new design grammar or aesthetic tradition | `vocabularies/<name>.md` — cite lineage, list exemplars, integrate with existing channels |
| A Python helper used across channels | `muriel/<module>.py` — add to `muriel/__init__.py`'s `__all__` and docstring table |
| A brand style guide example | `examples/<slug>-brand.toml` — fictional brand preferred; real brands should live in their own repo |
| A thumbnail-linked gallery example | `examples/gallery/` — thumbnail ≤ 500 KB, live URL required |
| A small reusable data file | `templates/<name>.json` or similar |

## Rules of the road

- **Prose files keep their voice.** Terse, opinionated, slightly dry,
  no false profundity, no "remarkably," no "surprisingly."
- **Every claim with a number gets a unit and context.** No bare
  ratios, no unlabeled axes.
- **If the data could drive it, generate it.** Don't hand-draw what a
  script can regenerate.
- **Save the script next to the output.** Reproducibility > one-off.
- **Respect brand ownership rules.** If a `brand.toml` sets
  `never_rebuild_image_generation_elsewhere = true`, don't regenerate
  that brand's wordmarks or monograms in muriel.

## Adding a channel

A new channel doc should follow this shape:

```markdown
# <Channel> — <one-line summary>

<One paragraph on what the channel is and why it exists.>

Part of the [muriel](../SKILL.md) skill.

## When to use
- …

## Tooling
| Tool | Strength | Recipe |

## Patterns
- …

## Anti-patterns
- Don't …
```

Also add a row to the Channel router in [`SKILL.md`](plugins/muriel/skills/compose/SKILL.md), the
channel table in [`README.md`](README.md), and the Channels nav in
[`site-docs/mkdocs.yml`](site-docs/mkdocs.yml).

## Adding a vocabulary

Vocabularies are named design grammars — FUI, Visible Language,
PixiJS, Kinetic Typography. A new one should:

- Cite the lineage (who invented it, where it's canonical).
- List public exemplars (shipping projects, well-known work).
- Explain how it integrates with existing muriel channels.
- Name the substrate choices (library / library family) for execution.

Also add it to the Vocabularies nav in
[`site-docs/mkdocs.yml`](site-docs/mkdocs.yml).

## Python contributions

- **Standard library preferred.** muriel ships with zero required
  dependencies. Matplotlib, Pillow, Playwright are allowed but
  optional — guard imports and raise a clean `ImportError` with
  install instructions on first use.
- **Dataclasses for schemas**, not arbitrary dicts.
- **Type hints on public APIs.** Use `Optional[str]`, not `str | None`
  (we support Python 3.9+).
- **CLIs use exit codes.** 0 = success, 1 = soft failure (contrast
  rule violated, etc.), 2 = usage error / missing dep.
- **Tests cover behavior and provenance.** CI runs `python -m pytest tests -v`
  on Python 3.9 and 3.13 and `node --test tests/*.test.mjs` on Node 22. Use
  focused existing tests before broadening.

## Commit style

Conventional Commits: `type(scope): message`. Examples:

```
feat(channels): add imagegen channel
fix(contrast): handle inline fill attributes on <text>
docs(vocabularies): lift PixiJS v9 patterns from upstream
refactor(styleguide): split colors.aliases resolution to its own helper
```

## License

All contributions are released under MIT (same as the rest of the
project — see [`LICENSE`](LICENSE)). By submitting, you agree to this.
