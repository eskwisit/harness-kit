import type { Profile } from './profile.ts';
import { roles, type Role } from './roles.ts';
import { AGENT_PREFIX, roleBody } from './subagents.ts';

/** The folder of the Codex subagent files that hk writes. */
export const CODEX_AGENTS_DIR = '.codex/agents';

/** The folder of the Antigravity subagent files that hk writes. */
export const ANTIGRAVITY_AGENTS_DIR = '.agents/agents';

/** The hook config files that hk writes, by coding agent. */
export const HOOK_FILES = { codex: '.codex/hooks.json', cursor: '.cursor/hooks.json', antigravity: '.agents/hooks.json' } as const;

/** The text that marks a hook of hk in a hook config file. */
export const HOOK_MARK = 'hk hook --agent';

/** The number of times that a stop hook can send the agent back in one turn. */
export const STOP_LOOPS = 2;

const STOP_TIMEOUT = 120;
const AG_READ = ['read_file', 'run_command', 'send_message'];
const AG_WRITE = [...AG_READ, 'edit_file', 'write_file'];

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

/**
 * Gives the Codex subagent file of one role.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The TOML text of the file.
 */
export function codexAgent(profile: Profile, r: Role): string {
  const head = [`name = ${JSON.stringify(AGENT_PREFIX + r.id)}`, `description = ${JSON.stringify(`Use for ${r.does}.`)}`];
  if (!r.write.length) head.push('sandbox_mode = "read-only"');
  const text = roleBody(profile, r).join('\n');
  const value = text.includes("'''") ? JSON.stringify(text) : `'''\n${text}\n'''`;
  return [...head, `developer_instructions = ${value}`, ''].join('\n');
}

/**
 * Gives the Antigravity subagent file of one role. The subagent uses the model of the session.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The text of the file.
 */
export function antigravityAgent(profile: Profile, r: Role): string {
  const tools = r.write.length ? AG_WRITE : AG_READ;
  const head = ['---', `name: ${AGENT_PREFIX}${r.id}`, `description: Use for ${r.does}.`, `tools: [${tools.join(', ')}]`, 'model: inherit', '---'];
  return [...head, '', ...roleBody(profile, r), ''].join('\n');
}

/**
 * Gives the files of Codex, Cursor and Antigravity that hk keeps current: the hook config files and one subagent file for each role.
 * A hook config file keeps the hooks of the user. hk does not change a hook config file that is not valid JSON.
 * @param profile - The repo profile.
 * @param before - Gives the current text of a file, or null.
 * @returns The new text of each file, by path relative to the repo root.
 */
export function agentFiles(profile: Profile, before: (rel: string) => string | null): Record<string, string> {
  const hooks: [string, string | null][] = [
    [HOOK_FILES.codex, codexHooks(before(HOOK_FILES.codex))],
    [HOOK_FILES.cursor, cursorHooks(before(HOOK_FILES.cursor))],
    [HOOK_FILES.antigravity, antigravityHooks(before(HOOK_FILES.antigravity))],
  ];
  const agents = roles(profile).flatMap((r) => [
    [`${CODEX_AGENTS_DIR}/${AGENT_PREFIX}${r.id}.toml`, codexAgent(profile, r)],
    [`${ANTIGRAVITY_AGENTS_DIR}/${AGENT_PREFIX}${r.id}.md`, antigravityAgent(profile, r)],
  ]);
  return Object.fromEntries([...hooks.filter((e): e is [string, string] => e[1] !== null), ...agents]);
}
