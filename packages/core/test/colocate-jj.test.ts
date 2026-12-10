import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { colocateJj } from '../src/colocate-jj.ts';
import { git } from '../src/git.ts';
import { repo } from '../src/testing/repo.ts';

test('colocateJj starts jj one time in a git repo when jj runs', () => {
  const { root } = repo();
  assert.equal(colocateJj(root, () => false), false);
  assert.equal(existsSync(join(root, '.jj')), false);
  assert.equal(colocateJj(root), true);
  assert.equal(existsSync(join(root, '.jj')), true);
  assert.equal(colocateJj(root), false);
});

test('colocateJj does nothing in a linked worktree or during a merge', () => {
  const { root } = repo();
  const tree = `${root}-wt`;
  git(root, ['worktree', 'add', '--detach', tree]);
  assert.equal(colocateJj(tree, () => true), false);
  writeFileSync(join(root, '.git', 'MERGE_HEAD'), 'x\n');
  assert.equal(colocateJj(root, () => true), false);
  assert.equal(existsSync(join(root, '.jj')), false);
});
