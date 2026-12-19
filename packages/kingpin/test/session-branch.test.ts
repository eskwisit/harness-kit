import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, jj, jjInstalled, sessionDir } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';
import { assertWorkspace, frozenInHistory } from '../src/jj-ops.ts';
import { endSession, landSession, startSession } from '../src/session.ts';
import { readSession } from '../src/session-state.ts';

const skip = !jjInstalled();
const noRun = () => undefined;

test('a git session worktree that lands in a repo with .jj never touches the main jj workspace', { skip }, () => {
  const r = repo({ 'a.txt': 'a\n' });
  const profile = r.profile();
  const branch = git(r.root, ['branch', '--show-current']);
  startSession(profile, 's1');
  colocate(r.root);
  const main = jj(r.root, ['log', '-r', '@-', '--no-graph', '-T', 'commit_id']);
  const dir = sessionDir(r.root, 's1');
  writeFileSync(join(dir, 'new.txt'), 'new\n');
  landSession(profile, 's1', noRun);
  assert.equal(jj(r.root, ['log', '-r', '@-', '--no-graph', '-T', 'commit_id']), main);
  assert.equal(frozenInHistory(r.root), false);
  assert.equal(readFileSync(join(r.root, 'new.txt'), 'utf8'), 'new\n');
  assert.equal(git(r.root, ['symbolic-ref', '--short', 'HEAD']), branch);
  endSession(profile, 's1');
});

test('a jj session lands and git HEAD is on the recorded branch', { skip }, () => {
  const r = repo({ 'a.txt': 'a\n' });
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  const profile = r.profile();
  startSession(profile, 's1');
  assert.equal(readSession(r.root, 's1')?.backend, 'jj');
  assert.equal(readSession(r.root, 's1')?.branch, branch);
  writeFileSync(join(sessionDir(r.root, 's1'), 'new.txt'), 'new\n');
  landSession(profile, 's1', noRun);
  assert.equal(git(r.root, ['symbolic-ref', 'HEAD']), `refs/heads/${branch}`);
  assert.equal(readFileSync(join(r.root, 'new.txt'), 'utf8'), 'new\n');
  assert.equal(frozenInHistory(r.root), false);
  endSession(profile, 's1');
});

test('a git session lands on the recorded branch when main HEAD is detached at the land', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const profile = r.profile();
  const branch = git(r.root, ['branch', '--show-current']);
  startSession(profile, 's1');
  assert.equal(readSession(r.root, 's1')?.backend, 'git');
  git(r.root, ['checkout', '-q', '--detach']);
  writeFileSync(join(sessionDir(r.root, 's1'), 'new.txt'), 'new\n');
  landSession(profile, 's1', noRun);
  assert.equal(git(r.root, ['symbolic-ref', '--short', 'HEAD']), branch);
  assert.equal(readFileSync(join(r.root, 'new.txt'), 'utf8'), 'new\n');
  endSession(profile, 's1');
});

test('assertWorkspace throws for a folder that is not a jj workspace root', { skip }, () => {
  const r = repo({ 'a.txt': 'a\n' });
  colocate(r.root);
  assert.doesNotThrow(() => assertWorkspace(r.root));
  const plain = mkdtempSync(join(tmpdir(), 'hk-plain-'));
  assert.throws(() => assertWorkspace(plain), /not a jj workspace/);
  assert.throws(() => assertWorkspace(join(plain, 'missing')), /not a jj workspace/);
  const inside = join(r.root, 'sub');
  git(r.root, ['worktree', 'add', '-q', '--detach', inside]);
  assert.throws(() => assertWorkspace(inside), /not a jj workspace/);
});

for (const useJj of [false, true]) {
  test(`${useJj ? 'jj' : 'git'} session: files of a commit made in the session land in the main checkout`, { skip: useJj && skip }, () => {
    const r = repo({ 'a.txt': 'a\n' });
    if (useJj) colocate(r.root);
    const profile = r.profile();
    startSession(profile, 's1');
    const dir = sessionDir(r.root, 's1');
    writeFileSync(join(dir, 'c.txt'), 'c\n');
    if (useJj) jj(dir, ['commit', '-m', 'feat: c']);
    else {
      git(dir, ['add', '-A']);
      git(dir, ['commit', '-qm', 'feat: c']);
    }
    landSession(profile, 's1', noRun);
    assert.equal(readFileSync(join(r.root, 'c.txt'), 'utf8'), 'c\n');
    endSession(profile, 's1');
  });
}

test('a jj session that lands nothing puts git HEAD back on the recorded branch, and the branch stays after the end', { skip }, () => {
  const r = repo({ 'a.txt': 'a\n' });
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  const profile = r.profile();
  startSession(profile, 's1');
  const tip = git(r.root, ['rev-parse', `refs/heads/${branch}`]);
  git(r.root, ['checkout', '-q', '--detach']);
  landSession(profile, 's1', noRun);
  assert.equal(git(r.root, ['symbolic-ref', 'HEAD']), `refs/heads/${branch}`);
  endSession(profile, 's1');
  assert.equal(git(r.root, ['symbolic-ref', 'HEAD']), `refs/heads/${branch}`);
  assert.equal(git(r.root, ['rev-parse', `refs/heads/${branch}`]), tip);
});
