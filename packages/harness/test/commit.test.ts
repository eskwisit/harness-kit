import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scopeOf, validate } from '../src/commit.ts';
import { detect } from '../src/profile.ts';

const base = detect('/nonexistent');
const profile = { ...base, commit: { types: ['feat', 'fix', 'chore'], scopes: ['ui', 'trading'] }, ste: { ...base.ste, terms: ['quote', 'size', 'cursor', 'position', 'alias', 'canvas', 'seed', 'header'] } };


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
