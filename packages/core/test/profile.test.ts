import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { detect, load, PROFILE_SCHEMA, serialize } from '../src/profile.ts';
import { repo } from '../src/testing/repo.ts';

type Schema = { properties: Record<string, Schema>; $ref?: string };

const schema = JSON.parse(readFileSync(new URL('../harness.schema.json', import.meta.url), 'utf8')) as Schema;
const keys = (o: object) => Object.keys(o).sort();

test('the schema has each key of the profile, and no other key', () => {
  const written = JSON.parse(serialize(detect('/nonexistent'))) as Record<string, object>;
  assert.deepEqual(keys(schema.properties).filter((k) => k !== 'docs'), keys(written));
  for (const k of ['limits', 'ste']) assert.deepEqual(keys(schema.properties[k]!.properties).filter((x) => x !== 'dictionary'), keys(written[k]!));
  assert.deepEqual(keys(schema.properties['commit']!.properties).filter((x) => x !== 'map' && x !== 'order'), keys(written['commit']!));
});

test('the harness.json of this repo has only keys of the schema', () => {
  const own = JSON.parse(readFileSync(new URL('../../../harness.json', import.meta.url), 'utf8')) as object;
  assert.deepEqual(keys(own).filter((k) => !(k in schema.properties)), []);
});

test('hk init writes the schema link, and load ignores it', () => {
  const r = repo({ 'harness.json': serialize(detect('/nonexistent')) });
  assert.equal((JSON.parse(readFileSync(`${r.root}/harness.json`, 'utf8')) as { $schema: string }).$schema, PROFILE_SCHEMA);
  assert.equal('$schema' in load(r.root), false);
});

test('the protected globs of harness.json add to the default globs', async () => {
  const { load, DEFAULT_PROTECTED } = await import('../src/profile.ts');
  const { repo } = await import('../src/testing/repo.ts');
  const p = load(repo({ 'harness.json': '{"protected":["secrets/**","AGENTS.md"]}' }).root).protected;
  assert.deepEqual(p, [...DEFAULT_PROTECTED, 'secrets/**']);
});

test('the models and thinking of harness.json add to the defaults, key by key', () => {
  const r = repo({ 'harness.json': '{"models":{"reviewer":"sonnet"},"thinking":{"retry":true}}\n' });
  const p = load(r.root);
  assert.deepEqual(p.models, { large: ['opus'], reviewer: 'sonnet' });
  assert.deepEqual(p.thinking, { max: 'medium', retry: true });
});
