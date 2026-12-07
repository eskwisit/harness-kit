import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { context } from '../src/context.ts';
import { parseDrafts, addDrafts } from '../src/superagent/plan.ts';
import { citations } from '../src/superagent/citations.ts';
import { system } from '../src/superagent/prompt.ts';
import { role } from '../src/superagent/roles.ts';
import { add, list, overlaps } from '../src/superagent/store.ts';
import { land, prepare } from '../src/superagent/worktree.ts';
import { snapshot, writeTree } from '../src/git.ts';
import { repo } from './repo.ts';

test('overlapping writer tickets are serialized', () => {
  const r = repo();
  const a = add(r.root, { role: 'angular-ui', goal: 'a', paths: ['libs/ui/**'] }, true);
  const b = add(r.root, { role: 'state', goal: 'b', paths: ['libs/ui/store/**'] }, true);
  const c = add(r.root, { role: 'state', goal: 'c', paths: ['libs/data/**'] }, true);
  assert.deepEqual([a.after, b.after, c.after], [[], ['T1'], []]);
  assert.equal(overlaps(['a/**'], ['b/**']), false);
});

test('planner drafts map indexes to ids', () => {
  const r = repo();
  const drafts = parseDrafts('text [{"role":"explorer","goal":"find","paths":[]},{"role":"angular-ui","goal":"do","paths":["x/**"],"after":[0]}]');
  const made = addDrafts(r.root, drafts);
  assert.deepEqual(made.map((t) => t.after), [[], ['T1']]);
  assert.throws(() => parseDrafts('[{"role":"wizard","goal":"x","paths":[]}]'), /unknown role/);
  assert.equal(list(r.root).length, 2);
});

test('citations must exist', () => {
  const r = repo({ 'src/a.ts': 'one\ntwo\n' });
  assert.equal(citations('src/a.ts:2 has two', r.root).ok, true);
  assert.equal(citations('src/a.ts:99 invented', r.root).ok, false);
  assert.equal(citations('no citation here', r.root).ok, false);
  assert.equal(citations('NONE', r.root).ok, true);
});

test('worker system prompt is fixed and scoped', () => {
  const s = system(role('angular-ui'), { id: 'T1', role: 'angular-ui', goal: 'g', paths: ['libs/ui/**'], after: [], status: 'todo', attempts: 0 });
  assert.match(s, /Change only files that match: libs\/ui\/\*\*/);
  assert.match(s, /hk gate --ticket T1/);
  assert.match(s, /Do not write comments/);
});

test('worktree carries uncommitted work and lands the proved tree', () => {
  const r = repo({ 'a.txt': 'a\n' });
  r.write({ 'wip.txt': 'wip\n' });
  const t = prepare(r.root, 'T9');
  writeFileSync(join(t.dir, 'b.txt'), 'b\n');
  const tree = writeTree(t.dir);
  assert.deepEqual(snapshot(t.dir, t.base).changes, [{ path: 'b.txt', status: 'A' }]);
  assert.equal(land(r.root, t.base, tree).ok, true);
  assert.deepEqual(snapshot(r.root, 'HEAD').changes.map((c) => c.path).sort(), ['b.txt', 'wip.txt']);
});

test('context lists profile, role, rules and live exports', () => {
  const r = repo({ 'testing/src/index.ts': "export { mockA } from './a';\nexport const mockB = 1;\n", 'testing/src/a.ts': 'export const mockA = 1;\n' });
  const out = context({ ...r.profile(), packs: ['angular', 'webdev'], catalogs: { 'unit-tester': ['testing/*/index.ts', 'testing/src/index.ts'] } }, ['libs/x.spec.ts'], 'unit-tester');
  assert.match(out, /role unit-tester/);
  assert.match(out, /exports testing\/src\/index.ts: mockA, mockB/);
  assert.match(out, /Put mocks and fixtures in testing/);
});

test('pi error events count as failure', async () => {
  const { lastAssistant } = await import('../src/superagent/host.ts');
  const jsonl = '{"type":"message_end","message":{"role":"assistant","content":[],"stopReason":"error","errorMessage":"OAuth refresh failed"}}\n';
  assert.deepEqual(lastAssistant(jsonl), { text: 'OAuth refresh failed', error: 'OAuth refresh failed' });
  const ok = '{"type":"message_end","message":{"role":"assistant","content":[{"type":"text","text":"DONE"}],"stopReason":"stop"}}\n';
  assert.deepEqual(lastAssistant(ok), { text: 'DONE' });
});

test('citations: phantom last line and directories fail', () => {
  const r = repo({ 'src/a.ts': 'one\ntwo\n' });
  assert.equal(citations('src/a.ts:3 phantom', r.root).ok, false);
  assert.equal(citations('src:1 dir', r.root).ok, false);
});

test('patch with trailing spaces lands exactly', () => {
  const r = repo({ 'a.txt': 'a\n' });
  const t = prepare(r.root, 'T8');
  writeFileSync(join(t.dir, 'a.txt'), 'a\nb  ');
  const tree = writeTree(t.dir);
  assert.equal(land(r.root, t.base, tree).ok, true);
  assert.equal(writeTree(r.root), tree);
});
