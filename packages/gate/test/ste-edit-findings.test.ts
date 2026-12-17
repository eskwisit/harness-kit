import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { steEditFindings } from '../src/ste-edit-findings.ts';
import { steRules } from '../src/ste-rules.ts';

test('steEditFindings gives the findings of a changed prose file at once', () => {
  const r = repo();
  r.write({ 'docs/a.md': 'Utilize the tool.\n', 'docs/b.md': 'Remove the cover.\n', 'src/a.ts': 'export const a = 1;\n' });
  const p = r.profile({ ste: { globs: ['**/*.md'], terms: [] } });
  assert.match(steEditFindings(p, ['docs/a.md']) ?? '', /docs\/a\.md:1 ste: "Utilize" is not STE/);
  assert.equal(steEditFindings(p, ['src/a.ts']), null);
});

test('steRules gives the hint line when the ste check applies', () => {
  const p = repo().profile();
  assert.match(steRules(p)[0] ?? '', /^- not STE: now->at this time/);
  assert.deepEqual(steRules(repo().profile({ checks: ['limits'] })), []);
});
