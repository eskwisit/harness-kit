import { isAbsolute, join, relative } from 'node:path';
import { hkCommand, type Profile } from '@eskwisit/core';
import type { HookInput } from './claude-hook.ts';
import { readState, writeState } from './hook-state.ts';
import { filePaths, relPath } from './paths.ts';
import { WRITE_TOOLS } from './tool-sets.ts';

const CONTEXT_COMMAND = /^(?:\w+=\S*\s+)*(?:(?:pnpm|npx|yarn)\s+(?:exec\s+)?(?:--\S+\s+)*)?(?:\S*\/)?hk\s+context(?:\s|$)|^(?:\w+=\S*\s+)*node\s+(?:\S+\s+)*\S*cli\.[cm]?[jt]s\s+context(?:\s|$)/;

const contextParts = (command: string) => command.split(/&&|\|\||[;|&\n]/).filter((part) => CONTEXT_COMMAND.test(part.trim()));

const isContext = (command: string) => contextParts(command).length > 0;

/**
 * Gives the roles that a shell command takes with `hk context --role`.
 * @param command - The shell command.
 * @returns The role ids.
 */
export const contextRoles = (command: string): string[] => contextParts(command).flatMap((part) => /--role[=\s]+["']?([\w-]+)/.exec(part)?.[1] ?? []);

const sessionOf = (input: HookInput) => input.session_id ?? 'default';

function inScratch(root: string, file: string): boolean {
  const scratch = process.env['PI_SCRATCH_DIR'];
  if (!scratch) return false;
  const rel = relative(scratch, isAbsolute(file) ? file : join(root, file));
  return !rel.startsWith('..') && !isAbsolute(rel);
}

/**
 * Remembers in the session state that the agent ran `hk context`, when the shell command of a PreToolUse call is one.
 * @param input - The hook input.
 */
export function contextSeen(input: HookInput): void {
  if (input.tool_name !== 'Bash' || !isContext(String(input.tool_input?.['command'] ?? ''))) return;
  const session = sessionOf(input);
  const state = readState(session);
  if (state.context) return;
  writeState(session, { ...state, context: true });
}

/**
 * Denies a write tool call on a file of the repo until the session ran `hk context`.
 * Files outside the repo and in the scratch folder are free.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @returns The PreToolUse hook output that denies the call, or null when the call can run.
 */
export function contextGuard(profile: Profile, input: HookInput): object | null {
  if (!WRITE_TOOLS.has(input.tool_name ?? '')) return null;
  const files = filePaths(input.tool_input).filter((f) => relPath(profile.root, f) !== null && !inScratch(profile.root, f));
  if (!files.length || readState(sessionOf(input)).context) return null;
  const reason = `Run \`${hkCommand(profile)} context <paths> --role <role>\` before you change files. It gives the rules and gotchas of the files. Then make the change again.`;
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
}
