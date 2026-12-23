import assert from 'node:assert/strict';
import { test } from 'node:test';
import { desktopProviders, withDesktopModels } from '../src/desktop-catalog.ts';
import { candidates } from '../src/models.ts';

const facts = new Map([
  ['anthropic/claude-opus-5', { price: 30, released: '2026-07-24' }],
  ['anthropic/claude-opus-5-5', { price: 30, released: '2026-11-01' }],
  ['openai/gpt-6', { price: 20 }],
  ['google/gemini-4-neon', { price: 12 }],
]);

test('the PI-Desktop catalog has only the models of the PI-Desktop providers', () => {
  const listed = [{ provider: 'google', id: 'gemini-4-neon', price: 12 }, { provider: 'anthropic', id: 'claude-opus-5', price: 30 }];
  const all = withDesktopModels(listed, ['anthropic'], facts);
  assert.deepEqual(all.map((m) => `${m.provider}/${m.id}`), ['anthropic/claude-opus-5', 'anthropic/claude-opus-5-5']);
});

test('without a PI-Desktop provider, the PI-Desktop catalog keeps the models of pi', () => {
  const listed = [{ provider: 'google', id: 'gemini-4-neon', price: 12 }];
  assert.deepEqual(withDesktopModels(listed, [], facts), listed);
});

test('a model of the profile on a different provider does not go into a PI-Desktop subagent file', () => {
  const all = withDesktopModels([{ provider: 'google', id: 'gemini-4-neon', price: 12 }], ['anthropic'], facts);
  assert.ok(!candidates('pi-desktop', { id: 'ui', tier: 'large' } as never, { large: ['gemini-4-neon'] }, all, 'google').includes('google/gemini-4-neon'));
});

test('a tier model of the profile selects the newest model of a PI-Desktop provider', () => {
  const all = withDesktopModels([{ provider: 'google', id: 'gemini-4-neon', price: 12 }], ['anthropic'], facts);
  assert.equal(candidates('pi-desktop', { id: 'ui', tier: 'large' } as never, { large: ['opus'] }, all, 'google')[0], 'anthropic/claude-opus-5-5');
});

test('without the database of PI-Desktop, there is no PI-Desktop provider', () => {
  assert.deepEqual(desktopProviders('/no/such/pi.sqlite'), []);
});
