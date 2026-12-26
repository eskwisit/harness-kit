import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, sessionDir, writeTree } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { endSession, guardSession, landSession, startSession } from '../src/session.ts';
import { resync } from '../src/session-tree.ts';
import { list } from '../src/store.ts';

const FILE = 'a\nb\nc\nd\ne\n';

const says = (verdict: ReturnType<typeof guardSession>): string => (typeof verdict === 'string' ? verdict : (verdict?.reason ?? ''));

function setup() {
  const r = repo({ 'a.txt': FILE, 'b.txt': 'b\n' });
  const profile = r.profile();
  const run: string[] = [];
  const spy = (root: string) => void run.push(root);
  return { r, profile, run, spy, dir: (id: string) => sessionDir(r.root, id) };
}

test('startSession makes a worktree in .hk-sessions that the main checkout does not see', () => {
  const { r, profile, dir } = setup();
  const lines = startSession(profile, 's1');
  assert.match(lines[0]!, new RegExp(`Your checkout is ${dir('s1')}\\. Run every command in ${dir('s1')}\\. Read and edit files only in ${dir('s1')}\\.`));
  assert.equal(readFileSync(join(dir('s1'), 'a.txt'), 'utf8'), FILE);
  assert.equal(git(r.root, ['status', '--porcelain']), '');
  endSession(profile, 's1');
  assert.equal(existsSync(dir('s1')), false);
});

test('two sessions that change different files both land', () => {
  const { r, profile, run, spy, dir } = setup();
  startSession(profile, 's1');
  startSession(profile, 's2');
  writeFileSync(join(dir('s1'), 'a.txt'), FILE.replace('a\n', 'A\n'));
  writeFileSync(join(dir('s2'), 'b.txt'), 'B\n');
  writeFileSync(join(dir('s2'), 'new.txt'), 'new\n');
  assert.deepEqual(landSession(profile, 's1', spy), []);
  const second = landSession(profile, 's2', spy);
  assert.match(second.join('\n'), /Other changes of the main checkout are now in your checkout: a\.txt/);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), FILE.replace('a\n', 'A\n'));
  assert.equal(readFileSync(join(r.root, 'b.txt'), 'utf8'), 'B\n');
  assert.equal(readFileSync(join(r.root, 'new.txt'), 'utf8'), 'new\n');
  assert.equal(readFileSync(join(dir('s2'), 'a.txt'), 'utf8'), FILE.replace('a\n', 'A\n'));
  landSession(profile, 's1', spy);
  assert.equal(readFileSync(join(dir('s1'), 'new.txt'), 'utf8'), 'new\n');
  assert.deepEqual(run, []);
  assert.equal(list(r.root).length, 0);
});

test('two sessions that change the same line: the second goes to a merger ticket and hk run starts', () => {
  const { r, profile, run, spy, dir } = setup();
  startSession(profile, 's1');
  startSession(profile, 's2');
  writeFileSync(join(dir('s1'), 'a.txt'), FILE.replace('c\n', 'one\n'));
  writeFileSync(join(dir('s2'), 'a.txt'), FILE.replace('c\n', 'two\n'));
  landSession(profile, 's1', spy);
  const lines = landSession(profile, 's2', spy);
  assert.match(lines.join('\n'), /merger ticket T1/);
  assert.deepEqual(run, [r.root]);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), FILE.replace('c\n', 'one\n'));
  assert.equal(readFileSync(join(dir('s2'), 'a.txt'), 'utf8'), FILE.replace('c\n', 'one\n'));
  const ticket = list(r.root)[0]!;
  assert.equal(ticket.role, 'merger');
  assert.deepEqual(ticket.paths, ['a.txt']);
  assert.equal(git(r.root, ['status', '--porcelain']).includes('<<<<'), false);
});

test('guardSession stops a file of the main checkout and gives the path in the session worktree', () => {
  const { r, profile, dir } = setup();
  startSession(profile, 's1');
  const edit = guardSession(profile, 's1', { tool: 'Edit', paths: [join(r.root, 'a.txt')] });
  assert.match(says(edit), new RegExp(`Use ${join(dir('s1'), 'a.txt')} instead of ${join(r.root, 'a.txt')}`));
  assert.equal(guardSession(profile, 's1', { tool: 'Edit', paths: [join(dir('s1'), 'a.txt')] }), null);
  assert.equal(guardSession(profile, 's1', { tool: 'Edit', paths: ['/elsewhere/a.txt'] }), null);
  assert.match(says(guardSession(profile, 's1', { tool: 'Bash', command: 'pnpm test', cwd: r.root })), /cd .* && <command>/);
  assert.equal(guardSession(profile, 's1', { tool: 'Bash', command: 'pnpm test', cwd: dir('s1') }), null);
  assert.equal(guardSession(profile, 's1', { tool: 'Bash', command: `cd ${dir('s1')} && ls`, cwd: r.root }), null);
});

