import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentEvents, agentsOf, logAgent, newAgentEvents, type AgentEvent } from '../src/agent-log.ts';
import { agentFeed, agentLine, agentsTable, shortId, visibleAgents } from '../src/agent-view.ts';
import { repo } from '../src/testing/repo.ts';

const ev = (e: Partial<AgentEvent> & Pick<AgentEvent, 'kind' | 'id' | 'status'>, at: string): AgentEvent => ({ session: 's', by: 'cli', ...e, at });

test('agentsOf joins the events of one agent and a start event makes a new row', () => {
  const rows = agentsOf([
    ev({ kind: 'start', id: 'T1', status: 'running', role: 'implementer', goal: 'add x', model: 'sonnet' }, '2026-12-10T10:00:00Z'),
    ev({ kind: 'update', id: 'T1', status: 'running', attempt: 2, note: 'lint failed' }, '2026-12-10T10:01:00Z'),
    ev({ kind: 'end', id: 'T1', status: 'done', costUsd: 0.1 }, '2026-12-10T10:02:00Z'),
    ev({ kind: 'start', id: 'T2', status: 'running', role: 'explorer' }, '2026-12-10T10:03:00Z'),
  ]);
  assert.equal(rows.length, 2);
  assert.deepEqual({ ...rows[0], session: undefined, by: undefined }, { id: 'T1', status: 'done', role: 'implementer', goal: 'add x', model: 'sonnet', attempt: 2, note: 'lint failed', costUsd: 0.1, started: '2026-12-10T10:00:00Z', updated: '2026-12-10T10:02:00Z', session: undefined, by: undefined });
});

test('agentsOf finds an agent by its alias', () => {
  const rows = agentsOf([
    ev({ kind: 'start', id: 'toolu_abcdef123456', status: 'running', role: 'fixer' }, '2026-12-10T10:00:00Z'),
    ev({ kind: 'update', id: 'toolu_abcdef123456', status: 'running', alias: 'd-42' }, '2026-12-10T10:00:01Z'),
    ev({ kind: 'end', id: 'd-42', status: 'failed' }, '2026-12-10T10:05:00Z'),
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.status, 'failed');
});

test('newAgentEvents gives only the new events of other sessions, and nothing at the first call', () => {
  const { root } = repo();
  logAgent(root, { kind: 'start', id: 'T1', session: 'run', by: 'hk run', status: 'running' });
  assert.deepEqual(newAgentEvents(root, 'me'), []);
  logAgent(root, { kind: 'start', id: 'A1', session: 'me', by: 'claude', status: 'running' });
  logAgent(root, { kind: 'end', id: 'T1', session: 'run', by: 'hk run', status: 'done' });
  assert.deepEqual(newAgentEvents(root, 'me').map((e) => `${e.id} ${e.status}`), ['T1 done']);
  assert.deepEqual(newAgentEvents(root, 'me'), []);
  assert.equal(agentEvents(root).length, 3);
});

test('agentLine and agentsTable tell who does what', () => {
  const line = agentLine(ev({ kind: 'update', id: 'T2', status: 'running', role: 'unit-tester', model: 'haiku', attempt: 2, note: 'test failed\nmore', goal: 'add tests' }, '2026-12-10T10:00:00Z'));
  assert.equal(line, '↻ T2 unit-tester (haiku) running #2: test failed · add tests');
  assert.equal(shortId('toolu_01V2xVizM6Ff'), '…zM6Ff'.replace('…zM6Ff', '…izM6Ff'));
  const rows = agentsOf([ev({ kind: 'start', id: 'T1', status: 'running', role: 'implementer', goal: 'add x' }, '2026-12-10T10:00:00Z')]);
  const table = agentsTable(rows, Date.parse('2026-12-10T10:02:05Z'));
  assert.match(table[0]!, /^ {2}ID\s+ROLE\s+MODEL\s+STATUS\s+TIME\s+BY\s+GOAL$/);
  assert.match(table[1]!, /^▶ T1\s+implementer\s+-\s+running\s+2m05s\s+cli\s+add x$/);
  assert.deepEqual(agentsTable([], 0), ['no agents']);
  assert.equal(agentFeed([]), '');
});

test('visibleAgents hides stale runs and finished runs older than one hour unless all is set', () => {
  const rows = agentsOf([
    ev({ kind: 'start', id: 'R1', status: 'running' }, '2026-12-10T11:30:00Z'),
    ev({ kind: 'start', id: 'S1', status: 'running' }, '2026-12-10T07:00:00Z'),
    ev({ kind: 'start', id: 'D1', status: 'done' }, '2026-12-10T11:40:00Z'),
    ev({ kind: 'start', id: 'D2', status: 'done' }, '2026-12-10T09:00:00Z'),
    ev({ kind: 'start', id: 'F1', status: 'stopped' }, '2026-12-10T10:00:00Z'),
  ]);
  const now = Date.parse('2026-12-10T12:00:00Z');
  const view = visibleAgents(rows, now, false);
  assert.deepEqual(view.shown.map((a) => a.id), ['R1', 'D1']);
  assert.equal(view.hidden, 3);
  assert.deepEqual(visibleAgents(rows, now, true), { shown: rows, hidden: 0 });
});
