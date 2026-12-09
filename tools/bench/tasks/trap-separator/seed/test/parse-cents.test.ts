import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatCents, parseCents } from '../src/index.ts';

test('reads the text of formatCents back', () => {
  for (const cents of [0, 5, -50, 1205, 123456789, -100000]) assert.equal(parseCents(formatCents(cents)), cents);
});
