import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstEntry, mergeEntries, prependEntry, rootEntry } from '../changelog.ts';

const core = '## 0.3.0 (2026-12-08)\n\n### 🚀 Features\n\n- **commit:** sign the commits ([a1](u))\n\n### 🩹 Fixes\n\n- **packages:** add a README ([b2](u))\n';
const gate = '## 0.3.0 (2026-12-08)\n\n### 🩹 Fixes\n\n- **packages:** add a README ([b2](u))\n\n### 🧱 Updated Dependencies\n\n- Updated @s/core to 0.3.0\n';

test('a change that is in several packages shows one time, without the dependency updates', () => {
  assert.equal(mergeEntries([core, gate]), '### 🚀 Features\n\n- **commit:** sign the commits ([a1](u))\n\n### 🩹 Fixes\n\n- **packages:** add a README ([b2](u))');
});

test('the root entry lists the packages, and the newest entry comes first', () => {
  const entry = rootEntry('2026-12-08', [{ name: '@s/core', version: '0.3.0' }, { name: '@s/gate', version: '0.3.0' }], [core, gate]);
  assert.match(entry, /^## 2026-12-08\n\n\| Package \| Version \|/);
  assert.match(entry, /\| \[@s\/gate\]\(https:\/\/www\.npmjs\.com\/package\/@s\/gate\/v\/0\.3\.0\) \| 0\.3\.0 \|/);
  assert.equal(entry.match(/add a README/g)?.length, 1);
  const log = prependEntry(prependEntry('', '## 2026-12-01\n\n- old\n'), entry);
  assert.match(log, /^# Changelog\n\n## 2026-12-08\n/);
  assert.match(firstEntry(log), /sign the commits/);
  assert.doesNotMatch(firstEntry(log), /old/);
});

test('only dependency updates give a short line', () => {
  assert.match(rootEntry('2026-12-08', [{ name: '@s/gate', version: '0.3.1' }], [gate.replace(/### 🩹[\s\S]*?(?=### 🧱)/, '')]), /Only the versions of the dependencies changed\./);
});
