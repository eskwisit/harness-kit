import assert from 'node:assert/strict';
import { test } from 'node:test';
import { role } from '@eskwisit/core';
import { argv, effortArgs } from '../src/host.ts';
import { lessonOf } from '../src/prompt.ts';

const after = (cmd: string[], flag: string) => cmd[cmd.indexOf(flag) + 1];

test('a claude worker is isolated: tools of its role, no settings, no project instructions, no session', () => {
  const reader = argv('claude', role('explorer'), 'sys', 'msg', 'p/small-1', 'low');
  assert.equal(after(reader, '--tools'), 'Read,Glob,Grep,Bash');
  assert.equal(after(reader, '--setting-sources'), '');
  assert.equal(after(reader, '--effort'), 'low');
  for (const flag of ['--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands']) assert.ok(reader.includes(flag), flag);
  const writer = argv('claude', role('implementer'), 'sys', 'msg', 'p/mid-1', 'medium');
  assert.equal(after(writer, '--tools'), 'Read,Glob,Grep,Bash,Edit,Write');
  assert.match(after(writer, '--allowedTools') ?? '', /Bash\(hk gate:\*\)/);
});

test('a pi worker gets no context files and the thinking level', () => {
  const cmd = argv('pi', role('reviewer'), 'sys', 'msg', 'p/large-1', 'high');
  assert.ok(cmd.includes('--no-context-files') && cmd.includes('--no-session'));
  assert.equal(after(cmd, '--thinking'), 'high');
});

test('without a model, a worker gets no model flag', () => {
  assert.equal(argv('claude', role('explorer'), 'sys', 'msg', undefined).includes('--model'), false);
  assert.equal(argv('pi', role('explorer'), 'sys', 'msg', undefined).includes('--model'), false);
});

test('thinking off gives no claude flag and the pi level off', () => {
  assert.deepEqual(effortArgs('claude', 'off'), []);
  assert.deepEqual(effortArgs('pi', 'off'), ['--thinking', 'off']);
  assert.deepEqual(effortArgs('claude'), []);
});

test('a lesson counts only after a failed gate and in the form cause -> fix', () => {
  const report = 'GOTCHA: vi.mock on a local module does nothing -> use TestBed providers\nDONE';
  assert.equal(lessonOf(report, true), 'vi.mock on a local module does nothing -> use TestBed providers');
  assert.equal(lessonOf(report, false), undefined);
  assert.equal(lessonOf('GOTCHA: no arrow here\nDONE', true), undefined);
});

test('a reader and a writer may run hk notes', () => {
  for (const id of ['reviewer', 'implementer', 'merger']) assert.match(after(argv('claude', role(id), 's', 'm', undefined), '--allowedTools') ?? '', /Bash\(hk notes:\*\)/);
});
