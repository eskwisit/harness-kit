import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';

const checkout = resolve(import.meta.dirname, '../../..');
const cli = join(checkout, 'packages/core/src/cli.ts');

function loadedModules(root: string, args: string[], input: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'hk-loaded-'));
  const probe = join(dir, 'probe.cjs');
  const report = join(dir, 'modules.txt');
  writeFileSync(probe, `process.on('exit', () => require('node:fs').writeFileSync(${JSON.stringify(report)}, Object.keys(require.cache).join('\\n')));\n`);
  const env = { ...process.env, HK_USER_SETTINGS: 'none', HK_PI_AGENTS_DIR: 'none', HK_PI_DESKTOP_DB: 'none' };
  execFileSync(process.execPath, ['--require', probe, '--conditions=hk-source', ...args], { cwd: root, env, input, stdio: 'pipe' });
  return readFileSync(report, 'utf8');
}

const TYPESCRIPT = /\/typescript\/lib\/typescript\.js$/m;

test('the probe sees typescript when a module imports it', () => {
  assert.match(loadedModules(checkout, ['--input-type=module', '-e', "import 'typescript';"], ''), TYPESCRIPT);
});

test('a PreToolUse Read hook loads the plugins but not typescript', () => {
  const r = repo({ 'src/a.ts': 'export const a = 1;\n', 'harness.json': '{ "plugins": ["@eskwisit/ast"] }\n' });
  symlinkSync(join(checkout, 'node_modules'), join(r.root, 'node_modules'));
  const read = { hook_event_name: 'PreToolUse', session_id: 'lazy-typescript', cwd: r.root, tool_name: 'Read', tool_input: { file_path: join(r.root, 'src/a.ts') } };
  const modules = loadedModules(r.root, [cli, 'hook'], JSON.stringify(read));
  assert.match(modules, /packages\/gate\/src\/plugin\.ts$/m);
  assert.match(modules, /packages\/ast\/src\/plugin\.ts$/m);
  assert.doesNotMatch(modules, TYPESCRIPT);
});
