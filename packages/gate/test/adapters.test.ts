import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { ADAPTERS, agentHook, HOOK_AGENTS, patchPaths } from '../src/adapters/index.ts';
import { grant, takeGrants } from '../src/approvals.ts';
import { antigravity } from '../src/adapters/antigravity.ts';
import { codex } from '../src/adapters/codex.ts';
import { cursor } from '../src/adapters/cursor.ts';
import { drain, newPrompt, queue } from '../src/adapters/pending.ts';

const ask = { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'Protected.' } };
const context = { hookSpecificOutput: { additionalContext: 'Gotcha.' } };
const FLAT = { 'harness.json': '{"worktrees":{"sessions":false}}\n' };
const stop = { decision: 'block', reason: 'Run the gate.' };

test('patchPaths gives each file of a Codex patch', () => {
  const patch = '*** Begin Patch\n*** Update File: a.ts\n@@\n-x\n+y\n*** Add File: b/c.ts\n+z\n*** Delete File: d.ts\n*** Update File: e.ts\n*** Move to: f.ts\n*** End Patch\n';
  assert.deepEqual(patchPaths(patch), ['a.ts', 'b/c.ts', 'd.ts', 'e.ts', 'f.ts']);
});

test('codex changes apply_patch and spawn_agent, and changes ask to deny', () => {
  const edit = codex.input({ hook_event_name: 'PreToolUse', tool_name: 'apply_patch', tool_input: { command: '*** Update File: a.ts\n' } }).input;
  assert.equal(edit.tool_name, 'Edit');
  assert.deepEqual(edit.tool_input?.['file_paths'], ['a.ts']);
  const agent = codex.input({ hook_event_name: 'PreToolUse', tool_name: 'spawn_agent', tool_input: { message: 'find x', agent_type: 'hk-explorer' } }).input;
  assert.deepEqual([agent.tool_name, agent.tool_input?.['description'], agent.tool_input?.['subagent_type']], ['Agent', 'find x', 'hk-explorer']);
  const out = codex.output(ask, edit, {}) as { hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string } };
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /^Protected\. Codex cannot ask in a hook\. First run: hk approve/);
  assert.equal(codex.output(context, { hook_event_name: 'PostToolUse' }, {}), context);
  assert.equal(codex.output(ask, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'hk approve a.ts' } }, {}), null);
  const sh = codex.output(ask, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'rm -rf x' } }, {}) as { hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string } };
  assert.equal(sh.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(sh.hookSpecificOutput.permissionDecisionReason, /hk approve --command/);
});

test('cursor maps its events, tools and output fields', () => {
  const raw = { hook_event_name: 'preToolUse', conversation_id: randomUUID(), workspace_roots: ['/r'], tool_name: 'Delete', tool_input: { path: 'a.ts' } };
  const n = cursor.input(raw);
  assert.deepEqual([n.root, n.input.hook_event_name, n.input.tool_name, n.input.tool_input?.['file_path']], ['/r', 'PreToolUse', 'Write', 'a.ts']);
  assert.deepEqual(cursor.output(null, n.input, raw), { permission: 'allow' });
  assert.match((cursor.output(ask, n.input, raw) as { agent_message: string }).agent_message, /^Protected\. First run: hk approve/);
  const shell = { ...raw, hook_event_name: 'beforeShellExecution', command: 'hk approve a.ts' };
  const sh = cursor.input(shell).input;
  assert.deepEqual([sh.hook_event_name, sh.tool_name, sh.tool_input?.['command']], ['PreToolUse', 'Bash', 'hk approve a.ts']);
  assert.deepEqual(cursor.output(ask, sh, shell), { permission: 'ask', user_message: 'Protected.', agent_message: 'Protected.' });
  assert.deepEqual(cursor.output(ask, { ...sh }, { ...raw, tool_name: 'Shell' }), { permission: 'allow' });
  const done = { ...raw, hook_event_name: 'stop', status: 'completed', loop_count: 1 };
  const s = cursor.input(done).input;
  assert.equal(s.stop_hook_active, true);
  assert.deepEqual(cursor.output(stop, s, done), { followup_message: '[hk gate, not the user] Run the gate.' });
  assert.equal(cursor.output(stop, s, { ...done, status: 'aborted' }), null);
});

