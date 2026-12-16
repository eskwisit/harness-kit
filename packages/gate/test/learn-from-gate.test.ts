import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Plugin, Proof } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { learnFromGate, type LearnContext } from '../src/learn-from-gate.ts';
import { readPending } from '../src/pending.ts';
import { commonFolder, signature } from '../src/signature.ts';

let n = 0;
const session = () => `learn-${process.pid}-${Date.now()}-${n++}`;
const fail = (out: string, name = 'lint'): Proof => ({ role: 'implementer', base: 'HEAD', tree: '', ok: false, at: '', steps: [{ name: 'checks', ok: true, ms: 0, out: '' }, { name, ok: false, ms: 0, out }] });
const pass = (names = ['checks', 'lint']): Proof => ({ role: 'implementer', base: 'HEAD', tree: '', ok: true, at: '', steps: names.map((name) => ({ name, ok: true, ms: 0, out: '' })) });
const ctx = (root: string, over: Partial<LearnContext> = {}): LearnContext => ({ root, role: 'implementer', session: session(), worker: false, hk: 'pnpm hk', changed: ['src/a.ts'], plugins: [], ...over });
const lint = (file: string, line: number, rule: string) => `/abs/${file}\n  ${line}:5  error  Unexpected any  ${rule}\n`;

test('the same error in another file and line gives the same signature', () => {
  const a = signature('lint', lint('src/a.ts', 3, '@typescript-eslint/no-explicit-any'));
  const b = signature('lint', lint('lib/deep/b.ts', 99, '@typescript-eslint/no-explicit-any'));
  assert.equal(a.sig, b.sig);
  assert.match(a.sig, /^[0-9a-f]{12}$/);
  assert.match(a.text, /no-explicit-any$/);
});

test('another rule, check or TS code gives another signature', () => {
  const base = signature('lint', lint('a.ts', 1, 'no-var')).sig;
  assert.notEqual(base, signature('lint', lint('a.ts', 1, 'no-let')).sig);
  assert.notEqual(base, signature('test', lint('a.ts', 1, 'no-var')).sig);
  const ts = (code: string) => `\u001B[31msrc/x.ts(4,2): error ${code}: Type 'a' is not assignable to type 'b'.\u001B[0m`;
  assert.equal(signature('build', ts('TS2322')).sig, signature('build', ts('TS2322').replace('x.ts(4,2)', 'y.ts(9,1)')).sig);
  assert.notEqual(signature('build', ts('TS2322')).sig, signature('build', ts('TS2345')).sig);
});

test('a finding of the checks step drops its file and line', () => {
  assert.equal(signature('checks', 'src/a.ts:4 comments: no comments').sig, signature('checks', 'src/b.ts comments: no comments').sig);
});

test('common folder of paths', () => {
  assert.equal(commonFolder(['a/b/c.ts', 'a/b/d/e.ts']), 'a/b');
  assert.equal(commonFolder(['a/x.ts', 'b/y.ts']), '.');
  assert.equal(commonFolder(['a/b/c.ts']), 'a/b');
});

test('a failure prints the known trap lines that plugins recall', () => {
  const r = repo({ 'src/a.ts': 'x\n' });
  const seen: unknown[] = [];
  const plugin: Plugin = { recall: (_root, q) => (seen.push(q), ['use unknown instead of any']) };
  const c = ctx(r.root, { plugins: [plugin] });
  const lines = learnFromGate(fail(lint('src/a.ts', 3, 'no-explicit-any')), c);
  assert.deepEqual(lines, ['known trap: use unknown instead of any']);
  assert.deepEqual((seen[0] as { paths: string[] }).paths, ['src/a.ts']);
  assert.deepEqual(readPending(c.session), []);
});

test('an unknown failure stays pending, and a pass prompts and clears it', () => {
  const r = repo({ 'src/a.ts': 'x\n' });
  mkdirSync(join(r.root, 'src/deep'), { recursive: true });
  writeFileSync(join(r.root, 'src/deep/b.ts'), 'x\n');
  const c = ctx(r.root);
  const out = `${r.root}/src/deep/b.ts\n  3:1  error  Unexpected any  no-explicit-any\n`;
  assert.deepEqual(learnFromGate(fail(out), c), []);
  const [p] = readPending(c.session);
  assert.deepEqual(p?.paths, ['src/deep/b.ts']);
  assert.deepEqual(learnFromGate(pass(['checks']), c), []);
  const lines = learnFromGate(pass(), c);
  assert.equal(lines.length, 1);
  assert.equal(lines[0], `gate failed earlier: lint: ${p!.text}. Record the fix: pnpm hk notes add "<cause> -> <fix>" --path src/deep --sig ${p!.sig}`);
  assert.deepEqual(readPending(c.session), []);
  assert.deepEqual(learnFromGate(pass(), c), []);
});

test('pending keeps the newest 5', () => {
  const c = ctx(repo({ 'a.ts': 'x\n' }).root);
  for (let i = 0; i < 7; i++) learnFromGate(fail(`  1:1  error  Bad  rule-${i}\n`), c);
  const rules = readPending(c.session).map((f) => f.text.split(' ').at(-1));
  assert.deepEqual(rules, ['rule-2', 'rule-3', 'rule-4', 'rule-5', 'rule-6']);
});

test('a worker gets recall lines but no pending and no prompt', () => {
  const r = repo({ 'a.ts': 'x\n' });
  const plugin: Plugin = { recall: () => ['fix it'] };
  const c = ctx(r.root, { worker: true, plugins: [plugin] });
  assert.deepEqual(learnFromGate(fail('  1:1  error  Bad  r\n'), c), ['known trap: fix it']);
  assert.deepEqual(readPending(c.session), []);
  const other = ctx(r.root, { session: c.session });
  learnFromGate(fail('  1:1  error  Bad  r\n'), other);
  assert.deepEqual(learnFromGate(pass(), c), []);
  assert.equal(readPending(c.session).length, 1);
});

test('sessions do not share pending failures', () => {
  const r = repo({ 'a.ts': 'x\n' });
  const one = ctx(r.root);
  const two = ctx(r.root);
  learnFromGate(fail('  1:1  error  Bad  r\n'), one);
  assert.deepEqual(learnFromGate(pass(), two), []);
  assert.equal(readPending(one.session).length, 1);
  assert.equal(learnFromGate(pass(), one).length, 1);
});
