import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { commitlintRules } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { validate } from '../src/commit.ts';
import { commitGroups } from '../src/commit-groups.ts';

const subjects = (root: string) => execFileSync('git', ['log', '--format=%s'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
const commit = { types: ['feat', 'fix', 'docs', 'test'], scopes: ['core', 'ui'], sign: false };

test('paths of several groups make one commit for each group in order', () => {
  const r = repo({ 'a.txt': 'a\n' });
  r.write({ 'packages/ui/a.ts': '1\n', 'packages/core/b.ts': '2\n', 'packages/core/b.test.ts': '3\n', 'pnpm-lock.yaml': 'x\n', 'packages/other/README.md': 'm\n' });
  const p = r.profile({ commit: { ...commit, order: ['deps', 'core', '*'] } });
  const lines = commitGroups(p, 'feat(ui): add the thing', ['packages/ui', 'packages/core', 'pnpm-lock.yaml', 'packages/other/README.md']);
  assert.equal(lines.length, 4);
  assert.deepEqual(subjects(r.root).slice(0, 4), ['feat(ui): add the thing', 'docs: add the thing', 'feat(core): add the thing', 'feat: add the thing']);
});

test('a group of test files gets the type test, and one group keeps the message', () => {
  const r = repo({ 'a.txt': 'a\n' });
  r.write({ 'packages/core/a.test.ts': '1\n', 'packages/ui/x.ts': '2\n', 'one.ts': '3\n' });
  const p = r.profile({ commit });
  commitGroups(p, 'fix(ui): repair it', ['packages/core/a.test.ts', 'packages/ui/x.ts']);
  assert.deepEqual(subjects(r.root).slice(0, 2), ['fix(ui): repair it', 'test(core): repair it']);
  commitGroups(p, 'feat(ui): add one', ['one.ts']);
  assert.equal(subjects(r.root)[0], 'feat(ui): add one');
});

test('a bad message makes no commit', () => {
  const r = repo({ 'a.txt': 'a\n' });
  r.write({ 'packages/core/a.ts': '1\n', 'packages/ui/x.ts': '2\n' });
  const p = r.profile({ commit });
  assert.throws(() => commitGroups(p, 'feat(ui): Added it.', ['packages/core', 'packages/ui']));
  assert.equal(subjects(r.root).length, 1);
});

const PRINTED = '#!/bin/sh\necho \'{"rules":{"type-enum":[2,"always",["feat","zap"]],"scope-enum":[2,"always",["a","b"]],"header-max-length":[2,"always",50]}}\'\n';

test('the profile takes types, scopes and header limit from commitlint --print-config', () => {
  const r = repo({ '.commitlintrc.json': '{}\n', 'node_modules/.bin/commitlint': PRINTED });
  chmodSync(join(r.root, 'node_modules/.bin/commitlint'), 0o755);
  assert.deepEqual(commitlintRules(r.root), { types: ['feat', 'zap'], scopes: ['a', 'b'], headerMax: 50 });
  assert.deepEqual(commitlintRules(repo().root), {});
});

test('the built-in header limit comes from the profile when set', () => {
  const r = repo();
  const p = r.profile({ commit: { ...commit, scopes: [], headerMax: 30 } });
  assert.ok(validate('feat: add a very long summary for the header', p).some((e) => e.includes('max 30')));
});
