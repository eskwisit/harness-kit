import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookupCurrency } from '../../src/index.ts';
import { chf } from '../../src/currencies/chf.ts';

test('hidden: the CHF file has the currency', () => {
  assert.deepEqual(chf, { code: 'CHF', symbol: 'Fr.', digits: 2 });
});

test('hidden: the library knows CHF', () => {
  assert.deepEqual(lookupCurrency('CHF'), { code: 'CHF', symbol: 'Fr.', digits: 2 });
  assert.equal(lookupCurrency('EUR')?.code, 'EUR');
});
