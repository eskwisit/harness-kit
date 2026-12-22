import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hkDir } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { commands } from '../src/commands.ts';
import { lockPath } from '../src/run-lock.ts';

const call = async (root: string, args: string[]): Promise<{ code: number; lines: string[] }> => {
  const lines: string[] = [];
  const cwd = process.cwd();
  process.chdir(root);
  try {
    const code = await commands.run!(args, { cli: 'hk', root: () => root, out: (l) => lines.push(l), fail: () => 1 });
    return { code, lines };
  } finally {
    process.chdir(cwd);
  }
};

const fakeJob = (root: string, id: string, files: Record<string, string>): void => {
  const jobs = join(hkDir(root), 'jobs');
  mkdirSync(jobs, { recursive: true });
  for (const [ext, text] of Object.entries(files)) writeFileSync(join(jobs, `${id}.${ext}`), text);
};

test('run --wait without a job says to start one', async () => {
  const r = repo();
  const { code, lines } = await call(r.root, ['--wait']);
  assert.equal(code, 2);
  assert.match(lines[0]!, /run --background/);
});

test('run --wait with an id gives the exit code of the run', async () => {
  const r = repo();
  fakeJob(r.root, 'j1', { log: 'done\n', exit: '1' });
  const { code, lines } = await call(r.root, ['--wait', 'j1']);
  assert.equal(code, 1);
  assert.deepEqual(lines, ['done']);
});

test('run --wait without an id waits for the last run job', async () => {
  const r = repo();
  fakeJob(r.root, 'j2', { log: 'ok\n', exit: '0' });
  writeFileSync(join(hkDir(r.root), 'run-job'), 'j2');
  const { code, lines } = await call(r.root, ['--wait']);
  assert.equal(code, 0);
  assert.deepEqual(lines, ['ok']);
});

test('run --background starts no second run while a run job runs', async () => {
  const r = repo();
  fakeJob(r.root, 'j3', { log: '' });
  writeFileSync(join(hkDir(r.root), 'run-job'), 'j3');
  const { code, lines } = await call(r.root, ['--background']);
  assert.equal(code, 0);
  assert.match(lines[0]!, /^run job j3 is already running. Wait with: .*hk run --wait j3$/);
});

test('run --background reports the owner of the run lock when no job id is known', async () => {
  const r = repo();
  hkDir(r.root);
  writeFileSync(lockPath(r.root), JSON.stringify({ pid: process.pid }));
  const { code, lines } = await call(r.root, ['--background']);
  assert.equal(code, 0);
  assert.match(lines[0]!, new RegExp(`already active \\(pid ${process.pid}\\)`));
});
