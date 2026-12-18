import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { CLAUDE_LOCAL_SETTINGS } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { syncClaudeProject } from '../src/sync-claude-project.ts';

test('syncClaudeProject writes the session folder of the main checkout into a worktree of Claude Code, and git ignores the file', () => {
  const r = repo();
  const tree = join(r.root, '.claude', 'worktrees', 'w1');
  execFileSync('git', ['worktree', 'add', '-q', '--detach', tree], { cwd: r.root, stdio: 'ignore' });
  assert.equal(syncClaudeProject(r.profile(), tree), true);
  const dirs: string[] = JSON.parse(readFileSync(join(tree, CLAUDE_LOCAL_SETTINGS), 'utf8')).permissions.additionalDirectories;
  assert.ok(dirs.every((d) => d.endsWith(join('', '.hk-sessions'))) && dirs.some((d) => d.startsWith(r.root)), dirs.join());
  assert.equal(execFileSync('git', ['status', '--porcelain', '--', CLAUDE_LOCAL_SETTINGS], { cwd: tree, encoding: 'utf8' }), '');
  assert.equal(syncClaudeProject(r.profile(), tree), false);
});

test('syncClaudeProject writes nothing for the main checkout, another repo or no project folder', () => {
  const r = repo();
  const other = repo();
  assert.equal(syncClaudeProject(r.profile(), r.root), false);
  assert.equal(syncClaudeProject(r.profile(), other.root), false);
  assert.equal(syncClaudeProject(r.profile(), ''), false);
  assert.ok(!existsSync(join(other.root, CLAUDE_LOCAL_SETTINGS)));
});
