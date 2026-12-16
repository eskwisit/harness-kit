import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { sessionDir, writeTree } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { acceptedTree } from '../src/accepted-tree.ts';
import { endSession, landSession, startSession } from '../src/session.ts';

const noRun = () => undefined;

test('acceptedTree accepts an unchanged checkout', () => {
  const r = repo({ 'a.txt': 'a\n' });
  assert.equal(acceptedTree(r.root, writeTree(r.root)), writeTree(r.root));
});

test('acceptedTree accepts a change that a session landing made', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const profile = r.profile();
  const expected = writeTree(r.root);
  startSession(profile, 's1');
  writeFileSync(join(sessionDir(r.root, 's1'), 'new.txt'), 'new\n');
  landSession(profile, 's1', noRun);
  assert.notEqual(writeTree(r.root), expected);
  assert.equal(acceptedTree(r.root, expected), writeTree(r.root));
  endSession(profile, 's1', noRun);
});

test('acceptedTree rejects an edit after a session landing', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const profile = r.profile();
  const expected = writeTree(r.root);
  startSession(profile, 's1');
  writeFileSync(join(sessionDir(r.root, 's1'), 'new.txt'), 'new\n');
  landSession(profile, 's1', noRun);
  writeFileSync(join(r.root, 'human.txt'), 'x\n');
  assert.equal(acceptedTree(r.root, expected), null);
  endSession(profile, 's1', noRun);
});

test('acceptedTree rejects a human edit when no session landed', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const expected = writeTree(r.root);
  writeFileSync(join(r.root, 'a.txt'), 'changed\n');
  assert.equal(acceptedTree(r.root, expected), null);
});
