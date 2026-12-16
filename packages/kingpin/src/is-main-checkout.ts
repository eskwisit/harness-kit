import { realpathSync } from 'node:fs';
import { dirname } from 'node:path';
import { git } from '@eskwisit/core';

/**
 * Tells if a folder is the main checkout of its repo, so that session worktrees apply to it.
 * A worker of `hk run` has the env HK_TICKET and works in a ticket worktree: it is not the main checkout.
 * @param root A folder of the repo.
 * @returns False for a ticket worker, a linked worktree or a folder that is not a git checkout.
 */
export function isMainCheckout(root: string): boolean {
  if (process.env['HK_TICKET']) return false;
  try {
    const common = git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    const top = git(root, ['rev-parse', '--show-toplevel']);
    return realpathSync(dirname(common)) === realpathSync(top);
  } catch {
    return false;
  }
}
