/** Read-only, bounded document routing. Metadata lives beside the owning text.
 * Deliberately accepts a small frontmatter subset, not executable YAML or a
 * generated parallel knowledge store. Portable contract v1; derived from Psychodeli docs-list at 6b2045a.
 * Keep this reader self-contained; repositories own their scopes and metadata.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HEADER_BYTES = 16 * 1024;
const STOP = new Set('a an and are as at be before by for from how i in is it of on or our the to we with'.split(' '));
const tokens = (text) => [...new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((s) => s.length > 1 && !STOP.has(s)))];

function scalar(raw) {
  const value = raw.trim();
  if (value.startsWith('"')) return JSON.parse(value);
  if (value.startsWith("'")) {
    if (!value.endsWith("'")) throw new Error('unclosed single-quoted string');
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (!value || /^[|>[{]/.test(value)) throw new Error('use a single-line string');
  return value;
}

/** Only docs declaring either routing field enter the pilot. Other metadata survives. */
export function parseRouting(text) {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) return null;
  const lines = text.split(/\r?\n/);
  const end = lines.findIndex((line, i) => i > 0 && line === '---');
  const candidate = lines.slice(1, end < 0 ? undefined : end);
  if (!candidate.some((line) => /^(summary|read_when):/.test(line))) return null;
  if (end < 0) throw new Error(`routing frontmatter must close within ${HEADER_BYTES} bytes`);
  const metadata = {};
  for (let i = 0; i < candidate.length; i++) {
    const match = /^(summary|read_when):\s*(.*)$/.exec(candidate[i]);
    if (!match) continue;
    const [, key, value] = match;
    if (Object.hasOwn(metadata, key)) throw new Error(`duplicate ${key}`);
    if (key === 'summary') metadata[key] = scalar(value);
    else if (value.trim()) {
      try { metadata[key] = JSON.parse(value); }
      catch { throw new Error('read_when must be a JSON array or indented string list'); }
    } else {
      metadata[key] = [];
      while (i + 1 < candidate.length && /^\s+-\s+/.test(candidate[i + 1])) {
        metadata[key].push(scalar(candidate[++i].replace(/^\s+-\s+/, '')));
      }
    }
  }
  const valid = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
  if (!valid(metadata.summary, 240)) throw new Error('summary must be one nonempty line, at most 240 characters');
  if (!Array.isArray(metadata.read_when) || metadata.read_when.length < 1 || metadata.read_when.length > 5 || metadata.read_when.some((s) => !valid(s, 200))) {
    throw new Error('read_when must contain 1–5 nonempty single-line strings, each at most 200 characters');
  }
  return metadata;
}

function readHeader(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(HEADER_BYTES);
    const size = fs.readSync(fd, buffer, 0, buffer.length, 0);
    return buffer.subarray(0, size).toString('utf8');
  } finally { fs.closeSync(fd); }
}

export function buildCatalog(root = ROOT, scopes = ['docs']) {
  root = path.resolve(root);
  if (!Array.isArray(scopes) || !scopes.length) throw new Error('At least one documentation scope is required');
  const visited = new Set();
  const records = [], errors = [];
  let unindexed = 0;
  function walk(dir) {
    if (visited.has(dir)) return;
    visited.add(dir);
    let stat;
    try { stat = fs.lstatSync(dir); }
    catch (error) { errors.push({ path: path.relative(root, dir), error: error.code }); return; }
    if (stat.isSymbolicLink()) { errors.push({ path: path.relative(root, dir), error: 'Configured scope must not be a symlink' }); return; }
    if (stat.isFile()) { inspect(dir); return; }
    if (!stat.isDirectory()) { errors.push({ path: path.relative(root, dir), error: 'Scope must be a file or directory' }); return; }
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch (error) { errors.push({ path: path.relative(root, dir), error: error.code }); return; }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const file = path.join(dir, entry.name);
      // Never follow a symlink outside the docs tree, or into an accidental cycle.
      if (entry.isDirectory() && !entry.name.startsWith('.')) walk(file);
      else if (entry.isFile() && /\.md$/i.test(entry.name)) inspect(file);
    }
  }
  const files = new Set();
  function inspect(file) {
    if (files.has(file) || !/\.md$/i.test(file)) return;
    files.add(file);
    const relative = path.relative(root, file).split(path.sep).join('/');
    try {
      const header = readHeader(file);
      const metadata = parseRouting(header);
      if (!metadata) { unindexed++; return; }
      const title = (/^# (.+)$/m.exec(header)?.[1]?.trim() || path.basename(file)).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 240);
      records.push({ path: relative, title, ...metadata, bytes: fs.statSync(file).size });
    } catch (error) { errors.push({ path: relative, error: error.message.slice(0, 300) }); }
  }
  for (const scope of scopes) {
    if (typeof scope !== 'string' || !scope || path.isAbsolute(scope) || scope.split(/[\\/]/).some((part) => !part || part === '.' || part === '..')) throw new Error('Scopes must be nonempty repository-relative paths without traversal');
    let current = root, refused = false;
    for (const part of scope.split(/[\\/]/)) {
      current = path.join(current, part);
      try {
        if (fs.lstatSync(current).isSymbolicLink()) {
          errors.push({ path: scope, error: 'Configured scope traverses a symlink' }); refused = true; break;
        }
      } catch { break; } // walk reports the missing/unreadable path
    }
    if (!refused) walk(path.resolve(root, scope));
  }
  if (!records.length && !errors.length) errors.push({ path: '.', error: 'No routing metadata found in configured scopes' });
  return { records, errors, unindexed };
}

