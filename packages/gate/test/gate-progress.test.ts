import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { gate } from '../src/gate.ts';

test('gate tells the start and the end of each step', () => {
  const r = repo();
  const lines: string[] = [];
  const proof = gate(r.profile({ commands: { lint: 'true', test: 'false' } }), { role: 'all', base: 'HEAD', progress: (l) => lines.push(l) });
  assert.equal(proof.ok, false);
  assert.match(lines[0]!, /^gate all: checks pass in \d+s$/);
  assert.match(lines[1]!, /^gate all: lint started at \d\d:\d\d:\d\d: true$/);
  assert.match(lines[2]!, /^gate all: lint pass in \d+s$/);
  assert.match(lines[3]!, /^gate all: test started at .*: false$/);
  assert.match(lines[4]!, /^gate all: test fail in \d+s$/);
  assert.equal(lines.length, 5);
});
