import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runGroup } from '../src/proc-group.ts';

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test('runGroup collects output and the exit status', async () => {
  const res = await runGroup('echo hi; echo err >&2; exit 3', { cwd: process.cwd(), timeoutMs: 10_000, heartbeatMs: 1000 });
  assert.equal(res.status, 3);
  assert.equal(res.timedOut, false);
  assert.match(res.out, /hi/);
  assert.match(res.out, /err/);
});

test('runGroup kills the whole group on timeout and beats before', async () => {
  const beats: number[] = [];
  const res = await runGroup('sleep 30 & echo $! ; wait', { cwd: process.cwd(), timeoutMs: 600, heartbeatMs: 100, onBeat: (ms) => beats.push(ms) });
  assert.equal(res.timedOut, true);
  assert.ok(beats.length >= 2);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(alive(Number(res.out.trim().split('\n')[0])), false);
});
