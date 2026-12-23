import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { detect, load, PROFILE_SCHEMA, serialize } from '../src/profile.ts';
import { shrinkProfile } from '../src/shrink-profile.ts';
import { repo } from '../src/testing/repo.ts';

const read = (root: string) => JSON.parse(readFileSync(join(root, 'harness.json'), 'utf8')) as Record<string, unknown>;

test('shrinkProfile reduces a full dump of the defaults to the schema link and the keys that user settings change', () => {
  const r = repo();
  const p = detect(r.root);
  r.write({ 'harness.json': serialize(p) });
  const user = { run: { parallel: 8 }, worktrees: { cleanup: false } };
  const before = [load(r.root), load(r.root, user)];
  assert.deepEqual(shrinkProfile(r.root), [join(r.root, 'harness.json')]);
  assert.deepEqual(read(r.root), { $schema: PROFILE_SCHEMA, worktrees: p.worktrees, run: p.run, agents: JSON.parse(JSON.stringify(p.agents)) });
  assert.ok(readFileSync(join(r.root, 'harness.json'), 'utf8').endsWith('}\n'));
  assert.deepEqual([load(r.root), load(r.root, user)], before);
});

test('shrinkProfile keeps the changed values, the unknown keys and the load result', () => {
  const r = repo();
  const p = detect(r.root);
  const mixed = {
    ...JSON.parse(serialize(p)),
    custom: { a: 1 },
    models: { large: ['opus'], reviewer: 'sonnet' },
    thinking: { max: 'medium', retry: true },
    commands: { ...p.commands, lint: 'eslint .' },
    limits: { ...p.limits, ts: 300 },
    commit: { ...p.commit, scopes: ['core'], map: { 'src/**': 'core' } },
    protected: [...p.protected, 'secrets/**'],
    plugins: [...p.plugins, '@x/plugin', '!@y/plugin'],
    agents: { ...p.agents, push: false, shell: { allow: [], deny: ['rm -rf *'] } },
    worktrees: { ...p.worktrees, cleanup: false },
    run: { ...p.run, parallel: 2 },
  };
  r.write({ 'harness.json': `${JSON.stringify(mixed, null, 2)}\n` });
  const before = load(r.root);
  shrinkProfile(r.root);
  assert.deepEqual(read(r.root), {
    $schema: PROFILE_SCHEMA,
    custom: { a: 1 },
    models: { large: ['opus'], reviewer: 'sonnet' },
    thinking: { max: 'medium', retry: true },
    commands: { ...p.commands, lint: 'eslint .' },
    limits: { ts: 300 },
    commit: { scopes: ['core'], map: { 'src/**': 'core' } },
    protected: ['secrets/**'],
    plugins: ['@x/plugin', '!@y/plugin'],
    agents: mixed.agents,
    worktrees: mixed.worktrees,
    run: mixed.run,
  });
  assert.deepEqual(load(r.root), before);
});

test('shrinkProfile keeps an empty commands value, because it replaces the detected commands', () => {
  const r = repo({ 'package.json': '{"name":"demo","scripts":{"lint":"eslint ."}}\n', 'harness.json': '{"commands":{},"exclude":[]}\n' });
  assert.notDeepEqual(detect(r.root).commands, {});
  const before = load(r.root);
  shrinkProfile(r.root);
  assert.deepEqual(read(r.root), { commands: {} });
  assert.deepEqual(load(r.root), before);
});

test('shrinkProfile does not write when no value is a default', () => {
  const r = repo({ 'harness.json': '{ "$schema": "x", "limits": { "ts": 300 } }' });
  const file = join(r.root, 'harness.json');
  const mtime = statSync(file).mtimeMs;
  assert.deepEqual(shrinkProfile(r.root), []);
  assert.equal(readFileSync(file, 'utf8'), '{ "$schema": "x", "limits": { "ts": 300 } }');
  assert.equal(statSync(file).mtimeMs, mtime);
});

test('shrinkProfile does nothing without harness.json', () => {
  assert.deepEqual(shrinkProfile(repo().root), []);
});
