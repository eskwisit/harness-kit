import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** The time after which hk takes a session without hook activity as ended: 7 days. */
export const SESSION_IDLE_MS = 7 * 24 * 3600 * 1000;

const fileName = (session: string) => session.replace(/[^\w-]/g, '_');

/**
 * Gives the folder of the hook files of all sessions: `<tmp>/hk-hook`.
 * @param tmp - The temporary folder of the system.
 * @returns The folder.
 */
export const hookDir = (tmp: string = tmpdir()): string => join(tmp, 'hk-hook');

/**
 * Gives the hook state file of a session. Each hook event of the session writes it again.
 * @param session - The session id.
 * @param tmp - The temporary folder of the system.
 * @returns The path of `<tmp>/hk-hook/<session>.json`.
 */
export const hookStateFile = (session: string, tmp: string = tmpdir()): string => join(hookDir(tmp), `${fileName(session)}.json`);

/**
 * Gives the file of the gate failures of a session that no stored gotcha matched.
 * @param session - The session id.
 * @param tmp - The temporary folder of the system.
 * @returns The path of `<tmp>/hk-hook/<session>.pending.json`.
 */
export const hookPendingFile = (session: string, tmp: string = tmpdir()): string => join(hookDir(tmp), `${fileName(session)}.pending.json`);

/**
 * Gives the mark file that tells that the agent of a session got the warning of a failed hook.
 * @param session - The session id.
 * @param tmp - The temporary folder of the system.
 * @returns The path of `<tmp>/hk-warn-<session>`.
 */
export const warnMarkFile = (session: string, tmp: string = tmpdir()): string => join(tmp, `hk-warn-${session.replace(/[^A-Za-z0-9]/g, '_')}`);

/**
 * Gives the folders of the full tool output that mumble keeps for a session: one in the temporary folder, one in the working folder.
 * @param session - The session id.
 * @param cwd - The working folder of the agent, or undefined for only the temporary folder.
 * @param tmp - The temporary folder of the system.
 * @returns The folders.
 */
export function mumbleDirs(session: string, cwd?: string, tmp: string = tmpdir()): string[] {
  const name = fileName(session);
  return [join(tmp, 'mumble', name), ...(cwd ? [join(resolve(cwd), '.hk', 'mumble', name)] : [])];
}

/**
 * Gives all the temporary files and folders that hk and mumble keep for one session.
 * @param session - The session id.
 * @param cwd - The working folder of the agent, or undefined.
 * @param tmp - The temporary folder of the system.
 * @returns The paths. Some of them can be missing.
 */
export function sessionTempPaths(session: string, cwd?: string, tmp: string = tmpdir()): string[] {
  const name = fileName(session);
  const hook = (ext: string) => join(hookDir(tmp), `${name}.${ext}`);
  return [hookStateFile(session, tmp), hookPendingFile(session, tmp), hook('pending'), hook('prompt'), warnMarkFile(session, tmp), ...mumbleDirs(session, cwd, tmp)];
}

/**
 * Removes all the temporary files and folders of one session. It never fails.
 * @param session - The session id.
 * @param cwd - The working folder of the agent, or undefined.
 * @param tmp - The temporary folder of the system.
 * @returns The paths that it removed.
 */
export function removeSessionTemp(session: string, cwd?: string, tmp: string = tmpdir()): string[] {
  return sessionTempPaths(session, cwd, tmp).filter((path) => {
    try {
      if (!existsSync(path)) return false;
      rmSync(path, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  });
}

/**
 * Tells if the process of a pi session id `pi-<pid>-<time>` runs.
 * @param session - The session id.
 * @returns True or false for a pi id, null for another id.
 */
export function piAlive(session: string): boolean | null {
  const pid = Number(/^pi-(\d+)-\d+$/.exec(session)?.[1]);
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * Tells if a session can still be open. A pi session is alive while its process runs. Another session is alive while its hook state file changed in the idle time.
 * A session without a hook state file is alive only when `missing` is true.
 * @param session - The session id.
 * @param opts - The idle time, the time now, the temporary folder, and the answer when the hook state file is missing.
 * @returns True when hk must keep the files of the session.
 */
export function sessionAlive(session: string, opts: { idleMs?: number; now?: number; tmp?: string; missing?: boolean } = {}): boolean {
  const pi = piAlive(session);
  if (pi !== null) return pi;
  const file = hookStateFile(session, opts.tmp);
  try {
    return (opts.now ?? Date.now()) - statSync(file).mtimeMs < (opts.idleMs ?? SESSION_IDLE_MS);
  } catch {
    return opts.missing ?? false;
  }
}

/**
 * Gives the session ids that have a hook state file.
 * @param tmp - The temporary folder of the system.
 * @returns The ids, as file names.
 */
export function hookSessions(tmp: string = tmpdir()): string[] {
  const dir = hookDir(tmp);
  try {
    return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.pending.json')).map((f) => f.slice(0, -5)) : [];
  } catch {
    return [];
  }
}
