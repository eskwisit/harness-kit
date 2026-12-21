import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detect, load, PROFILE_SCHEMA } from '../src/profile.ts';
import { scaffold } from '../src/scaffold.ts';
import { repo } from '../src/testing/repo.ts';

test('scaffold writes only the schema link and the detected commands', () => {
  const r = repo({ 'package.json': '{"name":"demo","scripts":{"lint":"eslint .","test":"vitest"}}\n' });
  const text = scaffold(r.root);
  assert.ok(text.endsWith('}\n'));
  assert.deepEqual(JSON.parse(text), { $schema: PROFILE_SCHEMA, commands: detect(r.root).commands });
  assert.equal(text, `${JSON.stringify(JSON.parse(text), null, 2)}\n`);
});

test('the profile of a scaffold is the detected profile, with the default models and thinking', () => {
  const r = repo();
  r.write({ 'harness.json': scaffold(r.root) });
  assert.deepEqual(load(r.root), detect(r.root));
  assert.deepEqual([load(r.root).models, load(r.root).thinking], [{ large: ['opus'] }, { max: 'medium' }]);
});
