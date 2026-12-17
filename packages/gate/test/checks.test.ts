import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runChecks } from '../src/checks/index.ts';
import { snapshot } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';

const run = (r: ReturnType<typeof repo>, only: string[], extra = {}) =>
  runChecks(r.profile(extra), snapshot(r.root, 'HEAD'), { only });

test('comments: flags new comments, keeps triple-slash references and URLs in strings', () => {
  const r = repo();
  r.write({ 'a.ts': '/// <reference path="x" />\n// note\nconst u = "http://a//b";\n/* block */\n' });
  const f = run(r, ['comments']);
  assert.deepEqual(f.map((x) => x.line), [2, 4]);
});

test('comments: ignores old comments in a modified file', () => {
  const r = repo({ 'a.ts': '// old\nexport const a = 1;\n' });
  r.write({ 'a.ts': '// old\nexport const a = 2;\n' });
  assert.equal(run(r, ['comments']).length, 0);
});

test('comments: scss line and block comments, not url(//)', () => {
  const r = repo();
  r.write({ 'a.scss': '.a { background: url(//x/y.png); } // c\n/* b */\n' });
  assert.equal(run(r, ['comments']).length, 2);
});

test('bypass: flags disable markers, focused tests and any', () => {
  const r = repo();
  r.write({ 'a.spec.ts': "it.only('x', () => {});\nconst a: any = 1;\n", 'b.ts': 'const x = 1 as any;\n' });
  const f = run(r, ['bypass']).map((x) => `${x.file}:${x.line}`);
  assert.deepEqual(f.sort(), ['a.spec.ts:1', 'a.spec.ts:2', 'b.ts:1']);
});

test('limits: file and function length', () => {
  const r = repo();
  const body = Array.from({ length: 45 }, (_, i) => `  const v${i} = ${i};`).join('\n');
  r.write({ 'a.ts': `export function big() {\n${body}\n}\n` });
  const f = run(r, ['limits'], { limits: { ts: 30, fn: 40, html: 80, scss: 120, spec: 300, md: 60 } });
  assert.equal(f.length, 2);
});

test('limits: markdown for the llm has the llm limit, other markdown the md limit', () => {
  const r = repo();
  const text = `${'line\n'.repeat(50)}`;
  r.write({ '.claude/skills/x/SKILL.md': text, 'AGENTS.md': text, 'docs/guide.md': text });
  const f = run(r, ['limits'], { limits: { ts: 30, fn: 40, html: 80, scss: 120, spec: 300, md: 60, llm: 40 } });
  assert.deepEqual(f.map((x) => x.file).sort(), ['.claude/skills/x/SKILL.md', 'AGENTS.md']);
  assert.match(f[0]!.message, /50 lines, max 40 for llm: split it/);
});

test('naming: kebab of class, no dot suffix, no Component suffix', () => {
  const r = repo();
  r.write({
    'x/quote-header.ts': 'export class QuoteHeader {}\n',
    'x/price-tag.ts': 'export class PriceLabel {}\n',
    'x/old.component.ts': 'export class Old {}\n',
    'x/user-card.ts': 'export class UserCardComponent {}\n',
    'x/quote-model.ts': 'export interface A {}\nexport const B = 1;\n',
  });
  const f = run(r, ['naming']).map((x) => x.file).sort();
  assert.deepEqual(f, ['x/old.component.ts', 'x/price-tag.ts', 'x/user-card.ts']);
});

test('protected and scope', () => {
  const r = repo();
  r.write({ 'harness.json': '{}', 'eslint.config.cjs': '', 'src/a.ts': '' });
  const prof = r.profile();
  const snap = snapshot(r.root, 'HEAD');
  const f = runChecks(prof, snap, { only: ['protected'], scopes: [['src/**']] });
  assert.deepEqual(f.map((x) => `${x.check}:${x.file}`).sort(), ['protected:eslint.config.cjs', 'protected:harness.json', 'scope:eslint.config.cjs', 'scope:harness.json']);
});

test('scope: ** covers dot folders', () => {
  const r = repo();
  r.write({ '.agents/x.md': '', '.gitea/ci.yml': '', 'src/a.ts': '' });
  const f = runChecks(r.profile(), snapshot(r.root, 'HEAD'), { only: ['protected'], scopes: [['**']] });
  assert.deepEqual(f.filter((x) => x.check === 'scope'), []);
});

