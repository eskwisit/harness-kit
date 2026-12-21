import { renameSync } from 'node:fs';
import { git } from '@eskwisit/core';

/**
 * Moves a folder that hk must not remove to `<folder>.kept-<time>`, so that hk can make a new folder at its place. Nothing in the folder is lost.
 * A git worktree moves with git, so that it stays a worktree. Any other folder moves as a plain folder.
 * @param root The main checkout.
 * @param dir The folder.
 * @returns The new place of the folder.
 */
export function moveAside(root: string, dir: string): string {
  const dest = `${dir}.kept-${Date.now()}`;
  try {
    git(root, ['worktree', 'move', dir, dest]);
    return dest;
  } catch {
    renameSync(dir, dest);
    return dest;
  }
}
