import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parseRouting, buildCatalog, routeDocs, run } from '../scripts/doc-routing.mjs';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-routing-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'docs'));
  return root;
}
const doc = (summary, triggers, title = 'Fixture') => `---\nsummary: ${JSON.stringify(summary)}\nread_when: ${JSON.stringify(triggers)}\n---\n# ${title}\n\nBody stays in the source.\n`;

test('metadata preserves other frontmatter and never evaluates YAML', () => {
  assert.deepEqual(parseRouting('---\nname: sample\nsummary: "A maintained guide"\nread_when:\n  - "Editing a command"\n---\n# Guide'),
    { summary: 'A maintained guide', read_when: ['Editing a command'] });
  assert.equal(parseRouting('---\nname: sample\n---\n# Guide'), null);
  assert.equal(parseRouting('# Plain source'), null);
  assert.throws(() => parseRouting('---\nsummary: hi\nread_when: ["x"]'), /close/);
  assert.throws(() => parseRouting('---\nsummary: x\nsummary: y\nread_when: ["x"]\n---'), /duplicate/);
  assert.throws(() => parseRouting('---\nsummary: x\nread_when: !!js/function function() {}\n---'), /array/);
  assert.throws(() => parseRouting(doc('x', ['a\nb'])), /single-line/);
});

test('catalog supports exact files and overlapping directories without duplicate routes', (t) => {
  const root = fixture(t);
  fs.writeFileSync(path.join(root, 'docs', 'a.md'), doc('Guide', ['Editing commands']));
  fs.writeFileSync(path.join(root, 'docs', 'plain.md'), '# Not indexed');
  fs.writeFileSync(path.join(root, 'README.md'), doc('Readme', ['Starting work']));
  const r = buildCatalog(root, ['docs', 'docs/a.md', 'README.md']);
  assert.equal(r.records.length, 2);
  assert.equal(r.unindexed, 1);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.records.map((r) => r.path).sort(), ['README.md', 'docs/a.md']);
});

test('missing and empty scopes fail visibly; traversal and absolute scopes are rejected', (t) => {
  const root = fixture(t);
  assert.equal(run(['--check'], root).code, 1);
  assert.equal(run(['--check'], root, ['absent']).code, 1);
  assert.throws(() => buildCatalog(root, ['../outside']), /relative/);
  assert.throws(() => buildCatalog(root, [path.resolve(root)]), /relative/);
  assert.throws(() => buildCatalog(root, []), /scope/);
});

test('symlink content is not followed, including an ancestor of an explicit scope', (t) => {
  const root = fixture(t);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-routing-outside-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.mkdirSync(path.join(outside, 'nested'));
  fs.writeFileSync(path.join(outside, 'nested', 'secret.md'), doc('Outside secret', ['secret']));
  fs.writeFileSync(path.join(root, 'docs', 'safe.md'), doc('Safe guide', ['safe']));
  try { fs.symlinkSync(outside, path.join(root, 'docs', 'link'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if (['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) { t.skip(`Host cannot create links: ${error.code}`); return; } throw error; }
  assert.equal(buildCatalog(root).records.length, 1);
  const refused = buildCatalog(root, ['docs/link/nested']);
  assert.equal(refused.records.length, 0);
  assert.match(refused.errors[0].error, /symlink/);
});

test('task-term coverage precedes repeated broad words; matching is Unicode aware', () => {
  const rows = [
    { path: 'docs/electron.md', title: 'Electron', summary: 'Electron guide', read_when: ['Electron changes'] },
    { path: 'docs/development.md', title: 'Development', summary: 'Current entry points', read_when: ['Changing Electron IPC', 'Révision de paramètres'] },
  ];
  assert.equal(routeDocs(rows, 'electron IPC')[0].path, 'docs/development.md');
  assert.equal(routeDocs(rows, 'paramètres')[0].path, 'docs/development.md');
  assert.equal(routeDocs(rows, 'unmatched').length, 0);
});

test('default and JSON output are bounded and expose omissions, scope and provenance', (t) => {
  const root = fixture(t);
  for (let i = 0; i < 12; i++) fs.writeFileSync(path.join(root, 'docs', `${i}.md`), doc(`Guide ${i}`, ['Editing fixtures']));
  const before = fs.readFileSync(path.join(root, 'docs', '0.md'));
  const r = JSON.parse(run(['fixtures', '--json'], root).output);
  assert.equal(r.schema_version, 1); assert.deepEqual(r.scopes, ['docs']);
  assert.equal(r.shown, 8); assert.equal(r.omitted, 4); assert.equal(r.matched, 12);
  assert.ok(r.documents.every((d) => d.bytes > 0 && d.matched.includes('fixtures')));
  assert.match(run(['no-match'], root).output, /No indexed match/);
  assert.deepEqual(fs.readFileSync(path.join(root, 'docs', '0.md')), before);
  assert.equal(JSON.parse(run(['--check', '--json'], root).output).documents.length, 0);
  assert.throws(() => run(['--limit', '31'], root), /1 to 30/);
  assert.throws(() => run(['--unknown'], root), /unknown option/);
  assert.throws(() => run(['x'.repeat(1001)], root), /1000/);
});

test('oversized malformed frontmatter is reported without reading the document body', (t) => {
  const root = fixture(t);
  fs.writeFileSync(path.join(root, 'docs', 'bad.md'), '---\nsummary: test\nread_when: ["test"]\n' + 'x'.repeat(20000) + '\n---\n');
  const r = buildCatalog(root);
  assert.equal(r.records.length, 0); assert.match(r.errors[0].error, /16384/);
});
