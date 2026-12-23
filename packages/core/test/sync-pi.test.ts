import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { piAgentsDir } from '../src/subagents.ts';
import { syncPi } from '../src/sync-pi.ts';
import { repo } from '../src/testing/repo.ts';

const hkFile = (id: string) => `---\nname: hk-${id}\ndescription: hk role ${id}. Use for ${id}.\n---\n`;

test('syncPi writes a PI-Desktop subagent file for each role and keeps the files that hk did not write', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  writeFileSync(join(dir, 'hk-other.md'), 'x\n');
  writeFileSync(join(dir, 'mine.md'), hkFile('mine'));
  const profile = repo().profile();
  assert.ok(syncPi(profile, dir).includes(join(dir, 'hk-explorer.md')));
  assert.match(readFileSync(join(dir, 'hk-implementer.md'), 'utf8'), /name: hk-implementer\n[\s\S]*tools: \[Read, Glob, Grep, Bash, Edit, Write\]/);
  assert.equal(existsSync(join(dir, 'hk-other.md')), true);
  assert.equal(existsSync(join(dir, 'mine.md')), true);
  assert.deepEqual(syncPi(profile, dir), []);
});

test('syncPi removes the hk subagent files of roles that the repo does not have', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  writeFileSync(join(dir, 'hk-charts.md'), hkFile('charts'));
  const written = syncPi(repo().profile(), dir);
  assert.ok(written.includes(join(dir, 'hk-charts.md')));
  assert.equal(existsSync(join(dir, 'hk-charts.md')), false);
  assert.equal(existsSync(join(dir, 'hk-explorer.md')), true);
});

test('syncPi writes nothing without a folder, and HK_PI_AGENTS_DIR=none gives no folder', () => {
  const before = process.env['HK_PI_AGENTS_DIR'];
  process.env['HK_PI_AGENTS_DIR'] = 'none';
  try {
    assert.equal(piAgentsDir(), null);
    assert.deepEqual(syncPi(repo().profile(), null), []);
  } finally {
    if (before === undefined) delete process.env['HK_PI_AGENTS_DIR'];
    else process.env['HK_PI_AGENTS_DIR'] = before;
  }
});
