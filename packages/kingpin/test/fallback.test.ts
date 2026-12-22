import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchWithFallback, modelFailed } from '../src/fallback.ts';

const answer = (text: string) => JSON.stringify({ type: 'message_end', message: { role: 'assistant', content: [{ type: 'text', text }] } });
const fake = (model?: string) => ['node', '-e', model === 'p/busy' ? 'console.error("429 rate limit"); process.exit(1)' : `console.log(${JSON.stringify(answer(`ok ${model ?? 'default'}`))})`];

test('modelFailed is true only for a rate limit or a model error', () => {
  assert.equal(modelFailed({ code: 1, text: 'Error: 429 Too Many Requests' }), true);
  assert.equal(modelFailed({ code: 1, text: 'x', modelError: true }), true);
  assert.equal(modelFailed({ code: 1, text: 'test failed' }), false);
  assert.equal(modelFailed({ code: 0, text: 'rate limit' }), false);
  assert.equal(modelFailed({ code: 127, text: 'unavailable' }), false);
});

test('a worker uses the next model when its model hits a rate limit', async () => {
  const seen: string[] = [];
  const run = await launchWithFallback(['p/busy', 'q/free'], fake, process.cwd(), process.env, 10_000, (failed, next) => seen.push(`${failed}>${next}`));
  assert.equal(run.model, 'q/free');
  assert.match(run.text, /ok q\/free/);
  assert.deepEqual(seen, ['p/busy>q/free']);
});

test('without models, the worker uses the default model of the agent CLI', async () => {
  const run = await launchWithFallback([], fake, process.cwd(), process.env, 10_000);
  assert.equal(run.model, undefined);
  assert.match(run.text, /ok default/);
});

test('a usage limit makes another model run', () => {
  assert.equal(modelFailed({ code: 1, text: "You've hit your weekly limit · resets 10am (Europe/Zurich)" }), true);
});
