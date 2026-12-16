import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { repo } from '@eskwisit/core/testing';
import { killProc, listProcs, register, unregister } from '../src/proc-registry.ts';

test('registry lists live records, drops dead ones and kills only known pids', async () => {
  const r = repo();
  const child = spawn('sleep', ['30'], { detached: true, stdio: 'ignore' });
  const pid = child.pid!;
  const rec = { pid, pgid: pid, root: r.root, role: 'all', cmd: 'sleep 30', started: new Date().toISOString() };
  register(rec);
  register({ ...rec, pid: 999999, pgid: 999999 });
  assert.deepEqual(listProcs(r.root).map((p) => p.pid), [pid]);
  assert.equal(killProc(r.root, 12345), false);
  assert.equal(killProc(r.root, pid), true);
  await new Promise((res) => child.on('exit', res));
  assert.deepEqual(listProcs(r.root), []);
  unregister(r.root, pid);
});
