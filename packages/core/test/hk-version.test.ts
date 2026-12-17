import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hkVersion } from '../src/hk-version.ts';

test('hkVersion reads the version of the core package', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  assert.equal(hkVersion(), pkg.version);
});
