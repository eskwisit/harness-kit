import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentEvents, agentsOf } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { logWorker } from '../src/log-worker.ts';
import type { Ticket } from '../src/store.ts';

test('logWorker logs the start, the retry and the end of a worker', () => {
  const { root } = repo();
  const t = { id: 'T2', role: 'unit-tester', goal: 'add tests\nmore', status: 'running', paths: [], after: [] } as unknown as Ticket;
  assert.equal(logWorker(root, 'start', t, { model: 'haiku', where: 'main checkout', note: '' }), '▶ T2 unit-tester (haiku) running @ main checkout · add tests');
  assert.equal(logWorker(root, 'update', t, { attempt: 2, note: 'test failed' }), '↻ T2 unit-tester running #2: test failed');
  logWorker(root, 'end', { ...t, status: 'done' }, { costUsd: 0.5 });
  const [a] = agentsOf(agentEvents(root));
  assert.deepEqual([a?.status, a?.model, a?.by, a?.costUsd], ['done', 'haiku', 'hk run', 0.5]);
});

test('logWorker records the ticket worker, not an inherited session', () => {
  const { root } = repo();
  const t = { id: 'T3', role: 'unit-tester', goal: 'x', status: 'running', paths: [], after: [] } as unknown as Ticket;
  process.env['HK_SESSION'] = 'pi-parent';
  try {
    logWorker(root, 'start', t);
  } finally {
    delete process.env['HK_SESSION'];
  }
  assert.equal(agentEvents(root).at(-1)?.session, 'hk run T3');
});
