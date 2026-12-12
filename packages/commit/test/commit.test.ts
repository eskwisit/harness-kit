import assert from 'node:assert/strict';
import { chmodSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { commit, scopeOf, validate } from '../src/commit.ts';
import { orderHint, sortGroups } from '../src/order.ts';
import { execFileSync } from 'node:child_process';
import { detect, jj, jjSigning } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';

const base = detect('/nonexistent');
const profile = { ...base, commit: { types: ['feat', 'fix', 'chore'], scopes: ['ui', 'trading'], sign: false }, ste: { ...base.ste, terms: ['quote', 'size', 'cursor', 'position', 'alias', 'canvas', 'seed', 'header'] } };


test('accepts a conventional subject', () => {
  assert.deepEqual(validate('feat(ui): add quote header', profile), []);
  assert.deepEqual(validate('fix(ui,trading)!: remove the selector\n# comment\n', profile), []);
});

test('accepts a body after a blank line', () => {
  assert.deepEqual(validate('feat(ui): add quote header\n\nShow the quote above the table.', profile), []);
});

test('rejects AI mentions, a bad body, bad type, scope and style', () => {
  const errors = validate('Feature(web): Added stuff.\nCo-Authored-By: Claude <noreply@anthropic.com>', profile);
  assert.ok(errors.some((e) => e.includes('blank line')));
  assert.ok(errors.some((e) => e.includes('AI')));
  assert.ok(errors.some((e) => e.includes('format')));
  assert.ok(validate(`feat(ui): add quote header\n\n${'a'.repeat(101)}`, profile).some((e) => e.includes('100 characters')));
  assert.ok(validate(`feat(ui): add quote header ${'a'.repeat(50)}`, profile).some((e) => e.includes('max 72')));
  const style = validate('feat(web): Added stuff.', profile);
  assert.ok(style.some((e) => e.includes('scope "web"')));
  assert.ok(style.some((e) => e.includes('lowercase')));
  assert.ok(style.some((e) => e.includes('period')));
  assert.ok(style.some((e) => e.includes('imperative')));
});

const FAKE_COMMITLINT = '#!/bin/sh\ncase "$(cat)" in *Bad*) echo "✖   subject must be lower-case [subject-case]"; echo "✖   found 1 problems, 0 warnings"; exit 1;; esac\n';

test('with a commitlint config, commitlint checks the format and the AI rule stays', () => {
  const r = repo({ '.commitlintrc.json': '{}\n', 'node_modules/.bin/commitlint': FAKE_COMMITLINT });
  chmodSync(join(r.root, 'node_modules/.bin/commitlint'), 0o755);
  const p = r.profile({ commit: { types: ['feat'], scopes: [], sign: false } });
  assert.deepEqual(validate('custom: Use a type of the config', p), []);
  assert.deepEqual(validate('feat: Bad subject', p), ['commitlint ✖   subject must be lower-case [subject-case]']);
  assert.ok(validate('feat: add the claude helper', p).some((e) => e.includes('AI')));
});

test('with a commitlint config and no commitlint, the check fails', () => {
  const r = repo({ 'package.json': '{ "commitlint": {} }\n' });
  assert.ok(validate('feat: add a', r.profile({})).some((e) => e.includes('@commitlint/cli is not installed')));
});

test('scope from path', () => {
  assert.equal(scopeOf('packages/trading/x.ts', profile), 'trading');
  assert.equal(scopeOf('libraries/ui/a.ts', profile), 'ui');
  assert.equal(scopeOf('pnpm-lock.yaml', profile), 'deps');
  assert.equal(scopeOf('README.md', profile), 'workspace');
});

test('the summary is not checked for STE', () => {
  assert.deepEqual(validate('fix(ui): utilize cursor position', profile), []);
});

test('no false positives on common words', () => {
  assert.deepEqual(validate('fix(ui): seed cursor position', profile), []);
  assert.deepEqual(validate('feat(ui): alias canvas size', profile), []);
});

test('jj mode commits only the given paths', () => {
  const r = repo({ 'a.txt': 'a\n' });
  colocate(r.root);
  r.write({ 'src/one.ts': '1\n', 'two.ts': '2\n' });
  const p = r.profile({ commit: { types: ['feat'], scopes: [], sign: false } });
  assert.match(commit(p, 'feat: add one', ['src']), / feat: add one$/);
  assert.equal(jj(r.root, ['diff', '--name-only', '-r', '@-']), 'src/one.ts');
  assert.equal(jj(r.root, ['diff', '--name-only', '-r', '@']), 'two.ts');
  assert.throws(() => commit(p, 'feat: add one', ['src']), /no change in: src/);
});

test('without a .jj folder, hk commit uses git', () => {
  const r = repo({ 'a.txt': 'a\n' });
  r.write({ 'b.txt': 'b\n' });
  commit(r.profile({ commit: { types: ['feat'], scopes: [], sign: false } }), 'feat: add b', ['b.txt']);
  assert.equal(execFileSync('git', ['log', '-1', '--format=%s'], { cwd: r.root, encoding: 'utf8' }).trim(), 'feat: add b');
});

test('git mode commits tracked files in an ignored folder', () => {
  const r = repo({ 'docs/a.md': 'a\n', 'docs/b.md': 'b\n' });
  r.write({ '.gitignore': 'docs\n', 'docs/a.md': 'a2\n', 'docs/c.md': 'c\n' });
  rmSync(join(r.root, 'docs/b.md'));
  commit(r.profile({ commit: { types: ['docs'], scopes: [], sign: false } }), 'docs: change a', ['docs']);
  assert.equal(execFileSync('git', ['show', '--name-only', '--format=', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).trim(), 'docs/a.md\ndocs/b.md');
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

test('plan groups follow the default sequence or the commit.order of the profile', () => {
  const g = (...s: string[]) => s.map((scope) => ({ scope }));
  assert.deepEqual(sortGroups(g('workspace', 'ui', 'deps', 'data', 'tools')).map((x) => x.scope), ['deps', 'data', 'ui', 'tools', 'workspace']);
  assert.deepEqual(sortGroups(g('app-web', 'ui', 'data', 'deps'), ['deps', 'data', '*', 'app-*']).map((x) => x.scope), ['deps', 'data', 'ui', 'app-web']);
  assert.deepEqual(sortGroups(g('b', 'a'), ['x']).map((x) => x.scope), ['a', 'b']);
  assert.match(orderHint(g('deps', 'ui')), /^Commit the groups in this sequence: deps, ui\./);
});
