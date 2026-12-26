import { existsSync } from 'node:fs';
import { load, sessionDir, sessionsOn, type Plugin, type Profile, type SessionHooks, type UserSettings } from '@eskwisit/core';
import type { HookInput } from './claude-hook.ts';
import type { HookState } from './hook-state.ts';
import { applyFix, canRewrite, needsRead, onlyReads, sessionCall, withInput } from './session-fix.ts';

/** The worktree of one agent session: its id, the profile of the main checkout, its folder and the session hooks of the harness. */
export type Session = { id: string; main: Profile; dir: string; hooks: SessionHooks };

/** The result of the session guard: the hook output that denies the call, or the hook input that the later guards check. */
export type Guarded = { deny: object } | { input: HookInput };

/**
 * Finds the session of a hook call.
 * @param main - The profile of the main checkout.
 * @param plugins - The plugins of the repo.
 * @param input - The hook input.
 * @returns The session, or null when the repo has no session worktrees, the agent gives no session id, or no plugin handles sessions.
 */
export function openSession(main: Profile, plugins: Plugin[], input: HookInput): Session | null {
  const hooks = plugins.find((p) => p.session)?.session;
  if (!hooks || !input.session_id || !sessionsOn(main)) return null;
  return { id: input.session_id, main, dir: sessionDir(main.root, input.session_id), hooks };
}

/**
 * Gives the profile that the checks of a session use: the profile of its worktree, or the profile of the main checkout before the worktree exists.
 * @param session - The session, or null.
 * @param main - The profile of the main checkout.
 * @param user - The settings of the user.
 * @returns The profile.
 */
export const workProfile = (session: Session | null, main: Profile, user: UserSettings): Profile => (session && existsSync(session.dir) ? load(session.dir, user) : main);

function safe<T>(fallback: T, run: () => T): T {
  try {
    return run();
  } catch (e) {
    process.stderr.write(`hk session: ${e instanceof Error ? e.message : String(e)}\n`);
    return fallback;
  }
}

const denied = (reason: string): Guarded => ({ deny: { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } } });

/**
 * Corrects a tool call that works in the main checkout, so that it works in the session worktree.
 * It denies the call when no correction is clear, or when the agent cannot use the correction. A read or search that the agent cannot correct runs as it is.
 * @param session - The session, or null.
 * @param input - The hook input of a PreToolUse event.
 * @returns The hook output that denies the call, or the hook input to use: the same object when the call needs no correction.
 */
export function sessionGuard(session: Session | null, input: HookInput): Guarded {
  const call = session && sessionCall(input);
  if (!call) return { input };
  const verdict = safe(null, () => session.hooks.guard(session.main, session.id, call));
  if (!verdict) return { input };
  if (typeof verdict === 'string') return denied(verdict);
  if (!canRewrite(input) && onlyReads(input)) return { input };
  const fixed = canRewrite(input) && !needsRead(input, verdict) ? applyFix(input, call, verdict) : null;
  return fixed ? { input: fixed } : denied(verdict.reason);
}

/**
 * Runs the session guard, then the other guards on the final tool input.
 * @param session - The session, or null.
 * @param input - The hook input of a PreToolUse event.
 * @param next - Runs the other guards on the hook input that it gets.
 * @returns The hook output, with the changed tool input when the session guard corrected the call.
 */
export function guardedCall(session: Session | null, input: HookInput, next: (input: HookInput) => object | null): object | null {
  const guarded = sessionGuard(session, input);
  if ('deny' in guarded) return guarded.deny;
  const out = next(guarded.input);
  return guarded.input === input ? out : withInput(out, guarded.input);
}

/**
 * Makes the worktree of a session at the start of the session.
 * @param session - The session, or null.
 * @returns The lines for the agent that tell its checkout.
 */
export const sessionStart = (session: Session | null): string[] => (session ? safe([], () => session.hooks.start(session.main, session.id)) : []);

/**
 * Lands the change of a session at the end of a turn. The lines for the agent wait in the state until its next prompt.
 * @param session - The session, or null.
 * @param state - The hook state of the session.
 */
export function sessionLand(session: Session | null, state: HookState): void {
  const lines = session ? safe([], () => session.hooks.land(session.main, session.id)) : [];
  if (lines.length) state.news = [...(state.news ?? []), ...lines];
}

/**
 * Takes the lines that a landing left for the agent.
 * @param state - The hook state of the session. The lines go from it.
 * @returns The text, or null when there is none.
 */
export function takeSessionNews(state: HookState): string | null {
  const text = state.news?.join('\n') ?? '';
  delete state.news;
  return text || null;
}

/**
 * Lands the change of a session and removes its worktree at the end of the session.
 * @param session - The session, or null.
 */
export function sessionEnd(session: Session | null): void {
  if (session) safe(undefined, () => session.hooks.end(session.main, session.id));
}
