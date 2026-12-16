import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { gate } from '../src/gate.ts';

const manifest = JSON.stringify({ devDependencies: { eslint: '1.0.0' } });

test('gate names the install command when node_modules is missing, once', async () => {
  const r = repo({ 'package.json': manifest, 'yarn.lock': '' });
  const proof = await gate(r.profile({ commands: { lint: 'yarn eslint .', test: 'yarn eslint .' } }), { role: 'all', base: 'HEAD' });
  assert.equal(proof.ok, false);
  assert.equal(proof.steps.filter((s) => !s.ok).length, 1);
  assert.equal(proof.steps.at(-1)!.out, `node_modules is missing (tools declared in ${join(r.root, 'package.json')}). Run: yarn install`);
});

test('gate names the tool that is declared but not installed', async () => {
  const r = repo({ 'package.json': manifest, 'package-lock.json': '' });
  mkdirSync(join(r.root, 'node_modules/.bin'), { recursive: true });
  const proof = await gate(r.profile({ commands: { lint: 'npx eslint .' } }), { role: 'all', base: 'HEAD' });
  const step = proof.steps.at(-1)!;
  assert.equal(proof.ok, false);
  assert.equal(step.name, 'lint');
  assert.equal(step.out, `eslint is not installed (declared in ${join(r.root, 'package.json')}). Run: npm install`);
});

test('gate runs an installed tool and a tool that is not declared', async () => {
  const r = repo({ 'package.json': manifest });
  mkdirSync(join(r.root, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(r.root, 'node_modules/.bin/eslint'), '');
  const proof = await gate(r.profile({ commands: { lint: 'eslint --version || true', test: 'true' } }), { role: 'all', base: 'HEAD' });
  assert.equal(proof.ok, true);
});

test('gate fails with a message when the working directory is missing', async () => {
  const r = repo();
  const proof = await gate(r.profile({ commands: { lint: 'true' } }), { role: 'all', base: 'HEAD', cwd: join(r.root, 'gone') });
  assert.equal(proof.ok, false);
  assert.equal(proof.steps[0]!.out, `working directory ${join(r.root, 'gone')} does not exist`);
});
