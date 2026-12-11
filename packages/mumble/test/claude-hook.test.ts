import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

process.env['XDG_CONFIG_HOME'] = mkdtempSync(join(tmpdir(), 'mumble-config-'));

test('the Claude hook uses the repo voice, and a switch in the session wins over it', async () => {
  const { handle } = await import('../src/claude-hook.ts');
  const cwd = mkdtempSync(join(tmpdir(), 'mumble-repo-'));
  mkdirSync(join(cwd, '.git'));
  writeFileSync(join(cwd, 'harness.json'), JSON.stringify({ agents: { voice: 'ultra' } }));
  const session = `claude-hook-${process.pid}-${Date.now()}`;
  assert.match(handle({ hook_event_name: 'SessionStart', session_id: session, cwd }), /Voice: ultra/);
  handle({ hook_event_name: 'UserPromptSubmit', session_id: session, cwd, prompt: '/mumble ste' });
  assert.match(handle({ hook_event_name: 'SessionStart', session_id: session, cwd }), /Voice: STE/);
});
