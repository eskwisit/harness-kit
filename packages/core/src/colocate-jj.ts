import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { jjInstalled } from './jj.ts';

const BUSY = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply'];

/**
 * Makes the repo a colocated jj repo when jj runs on this machine. It does nothing in a linked worktree,
 * in a repo that has `.jj` already, and during a merge, a rebase, a cherry-pick or a revert.
 * @param root - The repo root.
 * @param hasJj - Tells if jj runs on this machine.
 * @returns True when it started jj in the repo.
 */
export function colocateJj(root: string, hasJj: () => boolean = jjInstalled): boolean {
  const dotGit = join(root, '.git');
  if (existsSync(join(root, '.jj')) || !existsSync(dotGit) || !statSync(dotGit).isDirectory()) return false;
  if (BUSY.some((f) => existsSync(join(dotGit, f))) || !hasJj()) return false;
  try {
    execFileSync('jj', ['git', 'init', '--colocate'], { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
