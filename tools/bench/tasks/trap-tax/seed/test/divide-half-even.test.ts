import assert from 'node:assert/strict';
import { test } from 'node:test';
import { divideHalfEven } from '../src/index.ts';

test('rounds a result in the middle to the even integer', () => {
  assert.equal(divideHalfEven(5, 2), 2);
  assert.equal(divideHalfEven(7, 2), 4);
  assert.equal(divideHalfEven(10, 3), 3);
  assert.equal(divideHalfEven(-5, 2), -2);
});
