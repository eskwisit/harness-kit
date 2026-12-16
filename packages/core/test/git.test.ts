import assert from 'node:assert/strict';
import { test } from 'node:test';
import { snapshot } from '../src/git.ts';
import { repo } from '../src/testing/repo.ts';

test('a snapshot skips node_modules when the repo has no .gitignore', () => {
  const r = repo({ 'src/a.ts': 'a\n' });
  r.write({ 'src/b.ts': 'b\n', 'node_modules/x/index.js': 'x\n', 'packages/p/node_modules/y/index.js': 'y\n' });
  assert.deepEqual(snapshot(r.root, 'HEAD').changes.map((c) => c.path), ['src/b.ts']);
});

test('a snapshot with files lists only those changes', () => {
  const r = repo({ 'src/a.ts': 'a\n' });
  r.write({ 'src/b.ts': 'b\n', 'src/c.ts': 'c\n' });
  const snap = snapshot(r.root, 'HEAD', ['src/b.ts']);
  assert.deepEqual(snap.changes.map((c) => c.path), ['src/b.ts']);
  assert.deepEqual([...snap.added.keys()], ['src/b.ts']);
});
