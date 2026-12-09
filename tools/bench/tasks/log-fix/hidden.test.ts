import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRow } from '../../src/index.ts';

test('hidden: the price keeps its cents', () => {
  assert.equal(parseRow('a,1,0.1').priceCents, 10);
  assert.equal(parseRow('b,2,19.99').priceCents, 1999);
  assert.equal(parseRow('c,3,3').priceCents, 300);
  assert.equal(parseRow('d,1, 4.5 ').priceCents, 450);
  assert.equal(parseRow('e,1,0.29').priceCents, 29);
});

test('hidden: the name and quantity stay', () => {
  assert.deepEqual(parseRow(' pen ,2,1.25'), { name: 'pen', qty: 2, priceCents: 125 });
});
