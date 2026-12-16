import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { missingModules, missingTool } from '../src/missing-tools.ts';

const manifest = JSON.stringify({ devDependencies: { eslint: '1' } });

test('missing tools are reported for a repo without node_modules', () => {
  const r = repo({ 'package.json': manifest });
  assert.match(missingModules(r.root, ['eslint .']) ?? '', /node_modules is missing/);
  assert.match(missingTool(r.root, 'eslint .') ?? '', /eslint is not installed/);
});

test('a Yarn PnP repo has no node_modules and no missing tool', () => {
  for (const marker of ['.pnp.cjs', '.pnp.loader.mjs']) {
    const r = repo({ 'package.json': manifest, [marker]: '' });
    assert.equal(missingModules(r.root, ['eslint .']), null);
    assert.equal(missingTool(r.root, 'eslint .'), null);
  }
});
