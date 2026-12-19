import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, jj, jjInstalled, sessionDir } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';
import { endSession, startSession } from '../src/session.ts';
import { sweepFrozen } from '../src/jj-ops.ts';

const skip = !jjInstalled();
const commitId = (root: string, rev: string) => jj(root, ['log', '-r', rev, '--no-graph', '-T', 'commit_id']);

test('abandoning a frozen base never moves or deletes the user bookmark', { skip }, () => {
  const r = repo({ 'a.txt': 'a\n' });
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  writeFileSync(join(r.root, 'b.txt'), 'b\n');
  jj(r.root, ['commit', '-m', 'user commit']);
  jj(r.root, ['bookmark', 'set', branch, '-r', '@-', '--allow-backwards']);
  const user = commitId(r.root, '@-');
  const profile = r.profile();
  startSession(profile, 's1');
  const frozen = commitId(r.root, 'description(exact:"hk frozen base\\n")');
  jj(r.root, ['bookmark', 'set', branch, '-r', frozen, '--allow-backwards']);
  assert.equal(commitId(r.root, branch), frozen);
  endSession(profile, 's1');
  sweepFrozen(r.root);
  assert.equal(commitId(r.root, branch), user);
  assert.equal(git(r.root, ['rev-parse', `refs/heads/${branch}`]), user);
  assert.equal(jj(r.root, ['log', '-r', 'description(exact:"hk frozen base\\n")', '--no-graph', '-T', 'change_id']), '');
});

test('the end of a session never deletes a bookmark that is on the change of the session', { skip }, () => {
  const r = repo({ 'a.txt': 'a\n' });
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  const profile = r.profile();
  startSession(profile, 's1');
  jj(sessionDir(r.root, 's1'), ['bookmark', 'set', branch, '-r', '@', '--allow-backwards']);
  endSession(profile, 's1');
  sweepFrozen(r.root);
  assert.notEqual(jj(r.root, ['log', '-r', branch, '--no-graph', '-T', 'commit_id']), '');
  assert.match(git(r.root, ['rev-parse', '--verify', `refs/heads/${branch}`]), /^[0-9a-f]{40}$/);
});
