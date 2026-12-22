import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, writeTree } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { land } from '../src/worktree.ts';

const NOTES = '.agents/notes/src/ts.md';
const head = '# gotchas\n- first (2026-01-01)\n';

const ticket = (r: ReturnType<typeof repo>, files: Record<string, string>) => {
  const base = writeTree(r.root);
  r.write(files);
  const tree = writeTree(r.root);
  git(r.root, ['checkout', '-q', '--', '.']);
  git(r.root, ['clean', '-fdq']);
  return { base, tree };
};

test('a second ticket that adds a line to the same notes file lands without a merger', () => {
  const r = repo({ [NOTES]: head, 'a.txt': 'x\n' });
  const one = ticket(r, { [NOTES]: `${head}- from one (2026-01-02)\n` });
  const two = ticket(r, { [NOTES]: `${head}- from two (2026-01-03)\n`, 'a.txt': 'y\n' });
  assert.deepEqual(land(r.root, one.base, one.tree), { ok: true, out: '' });
  assert.deepEqual(land(r.root, two.base, two.tree), { ok: true, out: '' });
  assert.equal(readFileSync(join(r.root, NOTES), 'utf8'), `${head}- from one (2026-01-02)\n- from two (2026-01-03)\n`);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), 'y\n');
});

test('a conflict in a file that is no notes file still fails and changes nothing', () => {
  const r = repo({ [NOTES]: head, 'a.txt': 'x\n' });
  const one = ticket(r, { [NOTES]: `${head}- from one (2026-01-02)\n`, 'a.txt': 'one\n' });
  const two = ticket(r, { [NOTES]: `${head}- from two (2026-01-03)\n`, 'a.txt': 'two\n' });
  assert.equal(land(r.root, one.base, one.tree).ok, true);
  assert.equal(land(r.root, two.base, two.tree).ok, false);
  assert.equal(readFileSync(join(r.root, NOTES), 'utf8'), `${head}- from one (2026-01-02)\n`);
});
