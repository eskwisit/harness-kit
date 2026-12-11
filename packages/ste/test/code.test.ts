import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkCode, isCodeFile, lexicon } from '../src/index.ts';

const lex = lexicon({ source: 't', approved: ['use', 'the', 'is'], rejected: { utilize: { pos: ['v'], alt: ['use'] }, true: { pos: ['adj'], alt: ['correct'] } } });
const opts = { lexicon: lex, terms: new Set<string>() };

const SOURCE = [
  'const utilize = true;',
  '/**',
  ' * We utilize the value.',
  ' * @param utilize - The value that we utilize.',
  ' * @returns The value.',
  ' * @example utilize(true)',
  ' */',
  `export function canTrade(brokers: FaceBrokers | null | undefined, ${'flag: boolean, '.repeat(12)}stocksOpen: boolean): boolean {`,
  '  return true;',
  '}',
  '/** One line that we utilize. */',
].join('\n');

test('checkCode checks only the doc comments, with the line numbers of the file', () => {
  const issues = checkCode(SOURCE, opts).map((i) => `${i.line} ${i.message}`);
  assert.deepEqual(issues, ['3 "utilize" is not STE, use: use', '4 "utilize" is not STE, use: use', '11 "utilize" is not STE, use: use']);
});

test('checkCode keeps only the sentences on the given lines', () => {
  assert.deepEqual(checkCode(SOURCE, opts, new Set([4])).map((i) => i.line), [4]);
});

test('isCodeFile is true for JavaScript and TypeScript files only', () => {
  assert.deepEqual(['a.ts', 'a.tsx', 'a.mjs', 'a.js', 'a.md', 'a.json'].map(isCodeFile), [true, true, true, true, false, false]);
});
