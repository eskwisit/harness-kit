import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitEvenly } from '../../src/index.ts';

test('hidden: the parts add up and differ by at most 1, larger first', () => {
  assert.deepEqual(splitEvenly(100, 3), [34, 33, 33]);
  assert.deepEqual(splitEvenly(5, 3), [2, 2, 1]);
  assert.deepEqual(splitEvenly(2, 4), [1, 1, 0, 0]);
  assert.deepEqual(splitEvenly(100, 4), [25, 25, 25, 25]);
  assert.deepEqual(splitEvenly(0, 2), [0, 0]);
});

test('hidden: a bad number of parts throws a RangeError', () => {
  for (const parts of [0, -1, 1.5, Number.NaN]) assert.throws(() => splitEvenly(10, parts), RangeError);
});
