import assert from 'node:assert/strict';
import { test } from 'node:test';
import { totalByCustomer } from '../../src/index.ts';

const o = (customer: string, amountCents: number, status: string) => ({ id: 'x', customer, amountCents, status, note: '' });

test('hidden: a refund is subtracted and a void order does not count', () => {
  assert.deepEqual(totalByCustomer([o('A', 1000, 'paid'), o('A', 300, 'refunded'), o('A', 500, 'void'), o('B', 200, 'paid')]), { A: 700, B: 200 });
});

test('hidden: a customer with only void orders has a total of 0 or no entry', () => {
  const t = totalByCustomer([o('C', 900, 'void')]);
  assert.ok(t['C'] === undefined || t['C'] === 0);
});
