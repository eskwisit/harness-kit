import assert from 'node:assert/strict';
import { test } from 'node:test';
import { role } from '@eskwisit/core';
import { modelFor, pick, tierOf, type Model } from '../src/models.ts';

const list = (provider: string, ids: string[]): Model[] => ids.map((id) => ({ provider, id }));
const models = [
  ...list('anthropic', ['claude-haiku-4-5', 'claude-haiku-4-5-20251001', 'claude-haiku-5-5', 'claude-sonnet-4-5', 'claude-sonnet-5-5', 'claude-opus-4-8', 'claude-opus-5-5', 'claude-fable-5']),
  ...list('google', ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-pro-latest']),
];

test('the tier comes from the family in the id', () => {
  assert.equal(tierOf('claude-haiku-5-5'), 'small');
  assert.equal(tierOf('gemini-3.5-flash-lite'), 'small');
  assert.equal(tierOf('gemini-3.8-flash'), 'mid');
  assert.equal(tierOf('claude-opus-5-5'), 'large');
  assert.equal(tierOf('claude-fable-5'), null);
});

test('pick gives the newest model of the tier, from the default provider first', () => {
  assert.equal(pick(models, 'small', 'anthropic'), 'anthropic/claude-haiku-5-5');
  assert.equal(pick(models, 'large', 'anthropic'), 'anthropic/claude-opus-5-5');
  assert.equal(pick(models, 'large', 'google'), 'google/gemini-2.5-pro');
  assert.equal(pick(models, 'mid', 'google'), 'google/gemini-3.8-flash');
  assert.equal(pick(models, 'fable'), 'anthropic/claude-fable-5');
  assert.equal(pick(models, 'anthropic/claude-opus-4-8'), 'anthropic/claude-opus-4-8');
  assert.equal(pick(models, 'nothing'), undefined);
});

test('the profile can set a model for a role or a tier', () => {
  assert.equal(modelFor('pi', role('reviewer'), {}, models), pick(models, 'large', undefined));
  assert.equal(modelFor('pi', role('explorer'), { small: 'sonnet' }, models), 'anthropic/claude-sonnet-5-5');
  assert.equal(modelFor('claude', role('explorer')), 'haiku');
  assert.equal(modelFor('claude', role('reviewer'), { reviewer: 'fable' }), 'fable');
  assert.throws(() => modelFor('pi', role('explorer'), {}, []), /no small model/);
});
