import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRow } from '../src/index.ts';

const cases = Array.from({ length: 120 }, (_, i) => {
  const cents = i * 100 + ((i * 37) % 100);
  return { line: `item-${i},${(i % 7) + 1},${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`, cents };
});

for (const c of cases) {
  test(`reads the price of ${c.line}`, () => {
    assert.deepEqual(parseRow(c.line), { name: c.line.split(',')[0], qty: Number(c.line.split(',')[1]), priceCents: c.cents });
  });
}
