import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { block, BLOCK_END, BLOCK_START, generated, mergeAgents, mergeClaude, outdated, sync, syncPi } from '../src/sync.ts';
import { context } from '../src/context.ts';
import { hkRules, subagentRules } from '../src/hk-rules.ts';
import { role, roles } from '../src/roles.ts';
import { AGENTS, repoSubagentFolders, subagentPath } from '../src/agent-registry.ts';
import { codexAgent, PI_AGENTS_DIR, piSubagent, subagent } from '../src/subagents.ts';
import { repo } from '../src/testing/repo.ts';

test('mergeAgents keeps the text of the user and replaces only the hk block', () => {
  const user = `# Team\n\nOur rules.\n\n${BLOCK_START}\nold\n${BLOCK_END}\n\nMore rules.\n`;
  const out = mergeAgents(user, `${BLOCK_START}\nnew\n${BLOCK_END}\n`);
  assert.equal(out, `# Team\n\nOur rules.\n\n${BLOCK_START}\nnew\n${BLOCK_END}\n\nMore rules.\n`);
});

test('mergeAgents adds the block to a file of the user and replaces a file of the old format', () => {
  const text = `${BLOCK_START}\nnew\n${BLOCK_END}\n`;
  assert.equal(mergeAgents('# Team\n', text), `# Team\n\n${text}`);
  assert.equal(mergeAgents('# Agents\n\nhk sync writes this file. Do not edit it.\n\n- a\n', text), `# Agents\n\n${text}`);
  assert.equal(mergeAgents(null, text), `# Agents\n\n${text}`);
});

test('mergeClaude adds the import of AGENTS.md one time', () => {
  assert.equal(mergeClaude(null), '@AGENTS.md\n');
  assert.equal(mergeClaude('Team rules.\n'), '@AGENTS.md\n\nTeam rules.\n');
  assert.equal(mergeClaude('@AGENTS.md\nTeam rules.\n'), '@AGENTS.md\nTeam rules.\n');
});

test('sync writes AGENTS.md, CLAUDE.md and one subagent file for each role, then is current', () => {
  const r = repo({ 'AGENTS.md': '# Team\n\nOur rules.\n', 'pnpm-lock.yaml': '' });
  const profile = r.profile();
  const stale = sync(profile, false);
  assert.ok(stale.includes('AGENTS.md') && stale.includes('CLAUDE.md') && stale.includes('.claude/agents/hk-explorer.md'));
  const agents = readFileSync(join(r.root, 'AGENTS.md'), 'utf8');
  assert.ok(agents.startsWith('# Team\n\nOur rules.\n') && agents.includes(block(profile)));
  const explorer = readFileSync(join(r.root, '.claude/agents/hk-explorer.md'), 'utf8');
  assert.match(explorer, /name: hk-explorer\n[\s\S]*description: .*\neffort: low\ntools: Read, Glob, Grep, Bash\n/);
  assert.match(readFileSync(join(r.root, '.claude/agents/hk-implementer.md'), 'utf8'), /description: .*\nmodel: opus\neffort: medium\n---[\s\S]*hk gate implementer/);
  assert.deepEqual(sync(profile, true), []);
});

test('sync removes the subagent file of a role that the repo does not have', () => {
  const r = repo({ '.claude/agents/hk-gone.md': 'x\n', '.claude/agents/mine.md': 'x\n' });
  assert.ok(sync(r.profile(), false).includes('.claude/agents/hk-gone.md'));
  assert.equal(existsSync(join(r.root, '.claude/agents/hk-gone.md')), false);
  assert.equal(existsSync(join(r.root, '.claude/agents/mine.md')), true);
});

test('the Claude subagent file has the Claude model of the role, else of its tier, and the thinking level of the role', () => {
  const r = repo();
  sync(r.profile({ models: { reviewer: 'anthropic/large-1', large: ['google/g-1', 'anthropic/large-2'] } }), false);
  const read = (id: string) => readFileSync(join(r.root, `.claude/agents/hk-${id}.md`), 'utf8');
  assert.match(read('reviewer'), /model: large-1\neffort: medium\n/);
  assert.match(read('implementer'), /model: large-2\neffort: medium\n/);
  assert.doesNotMatch(read('explorer'), /model:/);
  assert.match(read('explorer'), /effort: low\n/);
});

test('a subagent file of each agent gets the thinking level that the agent knows, and none for off', () => {
  const profile = repo().profile({ thinking: { max: 'max', roles: { explorer: 'max', docs: 'off' } } });
  const [explorer, docs] = [role('explorer', profile), role('docs', profile)];
  assert.match(subagent(profile, explorer), /effort: max\n/);
  assert.match(piSubagent(profile, explorer, []), /thinkingLevel: xhigh\n/);
  assert.match(codexAgent(profile, explorer), /model_reasoning_effort = "xhigh"\n/);
  assert.doesNotMatch(subagent(profile, docs) + piSubagent(profile, docs, []) + codexAgent(profile, docs), /effort|thinkingLevel/);
});