test('deny: flags a changed existing file, not a new file', () => {
  const r = repo({ 'a/old.html': '<p>a</p>\n' });
  r.write({ 'a/old.html': '<p>b</p>\n', 'a/new.html': '<p>c</p>\n', 'a/x.ts': '' });
  const f = runChecks(r.profile(), snapshot(r.root, 'HEAD'), { only: ['protected'], role: 'implementer', deny: ['**/*.html'] });
  assert.deepEqual(f.filter((x) => x.check === 'deny').map((x) => x.file), ['a/old.html']);
});

test('comments: regex literals with slashes are not comments', () => {
  const r = repo();
  r.write({ 'a.ts': 'export const re = /\\/i18n\\//;\nexport const b = 1;\n' });
  assert.equal(run(r, ['comments']).length, 0);
});

test('limits: a long legacy file that shrinks passes, one that grows fails', () => {
  const long = (n: number) => Array.from({ length: n }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n';
  const r = repo({ 'a.ts': long(50), 'b.ts': long(50) });
  r.write({ 'a.ts': long(45), 'b.ts': long(55) });
  const lim = { limits: { ts: 30, fn: 40, html: 80, scss: 120, spec: 300, md: 60 } };
  assert.deepEqual(run(r, ['limits'], lim).map((f) => f.file), ['b.ts']);
});

test('bypass: lines that start with ++ and paths with spaces map to the right file', () => {
  const r = repo({ 'a b.ts': 'export const a = 1;\n' });
  r.write({ 'a b.ts': 'export const a = 1;\n++x;\nconst y: any = 2;\n' });
  assert.deepEqual(run(r, ['bypass']).map((f) => `${f.file}:${f.line}`), ['a b.ts:3']);
});

test('comments: JSDoc allowed only on exported declarations and public methods', () => {
  const r = repo();
  r.write({
    'a.ts': [
      '/** Adds two numbers. */',
      'export function add(a: number, b: number): number {',
      '  /** inner */',
      '  return a + b;',
      '}',
      '/** Not exported helper. */',
      'function hidden() {}',
      'export class Box {',
      '  /** Opens the box. */',
      '  open(): void {}',
      '  /** Private detail. */',
      '  private shut(): void {}',
      '}',
      '',
    ].join('\n'),
  });
  assert.deepEqual(run(r, ['comments']).map((f) => f.line), [3, 6, 11]);
});

test('docs: summary, params, returns, no types, no history, known tags', () => {
  const r = repo();
  r.write({
    'a.ts': [
      'export function none(a: number): number {',
      '  return a;',
      '}',
      '/**',
      ' * Gives the sum of two numbers.',
      ' * @param a - The first number.',
      ' * @param {number} b - The second number.',
      ' * @returns The sum.',
      ' */',
      'export function add(a: number, b: number): number {',
      '  return a + b;',
      '}',
      '/** Added for JIRA-12 because we now need it. @param x @todo later */',
      'export const mul = (x: number, y: number): number => x * y;',
      '',
    ].join('\n'),
  });
  const msgs = run(r, ['docs']).map((f) => f.message);
  assert.ok(msgs.some((m) => m.startsWith('none: add a JSDoc')));
  assert.ok(msgs.some((m) => m === 'add: remove the {type} from @param b: TypeScript gives it'));
  assert.ok(msgs.some((m) => m.startsWith('mul: describe what it does, not the change history')));
  assert.ok(msgs.some((m) => m === 'mul: add @param y'));
  assert.ok(msgs.some((m) => m === 'mul: describe @param x'));
  assert.ok(msgs.some((m) => m === 'mul: add @returns with a description'));
  assert.ok(msgs.some((m) => m.startsWith('mul: tag @todo is not allowed')));
  assert.equal(msgs.filter((m) => m.startsWith('add:')).length, 1);
});

test('the checks of the plugins run without the checks list, and ! turns a check off', () => {
  const r = repo();
  r.write({ 'a.ts': 'export const a = 1;\n' });
  const site = () => [{ check: 'site', file: 'a.ts', message: 'site drift' }];
  const names = (checks: string[]) => runChecks(r.profile({ checks }), snapshot(r.root, 'HEAD'), { extra: { site } }).map((f) => f.check);
  assert.deepEqual(names([]), ['site']);
  assert.deepEqual(names(['!site']), []);
});

test('scope and deny: note files are in the scope of each role', () => {
  const r = repo();
  r.write({ '.agents/notes/src/gotcha.md': '', 'src/a.ts': '' });
  const f = runChecks(r.profile(), snapshot(r.root, 'HEAD'), { role: 'x', scopes: [['src/**']], deny: ['**/*.md'] });
  assert.deepEqual(f.filter((x) => x.check === 'scope' || x.check === 'deny'), []);
});
