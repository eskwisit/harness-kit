import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, sessionDir } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { endSession, landSession, startSession } from '../src/session.ts';
import { writeSession } from '../src/session-state.ts';

const noRun = () => undefined;

test('a repo with a .jj folder gets a git session worktree that lands with git', () => {
  const r = repo({ 'a.txt': 'a\n' });
  mkdirSync(join(r.root, '.jj'));
  const profile = r.profile();
  const branch = git(r.root, ['branch', '--show-current']);
  startSession(profile, 's1');
  const dir = sessionDir(r.root, 's1');
  assert.equal(existsSync(join(dir, '.git')), true);
  assert.equal(existsSync(join(dir, '.jj')), false);
  writeFileSync(join(dir, 'new.txt'), 'new\n');
  landSession(profile, 's1', noRun);
  assert.equal(readFileSync(join(r.root, 'new.txt'), 'utf8'), 'new\n');
  assert.equal(git(r.root, ['symbolic-ref', '--short', 'HEAD']), branch);
  endSession(profile, 's1');
});

test('a git session lands on the recorded branch when main HEAD is detached at the land', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const profile = r.profile();
  const branch = git(r.root, ['branch', '--show-current']);
  startSession(profile, 's1');
  git(r.root, ['checkout', '-q', '--detach']);
  writeFileSync(join(sessionDir(r.root, 's1'), 'new.txt'), 'new\n');
  landSession(profile, 's1', noRun);
  assert.equal(git(r.root, ['symbolic-ref', '--short', 'HEAD']), branch);
  assert.equal(readFileSync(join(r.root, 'new.txt'), 'utf8'), 'new\n');
  endSession(profile, 's1');
});

test('git session: files of a commit made in the session land in the main checkout', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const profile = r.profile();
  startSession(profile, 's1');
  const dir = sessionDir(r.root, 's1');
  writeFileSync(join(dir, 'c.txt'), 'c\n');
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-qm', 'feat: c']);
  landSession(profile, 's1', noRun);
  assert.equal(readFileSync(join(r.root, 'c.txt'), 'utf8'), 'c\n');
  endSession(profile, 's1');
});

test('a session folder that is no git worktree does not land and stays at the end', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const profile = r.profile();
  const dir = sessionDir(r.root, 's1');
  mkdirSync(join(dir, '.jj'), { recursive: true });
  writeFileSync(join(dir, 'old.txt'), 'old\n');
  writeSession(r.root, 's1', { dir, base: git(r.root, ['rev-parse', 'HEAD^{tree}']), touched: Date.now() });
  assert.deepEqual(landSession(profile, 's1', noRun), []);
  assert.equal(existsSync(join(r.root, 'old.txt')), false);
  endSession(profile, 's1');
  assert.equal(readFileSync(join(dir, 'old.txt'), 'utf8'), 'old\n');
});
