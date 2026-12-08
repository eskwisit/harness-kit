import assert from 'node:assert/strict';
import { test } from 'node:test';
import { context } from '../src/context.ts';
import { repo } from '../src/testing/repo.ts';

test('context lists profile, role, rules and live exports', () => {
  const r = repo({ 'testing/src/index.ts': "export { mockA } from './a';\nexport const mockB = 1;\n", 'testing/src/a.ts': 'export const mockA = 1;\n' });
  const out = context({ ...r.profile(), packs: ['angular', 'conventions'], catalogs: { 'unit-tester': ['testing/*/index.ts', 'testing/src/index.ts'] } }, ['libs/x.spec.ts'], 'unit-tester');
  assert.match(out, /role unit-tester/);
  assert.match(out, /exports testing\/src\/index.ts: mockA, mockB/);
  assert.match(out, /Put mocks and fixtures in testing/);
});
