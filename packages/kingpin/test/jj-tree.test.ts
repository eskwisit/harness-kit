import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { jj, jjInstalled, writeTree } from '@eskwisit/core';
import { colocate, repo } from '@eskwisit/core/testing';
import { conflictedPaths, isConflicted } from '../src/jj-ops.ts';
import type { Ticket } from '../src/store.ts';
import { backendFor, prepareTree } from '../src/tree-backend.ts';

const FILE = 'a\nb\nc\nd\ne\n';

const ticket = (id: string, merge?: Ticket['merge']): Ticket => ({ id, role: 'implementer', goal: 'g', paths: [], after: [], status: 'proved', attempts: 1, ...(merge ? { merge } : {}) });

test('a jj ticket lands as its own change, a conflict leaves main clean and a merger ticket resolves it', { skip: !jjInstalled() }, () => {
  const r = repo({ 'a.txt': FILE });
  colocate(r.root);
  const backend = backendFor(r.profile());
  assert.equal(backend.name, 'jj');
  const one = prepareTree(backend, r.root, 'T1');
  const two = prepareTree(backend, r.root, 'T2');
  writeFileSync(join(one.dir, 'a.txt'), FILE.replace('c\n', 'one\n'));
  writeFileSync(join(two.dir, 'a.txt'), FILE.replace('c\n', 'two\n'));
  const landed = backend.landTicket(r.root, { ...ticket('T1'), base: one.base, proof: { tree: writeTree(one.dir) } as Ticket['proof'] }, 'hk T1 implementer: g', false);
  assert.equal(landed.ok, true);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), FILE.replace('c\n', 'one\n'));
  assert.match(jj(r.root, ['log', '-r', '@-', '--no-graph', '-T', 'description']), /hk T1 implementer/);
  const clash = backend.landTicket(r.root, { ...ticket('T2'), base: two.base, proof: { tree: writeTree(two.dir) } as Ticket['proof'] }, 'hk T2 implementer: g', false);
  assert.equal(clash.ok, false);
  assert.ok(clash.change);
  assert.equal(isConflicted(r.root), false);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8').includes('<<<<'), false);
  backend.remove(r.root, one.dir);
  backend.remove(r.root, two.dir);
  assert.equal(existsSync(two.dir), false);
  const merger = prepareTree(backend, r.root, 'T3', clash.change);
  assert.deepEqual(conflictedPaths(merger.dir), ['a.txt']);
  assert.equal(isConflicted(merger.dir), true);
  assert.match(readFileSync(join(merger.dir, 'a.txt'), 'utf8'), /<<<<<<</);
  writeFileSync(join(merger.dir, 'a.txt'), FILE.replace('c\n', 'one\ntwo\n'));
  assert.equal(isConflicted(merger.dir), false);
  const t3 = { ...ticket('T3', { base: merger.base, tree: merger.base, change: clash.change }), base: merger.base, proof: { tree: writeTree(merger.dir) } as Ticket['proof'] };
  assert.equal(backend.landTicket(r.root, t3, 'hk T3 merger: g', false).ok, true);
  assert.equal(readFileSync(join(r.root, 'a.txt'), 'utf8'), FILE.replace('c\n', 'one\ntwo\n'));
  assert.equal(isConflicted(r.root), false);
  backend.removeTickets(r.root);
  assert.equal(jj(r.root, ['workspace', 'list']).split('\n').length, 1);
});
