import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { git } from '@eskwisit/core';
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

test('ignoredFiles skips a committed file that matches an ignore rule, and keeps one that is only staged', () => {
  const r = repo({ 'docs/memory.md': 'm' });
  r.write({ '.git/info/exclude': 'memory.md\n.env\n', '.env': 'SECRET=1' });
  git(r.root, ['add', '-f', '.env']);
  assert.deepEqual(ignoredFiles(r.root, r.root), ['.env']);
});

test('ignoredFiles skips the husky shims, virtual environments, Swift builds and the jj pointer, and keeps a full jj repo', () => {
  const r = repo({ '.husky/pre-commit': 'x', 'apps/e/a.py': 'x', 'apps/m/a.swift': 'x' });
  r.write({ '.git/info/exclude': '.venv/\n.build/\n.jj/\n', '.husky/_/.gitignore': '*', '.husky/_/h': 'x', 'apps/e/.venv/bin/x': 'x', 'apps/m/.build/o': 'x', '.jj/.gitignore': '/*\n', '.jj/repo': '/main/.jj/repo' });
  assert.deepEqual(ignoredFiles(r.root, r.root), []);
  rmSync(join(r.root, '.jj', 'repo'));
  r.write({ '.jj/repo/store': 'x' });
  assert.ok(ignoredFiles(r.root, r.root).some((f) => f.startsWith('.jj/')));
});
