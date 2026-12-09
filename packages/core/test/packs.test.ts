import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectPacks } from '../src/packs.ts';
import { detect } from '../src/profile.ts';
import { role, roles } from '../src/roles.ts';
import { effortFor } from '../src/thinking.ts';
import { repo } from '../src/testing/repo.ts';

test('a plain repo gets no pack, the generic roles and the commands of its scripts', () => {
  const r = repo({ 'package.json': JSON.stringify({ name: 'lib', scripts: { typecheck: 'tsc', test: 'vitest' } }), 'yarn.lock': '' });
  const p = detect(r.root);
  assert.deepEqual(p.packs, []);
  assert.equal(p.workspace, 'node');
  assert.equal(p.pm, 'yarn');
  assert.deepEqual(p.commands, { lint: 'yarn run typecheck', test: 'yarn run test' });
  assert.deepEqual(roles(p).map((x) => x.id), ['explorer', 'reviewer', 'implementer', 'unit-tester', 'e2e-tester', 'migrator', 'docs', 'merger']);
  assert.throws(() => role('angular-ui', p), /unknown role angular-ui/);
});

test('the packs plug in by detection and bring their roles', () => {
  const r = repo({ 'package.json': JSON.stringify({ dependencies: { '@angular/core': '^21.0.0' } }), 'nx.json': '{}' });
  assert.deepEqual(detectPacks(r.root), ['angular', 'nx']);
  assert.equal(role('angular-ui', detect(r.root)).tier, 'mid');
});

test('the profile can add a role and change a role', () => {
  const p = { packs: [], roles: { api: { does: 'REST handlers', write: ['src/api/**'] }, docs: { tier: 'mid' as const } } };
  assert.deepEqual(role('api', p).write, ['src/api/**']);
  assert.equal(role('docs', p).tier, 'mid');
});

test('thinking comes from the tier, the profile sets a level and a maximum', () => {
  const large = { id: 'reviewer', tier: 'large' as const };
  assert.equal(effortFor(large), 'high');
  assert.equal(effortFor({ id: 'explorer', tier: 'small' }), 'low');
  assert.equal(effortFor(large, { thinking: { roles: { reviewer: 'max' } } }), 'max');
  assert.equal(effortFor(large, { thinking: { roles: { large: 'xhigh' }, max: 'medium' } }), 'medium');
});
