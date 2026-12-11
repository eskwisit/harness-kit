import { AGENTS, repoSubagentFolders, subagentPath, type AgentId } from './agent-registry.ts';
import type { Profile } from './profile.ts';
import { roles } from './roles.ts';

/** The hook config files that hk writes, by coding agent. */
export const HOOK_FILES: Partial<Record<AgentId, string>> = Object.fromEntries(AGENTS.flatMap((a) => (a.hookFile ? [[a.id, a.hookFile]] : [])));

/** The text that marks a hook of hk in a hook config file. */
export const HOOK_MARK = 'hk hook --agent';

/** The number of times that a stop hook can send the agent back in one turn. */
export const STOP_LOOPS = 2;

const STOP_TIMEOUT = 120;

/**
 * Gives the shell command of the hk hook for one coding agent. Without hk in the repo, the command does nothing.
 * @param agent - The coding agent.
 * @returns The command.
 */
export const hookShell = (agent: string): string =>
  `cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)" && [ -x node_modules/.bin/hk ] && exec node_modules/.bin/hk hook --agent ${agent}; exit 0`;

type Events = Record<string, unknown[]>;

const ours = (item: unknown) => JSON.stringify(item).includes(HOOK_MARK);

function parse(text: string | null): Record<string, unknown> | null {
  if (!text?.trim()) return {};
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Puts the hk hooks into a map of hook events. The hooks of the user stay. The old hooks of hk go.
 * @param current - The hook events of the file.
 * @param add - The hook events of hk.
 * @returns The merged hook events.
 */
export function mergeEvents(current: Events, add: Events): Events {
  const out: Events = {};
  for (const [event, list] of Object.entries(current)) {
    const keep = (Array.isArray(list) ? list : []).filter((g) => !ours(g));
    if (keep.length) out[event] = keep;
  }
  for (const [event, list] of Object.entries(add)) out[event] = [...(out[event] ?? []), ...list];
  return out;
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

function codexHooks(current: string | null): string | null {
  const file = parse(current);
  if (!file) return null;
  const hook = (timeout?: number) => ({ hooks: [{ type: 'command', command: hookShell('codex'), ...(timeout ? { timeout } : {}) }] });
  const add = { SessionStart: [hook()], PreToolUse: [{ matcher: 'Bash|apply_patch|spawn_agent', ...hook() }], PostToolUse: [hook()], UserPromptSubmit: [hook()], Stop: [hook(STOP_TIMEOUT)] };
  return json({ ...file, hooks: mergeEvents((file['hooks'] ?? {}) as Events, add) });
}

function cursorHooks(current: string | null): string | null {
  const file = parse(current);
  if (!file) return null;
  const command = hookShell('cursor');
  const add = {
    sessionStart: [{ command }],
    preToolUse: [{ command, matcher: 'Shell|Write|Edit|Delete|Task' }],
    beforeShellExecution: [{ command }],
    postToolUse: [{ command }],
    afterFileEdit: [{ command }],
    beforeSubmitPrompt: [{ command }],
    stop: [{ command, loop_limit: STOP_LOOPS, timeout: STOP_TIMEOUT }],
  };
  return json({ version: 1, ...file, hooks: mergeEvents((file['hooks'] ?? {}) as Events, add) });
}

function antigravityHooks(current: string | null): string | null {
  const file = parse(current);
  if (!file) return null;
  const h = (timeout?: number) => ({ type: 'command', command: hookShell('antigravity'), ...(timeout ? { timeout } : {}) });
  const hk = {
    SessionStart: [h()],
    PreToolUse: [{ matcher: 'run_command|write_file|edit_file|invoke_subagent', hooks: [h()] }],
    PostToolUse: [{ matcher: '*', hooks: [h()] }],
    PreInvocation: [h()],
    Stop: [h(STOP_TIMEOUT)],
  };
  const keep = Object.fromEntries(Object.entries(file).filter(([name, group]) => name !== 'hk' && !ours(group)));
  return json({ ...keep, hk });
}

const HOOK_WRITERS: Record<string, (current: string | null) => string | null> = { codex: codexHooks, cursor: cursorHooks, antigravity: antigravityHooks };

function hookFiles(before: (rel: string) => string | null): [string, string][] {
  return AGENTS.flatMap((a) => {
    const write = a.hookAdapter ? HOOK_WRITERS[a.hookAdapter] : undefined;
    const text = a.hookFile && write ? write(before(a.hookFile)) : null;
    return a.hookFile && text !== null ? [[a.hookFile, text] as [string, string]] : [];
  });
}

/**
 * Gives the agent files in the repo that hk keeps current: the hook config file and one subagent file for each role of each coding agent in {@link AGENTS}.
 * A hook config file keeps the hooks of the user. hk does not change a hook config file that is not valid JSON.
 * @param profile - The repo profile.
 * @param before - Gives the current text of a file, or null.
 * @returns The new text of each file, by path relative to the repo root.
 */
export function agentFiles(profile: Profile, before: (rel: string) => string | null): Record<string, string> {
  const agents = repoSubagentFolders().flatMap((folder) => roles(profile).map((r) => [subagentPath(folder, r), folder.write(profile, r)]));
  return Object.fromEntries([...agents, ...hookFiles(before)]);
}
