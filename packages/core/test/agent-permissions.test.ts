import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { baseAllow } from '../src/base-allow.ts';
import { agentPermissions, CLAUDE_SETTINGS, claudeEntries, CODEX_RULES, codexRules, CURSOR_CLI, cursorEntries, HK_STARTS, mergePermissions, shellTiers } from '../src/agent-permissions.ts';
import { AGENTS } from '../src/agent-registry.ts';
import { DEFAULT_AGENTS, mergeAgentSettings } from '../src/agent-settings.ts';
import * as core from '../src/index.ts';
import { readOwned } from '../src/owned-settings.ts';
import { load } from '../src/profile.ts';
import { sync } from '../src/sync.ts';
import { repo } from '../src/testing/repo.ts';

const agents = { shell: { allow: ['pnpm add *', 'git status'], deny: ['curl *', 'x * y'] }, push: false, ask: 'destructive' };
const harness = JSON.stringify({ agents });
const settings = mergeAgentSettings(agents as never);
const HK_ALLOW = ['node_modules/.bin/hk', 'node_modules/.bin/hk *', './node_modules/.bin/hk', './node_modules/.bin/hk *', 'pnpm hk', 'pnpm hk *', 'pnpm exec hk', 'pnpm exec hk *', 'npx hk', 'npx hk *', 'hk', 'hk *'];
const HK_BASH = HK_ALLOW.map((p) => `Bash(${p})`);
const HK_APPROVE = ['node_modules/.bin/hk approve', './node_modules/.bin/hk approve', 'pnpm hk approve', 'pnpm exec hk approve', 'npx hk approve', 'hk approve'];
const HK_ASK_BASH = HK_APPROVE.flatMap((p) => [`Bash(${p})`, `Bash(${p} *)`]);
const codexRule = (words: string[], decision: string) => `pattern = ${JSON.stringify(words).replace(/","/g, '", "')},\n    decision = "${decision}"`;

test('HK_STARTS names the starts of an hk command, and the core index exports it', () => {
  assert.deepEqual(HK_STARTS, ['node_modules/.bin/hk', './node_modules/.bin/hk', 'pnpm hk', 'pnpm exec hk', 'npx hk', 'hk']);
  assert.equal(core.HK_STARTS, HK_STARTS);
});

test('shellTiers allows the hk commands after the allow rules of harness.json, without duplicates', () => {
  assert.deepEqual(shellTiers(DEFAULT_AGENTS).allow, HK_ALLOW);
  assert.deepEqual(shellTiers(settings).allow, ['pnpm add *', 'git status', ...HK_ALLOW]);
  const dup = mergeAgentSettings({ shell: { allow: ['hk *', 'git status', 'pnpm hk'], deny: [] } });
  assert.deepEqual(shellTiers(dup).allow, ['hk *', 'git status', 'pnpm hk', 'node_modules/.bin/hk', 'node_modules/.bin/hk *', './node_modules/.bin/hk', './node_modules/.bin/hk *', 'pnpm hk *', 'pnpm exec hk', 'pnpm exec hk *', 'npx hk', 'npx hk *', 'hk']);
  assert.deepEqual(DEFAULT_AGENTS.shell.allow, []);
});

test('shellTiers asks before hk approve, before the destructive starts', () => {
  assert.deepEqual(shellTiers(DEFAULT_AGENTS).askStarts, HK_APPROVE);
  const ask = shellTiers(settings).askStarts;
  assert.deepEqual(ask.slice(0, HK_APPROVE.length), HK_APPROVE);
  assert.ok(ask.includes('git reset --hard') && !ask.some((a) => a.startsWith('jj')));
});

test('claudeEntries allows each hk command start and asks before hk approve, with and without arguments', () => {
  assert.deepEqual(claudeEntries(shellTiers(DEFAULT_AGENTS)), { allow: HK_BASH, deny: [], ask: HK_ASK_BASH });
});

