import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, matchesGlob, relative } from 'node:path';
import { load, loadPlugins, resolveBase, type Profile } from '@eskwisit/core';
import { gate } from './gate.ts';

/** The JSON that Claude Code sends to a command hook on stdin. */
export type HookInput = {
  hook_event_name?: string;
  session_id?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  stop_hook_active?: boolean;
};

/** What the hook keeps for one session: the folders with gotchas shown and the number of blocked stops. */
export type HookState = { folders: string[]; blocks: number };

/** The maximum number of times that the Stop hook sends the agent back in one session. */
export const MAX_BLOCKS = 2;

const RAW_COMMIT = [/\bgit\b[^|;&]*\bcommit\b/, /\bjj\b[^|;&]*\b(commit|describe|ci)\b/, /--no-verify\b/];
const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const READ_TOOLS = new Set(['Read', ...WRITE_TOOLS]);

const runner = (pm: string) => (pm === 'npm' ? 'npx' : pm);
const filePath = (input: HookInput) => String(input.tool_input?.['file_path'] ?? input.tool_input?.['notebook_path'] ?? '');

function relPath(root: string, file: string): string | null {
  if (!file) return null;
  const rel = relative(root, isAbsolute(file) ? file : join(root, file));
  return rel.startsWith('..') ? null : rel;
}

const pre = (decision: 'deny' | 'ask', reason: string) => ({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
});

/**
 * Decides on one tool call before it runs: no commit outside hk commit, and no change to a protected file without the user.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @returns The hook output, or null when the call can run.
 */
export function preTool(profile: Profile, input: HookInput): object | null {
  if (input.tool_name === 'Bash') {
    const cmd = String(input.tool_input?.['command'] ?? '');
    if (/\bhk\s+commit\b/.test(cmd) || !RAW_COMMIT.some((r) => r.test(cmd))) return null;
    return pre('deny', `Do not commit with git or jj, and do not skip the hooks. Commit with: ${runner(profile.pm)} hk commit -m "<type>(<scope>): <summary>" -- <paths>`);
  }
  if (!WRITE_TOOLS.has(input.tool_name ?? '')) return null;
  const rel = relPath(profile.root, filePath(input));
  if (!rel || !profile.protected.some((g) => matchesGlob(rel, g))) return null;
  return pre('ask', `${rel} is a protected file. Only the user can authorize this change.`);
}

/**
 * Gives the gotchas of the folder of a file that the agent reads or changes, one time for each folder in a session.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @param state - The session state. The folder is added to it.
 * @param gotchas - Gives the context lines of the plugins for some paths.
 * @returns The hook output, or null when there is no new gotcha.
 */
export function postTool(profile: Profile, input: HookInput, state: HookState, gotchas: (paths: string[]) => string[]): object | null {
  if (!READ_TOOLS.has(input.tool_name ?? '')) return null;
  const rel = relPath(profile.root, filePath(input));
  if (!rel) return null;
  const folder = dirname(rel);
  if (state.folders.includes(folder)) return null;
  state.folders.push(folder);
  const lines = gotchas([rel]);
  if (!lines.length) return null;
  return { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: `Gotchas for ${folder}:\n${lines.join('\n')}` } };
}

/**
 * Sends the agent back when the hk checks find problems in its changes, at most MAX_BLOCKS times in a session.
 * @param state - The session state. The block count goes up.
 * @param findings - Runs the checks and gives the findings as text, empty when clean.
 * @returns The hook output, or null when the agent can stop.
 */
export function stop(state: HookState, findings: () => string): object | null {
  if (state.blocks >= MAX_BLOCKS) return null;
  const out = findings();
  if (!out) return null;
  state.blocks++;
  return { decision: 'block', reason: `The hk checks found problems in your changes. Correct them, then stop.\n${out}` };
}

const stateFile = (session: string) => join(tmpdir(), 'hk-hook', `${session.replace(/[^\w-]/g, '_')}.json`);

function readState(session: string): HookState {
  const file = stateFile(session);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as HookState) : { folders: [], blocks: 0 };
}

function writeState(session: string, state: HookState): void {
  mkdirSync(dirname(stateFile(session)), { recursive: true, mode: 0o700 });
  writeFileSync(stateFile(session), JSON.stringify(state));
}

/**
 * Handles one Claude Code hook event for the repo: PreToolUse, PostToolUse or Stop.
 * @param input - The hook input.
 * @param root - The repo root.
 * @returns The JSON output for Claude Code, or null for no output.
 */
export async function claudeHook(input: HookInput, root: string): Promise<object | null> {
  const profile = load(root);
  const session = input.session_id ?? 'default';
  const event = input.hook_event_name;
  if (event === 'PreToolUse') return preTool(profile, input);
  if (event !== 'PostToolUse' && event !== 'Stop') return null;
  const state = readState(session);
  const plugins = await loadPlugins(profile.root, profile.plugins);
  const out =
    event === 'PostToolUse'
      ? postTool(profile, input, state, (paths) => plugins.flatMap((p) => p.context?.(profile.root, paths) ?? []))
      : stop(state, () => checkFindings(profile, Object.assign({}, ...plugins.map((p) => p.checks ?? {}))));
  writeState(session, state);
  return out;
}

function checkFindings(profile: Profile, checks: Parameters<typeof gate>[1]['checks']): string {
  const proof = gate(profile, { role: 'all', base: resolveBase(profile.root, profile.base), commands: false, checks });
  return proof.steps.find((s) => !s.ok)?.out ?? '';
}
