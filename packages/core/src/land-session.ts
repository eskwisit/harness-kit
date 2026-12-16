import { join, relative } from 'node:path';
import { git } from './git.ts';
import { loadPlugins } from './plugin.ts';
import { load } from './profile.ts';
import { mainRoot, sessionOf } from './session.ts';
import { userSettings } from './user-settings.ts';

/**
 * Lands the change of a session worktree into the main checkout before a command that works on the main checkout.
 * @param cwd - The folder where the command runs.
 * @param out - Receives each line that the landing gives.
 * @returns The folder in the main checkout that matches `cwd`, or null when `cwd` is not in a session worktree.
 */
export async function landSession(cwd: string, out: (line: string) => void): Promise<string | null> {
  const top = git(cwd, ['rev-parse', '--show-toplevel']);
  const session = sessionOf(top);
  if (!session) return null;
  const profile = load(session.main, userSettings());
  for (const p of await loadPlugins(session.main, profile.plugins)) p.session?.land(profile, session.name).forEach(out);
  return join(session.main, relative(top, cwd));
}

/**
 * Takes the land lock of the repo of a folder for a command that writes to the main checkout.
 * @param cwd - The folder where the command runs.
 * @returns The function that releases the lock. It does nothing when no harness has a land lock.
 */
export async function lockLanding(cwd: string): Promise<() => void> {
  const profile = load(mainRoot(git(cwd, ['rev-parse', '--show-toplevel'])), userSettings());
  const locks = (await loadPlugins(profile.root, profile.plugins)).flatMap((p) => (p.session?.lock ? [p.session.lock] : []));
  const releases = locks.map((lock) => lock(profile));
  return () => releases.reverse().forEach((release) => release());
}
