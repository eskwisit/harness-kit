import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { sync } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { gate } from '../src/gate.ts';

const checks = (r: ReturnType<typeof repo>) => gate(r.profile(), { role: 'all', base: 'HEAD', commands: false }).steps[0]!.out;

test('gate asks for hk sync, and not for an approval, when an earlier hk version wrote a harness file', () => {
  const r = repo({ 'AGENTS.md': '# Team\n' });
  r.write({ '.claude/agents/hk-docs.md': 'old text of hk\n', 'AGENTS.md': '# Team\n\n<!-- hk:start -->\nold rules\n<!-- hk:end -->\n' });
  const out = checks(r);
  assert.match(out, /\.claude\/agents\/hk-docs\.md sync: .*Run: npx hk sync\. This file needs no approval/);
  assert.match(out, /AGENTS\.md sync: /);
  assert.doesNotMatch(out, /protected/);
  sync(r.profile(), false);
  assert.doesNotMatch(checks(r), /AGENTS\.md|hk-docs/);
});

test('gate still asks for an approval when the user text of a harness file changes', () => {
  const r = repo({ 'AGENTS.md': '# Team\n' });
  sync(r.profile(), false);
  r.write({ 'AGENTS.md': readFileSync(join(r.root, 'AGENTS.md'), 'utf8').replace('# Team', '# Changed') });
  assert.match(checks(r), /AGENTS\.md protected: /);
});
