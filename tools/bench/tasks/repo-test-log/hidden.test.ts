import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as shrink from '../src/shrink.ts';

const compact = (shrink as Record<string, unknown>)['compactPassingTests'] as (text: string) => string | null;
const node = [...Array.from({ length: 30 }, (_, i) => `✔ case ${i} returns the sum (1.2ms)`), 'ℹ tests 30', 'ℹ suites 0', 'ℹ pass 30', 'ℹ fail 0', 'ℹ duration_ms 120'].join('\n');

test('hidden: a passing node:test log keeps only its summary', () => {
  assert.equal(compact(node), 'ℹ tests 30\nℹ suites 0\nℹ pass 30\nℹ fail 0\nℹ duration_ms 120\n[mumble] 30 lines of passing tests elided');
});

test('hidden: a failing, short or other text gives null', () => {
  assert.equal(compact(node.replace('ℹ fail 0', 'ℹ fail 2')), null);
  assert.equal(compact('ℹ tests 1\nℹ pass 1\nℹ fail 0'), null);
  assert.equal(compact('x'.repeat(2000)), null);
});

test('hidden: a passing vitest log keeps its summary lines', () => {
  const vitest = [...Array.from({ length: 30 }, (_, i) => ` ✓ src/a${i}.spec.ts (3 tests) 4ms`), ' Test Files  30 passed (30)', '      Tests  90 passed (90)'].join('\n');
  const out = compact(vitest) ?? '';
  assert.match(out, /Test Files {2}30 passed \(30\)/);
  assert.match(out, /Tests {2}90 passed \(90\)/);
  assert.match(out, /\[mumble\] 30 lines of passing tests elided$/);
});

test('hidden: shrinkText uses it first', () => {
  assert.match(shrink.shrinkText(node) ?? '', /lines of passing tests elided/);
});
