import type { HookInput } from '../claude-hook.ts';
import { approveCall } from '../hk-calls.ts';
import { parts, str, type Adapter, type RawInput } from './types.ts';

const PATCH_FILE = /^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$/gm;

/**
 * Gives the files that a Codex `apply_patch` patch changes.
 * @param patch - The patch text.
 * @returns The paths, in the order of the patch.
 */
export const patchPaths = (patch: string): string[] => [...patch.matchAll(PATCH_FILE)].map((m) => m[1]!.trim());

function tool(input: HookInput): HookInput {
  const t = input.tool_input ?? {};
  if (input.tool_name === 'apply_patch') return { ...input, tool_name: 'Edit', tool_input: { ...t, file_paths: patchPaths(String(t['command'] ?? '')) } };
  if (input.tool_name !== 'spawn_agent') return input;
  return { ...input, tool_name: 'Agent', tool_input: { ...t, description: str(t, 'description', 'message', 'prompt', 'task'), subagent_type: str(t, 'agent_type', 'agent') } };
}

/** The hook adapter of Codex. Codex sends Claude Code hook data, with `apply_patch` and `spawn_agent` tools and no `ask` decision. hk has no proof that Codex uses a changed tool input, so the session guard denies. */
export const codex: Adapter = {
  input: (raw: RawInput) => ({ input: { ...tool(raw as HookInput), rewrites: false } }),
  output(out, input) {
    const p = parts(out);
    if (input.hook_event_name !== 'PreToolUse' || p.permission !== 'ask') return out;
    const cmd = String(input.tool_input?.['command'] ?? '');
    if (input.tool_name === 'Bash' && approveCall(cmd)) return null;
    const reason = input.tool_name === 'Bash'
      ? `${p.why} Codex cannot ask in a hook. First run: hk approve --command "<the command>", with escalated permissions, so that Codex asks the user. Then run the command again.`
      : `${p.why} Codex cannot ask in a hook. First run: hk approve <file>, with escalated permissions, so that Codex asks the user. Then make the change again.`;
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
  },
};
