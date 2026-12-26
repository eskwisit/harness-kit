import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { load, sync } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { approve } from '../src/approvals.ts';
import { checkGate } from '../src/gate.ts';
import { claudeHook, MAX_BLOCKS, postTool, preTool, remember, start, stop, type HookState } from '../src/claude-hook.ts';

const bash = (command: string) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });
const decision = (out: object | null) => (out as { hookSpecificOutput?: { permissionDecision?: string } } | null)?.hookSpecificOutput?.permissionDecision;

test('preTool denies a raw commit and a skipped hook, and lets hk commit run', () => {
  const profile = repo().profile();
  assert.equal(decision(preTool(profile, bash('git add a && git commit -m "x"'))), 'deny');
  assert.equal(decision(preTool(profile, bash('git -c user.name=a commit -m x'))), 'deny');
  assert.equal(decision(preTool(profile, bash('git push --no-verify'))), 'deny');
  assert.equal(preTool(profile, bash('pnpm hk commit -m "feat(a): b" -- a.ts')), null);
  assert.equal(preTool(profile, bash('git status && git log -3')), null);
});

test('preTool asks the user before a change to a protected file', () => {
  const r = repo();
  const profile = r.profile();
  const edit = (file_path: string) => ({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path } });
  assert.equal(decision(preTool(profile, edit(`${r.root}/harness.json`))), 'ask');
  assert.equal(preTool(profile, edit(`${r.root}/src/a.ts`)), null);
  assert.equal(preTool(profile, edit('/elsewhere/harness.json')), null);
});

test('postTool gives the gotchas of a folder one time in a session', () => {
  const r = repo();
  const profile = r.profile();
  const state: HookState = { folders: [], blocks: 0 };
  const lines = (paths: string[]) => [`- gotcha for ${paths[0]}`];
  const read = { hook_event_name: 'PostToolUse', session_id: randomUUID(), tool_name: 'Read', tool_input: { file_path: `${r.root}/src/a.ts` } };
  assert.match(postTool(profile, read, state, lines) ?? '', /Gotchas for src:\n- gotcha for src\/a\.ts/);
  assert.equal(postTool(profile, read, state, lines), null);
  assert.equal(postTool(profile, { ...read, tool_name: 'Grep' }, { folders: [], blocks: 0 }, () => ['- x']), null);
});

test('postTool gives the gotchas of the repo files that a Bash command names', () => {
  const r = repo({ 'src/a.ts': '', 'lib/b.ts': '' });
  const session_id = randomUUID();
  const lines = (paths: string[]) => paths.map((p) => `- for ${p}`);
  const bash = (command: string) => ({ hook_event_name: 'PostToolUse', session_id, tool_name: 'Bash', tool_input: { command } });
  const state: HookState = { folders: [], blocks: 0 };
  const out = postTool(r.profile(), bash('cat src/a.ts; sed -n 1p lib/b.ts > /dev/null'), state, lines);
  assert.equal(out, 'Gotchas for src, lib:\n- for src/a.ts\n- for lib/b.ts');
  assert.equal(postTool(r.profile(), bash('cat src/a.ts'), state, lines), null);
  assert.equal(postTool(r.profile(), bash('echo hello -n'), { folders: [], blocks: 0 }, () => ['- x']), null);
});

test('postTool prints a gotcha line one time in a session, also for ancestor gotchas', () => {
  const r = repo({ 'src/a.ts': '', 'lib/b.ts': '' });
  const session_id = randomUUID();
  const read = (f: string) => ({ hook_event_name: 'PostToolUse', session_id, tool_name: 'Read', tool_input: { file_path: `${r.root}/${f}` } });
  const state = { folders: [], blocks: 0 } as HookState;
  const lines = (paths: string[]) => ['- root', ...(paths[0]?.startsWith('lib') ? ['- lib'] : [])];
  assert.equal(postTool(r.profile(), read('src/a.ts'), state, lines), 'Gotchas for src:\n- root');
  assert.equal(postTool(r.profile(), read('lib/b.ts'), state, lines), 'Gotchas for lib:\n- lib');
  assert.equal(postTool(r.profile(), read('src/a.ts'), state, lines), null);
});

test('postTool finds the folder when the agent uses a path through a link to the repo', () => {
  const r = repo();
  const link = join(mkdtempSync(join(tmpdir(), 'hk-link-')), 'repo');
  symlinkSync(r.root, link);
  const tool = (tool_name: string, file_path: string) => ({ hook_event_name: 'PostToolUse', tool_name, tool_input: { file_path } });
  const state: HookState = { folders: [], blocks: 0 };
  assert.match(postTool(r.profile(), tool('Read', `${link}/package.json`), state, () => ['- x']) ?? '', /Gotchas for \./);
  assert.match(postTool(r.profile(), tool('Write', `${link}/src/new/b.ts`), state, () => ['- y']) ?? '', /Gotchas for src\/new/);
});

