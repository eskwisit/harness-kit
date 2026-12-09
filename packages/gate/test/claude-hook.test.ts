import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { MAX_BLOCKS, postTool, preTool, stop, type HookState } from '../src/claude-hook.ts';

const bash = (command: string) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });
const decision = (out: object | null) => (out as { hookSpecificOutput?: { permissionDecision?: string } } | null)?.hookSpecificOutput?.permissionDecision;

test('preTool denies a raw commit and a skipped hook, and lets hk commit run', () => {
  const profile = repo().profile();
  assert.equal(decision(preTool(profile, bash('git add a && git commit -m "x"'))), 'deny');
  assert.equal(decision(preTool(profile, bash('git -c user.name=a commit -m x'))), 'deny');
  assert.equal(decision(preTool(profile, bash('jj describe -m x'))), 'deny');
  assert.equal(decision(preTool(profile, bash('git push --no-verify'))), 'deny');
  assert.equal(preTool(profile, bash('pnpm hk commit -m "feat(a): b" -- a.ts')), null);
  assert.equal(preTool(profile, bash('git status && git log -3')), null);
});

test('preTool asks the user before a change to a protected file', () => {
  const r = repo();
  const profile = r.profile();
  const edit = (file_path: string) => ({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path } });
  assert.equal(decision(preTool(profile, edit(`${r.root}/harness.json`))), 'ask');
  assert.equal(preTool(profile, edit(`${r.root}/src/a.ts`)), null);
  assert.equal(preTool(profile, edit('/elsewhere/harness.json')), null);
});

test('postTool gives the gotchas of a folder one time in a session', () => {
  const r = repo();
  const profile = r.profile();
  const state: HookState = { folders: [], blocks: 0 };
  const read = { hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: `${r.root}/src/a.ts` } };
  const out = postTool(profile, read, state, (paths) => [`- gotcha for ${paths[0]}`]) as { hookSpecificOutput: { additionalContext: string } };
  assert.match(out.hookSpecificOutput.additionalContext, /Gotchas for src:\n- gotcha for src\/a\.ts/);
  assert.equal(postTool(profile, read, state, () => ['- x']), null);
  assert.equal(postTool(profile, { ...read, tool_name: 'Bash' }, { folders: [], blocks: 0 }, () => ['- x']), null);
});

test('stop sends the agent back on findings, at most MAX_BLOCKS times', () => {
  const state: HookState = { folders: [], blocks: 0 };
  assert.equal(stop(state, () => ''), null);
  for (let i = 0; i < MAX_BLOCKS; i++) assert.equal((stop(state, () => 'a.ts comments: no') as { decision: string }).decision, 'block');
  assert.equal(stop(state, () => 'a.ts comments: no'), null);
});
