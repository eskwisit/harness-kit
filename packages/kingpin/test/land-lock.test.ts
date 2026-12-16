import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { acquireLandLock, landLockPath, withLandLock } from '../src/land-lock.ts';

const deadPid = (): number => Number(spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))']).stdout.toString());

test('the land lock holds the pid, can be taken again by its holder and goes with the last release', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const outer = acquireLandLock(r.root);
  assert.equal(JSON.parse(readFileSync(landLockPath(r.root), 'utf8')).pid, process.pid);
  const inner = acquireLandLock(r.root);
  inner();
  inner();
  assert.equal(existsSync(landLockPath(r.root)), true);
  outer();
  assert.equal(existsSync(landLockPath(r.root)), false);
});

test('the land lock takes over a lock of a dead process', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const release = acquireLandLock(r.root);
  writeFileSync(landLockPath(r.root), JSON.stringify({ pid: deadPid() }));
  release();
  writeFileSync(landLockPath(r.root), JSON.stringify({ pid: deadPid() }));
  assert.equal(withLandLock(r.root, () => readFileSync(landLockPath(r.root), 'utf8')).includes(String(process.pid)), true);
  assert.equal(existsSync(landLockPath(r.root)), false);
});

test('the land lock times out while a live process holds it', () => {
  const r = repo({ 'a.txt': 'a\n' });
  acquireLandLock(r.root)();
  mkdirSync(dirname(landLockPath(r.root)), { recursive: true });
  writeFileSync(landLockPath(r.root), JSON.stringify({ pid: process.ppid }));
  assert.throws(() => acquireLandLock(r.root, { timeoutMs: 100, pollMs: 10 }), /held by pid/);
});
