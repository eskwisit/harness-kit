import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const pkg = dirname(dirname(fileURLToPath(import.meta.url)));
const manifest = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')) as { bin: Record<string, string>; publishConfig: { bin: Record<string, string> }; files: string[] };

test('the hk program of the repo runs the source, so a build that is not current cannot run in the hooks', () => {
  assert.equal(manifest.bin['hk'], 'bin/hk.js');
  const out = execFileSync(process.execPath, [join(pkg, 'bin', 'hk.js'), 'help'], { encoding: 'utf8' });
  assert.match(out, /^hk <.*\bsync\b/);
});

test('the published hk program is the build, and the package does not hold the launcher of the repo', () => {
  assert.equal(manifest.publishConfig.bin['hk'], 'dist/cli.js');
  assert.ok(!manifest.files.includes('bin') && !manifest.files.includes('src'), manifest.files.join());
});
