import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '@eskwisit/core';

/**
 * Deletes the untracked .rej and .orig files that a merge left in a worktree, because a worker cannot delete files.
 * @param dir - The worktree.
 * @returns The deleted paths.
 */
export function dropRejects(dir: string): string[] {
  const files = git(dir, ['ls-files', '-o', '--exclude-standard']).split('\n').filter((f) => /\.(rej|orig)$/.test(f));
  for (const f of files) rmSync(join(dir, f), { force: true });
  return files;
}
