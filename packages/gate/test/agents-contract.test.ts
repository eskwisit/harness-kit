import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { AGENT_PREFIX, AGENTS, roles, subagentPath, sync, syncPi, type AgentEntry } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { agentHook, type RawInput } from '../src/adapters/index.ts';

type Decision = { hookSpecificOutput?: { permissionDecision?: string }; permission?: string; decision?: string };

const COMMANDS_URL = new URL('../src/commands.ts', import.meta.url).href;

const hookId = (agent: AgentEntry): string => agent.hookAdapter ?? 'claude';

const protectedWrites: Record<string, (root: string) => RawInput> = {
  claude: (root) => ({ hook_event_name: 'PreToolUse', session_id: randomUUID(), tool_name: 'Write', tool_input: { file_path: `${root}/harness.json`, content: '{}' } }),
  codex: () => ({ hook_event_name: 'PreToolUse', session_id: randomUUID(), tool_name: 'apply_patch', tool_input: { command: '*** Update File: harness.json\n' } }),
  cursor: (root) => ({ hook_event_name: 'preToolUse', conversation_id: randomUUID(), workspace_roots: [root], tool_name: 'Write', tool_input: { path: 'harness.json' } }),
  antigravity: (root) => ({ hookEventName: 'PreToolUse', conversationId: randomUUID(), workspacePaths: [root], toolCall: { name: 'write_file', args: { Path: `${root}/harness.json` } } }),
};

function protectedWrite(agent: AgentEntry, root: string): RawInput {
  const make = protectedWrites[hookId(agent)];
  assert.ok(make, `no protected write input for the hook of ${agent.id}`);
  return make(root);
}

const sessionStarts: Record<string, (root: string) => RawInput> = {
  claude: () => ({ hook_event_name: 'SessionStart', session_id: randomUUID() }),
  codex: () => ({ hook_event_name: 'SessionStart', session_id: randomUUID() }),
  cursor: (root) => ({ hook_event_name: 'sessionStart', conversation_id: randomUUID(), workspace_roots: [root] }),
  antigravity: (root) => ({ hookEventName: 'SessionStart', conversationId: randomUUID(), workspacePaths: [root] }),
};

const decisionOf = (out: object | null): string | undefined => {
  const d = (out ?? {}) as Decision;
  return d.hookSpecificOutput?.permissionDecision ?? d.permission ?? d.decision;
};

function runHookCommand(agent: AgentEntry, root: string, input: RawInput): { status: number | null; stdout: string; stderr: string } {
  const args = agent.hookAdapter ? ['--agent', agent.hookAdapter] : [];
  const script = [
    `import { commands } from ${JSON.stringify(COMMANDS_URL)};`,
    `const ctx = { cli: 'hk', root: () => process.cwd(), out: (line) => process.stdout.write(line + '\\n'), fail: () => 1 };`,
    `process.exitCode = await commands.hook(${JSON.stringify(args)}, ctx);`,
  ].join('\n');
  const run = spawnSync(process.execPath, ['--conditions=hk-source', '--input-type=module', '-e', script], { cwd: root, input: JSON.stringify(input), encoding: 'utf8' });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

for (const agent of AGENTS) {
  test(`the hook of ${agent.id} denies or asks for a change to a protected file`, async () => {
    const { root } = repo();
    const out = await agentHook(hookId(agent), protectedWrite(agent, root), root);
    assert.ok(['deny', 'ask'].includes(decisionOf(out) ?? ''), `${agent.id}: ${JSON.stringify(out)}`);
  });

  test(`hk sync writes the subagent files of ${agent.id}`, () => {
    const r = repo({ 'pnpm-lock.yaml': '' });
    const profile = r.profile();
    const folder = agent.subagents;
    if (folder?.shared) {
      const dir = mkdtempSync(join(tmpdir(), 'hk-shared-'));
      syncPi(profile, dir);
      for (const role of roles(profile)) assert.ok(existsSync(join(dir, `${AGENT_PREFIX}${role.id}${folder.ext}`)), `${agent.id}: ${role.id}`);
      return;
    }
    const stale = sync(profile, false);
    const files = folder ? roles(profile).map((role) => [subagentPath(folder, role), folder.write(profile, role)] as const) : [];
    for (const [rel, text] of files) {
      assert.ok(stale.includes(rel), rel);
      assert.equal(readFileSync(join(r.root, rel), 'utf8'), text);
    }
    if (agent.hookFile) assert.ok(stale.includes(agent.hookFile), agent.hookFile);
    assert.deepEqual(sync(profile, true), []);
  });

  test(`hk hook for ${agent.id} gives valid output`, () => {
    const { root } = repo();
    const run = runHookCommand(agent, root, protectedWrite(agent, root));
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stderr, '');
    const out = JSON.parse(run.stdout) as object;
    assert.ok(['deny', 'ask'].includes(decisionOf(out) ?? ''), `${agent.id}: ${run.stdout}`);
  });

  test(`the hook of ${agent.id} gives the hk rules at the start of a session`, async () => {
    const { root } = repo();
    const make = sessionStarts[hookId(agent)];
    assert.ok(make, `no session start input for the hook of ${agent.id}`);
    const out = await agentHook(hookId(agent), make(root), root);
    assert.match(JSON.stringify(out), /The rules of hk for this repo:/, agent.id);
  });
}
