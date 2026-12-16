import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { sync } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { checkGate } from '../src/gate.ts';

const run = (r: ReturnType<typeof repo>, lines: string[] = []) => checkGate(r.profile(), { role: 'all', base: 'HEAD', commands: false, progress: (l) => lines.push(l) });
const checks = (r: ReturnType<typeof repo>) => run(r).steps[0]!.out;

test('gate runs hk sync, without an approval, when an earlier hk version wrote a harness file', () => {
  const r = repo({ 'AGENTS.md': '# Team\n' });
  r.write({ '.claude/agents/hk-docs.md': 'old text of hk\n', 'AGENTS.md': '# Team\n\n<!-- hk:start -->\nold rules\n<!-- hk:end -->\n' });
  const lines: string[] = [];
  const proof = run(r, lines);
  assert.equal(proof.steps[0]!.out, '');
  assert.equal(proof.ok, true);
  assert.match(lines[0]!, /hk sync updated 2 harness files/);
  assert.doesNotMatch(readFileSync(join(r.root, 'AGENTS.md'), 'utf8'), /old rules/);
  assert.notEqual(readFileSync(join(r.root, '.claude/agents/hk-docs.md'), 'utf8'), 'old text of hk\n');
});

test('gate still asks for an approval when the user text of a harness file changes', () => {
  const r = repo({ 'AGENTS.md': '# Team\n' });
  sync(r.profile(), false);
  r.write({ 'AGENTS.md': readFileSync(join(r.root, 'AGENTS.md'), 'utf8').replace('# Team', '# Changed') });
  assert.match(checks(r), /AGENTS\.md protected: /);
});
