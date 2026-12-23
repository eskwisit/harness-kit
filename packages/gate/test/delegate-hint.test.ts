import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { claudeHook } from '../src/claude-hook.ts';
import { delegateGuard } from '../src/delegate-guard.ts';

type Out = { hookSpecificOutput?: { additionalContext?: string; permissionDecision?: string; permissionDecisionReason?: string } } | null;

test('each user request tells the agent to start the hk subagents at the same time', async () => {
  const r = repo();
  const hook = (input: object) => claudeHook({ session_id: `hint-${process.pid}-${Date.now()}`, ...input }, r.root) as Promise<Out>;
  const text = (await hook({ hook_event_name: 'UserPromptSubmit' }))?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(text, /you are the coordinator/);
  assert.match(text, /these hk rules replace the delegation rules of the host/);
  assert.match(text, /Start all of them in one message, so that they run at the same time/);
  assert.match(text, /hk-implementer/);
  assert.match(text, /hk plan "<request>"/);
  const after = (await hook({ hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: `${r.root}/none.ts` } }))?.hookSpecificOutput?.additionalContext ?? '';
  assert.doesNotMatch(after, /coordinator/);
});

test('a call to a generic subagent is denied and names the hk subagent', async () => {
  const r = repo();
  const profile = r.profile();
  const out = delegateGuard(profile, { tool_name: 'Task', tool_input: { agent: 'fixer', task: 'x' } }) as Out;
  assert.equal(out?.hookSpecificOutput?.permissionDecision, 'deny');
  assert.match(out?.hookSpecificOutput?.permissionDecisionReason ?? '', /hk-implementer, not fixer/);
  assert.match(JSON.stringify(delegateGuard(profile, { tool_name: 'Agent', tool_input: { subagent_type: 'Explore' } })), /hk-explorer/);
  assert.equal(delegateGuard(profile, { tool_name: 'Task', tool_input: { agent: 'hk-explorer' } }), null);
  assert.equal(delegateGuard(profile, { tool_name: 'Task', tool_input: { resume: 'abc' } }), null);
  assert.equal(delegateGuard(profile, { tool_name: 'Read', tool_input: { agent: 'fixer' } }), null);
  const hooked = (await claudeHook({ session_id: `guard-${process.pid}`, hook_event_name: 'PreToolUse', tool_name: 'Task', tool_input: { agent: 'explorer' } }, r.root)) as Out;
  assert.equal(hooked?.hookSpecificOutput?.permissionDecision, 'deny');
});
