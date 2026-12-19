import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { attachHead } from '../src/attach-head.ts';
import { git } from '../src/git.ts';
import { jj } from '../src/jj.ts';
import { colocate, repo } from '../src/testing/repo.ts';

const jjOk = (() => {
  try {
    execFileSync('jj', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

test('attachHead moves the branch to the new change and puts git on that branch', { skip: !jjOk }, () => {
  const r = repo();
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  r.write({ 'a.txt': 'a' });
  jj(r.root, ['commit', '-m', 'feat: a']);
  assert.equal(git(r.root, ['branch', '--show-current']), '');
  assert.equal(attachHead(r.root), branch);
  assert.equal(git(r.root, ['symbolic-ref', '--short', 'HEAD']), branch);
  assert.equal(git(r.root, ['log', '-1', '--format=%s', branch]), 'feat: a');
  jj(r.root, ['log', '--no-graph', '-r', '@']);
  assert.equal(git(r.root, ['branch', '--show-current']), branch);
});

test('attachHead puts git on a branch when two bookmarks are nearest: the branch that HEAD was on last, else the first name', { skip: !jjOk }, () => {
  const first = repo();
  const names = [git(first.root, ['branch', '--show-current']), 'aaa-other'];
  colocate(first.root);
  jj(first.root, ['bookmark', 'create', 'aaa-other', '-r', '@-']);
  first.write({ 'a.txt': 'a' });
  jj(first.root, ['commit', '-m', 'feat: a']);
  const expected = ['main', 'master'].find((n) => names.includes(n)) ?? 'aaa-other';
  assert.equal(attachHead(first.root), expected);
  assert.equal(git(first.root, ['symbolic-ref', '--short', 'HEAD']), expected);
  const last = repo();
  git(last.root, ['checkout', '-q', '-b', 'zzz-work']);
  colocate(last.root);
  last.write({ 'a.txt': 'a' });
  jj(last.root, ['commit', '-m', 'feat: a']);
  assert.equal(attachHead(last.root), 'zzz-work');
  assert.equal(git(last.root, ['symbolic-ref', '--short', 'HEAD']), 'zzz-work');
});

test('attachHead does not move a bookmark onto the frozen base of an hk session', { skip: !jjOk }, () => {
  const r = repo();
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  r.write({ 'a.txt': 'a' });
  jj(r.root, ['commit', '-m', 'feat: a']);
  attachHead(r.root);
  const user = git(r.root, ['rev-parse', branch]);
  r.write({ 'b.txt': 'b' });
  jj(r.root, ['commit', '-m', 'hk frozen base']);
  assert.equal(attachHead(r.root), null);
  assert.equal(git(r.root, ['rev-parse', branch]), user);
});

test('attachHead does not move a bookmark onto a commit that has a frozen base in its history', { skip: !jjOk }, () => {
  const r = repo();
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  const user = git(r.root, ['rev-parse', branch]);
  r.write({ 'b.txt': 'b' });
  jj(r.root, ['commit', '-m', 'hk frozen base']);
  r.write({ 'c.txt': 'c' });
  jj(r.root, ['commit', '-m', 'feat: c']);
  assert.equal(attachHead(r.root), null);
  assert.equal(git(r.root, ['rev-parse', branch]), user);
});
