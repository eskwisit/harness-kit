import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { exportNames } from '../src/export-names.ts';
import { unavailableCommandMessage } from '../src/known-commands.ts';
import { missingCommandMessage, missingPackage, missingPackageMessage } from '../src/missing-package.ts';
import { addCommand, installCommand, packageManager } from '../src/package-manager.ts';
import { loadPlugins, notInstalledWarning } from '../src/plugin.ts';
import { loadTypescript, type TypeScript } from '../src/load-typescript.ts';
import { repo } from '../src/testing/repo.ts';

const notFound = (message: string, code = 'ERR_MODULE_NOT_FOUND') => Object.assign(new Error(message), { code });

test('missingPackage reads the package name of a module-not-found error', () => {
  assert.equal(missingPackage(notFound("Cannot find package 'typescript' imported from /x/y.js")), 'typescript');
  assert.equal(missingPackage(notFound("Cannot find package '@a/b/sub' imported from /x")), '@a/b');
  assert.equal(missingPackage(notFound("Cannot find module 'lodash/fp'", 'MODULE_NOT_FOUND')), 'lodash');
  assert.equal(missingPackage(notFound("Cannot find module '/abs/file.js'")), null);
  assert.equal(missingPackage(notFound("Cannot find module './rel.js'")), null);
  assert.equal(missingPackage(new Error("Cannot find package 'x'")), null);
  assert.equal(missingPackage(null), null);
});

test('packageManager follows the lockfile; addCommand and installCommand name the manager', () => {
  assert.equal(packageManager(repo({ 'pnpm-lock.yaml': '' }).root), 'pnpm');
  assert.equal(packageManager(repo({ 'yarn.lock': '' }).root), 'yarn');
  assert.equal(packageManager(repo({ 'bun.lock': '' }).root), 'bun');
  assert.equal(packageManager(repo({ 'package-lock.json': '{}' }).root), 'npm');
  assert.equal(installCommand(repo({ 'yarn.lock': '' }).root), 'yarn install');
  assert.equal(installCommand(repo({}).root), 'npm install');
  assert.equal(addCommand(repo({ 'pnpm-lock.yaml': '' }).root, 'x'), 'pnpm add -D x');
  assert.equal(addCommand(repo({ 'package-lock.json': '' }).root, 'x'), 'npm install -D x');
  assert.equal(addCommand(repo({ 'yarn.lock': '' }).root, 'x'), 'yarn add -D x');
  assert.equal(addCommand(repo({ 'bun.lock': '' }).root, 'x'), 'bun add -d x');
});

test('messages name the package and the install command', () => {
  const r = repo({ 'pnpm-lock.yaml': '' });
  assert.equal(missingPackageMessage('typescript', r.root), 'hk: package typescript is not installed. Run: pnpm add -D typescript');
  assert.equal(missingCommandMessage('notes', '@eskwisit/notes', r.root), 'hk notes comes from @eskwisit/notes, which is not installed. Run: pnpm add -D @eskwisit/notes');
  assert.match(notInstalledWarning(r.root, '@t/x'), /@t\/x is listed in plugins of the profile but is not installed\. Run: pnpm add -D @t\/x/);
});

test('loadTypescript runs the loader when called and exportNames needs typescript only when it reads a file', () => {
  const failing = () => {
    throw notFound("Cannot find package 'typescript' imported from /x");
  };
  assert.throws(() => loadTypescript(failing), (e) => missingPackage(e) === 'typescript');
  assert.equal(loadTypescript(() => ({ marker: 1 }) as unknown as TypeScript) !== loadTypescript(), true);
  assert.deepEqual(exportNames('/does/not/exist.ts'), []);
});

test('a plugin that fails on a missing dependency warns one time with the install command', async () => {
  const r = repo({
    'pnpm-lock.yaml': '',
    'node_modules/@t/broken/package.json': JSON.stringify({ name: '@t/broken', type: 'module', exports: { './plugin': './plugin.js' } }),
    'node_modules/@t/broken/plugin.js': 'import "@t/absent-dependency";\nexport const plugin = {};\n',
  });
  const lines: string[] = [];
  await loadPlugins(r.root, ['@t/broken'], (l) => lines.push(l));
  await loadPlugins(r.root, ['@t/broken'], (l) => lines.push(l));
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /@t\/broken did not load: package @t\/absent-dependency is not installed\. Run: pnpm add -D @t\/absent-dependency/);
});

test('a listed plugin that is not installed warns one time', async () => {
  const r = repo({ 'package-lock.json': '{}' });
  const lines: string[] = [];
  await loadPlugins(r.root, ['@t/gone', '@t/other'], (l) => lines.push(l), ['@t/gone']);
  await loadPlugins(r.root, ['@t/gone'], (l) => lines.push(l), ['@t/gone']);
  assert.deepEqual(lines, [notInstalledWarning(r.root, '@t/gone')]);
});

test('hk names the package of a known command that is not installed', () => {
  const r = repo({ 'pnpm-lock.yaml': '' });
  const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
  let stderr = '';
  try {
    execFileSync(process.execPath, ['--conditions=hk-source', cli, 'skills'], { cwd: r.root, encoding: 'utf8', stdio: 'pipe' });
  } catch (e) {
    stderr = String((e as { stderr?: string }).stderr);
  }
  assert.match(stderr, /hk skills comes from @eskwisit\/skills, which is not installed\. Run: pnpm add -D @eskwisit\/skills/);
});

test('unavailableCommandMessage separates a missing package from one that did not load', () => {
  const missing = repo({ 'pnpm-lock.yaml': '' });
  assert.equal(unavailableCommandMessage('zzz', '@eskwisit/zzz-nope', missing.root), 'hk zzz comes from @eskwisit/zzz-nope, which is not installed. Run: pnpm add -D @eskwisit/zzz-nope');
  const broken = repo({ 'pnpm-lock.yaml': '', 'package.json': '{}', 'node_modules/@eskwisit/broken/package.json': JSON.stringify({ name: '@eskwisit/broken', exports: { './plugin': './plugin.cjs' } }), 'node_modules/@eskwisit/broken/plugin.cjs': "require('zzz-absent-dependency');" });
  assert.equal(unavailableCommandMessage('brk', '@eskwisit/broken', broken.root), 'hk brk comes from @eskwisit/broken, which did not load: missing dependency zzz-absent-dependency. Run: pnpm add -D zzz-absent-dependency');
});
