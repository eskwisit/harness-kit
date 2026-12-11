import assert from 'node:assert/strict';
import { test } from 'node:test';
import { role } from '@eskwisit/core';
import type { Model } from '../src/catalog.ts';
import { candidates, matches, MAX_CANDIDATES, tiers } from '../src/models.ts';

const model = (provider: string, id: string, price?: number, released?: string): Model => ({ provider, id, ...(price === undefined ? {} : { price }), ...(released ? { released } : {}) });
const models = [
  model('anthropic', 'a-small-1', 1, '2026-01-01'),
  model('anthropic', 'a-small-2', 1, '2026-06-01'),
  model('anthropic', 'a-mid-1', 5, '2026-02-01'),
  model('anthropic', 'a-large-1', 20, '2026-02-01'),
  model('anthropic', 'a-large-2-20260101', 20, '2026-01-01'),
  model('anthropic', 'a-free'),
  model('b', 'b-small-1', 1, '2026-03-01'),
  model('b', 'b-mid-1', 5, '2026-03-01'),
  model('b', 'b-large-1', 20, '2026-05-01'),
];

test('the price bands of the models give the tiers', () => {
  const t = tiers(models);
  assert.equal(t.get('anthropic/a-small-2'), 'small');
  assert.equal(t.get('b/b-mid-1'), 'mid');
  assert.equal(t.get('b/b-large-1'), 'large');
  assert.equal(t.has('anthropic/a-large-2-20260101'), false);
  assert.equal(t.has('anthropic/a-free'), false);
});

test('matches finds an exact id or a part of an id, newest first', () => {
  assert.deepEqual(matches(models, 'b/b-mid-1').map((m) => m.id), ['b-mid-1']);
  assert.deepEqual(matches(models, 'small').map((m) => m.id), ['a-small-2', 'b-small-1', 'a-small-1']);
  assert.deepEqual(matches(models, 'nothing'), []);
});

test('the candidates are the newest models of the tier, one provider after the other', () => {
  assert.deepEqual(candidates('pi', role('explorer'), {}, models, 'anthropic'), ['anthropic/a-small-2', 'b/b-small-1', 'anthropic/a-small-1']);
  assert.deepEqual(candidates('pi', role('reviewer'), {}, models, 'b'), ['b/b-large-1', 'anthropic/a-large-1']);
  assert.deepEqual(candidates('claude', role('explorer'), {}, models, 'b'), ['anthropic/a-small-2', 'anthropic/a-small-1']);
  assert.deepEqual(candidates('pi', role('explorer'), {}, [], 'anthropic'), []);
});

test('the models of the profile come first', () => {
  assert.deepEqual(candidates('pi', role('explorer'), { explorer: 'free' }, models, 'anthropic')[0], 'anthropic/a-free');
  assert.deepEqual(candidates('pi', role('explorer'), { small: ['c/c-new', 'b-mid-1'] }, models, 'anthropic').slice(0, 2), ['c/c-new', 'b/b-mid-1']);
  assert.equal(candidates('pi', role('explorer'), { small: ['c/1', 'c/2', 'c/3', 'c/4', 'c/5'] }, models).length, MAX_CANDIDATES);
});
