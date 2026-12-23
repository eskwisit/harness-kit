import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discoverPins, sharedMax } from '../src/discover-pins.ts';

const facts = new Map([
  ['anthropic/claude-haiku-5-5', { price: 0.6 }],
  ['anthropic/claude-sonnet-5-5', { price: 12 }],
  ['anthropic/claude-opus-5-5', { price: 24 }],
  ['anthropic/claude-opus-9', { price: 99 }],
]);

const usable = [
  { provider: 'anthropic', id: 'claude-opus-5-5', levels: ['low' as const, 'medium' as const] },
  { provider: 'anthropic', id: 'claude-sonnet-5-5', levels: ['low' as const, 'medium' as const] },
  { provider: 'anthropic', id: 'claude-haiku-5-5', levels: ['off' as const, 'low' as const, 'medium' as const] },
];

test('discoverPins gives the PI-Desktop models of each tier and their shared thinking maximum', () => {
  assert.deepEqual(discoverPins(usable, facts), {
    models: { small: ['anthropic/claude-haiku-5-5'], mid: ['anthropic/claude-sonnet-5-5'], large: ['anthropic/claude-opus-5-5'] },
    thinking: { max: 'medium' },
  });
});

test('discoverPins finds nothing without PI-Desktop models, so the agent uses its own model', () => {
  assert.deepEqual(discoverPins([], facts), {});
});

test('sharedMax gives no maximum when a model gives no thinking level', () => {
  assert.equal(sharedMax([{ levels: ['low', 'high'] }, { levels: ['medium'] }]), 'medium');
  assert.equal(sharedMax([{ levels: ['low'] }, { levels: [] }]), undefined);
  assert.equal(sharedMax([]), undefined);
});
