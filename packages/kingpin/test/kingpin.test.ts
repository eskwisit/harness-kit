import assert from 'node:assert/strict';
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseDrafts, addDrafts } from '../src/plan.ts';
import { citations } from '../src/citations.ts';
import { system } from '../src/prompt.ts';
import { role } from '@eskwisit/core';
import { add, failedFiles, hkDir, list, overlaps } from '../src/store.ts';
import { land, prepare, shim } from '../src/worktree.ts';
import { inCheckout, nextStart } from '../src/in-checkout.ts';
import { pool } from '../src/pool.ts';
import { proveWithGate } from '../src/prove-with-gate.ts';
import { jj, snapshot, writeTree } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';

test('overlapping writer tickets are serialized', () => {
  const r = repo();
  const a = add(r.root, { role: 'implementer', goal: 'a', paths: ['libs/ui/**'] }, true);
  const b = add(r.root, { role: 'unit-tester', goal: 'b', paths: ['libs/ui/store/**'] }, true);
  const c = add(r.root, { role: 'unit-tester', goal: 'c', paths: ['libs/data/**'] }, true);
  assert.deepEqual([a.after, b.after, c.after], [[], ['T1'], []]);
  assert.equal(overlaps(['a/**'], ['b/**']), false);
});

test('planner drafts map indexes to ids', () => {
  const r = repo();
  const drafts = parseDrafts('text [{"role":"explorer","goal":"find","paths":[]},{"role":"implementer","goal":"do","paths":["x/**"],"after":[0]}]');
  const made = addDrafts(r.root, drafts);
  assert.deepEqual(made.map((t) => t.after), [[], ['T1']]);
  assert.throws(() => parseDrafts('[{"role":"wizard","goal":"x","paths":[]}]'), /unknown role/);
  assert.equal(list(r.root).length, 2);
});

test('citations must exist', () => {
  const r = repo({ 'src/a.ts': 'one\ntwo\n' });
  assert.equal(citations('src/a.ts:2 has two', r.root).ok, true);
  assert.equal(citations('src/a.ts:99 invented', r.root).ok, false);
  assert.equal(citations('no citation here', r.root).ok, false);
  assert.equal(citations('NONE', r.root).ok, true);
});

test('worker system prompt is fixed and scoped', () => {
  const s = system(role('implementer'), { id: 'T1', role: 'implementer', goal: 'g', paths: ['libs/ui/**'], after: [], status: 'todo', attempts: 0 });
  assert.match(s, /Change only files that match: libs\/ui\/\*\*/);
  assert.match(s, /hk gate --ticket T1/);
  assert.match(s, /Do not write comments/);
  assert.match(s, /Bash cannot write files/);
});

test('worktree carries uncommitted work and lands the proved tree', () => {
  const r = repo({ 'a.txt': 'a\n' });
  r.write({ 'wip.txt': 'wip\n' });
  const t = prepare(r.root, 'T9');
  writeFileSync(join(t.dir, 'b.txt'), 'b\n');
  const tree = writeTree(t.dir);
  assert.deepEqual(snapshot(t.dir, t.base).changes, [{ path: 'b.txt', status: 'A' }]);
  assert.equal(land(r.root, t.base, tree).ok, true);
  assert.deepEqual(snapshot(r.root, 'HEAD').changes.map((c) => c.path).sort(), ['b.txt', 'wip.txt']);
});

test('pi error events count as failure', async () => {
  const { lastAssistant } = await import('../src/host.ts');
  const jsonl = '{"type":"message_end","message":{"role":"assistant","content":[],"stopReason":"error","errorMessage":"OAuth refresh failed"}}\n';
  assert.deepEqual(lastAssistant(jsonl), { text: 'OAuth refresh failed', error: 'OAuth refresh failed' });
  const ok = '{"type":"message_end","message":{"role":"assistant","content":[{"type":"text","text":"DONE"}],"stopReason":"stop"}}\n';
  assert.deepEqual(lastAssistant(ok), { text: 'DONE' });
});

test('citations: phantom last line and directories fail', () => {
  const r = repo({ 'src/a.ts': 'one\ntwo\n' });
  assert.equal(citations('src/a.ts:3 phantom', r.root).ok, false);
  assert.equal(citations('src:1 dir', r.root).ok, false);
});

test('patch with trailing spaces lands exactly', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const t = prepare(r.root, 'T8');
  writeFileSync(join(t.dir, 'a.txt'), 'a\nb  ');
  const tree = writeTree(t.dir);
  assert.equal(land(r.root, t.base, tree).ok, true);
  assert.equal(writeTree(r.root), tree);
});

