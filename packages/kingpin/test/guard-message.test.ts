import assert from 'node:assert/strict';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { sessionDir } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { guardSession, startSession } from '../src/session.ts';

function setup() {
  const r = repo({ 'a.txt': 'a\n', 'src/b.txt': 'b\n', '.gitignore': 'local/\n' });
  const profile = r.profile();
  startSession(profile, 's1');
  const dir = sessionDir(r.root, 's1');
  const put = (path: string) => (mkdirSync(dirname(path), { recursive: true }), writeFileSync(path, 'x\n'), path);
  const guard = (tool: string, paths: string[], cwd = r.root) => guardSession(profile, 's1', { tool, paths, cwd });
  const paths = (tool: string, given: string[], cwd = r.root) => {
    const verdict = guard(tool, given, cwd);
    return typeof verdict === 'string' ? verdict : verdict?.paths;
  };
  return { root: r.root, profile, dir, put, guard, paths };
}

test('a read, edit or write of a main checkout path goes to the same path of the session checkout', () => {
  const { root, dir, paths } = setup();
  for (const tool of ['Read', 'Grep', 'Glob', 'Edit', 'Write']) {
    assert.deepEqual(paths(tool, [join(root, 'a.txt')]), [join(dir, 'a.txt')], tool);
    assert.deepEqual(paths(tool, ['src/b.txt']), [join(dir, 'src/b.txt')], tool);
    assert.deepEqual(paths(tool, ['b.txt'], join(root, 'src')), [join(dir, 'src/b.txt')], tool);
  }
  assert.deepEqual(paths('Write', [join(root, 'src/new.txt')]), [join(dir, 'src/new.txt')]);
  assert.deepEqual(paths('Edit', [join(dir, 'a.txt'), join(root, 'a.txt')]), [join(dir, 'a.txt'), join(dir, 'a.txt')]);
});

test('a search without a path goes to the folder of the call in the session checkout', () => {
  const { root, dir, guard, paths } = setup();
  assert.deepEqual(paths('Grep', []), [dir]);
  assert.deepEqual(paths('Glob', [], join(root, 'src')), [join(dir, 'src')]);
  assert.equal(guard('Grep', [], dir), null);
  assert.equal(guard('Read', []), null);
});

test('a read of a file that only the main checkout has can run', () => {
  const { root, dir, put, guard } = setup();
  for (const file of ['local/note.txt', '.hk/mumble/original.txt', 'untracked.txt']) assert.equal(guard('Read', [put(join(root, file))]), null, file);
  assert.equal(guard('Read', [join(root, 'missing.txt')]), null);
  assert.equal(guard('Read', [join(root, '.git', 'HEAD')]), null);
  assert.equal(guard('Read', [join(dir, 'a.txt')]), null);
  assert.equal(guard('Read', [join(root, '.hk-sessions', 's2', 'a.txt')]), null);
  assert.equal(guard('Read', ['/elsewhere/a.txt']), null);
});

test('a read of a file that a link shares with the main checkout can run', () => {
  const { root, dir, put, guard } = setup();
  const file = put(join(root, 'local/shared.txt'));
  mkdirSync(join(dir, 'local'), { recursive: true });
  symlinkSync(file, join(dir, 'local/shared.txt'));
  assert.equal(guard('Read', [file]), null);
});

test('a write that has no clear target is denied, and an ignored file can change', () => {
  const { root, put, guard } = setup();
  for (const file of [join(root, '.git', 'config'), '@a.txt', put(join(root, 'untracked.txt'))]) assert.equal(typeof guard('Edit', [file]), 'string', file);
  assert.equal(guard('Write', [join(root, 'local', 'x.txt')]), null);
});

test('a read makes no worktree', () => {
  const { root, profile } = setup();
  assert.equal(guardSession(profile, 's7', { tool: 'Read', paths: [join(root, 'a.txt')], cwd: root }), null);
  assert.equal(existsSync(sessionDir(root, 's7')), false);
});
