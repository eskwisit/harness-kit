import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstEntry } from '../release-notes.ts';

const log = '# Changelog\n\n## 0.2.0 (2026-12-08)\n\n### 🩹 Fixes\n\n- **gate:** skip the tests\n\n## 0.1.0 (2026-12-01)\n\n### 🚀 Features\n\n- **core:** add the profile\n';

test('the first entry is the newest entry without its heading', () => {
  assert.equal(firstEntry(log), '### 🩹 Fixes\n\n- **gate:** skip the tests');
});

test('a changelog without an entry gives an empty text', () => {
  assert.equal(firstEntry('# Changelog\n'), '');
});
