import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { usesJj } from '../src/jj.ts';
import { repo } from '../src/testing/repo.ts';

test('hk uses jj only in a colocated jj repo on a machine with jj', () => {
  const r = repo();
  assert.equal(usesJj(r.profile(), () => true), false);
  mkdirSync(join(r.root, '.jj'));
  assert.equal(usesJj(r.profile(), () => true), true);
  assert.equal(usesJj(r.profile(), () => false), false);
});
