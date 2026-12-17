import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { git } from './git.ts';
import { hkVersion } from './hk-version.ts';

function stampFile(root: string, name: string): string | null {
  try {
    return join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk', name);
  } catch {
    return null;
  }
}

/**
 * Tells if the installed hk version differs from the version that a stamp file recorded.
 * @param root - A worktree root.
 * @param name - The name of the stamp file in the hk state folder of the repo.
 * @returns True when the stamp is missing or has another version. False when the repo has no git folder.
 */
export function releaseChanged(root: string, name = 'version'): boolean {
  const file = stampFile(root, name);
  if (!file) return false;
  return !existsSync(file) || readFileSync(file, 'utf8').trim() !== hkVersion();
}

/**
 * Records the installed hk version in a stamp file.
 * @param root - A worktree root.
 * @param name - The name of the stamp file in the hk state folder of the repo.
 */
export function stampRelease(root: string, name = 'version'): void {
  const file = stampFile(root, name);
  if (!file) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${hkVersion()}\n`);
}
