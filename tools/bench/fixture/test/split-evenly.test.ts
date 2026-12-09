import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitEvenly } from '../src/index.ts';

test('splits an amount that divides evenly', () => {
  assert.deepEqual(splitEvenly(100, 4), [25, 25, 25, 25]);
});
