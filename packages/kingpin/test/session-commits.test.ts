import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, jj, jjInstalled, sessionDir } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';
import { frozenInHistory } from '../src/jj-ops.ts';
import { endSession, landSession, startSession } from '../src/session.ts';
import { readSession, writeSession } from '../src/session-state.ts';
import { list } from '../src/store.ts';

const FILE = 'a\nb\nc\n';

function setup(useJj: boolean) {
  const r = repo({ 'a.txt': FILE, 'm.txt': 'm\n' });
  if (useJj) colocate(r.root);
  const base = r.profile();
  const profile = { ...base, commit: { ...base.commit, sign: false } };
  const run: string[] = [];
  const branch = git(r.root, ['branch', '--show-current']);
  startSession(profile, 's1');
  const dir = sessionDir(r.root, 's1');
  const commit = (file: string, text: string, message: string) => {
    writeFileSync(join(dir, file), text);
    if (useJj) jj(dir, ['commit', '-m', message]);
    else {
      git(dir, ['add', '-A']);
      git(dir, ['commit', '-q', '--author=Ann <ann@x>', '-m', message]);
    }
  };
  return { r, profile, branch, dir, run, spy: (root: string) => void run.push(root), commit };
}

const subjects = (root: string, branch: string) => git(root, ['log', '--format=%s', branch]).split('\n');
const dirty = (root: string) => git(root, ['status', '--porcelain', '--untracked-files=all']).split('\n').map((l) => l.slice(3)).sort();

for (const useJj of [false, true]) {
  const name = useJj ? 'jj' : 'git';
  const skip = useJj && !jjInstalled();

  test(`${name} session: a clean commit lands and puts the main checkout back on the branch`, { skip: skip || useJj }, () => {
    const { r, profile, branch, dir, spy, commit } = setup(useJj);
    git(r.root, ['switch', '-q', '-c', 'other']);
    commit('c1.txt', '1\n', 'feat: one');
    landSession(profile, 's1', spy);
    assert.equal(git(r.root, ['symbolic-ref', '--short', 'HEAD']), branch);
    assert.deepEqual(subjects(r.root, branch), ['feat: one', 'chore: init']);
    assert.equal(git(dir, ['rev-parse', 'HEAD']), git(r.root, ['rev-parse', branch]));
    endSession(profile, 's1');
  });

  test(`${name} session: commits land as commits on the branch, uncommitted work stays uncommitted`, { skip }, () => {
    const { r, profile, branch, dir, spy, commit } = setup(useJj);
    commit('c1.txt', '1\n', 'feat: one');
    commit('c2.txt', '2\n', 'feat: two');
    writeFileSync(join(dir, 'u.txt'), 'u\n');
    writeFileSync(join(r.root, 'm.txt'), 'm2\n');
    landSession(profile, 's1', spy);
    assert.deepEqual(subjects(r.root, branch), ['feat: two', 'feat: one', 'chore: init']);
    assert.equal(git(r.root, ['symbolic-ref', '--short', 'HEAD']), branch);
    assert.equal(git(r.root, ['show', '-s', '--format=%an', `${branch}~1`]), useJj ? 't' : 'Ann');
    assert.deepEqual(dirty(r.root), ['m.txt', 'u.txt']);
    assert.equal(readFileSync(join(r.root, 'm.txt'), 'utf8'), 'm2\n');
    assert.equal(git(r.root, ['show', `${branch}:c1.txt`]), '1');
    assert.equal(git(r.root, ['show', `${branch}:m.txt`]), 'm');
    if (useJj) assert.equal(frozenInHistory(r.root), false);
    landSession(profile, 's1', spy);
    assert.deepEqual(subjects(r.root, branch), ['feat: two', 'feat: one', 'chore: init']);
    assert.equal(readFileSync(join(dir, 'c2.txt'), 'utf8'), '2\n');
    assert.equal(readFileSync(join(dir, 'u.txt'), 'utf8'), 'u\n');
    endSession(profile, 's1');
  });

  test(`${name} session: a commit that conflicts with the branch goes to a merger ticket and the branch stays`, { skip }, () => {
    const { r, profile, branch, run, spy, commit } = setup(useJj);
    commit('a.txt', 'a\nB\nc\n', 'feat: session b');
    writeFileSync(join(r.root, 'a.txt'), 'a\nX\nc\n');
    if (useJj) {
      jj(r.root, ['commit', '-m', 'feat: main x']);
      jj(r.root, ['bookmark', 'set', branch, '-r', '@-']);
    } else {
      git(r.root, ['add', '-A']);
      git(r.root, ['commit', '-qm', 'feat: main x']);
    }
    const tip = git(r.root, ['rev-parse', branch]);
    const lines = landSession(profile, 's1', spy);
    assert.match(lines.join('\n'), /merger ticket/);
    assert.deepEqual(run, [r.root]);
    assert.equal(git(r.root, ['rev-parse', branch]), tip);
    assert.equal(list(r.root)[0]?.role, 'merger');
    assert.deepEqual(subjects(r.root, branch), ['feat: main x', 'chore: init']);
  });

  test(`${name} session without a recorded branch: commits land as uncommitted changes`, { skip }, () => {
    const { r, profile, branch, dir, spy, commit } = setup(useJj);
    const { branch: _gone, ...state } = readSession(r.root, 's1')!;
    writeSession(r.root, 's1', state);
    commit('c1.txt', '1\n', 'feat: one');
    landSession(profile, 's1', spy);
    assert.deepEqual(subjects(r.root, branch), ['chore: init']);
    assert.equal(dirty(r.root).some((l) => l.endsWith('c1.txt')), true);
    assert.equal(readFileSync(join(dir, 'c1.txt'), 'utf8'), '1\n');
    endSession(profile, 's1');
  });
}

const failingGpg = (r: { root: string }) => {
  const program = join(r.root, '..', `gpg-fail-${Date.now()}.sh`);
  writeFileSync(program, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  git(r.root, ['config', 'gpg.program', program]);
};

test('git session: commit.gpgsign unset replays the commits unsigned', () => {
  const { r, profile, branch, spy, commit } = setup(false);
  commit('c1.txt', '1\n', 'feat: one');
  landSession(profile, 's1', spy);
  assert.deepEqual(subjects(r.root, branch), ['feat: one', 'chore: init']);
  assert.equal(git(r.root, ['cat-file', '-p', branch]).includes('gpgsig'), false);
});

test('git session: a failing signature keeps the branch and lands the files uncommitted', () => {
  const { r, profile, branch, spy, commit } = setup(false);
  commit('c1.txt', '1\n', 'feat: one');
  const tip = git(r.root, ['rev-parse', branch]);
  git(r.root, ['config', 'commit.gpgsign', 'true']);
  failingGpg(r);
  const lines = landSession(profile, 's1', spy);
  assert.equal(git(r.root, ['rev-parse', branch]), tip);
  assert.match(lines.join('\n'), /did not land as commits/);
  assert.equal(dirty(r.root).some((l) => l.endsWith('c1.txt')), true);
  assert.equal(readFileSync(join(r.root, 'c1.txt'), 'utf8'), '1\n');
});
