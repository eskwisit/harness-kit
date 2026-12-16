import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from '@eskwisit/core/testing';
import { hkDir } from '../src/gate-lock.ts';
import { STILL_RUNNING, waitJob } from '../src/gate-job.ts';

test('a running job gives exit code 75', () => {
  assert.equal(STILL_RUNNING, 75);
});

test('a finished job gives its exit code and log', async () => {
  const r = repo();
  const jobs = join(hkDir(r.root), 'jobs');
  mkdirSync(jobs, { recursive: true });
  writeFileSync(join(jobs, 'abc.log'), 'hello\n');
  writeFileSync(join(jobs, 'abc.exit'), '3');
  const lines: string[] = [];
  assert.equal(await waitJob(r.root, 'abc', 'hk', (l) => lines.push(l)), 3);
  assert.deepEqual(lines, ['hello']);
});

test('an unknown job gives exit code 2', async () => {
  const lines: string[] = [];
  assert.equal(await waitJob(repo().root, 'nope', 'hk', (l) => lines.push(l)), 2);
  assert.match(lines[0]!, /does not exist/);
});

test('an unfinished job gives exit code 75 and the still running line', async () => {
  const r = repo();
  const jobs = join(hkDir(r.root), 'jobs');
  mkdirSync(jobs, { recursive: true });
  writeFileSync(join(jobs, 'run.log'), '');
  process.env.HK_GATE_WAIT_MS = '600';
  const fresh = (await import('../src/gate-job.ts?short-wait')) as typeof import('../src/gate-job.ts');
  delete process.env.HK_GATE_WAIT_MS;
  const lines: string[] = [];
  assert.equal(await fresh.waitJob(r.root, 'run', 'hk', (l) => lines.push(l)), STILL_RUNNING);
  assert.match(lines.join('\n'), /gate job run still running .*hk gate --wait run/);
});
