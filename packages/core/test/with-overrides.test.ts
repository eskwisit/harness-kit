import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { select, type Rule } from '../src/rules.ts';

const RULES: Rule[] = [
  { id: 'a11y.name', text: 'Name it.' },
  { id: 'echarts.aria', text: 'Add aria.' },
];

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'hk-ro-'));
  for (const [folder, text] of Object.entries(files)) {
  mkdirSync(join(root, '.agents/notes', folder), { recursive: true });
  writeFileSync(join(root, '.agents/notes', folder, 'rules.md'), text);
  }
  return root;
}

test('rule overrides replaces and drops by id', () => {
  const root = repo({ '': '- a11y.name: Label it. (2026-01-01)\n- echarts.aria: off (2026-01-01)\n' });
  assert.deepEqual(select(RULES, [], undefined, root).map((r) => r.text), ['Label it.']);
});

test('rule overrides lets the nearest folder win', () => {
  const root = repo({ '': '- a11y.name: root (2026-01-01)\n', 'src/app': '- a11y.name: off (2026-01-01)\n' });
  assert.deepEqual(select(RULES, ['src/app/x.ts'], undefined, root).map((r) => r.id), ['echarts.aria']);
  assert.deepEqual(select(RULES, ['lib/x.ts'], undefined, root).map((r) => r.text), ['root', 'Add aria.']);
});

test('rule overrides keeps rules with no root', () => {
  assert.deepEqual(select(RULES, []), RULES);
});
