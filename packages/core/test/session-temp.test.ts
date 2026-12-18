import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { hookPendingFile, hookSessions, hookStateFile, piAlive, removeSessionTemp, sessionAlive, sessionTempPaths, warnMarkFile } from '../src/session-temp.ts';

const scratch = () => mkdtempSync(join(tmpdir(), 'hk-temp-test-'));

test('the hook state, pending and warning files keep their names', () => {
  assert.equal(hookStateFile('a/b c', '/t'), join('/t', 'hk-hook', 'a_b_c.json'));
  assert.equal(hookPendingFile('a/b-c', '/t'), join('/t', 'hk-hook', 'a_b-c.pending.json'));
  assert.equal(warnMarkFile('a/b-c', '/t'), join('/t', 'hk-warn-a_b_c'));
});

test('removeSessionTemp removes the hook, warning and mumble files of one session and keeps the files of other sessions', () => {
  const tmp = scratch();
  const cwd = scratch();
  for (const id of ['s-1', 's-2']) {
    for (const path of sessionTempPaths(id, cwd, tmp)) {
      mkdirSync(join(path, '..'), { recursive: true });
      if (path.includes('mumble')) {
        mkdirSync(path, { recursive: true });
        writeFileSync(join(path, 'a.txt'), 'x');
      } else writeFileSync(path, '{}');
    }
  }
  const removed = removeSessionTemp('s-1', cwd, tmp);
  assert.equal(removed.length, 7);
  assert.ok(removed.includes(join(cwd, '.hk', 'mumble', 's-1')));
  assert.ok(removed.includes(join(tmp, 'mumble', 's-1')));
  assert.ok(sessionTempPaths('s-1', cwd, tmp).every((p) => !existsSync(p)));
  assert.ok(sessionTempPaths('s-2', cwd, tmp).every((p) => existsSync(p)));
  assert.deepEqual(removeSessionTemp('s-1', cwd, tmp), []);
});

test('sessionAlive: a recent hook state file is alive, an old one or a missing one is not', () => {
  const tmp = scratch();
  const file = hookStateFile('abc', tmp);
  assert.equal(sessionAlive('abc', { tmp }), false);
  assert.equal(sessionAlive('abc', { tmp, missing: true }), true);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, '{}');
  assert.equal(sessionAlive('abc', { tmp }), true);
  const old = (Date.now() - 8 * 24 * 3600 * 1000) / 1000;
  utimesSync(file, old, old);
  assert.equal(sessionAlive('abc', { tmp }), false);
  assert.deepEqual(hookSessions(tmp), ['abc']);
});

test('a pi session is alive while its process runs, whatever its hook file', () => {
  const tmp = scratch();
  assert.equal(piAlive('abc'), null);
  assert.equal(piAlive(`pi-${process.pid}-1`), true);
  assert.equal(sessionAlive(`pi-${process.pid}-1`, { tmp }), true);
  assert.equal(piAlive('pi-2147483646-1'), false);
  assert.equal(sessionAlive('pi-2147483646-1', { tmp, missing: true }), false);
});
