import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { checkGate } from '../src/gate.ts';

const BAD = 'Utilize the aforementioned functionality subsequently.';

const out = (files: Record<string, string>) => {
  const r = repo({ 'AGENTS.md': '# Team\n' });
  r.write(files);
  const p = r.profile({ ste: { globs: ['**/*.md', '**/*.ts'], terms: [] } });
  return checkGate(p, { role: 'all', base: 'HEAD', commands: false, progress: () => undefined }).steps[0]!.out;
};

test('the ste check finds a wrong word in a prose file', () => {
  assert.match(out({ 'docs/a.md': `${BAD}\n` }), /docs\/a\.md/);
});

test('the ste check does not read code files', () => {
  assert.doesNotMatch(out({ 'src/a.ts': `/**\n * ${BAD}\n */\nexport const a = 1;\n` }), / ste: /);
});
