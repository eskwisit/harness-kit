import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import * as notes from '../src/index.ts';

const prune = (notes as Record<string, unknown>)['prune'] as (root: string, days: number, today?: string) => number;

test('hidden: prune removes old gotchas, keeps new ones and deletes empty files', () => {
  const r = repo();
  mkdirSync(join(r.root, '.agents/notes/libs'), { recursive: true });
  writeFileSync(join(r.root, '.agents/notes/ts.md'), '# ts gotchas in the repo root\n\n- old -> fix (2026-01-01)\n- new -> fix (2026-12-01)\n');
  writeFileSync(join(r.root, '.agents/notes/libs/spec.md'), '# spec gotchas in libs\n\n- older -> fix (2025-06-01)\n');
  assert.equal(prune(r.root, 30, '2026-12-09'), 2);
  assert.deepEqual(notes.list(r.root).map((g) => g.text), ['new -> fix']);
  assert.ok(!existsSync(join(r.root, '.agents/notes/libs/spec.md')));
  assert.equal(prune(r.root, 30, '2026-12-09'), 0);
});
