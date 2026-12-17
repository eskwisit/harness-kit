import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { checkNotes } from '../src/check.ts';
import { migrateOld } from '../src/migrate.ts';
import { plugin } from '../src/plugin.ts';
import { MAX_GOTCHAS, serialize, typeOf } from '../src/gotcha.ts';
import { add, commonScope, learn, remove, select } from '../src/notes.ts';
import { list } from '../src/store.ts';

test('the type of a file: spec, extension or any', () => {
  assert.equal(typeOf('libs/ui/a.component.spec.ts'), 'spec');
  assert.equal(typeOf('src/a.test.js'), 'spec');
  assert.equal(typeOf('src/a.ts'), 'ts');
  assert.equal(typeOf('Makefile'), 'any');
});

test('the file title names the file type, or all files for the type any', () => {
  const g = [{ scope: 'libs', type: 'any', text: 'a -> b', date: '2026-01-01', seen: 1 }];
  assert.match(serialize(g, 'libs', 'any'), /^# Gotchas for all files in libs\n/);
  assert.match(serialize(g, '', 'ts'), /^# Gotchas for ts files in the repo root\n/);
});

test('a file gets the gotchas of each folder above it, for its type and for all types, deepest first', () => {
  const r = repo({ 'libs/ui/button.ts': '', 'libs/ui/button.spec.ts': '' });
  add(r.root, { text: 'root trap -> root fix', path: '.' });
  add(r.root, { text: 'ts trap -> ts fix', path: 'libs/x.ts' });
  add(r.root, { text: 'ui trap -> ui fix', path: 'libs/ui/button.ts' });
  add(r.root, { text: 'spec trap -> spec fix', path: 'libs/ui/button.spec.ts' });
  assert.deepEqual(select(r.root, ['libs/ui/button.ts']).map((g) => g.text), ['ui trap -> ui fix', 'ts trap -> ts fix', 'root trap -> root fix']);
  assert.deepEqual(select(r.root, ['libs/ui/button.spec.ts']).map((g) => g.text), ['spec trap -> spec fix', 'root trap -> root fix']);
  assert.ok(existsSync(join(r.root, '.agents/notes/libs/ui/ts.md')));
});

test('add keeps the form cause -> fix, moves a copy to the end and keeps a maximum', () => {
  const r = repo();
  assert.throws(() => add(r.root, { text: 'no arrow', path: 'a.ts' }), /cause/);
  add(r.root, { text: 'a -> b', path: 'a.ts' });
  add(r.root, { text: 'c -> d', path: 'a.ts' });
  assert.equal(add(r.root, { text: 'a -> b', path: 'a.ts' }).refreshed, true);
  assert.deepEqual(list(r.root).map((g) => g.text), ['c -> d', 'a -> b']);
  for (let i = 0; i < MAX_GOTCHAS - 1; i++) add(r.root, { text: `t${i} -> f`, path: 'a.ts' });
  assert.equal(list(r.root).length, MAX_GOTCHAS);
  assert.ok(!list(r.root).some((g) => g.text === 'c -> d'));
  assert.ok(list(r.root).some((g) => g.text === 'a -> b'));
  assert.equal(remove(r.root, '.agents/notes/ts.md', 't0 '), 1);
});

test('select takes the newest gotcha of each folder in turn, until the limit', () => {
  const r = repo();
  for (const s of ['', 'a', 'a/b']) for (let i = 0; i < 5; i++) add(r.root, { text: `${s || 'root'} ${i} -> f`, path: `${s}/`, type: 'ts', folder: true });
  add(r.root, { text: 'root 0 -> f', path: 'a/b/', type: 'ts', folder: true });
  const got = select(r.root, ['a/b/x.ts'], 5).map((g) => g.text);
  assert.deepEqual(got, ['root 0 -> f', 'a 4 -> f', 'root 4 -> f', 'a/b 4 -> f', 'a 3 -> f']);
  assert.equal(select(r.root, ['a/b/x.ts']).length, 15);
});

test('a lesson goes to the common folder of the changed files, one gotcha for each type', () => {
  const r = repo();
  assert.equal(commonScope(['libs/a/x.ts', 'libs/a/b/y.ts']), 'libs/a');
  const made = learn(r.root, { paths: ['libs/a/x.ts', 'libs/a/b/y.ts', 'libs/a/x.spec.ts', '.agents/notes/ts.md'], text: 'cause -> fix' });
  assert.deepEqual(made.map((g) => `${g.scope} ${g.type}`), ['libs/a ts', 'libs/a spec']);
});

test('migrate moves the old notes into the tree and drops the retired ones', () => {
  const r = repo();
  const dir = join(r.root, '.agents/notes/decisions');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'a.md'), '---\ntitle: Use signals\npaths: ["libs/ui/**/*.ts"]\nstatus: active\ncreated: 2026-01-01\n---\nNo RxJS state.\n');
  writeFileSync(join(dir, 'b.md'), '---\ntitle: Old\npaths: ["**"]\nstatus: retired\ncreated: 2026-01-01\n---\nGone.\n');
  assert.deepEqual(migrateOld(r.root).map((g) => `${g.scope} ${g.type} ${g.text}`), ['libs/ui ts Use signals -> No RxJS state.']);
  assert.ok(!existsSync(dir));
});

test('the start step of the plugin moves the old notes, and then has nothing to do', () => {
  const r = repo();
  const dir = join(r.root, '.agents/notes/gotchas');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'a.md'), '---\ntitle: Use signals\npaths: ["libs/ui/**/*.ts"]\nstatus: active\n---\nNo RxJS state.\n');
  assert.deepEqual(plugin.start?.(r.root), ['hk moved 1 gotchas from the old notes format into the gotcha tree.']);
  assert.deepEqual(plugin.start?.(r.root), []);
});

test('check: file name, gotcha form and maximum', () => {
  const read = (f: string) => ({ '.agents/notes/x/ts.md': '# ts\n\n- a -> b (2026-01-01)\n', '.agents/notes/bad.md': '- no arrow (2026-01-01)\n', '.agents/notes/Ts.md': '' })[f] ?? '';
  assert.deepEqual(checkNotes(['.agents/notes/x/ts.md'], read), []);
  assert.match(checkNotes(['.agents/notes/bad.md'], read)[0]?.message ?? '', /cause/);
  assert.match(checkNotes(['.agents/notes/Ts.md'], read)[0]?.message ?? '', /name the file/);
});

test('rules type adds an override line by rule id', () => {
  const { root } = repo({});
  const r = add(root, { text: 'a11y.name: off', path: 'src', type: 'rules', folder: true });
  assert.equal(r.gotcha.type, 'rules');
  assert.throws(() => add(root, { text: 'no id here', path: 'src', type: 'rules', folder: true }));
  assert.equal(add(root, { text: 'a11y.name: Label it.', path: 'src', type: 'rules', folder: true }).refreshed, true);
  assert.deepEqual(checkNotes(['.agents/notes/src/rules.md'], (f) => readFileSync(join(root, f), 'utf8')), []);
});
