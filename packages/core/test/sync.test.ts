import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { block, BLOCK_END, BLOCK_START, generated, mergeAgents, mergeClaude, sync } from '../src/sync.ts';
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
  assert.match(explorer, /name: hk-explorer\n[\s\S]*model: haiku\ntools: Read, Glob, Grep, Bash\n/);
  assert.match(readFileSync(join(r.root, '.claude/agents/hk-implementer.md'), 'utf8'), /model: sonnet\n---[\s\S]*hk gate implementer/);
  assert.deepEqual(sync(profile, true), []);
});

test('sync removes the subagent file of a role that the repo does not have', () => {
  const r = repo({ '.claude/agents/hk-gone.md': 'x\n', '.claude/agents/mine.md': 'x\n' });
  assert.ok(sync(r.profile(), false).includes('.claude/agents/hk-gone.md'));
  assert.equal(existsSync(join(r.root, '.claude/agents/hk-gone.md')), false);
  assert.equal(existsSync(join(r.root, '.claude/agents/mine.md')), true);
});

test('sync uses the model of the profile for a subagent', () => {
  const r = repo();
  sync(r.profile({ models: { large: 'anthropic/claude-opus-5-5' } }), false);
  assert.match(readFileSync(join(r.root, '.claude/agents/hk-reviewer.md'), 'utf8'), /model: claude-opus-5-5\n/);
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

test('with worktrees.exclude **, the hk section forbids a worktree', () => {
  const p = repo().profile();
  assert.doesNotMatch(block(p), /Do not make a git worktree/);
  const text = block({ ...p, worktrees: { exclude: ['**'] } });
  assert.match(text, /Do not make a git worktree/);
  assert.match(text, /plan "<request>"/);
});

test('the hk section sends a request of more than one role to plan and run', () => {
  const text = block(repo().profile());
  assert.match(text, /more than one role, run: `.+ plan "<request>"`, then `.+ run`\. Do not change these files in this session\./);
});
