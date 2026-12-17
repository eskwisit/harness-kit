import assert from 'node:assert/strict';
import { test } from 'node:test';
import { llmMarkdown } from '../src/llm-markdown.ts';
import { DEFAULT_LIMITS, load } from '../src/profile.ts';
import { repo } from '../src/testing/repo.ts';

test('llmMarkdown is true for skills, notes, subagent files, AGENTS.md and CLAUDE.md', () => {
  for (const p of ['SKILL.md', '.claude/skills/a/SKILL.md', '.agents/skills/a/references/x.md', '.pi/skills/a/b.md', 'skills/a/b.md', 'packages/skills/skills/a/b.md', '.agents/notes/core/gotcha.md', '.claude/agents/hk-explorer.md', '.agents/agents/hk-explorer.md', 'AGENTS.md', 'a/CLAUDE.md']) assert.ok(llmMarkdown(p), p);
});

test('llmMarkdown is false for other markdown and for other files', () => {
  for (const p of ['README.md', 'docs/rules.md', 'myskills/a.md', 'src/skills.ts', '.claude/agents/x.toml']) assert.ok(!llmMarkdown(p), p);
});

test('the llm limit is 40 by default and a harness.json without it keeps 40', () => {
  assert.equal(DEFAULT_LIMITS.llm, 40);
  assert.equal(load(repo({ 'harness.json': JSON.stringify({ limits: { md: 70 } }), 'pnpm-lock.yaml': '' }).root).limits.llm, 40);
});
