import assert from 'node:assert/strict';
import { test } from 'node:test';
import { limitSummary, networkFailure, retryDelays, usageLimit } from '../src/transient-failure.ts';

test('networkFailure finds network errors and ignores others', () => {
  for (const text of ['claude exit 1: API Error: Can\'t reach the API server (ENOTFOUND)', 'EAI_AGAIN x', 'read ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'socket hang up', 'TypeError: fetch failed']) assert.ok(networkFailure(text), text);
  assert.equal(networkFailure('test failed'), undefined);
});

test('usageLimit matches plan limits but not a plain rate limit', () => {
  assert.equal(usageLimit("You've hit your weekly limit · resets 10am (Europe/Zurich)"), true);
  assert.equal(usageLimit('You have hit your 5-hour limit'), true);
  assert.equal(usageLimit('Usage limit reached'), true);
  assert.equal(usageLimit('429 rate limit exceeded'), false);
});

test('limitSummary gives the line and the reset text', () => {
  assert.deepEqual(limitSummary("x\nYou've hit your weekly limit · resets 10am (Europe/Zurich)"), { line: "You've hit your weekly limit · resets 10am (Europe/Zurich)", resets: '10am (Europe/Zurich)' });
  assert.deepEqual(limitSummary('Usage limit reached'), { line: 'Usage limit reached' });
});

test('retryDelays scale with HK_RETRY_DELAY_MS', () => {
  assert.deepEqual(retryDelays({}), [15_000, 60_000, 180_000]);
  assert.deepEqual(retryDelays({ HK_RETRY_DELAY_MS: '10' }), [10, 40, 120]);
});
