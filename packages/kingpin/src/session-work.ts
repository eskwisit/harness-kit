import { git, writeTree } from '@eskwisit/core';
import { isEmpty } from './jj-ops.ts';
import type { SessionState } from './session-state.ts';
import { workspaceName } from './workspace-name.ts';

const changed = (dir: string): boolean => git(dir, ['status', '--porcelain']).split('\n').some((l) => l && !l.slice(3).split('/').includes('node_modules'));

const inMain = (dir: string): boolean => git(dir, ['for-each-ref', '--count=1', '--contains', 'HEAD', 'refs/heads', 'refs/remotes', 'refs/tags']) !== '';

/**
 * Tells if a session state has work that did not land: the tree of the folder is not the base, or a git session has commits after its base commit.
 * @param state The state of the session.
 * @returns True when the session has work that did not land.
 */
export const hasWork = (state: SessionState): boolean =>
  writeTree(state.dir) !== state.base || (state.baseCommit !== undefined && git(state.dir, ['rev-parse', 'HEAD']) !== state.baseCommit);

function withoutState(root: string, dir: string, backend: 'git' | 'jj'): string | null {
  if (backend === 'jj') return isEmpty(root, `${workspaceName(dir)}@`) ? null : 'a jj change and no session state';
  if (changed(dir)) return 'uncommitted changes and no session state';
  return inMain(dir) ? null : 'commits that are on no branch of the main checkout';
}

/**
 * Tells what work that did not land a session folder has, so that hk never removes it.
 * With a state, see {@link hasWork}. Without a state, nothing landed: a git folder has work when git status shows a change or when no branch, remote branch or tag holds its commit, and a jj folder has work when its change is not empty.
 * @param root The main checkout.
 * @param dir The session folder, a worktree of the backend.
 * @param state The state of the session, or null when it is missing.
 * @param backend The backend that made the folder.
 * @returns What work the folder has, or null when hk can remove it. When hk cannot read the folder, it tells so.
 */
export function sessionWork(root: string, dir: string, state: SessionState | null, backend: 'git' | 'jj'): string | null {
  try {
    if (state) return hasWork({ ...state, dir }) ? 'changes that did not land' : null;
    return withoutState(root, dir, backend);
  } catch {
    return 'a state that hk cannot read';
  }
}
