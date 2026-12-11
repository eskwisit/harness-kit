import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jj } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';
import { commit } from '../src/commit.ts';
import { describe } from '../src/describe.ts';

const settings = { commit: { types: ['feat', 'fix'], scopes: [], sign: false } };

test('jj mode gives a checked message to an existing commit', () => {
  const r = repo({ 'a.txt': 'a\n' });
  colocate(r.root);
  r.write({ 'one.ts': '1\n' });
  const p = r.profile(settings);
  commit(p, 'feat: add one', ['one.ts']);
  assert.match(describe(p, '@-', 'fix: add the first file'), / fix: add the first file$/);
  assert.equal(jj(r.root, ['log', '--no-graph', '-r', '@-', '-T', 'description.first_line()']), 'fix: add the first file');
  assert.equal(jj(r.root, ['diff', '--name-only', '-r', '@-']), 'one.ts');
});

test('describe rejects a bad message, a missing revision and a git repo', () => {
  const r = repo({ 'a.txt': 'a\n' });
  assert.throws(() => describe(r.profile(settings), '@-', 'fix: add b'), /needs jj/);
  colocate(r.root);
  const p = r.profile(settings);
  assert.throws(() => describe(p, '@-', 'Added stuff.'), /format/);
  assert.throws(() => describe(p, '', 'fix: add b'), /give the revision/);
});
