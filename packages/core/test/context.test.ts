import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { context } from '../src/context.ts';
import { repo } from '../src/testing/repo.ts';

test('context lists profile, role, rules and live exports', () => {
  const r = repo({ 'testing/src/index.ts': "export { mockA } from './a';\nexport const mockB = 1;\n", 'testing/src/a.ts': 'export const mockA = 1;\n' });
  const out = context({ ...r.profile(), plugins: ['angular', 'conventions'], catalogs: { 'unit-tester': ['testing/*/index.ts', 'testing/src/index.ts'] } }, ['libs/x.spec.ts'], 'unit-tester');
  assert.match(out, /role unit-tester/);
  assert.match(out, /exports testing\/src\/index.ts: mockA, mockB/);
  assert.match(out, /Put mocks and fixtures in testing/);
});

test('hk context with an unknown role gives the rules for all roles and the role list, not an error', () => {
  const r = repo();
  const out = execFileSync(process.execPath, ['--conditions=hk-source', fileURLToPath(new URL('../src/cli.ts', import.meta.url)), 'context', 'src/a.ts', '--role', 'dev'], { cwd: r.root, encoding: 'utf8' });
  assert.match(out, /role dev is not known.*Roles: explorer, reviewer, implementer/);
  assert.match(out, /Do not write comments/);
});

test('hk context lists the design references of the profile', () => {
  const r = repo();
  const out = context({ ...r.profile(), design: ['design/kit.html'] }, ['src/a.html'], 'designer');
  assert.match(out, /design: design\/kit\.html\. Read these files before UI work/);
  assert.doesNotMatch(context(r.profile(), ['src/a.html']), /^design:/m);
});
