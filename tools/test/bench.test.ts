import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRun } from '../bench/run-agent.ts';
import { summarize, type Row } from '../bench/summarize.ts';

test('parseRun reads the usage of claude -p, and an output that is not JSON is an error', () => {
  const out = JSON.stringify({ result: 'ok', num_turns: 3, duration_ms: 1200, total_cost_usd: 0.01, usage: { input_tokens: 5, cache_creation_input_tokens: 10, cache_read_input_tokens: 85, output_tokens: 7 }, modelUsage: { 'm-1': {} } });
  assert.deepEqual(parseRun(out, ''), { model: 'm-1', costUsd: 0.01, inputTokens: 100, outputTokens: 7, turns: 3, durationMs: 1200 });
  assert.equal(parseRun(JSON.stringify({ is_error: true, result: 'budget' }), '').error, 'budget');
  assert.match(parseRun('', 'spawn claude ENOENT').error ?? '', /ENOENT/);
});

const row = (over: Partial<Row>): Row => ({ task: 't', arm: 'A', model: 'm', costUsd: 0.1, inputTokens: 1000, outputTokens: 100, turns: 2, durationMs: 60_000, hiddenPass: 2, hiddenFail: 0, findings: 0, commits: 1, commitErrors: 0, uncommitted: 0, ...over });

test('summarize gives one line for each arm and for each task and arm', () => {
  const table = summarize([row({}), row({ findings: 2 }), row({ arm: 'B', hiddenFail: 1, commitErrors: 1 })]);
  assert.match(table, /\| \*\*A\*\* \| 2 \| 100% \| 50% \| 1\.0 \| 0\.0 \| \$0\.100 \| 1k \| 0k \| 2\.0 \| 1\.0m \|/);
  assert.match(table, /\| \*\*B\*\* \| 1 \| 0% \| 0% \|/);
  assert.match(table, /\| A t \| 2 \|/);
  assert.match(table, /Models: m$/);
});