test('stop sends the agent back on findings, at most MAX_BLOCKS times', () => {
  const state: HookState = { folders: [], blocks: 0 };
  assert.equal(stop(state, () => ''), null);
  for (let i = 0; i < MAX_BLOCKS; i++) assert.equal((stop(state, () => 'a.ts comments: no') as { decision: string }).decision, 'block');
  assert.equal(stop(state, () => 'a.ts comments: no'), null);
});

test('stop gives new messages when the checks are clean, and keeps them when there are findings', () => {
  let read = 0;
  const mail = () => (read++, '- api: the route is ready');
  assert.equal((stop({ folders: [], blocks: 0 }, () => 'a.ts comments: no', mail) as { reason: string }).reason.includes('hk checks'), true);
  assert.equal(read, 0);
  assert.match((stop({ folders: [], blocks: 0 }, () => '', mail) as { reason: string }).reason, /api: the route/);
  assert.equal(stop({ folders: [], blocks: 0 }, () => '', () => ''), null);
});

test('remember keeps the changes from before the session, the approved files and the hk sync files', () => {
  const r = repo();
  const profile = r.profile();
  const state: HookState = { folders: [], blocks: 0 };
  const post = (tool_name: string, tool_input: Record<string, unknown>) => ({ hook_event_name: 'PostToolUse', tool_name, tool_input });
  remember(profile, { hook_event_name: 'SessionStart' }, state, () => ['X.md']);
  remember(profile, { hook_event_name: 'UserPromptSubmit' }, state, () => ['X.md']);
  assert.equal(state.known, undefined);
  remember(profile, { hook_event_name: 'PreToolUse', tool_name: 'Bash' }, state, () => ['CLAUDE.md']);
  remember(profile, post('Bash', { command: 'cat AGENTS.md' }), state, () => ['AGENTS.md']);
  assert.deepEqual(state.known, ['CLAUDE.md']);
  remember(profile, post('Edit', { file_path: `${r.root}/harness.json` }), state, () => []);
  remember(profile, post('Edit', { file_path: `${r.root}/src/a.ts` }), state, () => []);
  remember(profile, post('Bash', { command: 'pnpm hk sync' }), state, () => ['AGENTS.md']);
  assert.deepEqual(state.known, ['CLAUDE.md', 'harness.json', 'AGENTS.md']);
});

test('the Stop hook accepts the protected files from before the session and blocks a new change', async () => {
  const r = repo();
  const session = `t-${process.pid}-${Date.now()}`;
  const hook = (input: object) => claudeHook({ session_id: session, ...input }, r.root);
  r.write({ 'CLAUDE.md': '# x\n' });
  await hook({ hook_event_name: 'UserPromptSubmit' });
  assert.equal(await hook({ hook_event_name: 'Stop' }), null);
  r.write({ 'AGENTS.md': '# y\n' });
  assert.match((await hook({ hook_event_name: 'Stop' }) as { reason: string }).reason, /AGENTS\.md protected/);
  await hook({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: `${r.root}/AGENTS.md` } });
  assert.equal(await hook({ hook_event_name: 'Stop' }), null);
});

test('the hook takes the protected baseline at the first change tool, not at the start of the session or at a read', async () => {
  const r = repo({ 'harness.json': '{"worktrees":{"sessions":false}}\n' });
  const session = `b-${process.pid}-${Date.now()}`;
  const hook = (input: object) => claudeHook({ session_id: session, ...input }, r.root);
  await hook({ hook_event_name: 'SessionStart' });
  r.write({ 'CLAUDE.md': '# user\n' });
  await hook({ hook_event_name: 'UserPromptSubmit' });
  await hook({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: `${r.root}/a.ts` } });
  await hook({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } });
  r.write({ 'harness.json': '{ "a": 1 }\n' });
  const out = (await hook({ hook_event_name: 'Stop' })) as { reason: string };
  assert.match(out.reason, /harness\.json protected/);
  assert.doesNotMatch(out.reason, /CLAUDE\.md/);
});

