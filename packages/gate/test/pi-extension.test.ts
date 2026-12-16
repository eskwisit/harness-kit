import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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

function broken(script: string, harness = true): string {
  const cwd = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  if (harness) writeFileSync(join(cwd, 'harness.json'), '{}');
  mkdirSync(join(cwd, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(cwd, 'node_modules/.bin/hk'), script);
  chmodSync(join(cwd, 'node_modules/.bin/hk'), 0o755);
  return cwd;
}

async function warnings(cwd: string): Promise<{ notes: string[]; decision: unknown }> {
  const { on } = fakePi();
  const notes: string[] = [];
  const ctx = { cwd, ui: { notify: (t: string, level: string) => notes.push(`${level}:${t}`) } };
  await on.get('session_start')?.({}, ctx);
  const call = { toolName: 'bash', input: { command: 'ls' } };
  const decision = await on.get('tool_call')?.(call, ctx);
  await on.get('tool_call')?.(call, ctx);
  await on.get('tool_result')?.({ ...call, content: [] }, ctx);
  return { notes, decision };
}

test('the extension warns once and allows the tool call when hk is missing', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  writeFileSync(join(cwd, 'harness.json'), '{}');
  const { notes, decision } = await warnings(cwd);
  assert.equal(decision, undefined);
  assert.equal(notes.length, 1);
  assert.match(notes[0] ?? '', /^warning:hk is not installed.*npm install/);
});

test('the extension warns once and allows the tool call when hk crashes or prints no JSON', async () => {
  const crash = await warnings(broken('#!/bin/sh\necho "Error [ERR_MODULE_NOT_FOUND]: x" >&2\nexit 1\n'));
  assert.equal(crash.decision, undefined);
  assert.equal(crash.notes.length, 1);
  assert.match(crash.notes[0] ?? '', /^warning:hk hook failed: Error \[ERR_MODULE_NOT_FOUND\]/);
  const text = await warnings(broken('#!/bin/sh\ncat >/dev/null\necho oops\n'));
  assert.equal(text.decision, undefined);
  assert.equal(text.notes.length, 1);
  assert.match(text.notes[0] ?? '', /not JSON: oops/);
});

test('the extension stays quiet in a project without hk', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  const { notes } = await warnings(cwd);
  assert.deepEqual(notes, []);
});

function setEnv(key: string, value: string | undefined): void {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

const SESSION_VARS = ['HK_SESSION', 'HK_PARENT_SESSION', 'HK_PARENT_PID'];

async function withSession(env: Record<string, string | undefined>, run: () => Promise<void>): Promise<void> {
  const saved = SESSION_VARS.map((k) => [k, process.env[k]] as const);
  for (const k of SESSION_VARS) setEnv(k, undefined);
  for (const [k, v] of Object.entries(env)) setEnv(k, v);
  try {
    await run();
  } finally {
    for (const [k, v] of saved) setEnv(k, v);
  }
}

const SEEN = `#!/bin/sh\ncat >> "$(dirname "$0")/seen"\n`;

function seenEvents(cwd: string): string {
  const file = join(cwd, 'node_modules/.bin/seen');
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

const CALL = { toolName: 'bash', input: { command: 'ls' } };

test('the extension exports its own session for its children and keeps HK_SESSION', async () => {
  const cwd = broken(SEEN);
  await withSession({}, async () => {
    const { on } = fakePi();
    const id = process.env['HK_SESSION'] ?? '';
    assert.match(id, new RegExp(`^pi-${process.pid}-`));
    assert.equal(process.env['HK_PARENT_SESSION'], id);
    assert.equal(process.env['HK_PARENT_PID'], String(process.pid));
    await on.get('tool_call')?.(CALL, { cwd });
    assert.match(seenEvents(cwd), new RegExp(`"session_id":"${id}"`));
    await on.get('session_start')?.({}, { cwd });
    assert.notEqual(process.env['HK_SESSION'], id);
    assert.equal(process.env['HK_PARENT_SESSION'], process.env['HK_SESSION']);
  });
});

test('a direct child of the parent shares its session and only runs the guard', async () => {
  const cwd = broken(SEEN);
  await withSession({ HK_SESSION: 'parent-1', HK_PARENT_SESSION: 'parent-1', HK_PARENT_PID: String(process.ppid) }, async () => {
    const { on } = fakePi();
    await on.get('session_start')?.({}, { cwd });
    await on.get('session_start')?.({}, { cwd });
    await on.get('before_agent_start')?.({ systemPrompt: 'p' }, { cwd });
    await on.get('tool_call')?.(CALL, { cwd });
    await on.get('tool_result')?.({ ...CALL, content: [] }, { cwd });
    await on.get('agent_end')?.({}, { cwd });
    await on.get('session_shutdown')?.({}, { cwd });
    assert.equal(process.env['HK_SESSION'], 'parent-1');
    const seen = seenEvents(cwd);
    assert.match(seen, /"session_id":"parent-1"/);
    assert.match(seen, /"hook_event_name":"PreToolUse"/);
    assert.doesNotMatch(seen, /"hook_event_name":"(SessionStart|UserPromptSubmit|PostToolUse|Stop|SessionEnd)"/);
  });
});

test('a process that only inherits the variables gets its own session', async () => {
  const cwd = broken(SEEN);
  const cases = [
    { HK_SESSION: 'user-1' },
    { HK_SESSION: 'user-1', HK_PARENT_SESSION: 'user-1', HK_PARENT_PID: String(process.ppid + 100_000) },
    { HK_SESSION: 'user-1', HK_PARENT_SESSION: 'user-1', HK_PARENT_PID: String(process.pid) },
  ];
  for (const env of cases) {
    await withSession(env, async () => {
      const { on } = fakePi();
      await on.get('agent_end')?.({}, { cwd });
      assert.match(process.env['HK_SESSION'] ?? '', new RegExp(`^pi-${process.pid}-`));
    });
  }
  assert.match(seenEvents(cwd), /"hook_event_name":"Stop"/);
  assert.doesNotMatch(seenEvents(cwd), /"session_id":"user-1"/);
});

test('the extension does not warn when hk writes to stderr and exits 0 without output', async () => {
  const quiet = await warnings(broken('#!/bin/sh\ncat >/dev/null\necho "(node:1) ExperimentalWarning" >&2\nexit 0\n'));
  assert.deepEqual(quiet.notes, []);
});
