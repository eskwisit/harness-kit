import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Proof } from '@eskwisit/core';
import { spawn } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from '@eskwisit/core/testing';
import { covers, hkDir, withGateLock } from '../src/gate-lock.ts';
import { listProcs, register } from '../src/proc-registry.ts';

const proof = (ok: boolean): Proof => ({ role: 'all', base: 'b', tree: 't', ok, steps: [], at: '' });

test('covers: same role or all, same tree, passed', () => {
  assert.equal(covers({ role: 'all', tree: 't', proof: proof(true) }, 'docs', 't'), true);
  assert.equal(covers({ role: 'docs', tree: 't', proof: proof(true) }, 'docs', 't'), true);
  assert.equal(covers({ role: 'docs', tree: 't', proof: proof(true) }, 'all', 't'), false);
  assert.equal(covers({ role: 'all', tree: 'x', proof: proof(true) }, 'docs', 't'), false);
  assert.equal(covers({ role: 'all', tree: 't', proof: proof(false) }, 'docs', 't'), false);
  assert.equal(covers(null, 'docs', 't'), false);
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const okProof = (tree: string): Proof => ({ ...proof(true), tree });
const lockOf = (root: string, pid: number) => ({ pid, role: 'all', root, tree: '', started: Date.now() });

async function waitedRun(tree: string, savedTree: string) {
  const r = repo();
  const dir = hkDir(r.root);
  const owner = spawn('sleep', ['30'], { stdio: 'ignore' });
  writeFileSync(join(dir, 'gate.lock'), JSON.stringify(lockOf(r.root, owner.pid!)));
  writeFileSync(join(dir, 'gate-last.json'), JSON.stringify({ role: 'all', tree: savedTree, proof: okProof(savedTree) }));
  let ran = 0;
  const lines: string[] = [];
  let done = false;
  const p = withGateLock(r.root, 'docs', () => tree, async () => (ran++, okProof(tree)), (l) => lines.push(l)).then((x) => ((done = true), x));
  await sleep(700);
  const heldWhileWaiting = !done;
  rmSync(join(dir, 'gate.lock'));
  const result = await p;
  owner.kill();
  return { heldWhileWaiting, ran, lines, result, lockLeft: existsSync(join(dir, 'gate.lock')) };
}

test('a live lock owner makes the second gate wait until release', async () => {
  const x = await waitedRun('t2', 't2');
  assert.equal(x.heldWhileWaiting, true);
  assert.equal(x.lockLeft, false);
});

test('a waited gate reuses a passing proof of the same tree', async () => {
  const x = await waitedRun('t2', 't2');
  assert.equal(x.ran, 0);
  assert.equal(x.result.tree, 't2');
  assert.match(x.lines.join('\n'), /reused result of gate all/);
});

test('a waited gate runs again when the tree differs', async () => {
  const x = await waitedRun('t3', 't2');
  assert.equal(x.ran, 1);
  assert.equal(x.lines.length, 1);
  assert.match(x.lines[0]!, /queued behind/);
});

test('a dead lock owner is taken over and its registry procs are killed', async () => {
  const r = repo();
  const dir = hkDir(r.root);
  const dead = spawn(process.execPath, ['-e', '0'], { stdio: 'ignore' });
  await new Promise((res) => dead.on('exit', res));
  writeFileSync(join(dir, 'gate.lock'), JSON.stringify(lockOf(r.root, dead.pid!)));
  const child = spawn('sleep', ['30'], { detached: true, stdio: 'ignore' });
  const exited = new Promise((res) => child.on('exit', res));
  register({ pid: child.pid!, pgid: child.pid!, root: r.root, role: 'all', cmd: 'sleep 30', started: new Date().toISOString(), owner: dead.pid! });
  let ran = 0;
  await withGateLock(r.root, 'all', () => 't', async () => (ran++, okProof('t')), () => {});
  await exited;
  assert.equal(ran, 1);
  assert.deepEqual(listProcs(r.root), []);
});

test('a waiter prints the waiting line, then gets the lock after release', async () => {
  const r = repo();
  const dir = hkDir(r.root);
  const owner = spawn('sleep', ['30'], { stdio: 'ignore' });
  writeFileSync(join(dir, 'gate.lock'), JSON.stringify(lockOf(r.root, owner.pid!)));
  process.env.HK_GATE_REPORT_MS = '100';
  const fresh = (await import('../src/gate-lock.ts?short-report')) as typeof import('../src/gate-lock.ts');
  delete process.env.HK_GATE_REPORT_MS;
  const lines: string[] = [];
  const p = fresh.withGateLock(r.root, 'docs', () => 't', async () => okProof('t'), (l) => lines.push(l));
  for (let i = 0; i < 40 && lines.length < 2; i++) await sleep(100);
  assert.match(lines[0] ?? '', /gate docs: queued behind gate all \(pid \d+/);
  assert.match(lines[1] ?? '', /gate docs: waiting for gate all \(pid \d+/);
  rmSync(join(dir, 'gate.lock'));
  assert.equal((await p).ok, true);
  owner.kill();
  assert.equal(existsSync(join(dir, 'gate.lock')), false);
});

test('a waiter logs the queued line at once', async () => {
  const r = repo();
  const owner = spawn('sleep', ['30'], { stdio: 'ignore' });
  writeFileSync(join(hkDir(r.root), 'gate.lock'), JSON.stringify(lockOf(r.root, owner.pid!)));
  const lines: string[] = [];
  const p = withGateLock(r.root, 'docs', () => 't', async () => okProof('t'), (l) => lines.push(l));
  await sleep(200);
  assert.equal(lines[0], `gate docs: queued behind gate all (pid ${owner.pid}, root ${r.root})`);
  rmSync(join(hkDir(r.root), 'gate.lock'));
  await p;
  owner.kill();
});

test('the lock deadline fails with owner role, pid, root, age and hk ps hint', async () => {
  const r = repo();
  const owner = spawn('sleep', ['30'], { stdio: 'ignore' });
  writeFileSync(join(hkDir(r.root), 'gate.lock'), JSON.stringify(lockOf(r.root, owner.pid!)));
  process.env.HK_GATE_LOCK_MS = '700';
  try {
    await assert.rejects(withGateLock(r.root, 'docs', () => 't', async () => okProof('t'), () => {}), (e: Error) => {
      assert.match(e.message, new RegExp(`gate all \\(pid ${owner.pid}, root .*age \\d+s\\).*hk ps`));
      return true;
    });
  } finally {
    delete process.env.HK_GATE_LOCK_MS;
    owner.kill();
  }
});

test('a live lock older than deadline plus 10 minutes is stale', async () => {
  const r = repo();
  const owner = spawn('sleep', ['30'], { stdio: 'ignore' });
  writeFileSync(join(hkDir(r.root), 'gate.lock'), JSON.stringify({ ...lockOf(r.root, owner.pid!), started: Date.now() - 2000000 }));
  let ran = 0;
  await withGateLock(r.root, 'docs', () => 't', async () => (ran++, okProof('t')), () => {});
  owner.kill();
  assert.equal(ran, 1);
});
