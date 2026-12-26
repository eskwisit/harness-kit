import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { logAgent, saveBaseline, type CommandContext } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { agentStart } from '../src/agent-hook.ts';
import type { HookInput } from '../src/claude-hook.ts';
import { commands } from '../src/commands.ts';
import { ledgerDir, recordWork } from '../src/write-ledger.ts';

type Repo = ReturnType<typeof repo>;
const BRAIN = 'apps/brain/src/decision_log.py';
const PAGE = 'apps/site/src/page.component.html';

const context = (role: string, ids: object): HookInput => ({ hook_event_name: 'PostToolUse', ...ids, tool_name: 'Bash', tool_input: { command: `cd . && npx hk context apps --role ${role}` } });

function begin(r: Repo, role: string, ids: object): void {
  saveBaseline(r.root, 'HEAD', role);
  recordWork(r.root, context(role, ids));
}

function edit(r: Repo, ids: object, path: string, text = 'x = 1\n'): void {
  r.write({ [path]: text });
  recordWork(r.root, { hook_event_name: 'PostToolUse', ...ids, tool_name: 'Edit', tool_input: { file_path: join(r.root, path) } });
}

async function gate(r: Repo, role: string): Promise<{ code: number; text: string }> {
  const lines: string[] = [];
  const ctx: CommandContext = { cli: 'hk', root: () => r.root, out: (l: string) => void lines.push(l), fail: () => 1 };
  const code = await commands['gate']!([role, '--no-commands'], ctx);
  return { code, text: lines.join('\n') };
}

const ui = { session_id: 's1', agent_id: 'a-ui' };
const dev = { session_id: 's1', agent_id: 'a-dev' };

test('two agents in one checkout: the ui gate leaves out the file that the implementer changed after hk context', async () => {
  const r = repo();
  begin(r, 'ui', ui);
  begin(r, 'implementer', dev);
  edit(r, dev, BRAIN);
  edit(r, ui, PAGE, '<p>a</p>\n');
  const { code, text } = await gate(r, 'ui');
  assert.equal(code, 0, text);
  assert.match(text, /left out 1 file that other agents changed: apps\/brain\/src\/decision_log\.py \(implementer\)/);
});

test('a file that this agent changed outside its scope fails, also when another agent changed it too', async () => {
  const r = repo();
  begin(r, 'ui', ui);
  begin(r, 'implementer', dev);
  edit(r, ui, BRAIN);
  edit(r, dev, BRAIN, 'x = 2\n');
  const { code, text } = await gate(r, 'ui');
  assert.equal(code, 1);
  assert.match(text, /decision_log\.py scope: outside the ticket scope/);
});

test('a file that changed after the write of the other agent has no known owner: a notice, and gate all checks it', async () => {
  const r = repo();
  begin(r, 'ui', ui);
  begin(r, 'implementer', dev);
  edit(r, dev, 'apps/a.ts', 'export const a = 1;\n');
  r.write({ 'apps/a.ts': '// eslint-disable-next-line\nconst a = 2 as any;\n' });
  const { code, text } = await gate(r, 'docs');
  assert.equal(code, 0, text);
  assert.match(text, /notice: 1 file outside the scope of docs has no known owner, not checked here: apps\/a\.ts/);
  const all = await gate(r, 'all');
  assert.equal(all.code, 1);
  assert.match(all.text, /apps\/a\.ts/);
});

test('without another agent that could write the file, an unrecorded change outside the scope fails', async () => {
  const r = repo();
  begin(r, 'ui', ui);
  r.write({ [BRAIN]: 'x = 1\n' });
  const { code, text } = await gate(r, 'ui');
  assert.equal(code, 1);
  assert.match(text, /decision_log\.py scope/);
});

test('the agent log gives the other agents of the checkout, for hosts without tool hooks in subagents', async () => {
  const r = repo();
  const start = (role: string, id: string) => agentStart(r.root, { session_id: 'pi-1-1', tool_name: 'Task', tool_use_id: id, tool_input: { agent: role, task: 'x' } });
  saveBaseline(r.root, 'HEAD', 'ui');
  start('hk-ui', 't-ui');
  start('hk-explorer', 't-ex');
  r.write({ [BRAIN]: 'x = 1\n' });
  assert.equal((await gate(r, 'ui')).code, 1);
  logAgent(r.root, { kind: 'start', id: 'K1', session: 'hk run', by: 'hk run', status: 'running', role: 'implementer', where: '.hk/w1' });
  assert.equal((await gate(r, 'ui')).code, 1);
  logAgent(repo().root, { kind: 'start', id: 'O1', session: 'x', by: 'pi', status: 'running', role: 'implementer' });
  assert.equal((await gate(r, 'ui')).code, 1);
  start('hk-implementer', 't-dev');
  const { code, text } = await gate(r, 'ui');
  assert.equal(code, 0, text);
  assert.match(text, /notice: 1 file outside the scope of ui/);
});

test('an agent that ended before the baseline cannot be the writer', async () => {
  const r = repo();
  const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const base = { id: 'old', session: 's', by: 'pi' };
  logAgent(r.root, { ...base, kind: 'start', status: 'running', role: 'implementer', at: at(20) });
  logAgent(r.root, { ...base, kind: 'end', status: 'done', at: at(10) });
  saveBaseline(r.root, 'HEAD', 'ui');
  r.write({ [BRAIN]: 'x = 1\n' });
  assert.equal((await gate(r, 'ui')).code, 1);
});

test('a protected file without a known owner stays in the role gate', async () => {
  const r = repo();
  begin(r, 'ui', ui);
  begin(r, 'implementer', dev);
  r.write({ 'harness.json': '{ "prefix": "hk" }\n' });
  const { code, text } = await gate(r, 'ui');
  assert.equal(code, 1);
  assert.match(text, /harness\.json/);
});

test('a broken ledger hides no file', async () => {
  const r = repo();
  begin(r, 'ui', ui);
  const dir = ledgerDir(r.root);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dirname(dir), { recursive: true });
  writeFileSync(dir, 'x');
  recordWork(r.root, context('implementer', dev));
  r.write({ [BRAIN]: 'x = 1\n' });
  assert.equal((await gate(r, 'ui')).code, 1);
});

test('gate all ignores a baseline', async () => {
  const r = repo();
  r.write({ 'apps/a.ts': '// eslint-disable-next-line\nconst a = 2 as any;\n' });
  saveBaseline(r.root, 'HEAD', 'all');
  assert.equal((await gate(r, 'all')).code, 1);
});

test('a second hk context of the same role does not hide the files that the role wrote', async () => {
  const r = repo();
  begin(r, 'ui', ui);
  edit(r, ui, BRAIN);
  begin(r, 'ui', ui);
  const { code, text } = await gate(r, 'ui');
  assert.equal(code, 1);
  assert.match(text, /decision_log\.py scope: outside the ticket scope/);
  assert.match(text, /skipped 0 pre-existing changes/);
});

test('an agent that takes a second role does not get the files of its first role', async () => {
  const r = repo();
  begin(r, 'implementer', dev);
  edit(r, dev, BRAIN);
  begin(r, 'ui', dev);
  const { code, text } = await gate(r, 'ui');
  assert.equal(code, 0, text);
  assert.match(text, /skipped 1 pre-existing change /);
});
