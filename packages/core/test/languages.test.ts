import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { context } from '../src/context.ts';
import { docStyles, languageRules, languages } from '../src/languages.ts';
import { detect } from '../src/profile.ts';
import { hkRules } from '../src/hk-rules.ts';
import { repo } from '../src/testing/repo.ts';

function stack(file: string, text: string) {
  const r = repo({ [file]: text });
  rmSync(join(r.root, 'package.json'));
  return detect(r.root);
}

test('a Node repo gets the JSDoc rule only for its script files', () => {
  const p = repo().profile();
  assert.deepEqual(languages(p).map((l) => l.id), ['ts']);
  assert.match(context(p, ['src/a.ts']), /Write one JSDoc/);
  assert.doesNotMatch(context(p, ['src/a.html']), /JSDoc/);
  assert.match(hkRules(p).join('\n'), /^- Write a doc comment on each exported declaration and public method: JSDoc in TypeScript and JavaScript\. Do not write a doc comment on other code\.$/m);
});

test('a Rust repo gets rustdoc and the Rust bypass markers, not JSDoc', () => {
  const p = stack('Cargo.toml', '[package]\nname = "x"\n');
  assert.equal(p.workspace, 'rust');
  const out = context(p, ['src/lib.rs']);
  assert.match(out, /\/\/\/ doc comment on each pub item/);
  assert.match(out, /#\[allow\(\.\.\.\)\]/);
  assert.doesNotMatch(out, /JSDoc|eslint-disable/);
  assert.equal(docStyles(p), 'rustdoc in Rust');
});

test('a CMake repo is a C++ stack with Doxygen', () => {
  const p = stack('CMakeLists.txt', 'project(x)\n');
  assert.equal(p.workspace, 'cpp');
  assert.equal(p.commands['build'], 'cmake --build build');
  assert.match(context(p, ['include/a.hpp']), /Doxygen comment/);
});

test('a repo without a known language gets the generic rules', () => {
  const p = { ...repo().profile(), workspace: 'make' as const, tools: ['Make'] };
  assert.deepEqual(languageRules(p).map((r) => r.id), ['lang.doc', 'lang.bypass']);
  assert.equal(docStyles(p), 'the doc style of the language');
});
