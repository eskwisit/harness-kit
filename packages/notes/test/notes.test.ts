import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { checkNotes } from '../src/check.ts';
import { migrateOld } from '../src/migrate.ts';
import { add, commonScope, learn, list, MAX_GOTCHAS, remove, select, typeOf } from '../src/notes.ts';

test('the type of a file: spec, extension or any', () => {
  assert.equal(typeOf('libs/ui/a.component.spec.ts'), 'spec');
  assert.equal(typeOf('src/a.test.js'), 'spec');
  assert.equal(typeOf('src/a.ts'), 'ts');
  assert.equal(typeOf('Makefile'), 'any');
});

test('a file gets the gotchas of each folder above it, for its type and for all types, root first', () => {
  const r = repo({ 'libs/ui/button.ts': '', 'libs/ui/button.spec.ts': '' });
  add(r.root, { text: 'root trap -> root fix', path: '.' });
  add(r.root, { text: 'ts trap -> ts fix', path: 'libs/x.ts' });
  add(r.root, { text: 'ui trap -> ui fix', path: 'libs/ui/button.ts' });
  add(r.root, { text: 'spec trap -> spec fix', path: 'libs/ui/button.spec.ts' });
  assert.deepEqual(select(r.root, ['libs/ui/button.ts']).map((g) => g.text), ['root trap -> root fix', 'ts trap -> ts fix', 'ui trap -> ui fix']);
  assert.deepEqual(select(r.root, ['libs/ui/button.spec.ts']).map((g) => g.text), ['root trap -> root fix', 'spec trap -> spec fix']);
  assert.ok(existsSync(join(r.root, '.agents/notes/libs/ui/ts.md')));
});

test('add keeps the form cause -> fix, skips a copy and keeps a maximum', () => {
  const r = repo();
  assert.throws(() => add(r.root, { text: 'no arrow', path: 'a.ts' }), /cause/);
  add(r.root, { text: 'a -> b', path: 'a.ts' });
  add(r.root, { text: 'a -> b', path: 'a.ts' });
  assert.equal(list(r.root).length, 1);
  for (let i = 0; i < MAX_GOTCHAS; i++) add(r.root, { text: `t${i} -> f`, path: 'a.ts' });
  assert.equal(list(r.root).length, MAX_GOTCHAS);
  assert.ok(!list(r.root).some((g) => g.text === 'a -> b'));
  assert.equal(remove(r.root, '.agents/notes/ts.md', 't0 '), 1);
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

test('check: file name, gotcha form and maximum', () => {
  const read = (f: string) => ({ '.agents/notes/x/ts.md': '# ts\n\n- a -> b (2026-01-01)\n', '.agents/notes/bad.md': '- no arrow (2026-01-01)\n', '.agents/notes/Ts.md': '' })[f] ?? '';
  assert.deepEqual(checkNotes(['.agents/notes/x/ts.md'], read), []);
  assert.match(checkNotes(['.agents/notes/bad.md'], read)[0]?.message ?? '', /cause/);
  assert.match(checkNotes(['.agents/notes/Ts.md'], read)[0]?.message ?? '', /name the file/);
});
