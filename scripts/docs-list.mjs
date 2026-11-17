#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli } from './doc-routing.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Canonical sources only. docs/ is generated website output; site-docs and
// .agents contain mirrors and are intentionally outside this discovery scope.
export const SCOPES = [
  'CONTRIBUTING.md', 'HARNESSES.md', 'CONTEXT_ROUTING.md',
  'plugins/muriel/skills/compose/channels',
  'plugins/muriel/skills/compose/references',
];
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  cli(process.argv.slice(2), ROOT, SCOPES);
}
