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

test('attachHead keeps a detached HEAD when two bookmarks are nearest', { skip: !jjOk }, () => {
  const r = repo();
  colocate(r.root);
  jj(r.root, ['bookmark', 'create', 'other', '-r', '@-']);
  r.write({ 'a.txt': 'a' });
  jj(r.root, ['commit', '-m', 'feat: a']);
  assert.equal(attachHead(r.root), null);
  assert.equal(git(r.root, ['branch', '--show-current']), '');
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
