import { renameSync } from 'node:fs';
import { git, jj } from '@eskwisit/core';
import { workspaceName } from './workspace-name.ts';

const done = (step: () => unknown): boolean => {
  try {
    step();
    return true;
  } catch {
    return false;
  }
};

/**
 * Moves a folder that hk must not remove to `<folder>.kept-<time>`, so that hk can make a new folder at its place. Nothing in the folder is lost.
 * A git worktree moves with git, so that it stays a worktree. hk forgets a jj workspace of the folder and then moves the folder.
 * @param root The main checkout.
 * @param dir The folder.
 * @returns The new place of the folder.
 */
export function moveAside(root: string, dir: string): string {
  const dest = `${dir}.kept-${Date.now()}`;
  if (done(() => git(root, ['worktree', 'move', dir, dest]))) return dest;
  done(() => jj(root, ['workspace', 'forget', workspaceName(dir)]));
  renameSync(dir, dest);
  return dest;
}
