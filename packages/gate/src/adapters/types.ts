import type { HookInput } from '../claude-hook.ts';

/** The JSON that a coding agent sends to a command hook on stdin. */
export type RawInput = Record<string, unknown>;

/** The hook input in the Claude Code format, and the repo root that the agent gives. */
export type Normalized = { input: HookInput; root?: string };

/** Changes the hook data of one coding agent to the Claude Code format, and the Claude Code output back to the format of the agent. */
export type Adapter = {
  input(raw: RawInput): Normalized;
  output(out: object | null, input: HookInput, raw: RawInput): object | null;
};

type ClaudeOut = {
  decision?: string;
  reason?: string;
  systemMessage?: string;
  hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string; additionalContext?: string; updatedInput?: Record<string, unknown> };
};

/**
 * Gives the parts of a Claude Code hook output.
 * @param out - The hook output, or null.
 * @returns The permission decision, the stop reason, the context text and the corrected tool input.
 */
export function parts(out: object | null): { permission?: string; why: string; block?: string; context: string; updated?: Record<string, unknown> } {
  const o = (out ?? {}) as ClaudeOut;
  const h = o.hookSpecificOutput ?? {};
  return {
    ...(h.permissionDecision ? { permission: h.permissionDecision } : {}),
    why: h.permissionDecisionReason ?? '',
    ...(o.decision === 'block' ? { block: o.reason ?? '' } : {}),
    ...(h.updatedInput ? { updated: h.updatedInput } : {}),
    context: [h.additionalContext, o.systemMessage].filter(Boolean).join('\n'),
  };
}

/**
 * Gives a string value of an object.
 * @param o - The object.
 * @param keys - The keys to try, first match wins.
 * @returns The value, or undefined.
 */
export function str(o: unknown, ...keys: string[]): string | undefined {
  const rec = (o ?? {}) as Record<string, unknown>;
  const hit = keys.map((k) => rec[k]).find((v) => typeof v === 'string' && v !== '');
  return hit as string | undefined;
}
