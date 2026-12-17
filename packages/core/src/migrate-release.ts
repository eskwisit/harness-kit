import { cleanCommitMsg } from './clean-commit-msg.ts';
import { releaseChanged, stampRelease } from './release-stamp.ts';

/**
 * Runs the migrations of a new hk release one time. When the installed hk version differs from the stamp, it cleans the commit-msg hooks and records the version.
 * @param root - A worktree root.
 * @returns The hook files that the migration changed. Empty when the version did not change.
 */
export function migrateRelease(root: string): string[] {
  if (!releaseChanged(root)) return [];
  const changed = cleanCommitMsg(root);
  stampRelease(root);
  return changed;
}