test('cursor keeps prompt context for the next postToolUse', () => {
  const raw = { conversation_id: randomUUID() };
  assert.deepEqual(cursor.output(context, { hook_event_name: 'UserPromptSubmit' }, raw), { continue: true });
  assert.deepEqual(cursor.output({ systemMessage: 'Agents.' }, { hook_event_name: 'PostToolUse' }, raw), { additional_context: 'Gotcha.\nAgents.' });
  assert.equal(cursor.output(null, { hook_event_name: 'PostToolUse' }, raw), null);
});

test('cursor maps afterFileEdit to an Edit and queues its context', () => {
  const raw = { conversation_id: randomUUID(), hook_event_name: 'afterFileEdit', file_path: '/w/a.ts', edits: [] };
  const n = cursor.input(raw).input;
  assert.deepEqual([n.hook_event_name, n.tool_name, n.tool_input?.['file_path']], ['PostToolUse', 'Edit', '/w/a.ts']);
  assert.equal(cursor.output({ systemMessage: 'Lint.' }, n, raw), null);
  assert.deepEqual(cursor.output(null, { hook_event_name: 'PostToolUse' }, { conversation_id: raw.conversation_id }), { additional_context: 'Lint.' });
});

test('antigravity maps its tools and gives a decision for each tool and stop event', () => {
  const id = randomUUID();
  const raw = { hookEventName: 'PreToolUse', conversationId: id, workspacePaths: ['/w'], toolCall: { id: 't1', name: 'run_command', args: { CommandLine: 'git commit' } } };
  const n = antigravity.input(raw);
  assert.deepEqual([n.root, n.input.tool_name, n.input.tool_input?.['command'], n.input.tool_use_id], ['/w', 'Bash', 'git commit', 't1']);
  const sub = antigravity.input({ ...raw, toolCall: { name: 'invoke_subagent', args: { Subagents: [{ Prompt: 'find x', TypeName: 'hk-explorer' }] } } }).input;
  assert.deepEqual([sub.tool_name, sub.tool_input?.['description'], sub.tool_input?.['subagent_type']], ['Task', 'find x', 'hk-explorer']);
  assert.deepEqual(antigravity.output(null, n.input, raw), { decision: 'allow' });
  assert.deepEqual(antigravity.output(ask, n.input, raw), { decision: 'ask', reason: 'Protected.' });
  assert.deepEqual(antigravity.output(stop, { hook_event_name: 'Stop' }, raw), { decision: 'continue', reason: 'Run the gate.' });
  assert.deepEqual(antigravity.output(null, { hook_event_name: 'Stop' }, raw), { decision: 'stop' });
});

test('antigravity starts a prompt only for new user input, and injects the kept context', () => {
  const raw = { hookEventName: 'PreInvocation', conversationId: randomUUID(), lastUserInput: 'fix it' };
  assert.equal(antigravity.input(raw).input.hook_event_name, 'UserPromptSubmit');
  assert.equal(antigravity.input(raw).input.hook_event_name, 'PreInvocation');
  assert.deepEqual(antigravity.output(context, { hook_event_name: 'PostToolUse' }, raw), {});
  assert.deepEqual(antigravity.output(null, { hook_event_name: 'PreInvocation' }, raw), { injectSteps: [{ systemMessage: { systemMessage: 'Gotcha.' } }] });
  assert.equal(antigravity.output(null, { hook_event_name: 'PreInvocation' }, raw), null);
});

test('pending keeps text until a drain, and newPrompt tells a changed prompt', () => {
  const id = randomUUID();
  queue(id, '');
  assert.equal(drain(id), '');
  queue(id, 'a');
  queue(id, 'b');
  assert.equal(drain(id), 'a\nb');
  assert.equal(drain(id), '');
  assert.equal(newPrompt(id, 'p'), true);
  assert.equal(newPrompt(id, 'p'), false);
  assert.equal(newPrompt(id, 'q'), true);
});

