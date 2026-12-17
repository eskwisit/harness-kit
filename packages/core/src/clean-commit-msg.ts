import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './git.ts';

const OLD_CALL = 'hk commit check';

function gitHooksDir(root: string): string | null {
  try {
    return join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hooks');
  } catch {
    return null;
  }
}

function clean(file: string): boolean {
  if (!existsSync(file)) return false;
  const lines = readFileSync(file, 'utf8').split('\n');
  const kept = lines.filter((l) => !l.includes(OLD_CALL));
  if (kept.length === lines.length) return false;
  const bare = kept.every((l) => !l.trim() || l.startsWith('#!'));
  if (bare) rmSync(file);
  else writeFileSync(file, kept.join('\n'));
  return true;
}

/**
 * Removes the lines of the old `hk commit check` call from the commit-msg hooks of the repo. A hook that has only a shebang line and blank lines is deleted.
 * @param root - A worktree root.
 * @returns The paths of the hook files that changed, relative to the repo root or absolute for the git hook.
 */
export function cleanCommitMsg(root: string): string[] {
  const hooks = gitHooksDir(root);
  const targets = [join(root, '.husky', 'commit-msg'), ...(hooks ? [join(hooks, 'commit-msg')] : [])];
  return targets.filter(clean);
}
