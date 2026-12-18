import assert from 'node:assert/strict';
import { test } from 'node:test';
import { git } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { queueFixes, waveGate } from '../src/merge-gate.ts';
import { pool } from '../src/pool.ts';
import { add, get, list, save } from '../src/store.ts';

function landed(r: ReturnType<typeof repo>, role: string, files: Record<string, string>, goal: string, fixOf?: string) {
  const profile = r.profile();
  const base = git(r.root, ['rev-parse', 'HEAD']).trim();
  r.write(files);
  git(r.root, ['add', '-A']);
  git(r.root, ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-m', goal]);
  const tree = git(r.root, ['rev-parse', 'HEAD']).trim();
  const t = add(r.root, { role, goal, paths: ['packages/**'], ...(fixOf ? { fixOf } : {}) }, true, profile);
  return save(r.root, { ...t, status: 'landed', base, proof: { ok: true, tree, steps: [] } as never, report: `report ${t.id}` });
}

const step = (out: string) => ({ name: 'lint', out });

test('the merge gate runs once for two parallel tickets', async () => {
  const calls: string[][] = [];
  const wave = waveGate((ids) => {
    calls.push(ids);
    return Promise.resolve('pass');
  });
  let queue = ['a', 'b'];
  await pool<string>({
    pick: (running) => {
      const start = queue.slice(0, 2 - running.length);
      queue = queue.slice(start.length);
      return start;
    },
    work: (item) => new Promise((resolve) => setTimeout(resolve, item === 'a' ? 5 : 20)),
    settle: async (item, running) => {
      wave.land([item]);
      return (await wave.settle(!running.length && !queue.length)) !== 'stop';
    },
  });
  assert.deepEqual(calls, [['a', 'b']]);
  assert.deepEqual(wave.pending(), []);
});

test('a failed merge gate keeps the landed tickets pending', async () => {
  const wave = waveGate(() => Promise.resolve('fixes'));
  wave.land(['a']);
  assert.equal(await wave.flush(), 'fixes');
  assert.deepEqual(wave.pending(), ['a']);
});

test('a fix ticket goes to the owner of the file in the failed output', () => {
  const r = repo({ 'README.md': 'x' });
  const a = landed(r, 'implementer', { 'packages/gate/a.ts': 'a' }, 'add a\nmore');
  const b = landed(r, 'designer', { 'packages/kingpin/b.ts': 'b' }, 'add b');
  const profile = r.profile();
  const out = queueFixes(profile, [a.id, b.id], step('packages/gate/a.ts:3 error\nboom'), () => {});
  const fixes = list(r.root).filter((t) => t.fixOf);
  assert.equal(out, 'fixes');
  assert.deepEqual(fixes.map((t) => [t.role, t.fixOf, t.paths]), [['implementer', a.id, ['packages/**']]]);
  assert.match(fixes[0]!.goal, /^Fix merge gate failure after T1: add a\nFailed step: lint\npackages\/gate\/a\.ts:3 error\nboom\nReport of T1:\nreport T1$/);
});

test('a file that no ticket changed goes to the ticket of the same package folder', () => {
  const r = repo({ 'README.md': 'x' });
  const a = landed(r, 'implementer', { 'packages/gate/a.ts': 'a' }, 'add a');
  const b = landed(r, 'designer', { 'packages/kingpin/b.ts': 'b' }, 'add b');
  const logs: string[] = [];
  queueFixes(r.profile(), [a.id, b.id], step('packages/kingpin/other.ts:1 bad'), (l) => logs.push(l));
  const fixes = list(r.root).filter((t) => t.fixOf);
  assert.deepEqual(fixes.map((t) => [t.role, t.fixOf]), [['designer', b.id]]);
  assert.deepEqual(logs, [`merge gate: fail at lint, ${fixes[0]!.id} designer fix added for ${b.id}`]);
});

test('a failure with no owner gives one implementer ticket with the paths of the wave', () => {
  const r = repo({ 'README.md': 'x' });
  const a = landed(r, 'designer', { 'packages/gate/a.ts': 'a' }, 'add a');
  const b = landed(r, 'designer', { 'packages/kingpin/b.ts': 'b' }, 'add b');
  save(r.root, { ...get(r.root, a.id), paths: ['x/**'] });
  save(r.root, { ...get(r.root, b.id), paths: ['y/**'] });
  assert.equal(queueFixes(r.profile(), [a.id, b.id], step('no path here'), () => {}), 'fixes');
  const fixes = list(r.root).filter((t) => t.fixOf);
  assert.equal(fixes.length, 1);
  assert.deepEqual([fixes[0]!.role, fixes[0]!.paths], ['implementer', ['x/**', 'y/**']]);
});

test('the run stops after two fix rounds', () => {
  const r = repo({ 'README.md': 'x' });
  const a = landed(r, 'implementer', { 'packages/gate/a.ts': 'a' }, 'add a');
  const f1 = landed(r, 'implementer', { 'packages/gate/a.ts': 'a1' }, 'fix 1', a.id);
  const f2 = landed(r, 'implementer', { 'packages/gate/a.ts': 'a2' }, 'fix 2', f1.id);
  const logs: string[] = [];
  assert.equal(queueFixes(r.profile(), [a.id, f1.id, f2.id], step('packages/gate/a.ts:1 bad'), (l) => logs.push(l)), 'stop');
  assert.equal(get(r.root, f2.id).status, 'failed');
  assert.equal(get(r.root, f2.id).note, 'merge gate still fails after 2 fix rounds: lint');
  assert.equal(list(r.root).length, 3);
});
