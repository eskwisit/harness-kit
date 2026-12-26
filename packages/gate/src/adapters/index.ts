import { AGENTS, load } from '@eskwisit/core';
import { commandKey, takeGrants } from '../approvals.ts';
import { approveCall } from '../hk-calls.ts';
import { claudeHook, type HookInput } from '../claude-hook.ts';
import { filePaths, isProtected, relPath } from '../paths.ts';
import { antigravity } from './antigravity.ts';
import { codex } from './codex.ts';
import { cursor } from './cursor.ts';
import { parts, type Adapter, type RawInput } from './types.ts';

const NO_ASK = new Set(['codex', 'cursor']);

function granted(out: object | null, input: HookInput, root: string): boolean {
  if (input.hook_event_name !== 'PreToolUse' || parts(out).permission !== 'ask') return false;
  const profile = load(root);
  const cmd = String(input.tool_input?.['command'] ?? '');
  if (input.tool_name === 'Bash') return !approveCall(cmd) && takeGrants(profile.root, [commandKey(cmd)]);
  const rels = filePaths(input.tool_input).flatMap((f) => relPath(profile.root, f) ?? []).filter((r) => isProtected(profile, r));
  return rels.length > 0 && takeGrants(profile.root, rels);
}

export { patchPaths } from './codex.ts';
export type { Adapter, RawInput } from './types.ts';

const ADAPTER_BY_ID: Record<string, Adapter> = { codex, cursor, antigravity };

/** The coding agents that `hk hook --agent` knows: the hook adapter ids of the core agent registry. */
export const HOOK_AGENTS: string[] = AGENTS.flatMap((a) => (a.hookAdapter ? [a.hookAdapter] : []));

/** The hook adapters of the coding agents in {@link HOOK_AGENTS} that do not send Claude Code hook data. */
export const ADAPTERS: Record<string, Adapter> = Object.fromEntries(HOOK_AGENTS.flatMap((id) => (ADAPTER_BY_ID[id] ? [[id, ADAPTER_BY_ID[id]]] : [])));

/**
 * Handles one hook event of a coding agent: changes its input to the Claude Code format, runs the hk hook and changes the output back.
 * @param agent - The coding agent: claude, codex, cursor or antigravity.
 * @param raw - The hook input of the agent.
 * @param root - The repo root when the input does not give it.
 * @returns The JSON output for the agent, or null for no output.
 */
export async function agentHook(agent: string, raw: RawInput, root: string): Promise<object | null> {
  const adapter = ADAPTERS[agent];
  if (!adapter) return claudeHook(raw as HookInput, root);
  process.env['HK_AGENT_BY'] ||= agent;
  const n = adapter.input(raw);
  const out = await claudeHook(n.input, n.root ?? root);
  const next = parts(out).updated;
  const input = next ? { ...n.input, tool_input: next } : n.input;
  if (!NO_ASK.has(agent) || !granted(out, input, n.root ?? root)) return adapter.output(out, input, raw);
  return adapter.output(next ? { hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: next } } : null, input, raw);
}
