import { git, writeTree } from '@eskwisit/core';
import type { SessionState } from './session-state.ts';

const changed = (dir: string): boolean => git(dir, ['status', '--porcelain']).split('\n').some((l) => l && !l.slice(3).split('/').includes('node_modules'));

const inMain = (dir: string): boolean => git(dir, ['for-each-ref', '--count=1', '--contains', 'HEAD', 'refs/heads', 'refs/remotes', 'refs/tags']) !== '';

/**
 * Tells if a session state has work that did not land: the tree of the folder is not the base, or a git session has commits after its base commit.
 * @param state The state of the session.
 * @returns True when the session has work that did not land.
 */
export const hasWork = (state: SessionState): boolean =>
  writeTree(state.dir) !== state.base || (state.baseCommit !== undefined && git(state.dir, ['rev-parse', 'HEAD']) !== state.baseCommit);

function withoutState(dir: string): string | null {
  if (changed(dir)) return 'uncommitted changes and no session state';
  return inMain(dir) ? null : 'commits that are on no branch of the main checkout';
}

/**
 * Tells what work that did not land a session folder has, so that hk never removes it.
 * With a state, see {@link hasWork}. Without a state, nothing landed: the folder has work when git status shows a change or when no branch, remote branch or tag holds its commit.
 * @param dir The session folder, a git worktree.
 * @param state The state of the session, or null when it is missing.
 * @returns What work the folder has, or null when hk can remove it. When hk cannot read the folder, it tells so.
 */
export function sessionWork(dir: string, state: SessionState | null): string | null {
  try {
    if (state) return hasWork({ ...state, dir }) ? 'changes that did not land' : null;
    return withoutState(dir);
  } catch {
    return 'a state that hk cannot read';
  }
}
