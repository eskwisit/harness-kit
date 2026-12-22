import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gitFailure, gitLimits, gitRaw, gitTimeoutMs, snapshot } from '../src/git.ts';
import { repo } from '../src/testing/repo.ts';

test('a snapshot skips node_modules when the repo has no .gitignore', () => {
  const r = repo({ 'src/a.ts': 'a\n' });
  r.write({ 'src/b.ts': 'b\n', 'node_modules/x/index.js': 'x\n', 'packages/p/node_modules/y/index.js': 'y\n' });
  assert.deepEqual(snapshot(r.root, 'HEAD').changes.map((c) => c.path), ['src/b.ts']);
});

test('a snapshot with files lists only those changes', () => {
  const r = repo({ 'src/a.ts': 'a\n' });
  r.write({ 'src/b.ts': 'b\n', 'src/c.ts': 'c\n' });
  const snap = snapshot(r.root, 'HEAD', ['src/b.ts']);
  assert.deepEqual(snap.changes.map((c) => c.path), ['src/b.ts']);
  assert.deepEqual([...snap.added.keys()], ['src/b.ts']);
});

test('gitTimeoutMs reads HK_GIT_TIMEOUT_MS and falls back to the default', () => {
  assert.equal(gitTimeoutMs({}), 120_000);
  assert.equal(gitTimeoutMs({ HK_GIT_TIMEOUT_MS: '250' }), 250);
  assert.equal(gitTimeoutMs({ HK_GIT_TIMEOUT_MS: 'x' }), 120_000);
  assert.equal(gitTimeoutMs({ HK_GIT_TIMEOUT_MS: '0' }), 120_000);
  assert.deepEqual(gitLimits({ HK_GIT_TIMEOUT_MS: '9' }), { timeout: 9, killSignal: 'SIGKILL' });
});

test('gitFailure names the timeout and otherwise gives the output', () => {
  assert.match(gitFailure({ code: 'ETIMEDOUT' }, 'x'), /timed out after \d+ ms/);
  assert.equal(gitFailure({ stderr: Buffer.from('bad\n') }, 'x'), 'bad');
  assert.equal(gitFailure({}, 'fallback'), 'fallback');
});

test('a git call that passes the time limit is killed and throws ETIMEDOUT', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const before = process.env['HK_GIT_TIMEOUT_MS'];
  process.env['HK_GIT_TIMEOUT_MS'] = '100';
  try {
    assert.throws(() => gitRaw(r.root, ['-c', 'alias.slow=!exec sleep 5', 'slow']), (e: { code?: string }) => e.code === 'ETIMEDOUT');
  } finally {
    if (before === undefined) delete process.env['HK_GIT_TIMEOUT_MS'];
    else process.env['HK_GIT_TIMEOUT_MS'] = before;
  }
});
