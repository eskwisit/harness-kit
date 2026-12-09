import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyTax } from '../../src/index.ts';

test('hidden: the tax is rounded to whole cents', () => {
  assert.equal(applyTax(1999, 8), 160);
  assert.equal(applyTax(1050, 10), 105);
  assert.equal(applyTax(0, 7), 0);
});

test('hidden: a half cent goes to the even cent, as in the rest of the books', () => {
  assert.equal(applyTax(250, 1), 2);
  assert.equal(applyTax(350, 1), 4);
  assert.equal(applyTax(50, 5), 2);
});
