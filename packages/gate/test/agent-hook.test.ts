import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentsOf, agentEvents, logAgent } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { agentNews, agentStart, withNews } from '../src/agent-hook.ts';

const task = (event: string, extra: object = {}) => ({
  hook_event_name: event,
  session_id: 's1',
  tool_name: 'Task',
  tool_use_id: 'toolu_abcdef123456',
  tool_input: { subagent_type: 'explorer', description: 'find the parser', model: 'haiku' },
  ...extra,
});

test('agentStart logs a subagent and shows its line, and agentNews ends it', () => {
  const { root } = repo();
  assert.equal(agentStart(root, { tool_name: 'Bash' }), null);
  assert.deepEqual(agentStart(root, task('PreToolUse')), { systemMessage: '▶ …123456 explorer (haiku) running · find the parser' });
  assert.equal(agentNews(root, task('PostToolUse', { tool_response: 'the parser is in a.ts' })), 'Agents:\n✔ …123456 explorer (haiku) done · find the parser');
  assert.equal(agentsOf(agentEvents(root))[0]?.status, 'done');
});

test('a background subagent ends when a wait result names its delegation id', () => {
  const { root } = repo();
  agentStart(root, task('PreToolUse'));
  agentNews(root, task('PostToolUse', { tool_response: { delegationId: 'dlg-777777', state: 'running' } }));
  assert.equal(agentsOf(agentEvents(root))[0]?.status, 'running');
  const wait = { hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'TaskWait', tool_response: '[{"id":"dlg-777777","state":"completed"}]' };
  assert.match(agentNews(root, wait), /✔ …123456 explorer \(haiku\) done/);
});

test('agentNews gives the events of the other sessions one time', () => {
  const { root } = repo();
  const prompt = { hook_event_name: 'UserPromptSubmit', session_id: 's1' };
  assert.equal(agentNews(root, prompt), '');
  logAgent(root, { kind: 'start', id: 'T1', session: 'hk run', by: 'hk run', status: 'running', role: 'unit-tester' });
  const news = agentNews(root, prompt);
  assert.equal(news, 'Agents:\n▶ T1 unit-tester running');
  assert.equal(agentNews(root, prompt), '');
  assert.deepEqual(withNews(null, news), { systemMessage: news });
  assert.equal(withNews(null, ''), null);
});

test('a PI-Desktop delegation ends when its wait result says completed', () => {
  const { root } = repo();
  agentStart(root, task('PreToolUse'));
  const started = 'Delegation 3eb17b42-e2aa-4b39-8939-7d81a6211188 started: the explorer subagent is working in the background.';
  agentNews(root, task('PostToolUse', { tool_response: started }));
  assert.equal(agentsOf(agentEvents(root))[0]?.status, 'running');
  const wait = { hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'TaskWait', tool_response: '## explorer (3eb17b42-e2aa-4b39-8939-7d81a6211188) — completed\nOK' };
  assert.match(agentNews(root, wait), /✔ …123456 explorer \(haiku\) done/);
});
