import { removeSessionTemp } from '@eskwisit/core';
import { endGotchas } from './gotcha-seen.ts';

/**
 * Removes the temporary files of an ended session: the hook files, the marks of the gotchas shown, the warning mark and the mumble folders in the temporary folder and in each working folder. It never fails.
 * @param session - The session id.
 * @param folders - The working folders of the session: the folder of the agent, the session worktree and the main checkout. A missing folder is ignored.
 * @returns The paths that it removed.
 */
export function endSessionTemp(session: string, folders: (string | undefined)[]): string[] {
  return [...new Set(folders.filter((f): f is string => !!f))].flatMap((cwd) => removeSessionTemp(session, cwd)).concat(endGotchas(session));
}
