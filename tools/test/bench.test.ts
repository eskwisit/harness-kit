import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeTrace } from '../bench/analyze-trace.ts';
import { parseRun } from '../bench/run-agent.ts';
import { sumWorkers } from '../bench/run-super.ts';
import { factsOf } from '../bench/score-run.ts';
import { summarize, type Row } from '../bench/summarize.ts';

test('parseRun reads the usage of claude -p, and an output that is not JSON is an error', () => {
  const out = JSON.stringify({ result: 'ok', num_turns: 3, duration_ms: 1200, total_cost_usd: 0.01, usage: { input_tokens: 5, cache_creation_input_tokens: 10, cache_read_input_tokens: 85, output_tokens: 7 }, modelUsage: { 'm-1': {} } });
  assert.deepEqual(parseRun(out, ''), { model: 'm-1', costUsd: 0.01, inputTokens: 100, outputTokens: 7, turns: 3, durationMs: 1200, reply: 'ok' });
  assert.equal(parseRun(JSON.stringify({ is_error: true, result: 'budget' }), '').error, 'budget');
  assert.match(parseRun('', 'spawn claude ENOENT').error ?? '', /ENOENT/);
});

const row = (over: Partial<Row>): Row => ({ task: 't', arm: 'A', model: 'm', costUsd: 0.1, inputTokens: 1000, outputTokens: 100, turns: 2, durationMs: 60_000, hiddenPass: 2, hiddenFail: 0, testsOk: true, lintOk: true, findings: 0, commits: 1, commitErrors: 0, uncommitted: 0, ...over });

test('summarize gives one line for each arm and for each task and arm', () => {
  const table = summarize([row({}), row({ findings: 2 }), row({ error: 'limit', costUsd: 0 }), row({ arm: 'B', hiddenFail: 1, commitErrors: 1, lintOk: false })]);
  assert.match(table, /\| \*\*A\*\* \| 2 \| 1 \| 2\/2 \| 2\/2 \| 50% \| 1\.0 \| 0\.0 \| \$0\.100 \| 1k \| 100 \| 0 \| 2\.0 \| 1\.0m \|/);
  assert.match(table, /\| \*\*B\*\* \| 1 \| 0 \| 0\/1 \| 0\/1 \| 0% \|/);
  assert.match(table, /\| A t \| 2 \| 1 \|/);
  assert.match(table, /Models: m$/);
});

test('parseRun reads the last result line of a stream', () => {
  const stream = [JSON.stringify({ type: 'system', subtype: 'init' }), JSON.stringify({ type: 'result', total_cost_usd: 0.02, num_turns: 4, usage: { output_tokens: 9 } })].join('\n');
  assert.equal(parseRun(stream, '').costUsd, 0.02);
  assert.equal(parseRun(stream, '').turns, 4);
});

test('analyzeTrace gives the tokens of each model call and the size of each tool result', () => {
  const lines = [
    { type: 'assistant', message: { id: 'm1', usage: { input_tokens: 10, cache_read_input_tokens: 990, output_tokens: 5 }, content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'pnpm test' } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'x'.repeat(700) }] } },
    { type: 'assistant', message: { id: 'm2', usage: { input_tokens: 1200, output_tokens: 30 }, content: [{ type: 'text', text: 'done' }] } },
  ].map((l) => JSON.stringify(l));
  const s = analyzeTrace(lines.join('\n'));
  assert.deepEqual(s.turns, [{ input: 1000, output: 5, calls: ['Bash: pnpm test'] }, { input: 1200, output: 30, calls: [] }]);
  assert.deepEqual(s.toolResults, [{ call: 'Bash: pnpm test', chars: 700 }]);
  assert.equal(s.replyChars, 4);
});

test('sumWorkers adds the cost and tokens of all worker runs of hk run', () => {
  const log = [JSON.stringify({ total_cost_usd: 0.02, num_turns: 3, usage: { input_tokens: 10, cache_read_input_tokens: 90, output_tokens: 5 }, modelUsage: { m: {} } }), 'not json', JSON.stringify({ total_cost_usd: 0.01, num_turns: 2, usage: { input_tokens: 50, output_tokens: 1 } })].join('\n');
  const s = sumWorkers(log);
  assert.equal(Math.round(s.costUsd * 1000), 30);
  assert.deepEqual([s.inputTokens, s.outputTokens, s.turns, s.model], [150, 6, 5, 'm']);
  assert.equal(sumWorkers('').error, 'no worker ran');
});

test('factsOf counts the facts that a reply has, without regard to case', () => {
  assert.deepEqual(factsOf(['math\\.floor', 'remainder|leftover', 'RangeError'], 'Math.floor drops the remainder.'), { hiddenPass: 2, hiddenFail: 1 });
});
