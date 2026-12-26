import { createHash } from 'node:crypto';
import { join, sep } from 'node:path';
import type { Profile } from './profile.ts';

/** The folder in the main checkout that holds one git worktree for each agent session. */
export const SESSIONS_DIR = '.hk-sessions';

/** One tool call of an agent, as the session guard sees it: the tool, the files it names, the shell command and the folder it runs in. */
export type SessionCall = { tool: string; paths: string[]; command?: string; cwd?: string };

/** The correction of a tool call that works in the main checkout: the command or the paths (in the order of the call) that work in the session worktree, and the message for an agent that cannot change the call. A Grep or Glob call without a path gets one path. */
export type SessionFix = { reason: string; command?: string; paths?: string[] };

/** What a harness does for the worktree of one agent session. `guard` gives the correction of a call, the message that denies it, or null when the call can run. Each hook gets the profile of the main checkout and the session id. `lock` takes the land lock of the repo for a writer to the main checkout and gives the function that releases it. */
export type SessionHooks = {
  start: (profile: Profile, id: string) => string[];
  guard: (profile: Profile, id: string, call: SessionCall) => SessionFix | string | null;
  lock?: (profile: Profile) => () => void;
  land: (profile: Profile, id: string) => string[];
  end: (profile: Profile, id: string) => void;
};

/**
 * Tells if the agent sessions of a repo get their own worktree.
 * @param profile - The repo profile.
 * @returns False when `worktrees.sessions` is false or `worktrees.exclude` has the glob `**`.
 */
export const sessionsOn = (profile: Profile): boolean => profile.worktrees.sessions && !profile.worktrees.exclude.includes('**');

/**
 * Gives the folder name of a session id: only letters, digits, underscore and dash stay. An id that needs a change gets a hash, so that two ids never share a folder.
 * @param id - The session id of the agent.
 * @returns The folder name.
 */
export function sessionName(id: string): string {
  const clean = id.replace(/[^\w-]/g, '_').slice(0, 64);
  const exact = clean === id;
  return clean && exact ? clean : `${clean.slice(0, 55)}-${createHash('sha256').update(id).digest('hex').slice(0, 8)}`;
}

/**
 * Gives the worktree folder of a session.
 * @param main - The main checkout.
 * @param id - The session id.
 * @returns The absolute path inside the main checkout.
 */
export const sessionDir = (main: string, id: string): string => join(main, SESSIONS_DIR, sessionName(id));

/**
 * Finds the session that a path belongs to.
 * @param path - A folder or file path.
 * @returns The main checkout and the folder name of the session, or null when the path is not in a session worktree.
 */
export function sessionOf(path: string): { main: string; name: string } | null {
  const mark = `${sep}${SESSIONS_DIR}${sep}`;
  const at = path.indexOf(mark);
  if (at < 0) return null;
  const name = path.slice(at + mark.length).split(sep)[0];
  return name ? { main: path.slice(0, at), name } : null;
}

/**
 * Gives the main checkout for a folder that can be a session worktree.
 * @param path - The repo root that git gave.
 * @returns The main checkout.
 */
export const mainRoot = (path: string): string => sessionOf(path)?.main ?? path;
