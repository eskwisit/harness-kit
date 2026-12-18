import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { ignoredFiles } from '../src/ignored-files.ts';

test('ignoredFiles skips build output, caches and logs, and keeps other ignored files', () => {
  const r = repo({ '.gitignore': 'build/\n.next/\ntarget/\n.eslintcache\n*.log\ntest-results/\n.env\nnotes.local\n' });
  r.write({ 'build/a.js': 'x', '.next/b': 'x', 'target/c': 'x', '.eslintcache': 'x', 'debug.log': 'x', 'test-results/r.xml': 'x', '.env': 'SECRET=1', 'notes.local': 'mine' });
  assert.deepEqual(ignoredFiles(r.root, r.root).sort(), ['.env', 'notes.local']);
});