test('agentHook denies a Codex patch of a protected file, and asks in Antigravity', async () => {
  const { root } = repo(FLAT);
  const session = randomUUID();
  await agentHook('codex', { hook_event_name: 'PreToolUse', session_id: session, tool_name: 'Bash', tool_input: { command: 'hk context src' } }, root);
  const patch = { hook_event_name: 'PreToolUse', session_id: session, tool_name: 'apply_patch', tool_input: { command: '*** Update File: src/a.ts\n*** Update File: harness.json\n' } };
  const out = (await agentHook('codex', patch, root)) as { hookSpecificOutput: { permissionDecision: string } };
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  const conversationId = randomUUID();
  await agentHook('antigravity', { hookEventName: 'PreToolUse', conversationId, workspacePaths: [root], toolCall: { name: 'run_command', args: { CommandLine: 'hk context src' } } }, root);
  const write = { hookEventName: 'PreToolUse', conversationId, workspacePaths: [root], toolCall: { name: 'write_file', args: { Path: `${root}/harness.json` } } };
  assert.deepEqual(((await agentHook('antigravity', write, '/elsewhere')) as { decision: string }).decision, 'ask');
});

test('agentHook allows one Codex or Cursor change of a protected file after hk approve', async () => {
  const { root } = repo(FLAT);
  const session = randomUUID();
  await agentHook('codex', { hook_event_name: 'PreToolUse', session_id: session, tool_name: 'Bash', tool_input: { command: 'hk context src' } }, root);
  const patch = () => ({ hook_event_name: 'PreToolUse', session_id: session, tool_name: 'apply_patch', tool_input: { command: '*** Update File: harness.json\n' } });
  const decision = async () => ((await agentHook('codex', patch(), root)) as { hookSpecificOutput?: { permissionDecision: string } } | null)?.hookSpecificOutput?.permissionDecision;
  grant(root, ['harness.json']);
  assert.equal(await decision(), undefined);
  assert.equal(await decision(), 'deny');
  const conversation = randomUUID();
  await agentHook('cursor', { hook_event_name: 'beforeShellExecution', conversation_id: conversation, workspace_roots: [root], command: 'hk context src' }, root);
  const write = { hook_event_name: 'preToolUse', conversation_id: conversation, workspace_roots: [root], tool_name: 'Write', tool_input: { path: 'harness.json' } };
  grant(root, ['harness.json']);
  assert.deepEqual(await agentHook('cursor', write, root), { permission: 'allow' });
  assert.equal(((await agentHook('cursor', write, root)) as { permission: string }).permission, 'deny');
});

test('a grant is used one time, and a change of the file cancels it', () => {
  const { root } = repo({ 'harness.json': '{}' });
  grant(root, ['harness.json']);
  assert.equal(takeGrants(root, ['harness.json']), true);
  assert.equal(takeGrants(root, ['harness.json']), false);
  grant(root, ['harness.json']);
  writeFileSync(join(root, 'harness.json'), '{"x":1}');
  assert.equal(takeGrants(root, ['harness.json']), false);
});

test('each agent with a hook config file of hk sync has a hook adapter', async () => {
  const { HOOK_FILES } = await import('@eskwisit/core');
  assert.deepEqual(Object.keys(HOOK_FILES).sort(), Object.keys(ADAPTERS).sort());
});

test('HOOK_AGENTS gives the hook adapter id of each agent in the core registry', () => {
  assert.deepEqual(HOOK_AGENTS, AGENTS.flatMap((a) => (a.hookAdapter ? [a.hookAdapter] : [])));
  assert.deepEqual([...HOOK_AGENTS].sort(),['antigravity', 'claude', 'codex', 'cursor']);
  for (const id of Object.keys(ADAPTERS)) assert.ok(HOOK_AGENTS.includes(id), id);
});

test('cursor and antigravity give no session id when the agent gives none', () => {
  assert.equal('session_id' in cursor.input({ hook_event_name: 'stop' }).input, false);
  assert.equal('session_id' in antigravity.input({ hookEventName: 'Stop' }).input, false);
  assert.equal(cursor.input({ hook_event_name: 'stop', conversation_id: 'c1' }).input.session_id, 'c1');
});
