import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { git, hookStateFile, sessionDir } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { endSession, startSession } from '../src/session.ts';
import { readSession, writeSession } from '../src/session-state.ts';
import { sessionWork } from '../src/session-work.ts';

function setup() {
  const r = repo({ 'a.txt': 'a\n', '.gitignore': '.env\ndist/\n' });
  return { r, profile: r.profile(), dir: (id: string) => sessionDir(r.root, id) };
}

function stderr(run: () => void): string {
  const lines: string[] = [];
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((chunk: string) => lines.push(String(chunk)) > 0) as typeof process.stderr.write;
  try {
    run();
  } finally {
    process.stderr.write = write;
  }
  return lines.join('');
}

const unique = (name: string) => `${name}-${process.pid}-${Date.now()}`;

test('never deletes dirty or unlanded work: endSession keeps a folder without state that has uncommitted changes', () => {
  const { r, profile, dir } = setup();
  startSession(profile, 's1');
  writeFileSync(join(dir('s1'), 'work.txt'), 'mine\n');
  rmSync(join(r.root, '.git', 'hk', 'sessions'), { recursive: true, force: true });
  const out = stderr(() => endSession(profile, 's1', () => undefined));
  assert.match(out, /hk kept .*s1: it has uncommitted changes and no session state/);
  assert.equal(readFileSync(join(dir('s1'), 'work.txt'), 'utf8'), 'mine\n');
});

test('never deletes dirty or unlanded work: endSession keeps a folder without state that has commits on no branch', () => {
  const { r, profile, dir } = setup();
  startSession(profile, 's2');
  writeFileSync(join(dir('s2'), 'work.txt'), 'mine\n');
  git(dir('s2'), ['add', '-A']);
  git(dir('s2'), ['commit', '-qm', 'feat: mine']);
  rmSync(join(r.root, '.git', 'hk', 'sessions'), { recursive: true, force: true });
  const out = stderr(() => endSession(profile, 's2', () => undefined));
  assert.match(out, /commits that are on no branch/);
  assert.equal(existsSync(join(dir('s2'), 'work.txt')), true);
});

test('never deletes dirty or unlanded work: ignored files keep the folder and the session state', () => {
  const { r, profile, dir } = setup();
  startSession(profile, 's3');
  writeFileSync(join(dir('s3'), '.env'), 'SECRET=1\n');
  mkdirSync(join(dir('s3'), 'dist'));
  writeFileSync(join(dir('s3'), 'dist', 'out.js'), '1\n');
  const out = stderr(() => endSession(profile, 's3', () => undefined));
  assert.match(out, /files that git ignores, which never land \(\.env\)/);
  assert.equal(readFileSync(join(dir('s3'), '.env'), 'utf8'), 'SECRET=1\n');
  assert.notEqual(readSession(r.root, 's3'), null);
});

test('never deletes dirty or unlanded work: sessionWork sees changes after the base of the state', () => {
  const { r, profile, dir } = setup();
  startSession(profile, 's4');
  const state = readSession(r.root, 's4')!;
  assert.equal(sessionWork(r.root, dir('s4'), state, 'git'), null);
  writeFileSync(join(dir('s4'), 'a.txt'), 'changed\n');
  assert.equal(sessionWork(r.root, dir('s4'), state, 'git'), 'changes that did not land');
  assert.equal(sessionWork(r.root, join(r.root, 'missing'), state, 'git'), 'a state that hk cannot read');
  endSession(profile, 's4', () => undefined);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), 'changed\n');
  assert.equal(existsSync(dir('s4')), false);
  assert.equal(readSession(r.root, 's4'), null);
});

test('never deletes dirty or unlanded work: open moves a folder with files that is no checkout aside', () => {
  const { r, profile, dir } = setup();
  mkdirSync(dir('s5'), { recursive: true });
  writeFileSync(join(dir('s5'), 'notes.txt'), 'keep me\n');
  const lines = startSession(profile, 's5');
  const kept = readdirSync(dirname(dir('s5'))).find((f) => f.startsWith('s5.kept-'));
  assert.ok(kept);
  assert.equal(readFileSync(join(dirname(dir('s5')), kept, 'notes.txt'), 'utf8'), 'keep me\n');
  assert.ok(lines.some((l) => /^Warning: .*s5 had files and was no checkout of hk\. hk moved it to /.test(l)));
  assert.equal(existsSync(join(dir('s5'), 'a.txt')), true);
  assert.equal(git(r.root, ['status', '--porcelain']), '');
});

test('never deletes a live session: the sweep skips a stale session with a fresh hook file or a running pi process', () => {
  const { r, profile, dir } = setup();
  const live = unique('live');
  const pi = `pi-${process.pid}-1`;
  const gone = unique('gone');
  for (const id of [live, pi, gone]) startSession(profile, id);
  for (const id of [live, pi, gone]) writeSession(r.root, id, { ...readSession(r.root, id)!, touched: 0 });
  const hook = hookStateFile(live);
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, '{}');
  try {
    startSession(profile, unique('next'));
  } finally {
    rmSync(hook, { force: true });
  }
  assert.equal(existsSync(dir(live)), true);
  assert.equal(existsSync(dir(pi)), true);
  assert.equal(existsSync(dir(gone)), false);
  assert.equal(readSession(r.root, live)?.id, live);
});

test('the sweep closes a session of a pi process that ended, without the wait for the stale time', () => {
  const { r, profile, dir } = setup();
  const dead = 'pi-99999999-1';
  startSession(profile, dead);
  writeFileSync(join(dir(dead), 'work.txt'), 'mine\n');
  startSession(profile, unique('next'));
  assert.equal(existsSync(dir(dead)), false);
  assert.equal(readSession(r.root, dead), null);
  assert.equal(readFileSync(join(r.root, 'work.txt'), 'utf8'), 'mine\n');
});
