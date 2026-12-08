import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectE2e } from '../src/detect-e2e.ts';
import { detect, load } from '../src/profile.ts';
import { role } from '../src/roles.ts';
import { repo } from '../src/testing/repo.ts';

test('without an e2e tool, the e2e-tester gets generic paths and no command', () => {
  const e2e = detectE2e(repo().root, 'pnpm', false);
  assert.ok(e2e.write.includes('e2e/**'));
  assert.ok(!e2e.write.some((g) => g.includes('cypress')));
  assert.equal(e2e.command, undefined);
});

test('Playwright gives its test folder and its command', () => {
  const r = repo({ 'apps/web-e2e/playwright.config.ts': "export default { testDir: './src' };\n" });
  const e2e = detectE2e(r.root, 'pnpm', false);
  assert.ok(e2e.write.includes('apps/web-e2e/src/**'));
  assert.ok(!e2e.write.some((g) => g.includes('cypress')));
  assert.equal(e2e.command, 'pnpm playwright test');
});

test('Cypress gives its paths, and the profile and harness.json set the role', () => {
  const r = repo({ 'cypress.config.ts': 'export default {};\n' });
  assert.ok(role('e2e-tester', detect(r.root)).write.includes('**/*.cy.ts'));
  r.write({ 'harness.json': JSON.stringify({ roles: { 'e2e-tester': { write: ['specs/**'], tier: 'small' } } }) });
  const p = load(r.root);
  assert.deepEqual(role('e2e-tester', p).write, ['specs/**']);
  assert.equal(role('e2e-tester', p).tier, 'small');
  assert.equal(role('e2e-tester').write.includes('**/*.cy.ts'), false);
});
