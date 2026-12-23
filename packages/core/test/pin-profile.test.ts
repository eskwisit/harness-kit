import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pinProfile } from '../src/pin-profile.ts';
import { load } from '../src/profile.ts';
import { shrinkProfile } from '../src/shrink-profile.ts';
import { repo } from '../src/testing/repo.ts';

const read = (root: string) => JSON.parse(readFileSync(join(root, 'harness.json'), 'utf8')) as Record<string, unknown>;

test('pinProfile writes the found models and thinking maximum into harness.json, one time', () => {
  const r = repo({ 'harness.json': '{"commit":{"sign":false}}\n' });
  const pins = { models: { large: ['anthropic/big-2', 'anthropic/big-1'] }, thinking: { max: 'medium' as const } };
  assert.deepEqual(pinProfile(r.root, pins), ['harness.json']);
  assert.deepEqual(read(r.root), { commit: { sign: false }, models: { large: ['anthropic/big-2', 'anthropic/big-1'] }, thinking: { max: 'medium' } });
  assert.deepEqual(load(r.root).models, { large: ['anthropic/big-2', 'anthropic/big-1'] });
  assert.deepEqual(pinProfile(r.root, pins), []);
});

test('pinProfile replaces its own earlier value, but keeps a value that the user changed', () => {
  const r = repo({ 'harness.json': '{"models":{"small":["mine"]}}\n' });
  pinProfile(r.root, { models: { small: ['a/s-1'], large: ['a/l-1'] } });
  assert.deepEqual(read(r.root)['models'], { small: ['mine'], large: ['a/l-1'] });
  pinProfile(r.root, { models: { small: ['a/s-2'], large: ['a/l-2'] } });
  assert.deepEqual(read(r.root)['models'], { small: ['mine'], large: ['a/l-2'] });
  writeFileSync(join(r.root, 'harness.json'), '{"models":{"small":["mine"],"large":["user"]}}\n');
  assert.deepEqual(pinProfile(r.root, { models: { large: ['a/l-3'] } }), []);
  assert.deepEqual(read(r.root)['models'], { small: ['mine'], large: ['user'] });
});

test('pinProfile writes no harness.json when the repo has none', () => {
  const r = repo();
  assert.deepEqual(pinProfile(r.root, { models: { large: ['a/l-1'] } }), []);
});

test('shrinkProfile keeps the pinned models, because hk has no default models', () => {
  const r = repo({ 'harness.json': '{}\n' });
  pinProfile(r.root, { models: { large: ['a/l-1'] }, thinking: { max: 'low' } });
  shrinkProfile(r.root);
  assert.deepEqual(read(r.root), { models: { large: ['a/l-1'] }, thinking: { max: 'low' } });
});
