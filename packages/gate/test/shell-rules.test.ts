import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { AGENTS, DEFAULT_AGENTS, type AgentEntry, type AgentSettings } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { agentHook, type RawInput } from '../src/adapters/index.ts';
import { hookInput } from '../src/pi-extension.ts';
import { shellDecision } from '../src/shell-rules.ts';
import { commandKey, grant } from '../src/approvals.ts';

const withAgents = (a: Partial<AgentSettings>) => repo().profile({ agents: { ...DEFAULT_AGENTS, ...a } });
const d = (a: Partial<AgentSettings>, cmd: string) => shellDecision(withAgents(a), cmd).decision;

test('shellDecision blocks a denied command in any part of the command', () => {
  const shell = { allow: [], deny: ['curl *', 'npm publish*'] };
  assert.equal(d({ shell }, 'ls && curl https://x'), 'deny');
  assert.equal(d({ shell }, 'npm publish --tag next'), 'deny');
  assert.equal(d({ shell }, 'ls -la'), 'allow');
});

test('shellDecision asks the user before a command outside the allow list, and lets hk run', () => {
  const shell = { allow: ['git status', 'pnpm nx *'], deny: [] };
  assert.equal(d({ shell }, 'git status && pnpm nx run core:test'), 'allow');
  assert.equal(d({ shell }, 'pnpm hk gate implementer'), 'allow');
  assert.equal(d({ shell }, 'pnpm exec hk gate implementer'), 'allow');
  assert.equal(d({ shell }, 'git status | cat'), 'ask');
});

test('shellDecision blocks a push when push is false', () => {
  assert.equal(d({ push: false }, 'git push origin main'), 'deny');
  assert.equal(d({}, 'git push origin main'), 'allow');
});

test('shellDecision asks the user before hk commit when commit is false', () => {
  assert.equal(d({ commit: false }, 'pnpm hk commit -m "feat(a): b" -- a.ts'), 'ask');
  assert.equal(d({}, 'pnpm hk commit -m "feat(a): b" -- a.ts'), 'allow');
  assert.equal(d({ commit: false }, 'git commit -m x'), 'deny');
});

test('shellDecision asks the user before a command that removes data with ask: destructive', () => {
  for (const cmd of ['rm -rf dist', 'git reset --hard HEAD', 'git clean -fd', 'git push -f', 'git checkout -- a.ts']) {
    assert.equal(d({ ask: 'destructive' }, cmd), 'ask', cmd);
    assert.equal(d({}, cmd), 'allow', cmd);
  }
  assert.equal(d({ ask: 'destructive' }, 'rm a.txt'), 'allow');
});

const denyRepo = () => repo({ 'harness.json': JSON.stringify({ agents: { shell: { allow: [], deny: ['curl *'] } } }) });

const shellCalls: Record<string, (root: string) => RawInput> = {
  claude: () => ({ hook_event_name: 'PreToolUse', session_id: randomUUID(), tool_name: 'Bash', tool_input: { command: 'curl https://x' } }),
  codex: () => ({ hook_event_name: 'PreToolUse', session_id: randomUUID(), tool_name: 'Bash', tool_input: { command: 'curl https://x' } }),
  cursor: (root) => ({ hook_event_name: 'beforeShellExecution', conversation_id: randomUUID(), workspace_roots: [root], command: 'curl https://x' }),
  antigravity: (root) => ({ hookEventName: 'PreToolUse', conversationId: randomUUID(), workspacePaths: [root], toolCall: { name: 'run_command', args: { CommandLine: 'curl https://x' } } }),
};

const decisionOf = (out: object | null): string | undefined => {
  const o = (out ?? {}) as { hookSpecificOutput?: { permissionDecision?: string }; permission?: string; decision?: string };
  return o.hookSpecificOutput?.permissionDecision ?? o.permission ?? o.decision;
};

for (const agent of AGENTS) {
  test(`the hook of ${agent.id} blocks a command that harness.json denies`, async () => {
    const { root } = denyRepo();
    const id = (agent as AgentEntry).hookAdapter ?? 'claude';
    const make = shellCalls[id];
    assert.ok(make, `no shell input for the hook of ${agent.id}`);
    const out = await agentHook(id, make(root), root);
    assert.ok(['deny', 'block'].includes(decisionOf(out) ?? ''), `${agent.id}: ${JSON.stringify(out)}`);
  });
}

test('the pi extension sends a bash call to the hook as a Bash call', () => {
  const input = hookInput('PreToolUse', 's', { toolName: 'bash', input: { command: 'curl https://x' } });
  assert.deepEqual([input.tool_name, input.tool_input?.['command']], ['Bash', 'curl https://x']);
});

test('codex runs a command outside the allow list one time after hk approve --command', async () => {
  const { root } = repo({ 'harness.json': JSON.stringify({ agents: { shell: { allow: ['ls'], deny: [] } } }) });
  const call = () => ({ hook_event_name: 'PreToolUse', session_id: randomUUID(), tool_name: 'Bash', tool_input: { command: 'make x' } });
  assert.equal(decisionOf(await agentHook('codex', call(), root)), 'deny');
  grant(root, [commandKey('make x')]);
  assert.equal(await agentHook('codex', call(), root), null);
  assert.equal(decisionOf(await agentHook('codex', call(), root)), 'deny');
});

test('shellDecision asks the user before hk ticket ok starts draft tickets', () => {
  assert.equal(d({}, 'pnpm hk ticket ok'), 'ask');
  assert.equal(d({}, 'pnpm hk ticket ok T1 T2'), 'ask');
  assert.equal(d({}, "pnpm hk ticket 'ok'"), 'ask');
  assert.equal(d({}, 'pnpm hk ticket list'), 'allow');
  assert.equal(d({}, 'pnpm hk ticket ls'), 'allow');
  assert.equal(d({}, 'node_modules/.bin/hk ticket ok'), 'ask');
  assert.equal(d({}, './node_modules/.bin/hk ticket list'), 'allow');
  assert.equal(d({}, 'node_modules/.bin/hk commit -m "feat(a): b" -- a.ts'), 'allow');
});

test('shellDecision blocks the real commit subcommands and --no-verify', () => {
  const blocked = [
    'git commit -m x',
    'git -C sub commit -m x',
    'git -c commit.gpgsign=false commit -m x',
    'git --git-dir=.git commit',
    'ls && git commit -am x',
    'FOO=1 git commit',
    'bash -c "git commit -m x"',
    'git push --no-verify',
  ];
  for (const cmd of blocked) assert.equal(d({}, cmd), 'deny', cmd);
});

test('shellDecision allows a commit word in the arguments', () => {
  const allowed = [
    'git config --get commit.gpgsign',
    'git config --bool --get commit.gpgsign',
    'git log --format=%H commit',
    'git show abc123 -- src/commit/a.ts',
    'git log --oneline src/commit.ts',
    'grep commit file',
    'git status && grep -rn "git commit" docs',
  ];
  for (const cmd of allowed) assert.equal(d({}, cmd), 'allow', cmd);
});
