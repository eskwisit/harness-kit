import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { baseAllow } from '../src/base-allow.ts';
import { agentPermissions, CLAUDE_SETTINGS, CODEX_RULES, codexRules, CURSOR_CLI, cursorEntries, mergePermissions, shellTiers } from '../src/agent-permissions.ts';
import { AGENTS } from '../src/agent-registry.ts';
import { mergeAgentSettings } from '../src/agent-settings.ts';
import { readOwned } from '../src/owned-settings.ts';
import { load } from '../src/profile.ts';
import { sync } from '../src/sync.ts';
import { repo } from '../src/testing/repo.ts';

const agents = { shell: { allow: ['pnpm add *', 'git status'], deny: ['curl *', 'x * y'] }, push: false, ask: 'destructive' };
const harness = JSON.stringify({ agents });
const settings = mergeAgentSettings(agents as never);

test('the registry names the settings file of each coding agent that has one in the repo', () => {
  const files = Object.keys(agentPermissions(settings, () => null, {}).files).sort();
  assert.deepEqual(AGENTS.flatMap((a) => a.settingsFile ?? []).sort(), files);
  for (const id of ['antigravity', 'pi', 'pi-desktop']) assert.equal(AGENTS.find((a) => a.id === id)?.settingsFile, null, id);
});

test('no settings file when harness.json has no shell rule', () => {
  assert.deepEqual(agentPermissions(mergeAgentSettings(), () => null, {}).files, {});
});

test('Claude Code gets allow, deny and ask entries in .claude/settings.json', () => {
  const claude = JSON.parse(agentPermissions(settings, () => null, {}).files[CLAUDE_SETTINGS] ?? '');
  assert.deepEqual(claude.permissions.allow, ['Bash(pnpm add *)', 'Bash(git status)']);
  assert.ok(claude.permissions.deny.includes('Bash(curl *)') && claude.permissions.deny.includes('Bash(git push *)'));
  assert.ok(claude.permissions.ask.includes('Bash(git reset --hard *)'));
});

test('Cursor gets allow and deny entries only, and skips a pattern with * in the first word', () => {
  const cursor = cursorEntries(shellTiers(mergeAgentSettings({ ...(agents as never), shell: { allow: ['* x'], deny: ['curl *'] } })));
  assert.deepEqual(cursor, { allow: [], deny: ['Shell(curl)', 'Shell(git:push*)', 'Shell(jj:git push*)'], ask: [] });
});

test('Codex gets prefix rules and skips a pattern with * before the last word', () => {
  const text = codexRules(shellTiers(settings)) ?? '';
  assert.match(text, /pattern = \["pnpm", "add"\],\n {4}decision = "allow"/);
  assert.match(text, /pattern = \["git", "push"\],\n {4}decision = "forbidden"/);
  assert.match(text, /pattern = \["jj", "abandon"\],\n {4}decision = "prompt"/);
  assert.doesNotMatch(text, /"x"/);
});

test('mergePermissions keeps the entries of the user and removes the old entries of hk', () => {
  const current = JSON.stringify({ model: 'opus', permissions: { allow: ['Bash(ls)', 'Bash(old)'], defaultMode: 'plan' } });
  const out = JSON.parse(mergePermissions(current, { allow: ['Bash(new)'], deny: [] }, ['Bash(old)']) ?? '');
  assert.deepEqual(out, { model: 'opus', permissions: { allow: ['Bash(ls)', 'Bash(new)'], defaultMode: 'plan' } });
  assert.equal(mergePermissions('{ bad', { allow: ['Bash(new)'] }, []), null);
  assert.equal(mergePermissions(current, {}, []), current);
});

test('sync writes the settings files, records the entries of hk and removes them when harness.json drops them', () => {
  const r = repo({ 'harness.json': harness, [CLAUDE_SETTINGS]: JSON.stringify({ permissions: { allow: ['Bash(ls)'] } }) });
  const stale = sync(load(r.root), false);
  for (const rel of [CLAUDE_SETTINGS, CODEX_RULES, CURSOR_CLI]) assert.ok(stale.includes(rel), rel);
  assert.ok(readOwned(r.root)[CLAUDE_SETTINGS]?.includes('Bash(pnpm add *)'));
  assert.deepEqual(sync(load(r.root), true), []);
  writeFileSync(join(r.root, 'harness.json'), '{}\n');
  sync(load(r.root), false);
  const claude = JSON.parse(readFileSync(join(r.root, CLAUDE_SETTINGS), 'utf8'));
  assert.equal(claude.permissions.allow[0], 'Bash(ls)');
  assert.ok(!claude.permissions.allow.includes('Bash(pnpm add *)'));
  assert.ok(claude.permissions.allow.includes('Bash(git status *)'));
  assert.deepEqual([claude.permissions.deny, claude.permissions.ask], [[], []]);
  assert.doesNotMatch(readFileSync(join(r.root, CODEX_RULES), 'utf8'), /"pnpm", "add"|forbidden/);
  assert.ok(existsSync(join(r.root, CURSOR_CLI)));
  assert.deepEqual(sync(load(r.root), true), []);
});

test('the agents can run hk, the repo commands, the scripts and safe git commands without a question', () => {
  const base = baseAllow({ pm: 'pnpm', commands: { test: 'pnpm nx affected -t test {scope}' } });
  assert.ok(['pnpm exec hk', 'pnpm nx affected -t test', 'pnpm run', 'git diff', 'jj log'].every((p) => base.includes(p)));
  assert.ok(!base.some((p) => /\b(rm|reset|clean|push|checkout)\b/.test(p)));
  const claude = JSON.parse(agentPermissions(mergeAgentSettings(), () => null, {}, base).files[CLAUDE_SETTINGS] ?? '');
  assert.ok(claude.permissions.allow.includes('Bash(pnpm nx affected -t test *)') && claude.permissions.allow.includes('Bash(git diff)'));
  assert.equal(claude.permissions.deny, undefined);
});
