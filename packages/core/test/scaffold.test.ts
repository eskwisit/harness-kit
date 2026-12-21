import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detect, load, PROFILE_SCHEMA } from '../src/profile.ts';
import { scaffold } from '../src/scaffold.ts';
import { repo } from '../src/testing/repo.ts';

test('scaffold writes only the schema link, the detected commands, models and thinking', () => {
  const r = repo({ 'package.json': '{"name":"demo","scripts":{"lint":"eslint .","test":"vitest"}}\n' });
  const text = scaffold(r.root);
  assert.ok(text.endsWith('}\n'));
  assert.deepEqual(JSON.parse(text), { $schema: PROFILE_SCHEMA, commands: detect(r.root).commands, models: { large: ['opus'] }, thinking: { max: 'medium' } });
  assert.equal(text, `${JSON.stringify(JSON.parse(text), null, 2)}\n`);
});

test('the profile of a scaffold is the detected profile with the guide values', () => {
  const r = repo();
  r.write({ 'harness.json': scaffold(r.root) });
  assert.deepEqual(load(r.root), { ...detect(r.root), models: { large: ['opus'] }, thinking: { max: 'medium' } });
});
