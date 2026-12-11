---
summary: "Maintain Muriel's bounded documentation routes, canonical source ownership and evidence-aware tool integrations."
read_when:
  - "Maintaining documentation routing, source metadata or cross-tool integrations"
---
# Documentation routing in Muriel

The compact repository guide keeps mandatory invariants visible. The installed
skill retains its invocation gate, entry contract and channel router. The route
reader is a checkout utility; it neither invokes a skill nor injects documents
into prompts.

```sh
node scripts/docs-list.mjs "task observation"
node scripts/docs-list.mjs "semantic zoom"
node scripts/docs-list.mjs "scientific figures" --limit 3
node scripts/docs-list.mjs --json
node scripts/docs-list.mjs --check
```

It runs with Node and no installed dependencies. Node is an optional maintainer
convenience; Muriel's Python runtime and skill do not acquire a Node requirement.
Open the returned source before making a claim or editing it. No match is a
reason to broaden source search, not proof that the guidance does not exist.

## Repository guide portability

`CLAUDE.md` owns the standing repository guidance; `AGENTS.md` carries an
identical regular-file copy. Some checkout hosts cannot open Git symlinks, so
these two entry files use explicit parity instead. Edit `CLAUDE.md`, copy its
bytes to `AGENTS.md`, and run the journey tests; they read both files and fail
if either is unreadable or different. Existing skill and site-build symlinks
retain their original roles and are outside this change.

## Sources and ownership

Metadata lives alongside the owning Markdown text as a single-line `summary`
and one to five `read_when` strings. Keep a summary under 240 characters and
each trigger under 200. Name concrete tasks, not aspirational capabilities.
Existing frontmatter and body content retain their meaning. In particular,
routing metadata must never promote a partial channel to active or change its
brand/audience gates.

The reader covers explicitly listed root maintenance files plus canonical
channel and reference directories. It excludes generated website output,
symlink mirrors, examples and research archives. Its unindexed count describes
Markdown within those selected scopes, not the entire repository. The skill's
channel router and `rg` remain useful outside curated coverage.

`site-docs/src/` links to the canonical skill files. Adding metadata does not
require a generated-site rebuild or publication. `.agents/skills/muriel` and
installed harness links remain unchanged. This rollout adds repository guidance;
there was no previous root `AGENTS.md`/`CLAUDE.md` payload to shrink.

## Reader contract

`scripts/doc-routing.mjs` is the dependency-free reader snapshot shared with the
other tooling repositories. `scripts/docs-list.mjs` supplies Muriel's scopes.
Maintain shared parsing/ranking behavior together with the contract tests; do not
make another repo or a running Cartographer server a runtime dependency. JSON
routes retain source paths, summaries, read triggers and byte sizes, rather than
copying document bodies into another store.

When changing the shared reader, compare the source hash with its sibling
snapshots and run the same contract tests in every adopted repository. A local
semantic change needs an explicit coordinated update; project-specific source
choices belong in the wrapper. The original pilot was Psychodeli's bounded
`docs-list` workflow, itself informed by agent-scripts' `summary`/`read_when`
pattern.

## Verification

```sh
node scripts/docs-list.mjs --check
bigfu-run --timeout 120 node --test tests/doc-routing.test.mjs tests/docs-routing-journeys.test.mjs
bigfu-run --timeout 120 uv run --no-project python -m unittest discover -s tests -p test_channel_meta.py
```

The contract tests cover parsing, output bounds and source containment. Muriel's
journeys verify that concrete design and maintainer questions route to the
canonical owner. Existing Python tests check channel gates still load with their
own names and declared schema values. Routing tests establish retrieval behavior,
not that an agent applied the guidance correctly or that a design benefits people.

## Useful integrations

| Need | Owner and handoff |
| --- | --- |
| Recover prior intent, failed designs or user corrections | Cartographer recall → get, followed by current-source verification; mark only actually used evidence |
| Locate the design method or channel for this task | This reader recommends canonical documents; the skill's invocation gate and entry contract still decide participation |
| Compare authored scope and branch plans | Roadmaip's owning plan and read-only branch review, when a project uses them; this repository's current TODO remains its own planning source |
| Verify scientific references or reproduced numbers | Science Agent citation tools or reproduction gate, using their actual evidence scope; neither certifies human task benefit |
| Evaluate a routing or workflow improvement | Muriel task methods, information requirements, recovery paths and observed outcomes; bytes and action counts alone are insufficient |

Consumers may read the route JSON to offer relevant source links in a task
brief. Keep that optional and budgeted, preserve source/version provenance and
show omitted coverage. Do not add startup loading, automatic jury invocation,
per-Bash recall, roadmap completion hooks or a separate outcome ledger. Those
would change workflow policy and require their own evidence-backed design.
