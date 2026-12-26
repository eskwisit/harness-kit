import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { lexicon } from '@eskwisit/ste';
import { feedback, measure } from '../src/discipline.ts';
import { addToSystem, CLAUDE_CODE_LINE, remind } from '../src/payload.ts';
import { shrinkDeep, shrinkText } from '../src/shrink.ts';
import { parseSwitch, section, SHRINK_NOTE } from '../src/voice.ts';

test('shrink keeps head, tail and error lines', () => {
  const lines = Array.from({ length: 300 }, (_, i) => (i === 150 ? 'Error: boom' : `line ${i} ${'x'.repeat(90)}`));
  const out = shrinkText(lines.join('\n'))!;
  assert.ok(out.includes('Error: boom'));
  assert.ok(out.includes('line 0 '));
  assert.ok(out.includes('line 299 '));
  assert.ok(out.length < lines.join('\n').length);
  assert.equal(shrinkText('short'), null);
});

test('shrinkDeep keeps the object shape', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'mumble-deep-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const big = Array.from({ length: 300 }, (_, i) => `l${i} ${'y'.repeat(90)}`).join('\n');
  const r = shrinkDeep('test', { stdout: big, stderr: '', interrupted: false }, undefined, cwd);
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

test('a passing test log loses only the names of the tests, a failing one loses nothing', () => {
  const names = Array.from({ length: 30 }, (_, i) => `✔ case ${i} throws an error when the input is bad (1.2ms)`);
  const summary = ['ℹ tests 30', 'ℹ pass 30', 'ℹ fail 0'];
  const pass = ['> build ok', ...names, ...summary, ' M src/a.ts'].join('\n');
  assert.equal(shrinkText(pass), ['> build ok', '[mumble] 30 lines of passing tests elided', ...summary, ' M src/a.ts'].join('\n'));
  assert.equal(shrinkText(pass.replace('ℹ fail 0', 'ℹ fail 2')), null);
  assert.equal(shrinkText(names.join('\n')), null);
  const vitest = [...Array.from({ length: 30 }, (_, i) => ` ✓ src/a${i}.spec.ts (3 tests) 4ms`), ' Test Files  30 passed (30)', '      Tests  90 passed (90)'].join('\n');
  assert.equal(shrinkText(vitest), '[mumble] 30 lines of passing tests elided\n Test Files  30 passed (30)\n      Tests  90 passed (90)');
});

test('no voice asks for fewer facts, also after a long reply', () => {
  for (const voice of ['ste', 'mumble', 'ultra'] as const) {
    assert.match(section(voice, ''), /Cut words, not facts/);
    assert.equal(feedback(voice, measure('Tests pass. '.repeat(2000), null), null), '');
  }
});

test('the ultra voice uses few words and does not say caveman, the STE voice applies to prose only', () => {
  assert.doesNotMatch(section('ultra', ''), /caveman/i);
  assert.match(section('ultra', ''), /Few words, all facts/);
  assert.match(section('ultra', ''), /X -> Y/);
  assert.match(section('ste', ''), /prose only/);
  assert.match(section('ste', ''), /already -> before/);
});
