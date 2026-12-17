import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProse, hintLine, lexicon, loadDictionary, parse, rejection, sentences, STE_HINTS } from '../src/index.ts';

const lex = lexicon({
  source: 't',
  approved: ['remove', 'removes', 'removed', 'use', 'think', 'is', 'are', 'the', 'make', 'sure'],
  rejected: { utilize: { pos: ['v'], alt: ['use'] }, consider: { pos: ['v'], alt: ['think'] }, cover: { pos: ['v'], alt: ['include'] }, amount: { pos: ['n'], alt: ['quantity'] } },
});
const opts = { lexicon: lex, terms: new Set(['Nx']) };

test('flags rejected words with alternatives and inflections', () => {
  const msgs = checkProse('We utilized it and considered the amount.\n', opts).map((i) => i.message);
  assert.deepEqual(msgs, ['"utilized" is not STE, use: use', '"considered" is not STE, use: think', '"amount" is not STE, use: quantity']);
});

test('allows a verb-only rejected word used as a noun', () => {
  assert.equal(checkProse('Remove the cover.\n', opts).length, 0);
});

test('sentence length, contractions and code spans', () => {
  const long = `${'word '.repeat(26).trim()}.`;
  const msgs = checkProse(`${long}\n\nIt's \`utilize()\` here.\n`, opts).map((i) => i.message);
  assert.equal(msgs.length, 2);
  assert.match(msgs[0]!, /26 words, max 25/);
  assert.match(msgs[1]!, /contraction/);
});

test('markdown: skips fences, splits tables', () => {
  const s = sentences('# Title\n\n```\nutilize\n```\n\n| a | b |\n|---|---|\n| one | two |\n');
  assert.deepEqual(s.map((x) => x.text), ['Title', 'a', 'b', 'one', 'two']);
});

test('dictionary parse: approved forms, rejected alternatives, split headwords', () => {
  const rows = [
    { y: 9, word: 'BE (v),', alt: '' },
    { y: 8, word: 'IS, WAS,', alt: '' },
    { y: 7, word: '(also ARE, WERE)', alt: '' },
    { y: 6, word: 'consider (v)', alt: 'THINK (v)' },
    { y: 5, word: 'BECAUSE OF', alt: '' },
    { y: 4, word: '(prep)', alt: '' },
    { y: 3, word: 'considerable (adj)', alt: 'LARGE (adj)' },
    { y: 2, word: '', alt: 'IMPORTANT (adj)' },
  ];
  const d = parse(rows, 't');
  assert.deepEqual(d.approved, ['are', 'be', 'because of', 'is', 'was', 'were']);
  assert.deepEqual(d.rejected, { consider: { pos: ['v'], alt: ['think'] }, considerable: { pos: ['adj'], alt: ['large', 'important'] } });
});

test('the ASD-STE100 dictionary ships with the package', async () => {
  const { loadDictionary } = await import('../src/index.ts');
  process.env['HK_STE_DICT'] = '/nonexistent.json';
  const d = loadDictionary();
  assert.ok(d.approved.length > 1000);
  assert.deepEqual(d.rejected['utilize']?.alt, ['use']);
});

test('hints: each key is rejected and each hint word is approved', () => {
  const dict = loadDictionary('/no/such/file.json');
  const ok = new Set(dict.approved);
  for (const [word, alt] of Object.entries(STE_HINTS)) {
    assert.ok(dict.rejected[word], `${word} is not in the rejected list`);
    for (const w of alt.flatMap((a) => a.split(' '))) assert.ok(ok.has(w), `${word} -> ${w} is not approved`);
  }
});

test('hints replace the alternatives of the dictionary', () => {
  const lex = lexicon({ source: 't', approved: [], rejected: { already: { pos: ['adv'], alt: ['in progress'] } } });
  assert.deepEqual(rejection(lex, 'already'), ['before']);
  assert.match(hintLine(2), /^now -> at this time, still -> continue to$/);
});

test('flags a rejected -ize verb after a determiner', () => {
  assert.equal(checkProse('Remove the utilize.\n', opts).length, 1);
});
