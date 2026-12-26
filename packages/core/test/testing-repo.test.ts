import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '../src/testing/repo.ts';

test('a commit in a test repo starts no background maintenance, which would change .git while a copy runs', () => {
  const { root, write } = repo();
  write({ 'a.ts': 'export {};\n' });
  const trace = join(root, '.git', 'trace.txt');
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['commit', '-qm', 'feat: a'], { cwd: root, env: { ...process.env, GIT_TRACE: trace } });
  assert.doesNotMatch(readFileSync(trace, 'utf8'), /maintenance run|gc --auto/);
});
