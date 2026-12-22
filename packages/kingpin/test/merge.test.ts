import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, writeTree } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { applyMerge, handOver, hasMarkers, mergeDepth, queueMerge, releaseOrigins, resolveChain, unpinMerge } from '../src/merge.ts';
import { get, list, save, type Status } from '../src/store.ts';
import { prepare } from '../src/worktree.ts';

const fork = () => {
  const r = repo({ 'a.txt': 'one\ntwo\nthree\n' });
  const base = writeTree(r.root);
  r.write({ 'a.txt': 'one\nTWO from ticket\nthree\n' });
  const tree = writeTree(r.root);
  git(r.root, ['checkout', '-q', '--', 'a.txt']);
  r.write({ 'a.txt': 'one\ntwo from main\nthree\n' });
  git(r.root, ['commit', '-qam', 'main change']);
  return { r, base, tree };
};

test('queueMerge adds a todo merger ticket that stores the trees and the origin', () => {
  const { r, base, tree } = fork();
  const t = queueMerge(r.profile(), { base, tree, goal: 'Merge T1', paths: ['a.txt'], of: 'T1' });
  assert.deepEqual([t.role, t.status, t.merge, t.mergeOf], ['merger', 'todo', { base, tree }, 'T1']);
  assert.deepEqual(get(r.root, t.id), t);
  assert.equal(list(r.root).length, 1);
});

test('merge refs pin the trees of a git merger ticket and go when the merger resolves', () => {
  const { r, base, tree } = fork();
  const profile = r.profile();
  const refs = (id: string) => git(r.root, ['for-each-ref', '--format=%(refname) %(objectname)', `refs/hk/merge/${id}/`]);
  const origin = save(r.root, { id: 'T1', role: 'implementer', goal: 'x', paths: [], after: [], status: 'merging', attempts: 0 });
  const one = save(r.root, { ...queueMerge(profile, { base, tree, goal: 'm', paths: [], of: origin.id }), status: 'merging' });
  const two = queueMerge(profile, { base, tree, goal: 'm', paths: [], of: one.id });
  assert.equal(refs(two.id), `refs/hk/merge/${two.id}/base ${base}\nrefs/hk/merge/${two.id}/tree ${tree}`);
  git(r.root, ['gc', '-q', '--prune=now']);
  assert.equal(git(r.root, ['cat-file', '-t', tree]), 'tree');
  resolveChain(r.root, two);
  assert.equal(refs(one.id), '');
  assert.equal(refs(two.id), '');
  unpinMerge(r.root, two.id);
});

test('applyMerge leaves three-way conflict markers in the worktree', () => {
  const { r, base, tree } = fork();
  const wt = prepare(r.root, 'T9');
  const { out, conflicted } = applyMerge(wt.dir, { base, tree });
  assert.notEqual(out, '');
  assert.deepEqual(conflicted, ['a.txt']);
  const text = readFileSync(join(wt.dir, 'a.txt'), 'utf8');
  assert.match(text, /^<<<<<<< /m);
  assert.match(text, /TWO from ticket/);
  assert.match(text, /two from main/);
  assert.match(text, /^>>>>>>> /m);
  assert.equal(hasMarkers(wt.dir, wt.base, writeTree(wt.dir), ['a.txt']), true);
});

test('hasMarkers is false for a resolved file', () => {
  const { r, base, tree } = fork();
  const wt = prepare(r.root, 'T9');
  applyMerge(wt.dir, { base, tree });
  writeFileSync(join(wt.dir, 'a.txt'), 'one\nTWO merged\nthree\n');
  assert.equal(hasMarkers(wt.dir, wt.base, writeTree(wt.dir), ['a.txt']), false);
});

test('mergeDepth counts the merger chain and resolveChain lands the merging tickets', () => {
  const { r, base, tree } = fork();
  const profile = r.profile();
  const origin = save(r.root, { id: 'T1', role: 'implementer', goal: 'x', paths: [], after: [], status: 'merging', attempts: 0 });
  const one = save(r.root, { ...queueMerge(profile, { base, tree, goal: 'm', paths: [], of: origin.id }), status: 'merging' });
  const two = queueMerge(profile, { base, tree, goal: 'm', paths: [], of: one.id });
  assert.deepEqual([mergeDepth(r.root, origin), mergeDepth(r.root, one), mergeDepth(r.root, two)], [0, 1, 2]);
  assert.deepEqual(resolveChain(r.root, two), [one.id, origin.id]);
  assert.equal(get(r.root, origin.id).status, 'landed');
});

test('handOver queues a merger ticket for a conflict and stops at the depth limit', () => {
  const { r, base, tree } = fork();
  const profile = r.profile();
  const lines: string[] = [];
  const origin = save(r.root, { id: 'T1', role: 'implementer', goal: 'change two', paths: ['a.txt'], after: [], status: 'proved', attempts: 1, base, proof: { ok: true, tree, steps: [] } as never });
  const handed = handOver(profile, origin, 'error: patch failed\nmore', (l) => lines.push(l));
  assert.equal(handed.status, 'merging');
  const [merger] = list(r.root).filter((t) => t.role === 'merger');
  assert.deepEqual([merger?.status, merger?.after, merger?.mergeOf, merger?.merge], ['todo', [], 'T1', { base, tree }]);
  assert.match(merger?.goal ?? '', /^Merge T1 \(implementer\): change two\n.*error: patch failed/s);
  assert.match(lines[0] ?? '', /T2 merger added/);
  const second = handOver(profile, { ...merger!, status: 'proved', base, proof: origin.proof }, 'again', () => undefined);
  assert.equal(second.status, 'merging');
  const third = list(r.root).filter((t) => t.role === 'merger').at(-1)!;
  const last = handOver(profile, { ...third, status: 'proved', base, proof: origin.proof }, 'again', () => undefined);
  assert.equal(last.status, 'conflict');
  assert.match(last.note ?? '', /resolve by hand/);
});

