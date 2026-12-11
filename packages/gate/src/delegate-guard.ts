import { roles, type Profile } from '@eskwisit/core';
import { AGENT_TOOLS } from './agent-hook.ts';

const GENERIC: Record<string, string> = { explorer: 'explorer', Explore: 'explorer', fixer: 'implementer', 'general-purpose': 'implementer', worker: 'implementer', default: 'implementer' };

/**
 * Denies a subagent call that names a generic subagent when an hk subagent of the repo does the same work.
 * @param profile - The repo profile.
 * @param input - The hook input: the name of the tool and its input.
 * @returns The PreToolUse hook output that denies the call, or null when the call can run.
 */
export function delegateGuard(profile: Profile, input: { tool_name?: string; tool_input?: Record<string, unknown> }): object | null {
  if (!AGENT_TOOLS.has(input.tool_name ?? '')) return null;
  const name = input.tool_input?.['subagent_type'] ?? input.tool_input?.['agent'];
  const role = typeof name === 'string' ? GENERIC[name] : undefined;
  if (!role || !roles(profile).some((r) => r.id === role)) return null;
  const reason = `Use the subagent hk-${role}, not ${String(name)}. The hk subagents get the rules and gotchas of this repo. Make the same call again with hk-${role}.`;
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
}
