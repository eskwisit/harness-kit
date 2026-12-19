import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { CLAUDE_LOCAL_SETTINGS, CLAUDE_SETTINGS } from '@eskwisit/core';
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

test('syncClaudeProject gives the permission entries of hk to a worktree of Claude Code that has no shared settings file', () => {
  const r = repo();
  const tree = join(r.root, '.claude', 'worktrees', 'w1');
  execFileSync('git', ['worktree', 'add', '-q', '--detach', tree], { cwd: r.root, stdio: 'ignore' });
  assert.equal(syncClaudeProject(r.profile(), tree), true);
  const perms: { allow: string[]; ask: string[] } = JSON.parse(readFileSync(join(tree, CLAUDE_LOCAL_SETTINGS), 'utf8')).permissions;
  assert.ok(perms.allow.includes('Bash(hk *)') && perms.allow.includes('Bash(git status)'), perms.allow.join());
  assert.ok(perms.ask.includes('Bash(hk approve *)'), perms.ask.join());
});

test('syncClaudeProject writes no permission entry into a worktree of Claude Code that has the shared settings file', () => {
  const r = repo();
  const tree = join(r.root, '.claude', 'worktrees', 'w1');
  execFileSync('git', ['worktree', 'add', '-q', '--detach', tree], { cwd: r.root, stdio: 'ignore' });
  mkdirSync(join(tree, '.claude'), { recursive: true });
  writeFileSync(join(tree, CLAUDE_SETTINGS), '{}\n');
  assert.equal(syncClaudeProject(r.profile(), tree), true);
  assert.equal(JSON.parse(readFileSync(join(tree, CLAUDE_LOCAL_SETTINGS), 'utf8')).permissions.allow, undefined);
});

test('syncClaudeProject writes nothing for the main checkout, another repo or no project folder', () => {
  const r = repo();
  const other = repo();
  assert.equal(syncClaudeProject(r.profile(), r.root), false);
  assert.equal(syncClaudeProject(r.profile(), other.root), false);
  assert.equal(syncClaudeProject(r.profile(), ''), false);
  assert.ok(!existsSync(join(other.root, CLAUDE_LOCAL_SETTINGS)));
});
