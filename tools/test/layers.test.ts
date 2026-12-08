import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = join(import.meta.dirname, '../..');
const SHARED = new Set(['@eskwisit/core', '@eskwisit/ste']);
const IMPORT = /\bfrom\s+['"](@eskwisit\/[a-z-]+)|\bimport\(\s*['"](@eskwisit\/[a-z-]+)/g;

const packages = globSync('packages/*/package.json', { cwd: root }).map((file) => {
  const manifest = JSON.parse(readFileSync(join(root, file), 'utf8')) as { name: string; dependencies?: Record<string, string> };
  return { dir: join(root, file, '..'), ...manifest };
});

test('a harness imports only core and ste, never another harness', () => {
  const bad = packages.flatMap((p) =>
    globSync('src/**/*.ts', { cwd: p.dir }).flatMap((file) =>
      [...readFileSync(join(p.dir, file), 'utf8').matchAll(IMPORT)]
        .map((m) => m[1] ?? m[2] ?? '')
        .filter((dep) => dep !== p.name && !SHARED.has(dep))
        .map((dep) => `${p.name} ${file} imports ${dep}`),
    ),
  );
  assert.deepEqual(bad, []);
});

test('core and ste are peer dependencies, never dependencies', () => {
  const bad = packages.flatMap((p) => Object.keys(p.dependencies ?? {}).filter((d) => d.startsWith('@eskwisit/')).map((d) => `${p.name} -> ${d}`));
  assert.deepEqual(bad, []);
});

test('a package that uses the TypeScript compiler API excludes TypeScript 7, which has no JS API', () => {
  const bad = packages
    .filter((p) => globSync('src/**/*.ts', { cwd: p.dir }).some((f) => /from ['"]typescript['"]/.test(readFileSync(join(p.dir, f), 'utf8'))))
    .filter((p) => !/<\s*7\b/.test((p as { peerDependencies?: Record<string, string> }).peerDependencies?.['typescript'] ?? ''))
    .map((p) => p.name);
  assert.deepEqual(bad, []);
});
