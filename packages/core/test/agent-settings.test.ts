import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentRules, DEFAULT_AGENTS, matchesCommand, mergeAgentSettings, shellParts } from '../src/agent-settings.ts';
import { AGENTS } from '../src/agent-registry.ts';
import { context } from '../src/context.ts';
import { load } from '../src/profile.ts';
import { roles } from '../src/roles.ts';
import { hkRules } from '../src/hk-rules.ts';
import { repo } from '../src/testing/repo.ts';

const SETTINGS = { shell: { deny: ['curl *'] }, commit: false, push: false, voice: 'terse', ask: 'destructive', review: ['implementer'] };

test('load merges the agents block of harness.json on top of the defaults', () => {
  assert.deepEqual(load(repo().root).agents, DEFAULT_AGENTS);
  const a = load(repo({ 'harness.json': JSON.stringify({ agents: SETTINGS }) }).root).agents;
  assert.deepEqual(a, { ...SETTINGS, shell: { allow: [], deny: ['curl *'] } });
  assert.deepEqual(mergeAgentSettings({ push: false }).shell, { allow: [], deny: [] });
});

test('shellParts and matchesCommand split a command and match full parts', () => {
  assert.deepEqual(shellParts('a && b || c; d | e\nf'), ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.equal(matchesCommand('pnpm nx *', 'pnpm  nx run a:test'), true);
  assert.equal(matchesCommand('git status', 'git status --short'), false);
  assert.equal(matchesCommand('npm publish*', 'npm publish'), true);
});

test('agentRules gives no line for the defaults, and one line for each other setting', () => {
  assert.deepEqual(agentRules(DEFAULT_AGENTS, 'pnpm exec hk'), []);
  const lines = agentRules(mergeAgentSettings({ ...SETTINGS, shell: { allow: ['ls'], deny: ['curl *'] } } as never), 'pnpm exec hk');
  assert.equal(lines.length, 6);
  assert.match(lines.join('\n'), /`curl \*`[\s\S]*`ls`[\s\S]*`pnpm exec hk commit`[\s\S]*Do not push[\s\S]*rm -r[\s\S]*short replies/);
});

test('the rules of the agents block go to the hk rules, hk context and the subagent files of each agent', () => {
  const { root } = repo({ 'harness.json': JSON.stringify({ agents: SETTINGS }), 'pnpm-lock.yaml': '' });
  const profile = load(root);
  assert.match(hkRules(profile).join('\n'), /Do not push\. The user pushes\./);
  assert.match(context(profile, [], 'implementer'), /Do not push\. The user pushes\./);
  for (const agent of AGENTS) {
    if (!agent.subagents) continue;
    const rule = agent.subagents.shared ? /hk context/ : /Do not push\. The user pushes\./;
    for (const role of roles(profile)) assert.match(agent.subagents.write(profile, role), rule, `${agent.id}: ${role.id}`);
  }
});
