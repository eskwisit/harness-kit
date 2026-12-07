import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/harness/testing';
import { add, checkNotes, format, init, list, migrate, retire, select } from '../src/index.ts';

test('add, select by path, retire', () => {
  const r = repo();
  init(r.root);
  const a = add(r.root, { kind: 'gotcha', title: 'Vitest mocks only npm', paths: ['**/*.spec.ts'], body: 'vi.mock of a local file fails -> use TestBed providers.' });
  const b = add(r.root, { kind: 'decision', title: 'Vitest mocks only npm', paths: [], body: 'x' });
  assert.equal(a.slug, 'vitest-mocks-only-npm');
  assert.equal(b.slug, 'vitest-mocks-only-npm-2');
  assert.deepEqual(select(list(r.root), ['libs/a.spec.ts']).map((n) => n.slug), ['vitest-mocks-only-npm', 'vitest-mocks-only-npm-2']);
  assert.deepEqual(select(list(r.root), ['libs/a.ts']).map((n) => n.slug), ['vitest-mocks-only-npm-2']);
  retire(r.root, 'vitest-mocks-only-npm-2', 'vitest-mocks-only-npm');
  assert.deepEqual(format(select(list(r.root), [])), ['- gotcha vitest-mocks-only-npm: Vitest mocks only npm. vi.mock of a local file fails -> use TestBed providers.']);
});

test('migrate MEMORY.md sections into decisions', () => {
  const r = repo();
  writeFileSync(join(r.root, 'MEMORY.md'), '# Memory\n\n## Use pnpm\nNot npm.\n\n## No baseUrl\nTS5090.\n');
  assert.deepEqual(migrate(r.root).map((n) => n.slug), ['use-pnpm', 'no-baseurl']);
});

test('check: folder, front matter, body size', () => {
  const files: Record<string, string> = {
    '.agents/notes/gotchas/ok.md': '---\ntitle: A\npaths: ["**"]\nstatus: active\ncreated: 2026-01-01\n---\nCause -> fix.\n',
    '.agents/notes/other/x.md': 'x',
    '.agents/notes/gotchas/raw.md': 'no front matter',
    '.agents/notes/decisions/long.md': `---\ntitle: L\npaths: ["**"]\n---\n${'line\n'.repeat(7)}`,
  };
  const issues = checkNotes(Object.keys(files), (p) => files[p]!).map((i) => i.file);
  assert.deepEqual(issues, ['.agents/notes/other/x.md', '.agents/notes/gotchas/raw.md', '.agents/notes/decisions/long.md']);
});
