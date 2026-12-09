import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatCents } from '../src/index.ts';

test('formats cents with two digits', () => {
  assert.equal(formatCents(1205), '12.05');
  assert.equal(formatCents(-50), '-0.50');
  assert.equal(formatCents(0), '0.00');
});
