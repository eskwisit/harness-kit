import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { gate } from '../src/gate.ts';

test('gate tells the start and the end of each step', async () => {
  const r = repo();
  const lines: string[] = [];
  const proof = await gate(r.profile({ commands: { lint: 'true', test: 'false' } }), { role: 'all', base: 'HEAD', progress: (l) => lines.push(l) });
  assert.equal(proof.ok, false);
  assert.match(lines[0]!, /^gate all: checks pass in \d+s$/);
  assert.match(lines[1]!, /^gate all: lint started at \d\d:\d\d:\d\d: true$/);
  assert.match(lines[2]!, /^gate all: lint pass in \d+s$/);
  assert.match(lines[3]!, /^gate all: test started at .*: false$/);
  assert.match(lines[4]!, /^gate all: test fail in \d+s$/);
  assert.equal(lines.length, 5);
});

test('gate fills {scope} with the changed files of a role', async () => {
  const r = repo();
  r.write({ 'a.txt': 'x\n' });
  const proof = await gate(r.profile({ commands: { lint: 'echo {scope}' } }), { role: 'implementer', base: 'HEAD', files: ['a.txt'] });
  assert.equal(proof.steps.find((s) => s.name === 'lint')?.cmd, "echo --files='a.txt'");
});

test('gate skips the commands of a role without changed files', async () => {
  const r = repo();
  const lines: string[] = [];
  const proof = await gate(r.profile({ commands: { lint: 'false' } }), { role: 'implementer', base: 'HEAD', progress: (l) => lines.push(l) });
  assert.equal(proof.ok, true);
  assert.ok(lines.includes('gate implementer: no changed files, lint/test/build skipped'));
});

test('gate fills {scope} with the base for all', async () => {
  const r = repo();
  const proof = await gate(r.profile({ commands: { lint: 'echo {scope}' } }), { role: 'all', base: 'HEAD' });
  assert.equal(proof.steps.find((s) => s.name === 'lint')?.cmd, "echo --base='HEAD'");
});

test('gate with fast runs only format, style and lint of a role', async () => {
  const r = repo();
  r.write({ 'a.txt': 'x\n' });
  const lines: string[] = [];
  const commands = { format: 'true', lint: 'true', test: 'false', build: 'false' };
  const proof = await gate(r.profile({ commands }), { role: 'implementer', base: 'HEAD', files: ['a.txt'], fast: true, progress: (l) => lines.push(l) });
  assert.equal(proof.ok, true);
  assert.equal(proof.fast, true);
  assert.ok(!proof.steps.some((s) => s.name === 'test' || s.name === 'build'));
  assert.ok(lines.includes('gate implementer: fast, test/build skipped'));
});

test('gate with fast ignores fast for the role all', async () => {
  const r = repo();
  const proof = await gate(r.profile({ commands: { lint: 'true', test: 'true' } }), { role: 'all', base: 'HEAD', fast: true });
  assert.equal(proof.fast, undefined);
  assert.ok(proof.steps.some((s) => s.name === 'test'));
});
