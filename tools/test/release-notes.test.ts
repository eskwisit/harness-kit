import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changes, firstEntry, releaseEntry, renderChangelog, type Release } from '../changelog.ts';

const commit = (subject: string, body = '') => ({ sha: `${subject.length}abcdef0123`, subject, body });

const old: Release = { day: '2026-12-01', packages: [{ name: '@s/core', version: '0.1.0' }], commits: [commit('feat(core): add the profile')] };
const next: Release = {
  day: '2026-12-08',
  packages: [{ name: '@s/gate', version: '0.2.0' }, { name: '@s/core', version: '0.2.0' }],
  commits: [commit('fix(gate): skip the tests'), commit('refactor(core)!: change the rule names'), commit('chore(release): publish the new versions'), commit('docs(core): add a README')],
};

test('the changes show one heading for each visible type, and the breaking changes at the end', () => {
  const text = changes(next.commits);
  assert.match(text, /^### 🩹 Fixes\n\n- \*\*gate:\*\* skip the tests \(\[/);
  assert.match(text, /### 💅 Refactors\n\n- ⚠️  \*\*core:\*\* change the rule names/);
  assert.match(text, /### ⚠️  Breaking Changes\n\n- \*\*core:\*\* change the rule names/);
  assert.doesNotMatch(text, /publish the new versions|add a README/);
  assert.match(changes([commit('fix: stop', 'BREAKING CHANGE: the API changes')]), /Breaking Changes/);
});

test('the entry lists the packages by name', () => {
  const entry = releaseEntry(next);
  assert.match(entry, /^## v0\.2\.0 \(2026-12-08\)\n\n\| Package \| Version \|\n\| --- \| --- \|\n\| \[@s\/core\]/);
  assert.match(releaseEntry({ ...next, commits: [] }), /Only the versions of the packages changed\./);
});

test('the full changelog shows the newest release first, and the first entry is the newest', () => {
  const log = renderChangelog([old, next]);
  assert.match(log, /^# Changelog\n\n## v0\.2\.0 \(2026-12-08\)\n/);
  assert.ok(log.indexOf('2026-12-08') < log.indexOf('2026-12-01'));
  assert.match(firstEntry(log), /skip the tests/);
  assert.doesNotMatch(firstEntry(log), /add the profile/);
});
