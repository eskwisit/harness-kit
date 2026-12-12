import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { hkRules, jjInstalled, load, loadPlugins, resolveBase, snapshot, sync, userSettings, type Plugin, type Profile } from '@eskwisit/core';
import { approve } from './approvals.ts';
import { editPrompt } from './approval-prompt.ts';
import { jjAfterShell, jjStart } from './jj-start.ts';
import { shellDecision } from './shell-rules.ts';
import { checkFindings, editFindings } from './edit-check.ts';
import { filePaths as paths, isProtected, relPath } from './paths.ts';
import { agentNews, agentStart, withNews } from './agent-hook.ts';
import { delegateHint } from './delegate-hint.ts';
import { delegateGuard } from './delegate-guard.ts';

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

const RULES_HEAD = 'The rules of hk for this repo:';

/** The maximum number of times that the Stop hook sends the agent back in one turn. */
export const MAX_BLOCKS = 2;

const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const LATER = new Set(['SessionStart', 'UserPromptSubmit']);
const CHANGE_TOOLS = new Set(['Bash', ...WRITE_TOOLS]);
const READ_TOOLS = new Set(['Read', ...WRITE_TOOLS]);

const filePaths = (input: HookInput) => paths(input.tool_input);

const pre = (decision: 'deny' | 'ask', reason: string) => ({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
});

/**
 * Decides on one tool call before it runs: the shell rules of harness.json, no commit outside hk commit, and no change to a protected file without the user.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @returns The hook output, or null when the call can run.
 */
export function preTool(profile: Profile, input: HookInput): object | null {
  if (input.tool_name === 'Bash') {
    const d = shellDecision(profile, String(input.tool_input?.['command'] ?? ''));
    return d.decision === 'allow' ? null : pre(d.decision, d.reason);
  }
  if (!WRITE_TOOLS.has(input.tool_name ?? '')) return null;
  const rels = filePaths(input).map((f) => relPath(profile.root, f)).filter((r): r is string => !!r && isProtected(profile, r));
  if (!rels.length) return null;
  return pre('ask', editPrompt(rels));
}

function toolPaths(root: string, input: HookInput): string[] {
  if (input.tool_name !== 'Bash') return READ_TOOLS.has(input.tool_name ?? '') ? filePaths(input) : [];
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
  const reason = out ? `The hk checks found problems in your changes. Correct them, then stop. Do not tell the user about a finding that you can correct.\n${out}` : mail();
  if (!reason) return null;
  state.blocks++;
  return { decision: 'block', reason };
}

/**
 * Keeps the protected files that the agent did not change without the user: the changes from before the first change tool of the session,
 * the files that the user approved, and the files that hk sync writes.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @param state - The session state. The known files are added to it.
 * @param changed - Gives the changed protected files of the repo.
 */
export function remember(profile: Profile, input: HookInput, state: HookState, changed: () => string[]): void {
  const add = (paths: string[]) => (state.known = [...new Set([...(state.known ?? []), ...paths])]);
  if (!state.known && !LATER.has(input.hook_event_name ?? '')) add(changed());
  if (input.hook_event_name !== 'PostToolUse') return;
  if (input.tool_name === 'Bash' && /\bhk\s+sync\b/.test(String(input.tool_input?.['command'] ?? ''))) add(changed());
  const rels = WRITE_TOOLS.has(input.tool_name ?? '') ? filePaths(input).flatMap((f) => relPath(profile.root, f) ?? []) : [];
  add(rels.filter((r) => isProtected(profile, r)));
  approve(profile.root, rels.filter((r) => isProtected(profile, r)));
}

/**
 * Keeps the repo current at the start of a session: jj in the repo when jj runs, the start step of each plugin, then AGENTS.md, CLAUDE.md and the subagent files. Then gives the rules of hk.
 * @param profile - The repo profile.
 * @param plugins - The plugins of the repo.
 * @param hasJj - Tells if jj runs on this machine.
 * @returns The context text for the agent: the changes of hk, then the rules of hk.
 */
export function start(profile: Profile, plugins: Plugin[], hasJj: () => boolean = jjInstalled): string {
  const lines = jjStart(profile.root, hasJj);
  lines.push(...plugins.flatMap((p) => p.start?.(profile.root) ?? []));
  const written = sync(load(profile.root), false);
  if (written.some((p) => /^\.(claude|codex|cursor|agents\/agents)\//.test(p))) lines.push('The changed subagent files start in the next session.');
  if (written.length) lines.push(`hk wrote ${written.join(', ')}.`);
  return [...lines, RULES_HEAD, ...hkRules(profile)].join('\n');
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
  const profile = load(root, userSettings());
  const event = input.hook_event_name ?? '';
  if (event === 'PreToolUse') {
    baseline(profile, input);
    return preTool(profile, input) ?? delegateGuard(profile, input) ?? agentStart(profile.root, input);
  }
  if (!['SessionStart', 'PostToolUse', 'UserPromptSubmit', 'Stop'].includes(event)) return null;
  const session = input.session_id ?? 'default';
  const state = readState(session);
  const plugins = await loadPlugins(profile.root, profile.plugins);
  const mail = () => plugins.map((p) => p.inbox?.(profile.root) ?? '').filter(Boolean).join('\n');
  const checks = Object.assign({}, ...plugins.map((p) => p.checks ?? {}));
  let out: object | null;
  remember(profile, input, state, () => protectedChanges(profile));
  if (event === 'Stop') out = stop(state, () => checkFindings(profile, checks, state.known ?? []), mail);
  else if (event === 'SessionStart') out = contextOutput(event, [start(profile, plugins)]);
  else {
    if (event === 'UserPromptSubmit') state.blocks = 0;
    const lines = (paths: string[]) => plugins.flatMap((p) => p.context?.(profile.root, paths) ?? []);
    const news = agentNews(profile.root, input);
    const jj = event === 'PostToolUse' && input.tool_name === 'Bash' ? jjAfterShell(profile.root, String(input.tool_input?.['command'] ?? ''), jjInstalled) : null;
    const edit = event === 'PostToolUse' && WRITE_TOOLS.has(input.tool_name ?? '') ? editFindings(profile, filePaths(input).flatMap((f) => relPath(profile.root, f) ?? []), checks, state.known ?? []) : null;
    const hint = event === 'UserPromptSubmit' ? delegateHint(profile) : null;
    out = withNews(contextOutput(event, [hint, jj, event === 'PostToolUse' ? postTool(profile, input, state, lines) : null, edit, mail(), news]), news);
  }
  writeState(session, state);
  return out;
}

function baseline(profile: Profile, input: HookInput): void {
  const session = input.session_id ?? 'default';
  if (!CHANGE_TOOLS.has(input.tool_name ?? '') || readState(session).known) return;
  const state = readState(session);
  remember(profile, input, state, () => protectedChanges(profile));
  writeState(session, state);
}

function protectedChanges(profile: Profile): string[] {
  const snap = snapshot(profile.root, resolveBase(profile.root, profile.base));
  return snap.changes.map((c) => c.path).filter((p) => isProtected(profile, p));
}
