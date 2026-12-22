import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from '@eskwisit/core/testing';
import { hkDir } from '../src/hk-dir.ts';
import { jobRunning, startJob, STILL_RUNNING, waitJob } from '../src/background-job.ts';

const jobs = (root: string): string => {
  const dir = join(hkDir(root), 'jobs');
  mkdirSync(dir, { recursive: true });
  return dir;
};

test('a finished job gives its exit code, its new log lines once, then its end', async () => {
  const r = repo();
  writeFileSync(join(jobs(r.root), 'a.log'), 'hello\n');
  writeFileSync(join(jobs(r.root), 'a.exit'), '3');
  const lines: string[] = [];
  assert.equal(await waitJob(r.root, 'run', 'a', 'hk', (l) => lines.push(l)), 3);
  assert.equal(await waitJob(r.root, 'run', 'a', 'hk', (l) => lines.push(l)), 3);
  assert.deepEqual(lines, ['hello', 'run job a ended with exit 3']);
});

test('an unknown job names the command', async () => {
  const lines: string[] = [];
  assert.equal(await waitJob(repo().root, 'run', 'nope', 'hk', (l) => lines.push(l)), 2);
  assert.equal(lines[0], 'run job nope does not exist');
});

test('a running job gives 75 and the command name in the message', async () => {
  const r = repo();
  writeFileSync(join(jobs(r.root), 'b.log'), '');
  process.env.HK_JOB_WAIT_MS = '600';
  const lines: string[] = [];
  const code = await waitJob(r.root, 'run', 'b', 'hk', (l) => lines.push(l));
  delete process.env.HK_JOB_WAIT_MS;
  assert.equal(code, STILL_RUNNING);
  assert.match(lines.join('\n'), /^run job b still running \(\d+s\)\. Run again: hk run --wait b$/);
  assert.equal(jobRunning(r.root, 'b'), true);
});

test('a job with a dead pid gives 1', async () => {
  const r = repo();
  const dead = spawn(process.execPath, ['-e', '0'], { stdio: 'ignore' });
  await new Promise((res) => dead.on('exit', res));
  writeFileSync(join(jobs(r.root), 'c.log'), '');
  writeFileSync(join(jobs(r.root), 'c.pid'), String(dead.pid));
  const lines: string[] = [];
  assert.equal(await waitJob(r.root, 'run', 'c', 'hk', (l) => lines.push(l)), 1);
  assert.equal(lines.at(-1), `run job c stopped without result (pid ${dead.pid})`);
  assert.equal(jobRunning(r.root, 'c'), false);
});

test('startJob records the pid of the wrapper', () => {
  const r = repo();
  const id = startJob(r.root, 'nope-command', []);
  const pid = readFileSync(join(jobs(r.root), `${id}.pid`), 'utf8');
  assert.match(pid, /^\d+$/);
  process.kill(Number(pid), 'SIGKILL');
});
