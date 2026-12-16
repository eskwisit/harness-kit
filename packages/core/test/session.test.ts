import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landSession } from '../src/land-session.ts';
import { mainRoot, sessionDir, sessionName, sessionOf, sessionsOn } from '../src/session.ts';
import { repo } from '../src/testing/repo.ts';

test('a session folder is inside the main checkout and its path gives back the main checkout', () => {
  assert.equal(sessionDir('/r', 'abc-1'), '/r/.hk-sessions/abc-1');
  assert.match(sessionName('a/b c'), /^a_b_c-[0-9a-f]{8}$/);
  assert.notEqual(sessionName('a/b'), sessionName('a_b'));
  assert.notEqual(sessionName('x'.repeat(70)), sessionName('x'.repeat(71)));
  assert.equal(sessionName('abc-1'), 'abc-1');
  assert.deepEqual(sessionOf('/r/.hk-sessions/abc-1/packages/x'), { main: '/r', name: 'abc-1' });
  assert.equal(sessionOf('/r/packages/x'), null);
  assert.equal(mainRoot('/r/.hk-sessions/abc-1'), '/r');
  assert.equal(mainRoot('/r'), '/r');
});

test('session worktrees are on by default, off with worktrees.sessions false or exclude **', () => {
  const profile = repo().profile();
  assert.equal(sessionsOn(profile), true);
  assert.equal(sessionsOn({ ...profile, worktrees: { ...profile.worktrees, sessions: false } }), false);
  assert.equal(sessionsOn({ ...profile, worktrees: { ...profile.worktrees, exclude: ['**'] } }), false);
});

test('landSession gives null outside a session worktree', async () => {
  const lines: string[] = [];
  assert.equal(await landSession(repo().root, (l) => lines.push(l)), null);
  assert.deepEqual(lines, []);
});
