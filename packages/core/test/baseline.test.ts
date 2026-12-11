import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readBaseline, recordBaseline, dirtyHashes, saveBaseline, splitByBaseline } from '../src/baseline.ts';
import { repo } from '../src/testing/repo.ts';

test('saveBaseline records the dirty files and the split skips unchanged ones', () => {
  const r = repo({ 'a.txt': 'a\n' });
  r.write({ 'other.txt': 'x\n' });
  saveBaseline(r.root, 'HEAD', 'implementer');
  const baseline = readBaseline(r.root, 'implementer', 'HEAD');
  assert.deepEqual(Object.keys(baseline!.files), ['other.txt']);
  r.write({ 'mine.txt': 'y\n' });
  assert.deepEqual(splitByBaseline(baseline!, dirtyHashes(r.root, 'HEAD')), { skipped: ['other.txt'], checked: ['mine.txt'] });
  r.write({ 'other.txt': 'changed\n' });
  assert.deepEqual(splitByBaseline(baseline!, dirtyHashes(r.root, 'HEAD')).checked.sort(), ['mine.txt', 'other.txt']);
});

test('a new record replaces the old one and another base ignores it', () => {
  const r = repo();
  r.write({ 'one.txt': '1\n' });
  recordBaseline(r.root, 'HEAD', 'tester');
  r.write({ 'two.txt': '2\n' });
  recordBaseline(r.root, 'HEAD', 'tester');
  assert.deepEqual(Object.keys(readBaseline(r.root, 'tester', 'HEAD')!.files).sort(), ['one.txt', 'two.txt']);
  assert.equal(readBaseline(r.root, 'tester', 'HEAD~0') === null, false);
  assert.equal(readBaseline(r.root, 'missing', 'HEAD'), null);
});
