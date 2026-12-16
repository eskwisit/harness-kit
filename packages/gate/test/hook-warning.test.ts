import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { AGENTS } from '@eskwisit/core';
import { ADAPTERS, HOOK_AGENTS } from '../src/adapters/index.ts';
import { failureOutput, firstWarning } from '../src/hook-warning.ts';
import { installCommand } from '@eskwisit/core';
import { failureWarning, missingWarning } from '../src/install-hint.ts';

const MSG = 'hk hook failed: boom';

const START: Record<string, (id: string) => object> = {
  claude: (id) => ({ hook_event_name: 'SessionStart', session_id: id }),
  codex: (id) => ({ hook_event_name: 'SessionStart', session_id: id }),
  cursor: (id) => ({ hook_event_name: 'sessionStart', conversation_id: id }),
  antigravity: (id) => ({ hookEventName: 'SessionStart', sessionId: id, conversationId: id, session_id: id, conversation_id: id }),
};

test('every agent with a hook file shape has a failure test, and pi agents use the extension', () => {
  assert.deepEqual(Object.keys(START).sort(), [...HOOK_AGENTS].sort());
  for (const a of AGENTS) assert.ok(a.hookAdapter ? START[a.hookAdapter] : a.id.startsWith('pi'), a.id);
});

for (const agent of HOOK_AGENTS) {
  test(`a failed hk hook of ${agent} shows the warning to the agent once for each session`, () => {
    const id = randomUUID();
    const text = JSON.stringify(START[agent]!(id));
    const first = JSON.stringify(failureOutput(agent, text, MSG));
    assert.match(first, /hk hook failed: boom/);
    assert.equal(failureOutput(agent, text, MSG), null);
    assert.match(JSON.stringify(failureOutput(agent, JSON.stringify(START[agent]!(randomUUID())), MSG)), /boom/);
  });
}

test('the claude failure output has a system message and context', () => {
  const out = failureOutput('claude', JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: randomUUID() }), MSG) as Record<string, unknown>;
  assert.equal(out['systemMessage'], MSG);
  assert.deepEqual(out['hookSpecificOutput'], { hookEventName: 'UserPromptSubmit', additionalContext: MSG });
});

test('the failure output stays empty for events that cannot carry a message and for bad input', () => {
  const id = randomUUID();
  assert.equal(failureOutput('claude', JSON.stringify({ hook_event_name: 'PreToolUse', session_id: id }), MSG), null);
  assert.equal(failureOutput('claude', 'not json', MSG), null);
  assert.equal(failureOutput('codex', '[]', MSG), null);
  assert.ok(ADAPTERS['codex']);
});

test('the warning marker is given once for a session', () => {
  const id = `s-${randomUUID()}`;
  assert.equal(firstWarning(id), true);
  assert.equal(firstWarning(id), false);
});

test('the warnings name the install command', () => {
  const root = process.cwd();
  assert.match(installCommand(root), /^(pnpm|npm|yarn|bun) install$/);
  assert.ok(missingWarning(root).includes(installCommand(root)));
  assert.ok(failureWarning(root, 'x'.repeat(500)).length < 400);
});
