import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, jj, jjInstalled, sessionDir } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';
import { isConflicted } from '../src/jj-ops.ts';
import { endSession, landSession, startSession } from '../src/session.ts';
import { list } from '../src/store.ts';

const FILE = 'a\nb\nc\nd\ne\n';
const skip = !jjInstalled();

function setup() {
  const r = repo({ 'a.txt': FILE, 'b.txt': 'b\n' });
  colocate(r.root);
  const run: string[] = [];
  return { r, profile: r.profile(), run, spy: (root: string) => void run.push(root), dir: (id: string) => sessionDir(r.root, id) };
}

test('jj sessions work in jj workspaces that the main checkout does not see', { skip }, () => {
  const { r, profile, dir } = setup();
  startSession(profile, 's1');
  assert.equal(readFileSync(join(dir('s1'), 'a.txt'), 'utf8'), FILE);
  assert.equal(existsSync(join(dir('s1'), '.jj')), true);
  assert.equal(jj(r.root, ['workspace', 'list']).includes('hk-s1'), true);
  assert.equal(jj(r.root, ['status']).includes('.hk-sessions'), false);
  endSession(profile, 's1');
  assert.equal(existsSync(dir('s1')), false);
  assert.equal(jj(r.root, ['workspace', 'list']).includes('hk-s1'), false);
  assert.equal(git(r.root, ['worktree', 'list']).split('\n').length, 1);
});

test('two jj sessions that change different files both land into the main checkout', { skip }, () => {
  const { r, profile, run, spy, dir } = setup();
  startSession(profile, 's1');
  startSession(profile, 's2');
  writeFileSync(join(dir('s1'), 'a.txt'), FILE.replace('a\n', 'A\n'));
  writeFileSync(join(dir('s2'), 'b.txt'), 'B\n');
  writeFileSync(join(dir('s2'), 'new.txt'), 'new\n');
  assert.deepEqual(landSession(profile, 's1', spy), []);
  assert.match(landSession(profile, 's2', spy).join('\n'), /Other changes of the main checkout are now in your checkout: a\.txt/);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), FILE.replace('a\n', 'A\n'));
  assert.equal(readFileSync(join(r.root, 'b.txt'), 'utf8'), 'B\n');
  assert.equal(readFileSync(join(r.root, 'new.txt'), 'utf8'), 'new\n');
  assert.equal(readFileSync(join(dir('s2'), 'a.txt'), 'utf8'), FILE.replace('a\n', 'A\n'));
  landSession(profile, 's1', spy);
  assert.equal(readFileSync(join(dir('s1'), 'new.txt'), 'utf8'), 'new\n');
  assert.deepEqual(run, []);
  assert.equal(isConflicted(r.root), false);
  endSession(profile, 's1');
  endSession(profile, 's2');
  assert.equal(jj(r.root, ['workspace', 'list']).split('\n').length, 1);
  assert.equal(jj(r.root, ['log', '-r', 'description(exact:"hk frozen base\\n")', '--no-graph', '-T', 'change_id']), '');
});

test('a jj session change that hits the same lines goes to a merger ticket with its change id and main stays clean', { skip }, () => {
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
  assert.match(ticket.merge?.change ?? '', /^[k-z]+$/);
  assert.equal(isConflicted(r.root), false);
  assert.equal(isConflicted(r.root, ticket.merge!.change!), true);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8').includes('<<<<'), false);
});
