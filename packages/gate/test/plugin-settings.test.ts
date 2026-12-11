import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseUserSettings } from '@eskwisit/core';

type DesktopSetting = { key: string; default: unknown };
type ClaudeOption = { default: unknown };

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const desktop = read<{ contributes: { settings: DesktopSetting[] } }>('../pi-desktop/manifest.json').contributes.settings;
const claude = read<{ userConfig: Record<string, ClaudeOption> }>('../.claude-plugin/plugin.json').userConfig;

test('the Claude Code userConfig and the PI-Desktop settings have the same keys and defaults', () => {
  assert.deepEqual(Object.keys(claude).sort(), desktop.map((s) => s.key).sort());
  for (const s of desktop) assert.deepEqual(claude[s.key]?.default, s.default, s.key);
});

test('hk reads each plugin setting', () => {
  const values = Object.fromEntries(desktop.map((s) => [s.key, s.default]));
  const parsed = parseUserSettings({ ...values, shellAllow: 'a', shellDeny: 'b' });
  assert.deepEqual(parsed, { agents: { commit: true, push: true, ask: 'protected', shell: { allow: ['a'], deny: ['b'] } }, worktrees: { cleanup: true }, run: { parallel: 4 } });
});
