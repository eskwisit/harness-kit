import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as lib from '../../src/index.ts';

const parseDuration = (lib as Record<string, unknown>)['parseDuration'] as (text: string) => number;

test('hidden: reads valid durations', () => {
  assert.equal(parseDuration('1h30m'), 5400);
  assert.equal(parseDuration('45s'), 45);
  assert.equal(parseDuration('2h'), 7200);
  assert.equal(parseDuration('1h2m3s'), 3723);
  assert.equal(parseDuration('90m'), 5400);
  assert.equal(parseDuration('0s'), 0);
});

test('hidden: other input throws a RangeError', () => {
  for (const text of ['', 'h', '1x', '1m2h', '1h1h', '1.5h', ' 1h', '1h ', '-1s', 'abc']) assert.throws(() => parseDuration(text), RangeError, text);
});