/** Lexical routing only. A match recommends a source to inspect; it proves no claim. */
export function routeDocs(records, query = '', limit = 8) {
  const words = tokens(query);
  return records.map((record) => {
    const fields = [[record.path, 3], [record.title, 3], [record.summary, 2], [record.read_when.join(' '), 4]];
    let score = 0;
    const matched = [];
    for (const word of words) {
      let termScore = 0;
      for (const [field, weight] of fields) {
        if (tokens(field).includes(word)) termScore += weight;
      }
      if (termScore) { score += termScore; matched.push(word); }
    }
    return { ...record, score, matched };
  }).filter((record) => !words.length || record.score > 0)
    // Prefer coverage of the task over repetition of one broad word across fields.
    .sort((a, b) => b.matched.length - a.matched.length || b.score - a.score || a.path.localeCompare(b.path, 'en'))
    .slice(0, limit);
}

export function run(args, root = ROOT, scopes = ['docs']) {
  let limit = 8, json = false, check = false;
  const query = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') return { code: 0, output: 'Usage: node scripts/docs-list.mjs [task words] [--limit 1..30] [--json] [--check]\nLists source-owned summary/read_when metadata. Curated coverage; use rg for unindexed docs.\n' };
    if (arg === '--json') json = true;
    else if (arg === '--check') check = true;
    else if (arg === '--limit') {
      const value = args[++i];
      if (!/^[0-9]+$/.test(value || '') || Number(value) < 1 || Number(value) > 30) throw new Error('--limit must be an integer from 1 to 30');
      limit = Number(value);
    } else if (arg.startsWith('-')) throw new Error(`unknown option: ${arg}`);
    else query.push(arg);
  }
  const catalog = buildCatalog(root, scopes);
  const phrase = query.join(' ');
  if (phrase.length > 1000) throw new Error('task words must be at most 1000 characters');
  const allMatches = routeDocs(catalog.records, phrase, Infinity);
  const selected = check ? [] : allMatches.slice(0, limit);
  const report = {
    schema_version: 1, scopes,
    query: phrase, indexed: catalog.records.length, unindexed: catalog.unindexed,
    matched: allMatches.length, shown: selected.length, omitted: check ? 0 : allMatches.length - selected.length,
    errors: catalog.errors, documents: selected,
  };
  let output;
  if (json) output = JSON.stringify(report, null, 2) + '\n';
  else if (check) output = `Documentation routing: ${report.indexed} indexed, ${report.unindexed} scoped Markdown files without routing metadata, ${report.errors.length} errors.\n`;
  else {
    output = `Documentation routes${phrase ? ` for ${JSON.stringify(phrase)}` : ''}: ${report.shown}/${report.matched} matches; ${report.unindexed} other Markdown files in the configured scopes lack routing metadata.\n`;
    for (const doc of selected) output += `\n${doc.path} (${doc.bytes.toLocaleString('en')} bytes)\n  ${doc.summary}\n  Read when: ${doc.read_when.join('; ')}\n`;
    if (!selected.length) output += '\nNo indexed match. Search filenames/content with rg or consult the existing indexes.\n';
    if (report.omitted) output += `\n${report.omitted} matches omitted; narrow the task words or raise --limit (maximum 30).\n`;
  }
  if (!json) for (const error of report.errors) output += `ERROR ${error.path}: ${error.error}\n`;
  return { code: report.errors.length ? 1 : 0, output };
}

/** Thin project wrappers provide their own root and source scopes. */
export function cli(args, root, scopes) {
  try {
    const result = run(args, root, scopes);
    process.stdout.write(result.output);
    process.exitCode = result.code;
  } catch (error) {
    process.stderr.write(`docs-list: ${error.message}\n`);
    process.exitCode = 2;
  }
}
