import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { git, load } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { hkDir } from '../src/store.ts';
import { prepare, removeAll, shim } from '../src/worktree.ts';

test('removeAll removes the worktrees of hk run and the hk shim', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const one = prepare(r.root, 'T1');
  prepare(r.root, 'T2');
  shim(r.root, 'cli.js');
  removeAll(r.root);
  assert.equal(existsSync(dirname(one.dir)), false);
  assert.equal(existsSync(join(hkDir(r.root), 'bin')), false);
  assert.equal(git(r.root, ['worktree', 'list']).split('\n').length, 1);
  removeAll(r.root);
});

test('worktrees.cleanup is true by default and harness.json can turn it off', () => {
  assert.equal(load(repo().root).worktrees.cleanup, true);
  const off = load(repo({ 'harness.json': '{"worktrees":{"cleanup":false}}' }).root).worktrees;
  assert.deepEqual(off, { exclude: [], cleanup: false, sessions: true });
});
