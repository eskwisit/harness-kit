import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './git.ts';

/**
 * Gives the directory where hk keeps the locks, results and jobs of a repo.
 * @param root - The repo root.
 * @returns The absolute path of `<git-common-dir>/hk`.
 */
export function hkDir(root: string): string {
  const dir = join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk');
  mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Tells if a process is alive.
 * @param pid - The process id.
 * @returns True if the process exists.
 */
export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}
