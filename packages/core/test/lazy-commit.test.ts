import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { detect, load, serialize } from '../src/profile.ts';
import { repo } from '../src/testing/repo.ts';

const HK = fileURLToPath(new URL('../bin/hk.js', import.meta.url));
const COMMITLINT = `#!/bin/sh
echo run >> "$(dirname "$0")/started"
echo '{"rules":{"type-enum":[2,"always",["feat","zap"]],"scope-enum":[2,"always",["a"]],"header-max-length":[2,"always",50]}}'
`;

function commitlintRepo(files: Record<string, string> = {}) {
  const r = repo({ '.commitlintrc.json': '{}\n', 'node_modules/.bin/commitlint': COMMITLINT, ...files });
  chmodSync(join(r.root, 'node_modules/.bin/commitlint'), 0o755);
  const marker = join(r.root, 'node_modules/.bin/started');
  return { root: r.root, started: () => existsSync(marker) };
}

for (const event of ['PreToolUse', 'PostToolUse']) {
  test(`a ${event} hook of the Read tool does not start commitlint`, () => {
    const r = commitlintRepo();
    const input = { hook_event_name: event, session_id: `lazy-${process.pid}`, tool_name: 'Read', tool_input: { file_path: join(r.root, 'package.json') }, cwd: r.root };
    const run = spawnSync(process.execPath, [HK, 'hook'], { cwd: r.root, input: JSON.stringify(input), encoding: 'utf8' });
    assert.deepEqual([run.status, run.stderr], [0, '']);
    assert.equal(r.started(), false);
  });
}

test('the profile starts commitlint at the first use of a commit rule, not at load, a copy or the sign setting', () => {
  const r = commitlintRepo();
  const copy = { ...load(r.root), name: 'copy' };
  assert.equal(copy.commit.sign, true);
  assert.equal(r.started(), false);
  assert.deepEqual({ ...copy.commit }, { types: ['feat', 'zap'], scopes: ['a'], sign: true, headerMax: 50 });
  assert.equal(r.started(), true);
});

test('the written profile has the commit rules of commitlint', () => {
  const written = JSON.parse(serialize(detect(commitlintRepo().root))) as { commit: object };
  assert.deepEqual(written.commit, { types: ['feat', 'zap'], scopes: ['a'], sign: true, headerMax: 50 });
});

test('the commit values of harness.json replace the values of commitlint', () => {
  const r = commitlintRepo({ 'harness.json': '{"commit":{"types":["fix"],"scopes":["b"],"sign":false,"map":{"x/**":"b"}}}\n' });
  const { commit } = load(r.root);
  assert.deepEqual([commit.types, commit.scopes, commit.sign, commit.map], [['fix'], ['b'], false, { 'x/**': 'b' }]);
  assert.equal(r.started(), false);
  assert.equal(commit.headerMax, 50);
});
