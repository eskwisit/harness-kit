import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { agentRules, mergeAgentSettings, voiceRules } from '../src/agent-settings.ts';
import { hasMumble } from '../src/has-mumble.ts';
import { repo } from '../src/testing/repo.ts';

test('without mumble, hk gives an STE line for ste and a short-reply line for the other voices', () => {
  assert.deepEqual(voiceRules('normal', false), []);
  assert.match(voiceRules('ste', false)[0]!, /ASD-STE100/);
  for (const v of ['terse', 'mumble', 'ultra'] as const) assert.match(voiceRules(v, false)[0]!, /short replies/);
});

test('with mumble, hk gives no voice line', () => {
  for (const v of ['terse', 'ste', 'mumble', 'ultra'] as const) assert.deepEqual(voiceRules(v, true), []);
  assert.deepEqual(agentRules(mergeAgentSettings({ voice: 'ultra' }), 'pnpm exec hk', true), []);
});

test('hasMumble finds the mumble package of the repo', () => {
  const r = repo();
  assert.equal(hasMumble(r.root), false);
  const dir = join(r.root, 'node_modules', '@eskwisit', 'mumble');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{}');
  assert.equal(hasMumble(r.root), true);
});
