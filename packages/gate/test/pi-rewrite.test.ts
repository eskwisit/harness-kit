import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import hkExtension from '../src/pi-extension.ts';

type Fields = Record<string, unknown>;

function setup(output: Fields) {
  const cwd = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  const bin = join(cwd, 'node_modules/.bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'out.json'), JSON.stringify({ hookSpecificOutput: output }));
  writeFileSync(join(bin, 'hk'), '#!/bin/sh\ncat > "$(dirname "$0")/in.json"\ncat "$(dirname "$0")/out.json"\n');
  chmodSync(join(bin, 'hk'), 0o755);
  const handlers = new Map<string, (e: object, ctx: object) => unknown>();
  hkExtension({ on: (name, h) => handlers.set(name, h as (e: object, ctx: object) => unknown) });
  const call = (toolName: string, input: Fields, ui: object = {}) => handlers.get('tool_call')?.({ toolName, input }, { cwd, ui });
  const sent = () => JSON.parse(readFileSync(join(bin, 'in.json'), 'utf8')) as { tool_name: string; rewrites: boolean };
  return { call, sent };
}

test('the pi CLI runs the corrected input: the extension changes it in place and adds no other key', async () => {
  const bash = setup({ updatedInput: { command: 'cd /s && ls', timeout: 3 } });
  const command = { command: 'ls', timeout: 3 };
  assert.equal(await bash.call('bash', command), undefined);
  assert.deepEqual(command, { command: 'cd /s && ls', timeout: 3 });
  assert.equal(bash.sent().rewrites, true);
  const read = setup({ updatedInput: { path: '/s/a.ts', file_path: '/s/a.ts' } });
  const file = { path: 'a.ts' };
  await read.call('read', file);
  assert.deepEqual(file, { path: '/s/a.ts' });
  const grep = setup({ updatedInput: { pattern: 'x', path: '/s' } });
  const search = { pattern: 'x' };
  await grep.call('grep', search);
  assert.deepEqual(search, { pattern: 'x', path: '/s' });
  assert.equal(grep.sent().tool_name, 'Grep');
});

test('the pi CLI asks before it changes an input that needs the user', async () => {
  const { call } = setup({ permissionDecision: 'ask', permissionDecisionReason: 'ask me', updatedInput: { command: 'cd /s && rm x' } });
  const input = { command: 'rm x' };
  assert.deepEqual(await call('bash', input, { confirm: async () => false }), { block: true, reason: 'ask me' });
  assert.deepEqual(input, { command: 'rm x' });
  assert.equal(await call('bash', input, { confirm: async () => true }), undefined);
  assert.deepEqual(input, { command: 'cd /s && rm x' });
});

test('the desktop app gets a denial: the extension tells hk that it cannot change the input', async () => {
  const { call, sent } = setup({ permissionDecision: 'deny', permissionDecisionReason: 'use cd' });
  for (const tool of ['Bash', 'Read', 'Edit', 'Grep', 'Glob']) {
    assert.deepEqual(await call(tool, { command: 'ls' }), { block: true, reason: 'use cd' });
    assert.deepEqual([sent().tool_name, sent().rewrites], [tool, false]);
  }
});
