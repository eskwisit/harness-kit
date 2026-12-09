import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import hkExtension, { hkBin, hookInput } from '../src/pi-extension.ts';

type Handler = (e: object, ctx: object) => unknown;

const FAKE_HK = `#!/bin/sh
input=$(cat)
case "$input" in
  *PreToolUse*git\\ commit*) echo '{"hookSpecificOutput":{"permissionDecision":"deny","permissionDecisionReason":"use hk commit"}}' ;;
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

function fakePi() {
  const on = new Map<string, Handler>();
  const sent: string[] = [];
  hkExtension({ on: (name, h) => on.set(name, h as Handler), sendUserMessage: (text) => sent.push(text) });
  return { on, sent };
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
