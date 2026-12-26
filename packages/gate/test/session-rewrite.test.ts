import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { sessionDir } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { agentHook } from '../src/adapters/index.ts';

type Fields = Record<string, unknown>;
type Out = { hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string; updatedInput?: Fields } } | null;

async function setup(agent: string, session: string = randomUUID()) {
  const { root } = repo({ 'src/a.ts': 'export const a = 1;\n' });
  const dir = sessionDir(root, session);
  const call = async (tool_name: string, tool_input: Fields, more: Fields = {}) =>
    ((await agentHook(agent, { hook_event_name: 'PreToolUse', session_id: session, cwd: root, tool_name, tool_input, ...more }, root)) as Out)?.hookSpecificOutput;
  return { root, dir, session, call };
}

test('claude: a Bash call, a new file, a read and a search get a corrected input and no permission', async () => {
  const { root, dir, call } = await setup('claude');
  assert.deepEqual(await call('Bash', { command: 'hk context src', timeout: 5 }), { hookEventName: 'PreToolUse', updatedInput: { command: `cd ${dir} && hk context src`, timeout: 5 } });
  assert.ok(existsSync(dir));
  const cases: [string, Fields, Fields][] = [
    ['Write', { file_path: `${root}/src/new.ts`, content: '' }, { file_path: `${dir}/src/new.ts`, content: '' }],
    ['Read', { file_path: 'src/a.ts', limit: 3 }, { file_path: `${dir}/src/a.ts`, limit: 3 }],
    ['Grep', { pattern: 'a' }, { pattern: 'a', path: dir }],
    ['Grep', { pattern: 'a', path: 'src' }, { pattern: 'a', path: `${dir}/src` }],
    ['Glob', { pattern: '**/*.ts' }, { pattern: '**/*.ts', path: dir }],
    ['Glob', { pattern: `${root}/src/*.ts` }, { pattern: `${dir}/src/*.ts` }],
  ];
  for (const [tool, given, wanted] of cases) assert.deepEqual(await call(tool, given), { hookEventName: 'PreToolUse', updatedInput: wanted }, tool);
  assert.equal(await call('Read', { file_path: `${dir}/src/a.ts` }), undefined);
  assert.equal(await call('Read', { file_path: `${root}/only-main.ts` }), undefined);
  assert.equal(await call('Glob', { pattern: '../*.ts' }), undefined);
});

test('claude: a change to a file that exists is denied with the path to use, because Claude must read that path first', async () => {
  const { root, dir, call } = await setup('claude');
  await call('Bash', { command: 'hk context src' });
  for (const tool of ['Edit', 'Write']) {
    const out = await call(tool, { file_path: `${root}/src/a.ts` });
    assert.deepEqual([out?.permissionDecision, out?.updatedInput], ['deny', undefined], tool);
    assert.ok(out?.permissionDecisionReason?.includes(`Use ${dir}/src/a.ts`), tool);
  }
});

test('claude: the other guards check the corrected call', async () => {
  const { root, dir, call } = await setup('claude');
  const early = await call('Write', { file_path: `${root}/src/new.ts` });
  assert.equal(early?.permissionDecision, 'deny');
  assert.match(early?.permissionDecisionReason ?? '', /context <paths>/);
  assert.equal(early?.updatedInput, undefined);
  await call('Bash', { command: 'hk context src' });
  for (const command of ['git commit -m x', 'false; git commit -m x']) {
    const commit = await call('Bash', { command });
    assert.deepEqual([commit?.permissionDecision, commit?.updatedInput], ['deny', undefined], command);
  }
  const remove = await call('Bash', { command: 'hk approve a.ts' });
  assert.deepEqual([remove?.permissionDecision, remove?.updatedInput], ['ask', { command: `cd ${dir} && hk approve a.ts` }]);
});

