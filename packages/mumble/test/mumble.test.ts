import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lexicon } from '@eskwisit/ste';
import { feedback, measure } from '../src/discipline.ts';
import { addToSystem, CLAUDE_CODE_LINE, remind } from '../src/payload.ts';
import { shrinkDeep, shrinkText } from '../src/shrink.ts';
import { parseSwitch, section, SHRINK_NOTE } from '../src/voice.ts';

test('shrink keeps head, tail and error lines', () => {
  const lines = Array.from({ length: 300 }, (_, i) => (i === 150 ? 'Error: boom' : `line ${i} ${'x'.repeat(20)}`));
  const out = shrinkText(lines.join('\n'))!;
  assert.ok(out.includes('Error: boom'));
  assert.ok(out.includes('line 0 '));
  assert.ok(out.includes('line 299 '));
  assert.ok(out.length < lines.join('\n').length);
  assert.equal(shrinkText('short'), null);
});

test('shrinkDeep keeps the object shape', () => {
  const big = Array.from({ length: 300 }, (_, i) => `l${i} ${'y'.repeat(30)}`).join('\n');
  const r = shrinkDeep('test', { stdout: big, stderr: '', interrupted: false });
  assert.equal(r.changed, true);
  assert.deepEqual(Object.keys(r.value), ['stdout', 'stderr', 'interrupted']);
  assert.match(r.value.stdout, /original \(\d+ chars\): /);
});

test('system section goes after the Claude Code line, once', () => {
  const payload = { system: [{ type: 'text', text: CLAUDE_CODE_LINE }] };
  const s = section('ultra', SHRINK_NOTE);
  assert.equal(addToSystem(payload, s), true);
  assert.equal(addToSystem(payload, s), true);
  assert.equal(payload.system.length, 2);
  assert.equal(payload.system[0]!.text, CLAUDE_CODE_LINE);
});

test('reminder lines are stable per message', () => {
  const memory = new Map<string, string>();
  const p1 = { messages: [{ role: 'user', content: 'hi' }] };
  assert.equal(remind(p1, '[mumble] r', memory, ' fb').fresh, true);
  const p2 = { messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'x' }, { role: 'user', content: 'next' }] };
  remind(p2, '[mumble] r', memory, '');
  assert.equal(p2.messages[0]!.content, 'hi\n\n[mumble] r fb');
  assert.equal(p2.messages[2]!.content, 'next\n\n[mumble] r');
});

test('voice switch and STE feedback', () => {
  assert.equal(parseSwitch('/mumble ultra'), 'ultra');
  assert.equal(parseSwitch('what is mumble'), null);
  const lex = lexicon({ source: 't', approved: ['use'], rejected: { utilize: { pos: ['v'], alt: ['use'] } } });
  assert.match(feedback('ste', measure('We utilize it. `utilize` in code is fine.', lex), lex), /utilize->use/);
  assert.equal(feedback('ste', measure('Use it.', lex), lex), '');
});
