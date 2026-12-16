import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROLES } from '@eskwisit/core';
import { repo } from '@eskwisit/core/testing';
import { MAX_GOTCHAS, parse, PROMOTE_AT, serialize } from '../src/gotcha.ts';
import { notesCommand } from '../src/commands.ts';
import { add, learn } from '../src/notes.ts';
import { plugin } from '../src/plugin.ts';
import { SIGNATURES_FILE } from '../src/signatures.ts';
import { list } from '../src/store.ts';

const bump = (root: string, n: number, text = 'a -> b') => {
  for (let i = 0; i < n; i++) add(root, { text, path: 'a.ts' });
};

test('parse and serialize keep the seen count, and a line with no count is seen 1', () => {
  const g = parse('- a -> b (2026-01-01)\n- c -> d (2026-01-02, seen 4)\n', '', 'ts');
  assert.deepEqual(g.map((x) => x.seen), [1, 4]);
  assert.match(serialize(g, '', 'ts'), /- a -> b \(2026-01-01\)\n- c -> d \(2026-01-02, seen 4\)\n$/);
});

test('add with the same cause makes no new line: it adds 1 seen, and keeps the newest fix', () => {
  const r = repo();
  add(r.root, { text: 'Same  Cause -> old fix', path: 'a.ts' });
  const out = add(r.root, { text: 'same cause -> new fix', path: 'a.ts' });
  assert.equal(out.refreshed, true);
  assert.deepEqual(list(r.root).map((g) => [g.text, g.seen]), [['same cause -> new fix', 2]]);
});

test('learn with a signature links it, and recall adds 1 seen and gives the line', () => {
  const r = repo();
  learn(r.root, { paths: ['src/a.ts'], text: 'x -> y', sig: 'sig1' });
  const links = JSON.parse(readFileSync(join(r.root, SIGNATURES_FILE), 'utf8')) as Record<string, unknown>;
  assert.deepEqual(Object.keys(links), ['sig1']);
  assert.deepEqual(plugin.recall?.(r.root, { paths: [], sig: 'sig1' }), ['- gotcha (src, ts): x -> y']);
  assert.equal(list(r.root)[0]?.seen, 2);
  assert.deepEqual(plugin.recall?.(r.root, { paths: [], sig: 'none' }), []);
});

test('recall drops the links of gotchas that are gone', () => {
  const r = repo();
  add(r.root, { text: 'x -> y', path: 'a.ts', sig: 'zz' });
  add(r.root, { text: 'p -> q', path: 'b.ts', sig: 'aa' });
  notesCommand(['rm', '.agents/notes/ts.md', 'x -> y'], { root: () => r.root, out: () => undefined, fail: () => 1 } as never);
  assert.deepEqual(plugin.recall?.(r.root, { paths: [], sig: 'zz' }), []);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(r.root, SIGNATURES_FILE), 'utf8'))), ['aa']);
});

test('start gives one line for each gotcha at the threshold, at most 5', () => {
  const r = repo();
  bump(r.root, PROMOTE_AT - 1);
  assert.deepEqual(plugin.start?.(r.root), []);
  bump(r.root, 1);
  const [line, ...rest] = plugin.start?.(r.root) ?? [];
  assert.match(line ?? '', /^gotcha seen 3 times \(\.agents\/notes\/ts\.md\): a -> b\. Make it a lint rule or a test, then run: .+ notes rm \.agents\/notes\/ts\.md "a"$/);
  assert.equal(rest.length, 0);
  for (let i = 0; i < 7; i++) bump(r.root, PROMOTE_AT, `t${i} -> f`);
  assert.equal(plugin.start?.(r.root)?.length, 5);
});

test('promote lists all candidates', () => {
  const r = repo();
  const out: string[] = [];
  const ctx = { root: () => r.root, out: (l: string) => out.push(l), fail: () => 1 } as never;
  notesCommand(['promote'], ctx);
  bump(r.root, 3);
  bump(r.root, 3, 'c -> d');
  notesCommand(['promote'], ctx);
  assert.equal(out[0], 'no gotcha to promote');
  assert.equal(out.length, 3);
});

test('a full file drops the lowest seen count first, then the oldest', () => {
  const r = repo();
  bump(r.root, 3, 'hot -> fix');
  for (let i = 0; i < MAX_GOTCHAS; i++) bump(r.root, 1, `t${i} -> f`);
  const texts = list(r.root).map((g) => g.text);
  assert.equal(texts.length, MAX_GOTCHAS);
  assert.ok(texts.includes('hot -> fix'));
  assert.ok(!texts.includes('t0 -> f'));
});

test('the reviewer role tells the agent to store each defect', () => {
  const lines = ROLES.find((r) => r.id === 'reviewer')?.lines ?? [];
  assert.ok(lines.includes('For each defect, run: hk notes add "<cause> -> <fix>" --path <file> --type review.'));
});
