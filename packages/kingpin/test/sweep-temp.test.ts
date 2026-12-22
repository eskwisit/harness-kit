import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { agentsFile, logAgent, newAgentEvents } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { post, take } from '../src/bus.ts';
import { hkDir, save, type Ticket } from '../src/store.ts';
import { sweepTemp } from '../src/sweep-temp.ts';

const DAY = 24 * 3600 * 1000;

const put = (path: string, text = 'x', ageDays = 0): string => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  age(path, ageDays);
  return path;
};

const age = (path: string, days: number): void => {
  const t = (Date.now() - days * DAY) / 1000;
  utimesSync(path, t, t);
};

const dir = (path: string, ageDays: number): string => {
  put(join(path, 'out.txt'), 'x', ageDays);
  age(path, ageDays);
  return path;
};

const setup = () => {
  const r = repo();
  const tmp = mkdtempSync(join(tmpdir(), 'sweep-'));
  return { ...r, tmp, hk: hkDir(r.root), sweep: () => sweepTemp(r.root, { tmp, force: true }) };
};

const ticket = (hk: string, t: Partial<Ticket> & Pick<Ticket, 'id' | 'status'>, ageDays: number): string => {
  const root = dirname(dirname(hk));
  save(root, { role: 'implementer', goal: 'g', paths: [], after: [], attempts: 0, ...t });
  const file = join(hk, 'tickets', `${t.id}.json`);
  age(file, ageDays);
  return file;
};

