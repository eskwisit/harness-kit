import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Plugin, SessionCall, SessionHooks } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import type { HookState } from '../src/hook-state.ts';
import { openSession, sessionEnd, sessionGuard, sessionLand, sessionStart, takeSessionNews } from '../src/session-hook.ts';

function fake() {
  const calls: SessionCall[] = [];
  const ended: string[] = [];
  const hooks: SessionHooks = {
    start: (_p, id) => [`Your checkout is /w/${id}.`],
    guard: (_p, _id, call) => (calls.push(call), call.paths.includes('/main/a.ts') ? 'use /w/s1/a.ts' : null),
    land: () => ['merged into ticket T1'],
    end: (_p, id) => void ended.push(id),
  };
  const plugins: Plugin[] = [{ session: hooks }];
  return { calls, ended, plugins };
}

type Denied = { deny: { hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string } } };

const edit = (file_path: string) => ({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Edit', tool_input: { file_path } });

test('sessionGuard denies an edit outside the session worktree with the message of the session hook', () => {
  const { calls, plugins } = fake();
  const session = openSession(repo().profile(), plugins, edit('/main/a.ts'));
  const { deny: out } = sessionGuard(session, edit('/main/a.ts')) as Denied;
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(out.hookSpecificOutput.permissionDecisionReason, 'use /w/s1/a.ts');
  assert.deepEqual(calls[0]?.paths, ['/main/a.ts']);
  const good = edit('/w/s1/a.ts');
  assert.deepEqual(sessionGuard(session, good), { input: good });
});

test('sessionGuard sends the command and the folder of a Bash call, checks Read, and ignores other tools', () => {
  const { calls, plugins } = fake();
  const session = openSession(repo().profile(), plugins, edit('/x'));
  sessionGuard(session, { tool_name: 'Bash', tool_input: { command: 'ls' }, cwd: '/main' });
  assert.deepEqual(calls[0], { tool: 'Bash', paths: [], command: 'ls', cwd: '/main' });
  assert.ok('deny' in sessionGuard(session, { tool_name: 'Read', tool_input: { file_path: '/main/a.ts' } }));
  assert.equal(calls.length, 2);
  assert.ok('input' in sessionGuard(session, { tool_name: 'Task', tool_input: { prompt: '/main/a.ts' } }));
  assert.equal(calls.length, 2);
});

test('openSession gives no session when worktrees.sessions is false, worktrees.exclude has **, or the agent gives no session id', () => {
  const { plugins } = fake();
  const profile = repo().profile();
  assert.notEqual(openSession(profile, plugins, edit('/x')), null);
  assert.equal(openSession({ ...profile, worktrees: { ...profile.worktrees, sessions: false } }, plugins, edit('/x')), null);
  assert.equal(openSession({ ...profile, worktrees: { ...profile.worktrees, exclude: ['**'] } }, plugins, edit('/x')), null);
  assert.equal(openSession(profile, plugins, { hook_event_name: 'Stop' }), null);
  assert.equal(openSession(profile, [{}], edit('/x')), null);
  assert.ok('input' in sessionGuard(null, edit('/main/a.ts')));
});

test('the start gives the checkout, the landing waits for the next prompt, and the end calls the hook', () => {
  const { ended, plugins } = fake();
  const session = openSession(repo().profile(), plugins, edit('/x'));
  assert.deepEqual(sessionStart(session), ['Your checkout is /w/s1.']);
  const state: HookState = { folders: [], blocks: 0 };
  sessionLand(session, state);
  assert.equal(takeSessionNews(state), 'merged into ticket T1');
  assert.equal(takeSessionNews(state), null);
  sessionEnd(session);
  assert.deepEqual(ended, ['s1']);
});

test('a subagent call with the session id of its parent opens the same session and the same guard', () => {
  const { plugins } = fake();
  const main = repo().profile();
  const parent = openSession(main, plugins, edit('/w/s1/a.ts'));
  const child = openSession(main, plugins, { ...edit('/main/a.ts'), agent_id: 'sub-1' } as ReturnType<typeof edit>);
  assert.equal(child?.id, parent?.id);
  assert.equal(child?.dir, parent?.dir);
  assert.ok('deny' in sessionGuard(child, edit('/main/a.ts')));
});
