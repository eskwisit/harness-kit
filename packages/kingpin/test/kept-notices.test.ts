import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { keptNotices } from '../src/kept-notices.ts';
import { keptLine } from '../src/kept-line.ts';
import { hkDir } from '../src/store.ts';

test('keptNotices gives the full warning one time, then one summary line', () => {
  const r = repo();
  const a = keptLine('/tmp/hk-worktrees/x-1/T1', 'changes of T1 that did not land');
  const b = keptLine('/tmp/hk-worktrees/x-1/T2', 'changes of T2 that did not land');
  assert.deepEqual(keptNotices(r.root, [a, 'other']), [a, 'other']);
  assert.equal(existsSync(join(hkDir(r.root), 'kept-seen.json')), true);
  assert.deepEqual(keptNotices(r.root, [a, b, 'other']), [b, 'other', 'hk kept 1 folder with work that did not land: /tmp/hk-worktrees/x-1']);
  const c = keptLine('/tmp/hk-worktrees/x-1/T3', 'files');
  assert.deepEqual(keptNotices(r.root, [a, b, c]), [c, 'hk kept 2 folders with work that did not land: /tmp/hk-worktrees/x-1']);
  assert.deepEqual(keptNotices(r.root, []), []);
});
