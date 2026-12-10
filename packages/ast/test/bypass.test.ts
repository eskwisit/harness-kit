import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { snapshot } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { bypass } from '../src/bypass.ts';
import { plugin } from '../src/plugin.ts';

const run = (r: ReturnType<typeof repo>) =>
  bypass({ profile: r.profile(), snap: snapshot(r.root, 'HEAD'), read: (p) => readFileSync(join(r.root, p), 'utf8'), list: () => [] }).map(
    (f) => `${f.file}:${f.line} ${f.message}`,
  );

test('flags focused tests, any types and disable comments', () => {
  const r = repo();
  r.write({
    'a.spec.ts': "it.only('x', () => {});\nconst a: any = 1;\n// eslint-disable-next-line\nxit('y', () => {});\n",
    'b.ts': 'const x = 1 as any;\nconst y = <any>x;\n',
  });
  assert.deepEqual(run(r).sort(), [
    'a.spec.ts:1 focused or skipped test is not allowed',
    'a.spec.ts:2 any type is not allowed',
    'a.spec.ts:3 lint disable is not allowed',
    'a.spec.ts:4 focused or skipped test is not allowed',
    'b.ts:1 any type is not allowed',
    'b.ts:2 any type is not allowed',
  ]);
});

test('ignores markers outside their part of the syntax tree', () => {
  const r = repo();
  r.write({
    'a.ts': [
      "const rule = 'Do not add eslint-disable, @ts-ignore or .only';",
      'const re = /prettier-ignore|<any>|--no-verify/;',
      "const call = 'it.only(x)';",
      '// a comment with the word: any',
      'const company = { any: 1 };',
      '',
    ].join('\n'),
  });
  assert.deepEqual(run(r), []);
});

test('flags a hook bypass in a string or a template', () => {
  const r = repo();
  r.write({ 'a.ts': "run('git', ['commit', '--no-verify']);\nconst env = `HUSKY=0 ${cmd}`;\n" });
  assert.deepEqual(run(r), ['a.ts:1 hook bypass is not allowed', 'a.ts:2 hook bypass is not allowed']);
});

test('gives the line of the marker in a block comment', () => {
  const r = repo();
  r.write({ 'a.ts': '/*\n * @ts-nocheck\n */\nexport const a = 1;\n' });
  assert.deepEqual(run(r), ['a.ts:2 type check bypass is not allowed']);
});

test('parses TSX', () => {
  const r = repo();
  r.write({ 'a.tsx': 'export const A = () => <div>{(x as any).y}</div>;\n' });
  assert.deepEqual(run(r), ['a.tsx:1 any type is not allowed']);
});

test('flags only added lines', () => {
  const r = repo({ 'a.ts': 'const x = 1 as any;\nexport const a = 1;\n' });
  r.write({ 'a.ts': 'const x = 1 as any;\nexport const a = 2;\n' });
  assert.deepEqual(run(r), []);
});

test('checks the lines of other files, without the any type', () => {
  const r = repo();
  r.write({ 'README.md': 'Run `git commit --no-verify`.\nThe value: any text.\n' });
  assert.deepEqual(run(r), ['README.md:1 hook bypass is not allowed']);
});

test('the plugin gives the bypass check', () => {
  assert.equal(plugin.checks?.['bypass'], bypass);
});
