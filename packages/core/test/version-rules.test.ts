import assert from 'node:assert/strict';
import { test } from 'node:test';
import { context } from '../src/context.ts';
import { load } from '../src/profile.ts';
import { repo } from '../src/testing/repo.ts';

const angular = (version?: string) => {
  const files: Record<string, string> = { 'package.json': JSON.stringify({ dependencies: version ? { '@angular/core': `^${version}` } : {} }), 'angular.json': '{}' };
  return repo(files);
};
const ctx = (version: string | undefined, path: string) => {
  const r = angular(version);
  return context(r.profile(), [path], 'ui');
};

test('an angular 16 repo gets the legacy rules and not the signal rules', () => {
  const out = ctx('16.0.0', 'src/a.ts');
  assert.match(out, /Use @Input and @Output with a typed EventEmitter/);
  assert.match(out, /Make each component standalone/);
  assert.doesNotMatch(out, /Use input\(\)/);
});

test('an angular 20 repo gets signals and standalone-default, not ng.standalone', () => {
  const out = ctx('20.0.0', 'src/a.ts');
  assert.match(out, /Use input\(\)/);
  assert.match(out, /Components are standalone by default/);
  assert.doesNotMatch(out, /Make each component standalone/);
  assert.doesNotMatch(out, /typed EventEmitter/);
});

test('an unknown version drops rules with until and keeps rules with only since', () => {
  const out = ctx(undefined, 'src/a.ts');
  assert.match(out, /Use input\(\)/);
  assert.doesNotMatch(out, /typed EventEmitter/);
});

test('load adds detected built-in plugins to a saved profile and honors an opt-out', () => {
  const r = repo({ 'package.json': JSON.stringify({ dependencies: { '@angular/core': '^20.0.0' } }), 'harness.json': JSON.stringify({ plugins: ['@eskwisit/gate'] }) });
  assert.ok(load(r.root).plugins.includes('angular'));
  r.write({ 'harness.json': JSON.stringify({ plugins: ['!angular'] }) });
  assert.ok(!load(r.root).plugins.includes('angular'));
});

test('an angular 21 repo gets the aria rule and an angular 20 repo gets the cdk rule', () => {
  assert.match(ctx('21.0.0', 'src/a.html'), /@angular\/aria/);
  assert.doesNotMatch(ctx('21.0.0', 'src/a.html'), /FocusTrap/);
  assert.match(ctx('20.0.0', 'src/a.html'), /FocusTrap/);
});

test('a repo without angular gets the generic a11y rules and not the angular ones', () => {
  const out = context(repo({ 'package.json': '{}' }).profile(), ['a.html'], 'ui');
  assert.match(out, /WCAG 2.2 AA/);
  assert.doesNotMatch(out, /@angular\/aria|FocusTrap/);
});