test('hasMarkers ignores files that are not listed and gives false for no files', () => {
  const r = repo({ 'a.txt': 'x\n' });
  const base = writeTree(r.root);
  r.write({ 'a.txt': 'x\n<<<<<<< legit\n' });
  const tree = writeTree(r.root);
  assert.equal(hasMarkers(r.root, base, tree, ['a.txt']), true);
  assert.equal(hasMarkers(r.root, base, tree, ['b.txt']), false);
  assert.equal(hasMarkers(r.root, base, tree, []), false);
});

test('a merger ticket waits only for running or proved writers on its paths', () => {
  const { r, base, tree } = fork();
  const profile = r.profile();
  const mk = (id: string, status: Status) => save(r.root, { id, role: 'implementer', goal: 'x', paths: ['a.txt'], after: [], status, attempts: 0 });
  (['conflict', 'draft', 'todo', 'merging', 'failed'] as Status[]).forEach((s, i) => mk(`T${i + 1}`, s));
  mk('T6', 'running');
  mk('T7', 'proved');
  const merger = queueMerge(profile, { base, tree, goal: 'm', paths: ['a.txt'], of: 'T4' });
  assert.deepEqual(merger.after, ['T6', 'T7']);
});

test('releaseOrigins sets merging origins back to conflict with a note naming the merger', () => {
  const { r, base, tree } = fork();
  const profile = r.profile();
  const origin = save(r.root, { id: 'T1', role: 'implementer', goal: 'x', paths: [], after: [], status: 'merging', attempts: 0 });
  const merger = save(r.root, { ...queueMerge(profile, { base, tree, goal: 'm', paths: [], of: origin.id }), status: 'failed' });
  assert.deepEqual(releaseOrigins(r.root, merger), ['T1']);
  assert.equal(get(r.root, 'T1').status, 'conflict');
  assert.match(get(r.root, 'T1').note ?? '', /merger T2 failed/);
});

test('applyMerge falls back to reject files when git rejects the whole patch, and handOver puts the patch in the goal', () => {
  const r = repo({ 'a.txt': 'one\n', 'b.txt': 'b\n' });
  const base = writeTree(r.root);
  r.write({ 'a.txt': 'one\nnew line\n', 'b.txt': 'b changed\n' });
  const tree = writeTree(r.root);
  git(r.root, ['checkout', '-q', '--', '.']);
  git(r.root, ['rm', '-q', 'b.txt']);
  git(r.root, ['commit', '-qm', 'remove b']);
  const wt = prepare(r.root, 'T9');
  const { out } = applyMerge(wt.dir, { base, tree });
  assert.notEqual(out, '');
  assert.match(readFileSync(join(wt.dir, 'a.txt'), 'utf8'), /new line/);
  const origin = save(r.root, { id: 'T1', role: 'implementer', goal: 'edit', paths: [], after: [], status: 'proved', attempts: 1, base, proof: { ok: true, tree, steps: [] } as never });
  handOver(r.profile(), origin, '', () => undefined);
  const merger = list(r.root).find((t) => t.role === 'merger');
  assert.match(merger?.goal ?? '', /\+b changed/);
  assert.match(merger?.goal ?? '', /\+new line/);
});

const NOTE = '.agents/notes/src/any.md';

test('applyMerge resolves a notes-only conflict without markers and reports it clean', () => {
  const r = repo({ [NOTE]: '- a (2026-01-01)\n', 'b.txt': 'b\n' });
  const base = writeTree(r.root);
  r.write({ [NOTE]: '- a (2026-01-01)\n- theirs (2026-01-03)\n- c (2026-01-03, seen 3)\n' });
  const tree = writeTree(r.root);
  git(r.root, ['checkout', '-q', '--', '.']);
  r.write({ [NOTE]: '- a (2026-01-01)\n- ours (2026-01-02)\n- c (2026-01-02, seen 2)\n' });
  git(r.root, ['commit', '-qam', 'main notes']);
  const wt = prepare(r.root, 'T9');
  assert.deepEqual(applyMerge(wt.dir, { base, tree }), { out: '', conflicted: [] });
  assert.equal(readFileSync(join(wt.dir, NOTE), 'utf8'), '- a (2026-01-01)\n- ours (2026-01-02)\n- c (2026-01-03, seen 3)\n- theirs (2026-01-03)\n');
});

test('applyMerge keeps non-notes conflicts when notes conflict too', () => {
  const r = repo({ [NOTE]: '- a (2026-01-01)\n', 'a.txt': 'one\ntwo\nthree\n' });
  const base = writeTree(r.root);
  r.write({ [NOTE]: '- a (2026-01-01)\n- theirs (2026-01-03)\n', 'a.txt': 'one\nTWO\nthree\n' });
  const tree = writeTree(r.root);
  git(r.root, ['checkout', '-q', '--', '.']);
  r.write({ [NOTE]: '- a (2026-01-01)\n- ours (2026-01-02)\n', 'a.txt': 'one\ntwo main\nthree\n' });
  git(r.root, ['commit', '-qam', 'main']);
  const wt = prepare(r.root, 'T9');
  const { conflicted } = applyMerge(wt.dir, { base, tree });
  assert.deepEqual(conflicted, ['a.txt']);
  assert.equal(readFileSync(join(wt.dir, NOTE), 'utf8'), '- a (2026-01-01)\n- ours (2026-01-02)\n- theirs (2026-01-03)\n');
});
