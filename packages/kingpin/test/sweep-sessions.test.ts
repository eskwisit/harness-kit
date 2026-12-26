import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { git, hookStateFile, sessionDir } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { startSession } from '../src/session.ts';
import { readSession, writeSession } from '../src/session-state.ts';
import { sweepSessions } from '../src/sweep-sessions.ts';

const DAY = 24 * 3600 * 1000;
const dead = (n: number) => `pi-99999999-${n}`;
const old = (n: number) => `old-${process.pid}-${n}`;

function setup(files: Record<string, string> = {}) {
  const r = repo({ 'a.txt': 'v0\n', ...files });
  const profile = r.profile();
  let starts = 0;
  const end = (...ids: string[]) => ids.forEach((id) => writeSession(r.root, id, { ...readSession(r.root, id)!, touched: 0 }));
  return { r, end, profile, dir: (id: string) => sessionDir(r.root, id), next: () => startSession(profile, `next-${++starts}`) };
}

const keptLines = (lines: string[]) => lines.filter((l) => l.startsWith('hk keeps '));

test('the sweep removes an ended session when a tracked file matches an ignore rule', () => {
  const { r, profile, dir, next } = setup({ 'docs/memory.md': 'm\n' });
  writeFileSync(join(r.root, '.git', 'info', 'exclude'), 'memory.md\n');
  startSession(profile, dead(1));
  assert.deepEqual(keptLines(next()), []);
  assert.equal(existsSync(dir(dead(1))), false);
  assert.equal(readSession(r.root, dead(1)), null);
});

test('the sweep lands a change of a tracked file that matches an ignore rule before it removes the checkout', () => {
  const { r, profile, dir, next } = setup({ 'docs/memory.md': 'm\n' });
  writeFileSync(join(r.root, '.git', 'info', 'exclude'), 'memory.md\n');
  startSession(profile, dead(1));
  writeFileSync(join(dir(dead(1)), 'docs', 'memory.md'), 'mine\n');
  next();
  assert.equal(existsSync(dir(dead(1))), false);
  assert.equal(readFileSync(join(r.root, 'docs', 'memory.md'), 'utf8'), 'mine\n');
});

test('never deletes unlanded work: the sweep keeps file versions that are only in the old checkout and gives one line with a count', () => {
  const { r, profile, dir, next, end } = setup();
  writeFileSync(join(r.root, 'a.txt'), 'v1\n');
  for (const n of [1, 2, 3]) startSession(profile, old(n));
  end(old(1), old(2), old(3));
  writeFileSync(join(r.root, 'a.txt'), 'v2\n');
  const lines = keptLines(next());
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /^hk keeps 3 old session checkouts in .*\.hk-sessions/);
  for (const n of [1, 2, 3]) {
    assert.equal(readFileSync(join(dir(old(n)), 'a.txt'), 'utf8'), 'v1\n');
    assert.notEqual(readSession(r.root, old(n)), null);
  }
  assert.deepEqual(keptLines(next()), []);
});

test('never deletes unlanded work: the sweep keeps a checkout with an ignored file of the user', () => {
  const { profile, dir, next } = setup({ '.gitignore': '.env\n' });
  startSession(profile, dead(1));
  writeFileSync(join(dir(dead(1)), '.env'), 'SECRET=1\n');
  assert.match(keptLines(next())[0] ?? '', /^hk keeps 1 old session checkout in /);
  assert.equal(readFileSync(join(dir(dead(1)), '.env'), 'utf8'), 'SECRET=1\n');
});

test('the sweep removes a checkout whose file versions are in the git history', () => {
  const { r, profile, dir, next } = setup();
  writeFileSync(join(r.root, 'a.txt'), 'v1\n');
  startSession(profile, dead(1));
  git(r.root, ['commit', '-qam', 'feat: one']);
  writeFileSync(join(r.root, 'a.txt'), 'v2\n');
  git(r.root, ['commit', '-qam', 'feat: two']);
  assert.deepEqual(keptLines(next()), []);
  assert.equal(existsSync(dir(dead(1))), false);
});

test('a checkout that stays does not stop the sweep, and hk checks it again after one day', () => {
  const { r, profile, dir, next, end } = setup({ '.gitignore': '.env\n' });
  for (const n of [1, 2]) startSession(profile, old(n));
  end(old(1), old(2));
  writeFileSync(join(dir(old(1)), '.env'), 'SECRET=1\n');
  next();
  assert.equal(existsSync(dir(old(2))), false);
  rmSync(join(dir(old(1)), '.env'));
  next();
  assert.equal(existsSync(dir(old(1))), true);
  writeSession(r.root, old(1), { ...readSession(r.root, old(1))!, swept: Date.now() - 2 * DAY });
  next();
  assert.equal(existsSync(dir(old(1))), false);
});

test('the sweep takes a conversation of a running app as ended when its own hook file is old', () => {
  const { r, profile, dir, next } = setup();
  const active = `pi-${process.pid}-1`;
  const quiet = `pi-${process.pid}-2`;
  for (const id of [active, quiet]) {
    startSession(profile, id);
    writeSession(r.root, id, { ...readSession(r.root, id)!, touched: 0 });
    mkdirSync(dirname(hookStateFile(id)), { recursive: true });
    writeFileSync(hookStateFile(id), '{}');
  }
  const time = (Date.now() - 8 * DAY) / 1000;
  utimesSync(hookStateFile(quiet), time, time);
  next();
  assert.equal(existsSync(dir(active)), true);
  assert.equal(existsSync(dir(quiet)), false);
  rmSync(hookStateFile(active), { force: true });
});

test('the sweep stops at its time budget and the next one goes on with a checkout that had no check', () => {
  const { r, profile, end } = setup();
  for (const n of [1, 2]) startSession(profile, old(n));
  end(old(1), old(2));
  const seen: string[] = [];
  const slow = (name: string) => {
    seen.push(name);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
    return ['stays'];
  };
  sweepSessions(r.root, 'x', slow, 1500);
  assert.equal(seen.length, 1);
  sweepSessions(r.root, 'x', slow, 1500);
  assert.deepEqual([...seen].sort(), [old(1), old(2)]);
});