test('SessionStart writes the hk files and gives the hk rules, and the Stop checks accept the files', async () => {
  const r = repo();
  const hook = (input: object) => claudeHook({ session_id: `start-${Date.now()}`, ...input }, r.root) as Promise<{ hookSpecificOutput: { additionalContext: string } }>;
  const session = { session_id: `start-${Date.now()}` };
  const out = (await claudeHook({ ...session, hook_event_name: 'SessionStart' }, r.root)) as { hookSpecificOutput: { additionalContext: string } };
  assert.match(out.hookSpecificOutput.additionalContext, /hk wrote AGENTS\.md, CLAUDE\.md, \.claude\/agents\/hk-explorer\.md/);
  assert.match(out.hookSpecificOutput.additionalContext, /The rules of hk for this repo:\n- Before you change files/);
  assert.equal(await claudeHook({ ...session, hook_event_name: 'Stop' }, r.root), null);
  const again = (await hook({ hook_event_name: 'SessionStart' })).hookSpecificOutput.additionalContext;
  assert.match(again, /^The rules of hk for this repo:\n/);
  assert.doesNotMatch(again, /hk wrote/);
});

test('start does not make a .jj folder', () => {
  const r = repo();
  start(r.profile(), []);
  assert.equal(existsSync(join(r.root, '.jj')), false);
});

test('start writes the models that the agent found into harness.json, and the gate accepts this change of hk', () => {
  const r = repo({ 'harness.json': '{}\n' });
  const out = start(r.profile(), [{ discover: () => ({ models: { large: ['anthropic/big-1'] } }) }]);
  assert.match(out, /hk wrote harness\.json, /);
  assert.match(readFileSync(join(r.root, 'harness.json'), 'utf8'), /"large": \[\n\s+"anthropic\/big-1"\n\s+\]/);
  assert.match(readFileSync(join(r.root, '.claude/agents/hk-implementer.md'), 'utf8'), /model: big-1\n/);
  assert.equal(checkGate(r.profile(), { role: 'all', base: 'HEAD', commands: false }).steps[0]?.out ?? '', '');
});

test('preTool asks the user before hk approve, and the gate accepts an approved file until it changes', () => {
  const r = repo({ 'harness.json': '{}\n' });
  const profile = r.profile();
  const failed = () => checkGate(profile, { role: 'all', base: 'HEAD', commands: false }).steps[0]?.out ?? '';
  assert.equal(decision(preTool(profile, bash('pnpm hk approve harness.json'))), 'ask');
  writeFileSync(join(r.root, 'harness.json'), '{ "a": 1 }\n');
  assert.match(failed(), /harness\.json protected: .*Run: hk approve harness\.json\. hk then asks the user in this session/);
  approve(r.root, ['harness.json']);
  assert.equal(failed(), '');
  writeFileSync(join(r.root, 'harness.json'), '{ "a": 2 }\n');
  assert.match(failed(), /harness\.json protected/);
});

test('claudeHook uses the PI-Desktop settings of the user, and the files that hk writes into the repo stay without them', async () => {
  const r = repo();
  const file = join(r.root, 'user.json');
  writeFileSync(file, JSON.stringify({ shellDeny: 'echo hk-user *' }));
  process.env['HK_USER_SETTINGS'] = file;
  try {
    assert.equal(decision(await claudeHook(bash('echo hk-user one'), r.root)), 'deny');
    assert.match(JSON.stringify(await claudeHook({ hook_event_name: 'SessionStart' }, r.root)), /Do not run these commands: `echo hk-user \*`/);
    assert.deepEqual(sync(load(r.root), true), []);
  } finally {
    process.env['HK_USER_SETTINGS'] = 'none';
  }
});

test('PostToolUse gives the findings of the changed file to the agent, so that the Stop hook has nothing to send back', async () => {
  const r = repo();
  const hook = (input: object) => claudeHook({ session_id: `edit-${process.pid}-${Date.now()}`, ...input }, r.root) as Promise<{ hookSpecificOutput?: { additionalContext: string } } | null>;
  r.write({ 'src/a.ts': 'export const a = 1; // a comment\n', 'src/b.ts': 'export const b = 1; // b comment\n' });
  const text = (await hook({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: `${r.root}/src/a.ts` } }))?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(text, /The hk checks found problems in the files that you changed[^\n]*\nsrc\/a\.ts:1/);
  assert.doesNotMatch(text, /src\/b\.ts/);
  r.write({ 'src/a.ts': '/** The start value of the counter. */\nexport const a = 1;\n' });
  const clean = (await hook({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: `${r.root}/src/a.ts` } }))?.hookSpecificOutput?.additionalContext ?? '';
  assert.doesNotMatch(clean, /found problems/);
});
