import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, matchesGlob, relative } from 'node:path';
import { block, colocateJj, jjInstalled, load, loadPlugins, resolveBase, snapshot, sync, type Plugin, type Profile } from '@eskwisit/core';
import { gate } from './gate.ts';
import { agentNews, agentStart, withNews } from './agent-hook.ts';

/** The JSON that Claude Code sends to a command hook on stdin. */
export type HookInput = {
  hook_event_name?: string;
  session_id?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  stop_hook_active?: boolean;
  tool_use_id?: string;
  tool_response?: unknown;
};

/** What the hook keeps for one session: the folders with gotchas shown, the number of blocked stops in this turn, and the protected files that the Stop checks accept. */
export type HookState = { folders: string[]; blocks: number; known?: string[] };

/** The maximum number of times that the Stop hook sends the agent back in one turn. */
export const MAX_BLOCKS = 2;

const RAW_COMMIT = [/\bgit\b[^|;&]*\bcommit\b/, /\bjj\b[^|;&]*\b(commit|describe|ci)\b/, /--no-verify\b/];
const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const READ_TOOLS = new Set(['Read', ...WRITE_TOOLS]);

const runner = (pm: string) => (pm === 'npm' ? 'npx' : pm);
const filePath = (input: HookInput) => String(input.tool_input?.['file_path'] ?? input.tool_input?.['notebook_path'] ?? '');

function real(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : join(real(parent), basename(path));
}

function relPath(root: string, file: string): string | null {
  if (!file) return null;
  const rel = relative(real(root), real(isAbsolute(file) ? file : join(root, file)));
  return rel.startsWith('..') ? null : rel;
}

const isProtected = (profile: Profile, rel: string) => profile.protected.some((g) => matchesGlob(rel, g));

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
  if (!rel || !isProtected(profile, rel)) return null;
  return pre('ask', `${rel} is a protected file. Only the user can authorize this change.`);
}

