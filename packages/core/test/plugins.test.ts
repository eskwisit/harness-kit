import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEFAULT_PLUGINS, pluginRules, resolvePlugins } from '../src/plugin.ts';
import { detect, load } from '../src/profile.ts';
import { role, roles } from '../src/roles.ts';
import { effortFor } from '../src/thinking.ts';
import { repo } from '../src/testing/repo.ts';

const site = {
  name: '@app/harness',
  type: 'module',
  hk: { plugin: true },
  exports: { './plugin': './plugin.js' },
};
const sitePlugin = [
  "const role = { id: 'site-sync', does: 'keep the site in sync', write: ['apps/site/**'], tier: 'mid', commands: ['lint'], lines: [] };",
  "export const plugin = { roles: [role], rules: [{ id: 'site.copy', text: 'Write site copy in 7 languages.', globs: ['apps/site/**'] }] };",
].join('\n');

test('a plain repo gets only the default plugins, the generic roles and the commands of its scripts', () => {
  const r = repo({ 'package.json': JSON.stringify({ name: 'lib', scripts: { typecheck: 'tsc', test: 'vitest' } }), 'yarn.lock': '' });
  const p = detect(r.root);
  assert.deepEqual(p.plugins, [...DEFAULT_PLUGINS, 'a11y']);
  assert.equal(p.workspace, 'node');
  assert.equal(p.pm, 'yarn');
  assert.deepEqual(p.commands, { lint: 'yarn run typecheck', test: 'yarn run test' });
  assert.deepEqual(roles(p).map((x) => x.id), ['explorer', 'reviewer', 'implementer', 'ui', 'designer', 'unit-tester', 'e2e-tester', 'migrator', 'docs', 'merger', 'a11y']);
  assert.throws(() => role('angular-ui', p), /unknown role angular-ui/);
});

test('the built-in plugins plug in by detection and bring their roles', () => {
  const r = repo({ 'package.json': JSON.stringify({ dependencies: { '@angular/core': '^21.0.0' } }), 'nx.json': '{}' });
  assert.deepEqual(detect(r.root).plugins, [...DEFAULT_PLUGINS, 'angular', 'a11y', 'nx']);
  assert.equal(role('ui', detect(r.root)).tier, 'large');
});

test('a dependency with hk.plugin plugs in by itself and brings its roles and rules', () => {
  const r = repo({
    'package.json': JSON.stringify({ devDependencies: { '@app/harness': 'workspace:*', '@app/other': '1.0.0' } }),
    'node_modules/@app/harness/package.json': JSON.stringify(site),
    'node_modules/@app/harness/plugin.js': `${sitePlugin}\n`,
    'node_modules/@app/other/package.json': JSON.stringify({ name: '@app/other' }),
  });
  const p = detect(r.root);
  assert.deepEqual(p.plugins, [...DEFAULT_PLUGINS, 'a11y', '@app/harness']);
  assert.deepEqual(role('site-sync', p).write, ['apps/site/**']);
  assert.ok(pluginRules(p).some((x) => x.id === 'site.copy'));
});

test('harness.json adds plugins, removes a plugin with !', () => {
  const r = repo({ 'package.json': JSON.stringify({ name: 'lib' }), 'nx.json': '{}' });
  writeFileSync(join(r.root, 'harness.json'), JSON.stringify({ plugins: ['a11y', 'conventions', '!nx', '!@eskwisit/notes'] }));
  assert.deepEqual(load(r.root).plugins, ['@eskwisit/gate', '@eskwisit/commit', '@eskwisit/kingpin', 'a11y', 'conventions']);
});

test('harness.json can drop the a11y plugin with !a11y', () => {
  const r = repo({ 'package.json': JSON.stringify({ name: 'lib' }) });
  writeFileSync(join(r.root, 'harness.json'), JSON.stringify({ plugins: ['!a11y'] }));
  assert.ok(!load(r.root).plugins.includes('a11y'));
});

test('the profile can add a role and change a role', () => {
  const p = { plugins: [], roles: { api: { does: 'REST handlers', write: ['src/api/**'] }, docs: { tier: 'mid' as const } } };
  assert.deepEqual(role('api', p).write, ['src/api/**']);
  assert.equal(role('docs', p).tier, 'mid');
});

test('thinking comes from the tier, the profile sets a level and a maximum', () => {
  const large = { id: 'reviewer', tier: 'large' as const };
  assert.equal(effortFor(large), 'high');
  assert.equal(effortFor({ id: 'explorer', tier: 'small' }), 'low');
  assert.equal(effortFor(large, { thinking: { roles: { reviewer: 'max' } } }), 'max');
  assert.equal(effortFor(large, { thinking: { roles: { large: 'xhigh' }, max: 'medium' } }), 'medium');
});

test('with thinking.retry, each retry adds one level, not above the maximum', () => {
  const mid = { id: 'implementer', tier: 'mid' as const };
  assert.equal(effortFor(mid, { thinking: {} }, 2), 'medium');
  assert.equal(effortFor(mid, { thinking: { retry: true } }, 1), 'high');
  assert.equal(effortFor(mid, { thinking: { retry: true, max: 'xhigh' } }, 5), 'xhigh');
  assert.equal(effortFor(mid, { thinking: { retry: true } }, 9), 'max');
});

test('harness.json run sets the defaults of hk run, the other values stay', () => {
  const r = repo({ 'package.json': JSON.stringify({ name: 'lib' }) });
  assert.deepEqual(load(r.root).run, { parallel: 4, retries: 1, timeout: 60 });
  writeFileSync(join(r.root, 'harness.json'), JSON.stringify({ run: { parallel: 2 } }));
  assert.deepEqual(load(r.root).run, { parallel: 2, retries: 1, timeout: 60 });
});

test('the implementer role must not change the UI files, the designer role writes only them', () => {
  assert.ok(role('implementer').deny?.includes('**/*.html'));
  assert.deepEqual(role('designer').write, role('implementer').deny);
});

test('the ui plugin plugs in with a UI tool and gives its config and rules', () => {
  const r = repo({ 'package.json': JSON.stringify({ devDependencies: { tailwindcss: '^4' } }), 'tailwind.config.js': '' });
  const p = detect(r.root);
  assert.ok(p.plugins.includes('ui'));
  const lines = resolvePlugins(r.root, ['ui'])[0]?.context?.(r.root, []) ?? [];
  assert.match(lines.join('\n'), /^ui Tailwind CSS \(config: tailwind\.config\.js\): /);
});
