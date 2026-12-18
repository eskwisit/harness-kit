import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { hasNode, hookEnv, lostWrapper, resolveEnv } from '../src/hook-env.ts';

function folder(withNode: boolean): string {
  const dir = mkdtempSync(join(tmpdir(), 'hk-env-'));
  if (withNode) writeFileSync(join(dir, 'node'), '#!/bin/sh\n', { mode: 0o755 });
  return dir;
}

test('resolveEnv keeps the environment when PATH has node', async () => {
  const env = { PATH: folder(true) };
  assert.equal(await resolveEnv(env, async () => assert.fail('no login shell')), env);
});

test('resolveEnv adds the PATH of the login shell when PATH has no node', async () => {
  const own = folder(false);
  const login = folder(true);
  const env = await resolveEnv({ PATH: own, HOME: '/h' }, async () => login);
  assert.deepEqual(env, { PATH: [login, own].join(delimiter), HOME: '/h' });
});

test('resolveEnv adds a node wrapper around the program when no PATH has node', async () => {
  const own = folder(false);
  const program = join(folder(false), 'app');
  mkdirSync(join(program, '..'), { recursive: true });
  writeFileSync(program, '#!/bin/sh\necho "$ELECTRON_RUN_AS_NODE $*"\n', { mode: 0o755 });
  const env = await resolveEnv({ PATH: own }, async () => '', program);
  const path = env['PATH'] ?? '';
  assert.ok(hasNode(path));
  const wrapper = join(path.split(delimiter)[0] ?? '', 'node');
  assert.equal(execFileSync(wrapper, ['cli.js', 'hook'], { encoding: 'utf8' }).trim(), '1 cli.js hook');
});

test('hookEnv reads the variables of the process at each call', async () => {
  process.env['HK_TEST_FRESH'] = 'one';
  assert.equal((await hookEnv())['HK_TEST_FRESH'], 'one');
  process.env['HK_TEST_FRESH'] = 'two';
  assert.equal((await hookEnv())['HK_TEST_FRESH'], 'two');
  delete process.env['HK_TEST_FRESH'];
});

test('lostWrapper finds a node wrapper folder that the temp sweep removed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hk-node-'));
  writeFileSync(join(dir, 'node'), '#!/bin/sh\n');
  assert.equal(lostWrapper([dir, '/usr/bin'].join(delimiter)), false);
  assert.equal(lostWrapper([join(tmpdir(), 'hk-node-gone'), '/usr/bin'].join(delimiter)), true);
  assert.equal(lostWrapper('/usr/bin'), false);
});
