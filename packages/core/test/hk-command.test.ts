import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hkCommand } from '../src/subagents.ts';
import { repo } from '../src/testing/repo.ts';

test('hkCommand gives pnpm exec hk, node_modules/.bin/hk for a repo with an hk script, and npx hk', () => {
  const plain = repo({ 'package.json': '{}\n' });
  const own = repo({ 'package.json': JSON.stringify({ scripts: { hk: 'node src/cli.ts' } }) });
  assert.equal(hkCommand({ pm: 'pnpm', root: plain.root }), 'pnpm exec hk');
  assert.equal(hkCommand({ pm: 'pnpm', root: own.root }), 'node_modules/.bin/hk');
  assert.equal(hkCommand({ pm: 'pnpm' }), 'pnpm exec hk');
  assert.equal(hkCommand({ pm: 'npm', root: own.root }), 'npx hk');
});
