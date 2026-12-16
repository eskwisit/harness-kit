import { existsSync } from 'node:fs';
import { load, sessionDir, sessionsOn, type Plugin, type Profile, type SessionHooks, type UserSettings } from '@eskwisit/core';
import type { HookInput } from './claude-hook.ts';
import type { HookState } from './hook-state.ts';
import { filePaths } from './paths.ts';
import { CHANGE_TOOLS, WRITE_TOOLS } from './tool-sets.ts';

/** The worktree of one agent session: its id, the profile of the main checkout, its folder and the session hooks of the harness. */
export type Session = { id: string; main: Profile; dir: string; hooks: SessionHooks };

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

/**
 * Denies a tool call that works in the main checkout outside the session worktree.
 * @param session - The session, or null.
 * @param input - The hook input of a PreToolUse event.
 * @returns The hook output that denies the call with the path inside the session worktree, or null when the call can run.
 */
export function sessionGuard(session: Session | null, input: HookInput): object | null {
  const tool = input.tool_name ?? '';
  if (!session || !CHANGE_TOOLS.has(tool)) return null;
  const paths = WRITE_TOOLS.has(tool) ? filePaths(input.tool_input) : [];
  const command = String(input.tool_input?.['command'] ?? '');
  const reason = safe(null, () => session.hooks.guard(session.main, session.id, { tool, paths, command, ...(input.cwd ? { cwd: input.cwd } : {}) }));
  return reason ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } } : null;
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
