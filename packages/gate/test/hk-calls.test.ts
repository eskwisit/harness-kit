import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_AGENTS } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { codex } from '../src/adapters/codex.ts';
import { approveCall, hidesHkSubcommand, hkCalls } from '../src/hk-calls.ts';
import { shellDecision } from '../src/shell-rules.ts';

const BYPASSES = [
  "pnpm hk 'approve' harness.json",
  'pnpm hk "approve" harness.json',
  'hk \\\napprove harness.json',
  'hk \\\n  approve harness.json',
  'hk $X harness.json',
  'hk ${X} harness.json',
  'hk $(echo approve) harness.json',
  'hk `echo approve` harness.json',
  'hk a"pp"rove harness.json',
  "hk ap'p'rove harness.json",
  'hk \\approve harness.json',
  'hk appro?e harness.json',
  'hk app*ve harness.json',
  'hk {approve,x}',
  'hk [a]pprove harness.json',
  'hk <x approve harness.json',
  'hk 2>/dev/null approve harness.json',
  'pnpm exec hk "approve" harness.json',
  'npx hk "approve" harness.json',
  'FOO=1 env hk "approve" x',
  'pnpm -C . hk "approve" x',
  "bash -c 'hk \"approve\" x'",
  "sh -c 'hk approve x'",
  'eval "hk $(printf approve) x"',
  'eval hk ap""prove x',
  'echo approve | xargs hk',
  'echo approve x | xargs -n2 pnpm hk',
  "parallel hk ::: approve",
  'find . -exec hk {} +',
  '"hk" $X x',
  'h\\k "approve" x',
  './node_modules/.bin/hk "approve" x',
  '(hk "approve" x)',
  'x=$(hk "approve" x)',
  'HK "approve" x',
];

const profile = () => repo().profile({ agents: { ...DEFAULT_AGENTS, shell: { allow: [], deny: [] } } });

test('shellDecision asks the user for each hk call whose subcommand the shell can change', () => {
  const p = profile();
  for (const cmd of BYPASSES) assert.equal(shellDecision(p, cmd).decision, 'ask', cmd);
});

test('shellDecision lets normal hk commands run', () => {
  const p = profile();
  for (const cmd of ['pnpm hk status', 'hk sync --check', 'pnpm exec hk gate implementer --fast', 'npx hk --help', 'hk', 'pnpm hk notes add "x -> y" --path src', 'cd packages/hk && ls'])
    assert.deepEqual(shellDecision(p, cmd), { decision: 'allow' }, cmd);
});

test('hkCalls reads the literal subcommand of each hk call', () => {
  assert.deepEqual(hkCalls('pnpm hk status && FOO=1 pnpm exec hk sync --check'), [{ sub: 'status', args: [] }, { sub: 'sync', args: ['--check'] }]);
  assert.deepEqual(hkCalls('hk \\\napprove a.ts'), [{ sub: 'approve', args: ['a.ts'] }]);
  assert.equal(hkCalls('bash -c "hk approve a.ts"')[0]?.sub, 'approve');
  assert.equal(hkCalls("hk 'approve'")[0]?.sub, null);
  assert.equal(hkCalls('echo x | xargs hk status')[0]?.sub, 'status');
});

test('approveCall finds only a literal approve subcommand, and hidesHkSubcommand finds the others', () => {
  assert.ok(approveCall('cd x && pnpm hk approve a.ts'));
  assert.deepEqual(approveCall('./node_modules/.bin/hk approve a.ts'), { sub: 'approve', args: ['a.ts'] });
  assert.equal(hidesHkSubcommand('node_modules/.bin/hk status'), false);
  assert.ok(approveCall('hk approve"" a.ts'));
  assert.equal(approveCall("pnpm hk 'approve' a.ts"), undefined);
  assert.ok(hidesHkSubcommand("pnpm hk 'approve' a.ts"));
  assert.equal(hidesHkSubcommand('pnpm hk status'), false);
  assert.equal(approveCall('pnpm hk status'), undefined);
});

test('the Codex adapter blocks a hidden hk subcommand and lets Codex ask for a literal hk approve', () => {
  const ask = { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'Hidden.' } };
  const bash = (command: string) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });
  assert.equal(codex.output(ask, bash('hk approve a.ts'), {}), null);
  const out = codex.output(ask, bash("hk 'approve' a.ts"), {}) as { hookSpecificOutput: { permissionDecision: string } };
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
});

test('hk as an argument of another command is not an hk call', () => {
  for (const cmd of ['grep -rn "hk" packages/', 'rg hk src/', 'echo hk "x"']) assert.deepEqual(hkCalls(cmd), [], cmd);
  for (const cmd of ["sh -c 'hk approve x'", 'FOO=1 hk approve x', 'echo `hk approve x`', 'xargs -n1 hk approve']) assert.ok(approveCall(cmd), cmd);
});
