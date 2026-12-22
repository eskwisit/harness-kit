import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { agentHook } from '../src/adapters/index.ts';
import { claudeHook } from '../src/claude-hook.ts';
import { hookInput } from '../src/pi-extension.ts';

const FLAT = { 'harness.json': '{"worktrees":{"sessions":false}}\n', 'src/a.ts': 'export const a = 1;\n' };
const COMMANDS = ['hk context src', 'pnpm hk context src --role implementer', 'pnpm exec hk context src', 'node_modules/.bin/hk context src --role implementer', './node_modules/.bin/hk context src', 'npx hk context src', 'node --conditions=hk-source packages/core/src/cli.ts context src'];

const denied = (out: unknown) => (out as { hookSpecificOutput?: { permissionDecision?: string } } | null)?.hookSpecificOutput?.permissionDecision === 'deny';
const reason = (out: unknown) => (out as { hookSpecificOutput: { permissionDecisionReason: string } }).hookSpecificOutput.permissionDecisionReason;

test('claude: a write is denied before hk context and allowed after, for each form of the command', async () => {
  const { root } = repo(FLAT);
  const edit = (session: string) => ({ hook_event_name: 'PreToolUse', session_id: session, tool_name: 'Edit', tool_input: { file_path: `${root}/src/a.ts` } });
  const bash = (session: string, command: string) => ({ hook_event_name: 'PreToolUse', session_id: session, tool_name: 'Bash', tool_input: { command } });
  for (const command of COMMANDS) {
    const session = randomUUID();
    const out = await claudeHook(edit(session), root);
    assert.ok(denied(out));
    assert.match(reason(out), /Run `npx hk context <paths> --role <role>` before you change files\./);
    await claudeHook(bash(session, command), root);
    assert.equal(await claudeHook(edit(session), root), null);
    assert.ok(denied(await claudeHook(edit(randomUUID()), root)));
  }
});

test('claude: other commands do not count, and files outside the repo and in the scratch folder are free', async () => {
  const { root } = repo(FLAT);
  const session = randomUUID();
  const call = (tool_name: string, tool_input: Record<string, unknown>) => claudeHook({ hook_event_name: 'PreToolUse', session_id: session, tool_name, tool_input }, root);
  await call('Bash', { command: 'echo hk context' });
  assert.ok(denied(await call('Write', { file_path: `${root}/src/b.ts` })));
  assert.equal(await call('Write', { file_path: '/elsewhere/b.ts' }), null);
  assert.equal(await call('Read', { file_path: `${root}/src/a.ts` }), null);
  process.env['PI_SCRATCH_DIR'] = `${root}/scratch`;
  assert.equal(await call('Write', { file_path: `${root}/scratch/x.md` }), null);
  delete process.env['PI_SCRATCH_DIR'];
});

test('pi: a write is denied before hk context and allowed after', async () => {
  const { root } = repo(FLAT);
  const session = `pi-${randomUUID()}`;
  const call = (toolName: string, input: Record<string, unknown>) => claudeHook(hookInput('PreToolUse', session, { toolName, input }, root) as never, root);
  assert.ok(denied(await call('edit', { path: 'src/a.ts' })));
  assert.ok(denied(await call('write', { path: 'src/a.ts' })));
  await call('bash', { command: 'pnpm exec hk context src --role implementer' });
  assert.equal(await call('edit', { path: 'src/a.ts' }), null);
});

test('codex, cursor and antigravity: a write is denied before hk context and allowed after', async () => {
  const { root } = repo(FLAT);
  const id = randomUUID();
  const codex = (tool_name: string, tool_input: Record<string, unknown>) => agentHook('codex', { hook_event_name: 'PreToolUse', session_id: id, tool_name, tool_input }, root);
  assert.ok(denied(await codex('apply_patch', { command: '*** Update File: src/a.ts\n' })));
  await codex('Bash', { command: 'npx hk context src' });
  assert.equal(await codex('apply_patch', { command: '*** Update File: src/a.ts\n' }), null);

  const cursorId = randomUUID();
  const cursor = (raw: Record<string, unknown>) => agentHook('cursor', { conversation_id: cursorId, workspace_roots: [root], ...raw }, root) as Promise<{ permission: string }>;
  const write = { hook_event_name: 'preToolUse', tool_name: 'Write', tool_input: { path: 'src/a.ts' } };
  assert.equal((await cursor(write)).permission, 'deny');
  await cursor({ hook_event_name: 'beforeShellExecution', command: 'pnpm hk context src' });
  assert.equal((await cursor(write)).permission, 'allow');

  const anti = (toolCall: Record<string, unknown>) => agentHook('antigravity', { hookEventName: 'PreToolUse', conversationId: randomUUID(), workspacePaths: [root], toolCall }, root) as Promise<{ decision: string }>;
  const sameId = randomUUID();
  const antiSame = (toolCall: Record<string, unknown>) => agentHook('antigravity', { hookEventName: 'PreToolUse', conversationId: sameId, workspacePaths: [root], toolCall }, root) as Promise<{ decision: string }>;
  assert.equal((await anti({ name: 'edit_file', args: { Path: `${root}/src/a.ts` } })).decision, 'deny');
  assert.equal((await antiSame({ name: 'write_file', args: { Path: `${root}/src/a.ts` } })).decision, 'deny');
  await antiSame({ name: 'run_command', args: { CommandLine: 'pnpm hk context src' } });
  assert.equal((await antiSame({ name: 'write_file', args: { Path: `${root}/src/a.ts` } })).decision, 'allow');
});
