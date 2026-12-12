import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { acquireRunLock, lockPath } from '../src/run-lock.ts';

const deadPid = (): number => {
  const p = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))']);
  return Number(p.stdout.toString());
};

test('acquireRunLock writes the pid and release removes the lock', async () => {
  const r = repo({ 'a.txt': 'a\n' });
  const release = await acquireRunLock(r.root, { log: () => undefined });
  assert.equal(JSON.parse(readFileSync(lockPath(r.root), 'utf8')).pid, process.pid);
  release();
  release();
  assert.equal(existsSync(lockPath(r.root)), false);
});

test('acquireRunLock takes over a stale lock', async () => {
  const r = repo({ 'a.txt': 'a\n' });
  const first = await acquireRunLock(r.root, { log: () => undefined });
  writeFileSync(lockPath(r.root), JSON.stringify({ pid: deadPid() }));
  const lines: string[] = [];
  const release = await acquireRunLock(r.root, { log: (l) => lines.push(l) });
  assert.equal(JSON.parse(readFileSync(lockPath(r.root), 'utf8')).pid, process.pid);
  assert.deepEqual(lines, []);
  release();
  first();
});

test('acquireRunLock waits for a live holder and logs one line', async () => {
  const r = repo({ 'a.txt': 'a\n' });
  const holder = await acquireRunLock(r.root, { log: () => undefined });
  const lines: string[] = [];
  let got = false;
  const second = acquireRunLock(r.root, { log: (l) => lines.push(l), pollMs: 50 }).then((rel) => {
    got = true;
    return rel;
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(got, false);
  assert.equal(lines.length, 1);
  holder();
  const release = await second;
  assert.equal(lines.length, 1);
  assert.equal(existsSync(lockPath(r.root)), true);
  release();
  assert.equal(existsSync(lockPath(r.root)), false);
});
