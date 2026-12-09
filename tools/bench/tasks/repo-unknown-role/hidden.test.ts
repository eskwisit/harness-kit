import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { repo } from '../src/testing/repo.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const hk = (cwd: string, args: string[]) => execFileSync(process.execPath, ['--conditions=hk-source', cli, ...args], { cwd, encoding: 'utf8' });

test('hidden: an unknown role gives the role list and the rules for all roles', () => {
  const r = repo();
  const out = hk(r.root, ['context', 'src/a.ts', '--role', 'dev']);
  assert.match(out, /^role dev is not known, the rules below are for all roles\. Roles: explorer, reviewer, implementer/m);
  assert.match(out, /Do not write comments/);
});

test('hidden: a known role works as before', () => {
  const out = hk(repo().root, ['context', 'src/a.ts', '--role', 'implementer']);
  assert.match(out, /role implementer:/);
  assert.doesNotMatch(out, /is not known/);
});
