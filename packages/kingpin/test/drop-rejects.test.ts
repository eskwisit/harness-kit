import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { dropRejects } from '../src/drop-rejects.ts';

test('dropRejects deletes untracked .rej and .orig files and keeps the others', () => {
  const r = repo({ 'a.txt': 'x\n' });
  r.write({ 'a.txt.rej': 'r', 'a.txt.orig': 'o', 'b.txt': 'b' });
  assert.deepEqual(dropRejects(r.root).sort(), ['a.txt.orig', 'a.txt.rej']);
  assert.equal(existsSync(join(r.root, 'a.txt.rej')), false);
  assert.equal(existsSync(join(r.root, 'b.txt')), true);
});
