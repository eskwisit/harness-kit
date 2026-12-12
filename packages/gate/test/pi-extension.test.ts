import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import hkExtension, { hkBin, hookInput } from '../src/pi-extension.ts';

type Handler = (e: object, ctx: object) => unknown;

const FAKE_HK = `#!/bin/sh
[ "$1" = rules ] && { echo '- rule one'; exit 0; }
input=$(cat)
case "$input" in
  *SessionStart*) echo '{"hookSpecificOutput":{"additionalContext":"news and rules"}}' ;;
  *PreToolUse*Task*) echo '{"systemMessage":"▶ c1 explorer running"}' ;;
  *PreToolUse*git\\ commit*) echo '{"hookSpecificOutput":{"permissionDecision":"deny","permissionDecisionReason":"use hk commit"}}' ;;
  *PreToolUse*touch\\ protected*) echo '{"hookSpecificOutput":{"permissionDecision":"ask","permissionDecisionReason":"ask me"}}' ;;
  *PostToolUse*) echo '{"hookSpecificOutput":{"additionalContext":"Gotchas for src"}}' ;;
  *Stop*) echo '{"decision":"block","reason":"fix lint"}' ;;
esac
`;

function project(withHk: boolean): string {
  const root = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  if (!withHk) return root;
  mkdirSync(join(root, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(root, 'node_modules/.bin/hk'), FAKE_HK);
  chmodSync(join(root, 'node_modules/.bin/hk'), 0o755);
  return root;
}

function fakePi(custom = false) {
  const on = new Map<string, Handler>();
  const sent: string[] = [];
  const shown: { customType: string; content: string; display: boolean }[] = [];
  const sendMessage = (message: { customType: string; content: string; display: boolean }) => void shown.push(message);
  hkExtension({ on: (name, h) => on.set(name, h as Handler), sendUserMessage: (text) => sent.push(text), ...(custom ? { sendMessage } : {}) });
  return { on, sent, shown };
}

test('hookInput maps the tool names and the path of the desktop tools', () => {
  const input = hookInput('PreToolUse', 's', { toolName: 'edit', input: { path: 'a.ts' } });
  assert.deepEqual(input, { hook_event_name: 'PreToolUse', session_id: 's', tool_name: 'Edit', tool_input: { path: 'a.ts', file_path: 'a.ts' } });
});

test('the extension does nothing in a project without hk', async () => {
  const cwd = project(false);
  assert.equal(hkBin(cwd), null);
  const { on } = fakePi();
  assert.equal(await on.get('tool_call')?.({ toolName: 'Bash', input: { command: 'git commit -m x' } }, { cwd }), undefined);
});

test('the extension blocks a raw commit, adds gotchas and sends the findings at the end of a turn', async () => {
  const cwd = project(true);
  const { on, sent } = fakePi();
  assert.deepEqual(await on.get('tool_call')?.({ toolName: 'Bash', input: { command: 'git commit -m x' } }, { cwd }), { block: true, reason: 'use hk commit' });
  assert.equal(await on.get('tool_call')?.({ toolName: 'Bash', input: { command: 'ls' } }, { cwd }), undefined);
  const result = (await on.get('tool_result')?.({ toolName: 'read', input: { path: 'src/a.ts' }, content: [{ type: 'text', text: 'x' }] }, { cwd })) as { content: { text: string }[] };
  assert.equal(result.content.at(-1)?.text, 'Gotchas for src');
  await on.get('agent_end')?.({}, { cwd });
  assert.deepEqual(sent, ['fix lint']);
});

test('the extension sends the findings as an hk message, not as a user message', async () => {
  const cwd = project(true);
  const { on, sent, shown } = fakePi(true);
  await on.get('agent_end')?.({}, { cwd });
  assert.deepEqual(sent, []);
  assert.deepEqual(shown, [{ customType: 'hk', content: 'fix lint', display: false }]);
  assert.equal(await on.get('before_agent_start')?.({ messageType: 'custom', systemPrompt: 'p' }, { cwd }), undefined);
});

test('the extension gives the session context in the first turn and the hk rules in each next turn', async () => {
  const cwd = project(true);
  const { on } = fakePi(true);
  await on.get('session_start')?.({}, { cwd });
  const turn = async (e: object = {}) => ((await on.get('before_agent_start')?.({ systemPrompt: 'p', ...e }, { cwd })) as { systemPrompt: string }).systemPrompt;
  assert.equal(await turn(), 'p\n\nnews and rules');
  assert.equal(await turn(), 'p\n\n- rule one');
  assert.equal(await turn({ messageType: 'custom' }), 'p\n\n- rule one');
});

test('hookInput gives the tool call id and the result text, and the extension shows the agent line', async () => {
  const input = hookInput('PostToolUse', 's', { toolName: 'subagent', toolCallId: 'c1', input: {}, content: [{ type: 'text', text: 'ok' }] });
  assert.deepEqual(input, { hook_event_name: 'PostToolUse', session_id: 's', tool_name: 'Task', tool_input: {}, tool_use_id: 'c1', tool_response: 'ok' });
  const cwd = project(true);
  const { on } = fakePi();
  const notes: string[] = [];
  await on.get('tool_call')?.({ toolName: 'subagent', toolCallId: 'c1', input: {} }, { cwd, ui: { notify: (t: string) => notes.push(t) } });
  assert.deepEqual(notes, ['▶ c1 explorer running']);
});

test('the extension stays up when hk exits before it reads the input', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  mkdirSync(join(cwd, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(cwd, 'node_modules/.bin/hk'), '#!/bin/sh\nexit 0\n');
  chmodSync(join(cwd, 'node_modules/.bin/hk'), 0o755);
  const { on } = fakePi();
  const errors: unknown[] = [];
  const record = (e: unknown) => void errors.push(e);
  process.on('uncaughtException', record);
  const input = { command: 'x'.repeat(1 << 20) };
  await Promise.all(Array.from({ length: 10 }, (_, i) => on.get('tool_call')?.({ toolName: 'bash', toolCallId: `c${i}`, input }, { cwd, ui: { notify: () => undefined } })));
  await new Promise((wait) => setTimeout(wait, 100));
  process.off('uncaughtException', record);
  assert.deepEqual(errors, []);
});

test('the extension asks with a select card and falls back to confirm', async () => {
  const cwd = project(true);
  const { on } = fakePi();
  const call = { toolName: 'bash', input: { command: 'touch protected' } };
  const titles: string[] = [];
  const pick = (answer: string | undefined) => ({ cwd, ui: { select: async (t: string, o: string[]) => (titles.push(t, ...o), answer) } });
  assert.equal(await on.get('tool_call')?.(call, pick('Yes')), undefined);
  assert.deepEqual(await on.get('tool_call')?.(call, pick('No')), { block: true, reason: 'ask me' });
  assert.deepEqual(await on.get('tool_call')?.(call, pick(undefined)), { block: true, reason: 'ask me' });
  assert.deepEqual(titles.slice(0, 3), ['ask me', 'Yes', 'No']);
  assert.equal(await on.get('tool_call')?.(call, { cwd, ui: { confirm: async () => true } }), undefined);
  assert.deepEqual(await on.get('tool_call')?.(call, { cwd, ui: { confirm: async () => false } }), { block: true, reason: 'ask me' });
});