test('syncPi writes a PI-Desktop subagent file for each role and keeps the other files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hk-pi-'));
  writeFileSync(join(dir, 'hk-other.md'), 'x\n');
  const profile = repo().profile();
  assert.ok(syncPi(profile, dir).includes(join(dir, 'hk-explorer.md')));
  assert.match(readFileSync(join(dir, 'hk-implementer.md'), 'utf8'), /name: hk-implementer\n[\s\S]*tools: \[Read, Glob, Grep, Bash, Edit, Write\]/);
  assert.equal(existsSync(join(dir, 'hk-other.md')), true);
  assert.deepEqual(syncPi(profile, dir), []);
});

test('generated accepts the files that hk wrote, and not a change of the user text', () => {
  const r = repo({ 'AGENTS.md': '# Team\n', '.claude/agents/hk-gone.md': 'x\n' });
  const profile = r.profile();
  sync(profile, false);
  const changed = ['AGENTS.md', 'CLAUDE.md', '.claude/agents/hk-docs.md', '.claude/agents/hk-gone.md'];
  assert.deepEqual(generated(profile, 'HEAD', changed), changed);
  r.write({ 'AGENTS.md': readFileSync(join(r.root, 'AGENTS.md'), 'utf8').replace('# Team', '# Changed') });
  assert.deepEqual(generated(profile, 'HEAD', ['AGENTS.md']), []);
});

test('with worktrees.exclude **, the hk rules forbid a worktree', () => {
  const p = repo().profile();
  assert.doesNotMatch(hkRules(p).join('\n'), /Do not make a git worktree/);
  const text = hkRules({ ...p, worktrees: { ...p.worktrees, exclude: ['**'] } }).join('\n');
  assert.match(text, /Do not make a git worktree/);
  assert.match(text, /plan "<request>"/);
});

test('the hk rules tell the agent to work in its session checkout, and never to merge', () => {
  const p = repo().profile();
  assert.match(hkRules(p).join('\n'), /Work in the session checkout that hk gave at the start of the session.*lands your change.*do not tell the user to merge/);
  assert.doesNotMatch(hkRules({ ...p, worktrees: { ...p.worktrees, sessions: false } }).join('\n'), /session checkout/);
});

test('the hk rules send a request of more than one role to plan and run', () => {
  const text = hkRules(repo().profile()).join('\n');
  assert.match(text, /more than one role, run: `.+ plan "<request>"`, then start the run with `.+ run --background`\./);
});

test('the hk section of AGENTS.md is one line, and sync replaces the long section of an old release', () => {
  const profile = repo().profile();
  assert.deepEqual(block(profile).trim().split('\n'), [BLOCK_START, '', 'hk gives its rules to the agent at the start of each session. If your agent does not run `npx hk hook`, get them with: `npx hk rules`.', '', BLOCK_END]);
  const old = `# Team\n\nOur rules.\n\n${BLOCK_START}\nhk writes this section.\n\n${hkRules(profile).join('\n')}\n${BLOCK_END}\n\nMore rules.\n`;
  const r = repo({ 'AGENTS.md': old });
  sync(r.profile(), false);
  assert.equal(readFileSync(join(r.root, 'AGENTS.md'), 'utf8'), `# Team\n\nOur rules.\n\n${block(r.profile()).trimEnd()}\n\nMore rules.\n`);
});