test('claude: an unclear command stays denied', async () => {
  const { root, call } = await setup('claude');
  for (const command of [`cat ${root}/src/a.ts`, 'cd /tmp && ls']) assert.equal((await call('Bash', { command }))?.permissionDecision, 'deny', command);
});

test('pi: the call changes only when the extension says that it can', async () => {
  const { dir, call } = await setup('claude', 'pi-1-1');
  assert.equal((await call('Bash', { command: 'ls' }))?.permissionDecision, 'deny');
  assert.equal((await call('Bash', { command: 'ls' }, { rewrites: false }))?.permissionDecision, 'deny');
  assert.deepEqual((await call('Bash', { command: 'ls' }, { rewrites: true }))?.updatedInput, { command: `cd ${dir} && ls` });
  assert.equal(await call('Read', { file_path: 'src/a.ts' }), undefined);
  assert.equal(await call('Grep', { pattern: 'a' }), undefined);
  assert.equal(await call('Read', { file_path: 'only-main.ts' }), undefined);
});

test('codex: a call in the main checkout is denied', async () => {
  const { dir, call } = await setup('codex');
  const shell = await call('Bash', { command: 'ls' });
  assert.deepEqual([shell?.permissionDecision, shell?.updatedInput], ['deny', undefined]);
  assert.ok(shell?.permissionDecisionReason?.includes(`cd ${dir} && <command>`));
  const patch = await call('apply_patch', { command: '*** Update File: src/a.ts\n' });
  assert.deepEqual([patch?.permissionDecision, patch?.updatedInput], ['deny', undefined]);
  assert.ok(patch?.permissionDecisionReason?.includes(`Use ${dir}/src/a.ts`));
});

test('cursor: preToolUse changes the input and beforeShellExecution denies', async () => {
  const { root, dir, session } = await setup('cursor');
  const base = { conversation_id: session, workspace_roots: [root], cwd: root };
  const pre = (tool_name: string, tool_input: Fields) => agentHook('cursor', { ...base, hook_event_name: 'preToolUse', tool_name, tool_input }, root) as Promise<Fields>;
  assert.deepEqual(await pre('Shell', { command: 'hk context src' }), { permission: 'allow', updated_input: { command: `cd ${dir} && hk context src` } });
  assert.deepEqual(await pre('Write', { path: 'src/a.ts', contents: 'x' }), { permission: 'allow', updated_input: { path: `${dir}/src/a.ts`, contents: 'x' } });
  assert.deepEqual(await pre('Shell', { command: 'ls', working_directory: dir }), { permission: 'allow' });
  assert.equal((await pre('Shell', { command: 'git commit -m x' }))['permission'], 'deny');
  assert.equal((await pre('Write', { path: 'harness.json' }))['permission'], 'deny');
  const shell = (command: string) => agentHook('cursor', { ...base, hook_event_name: 'beforeShellExecution', command }, root) as Promise<Fields>;
  assert.equal((await shell('ls'))['permission'], 'deny');
  assert.equal((await shell(`cd ${dir} && ls`))['permission'], 'allow');
  assert.equal((await shell(`cd ${dir} && hk approve a.ts`))['permission'], 'ask');
});

test('antigravity: an edit or a command that names the main checkout is denied', async () => {
  const { root, dir, session } = await setup('antigravity');
  const pre = (name: string, args: Fields) => agentHook('antigravity', { hookEventName: 'PreToolUse', conversationId: session, workspacePaths: [root], toolCall: { name, args } }, root) as Promise<{ decision: string; reason?: string }>;
  const edit = await pre('edit_file', { Path: join(root, 'src/a.ts') });
  assert.equal(edit.decision, 'deny');
  assert.ok(edit.reason?.includes(`Use ${dir}/src/a.ts`));
  assert.equal((await pre('run_command', { CommandLine: `cat ${root}/src/a.ts` })).decision, 'deny');
  assert.equal((await pre('read_file', { Path: join(root, 'src/a.ts') })).decision, 'allow');
});