test('worktree links workspace packages to its own sources', () => {
  const r = repo({ '.gitignore': 'node_modules\n', 'packages/a/index.js': 'a\n', 'packages/b/index.js': 'b\n' });
  mkdirSync(join(r.root, 'node_modules/@s'), { recursive: true });
  mkdirSync(join(r.root, 'node_modules/dep'));
  mkdirSync(join(r.root, 'packages/b/node_modules'));
  symlinkSync('../../packages/a', join(r.root, 'node_modules/@s/a'));
  symlinkSync('../../a', join(r.root, 'packages/b/node_modules/a'));
  const t = prepare(r.root, 'T7');
  const own = realpathSync(join(t.dir, 'packages/a'));
  assert.equal(realpathSync(join(t.dir, 'node_modules/@s/a')), own);
  assert.equal(realpathSync(join(t.dir, 'packages/b/node_modules/a')), own);
  assert.equal(realpathSync(join(t.dir, 'node_modules/dep')), realpathSync(join(r.root, 'node_modules/dep')));
});

test('jj landing makes one change for each ticket', () => {
  const r = repo({ 'a.txt': 'a\n' });
  colocate(r.root);
  r.write({ 'mine.txt': 'mine\n' });
  const t = prepare(r.root, 'T6');
  writeFileSync(join(t.dir, 'b.txt'), 'b\n');
  assert.equal(land(r.root, t.base, writeTree(t.dir), 'hk T6 util: add b').ok, true);
  const log = jj(r.root, ['log', '--no-graph', '-r', '@--::@', '-T', 'description.first_line() ++ "|" ++ empty ++ "\\n"']);
  assert.deepEqual(log.split('\n'), ['|true', 'hk T6 util: add b|false', '|false']);
  assert.equal(jj(r.root, ['diff', '--name-only', '-r', '@-']), 'b.txt');
});

test('the gate proof comes from hk gate --json, and fails clearly without the gate plugin', async () => {
  const bin = shim(repo().root, join(import.meta.dirname, '../../core/src/cli.ts'));
  const r = repo({ 'a.txt': 'a\n' });
  const { HK_TICKET: _ticket, ...env } = process.env;
  const proof = await proveWithGate(bin, r.root, ['all', '--no-commands'], env);
  assert.equal(proof.ok, true);
  assert.equal(proof.steps[0]?.name, 'checks');
  r.write({ 'harness.json': '{"plugins":["!@eskwisit/gate"]}\n' });
  await assert.rejects(proveWithGate(bin, r.root, ['all', '--no-commands'], env), /Install @eskwisit\/gate/);
});

test('the files of a failed gate come from its finding lines', () => {
  const r = repo();
  const dir = join(hkDir(r.root), 'tickets');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'T3.failed'), 'src/a.ts:9 docs: "duration" is not STE\nsrc/a.ts ste: x\ntest/b.spec.ts:2 bypass: y\nnot a finding\n');
  assert.deepEqual(failedFiles(r.root, 'T3'), ['src/a.ts', 'test/b.spec.ts']);
  assert.deepEqual(failedFiles(r.root, 'T4'), []);
});

test('worktrees.exclude sends a ticket to the main checkout, alone in the pool', () => {
  const t = (id: string, paths: string[]) => ({ id, paths });
  assert.equal(inCheckout(t('a', ['src/x.ts']), ['**']), true);
  assert.equal(inCheckout(t('a', ['src/x.ts']), ['apps/**']), false);
  assert.equal(inCheckout(t('a', ['apps/web/y.ts']), ['apps/**']), true);
  const ready = [t('a', ['src/x.ts']), t('b', ['apps/y.ts']), t('c', ['lib/z.ts'])];
  assert.deepEqual(nextStart(ready, [], ['apps/**'], 4).map((x) => x.id), ['a', 'c']);
  assert.deepEqual(nextStart([ready[1]!, ready[0]!], [], ['apps/**'], 4).map((x) => x.id), ['b']);
  assert.deepEqual(nextStart([ready[1]!, ready[0]!], [ready[2]!], ['apps/**'], 4), []);
  assert.deepEqual(nextStart([ready[0]!], [ready[1]!], ['apps/**'], 4), []);
  assert.deepEqual(nextStart(ready, [], [], 2).map((x) => x.id), ['a', 'b']);
  assert.deepEqual(nextStart(ready, [t('d', ['q.ts'])], [], 2).map((x) => x.id), ['a']);
});

test('the pool starts a ticket when a slot is free, not when the full wave ends', async () => {
  const order: string[] = [];
  const queue = ['slow', 'fast', 'next'];
  const time: Record<string, number> = { slow: 60, fast: 5, next: 5 };
  const ok = await pool<string>({
    pick: (running) => queue.splice(0, Math.max(0, 2 - running.length)),
    work: (id) => new Promise((r) => setTimeout(() => r(order.push(`end ${id}`)), time[id])),
    settle: async () => true,
  });
  assert.equal(ok, true);
  assert.deepEqual(order, ['end fast', 'end next', 'end slow']);
});

test('the pool stops when settle fails, after the running work ends', async () => {
  const ended: string[] = [];
  const queue = ['a', 'b', 'c'];
  const ok = await pool<string>({
    pick: (running) => queue.splice(0, Math.max(0, 2 - running.length)),
    work: (id) => new Promise((r) => setTimeout(() => r(ended.push(id)), id === 'a' ? 1 : 20)),
    settle: async (id) => id !== 'a',
  });
  assert.equal(ok, false);
  assert.deepEqual(ended, ['a', 'b']);
});