function toolPaths(root: string, input: HookInput): string[] {
  if (input.tool_name !== 'Bash') return READ_TOOLS.has(input.tool_name ?? '') ? [filePath(input)] : [];
  const words = String(input.tool_input?.['command'] ?? '').split(/[\s;|&<>()'"`=]+/);
  return words.filter((w) => /[\w.-]/.test(w) && !w.startsWith('-') && existsSync(isAbsolute(w) ? w : join(root, w)));
}

/**
 * Gives the gotchas of the folders of the files that the agent reads or changes, one time for each folder in a session.
 * For a Bash call, the files are the words of the command that are files of the repo.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @param state - The session state. The new folders are added to it.
 * @param gotchas - Gives the context lines of the plugins for some paths.
 * @returns The context text, or null when there is no new gotcha.
 */
export function postTool(profile: Profile, input: HookInput, state: HookState, gotchas: (paths: string[]) => string[]): string | null {
  const rels = toolPaths(profile.root, input).flatMap((p) => relPath(profile.root, p) ?? []);
  const fresh = rels.filter((r, i) => !state.folders.includes(dirname(r)) && rels.findIndex((o) => dirname(o) === dirname(r)) === i);
  if (!fresh.length) return null;
  state.folders.push(...fresh.map((r) => dirname(r)));
  const lines = [...new Set(gotchas(fresh))];
  return lines.length ? `Gotchas for ${fresh.map((r) => dirname(r)).join(', ')}:\n${lines.join('\n')}` : null;
}

/**
 * Sends the agent back at the end of a turn, at most MAX_BLOCKS times in a turn: first for the findings of the hk checks, then for new messages.
 * @param state - The session state. The block count goes up.
 * @param findings - Runs the checks and gives the findings as text, empty when clean.
 * @param mail - Gives the new messages as text and marks them as read, empty when there is none.
 * @returns The hook output, or null when the agent can stop.
 */
export function stop(state: HookState, findings: () => string, mail: () => string = () => ''): object | null {
  if (state.blocks >= MAX_BLOCKS) return null;
  const out = findings();
  const reason = out ? `The hk checks found problems in your changes. Correct them, then stop.\n${out}` : mail();
  if (!reason) return null;
  state.blocks++;
  return { decision: 'block', reason };
}

/**
 * Keeps the protected files that the agent did not change without the user: the changes from before the session,
 * the files that the user approved, and the files that hk sync writes.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @param state - The session state. The known files are added to it.
 * @param changed - Gives the changed protected files of the repo.
 */
export function remember(profile: Profile, input: HookInput, state: HookState, changed: () => string[]): void {
  const add = (paths: string[]) => (state.known = [...new Set([...(state.known ?? []), ...paths])]);
  if (!state.known) add(changed());
  if (input.hook_event_name !== 'PostToolUse') return;
  if (input.tool_name === 'Bash' && /\bhk\s+sync\b/.test(String(input.tool_input?.['command'] ?? ''))) add(changed());
  const rel = WRITE_TOOLS.has(input.tool_name ?? '') ? relPath(profile.root, filePath(input)) : null;
  if (rel && isProtected(profile, rel)) add([rel]);
}

/**
 * Keeps the repo current at the start of a session: jj in the repo when jj runs, the start step of each plugin, then AGENTS.md, CLAUDE.md and the subagent files.
 * @param profile - The repo profile.
 * @param plugins - The plugins of the repo.
 * @param hasJj - Tells if jj runs on this machine.
 * @returns The context text for the agent, or null when nothing changed.
 */
export function start(profile: Profile, plugins: Plugin[], hasJj: () => boolean = jjInstalled): string | null {
  const lines = colocateJj(profile.root, hasJj) ? ['hk started jj in this repo (jj git init --colocate). hk now records history with jj.'] : [];
  lines.push(...plugins.flatMap((p) => p.start?.(profile.root) ?? []));
  const written = sync(profile, false);
  if (written.some((p) => p.startsWith('.claude/'))) lines.push('The changed subagent files start in the next session.');
  if (written.length) lines.push(`hk wrote ${written.join(', ')}. The rules of this repo:`, block(profile));
  return lines.join('\n') || null;
}

const contextOutput = (event: string, parts: (string | null)[]) => {
  const text = parts.filter(Boolean).join('\n');
  return text ? { hookSpecificOutput: { hookEventName: event, additionalContext: text } } : null;
};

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
 * Handles one Claude Code hook event for the repo: SessionStart, PreToolUse, PostToolUse, UserPromptSubmit or Stop.
 * @param input - The hook input.
 * @param root - The repo root.
 * @returns The JSON output for Claude Code, or null for no output.
 */
export async function claudeHook(input: HookInput, root: string): Promise<object | null> {
  const profile = load(root);
  const event = input.hook_event_name ?? '';
  if (event === 'PreToolUse') return preTool(profile, input) ?? agentStart(profile.root, input);
  if (!['SessionStart', 'PostToolUse', 'UserPromptSubmit', 'Stop'].includes(event)) return null;
  const session = input.session_id ?? 'default';
  const state = readState(session);
  const plugins = await loadPlugins(profile.root, profile.plugins);
  const mail = () => plugins.map((p) => p.inbox?.(profile.root) ?? '').filter(Boolean).join('\n');
  let out: object | null;
  remember(profile, input, state, () => protectedChanges(profile));
  if (event === 'Stop') out = stop(state, () => checkFindings(profile, Object.assign({}, ...plugins.map((p) => p.checks ?? {})), state.known ?? []), mail);
  else if (event === 'SessionStart') out = contextOutput(event, [start(profile, plugins)]);
  else {
    if (event === 'UserPromptSubmit') state.blocks = 0;
    const lines = (paths: string[]) => plugins.flatMap((p) => p.context?.(profile.root, paths) ?? []);
    const news = agentNews(profile.root, input);
    out = withNews(contextOutput(event, [event === 'PostToolUse' ? postTool(profile, input, state, lines) : null, mail(), news]), news);
  }
  writeState(session, state);
  return out;
}

function checkFindings(profile: Profile, checks: Parameters<typeof gate>[1]['checks'], allow: string[]): string {
  const proof = gate(profile, { role: 'all', base: resolveBase(profile.root, profile.base), commands: false, checks, allow });
  return proof.steps.find((s) => !s.ok)?.out ?? '';
}

function protectedChanges(profile: Profile): string[] {
  const snap = snapshot(profile.root, resolveBase(profile.root, profile.base));
  return snap.changes.map((c) => c.path).filter((p) => isProtected(profile, p));
}
