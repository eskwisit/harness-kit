import type { HookInput } from './claude-hook.ts';

/** The hook input with the subagent fields that Claude Code adds to the tool calls of a subagent. */
export type AgentInput = HookInput & { agent_id?: string; agent_type?: string };

const safe = (text: string) => text.replace(/[^\w-]/g, '_');

/**
 * Gives the names of the agent that made a hook call: its session, and its id when it is a subagent.
 * @param input - The hook input.
 * @returns The session and the agent as file names, or null when the hook data has no session id.
 */
export function agentKey(input: AgentInput): { session: string; agent: string } | null {
  if (!input.session_id) return null;
  return { session: safe(input.session_id), agent: input.agent_id ? `sub-${safe(input.agent_id)}` : 'main' };
}
