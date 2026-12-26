import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import type { SessionCall, SessionHooks } from '@eskwisit/core';
import type { HookInput } from './claude-hook.ts';
import { filePaths } from './paths.ts';
import { CHANGE_TOOLS, SEARCH_TOOLS, WRITE_TOOLS } from './tool-sets.ts';

/** The correction of a tool call that a session hook gives. */
export type Fix = Exclude<ReturnType<SessionHooks['guard']>, string | null>;

const PATH_KEYS = ['file_path', 'notebook_path', 'path', 'target_file'];
const WILDCARD = /[*?[{]/;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

const pattern = (input: HookInput): string => (input.tool_name === 'Glob' ? text(input.tool_input?.['pattern']) : '');

function patternBase(glob: string): string {
  const parts = glob.split('/');
  const at = parts.findIndex((p) => WILDCARD.test(p));
  return parts.slice(0, at < 0 ? -1 : at).join('/') || '/';
}

function searchPaths(input: HookInput): string[] {
  const glob = pattern(input);
  if (isAbsolute(glob)) return [patternBase(glob)];
  const path = text(input.tool_input?.['path']) || text(input.tool_input?.['file_path']);
  return path ? [path] : [];
}

/**
 * Gives the tool call that the session guard checks.
 * @param input - The hook input of a PreToolUse event.
 * @returns The call, or null for a tool that names no files and runs no command.
 */
export function sessionCall(input: HookInput): SessionCall | null {
  const tool = input.tool_name ?? '';
  const search = SEARCH_TOOLS.has(tool);
  if (!search && tool !== 'Read' && !CHANGE_TOOLS.has(tool)) return null;
  if (search && pattern(input).startsWith('..') && !searchPaths(input).length) return null;
  const paths = search ? searchPaths(input) : tool === 'Bash' ? [] : filePaths(input.tool_input);
  return { tool, paths, command: text(input.tool_input?.['command']), ...(input.cwd ? { cwd: input.cwd } : {}) };
}

/**
 * Tells if the agent uses a changed tool input. A pi extension from before this field does not, so a pi session must say it.
 * @param input - The hook input.
 * @returns True when the output of the hook can change the call.
 */
export const canRewrite = (input: HookInput): boolean => input.rewrites ?? !(input.session_id ?? '').startsWith('pi-');

/**
 * Tells if the call only reads or searches files. Such a call changes nothing, so it can run when the agent cannot use a correction.
 * @param input - The hook input.
 * @returns True for Read and the search tools.
 */
export const onlyReads = (input: HookInput): boolean => input.tool_name === 'Read' || SEARCH_TOOLS.has(input.tool_name ?? '');

/**
 * Tells if the agent must read the corrected file before it can change it. Claude Code refuses a change to a file that exists and that it did not read by the same path, so hk names the path instead of a silent correction.
 * @param input - The hook input.
 * @param fix - The correction.
 * @returns True when a corrected call would fail in the agent.
 */
export const needsRead = (input: HookInput, fix: Fix): boolean => input.rewrites === undefined && WRITE_TOOLS.has(input.tool_name ?? '') && (fix.paths ?? []).some((p) => existsSync(p));

/**
 * Puts the correction of the session guard into the tool input. All other fields stay.
 * @param input - The hook input.
 * @param call - The call that the guard checked.
 * @param fix - The correction.
 * @returns The hook input with the corrected call, or null when no field of the input can hold the correction.
 */
export function applyFix(input: HookInput, call: SessionCall, fix: Fix): HookInput | null {
  const old = input.tool_input ?? {};
  if (fix.command !== undefined) return { ...input, tool_input: { ...old, command: fix.command } };
  const [from, to] = [call.paths[0], fix.paths?.[0]];
  if (!to || fix.paths?.length !== 1 || old['file_paths'] !== undefined) return null;
  if (from === undefined) return { ...input, tool_input: { ...old, path: to } };
  const glob = pattern(input);
  if (isAbsolute(glob)) return { ...input, tool_input: { ...old, pattern: `${to}${glob.slice(from === '/' ? 0 : from.length)}` } };
  const changed = PATH_KEYS.filter((k) => old[k] === from).map((k) => [k, to]);
  return changed.length ? { ...input, tool_input: { ...old, ...Object.fromEntries(changed) } } : null;
}

/**
 * Adds the corrected tool input to the output of the later guards. It gives no permission, so the agent asks for the changed call as for each other call.
 * @param out - The hook output of the later guards, or null.
 * @param input - The hook input that the guards checked.
 * @returns The hook output with the corrected tool input. An output that denies the call stays as it is.
 */
export function withInput(out: object | null, input: HookInput): object {
  const hook = (out as { hookSpecificOutput?: { permissionDecision?: string } } | null)?.hookSpecificOutput;
  if (out && hook?.permissionDecision === 'deny') return out;
  return { ...out, hookSpecificOutput: { hookEventName: 'PreToolUse', ...hook, updatedInput: input.tool_input } };
}
