import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { releaseNotes } from '../release-notes.ts';

test('release notes list each released package with its own changelog section', () => {
  const root = mkdtempSync(join(tmpdir(), 'hk-notes-'));
  const pkg = (dir: string, name: string, changelog?: string) => {
    mkdirSync(join(root, 'packages', dir), { recursive: true });
    writeFileSync(join(root, 'packages', dir, 'package.json'), JSON.stringify({ name }));
    if (changelog) writeFileSync(join(root, 'packages', dir, 'CHANGELOG.md'), changelog);
  };
  pkg('core', '@s/core', '## 0.3.0 (2026-12-08)\n\n### 🚀 Features\n\n- add x\n\n## 0.2.0 (2026-12-01)\n\n- old\n');
  pkg('gate', '@s/gate');
  const out = releaseNotes(root, ['@s/core@0.3.0', '@s/gate@0.1.1']);
  rmSync(root, { recursive: true, force: true });
  assert.match(out, /\| \[@s\/core\]\(https:\/\/www\.npmjs\.com\/package\/@s\/core\/v\/0\.3\.0\) \| 0\.3\.0 \|/);
  assert.match(out, /## @s\/core 0\.3\.0\n\n### 🚀 Features\n\n- add x\n/);
  assert.doesNotMatch(out, /old/);
  assert.match(out, /- add x\n\n## @s\/gate 0\.1\.1\n\nNo changelog entry\./);
});
