import assert from 'node:assert/strict';
import { test } from 'node:test';
import { git, jj, jjInstalled } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';
import { jjAfterShell, jjStart } from '../src/jj-start.ts';

test('jjStart puts a detached HEAD back on its branch one time', { skip: !jjInstalled() }, () => {
  const r = repo();
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  r.write({ 'a.txt': 'a' });
  jj(r.root, ['commit', '-m', 'feat: a']);
  assert.equal(git(r.root, ['branch', '--show-current']), '');
  assert.deepEqual(jjStart(r.root, () => true), [`hk put git back on the branch ${branch}.`]);
  assert.equal(git(r.root, ['branch', '--show-current']), branch);
  assert.deepEqual(jjStart(r.root, () => true), []);
});

test('jjStart does nothing in a git repo without jj', () => {
  const r = repo();
  assert.deepEqual(jjStart(r.root, () => false), []);
});

test('jjAfterShell puts HEAD back on its branch after a jj command of the agent', { skip: !jjInstalled() }, () => {
  const r = repo();
  const branch = git(r.root, ['branch', '--show-current']);
  colocate(r.root);
  r.write({ 'a.txt': 'a' });
  jj(r.root, ['new']);
  assert.equal(git(r.root, ['branch', '--show-current']), '');
  assert.equal(jjAfterShell(r.root, 'git status', () => true), null);
  assert.equal(git(r.root, ['branch', '--show-current']), '');
  assert.equal(jjAfterShell(r.root, 'cd x && jj new', () => true), `hk put git back on the branch ${branch}.`);
  assert.equal(git(r.root, ['branch', '--show-current']), branch);
  assert.equal(jjAfterShell(r.root, 'jj log', () => true), null);
});
