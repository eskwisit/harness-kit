import { hkRules, load, loadPlugins, mainRoot, pinProfile, resolveBase, snapshot, sync, syncPi, userSettings, type Check, type Plugin, type Profile } from '@eskwisit/core';
import { approve } from './approvals.ts';
import { editPrompt } from './approval-prompt.ts';
import { shellDecision } from './shell-rules.ts';
import { checkFindings, editFindings } from './edit-check.ts';
import { filePaths as paths, isProtected, relPath } from './paths.ts';
import { readState, writeState, type HookState } from './hook-state.ts';
import { steEditFindings } from './ste-edit-findings.ts';
import { steRules } from './ste-rules.ts';
import { postTool } from './post-tool.ts';
import { syncClaudeProject } from './sync-claude-project.ts';
import { guardedCall, openSession, sessionEnd, sessionLand, sessionStart, takeSessionNews, workProfile } from './session-hook.ts';
import { CHANGE_TOOLS, WRITE_TOOLS } from './tool-sets.ts';
import { agentNews, agentStart, withNews } from './agent-hook.ts';
import { delegateHint } from './delegate-hint.ts';
import { delegateGuard } from './delegate-guard.ts';
import { contextGuard, contextSeen } from './context-guard.ts';
import { endSessionTemp } from './end-session-temp.ts';

/** The JSON that Claude Code sends to a command hook on stdin. The hk adapters add `rewrites`: it tells if the agent uses `updatedInput` of the hook output. */
export type HookInput = {
  hook_event_name?: string;
  session_id?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  stop_hook_active?: boolean;
  tool_use_id?: string;
  tool_response?: unknown;
  cwd?: string;
  rewrites?: boolean;
};

export { postTool, type HookState };

const RULES_HEAD = 'The rules of hk for this repo:';

/** The maximum number of times that the Stop hook sends the agent back in one turn. */
export const MAX_BLOCKS = 2;

const LATER = new Set(['SessionStart', 'UserPromptSubmit']);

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
 * Keeps the repo current at the start of a session: the start step of each plugin, the models that the agent can use in harness.json, then AGENTS.md, CLAUDE.md and the subagent files of all agents. Then gives the rules of hk.
 * hk approves its own change to harness.json, so that the gate accepts it.
 * @param profile - The repo profile.
 * @param plugins - The plugins of the repo.
 * @returns The context text for the agent: the changes of hk, then the rules of hk.
 */
export function start(profile: Profile, plugins: Plugin[]): string {
  const lines = plugins.flatMap((p) => p.start?.(profile.root) ?? []);
  const pins = plugins.map((p) => p.discover?.(profile.root)).find((p) => p && Object.keys(p).length);
  const pinned = pins ? pinProfile(profile.root, pins) : [];
  approve(profile.root, pinned);
  const now = load(profile.root);
  const written = [...pinned, ...sync(now, false), ...syncPi(now)];
  if (written.some((p) => /^\.(claude|codex|cursor|agents\/agents)\//.test(p))) lines.push('The changed subagent files start in the next session.');
  if (written.length) lines.push(`hk wrote ${written.join(', ')}.`);
  return [...lines, RULES_HEAD, ...hkRules(profile), ...steRules(profile)].join('\n');
}

const contextOutput = (event: string, parts: (string | null)[]) => {
  const text = parts.filter(Boolean).join('\n');
  return text ? { hookSpecificOutput: { hookEventName: event, additionalContext: text } } : null;
};

/**
 * Handles one Claude Code hook event for the repo: SessionStart, PreToolUse, PostToolUse, UserPromptSubmit, Stop or SessionEnd.
 * With session worktrees, the agent works in the worktree of its session: the checks run there, a tool call outside it is corrected or denied,
 * the Stop event lands its change into the main checkout and SessionEnd removes it.
 * @param input - The hook input.
 * @param root - The repo root. In a session worktree, the main checkout is used.
 * @returns The JSON output for Claude Code, or null for no output.
 */
export async function claudeHook(input: HookInput, root: string): Promise<object | null> {
  const user = userSettings();
  const main = load(mainRoot(root), user);
  const plugins = await loadPlugins(main.root, main.plugins);
  const sess = openSession(main, plugins, input);
  const event = input.hook_event_name ?? '';
  if (event === 'SessionEnd') {
    sessionEnd(sess);
    endSessionTemp(input.session_id ?? 'default', [input.cwd ?? root, sess?.dir, main.root]);
    return null;
  }
  if (event === 'PreToolUse') return guardedCall(sess, input, (call) => beforeTool(workProfile(sess, main, user), call));
  const profile = workProfile(sess, main, user);
  if (!['SessionStart', 'PostToolUse', 'UserPromptSubmit', 'Stop'].includes(event)) return null;
  const session = input.session_id ?? 'default';
  const state = readState(session);
  const mail = () => plugins.map((p) => p.inbox?.(profile.root) ?? '').filter(Boolean).join('\n');
  const checks = Object.assign({}, ...plugins.map((p) => p.checks ?? {}));
  let out: object | null;
  remember(profile, input, state, () => protectedChanges(profile));
  if (event === 'Stop') {
    out = stop(state, () => checkFindings(profile, checks, state.known ?? []), mail);
    if (!out) sessionLand(sess, state);
  } else if (event === 'SessionStart') {
    out = contextOutput(event, [start(main, plugins), sessionStart(sess).join('\n')]);
    syncClaudeProject(main);
  } else {
    if (event === 'UserPromptSubmit') state.blocks = 0;
    out = context(profile, plugins, input, state, checks);
  }
  writeState(session, state);
  return out;
}

function beforeTool(profile: Profile, input: HookInput): object | null {
  baseline(profile, input);
  const out = contextGuard(profile, input) ?? preTool(profile, input) ?? delegateGuard(profile, input);
  if (!out) contextSeen(input);
  return out ?? agentStart(profile.root, input);
}

function context(profile: Profile, plugins: Plugin[], input: HookInput, state: HookState, checks: Record<string, Check>): object | null {
  const event = input.hook_event_name ?? '';
  const post = event === 'PostToolUse';
  const lines = (paths: string[]) => plugins.flatMap((p) => p.context?.(profile.root, paths) ?? []);
  const news = agentNews(profile.root, input);
  const mail = plugins.map((p) => p.inbox?.(profile.root) ?? '').filter(Boolean).join('\n');
  const edit = post && WRITE_TOOLS.has(input.tool_name ?? '') ? editFindings(profile, filePaths(input).flatMap((f) => relPath(profile.root, f) ?? []), checks, state.known ?? []) : null;
  const ste = post && WRITE_TOOLS.has(input.tool_name ?? '') ? steEditFindings(profile, filePaths(input).flatMap((f) => relPath(profile.root, f) ?? [])) : null;
  const prompt = event === 'UserPromptSubmit';
  const parts = [prompt ? delegateHint(profile) : null, prompt ? takeSessionNews(state) : null, post ? postTool(profile, input, state, lines) : null, edit, ste, mail, news];
  return withNews(contextOutput(event, parts), news);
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
