import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commit, scopeOf, validate } from '../src/commit.ts';
import { execFileSync } from 'node:child_process';
import { detect, jj, jjSigning } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';

const base = detect('/nonexistent');
const profile = { ...base, commit: { types: ['feat', 'fix', 'chore'], scopes: ['ui', 'trading'], sign: false }, ste: { ...base.ste, terms: ['quote', 'size', 'cursor', 'position', 'alias', 'canvas', 'seed', 'header'] } };


test('accepts a conventional subject', () => {
  assert.deepEqual(validate('feat(ui): add quote header', profile), []);
  assert.deepEqual(validate('fix(ui,trading)!: remove the selector\n# comment\n', profile), []);
});

test('rejects body, AI mentions, bad type, scope and style', () => {
  const errors = validate('Feature(web): Added stuff.\n\nCo-Authored-By: Claude <noreply@anthropic.com>', profile);
  assert.ok(errors.some((e) => e.includes('subject line only')));
  assert.ok(errors.some((e) => e.includes('AI')));
  assert.ok(errors.some((e) => e.includes('format')));
  const style = validate('feat(web): Added stuff.', profile);
  assert.ok(style.some((e) => e.includes('scope "web"')));
  assert.ok(style.some((e) => e.includes('lowercase')));
  assert.ok(style.some((e) => e.includes('period')));
  assert.ok(style.some((e) => e.includes('imperative')));
});

test('scope from path', () => {
  assert.equal(scopeOf('packages/trading/x.ts', profile), 'trading');
  assert.equal(scopeOf('libraries/ui/a.ts', profile), 'ui');
  assert.equal(scopeOf('pnpm-lock.yaml', profile), 'deps');
  assert.equal(scopeOf('README.md', profile), 'workspace');
});

test('no false positives on common words', () => {
  assert.deepEqual(validate('fix(ui): seed cursor position', profile), []);
  assert.deepEqual(validate('feat(ui): alias canvas size', profile), []);
});

test('jj mode commits only the given paths', () => {
  const r = repo({ 'a.txt': 'a\n' });
  colocate(r.root);
  r.write({ 'src/one.ts': '1\n', 'two.ts': '2\n' });
  const p = r.profile({ vcs: 'jj', commit: { types: ['feat'], scopes: [], sign: false } });
  assert.match(commit(p, 'feat: add one', ['src']), / feat: add one$/);
  assert.equal(jj(r.root, ['diff', '--name-only', '-r', '@-']), 'src/one.ts');
  assert.equal(jj(r.root, ['diff', '--name-only', '-r', '@']), 'two.ts');
  assert.throws(() => commit(p, 'feat: add one', ['src']), /no change in: src/);
  assert.throws(() => commit({ ...p, root: repo().root }, 'feat: add one', ['x']), /\.jj is missing/);
});

test('a commit is signed: without a working gpg, hk commit fails and makes no commit', () => {
  const r = repo({ 'a.txt': 'a\n' });
  execFileSync('git', ['config', 'gpg.program', 'false'], { cwd: r.root });
  r.write({ 'b.txt': 'b\n' });
  const p = r.profile({ commit: { types: ['feat'], scopes: [], sign: true } });
  assert.throws(() => commit(p, 'feat: add b', ['b.txt']), /the commit was not signed/);
  assert.equal(execFileSync('git', ['rev-list', '--count', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).trim(), '1');
});

test('jj signs with the gpg program and the key of git', () => {
  const r = repo();
  execFileSync('git', ['config', 'gpg.program', '/opt/gpg2'], { cwd: r.root });
  execFileSync('git', ['config', 'user.signingkey', 'ABC123'], { cwd: r.root });
  assert.deepEqual(jjSigning(r.root).filter((a) => a !== '--config'), ['user.name=t', 'user.email=t@t', 'signing.behavior=own', 'signing.backend=gpg', 'signing.backends.gpg.program=/opt/gpg2', 'signing.key=ABC123']);
});