test('the registry names the settings file of each coding agent that has one in the repo', () => {
  const files = Object.keys(agentPermissions(settings, () => null, {}).files).sort();
  assert.deepEqual(AGENTS.flatMap((a) => a.settingsFile ?? []).sort(), files);
  for (const id of ['antigravity', 'pi', 'pi-desktop']) assert.equal(AGENTS.find((a) => a.id === id)?.settingsFile, null, id);
});

test('the default settings give the hk rules to Claude Code, Cursor and Codex', () => {
  const out = agentPermissions(DEFAULT_AGENTS, () => null, {});
  assert.deepEqual(Object.keys(out.files).sort(), [CLAUDE_SETTINGS, CODEX_RULES, CURSOR_CLI].sort());
  assert.deepEqual(JSON.parse(out.files[CLAUDE_SETTINGS] ?? '').permissions, { allow: HK_BASH, ask: HK_ASK_BASH });
  const cursor = JSON.parse(out.files[CURSOR_CLI] ?? '').permissions;
  for (const e of ['Shell(hk)', 'Shell(pnpm:hk *)', 'Shell(pnpm:exec hk *)']) assert.ok(cursor.allow.includes(e), e);
  const codex = out.files[CODEX_RULES] ?? '';
  for (const words of [['pnpm', 'hk'], ['pnpm', 'exec', 'hk'], ['hk']]) assert.ok(codex.includes(codexRule(words, 'allow')), words.join(' '));
});

test('Codex prompts once before each hk approve start, and Cursor has no ask entry', () => {
  for (const s of [DEFAULT_AGENTS, settings]) {
    const codex = codexRules(shellTiers(s)) ?? '';
    for (const p of HK_APPROVE) assert.equal(codex.split(codexRule(p.split(' '), 'prompt')).length - 1, 1, p);
    assert.equal(new Set(codex.split('prefix_rule(')).size, codex.split('prefix_rule(').length, 'no duplicate rule');
    assert.deepEqual(cursorEntries(shellTiers(s)).ask, []);
  }
  const cursor = JSON.parse(agentPermissions(DEFAULT_AGENTS, () => null, {}).files[CURSOR_CLI] ?? '').permissions;
  assert.ok(!cursor.ask?.length);
});

test('the default settings keep the entries of the user and record the hk entries for a later sync', () => {
  const user = JSON.stringify({ model: 'opus', permissions: { allow: ['Bash(ls)'], deny: ['Bash(rm *)'] } });
  const before = (rel: string) => (rel === CLAUDE_SETTINGS ? user : null);
  const out = agentPermissions(DEFAULT_AGENTS, before, {});
  const claude = JSON.parse(out.files[CLAUDE_SETTINGS] ?? '');
  assert.equal(claude.model, 'opus');
  assert.deepEqual(claude.permissions, { allow: ['Bash(ls)', ...HK_BASH], deny: ['Bash(rm *)'], ask: HK_ASK_BASH });
  assert.deepEqual([...(out.entries[CLAUDE_SETTINGS] ?? [])].sort(), [...HK_BASH, ...HK_ASK_BASH].sort());
  for (const e of ['Shell(hk)', 'Shell(pnpm:hk *)']) assert.ok(out.entries[CURSOR_CLI]?.includes(e), e);
  const again = agentPermissions(DEFAULT_AGENTS, (rel) => out.files[rel] ?? null, out.entries);
  assert.equal(again.files[CLAUDE_SETTINGS], out.files[CLAUDE_SETTINGS]);
  const dropped = mergePermissions(out.files[CLAUDE_SETTINGS] ?? null, { allow: [] }, out.entries[CLAUDE_SETTINGS] ?? []);
  assert.deepEqual(JSON.parse(dropped ?? '').permissions.allow, ['Bash(ls)']);
});

test('Claude Code gets allow, deny and ask entries in .claude/settings.json', () => {
  const claude = JSON.parse(agentPermissions(settings, () => null, {}).files[CLAUDE_SETTINGS] ?? '');
  assert.deepEqual(claude.permissions.allow, ['Bash(pnpm add *)', 'Bash(git status)', ...HK_BASH]);
  assert.ok(claude.permissions.deny.includes('Bash(curl *)') && claude.permissions.deny.includes('Bash(git push *)'));
  assert.ok(claude.permissions.ask.includes('Bash(git reset --hard *)'));
  assert.deepEqual(claude.permissions.ask.slice(0, HK_ASK_BASH.length), HK_ASK_BASH);
});

