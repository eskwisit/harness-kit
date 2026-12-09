import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatCents, parseCents } from '../../src/index.ts';

test('hidden: the separator groups the thousands', () => {
  assert.equal(formatCents(123456789, { separator: "'" }), "1'234'567.89");
  assert.equal(formatCents(-123456, { separator: ',' }), '-1,234.56');
  assert.equal(formatCents(100000, { separator: "'" }), "1'000.00");
  assert.equal(formatCents(99999, { separator: "'" }), '999.99');
});

test('hidden: the default text does not change, so parseCents reads it', () => {
  assert.equal(formatCents(123456789), '1234567.89');
  assert.equal(parseCents(formatCents(-100000)), -100000);
});