test('guardSession makes the worktree at the first change of the main checkout when the session start did not', () => {
  const { r, profile, dir } = setup();
  assert.equal(guardSession(profile, 's9', { tool: 'Edit', paths: ['/elsewhere/x'] }), null);
  assert.equal(existsSync(dir('s9')), false);
  assert.match(says(guardSession(profile, 's9', { tool: 'Edit', paths: [join(r.root, 'a.txt')] })), /Your checkout is/);
  assert.equal(existsSync(dir('s9')), true);
});

test('a file that the session writes after the landing snapshot survives the landing', () => {
  const { r, profile, spy, dir } = setup();
  startSession(profile, 's1');
  writeFileSync(join(dir('s1'), 'a.txt'), FILE.replace('a\n', 'A\n'));
  const tree = writeTree(dir('s1'));
  writeFileSync(join(dir('s1'), 'late.txt'), 'late\n');
  assert.notEqual(resync(r.root, dir('s1'), tree), null);
  assert.equal(readFileSync(join(dir('s1'), 'late.txt'), 'utf8'), 'late\n');
  landSession(profile, 's1', spy);
  assert.equal(readFileSync(join(r.root, 'late.txt'), 'utf8'), 'late\n');
});

test('a session never deletes uncommitted work of the main checkout', () => {
  const { r, profile, spy, dir } = setup();
  startSession(profile, 's1');
  writeFileSync(join(r.root, 'b.txt'), 'main work\n');
  writeFileSync(join(dir('s1'), 'a.txt'), FILE.replace('a\n', 'A\n'));
  landSession(profile, 's1', spy);
  landSession(profile, 's1', spy);
  assert.equal(readFileSync(join(r.root, 'b.txt'), 'utf8'), 'main work\n');
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), FILE.replace('a\n', 'A\n'));
});

test('session logic is off for a ticket worker and for a linked worktree', () => {
  const { r, profile, dir } = setup();
  process.env['HK_TICKET'] = 'T1';
  try {
    assert.deepEqual(startSession(profile, 's1'), []);
    assert.equal(guardSession(profile, 's1', { tool: 'Bash', command: 'ls', cwd: r.root }), null);
  } finally {
    delete process.env['HK_TICKET'];
  }
  assert.equal(existsSync(dir('s1')), false);
  const linked = join(tmpdir(), `hk-linked-${process.pid}`);
  git(r.root, ['worktree', 'add', '--detach', linked, 'HEAD']);
  try {
    assert.deepEqual(startSession({ ...profile, root: linked }, 's2'), []);
    assert.equal(existsSync(sessionDir(linked, 's2')), false);
  } finally {
    git(r.root, ['worktree', 'remove', '--force', linked]);
  }
});

test('open adopts a session folder that has no state file', () => {
  const { r, profile, spy, dir } = setup();
  startSession(profile, 's1');
  writeFileSync(join(dir('s1'), 'a.txt'), FILE.replace('a\n', 'A\n'));
  rmSync(join(r.root, '.git', 'hk', 'sessions'), { recursive: true, force: true });
  const lines = startSession(profile, 's1');
  assert.match(lines[0]!, /Your checkout is/);
  assert.equal(readFileSync(join(dir('s1'), 'a.txt'), 'utf8'), FILE.replace('a\n', 'A\n'));
  landSession(profile, 's1', spy);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), FILE.replace('a\n', 'A\n'));
});

test('guardSession allows a shell command when the worktree cannot be made', () => {
  const { r, profile } = setup();
  writeFileSync(join(r.root, '.hk-sessions'), 'not a folder');
  assert.equal(guardSession(profile, 's1', { tool: 'Bash', command: 'ls', cwd: r.root }), null);
});

test('startSession warns the agent when the main checkout has no node_modules', () => {
  const { r, profile } = setup();
  const lines = startSession(profile, 's2');
  assert.ok(lines.includes(`Warning: main checkout has no node_modules: run npm install in ${r.root}`));
});