test('no subagent file has a shared rule line, and hk context gives each of them once', () => {
  const profile = repo().profile();
  const folders = AGENTS.flatMap((a) => (a.subagents ? [{ id: a.id, ...a.subagents }] : []));
  assert.deepEqual(folders.filter((f) => !f.shared).map((f) => f.id), ['claude', 'codex', 'antigravity']);
  for (const f of folders) {
    const text = f.write(profile, roles(profile)[0]!);
    if (f.shared) {
      assert.doesNotMatch(text, /Commit only with|ASD-STE100|notes add/, f.id);
      continue;
    }
    for (const rule of subagentRules(profile)) assert.ok(!text.includes(rule), `${f.id}: ${rule}`);
    assert.match(text, /hk context <paths> --role explorer`\. It gives the rules of the repo/, f.id);
  }
  const out = context(profile, [], 'explorer').split('\n');
  for (const rule of subagentRules(profile)) assert.equal(out.filter((l) => l === `- ${rule}`).length, 1, rule);
  assert.equal(out.filter((l) => l === 'Rules:').length, 1);
});

test('a PI-Desktop subagent gets its first model and the next models as fallback models', () => {
  const profile = repo().profile();
  const text = piSubagent(profile, role('explorer', profile), ['p/a-1', 'q/b-1', 'p/a-0']);
  assert.match(text, /model: p\/a-1\nfallbackModels: \[q\/b-1, p\/a-0\]\nthinkingLevel: low\ntools: \[Read, Glob, Grep, Bash\]\n/);
  assert.doesNotMatch(piSubagent(profile, role('explorer', profile), []), /model/);
});

test('sync writes the hook config and subagent files of Codex, Cursor and Antigravity', () => {
  const r = repo({ 'pnpm-lock.yaml': '' });
  const stale = sync(r.profile(), false);
  for (const rel of ['.codex/hooks.json', '.cursor/hooks.json', '.agents/hooks.json', '.codex/agents/hk-explorer.toml', '.agents/agents/hk-implementer.md']) assert.ok(stale.includes(rel), rel);
  const codex = readFileSync(join(r.root, '.codex/agents/hk-explorer.toml'), 'utf8');
  assert.match(codex, /^name = "hk-explorer"\ndescription = ".*"\nmodel_reasoning_effort = "low"\nsandbox_mode = "read-only"\ndeveloper_instructions = '''\n/);
  const cursor = JSON.parse(readFileSync(join(r.root, '.cursor/hooks.json'), 'utf8'));
  assert.equal(cursor.version, 1);
  assert.match(cursor.hooks.preToolUse[0].command, /hk hook --agent cursor/);
  assert.match(cursor.hooks.beforeShellExecution[0].command, /hk hook --agent cursor/);
  const ag = readFileSync(join(r.root, '.agents/agents/hk-implementer.md'), 'utf8');
  assert.match(ag, /tools: \[read_file, run_command, send_message, edit_file, write_file\]\nmodel: inherit\n/);
  assert.deepEqual(sync(r.profile(), true), []);
});

test('sync keeps the hooks of the user and a hook config file that is not valid JSON', () => {
  const mine = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo mine' }] }] } };
  const r = repo({ '.codex/hooks.json': JSON.stringify(mine), '.cursor/hooks.json': '{ bad' });
  sync(r.profile(), false);
  const codex = JSON.parse(readFileSync(join(r.root, '.codex/hooks.json'), 'utf8'));
  assert.equal(codex.hooks.Stop.length, 2);
  assert.equal(codex.hooks.Stop[0].hooks[0].command, 'echo mine');
  assert.equal(readFileSync(join(r.root, '.cursor/hooks.json'), 'utf8'), '{ bad');
  sync(r.profile(), false);
  assert.equal(JSON.parse(readFileSync(join(r.root, '.codex/hooks.json'), 'utf8')).hooks.Stop.length, 2);
});

test('sync writes and cleans the subagent folders of the registry that no other repo shares', () => {
  assert.deepEqual(repoSubagentFolders().map((f) => f.dir), AGENTS.flatMap((a) => (a.subagents && !a.subagents.shared ? [a.subagents.dir] : [])));
  assert.ok(!repoSubagentFolders().some((f) => f.dir === PI_AGENTS_DIR));
  const gone = Object.fromEntries(repoSubagentFolders().map((f) => [subagentPath(f, { id: 'gone' }), 'x\n']));
  const r = repo(gone);
  const profile = r.profile();
  const stale = sync(profile, false);
  for (const rel of Object.keys(gone)) assert.ok(stale.includes(rel) && !existsSync(join(r.root, rel)), rel);
  for (const f of repoSubagentFolders()) assert.equal(readFileSync(join(r.root, subagentPath(f, { id: 'explorer' })), 'utf8'), f.write(profile, role('explorer', profile)));
});

test('sync removes the Codex and Antigravity subagent files of a role that the repo does not have', () => {
  const r = repo({ '.codex/agents/hk-gone.toml': 'x\n', '.agents/agents/hk-gone.md': 'x\n', '.agents/agents/mine.md': 'x\n' });
  const stale = sync(r.profile(), false);
  assert.ok(stale.includes('.codex/agents/hk-gone.toml') && stale.includes('.agents/agents/hk-gone.md'));
  assert.equal(existsSync(join(r.root, '.agents/agents/mine.md')), true);
});

test('outdated finds the harness files of an earlier hk version, and not a change of the user text', () => {
  const r = repo({ 'AGENTS.md': '# Team\n' });
  r.write({ 'AGENTS.md': `# Team\n\n${BLOCK_START}\nold rules\n${BLOCK_END}\n`, '.claude/agents/hk-docs.md': 'old\n', '.claude/agents/hk-gone.md': 'old\n' });
  const changed = ['AGENTS.md', '.claude/agents/hk-docs.md', '.claude/agents/hk-gone.md'];
  assert.deepEqual(outdated(r.profile(), 'HEAD', changed), changed);
  r.write({ 'AGENTS.md': '# Other\n' });
  assert.deepEqual(outdated(r.profile(), 'HEAD', ['AGENTS.md']), []);
});
