import { existsSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ADAPTERS, type RawInput } from './adapters/index.ts';
import type { HookInput } from './claude-hook.ts';

const WARN_EVENTS = new Set(['SessionStart', 'UserPromptSubmit', 'PreInvocation']);
const MARK_TTL_MS = 12 * 3600 * 1000;

const markFile = (session: string) => join(tmpdir(), `hk-warn-${session.replace(/[^A-Za-z0-9]/g, '_')}`);

/**
 * Marks that the warning went to the agent of one session.
 * @param session - The session id.
 * @returns True the first time in 12 hours for the session, false when the warning already went.
 */
export function firstWarning(session: string): boolean {
  const file = markFile(session);
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < MARK_TTL_MS) return false;
  writeFileSync(file, '');
  return true;
}

function parseRaw(text: string): RawInput | null {
  try {
    const value: unknown = text ? JSON.parse(text) : {};
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as RawInput) : null;
  } catch {
    return null;
  }
}

/**
 * Gives the output of a failed `hk hook` that shows the failure to the agent, in the output format of the agent.
 * Only the events that can carry a message give an output, and only once for each session.
 * @param agent - The coding agent of `hk hook --agent`.
 * @param text - The hook input from stdin.
 * @param message - The warning text.
 * @returns The JSON output, or null when the event cannot carry a message or the session got the warning already.
 */
export function failureOutput(agent: string, text: string, message: string): object | null {
  const raw = parseRaw(text);
  const adapter = ADAPTERS[agent];
  if (!raw) return null;
  try {
    const input = adapter ? adapter.input(raw).input : (raw as HookInput);
    if (!WARN_EVENTS.has(input.hook_event_name ?? '') || !firstWarning(input.session_id ?? 'default')) return null;
    const hookSpecificOutput = { hookEventName: input.hook_event_name, additionalContext: message };
    return adapter ? adapter.output({ hookSpecificOutput }, input, raw) : { systemMessage: message, hookSpecificOutput };
  } catch {
    return null;
  }
}
