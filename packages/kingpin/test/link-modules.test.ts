import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { linkModules } from '../src/link-modules.ts';

const folder = () => mkdtempSync(join(tmpdir(), 'hk-link-'));

test('linkModules warns when the main checkout has no node_modules', () => {
  const root = folder();
  writeFileSync(join(root, 'pnpm-lock.yaml'), '');
  assert.deepEqual(linkModules(root, folder()), [`main checkout has no node_modules: run pnpm install in ${root}`]);
});

test('linkModules skips a dangling link with a warning', () => {
  const root = folder();
  const dir = folder();
  mkdirSync(join(root, 'node_modules/dep'), { recursive: true });
  symlinkSync(join(root, 'gone'), join(root, 'node_modules/broken'));
  const warnings = linkModules(root, dir);
  assert.deepEqual(warnings, [`skipped dangling link ${join('node_modules', 'broken')} in ${root}`]);
  assert.equal(existsSync(join(dir, 'node_modules/dep')), true);
  assert.equal(existsSync(join(dir, 'node_modules/broken')), false);
});

test('linkModules gives no warning for a Yarn PnP repo', () => {
  const root = folder();
  writeFileSync(join(root, '.pnp.cjs'), '');
  assert.deepEqual(linkModules(root, folder()), []);
});
