import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildCatalog, routeDocs, run } from '../scripts/doc-routing.mjs';
import { ROOT, SCOPES } from '../scripts/docs-list.mjs';

const catalog = buildCatalog(ROOT, SCOPES);
const canonical = 'plugins/muriel/skills/compose/';

test('both harness entry guides are readable identical regular files', () => {
  const owner = path.join(ROOT, 'CLAUDE.md');
  const alternate = path.join(ROOT, 'AGENTS.md');
  assert.ok(fs.lstatSync(owner).isFile());
  assert.ok(fs.lstatSync(alternate).isFile());
  assert.equal(fs.readFileSync(alternate, 'utf8'), fs.readFileSync(owner, 'utf8'));
});

test('canonical source catalog is useful, curated and free of generated/mirrored paths', () => {
  assert.deepEqual(catalog.errors, []);
  assert.ok(catalog.records.length >= 20);
  assert.ok(catalog.unindexed > 0, 'uncovered source docs must remain explicit');
  assert.equal(new Set(catalog.records.map(r => r.path)).size, catalog.records.length);
  for (const record of catalog.records) {
    assert.ok(!record.path.startsWith('docs/'));
    assert.ok(!record.path.startsWith('site-docs/'));
    assert.ok(!record.path.startsWith('.agents/'));
    assert.ok(fs.statSync(path.join(ROOT, record.path)).isFile());
  }
});

const journeys = [
  ['task observation', `${canonical}references/task-observation.md`],
  ['multi step workflow', `${canonical}references/task-analysis.md`],
  ['GOMS timing', `${canonical}references/goms.md`],
  ['ASCII wireframes layout options', `${canonical}references/ascii-wireframes.md`],
  ['human evidence workload', `${canonical}references/human-capabilities.md`],
  ['information access costs', `${canonical}references/microstrategies.md`],
  ['design synthesis', `${canonical}references/design-synthesis.md`],
  ['async feedback recovery', `${canonical}references/interaction-contracts.md`],
  ['semantic zoom brushing', `${canonical}references/multiscale-coordination.md`],
  ['faceted filters counts', `${canonical}references/faceted-exploration.md`],
  ['Blender rig skin weights', `${canonical}channels/blender.md`],
  ['GLB export Three.js handoff', `${canonical}channels/blender.md`],
  ['Three.js named anchors mesh bounds', `${canonical}channels/blender.md`],
  ['El Niño surfboard foot contact', `${canonical}channels/blender.md`],
  ['Three.js cinematic stage', `${canonical}channels/blender.md`],
  ['Huntington pier flyby', `${canonical}channels/blender.md`],
  ['aerial footprint alignment', `${canonical}channels/blender.md`],
  ['terrain contours DEM', `${canonical}channels/maps.md`],
  ['bathymetry hillshade heightfield', `${canonical}channels/maps.md`],
  ['Wunderkammer collections', `${canonical}references/collections.md`],
  ['redline rendered revisions', `${canonical}references/redline-review.md`],
  ['design jury ballots', `${canonical}references/jury.md`],
  ['scientific figures', `${canonical}channels/science.md`],
  ['Python helpers dependencies', 'CONTRIBUTING.md'],
  ['harness packaging', 'HARNESSES.md'],
];
for (const [query, expected] of journeys) test(`task route: ${query}`, () => {
  const hits = routeDocs(catalog.records, query, 3);
  assert.ok(hits.some(hit => hit.path === expected), `${query}: expected ${expected}; got ${hits.map(hit => hit.path)}`);
});

test('JSON handoff and unknown task preserve bounds and coverage rather than dumping source bodies', () => {
  const result = run(['semantic zoom', '--limit', '2', '--json'], ROOT, SCOPES);
  assert.equal(result.code, 0);
  const packet = JSON.parse(result.output);
  assert.equal(packet.schema_version, 1);
  assert.ok(packet.documents.length <= 2);
  assert.ok(packet.unindexed > 0);
  for (const document of packet.documents) {
    assert.ok(document.summary && document.read_when.length);
    assert.ok(document.bytes > document.summary.length);
    assert.equal(document.body, undefined);
  }
  const unknown = run(['zqvnoexistentroutingterm'], ROOT, SCOPES);
  assert.match(unknown.output, /No indexed match/);
  assert.match(unknown.output, /rg/);
});