const git = (root: string, ...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

test('never deletes a live session', () => {
  const s = setup();
  const live = 'aaaa-live';
  const pi = `pi-${process.pid}-123`;
  const fresh = put(join(s.tmp, 'hk-hook', `${live}.json`), '{}', 0);
  const files = [
    put(join(s.tmp, 'hk-hook', `${live}.pending.json`), '[]', 30),
    put(join(s.tmp, 'hk-hook', `${live}.prompt`), 'p', 30),
    put(join(s.tmp, 'hk-warn-aaaa_live'), '', 30),
    dir(join(s.tmp, 'mumble', live), 30),
    dir(join(s.root, '.hk', 'mumble', live), 30),
    put(join(s.tmp, 'hk-hook', `${pi}.json`), '{}', 30),
    put(join(s.tmp, 'hk-hook', `${pi}.pending`), '', 30),
    put(join(s.tmp, `hk-warn-pi_${process.pid}_123`), '', 30),
    dir(join(s.tmp, 'mumble', pi), 30),
  ];
  assert.deepEqual(s.sweep(), []);
  for (const f of [fresh, ...files]) assert.ok(existsSync(f), f);
});

test('removes the old files of a dead session and keeps its new files', () => {
  const s = setup();
  const dead = 'bbbb-dead';
  const old = [
    put(join(s.tmp, 'hk-hook', `${dead}.json`), '{}', 8),
    put(join(s.tmp, 'hk-hook', `${dead}.pending.json`), '[]', 8),
    put(join(s.tmp, 'hk-hook', `${dead}.pending`), '', 8),
    put(join(s.tmp, 'hk-hook', `${dead}.prompt`), '', 8),
    put(join(s.tmp, 'hk-warn-bbbb_dead'), '', 8),
    dir(join(s.tmp, 'mumble', dead), 8),
    dir(join(s.root, '.hk', 'mumble', dead), 8),
  ];
  const kept = [put(join(s.root, '.hk', 'mumble', '.gitignore'), '*', 30), dir(join(s.tmp, 'mumble', 'cccc-new'), 1), put(join(s.tmp, 'hk-hook', 'notes.txt'), '', 30)];
  assert.deepEqual(s.sweep().sort(), old.sort());
  for (const f of old) assert.ok(!existsSync(f), f);
  for (const f of kept) assert.ok(existsSync(f), f);
});

test('removes the node wrappers that are older than one day', () => {
  const s = setup();
  const old = dir(join(s.tmp, 'hk-node-old'), 2);
  const fresh = dir(join(s.tmp, 'hk-node-new'), 0);
  assert.deepEqual(s.sweep(), [old]);
  assert.ok(existsSync(fresh));
});

test('removes the old finished tickets, their files and their merge refs', () => {
  const s = setup();
  const head = git(s.root, 'rev-parse', 'HEAD');
  const done = ticket(s.hk, { id: 'T1', status: 'landed' }, 8);
  const failed = put(join(s.hk, 'tickets', 'T1.failed'), 'x', 8);
  const mcp = put(join(s.hk, 'mcp', 'T1.json'), '{}', 0);
  const orphan = put(join(s.hk, 'mcp', 'T9.json'), '{}', 0);
  git(s.root, 'update-ref', 'refs/hk/merge/T1/base', head);
  git(s.root, 'update-ref', 'refs/hk/merge/T10/base', head);
  const cancelled = ticket(s.hk, { id: 'T2', status: 'cancelled' }, 8);
  const young = ticket(s.hk, { id: 'T3', status: 'done' }, 1);
  const top = ticket(s.hk, { id: 'T4', status: 'landed' }, 8);
  const removed = s.sweep();
  for (const f of [done, failed, mcp, orphan, cancelled]) assert.ok(removed.includes(f) && !existsSync(f), f);
  for (const f of [young, top]) assert.ok(existsSync(f), f);
  assert.equal(git(s.root, 'for-each-ref', '--format=%(refname)', 'refs/hk/merge/'), 'refs/hk/merge/T10/base');
});

test('never deletes dirty or unlanded work', () => {
  const s = setup();
  const open = ['todo', 'running', 'proved', 'conflict', 'merging', 'failed', 'blocked', 'draft'] as const;
  const files = open.flatMap((status, i) => [ticket(s.hk, { id: `T${i + 1}`, status, after: i === 0 ? ['T20'] : [], reviewOf: i === 1 ? 'T21' : undefined }, 30), put(join(s.hk, 'mcp', `T${i + 1}.json`), '{}', 30)]);
  const referenced = [ticket(s.hk, { id: 'T20', status: 'landed', fixOf: 'T22' }, 30), ticket(s.hk, { id: 'T21', status: 'done' }, 30), ticket(s.hk, { id: 'T22', status: 'landed' }, 30)];
  const work = [put(join(s.root, '.hk-sessions', 'abc', 'src.ts'), 'x', 30), put(join(s.root, '.claude', 'worktrees', 'w', 'src.ts'), 'x', 30), put(join(s.root, '.claude', 'worktrees', 'w', '.hk', 'mumble', 'dead', 'f'), 'x', 30)];
  ticket(s.hk, { id: 'T30', status: 'todo' }, 0);
  assert.deepEqual(s.sweep(), []);
  for (const f of [...files, ...referenced, ...work]) assert.ok(existsSync(f), f);
});

test('keeps all the tickets while an hk run holds the lock', () => {
  const s = setup();
  const done = ticket(s.hk, { id: 'T1', status: 'landed' }, 30);
  ticket(s.hk, { id: 'T2', status: 'todo' }, 0);
  put(join(s.hk, 'run.lock'), JSON.stringify({ pid: process.pid }));
  s.sweep();
  assert.ok(existsSync(done));
});

test('removes the old gate jobs and keeps the jobs that run', () => {
  const s = setup();
  const jobs = join(s.hk, 'jobs');
  const ended = [put(join(jobs, 'a.log'), 'x', 8), put(join(jobs, 'a.exit'), '0', 8), put(join(jobs, 'a.offset'), '1', 8)];
  const hung = [put(join(jobs, 'b.log'), 'x', 8)];
  const runs = [put(join(jobs, 'c.log'), 'x', 1)];
  const fresh = [put(join(jobs, 'd.log'), 'x', 8), put(join(jobs, 'd.exit'), '0', 1)];
  assert.deepEqual(s.sweep().sort(), [...ended, ...hung].sort());
  for (const f of [...runs, ...fresh]) assert.ok(existsSync(f), f);
});

test('removes landed.tree only when no session and no hk run use it', () => {
  const s = setup();
  const tree = put(join(s.hk, 'sessions', 'landed.tree'), 'abc', 2);
  const state = put(join(s.hk, 'sessions', 'one.json'), '{}', 0);
  s.sweep();
  assert.ok(existsSync(tree));
  execFileSync('rm', [state]);
  put(join(s.hk, 'run.lock'), JSON.stringify({ pid: process.pid }));
  s.sweep();
  assert.ok(existsSync(tree));
  execFileSync('rm', [join(s.hk, 'run.lock')]);
  age(tree, 0);
  s.sweep();
  assert.ok(existsSync(tree));
  age(tree, 2);
  assert.deepEqual(s.sweep(), [tree]);
});

test('cuts the agent log and keeps the cursors of the readers correct', () => {
  const s = setup();
  const lines = Array.from({ length: 10100 }, (_, i) => JSON.stringify({ at: 'a', kind: 'start', id: `a${i}`, session: 'w', by: 'x', status: 's' }));
  put(agentsFile(s.root), `${lines.join('\n')}\n`);
  put(join(s.hk, 'agent-cursors', 'early'), '10');
  newAgentEvents(s.root, 'late');
  logAgent(s.root, { kind: 'start', id: 'new1', session: 'w', by: 'x', status: 's' });
  logAgent(s.root, { kind: 'start', id: 'new2', session: 'w', by: 'x', status: 's' });
  const removed = s.sweep();
  assert.ok(removed.some((p) => p.startsWith(agentsFile(s.root))));
  assert.equal(readFileSync(agentsFile(s.root), 'utf8').trim().split('\n').length, 5000);
  assert.equal(readFileSync(join(s.hk, 'agent-cursors', 'early'), 'utf8'), '0');
  assert.deepEqual(newAgentEvents(s.root, 'late', 10).map((e) => e.id), ['new1', 'new2']);
});

test('cuts the bus log and a reader gets exactly the new messages', () => {
  const s = setup();
  const lines = Array.from({ length: 10050 }, (_, i) => JSON.stringify({ at: 'a', from: 'a', to: 'b', text: `m${i}` }));
  put(join(s.hk, 'bus', 'log.jsonl'), `${lines.join('\n')}\n`);
  take(s.root, 'b');
  post(s.root, 'a', 'b', 'after1');
  post(s.root, 'a', 'b', 'after2');
  s.sweep();
  assert.equal(readFileSync(join(s.hk, 'bus', 'log.jsonl'), 'utf8').trim().split('\n').length, 5000);
  assert.deepEqual(take(s.root, 'b').map((m) => m.text), ['after1', 'after2']);
});

test('moves a big session run log to session-run.log.1', () => {
  const s = setup();
  const log = put(join(s.hk, 'session-run.log'), 'x'.repeat(1024 * 1024 + 1));
  put(`${log}.1`, 'old');
  assert.deepEqual(s.sweep(), [log]);
  assert.ok(!existsSync(log));
  assert.equal(readFileSync(`${log}.1`, 'utf8').length, 1024 * 1024 + 1);
});

test('runs at most one time each hour unless forced', () => {
  const s = setup();
  const one = dir(join(s.tmp, 'hk-node-1'), 2);
  assert.deepEqual(sweepTemp(s.root, { tmp: s.tmp }), [one]);
  const two = dir(join(s.tmp, 'hk-node-2'), 2);
  assert.deepEqual(sweepTemp(s.root, { tmp: s.tmp }), []);
  assert.deepEqual(sweepTemp(s.root, { tmp: s.tmp, now: Date.now() + 2 * 3600 * 1000 }), [two]);
});

test('keeps the approvals, the owned settings, the version and the files that it does not know', () => {
  const s = setup();
  const keep = ['approved.json', 'owned-settings.json', 'version', 'granted.json', 'notes-version', 'baselines/a.json', 'briefs/T1.md'].map((f) => put(join(s.hk, f), '{}', 400));
  s.sweep();
  for (const f of keep) assert.ok(existsSync(f), f);
});

test('never throws outside a git repo', () => {
  assert.deepEqual(sweepTemp(mkdtempSync(join(tmpdir(), 'nogit-')), { force: true }), []);
});

test('removes old hk-bench folders and old kept worktree folders only', () => {
  const s = setup();
  const oldBench = dir(join(s.tmp, 'hk-bench-A-old'), 8);
  const newBench = dir(join(s.tmp, 'hk-bench-A-new'), 2);
  const oldKept = dir(join(s.tmp, 'hk-worktrees', 'repo-1', 'T1.kept-1'), 15);
  const newKept = dir(join(s.tmp, 'hk-worktrees', 'repo-1', 'T2.kept-2'), 10);
  const plain = dir(join(s.tmp, 'hk-worktrees', 'repo-1', 'T3'), 30);
  s.sweep();
  assert.deepEqual([oldBench, oldKept].map(existsSync), [false, false]);
  assert.deepEqual([newBench, newKept, plain].map(existsSync), [true, true, true]);
});
