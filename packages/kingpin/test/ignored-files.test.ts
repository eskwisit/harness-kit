import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { ignoredFiles } from '../src/ignored-files.ts';

test('ignoredFiles skips build output, caches and logs, and keeps other ignored files', () => {
  const r = repo({ '.gitignore': 'build/\n.next/\ntarget/\n.eslintcache\n*.log\ntest-results/\n.env\nnotes.local\n' });
  r.write({ 'build/a.js': 'x', '.next/b': 'x', 'target/c': 'x', '.eslintcache': 'x', 'debug.log': 'x', 'test-results/r.xml': 'x', '.env': 'SECRET=1', 'notes.local': 'mine' });
  assert.deepEqual(ignoredFiles(r.root, r.root).sort(), ['.env', 'notes.local']);
});

test('ignoredFiles skips the bundle output and the local agent settings that hk writes', () => {
  const r = repo({ '.gitignore': 'bundle/\n.claude/settings.local.json\n.env\n', 'packages/a/index.ts': 'x' });
  r.write({ 'packages/a/bundle/cli.js': 'x', '.claude/settings.local.json': '{}', '.env': 'SECRET=1' });
  assert.deepEqual(ignoredFiles(r.root, r.root), ['.env']);
  r.write({ '.claude/settings.json': '{}' });
  assert.deepEqual(ignoredFiles(r.root, r.root), ['.env']);
});
