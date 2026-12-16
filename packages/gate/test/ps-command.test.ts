import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { repo } from '@eskwisit/core/testing';
import { listProcs, register } from '../src/proc-registry.ts';
import { age, psCommand } from '../src/ps-command.ts';

test('age formats seconds, minutes and hours', () => {
  assert.equal(age(5000), '5s');
  assert.equal(age(180000), '3m');
  assert.equal(age(7300000), '2h');
});

test('ps --kill refuses a pid that is not in the registry of this repo', async () => {
  const r = repo();
  const other = repo();
  const child = spawn('sleep', ['30'], { detached: true, stdio: 'ignore' });
  register({ pid: child.pid!, pgid: child.pid!, root: other.root, role: 'all', cmd: 'sleep 30', started: new Date().toISOString() });
  const fails: string[] = [];
  const ctx = { cli: 'hk', root: () => r.root, out: () => {}, fail: (m: string) => (fails.push(m), 1) };
  assert.equal(await psCommand(['--kill', String(child.pid)], ctx), 1);
  assert.match(fails[0]!, /not an hk process of this repo/);
  assert.equal(listProcs(other.root).length, 1);
  child.kill();
});
