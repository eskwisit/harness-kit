import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { repoVoice } from '../src/config.ts';

const repoWith = (voice?: string) => {
  const root = mkdtempSync(join(tmpdir(), 'mumble-repo-'));
  mkdirSync(join(root, '.git'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'harness.json'), JSON.stringify(voice ? { agents: { voice } } : {}));
  return root;
};

test('repoVoice maps agents.voice of harness.json to a mumble voice', () => {
  assert.equal(repoVoice(join(repoWith('ultra'), 'src')), 'ultra');
  assert.equal(repoVoice(repoWith('ste')), 'ste');
  assert.equal(repoVoice(repoWith('terse')), 'mumble');
  assert.equal(repoVoice(repoWith('normal')), 'off');
});

test('repoVoice gives null when harness.json sets no voice or the repo has no harness.json', () => {
  assert.equal(repoVoice(repoWith()), null);
  const root = mkdtempSync(join(tmpdir(), 'mumble-repo-'));
  mkdirSync(join(root, '.git'));
  assert.equal(repoVoice(root), null);
});
