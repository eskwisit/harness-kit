import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { git, load, writeTree } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { hkDir, save, type Status } from '../src/store.ts';
import { backendFor, dropTree, prepareTree } from '../src/tree-backend.ts';
import { prepare, removeAll, removeDir, shim, treeDir } from '../src/worktree.ts';

const ticket = (root: string, id: string, status: Status, base: string) => save(root, { id, role: 'implementer', goal: 'x', paths: [], after: [], status, attempts: 1, base });

test('removeAll removes the worktrees of hk run and the hk shim', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const one = prepare(r.root, 'T1');
  prepare(r.root, 'T2');
  shim(r.root, 'cli.js');
  assert.deepEqual(removeAll(r.root), []);
  assert.equal(existsSync(dirname(one.dir)), false);
  assert.equal(existsSync(join(hkDir(r.root), 'bin')), false);
  assert.equal(git(r.root, ['worktree', 'list']).split('\n').length, 1);
  removeAll(r.root);
});

test('removeAll keeps dirty trees and the folder of the trees', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const loose = prepare(r.root, 'T1');
  writeFileSync(join(loose.dir, 'new.txt'), 'work\n');
  const failed = prepare(r.root, 'T2');
  ticket(r.root, 'T2', 'failed', failed.base);
  writeFileSync(join(failed.dir, 'a.txt'), 'changed\n');
  const landed = prepare(r.root, 'T3');
  ticket(r.root, 'T3', 'landed', landed.base);
  writeFileSync(join(landed.dir, 'a.txt'), 'landed\n');
  const warnings = removeAll(r.root);
  assert.equal(warnings.length, 2);
  assert.match(warnings.join('\n'), /T1: it has changes of no known ticket/);
  assert.match(warnings.join('\n'), /T2: it has changes of T2 that did not land/);
  assert.equal(readFileSync(join(loose.dir, 'new.txt'), 'utf8'), 'work\n');
  assert.equal(readFileSync(join(failed.dir, 'a.txt'), 'utf8'), 'changed\n');
  assert.equal(existsSync(landed.dir), false);
});

test('ignored files are not silently deleted: removeDir keeps the worktree, but not for node_modules and build output', () => {
  const r = repo({ 'a.txt': 'a\n', '.gitignore': '.env\ndist/\n*.log\n' });
  const one = prepare(r.root, 'T1');
  writeFileSync(join(one.dir, '.env'), 'KEY=1\n');
  writeFileSync(join(one.dir, 'debug.log'), 'x\n');
  assert.match(removeDir(r.root, one.dir) ?? '', /files that git ignores, which never land \(\.env, debug\.log\)/);
  assert.equal(readFileSync(join(one.dir, '.env'), 'utf8'), 'KEY=1\n');
  const two = prepare(r.root, 'T2');
  mkdirSync(join(two.dir, 'dist'));
  writeFileSync(join(two.dir, 'dist', 'out.js'), '1\n');
  mkdirSync(join(two.dir, 'node_modules'));
  assert.equal(removeDir(r.root, two.dir), null);
  assert.equal(existsSync(two.dir), false);
});

test('run tree with work is kept on failure, and a landed tree goes', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const profile = r.profile();
  const backend = backendFor(profile);
  const lines: string[] = [];
  const failed = prepareTree(backend, r.root, 'T1');
  ticket(r.root, 'T1', 'failed', failed.base);
  writeFileSync(join(failed.dir, 'a.txt'), 'work\n');
  dropTree(profile, 'T1', (l) => lines.push(l));
  assert.match(lines[0] ?? '', /^T1 warning: hk kept .*T1: it has changes of T1 that did not land/);
  assert.equal(readFileSync(join(failed.dir, 'a.txt'), 'utf8'), 'work\n');
  const blocked = prepareTree(backend, r.root, 'T2');
  ticket(r.root, 'T2', 'blocked', blocked.base);
  dropTree(profile, 'T2', (l) => lines.push(l));
  assert.equal(existsSync(blocked.dir), false);
  assert.equal(lines.length, 1);
  ticket(r.root, 'T1', 'todo', writeTree(r.root));
  const again = prepareTree(backend, r.root, 'T1');
  const kept = readdirSync(dirname(treeDir(r.root, 'T1'))).find((f) => f.startsWith('T1.kept-'));
  assert.ok(kept);
  assert.equal(readFileSync(join(dirname(again.dir), kept, 'a.txt'), 'utf8'), 'work\n');
  assert.equal(readFileSync(join(again.dir, 'a.txt'), 'utf8'), 'a\n');
  assert.match((again.warnings ?? []).join('\n'), /hk moved the folder to .*T1\.kept-/);
});

test('worktrees.cleanup is true by default and harness.json can turn it off', () => {
  assert.equal(load(repo().root).worktrees.cleanup, true);
  const off = load(repo({ 'harness.json': '{"worktrees":{"cleanup":false}}' }).root).worktrees;
  assert.deepEqual(off, { exclude: [], cleanup: false, sessions: true });
});