test('Cursor gets allow and deny entries only, and skips a pattern with * in the first word', () => {
  const cursor = cursorEntries(shellTiers(mergeAgentSettings({ ...(agents as never), shell: { allow: ['* x'], deny: ['curl *'] } })));
  assert.deepEqual({ ...cursor, allow: [] }, { allow: [], deny: ['Shell(curl)', 'Shell(git:push*)'], ask: [] });
  assert.ok(!cursor.allow.some((e) => e.startsWith('Shell(*')), cursor.allow.join());
  assert.ok(cursor.allow.includes('Shell(hk)'));
});

test('Codex gets prefix rules and skips a pattern with * before the last word', () => {
  const text = codexRules(shellTiers(settings)) ?? '';
  assert.match(text, /pattern = \["pnpm", "add"\],\n {4}decision = "allow"/);
  assert.match(text, /pattern = \["git", "push"\],\n {4}decision = "forbidden"/);
  assert.match(text, /pattern = \["git", "clean"\],\n {4}decision = "prompt"/);
  assert.doesNotMatch(text, /"jj"/);
  assert.doesNotMatch(text, /"x"/);
  assert.match(text, /pattern = \["pnpm", "hk"\],\n {4}decision = "allow"/);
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
  for (const e of HK_BASH) assert.ok(readOwned(r.root)[CLAUDE_SETTINGS]?.includes(e), e);
  assert.deepEqual(sync(load(r.root), true), []);
  writeFileSync(join(r.root, 'harness.json'), '{}\n');
  sync(load(r.root), false);
  const claude = JSON.parse(readFileSync(join(r.root, CLAUDE_SETTINGS), 'utf8'));
  assert.equal(claude.permissions.allow[0], 'Bash(ls)');
  assert.ok(!claude.permissions.allow.includes('Bash(pnpm add *)'));
  for (const e of [...HK_BASH, 'Bash(git status *)']) assert.ok(claude.permissions.allow.includes(e), e);
  assert.deepEqual([claude.permissions.deny, claude.permissions.ask], [[], HK_ASK_BASH]);
  const codex = readFileSync(join(r.root, CODEX_RULES), 'utf8');
  assert.doesNotMatch(codex, /"pnpm", "add"|"push"|"abandon"/);
  assert.match(codex, /pattern = \["hk"\],\n {4}decision = "allow"/);
  assert.ok(existsSync(join(r.root, CURSOR_CLI)));
  assert.deepEqual(sync(load(r.root), true), []);
});

test('the agents can run hk, the repo commands, the scripts and safe git commands without a question', () => {
  const base = baseAllow({ pm: 'pnpm', commands: { test: 'pnpm nx affected -t test {scope}' } });
  assert.ok(['pnpm exec hk', 'pnpm nx affected -t test', 'pnpm run', 'git diff'].every((p) => base.includes(p)));
  assert.ok(!base.some((p) => p.startsWith('jj')));
  assert.ok(!base.some((p) => /\b(rm|reset|clean|push|checkout)\b/.test(p)));
  const claude = JSON.parse(agentPermissions(mergeAgentSettings(), () => null, {}, base).files[CLAUDE_SETTINGS] ?? '');
  assert.ok(claude.permissions.allow.includes('Bash(pnpm nx affected -t test *)') && claude.permissions.allow.includes('Bash(git diff)'));
  assert.equal(claude.permissions.deny, undefined);
});

test('hk approve asks for every hk start that the agents can run, npx hk too', () => {
  const t = shellTiers(DEFAULT_AGENTS, baseAllow({ pm: 'npm', commands: {} }));
  assert.ok(claudeEntries(t).ask.includes('Bash(npx hk approve *)'));
  assert.match(codexRules(t) ?? '', /pattern = \["npx", "hk", "approve"\],\n {4}decision = "prompt"/);
});
